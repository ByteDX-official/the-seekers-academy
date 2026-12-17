import { buildPushPayload } from '@block65/webcrypto-web-push'
import { Hono } from 'hono'
import { z } from 'zod'
import { key } from '../shared/domain'
import { cursor, db, fail, from64, digest, json, now, requireRole, uid } from './core'
import type { AppContext, Ctx, Env } from './core'

type Audience = 'family' | 'learning' | 'announcement' | 'self' | 'owner'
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
    case 'announcement':
      eligible=`EXISTS(SELECT 1 FROM announcements a WHERE a.id=? AND (a.promotional=0 OR u.promotional=1)
        AND (NOT EXISTS(SELECT 1 FROM announcement_targets at WHERE at.announcement_id=a.id) OR EXISTS(
          SELECT 1 FROM announcement_targets at JOIN student_enrollments e ON e.class_id=at.class_id
          JOIN students s ON s.id=e.student_id WHERE at.announcement_id=a.id AND e.ended_on IS NULL AND s.status='active'
          AND (s.user_id=u.id OR EXISTS(SELECT 1 FROM guardian_student_links gl WHERE gl.student_id=s.id AND gl.guardian_id=u.id))
        )))`; args=[event.reference]; break
    case 'family':
    case 'learning':
      eligible=`EXISTS(SELECT 1 FROM students s WHERE s.id=? AND s.status='active' AND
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
    SELECT lower(hex(randomblob(16))),r.notification_id,p.id,? FROM notification_recipients r
    JOIN device_sessions d ON d.user_id=r.user_id JOIN push_subscriptions p ON p.session_id=d.id
    WHERE r.notification_id=? AND d.revoked_at IS NULL AND d.expires_at>? AND d.idle_until>? AND (? IS NULL OR d.id=?)`,
    time,noticeId,time,time,event.sessionId??null,event.sessionId??null))
  return statements
}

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
export function makePush(env:Env, endpoint:string, p256dh:string, auth:string, topic?:string) {
  if(!trustedEndpoint(endpoint) || !env.VAPID_SUBJECT || !env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) throw new Error('Push configuration unavailable')
  return buildPushPayload({
    data: JSON.stringify({ title:'The Seeker’s Academy', body:'You have a new academy update.', path:'/portal/updates' }),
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
    const sub=await database.one<{endpoint:string;p256dh:string;auth:string}>(`SELECT p.endpoint,p.p256dh,p.auth
      FROM push_subscriptions p JOIN device_sessions d ON d.id=p.session_id JOIN users u ON u.id=d.user_id
      JOIN notification_recipients r ON r.user_id=u.id JOIN notifications n ON n.id=r.notification_id
      WHERE p.id=? AND n.id=? AND d.revoked_at IS NULL AND d.expires_at>? AND d.idle_until>? AND u.status='active'
      ${recipientScope}
      AND (n.kind<>'fee' OR EXISTS(SELECT 1 FROM fee_invoices i WHERE i.id=n.reference_id AND i.paid<i.amount))
      AND (n.kind<>'announcement' OR EXISTS(SELECT 1 FROM announcements a WHERE a.id=n.reference_id AND a.status='published'
        AND n.event_key='announcement:'||a.id||':'||a.version AND (a.promotional=0 OR u.promotional=1)
        AND (NOT EXISTS(SELECT 1 FROM announcement_targets t WHERE t.announcement_id=a.id) OR EXISTS(
          SELECT 1 FROM announcement_targets t JOIN student_enrollments e ON e.class_id=t.class_id AND e.ended_on IS NULL
          JOIN students s ON s.id=e.student_id AND s.status='active' WHERE t.announcement_id=a.id
            AND (s.user_id=u.id OR EXISTS(SELECT 1 FROM guardian_student_links g WHERE g.student_id=s.id AND g.guardian_id=u.id))
        ))))`,
      job.subscription_id,job.notification_id,time,time)
    let state='skipped'
    let status:number|null=null
    if (sub && trustedEndpoint(sub.endpoint) && job.attempts<=5) {
      try {
        const topic=(await digest(job.notification_id)).slice(0,32)
        const request=await makePush(env,sub.endpoint,sub.p256dh,sub.auth,topic)
        const result=await send(sub.endpoint,{...request,redirect:'manual',signal:AbortSignal.timeout(8000)})
        status=result.status
        state=result.ok?'accepted':(status===429 || status>=500)?'queued':'failed'
        if (status===404 || status===410) await database.run('DELETE FROM push_subscriptions WHERE id=?',job.subscription_id)
      } catch { state='queued' }
      if(state==='queued' && job.attempts>=5) state='failed'
    }
    await database.run('UPDATE outbox_jobs SET state=?,last_status=?,available_at=?,lease_until=NULL,lease_token=NULL WHERE id=? AND lease_token=?',
      state,status,time+Math.min(3_600_000,60_000*2**job.attempts),job.id,lease)
  }
}

export const alerts=new Hono<AppContext>()
alerts.use('*',async(c,next)=>{requireRole(c,'owner','parent','student');await next()})
const scope=`${recipientScope}
  AND (n.kind<>'announcement' OR EXISTS(SELECT 1 FROM announcements a WHERE a.id=n.reference_id AND a.status='published' AND n.event_key='announcement:'||a.id||':'||a.version
    AND (a.promotional=0 OR EXISTS(SELECT 1 FROM users u WHERE u.id=r.user_id AND u.promotional=1))))`
async function unreadCount(c:Ctx) {
  const row=await db(c).one<{total:number}>(`SELECT COUNT(*) total FROM notification_recipients r JOIN notifications n ON n.id=r.notification_id
    WHERE r.user_id=? AND r.read_at IS NULL ${scope}`,c.get('session').id)
  return row?.total??0
}
alerts.get('/unread',async c=>c.json({unread:await unreadCount(c)}))
alerts.get('/',async c=>{
  const before=cursor(c)
  const rows=await db(c).all<{page:string}>(`SELECT n.id,n.kind,n.title,n.body,n.path,n.student_id,n.created_at,r.read_at,n.owner_only,
    CASE WHEN n.owner_only=1 THEN (SELECT u.name FROM students s JOIN users u ON u.id=s.user_id WHERE s.id=n.student_id) END student_name,
    printf('%015d',n.created_at)||n.id page
    FROM notification_recipients r JOIN notifications n ON n.id=r.notification_id
    WHERE r.user_id=? ${scope} AND (?='' OR printf('%015d',n.created_at)||n.id<?)
    ORDER BY n.created_at DESC,n.id DESC LIMIT 41`,c.get('session').id,before,before)
  return c.json({rows:rows.slice(0,40),next:rows.length===41?rows[39].page:null,unread:await unreadCount(c)})
})
alerts.post('/:id/read',async c=>{
  const id=key.parse(c.req.param('id'))
  const user=c.get('session').id
  const result=await db(c).run(`UPDATE notification_recipients SET read_at=COALESCE(read_at,?) WHERE user_id=? AND notification_id=?
    AND EXISTS(SELECT 1 FROM notifications n JOIN notification_recipients r ON r.notification_id=n.id WHERE n.id=? AND r.user_id=? ${scope})`,now(),user,id,id,user)
  if(!result.meta.changes) fail(404,'Notification unavailable')
  return c.json({ok:true})
})
export const push=new Hono<AppContext>()
push.use('*',async(c,next)=>{requireRole(c,'owner','parent','student');await next()})
push.get('/config',c=>c.json({enabled:c.env.PUSH_ENABLED==='true' && Boolean(c.env.VAPID_PUBLIC_KEY),publicKey:c.env.PUSH_ENABLED==='true'?c.env.VAPID_PUBLIC_KEY:null}))
push.put('/subscription',async c=>{
  if(c.env.PUSH_ENABLED!=='true') fail(409,'Push is disabled. Your in-app updates are available.')
  const data=await json(c,z.object({endpoint:z.string().max(2048).refine(trustedEndpoint,'Unsupported push provider'),
    keys:z.object({p256dh:z.string().regex(/^B[A-Za-z0-9_-]{86}$/u),auth:z.string().regex(/^[A-Za-z0-9_-]{22}$/u)})}))
  try { await crypto.subtle.importKey('raw',from64(data.keys.p256dh),{name:'ECDH',namedCurve:'P-256'},false,[]) }
  catch { fail(422,'Invalid subscription key') }
  await db(c).batch([
    db(c).stmt('DELETE FROM push_subscriptions WHERE session_id=? AND endpoint<>?',c.get('session').sessionId,data.endpoint),
    db(c).stmt(`INSERT INTO push_subscriptions VALUES(?,?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET
      id=CASE WHEN push_subscriptions.session_id=excluded.session_id THEN push_subscriptions.id ELSE excluded.id END,
      session_id=excluded.session_id,p256dh=excluded.p256dh,auth=excluded.auth,created_at=excluded.created_at`,
      uid(),c.get('session').sessionId,data.endpoint,data.keys.p256dh,data.keys.auth,now()),
  ])
  return c.json({ok:true})
})
push.delete('/subscription',async c=>{
  await db(c).run('DELETE FROM push_subscriptions WHERE session_id=?',c.get('session').sessionId)
  return c.json({ok:true})
})
push.post('/test',async c=>{
  const id=uid()
  await db(c).batch(alert(c,{eventKey:'test:'+id,kind:'test',title:'Notification test',body:'Your in-app notification feed is working.',
    path:'/portal/updates',audience:'self',userId:c.get('session').id,sessionId:c.get('session').sessionId}))
  c.executionCtx.waitUntil(runOutbox(c.env))
  return c.json({ok:true})
})
