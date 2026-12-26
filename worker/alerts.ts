import { notificationPermissions } from '../shared/push-readiness'
import { pushConfig } from './push-readiness'
import { buildPushPayload } from '@block65/webcrypto-web-push'
import { Hono } from 'hono'
import { z } from 'zod'
import { inboxDestination, notificationRoute, pushMessage } from '../shared/notifications'
import { activeProfileSql, selectProfile } from './auth'
import { key } from '../shared/domain'
import { cursor, db, fail, from64, digest, json, now, operationalStudent, requireRole, uid } from './core'
import type { AppContext, Ctx, Env } from './core'

type Audience = 'family' | 'learning' | 'announcement' | 'self' | 'owner' | 'custom' | 'payment'
type Event = {
  eventKey: string; kind: string; title: string; body: string; path: string; audience: Audience;
  studentId?: string; reference?: string; push?: boolean; userId?: string; sessionId?:string; guard?: { sql: string; params: unknown[] };
}
export function alert(c: Ctx | Env, event: Event) {
  const database=db(c)
  const noticeId=uid()
  const time=now()
  const guard=event.guard ?? {sql:'1',params:[]}
  let eligible: string
  let args: unknown[]
  switch (event.audience) {
    case 'owner':
      eligible="u.role='owner'"; args=[]; break
    case 'self':
      eligible='u.id=?'; args=[event.userId]; break
    case 'payment':
      eligible=`u.role='parent' AND EXISTS(SELECT 1 FROM payment_allocations pa JOIN fee_invoices fi ON fi.id=pa.invoice_id
        JOIN students s ON s.id=fi.student_id AND s.status='active'
        JOIN guardian_student_links gl ON gl.student_id=s.id WHERE pa.payment_id=? AND gl.guardian_id=u.id)`
      args=[event.reference]; break
    case 'custom':
      eligible=`EXISTS(SELECT 1 FROM custom_messages m WHERE m.id=? AND ${customAudienceSql})`
      args=[event.reference]; break
    case 'announcement':
      eligible=`EXISTS(SELECT 1 FROM announcements a WHERE a.id=? AND (a.promotional=0 OR u.promotional=1)
        AND (u.role='owner' OR EXISTS(SELECT 1 FROM students s WHERE ${operationalStudent()}
          AND (s.user_id=u.id OR EXISTS(SELECT 1 FROM guardian_student_links gl WHERE gl.student_id=s.id AND gl.guardian_id=u.id))))
        AND (NOT EXISTS(SELECT 1 FROM announcement_targets at WHERE at.announcement_id=a.id) OR EXISTS(
          SELECT 1 FROM announcement_targets at JOIN student_enrollments e ON e.class_id=at.class_id
          JOIN students s ON s.id=e.student_id WHERE at.announcement_id=a.id AND e.ended_on IS NULL AND ${operationalStudent()}
          AND (s.user_id=u.id OR EXISTS(SELECT 1 FROM guardian_student_links gl WHERE gl.student_id=s.id AND gl.guardian_id=u.id))
        )))`; args=[event.reference]; break
    case 'family':
    case 'learning':
      eligible=`EXISTS(SELECT 1 FROM students s WHERE s.id=? AND ${operationalStudent()} AND
        ((? AND s.user_id=u.id) OR EXISTS(SELECT 1 FROM guardian_student_links l WHERE l.student_id=s.id AND l.guardian_id=u.id)))`
      args=[event.studentId,Number(event.audience==='learning')]; break
  }
  const env='DB' in c?c:c.env
  const statements=[
    database.stmt(`INSERT INTO notifications(id,event_key,kind,title,body,path,created_at,student_id,reference_id,owner_only)
      SELECT ?,?,?,?,?,?,?,?,?,? WHERE ${guard.sql} ON CONFLICT(event_key) DO NOTHING`,
      noticeId,event.eventKey,event.kind,event.title,event.body,event.path,time,event.studentId??null,event.reference??null,Number(event.audience==='owner'),...guard.params),
    database.stmt(`INSERT INTO notification_recipients(notification_id,user_id)
      SELECT n.id,u.id FROM notifications n CROSS JOIN users u
      WHERE n.id=? AND u.status='active' AND (${eligible})`,noticeId,...args),
  ]
  if(env.PUSH_ENABLED==='true' && event.push!==false) statements.push(database.stmt(`INSERT INTO outbox_jobs(id,notification_id,subscription_id,available_at)
    SELECT lower(hex(randomblob(16))),?,p.id,? FROM (
      SELECT sub.id FROM notification_recipients r JOIN device_sessions d ON d.user_id=r.user_id
      JOIN push_subscriptions sub ON sub.session_id=d.id
      WHERE r.notification_id=? AND d.revoked_at IS NULL AND d.expires_at>? AND d.idle_until>? AND (? IS NULL OR d.id=?)
      UNION
      SELECT sub.id FROM notification_recipients r JOIN device_sessions d ON d.user_id=r.user_id
      JOIN installation_profiles ip ON ip.session_id=d.id AND ip.push_enabled=1
      JOIN installation_subscriptions sub ON sub.installation_id=ip.installation_id
      WHERE r.notification_id=? AND d.revoked_at IS NULL AND d.expires_at>? AND d.idle_until>? AND (? IS NULL OR d.id=?)
    ) p`,noticeId,time,noticeId,time,time,event.sessionId??null,event.sessionId??null,noticeId,time,time,event.sessionId??null,event.sessionId??null))
  return statements
}

// A guardian matches through an explicitly linked active child, never through family membership alone.
export const customAudienceSql=`u.status='active' AND u.role IN ('parent','student') AND
  (m.optional=0 OR u.promotional=1) AND (json_extract(m.audience,'$.role') IN ('everyone',u.role))
  AND (json_array_length(m.audience,'$.parents')=0 OR u.id IN (SELECT value FROM json_each(m.audience,'$.parents')))
  AND EXISTS(
    SELECT 1 FROM students s JOIN student_enrollments e ON e.student_id=s.id AND e.ended_on IS NULL
    WHERE ${operationalStudent()} AND (
      (u.role='student' AND u.id=s.user_id AND s.portal_enabled=1) OR
      (u.role='parent' AND EXISTS(SELECT 1 FROM guardian_student_links gl WHERE gl.student_id=s.id AND gl.guardian_id=u.id))
    )
    AND (json_array_length(m.audience,'$.classes')=0 OR e.class_id IN (SELECT value FROM json_each(m.audience,'$.classes')))
    AND (json_array_length(m.audience,'$.batches')=0 OR e.batch_id IN (SELECT value FROM json_each(m.audience,'$.batches')))
    AND (json_array_length(m.audience,'$.students')=0 OR s.id IN (SELECT value FROM json_each(m.audience,'$.students')))
    AND (json_array_length(m.audience,'$.families')=0 OR s.family_id IN (SELECT value FROM json_each(m.audience,'$.families')))
  )`
// Owner review events carry a student ID for context but are never family events.
const recipientScope=`AND (
  (n.owner_only=1 AND EXISTS(SELECT 1 FROM users a WHERE a.id=r.user_id AND a.role='owner' AND a.status='active'))
  OR (n.owner_only=0 AND (n.student_id IS NULL OR EXISTS(
    SELECT 1 FROM students s WHERE s.id=n.student_id AND s.status='active'
    AND (s.user_id=r.user_id OR EXISTS(SELECT 1 FROM guardian_student_links g WHERE g.student_id=s.id AND g.guardian_id=r.user_id)))))
)`

const hosts = new Set(['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com','notify.windows.com','wns.windows.com'])
export function trustedEndpoint(value: string) {
  try {
    const url=new URL(value)
    return url.protocol==='https:' && !url.port && !url.username && !url.password && !url.hash && url.pathname.length>1
      && (hosts.has(url.hostname) || /^web\.push\.apple\.com$/u.test(url.hostname)
        || /^(?:[a-z0-9-]+\.)+notify\.windows\.com$/u.test(url.hostname))
  } catch { return false }
}
export function makePush(env:Env, endpoint:string, p256dh:string, auth:string, topic?:string, notice?:string, kind?:string) {
  if(!trustedEndpoint(endpoint) || !env.VAPID_SUBJECT || !env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) throw new Error('Push configuration unavailable')
  return buildPushPayload({
    data: JSON.stringify({ title:'The Seeker’s Academy', body:pushMessage(kind), kind, path:notificationRoute,notice }),
    options: { ttl: 3600, urgency: 'normal', ...(topic?{topic}:{}) },
  }, { endpoint, expirationTime:null, keys:{p256dh,auth} }, {
    subject:env.VAPID_SUBJECT, publicKey:env.VAPID_PUBLIC_KEY, privateKey:env.VAPID_PRIVATE_KEY,
  })
}

export async function runOutbox(env:Env, send:typeof fetch=fetch) {
  if(env.PUSH_ENABLED!=='true') return
  const database=db(env)
  const time=now()
  const lease=uid()
  const jobs=await database.all<{id:string;attempts:number;subscription_id:string;notification_id:string}>(`
    UPDATE outbox_jobs SET state='attempting',lease_until=?,lease_token=?,attempts=attempts+1
    WHERE id IN (SELECT id FROM outbox_jobs WHERE
      (state='queued' AND available_at<=?) OR (state='attempting' AND lease_until<=?)
      ORDER BY available_at LIMIT 3) RETURNING id,attempts,subscription_id,notification_id`,time+120_000,lease,time,time)
  for (const job of jobs) {
    const sub=await database.one<{endpoint:string;p256dh:string;auth:string;kind:string}>(`SELECT p.endpoint,p.p256dh,p.auth,n.kind
      FROM (
        SELECT p.id,p.endpoint,p.p256dh,p.auth,p.session_id FROM push_subscriptions p WHERE p.id=?1
        UNION ALL
        SELECT p.id,p.endpoint,p.p256dh,p.auth,ip.session_id FROM installation_subscriptions p
          JOIN installation_profiles ip ON ip.installation_id=p.installation_id AND ip.push_enabled=1 WHERE p.id=?1
      ) p JOIN device_sessions d ON d.id=p.session_id JOIN users u ON u.id=d.user_id
      JOIN notification_recipients r ON r.user_id=u.id JOIN notifications n ON n.id=r.notification_id
      WHERE n.id=?2 AND ${activeProfileSql}
      ${recipientScope}
      AND (n.kind<>'custom' OR EXISTS(SELECT 1 FROM custom_messages m WHERE m.id=n.reference_id AND ${customAudienceSql}))
      AND (n.kind NOT IN ('fee','attendance','test','learning') OR n.student_id IS NULL OR EXISTS(
        SELECT 1 FROM students s WHERE s.id=n.student_id AND ${operationalStudent()}))
      AND (n.kind<>'fee' OR EXISTS(SELECT 1 FROM fee_invoices i WHERE i.id=n.reference_id AND i.paid<i.amount))
      AND (n.kind<>'announcement' OR EXISTS(SELECT 1 FROM announcements a WHERE a.id=n.reference_id AND a.status='published'
        AND n.event_key='announcement:'||a.id||':'||a.version AND (a.promotional=0 OR u.promotional=1)
        AND (NOT EXISTS(SELECT 1 FROM announcement_targets t WHERE t.announcement_id=a.id) OR EXISTS(
          SELECT 1 FROM announcement_targets t JOIN student_enrollments e ON e.class_id=t.class_id AND e.ended_on IS NULL
          JOIN students s ON s.id=e.student_id AND ${operationalStudent()} WHERE t.announcement_id=a.id
            AND (s.user_id=u.id OR EXISTS(SELECT 1 FROM guardian_student_links g WHERE g.student_id=s.id AND g.guardian_id=u.id))
        ))))`,
      job.subscription_id,job.notification_id,time,time)
    let state='skipped'
    let status:number|null=null
    if (sub && trustedEndpoint(sub.endpoint) && job.attempts<=5) {
      try {
        const topic=(await digest(job.notification_id)).slice(0,32)
        const request=await makePush(env,sub.endpoint,sub.p256dh,sub.auth,topic,job.notification_id,sub.kind)
        const result=await send(sub.endpoint,{...request,redirect:'manual',signal:AbortSignal.timeout(8000)})
        status=result.status
        state=result.ok?'accepted':(status===429 || status>=500)?'queued':'failed'
        if (status===404 || status===410) await database.batch([
          database.stmt('DELETE FROM push_subscriptions WHERE id=? AND endpoint=?',job.subscription_id,sub.endpoint),
          database.stmt('DELETE FROM installation_subscriptions WHERE id=? AND endpoint=?',job.subscription_id,sub.endpoint),
          database.stmt(`INSERT INTO expired_push_endpoints VALUES(?,?) ON CONFLICT(digest)
            DO UPDATE SET expires_at=excluded.expires_at`,await digest(sub.endpoint),now()+604800000),
        ])
      } catch { state='queued' }
      if(state==='queued' && job.attempts>=5) state='failed'
    }
    await database.run('UPDATE outbox_jobs SET state=?,last_status=?,available_at=?,lease_until=NULL,lease_token=NULL WHERE id=? AND lease_token=?',
      state,status,time+Math.min(3_600_000,60_000*2**job.attempts),job.id,lease)
  }
}

export const alerts=new Hono<AppContext>()

export const notificationScope=`${recipientScope}
  AND (n.kind<>'announcement' OR EXISTS(SELECT 1 FROM announcements a WHERE a.id=n.reference_id AND a.status='published' AND n.event_key='announcement:'||a.id||':'||a.version
    AND (a.promotional=0 OR EXISTS(SELECT 1 FROM users u WHERE u.id=r.user_id AND u.promotional=1))))`
async function unreadCount(c:Ctx) {
  const user=requireRole(c,'owner','parent','student')
  const row=await db(c).one<{total:number}>(`SELECT COUNT(*) total FROM notification_recipients r JOIN notifications n ON n.id=r.notification_id
    WHERE r.user_id=? AND r.read_at IS NULL ${notificationScope}`,user.id)
  return row?.total??0
}
alerts.get('/unread',async c=>c.json({unread:await unreadCount(c)}))
alerts.get('/',async c=>{
  const user=requireRole(c,'owner','parent','student')
  const before=cursor(c)
  const variant='$."'+user.language+'"'
  const rows=await db(c).all<{page:string}>(`SELECT n.id,n.kind,COALESCE(json_extract(m.variants,?||'.title'),n.title) title,
    COALESCE(json_extract(m.variants,?||'.body'),n.body) body,m.category,m.attachment_id,m.announcement_id,n.path,n.student_id,n.created_at,r.read_at,n.owner_only,
    CASE WHEN n.owner_only=1 THEN (SELECT u.name FROM students s JOIN users u ON u.id=s.user_id WHERE s.id=n.student_id) END student_name,
    printf('%015d',n.created_at)||n.id page
    FROM notification_recipients r JOIN notifications n ON n.id=r.notification_id
    LEFT JOIN custom_messages m ON n.kind='custom' AND m.id=n.reference_id
    WHERE r.user_id=? ${notificationScope} AND (?='' OR printf('%015d',n.created_at)||n.id<?)
    ORDER BY n.created_at DESC,n.id DESC LIMIT 41`,variant,variant,user.id,before,before)
  return c.json({rows:rows.slice(0,40),next:rows.length===41?rows[39].page:null,unread:await unreadCount(c)})
})
alerts.post('/:id/read',async c=>{
  const id=key.parse(c.req.param('id'))
  const user=requireRole(c,'owner','parent','student').id
  const result=await db(c).run(`UPDATE notification_recipients SET read_at=COALESCE(read_at,?) WHERE user_id=? AND notification_id=?
    AND EXISTS(SELECT 1 FROM notifications n JOIN notification_recipients r ON r.notification_id=n.id WHERE n.id=? AND r.user_id=? ${notificationScope})`,now(),user,id,id,user)
  if(!result.meta.changes) fail(404,'Notification unavailable')
  return c.json({ok:true})
})
alerts.post('/open',async c=>{
  const {id}=await json(c,z.object({id:key}))
  const current=c.get('session')
  const device=c.get('installation')
  const time=now()
  const found=await db(c).one<{sessionId:string;role:'owner'|'parent'|'student';path:string;student_id:string|null;user_id:string;announcement_id:string|null}>(`
    SELECT d.id sessionId,u.role,n.path,n.student_id,u.id user_id,CASE WHEN n.kind='announcement' THEN n.reference_id END announcement_id FROM notification_recipients r
    JOIN notifications n ON n.id=r.notification_id JOIN users u ON u.id=r.user_id
    JOIN device_sessions d ON d.user_id=u.id LEFT JOIN installation_profiles ip ON ip.session_id=d.id
    WHERE n.id=? AND (d.id=? OR (ip.installation_id=? AND u.role IN ('parent','student')))
      AND ${activeProfileSql} ${notificationScope}
    ORDER BY (d.id=?) DESC,d.id LIMIT 1`,id,current?.sessionId??null,device??null,time,time,current?.sessionId??null)
  if(!found || (found.sessionId!==current?.sessionId && !await selectProfile(c,found.sessionId,id))) {
    return fail(404,'Notification unavailable')
  }
  await db(c).run('UPDATE notification_recipients SET read_at=COALESCE(read_at,?) WHERE notification_id=? AND user_id=?',now(),id,found.user_id)
  return c.json({path:found.announcement_id?notificationRoute+'?announcement='+encodeURIComponent(found.announcement_id):inboxDestination(found.path,found.role,found.student_id)})
})
export const push=new Hono<AppContext>()
push.use('*',async(c,next)=>{requireRole(c,'owner','parent','student');await next()})
push.get('/config',pushConfig)
push.put('/readiness',async c=>{
  const {permission}=await json(c,z.object({permission:z.enum(notificationPermissions)}))
  const checked=now()
  await db(c).run(`INSERT INTO device_notification_readiness(session_id,permission,checked_at) VALUES(?,?,?)
    ON CONFLICT(session_id) DO UPDATE SET permission=excluded.permission,checked_at=excluded.checked_at
    WHERE device_notification_readiness.permission<>excluded.permission OR device_notification_readiness.checked_at<excluded.checked_at-21600000`,
    c.get('session').sessionId,permission,checked)
  return c.json({ok:true})
})
push.put('/subscription',async c=>{
  if(c.env.PUSH_ENABLED!=='true') fail(409,'Push is disabled. Your in-app updates are available.')
  const data=await json(c,z.object({endpoint:z.string().max(2048).refine(trustedEndpoint,'Unsupported push provider'),
    keys:z.object({p256dh:z.string().regex(/^B[A-Za-z0-9_-]{86}$/u),auth:z.string().regex(/^[A-Za-z0-9_-]{22}$/u)}),
    manual:z.boolean().default(true)}))
  try { await crypto.subtle.importKey('raw',from64(data.keys.p256dh),{name:'ECDH',namedCurve:'P-256'},false,[]) }
  catch { fail(422,'Invalid subscription key') }
  const database=db(c)
  if(await database.one('SELECT 1 FROM expired_push_endpoints WHERE digest=? AND expires_at>?',await digest(data.endpoint),now())) {
    return c.json({error:{code:409,message:'Browser push subscription expired',diagnostic:'PUSH-EXPIRED'}},409)
  }
  const active=c.get('session').sessionId
  const device=c.get('installation')
  const time=now()
  const noOptout=`(?=1 OR NOT EXISTS(SELECT 1 FROM device_notification_readiness WHERE session_id=? AND opted_out=1))`
  const saved=device?`EXISTS(SELECT 1 FROM installation_profiles ip JOIN installation_subscriptions sub ON sub.installation_id=ip.installation_id
    WHERE ip.session_id=? AND ip.push_enabled=1 AND sub.endpoint=?)`:
    `EXISTS(SELECT 1 FROM push_subscriptions WHERE session_id=? AND endpoint=?)`
  const writes:D1PreparedStatement[]=device?[
    database.stmt(`INSERT INTO installation_subscriptions
      SELECT ?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM push_subscriptions WHERE endpoint=?)
        AND NOT EXISTS(SELECT 1 FROM installation_subscriptions WHERE endpoint=? AND installation_id<>?)
        AND ${noOptout} AND EXISTS(SELECT 1 FROM installation_profiles WHERE session_id=? AND (push_enabled=1 OR ?=1))
      ON CONFLICT(installation_id) DO UPDATE SET endpoint=excluded.endpoint,p256dh=excluded.p256dh,auth=excluded.auth`,
      uid(),device,data.endpoint,data.keys.p256dh,data.keys.auth,time,data.endpoint,data.endpoint,device,Number(data.manual),active,active,Number(data.manual)),
    database.stmt(`UPDATE installation_profiles SET push_enabled=1 WHERE session_id=? AND changes()>0`,active),
  ]:[
    database.stmt(`INSERT INTO push_subscriptions
      SELECT ?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM installation_subscriptions WHERE endpoint=?) AND ${noOptout}
      ON CONFLICT(endpoint) DO UPDATE SET
        id=CASE WHEN push_subscriptions.session_id=excluded.session_id THEN push_subscriptions.id ELSE excluded.id END,
        session_id=excluded.session_id,p256dh=excluded.p256dh,auth=excluded.auth,created_at=excluded.created_at
      WHERE push_subscriptions.session_id=excluded.session_id OR EXISTS(
        SELECT 1 FROM device_sessions old JOIN device_sessions current ON current.id=excluded.session_id AND current.user_id=old.user_id
        WHERE old.id=push_subscriptions.session_id AND (old.revoked_at IS NOT NULL OR old.idle_until<=? OR old.expires_at<=?))`,
      uid(),active,data.endpoint,data.keys.p256dh,data.keys.auth,time,data.endpoint,Number(data.manual),active,time,time),
    database.stmt('DELETE FROM push_subscriptions WHERE session_id=? AND endpoint<>? AND changes()>0',active,data.endpoint),
  ]
  writes.push(database.stmt(`INSERT INTO device_notification_readiness
    SELECT ?,'granted',?,0 WHERE ${saved} AND ${noOptout}
    ON CONFLICT(session_id) DO UPDATE SET permission='granted',checked_at=excluded.checked_at,opted_out=0`,
    active,time,active,data.endpoint,Number(data.manual),active))
  const results=await database.batch(writes)
  if(!results[0].meta.changes) return fail(409,'This profile cannot use that push subscription.')
  return c.json({ok:true})
})
push.delete('/subscription',async c=>{
  const active=c.get('session').sessionId
  const database=db(c)
  await database.batch([
    c.get('installation')?database.stmt('UPDATE installation_profiles SET push_enabled=0 WHERE session_id=?',active):
      database.stmt('DELETE FROM push_subscriptions WHERE session_id=?',active),
    database.stmt(`INSERT INTO device_notification_readiness VALUES(?,'unknown',?,1)
      ON CONFLICT(session_id) DO UPDATE SET opted_out=1`,active,now()),
  ])
  return c.json({ok:true})
})
push.post('/test',async c=>{
  const id=uid()
  await db(c).batch(alert(c,{eventKey:'test:'+id,kind:'test',title:'Notification test',body:'Your in-app notification feed is working.',
    path:'/portal/updates',audience:'self',userId:c.get('session').id,sessionId:c.get('session').sessionId}))
  c.executionCtx.waitUntil(runOutbox(c.env))
  return c.json({ok:true})
})
