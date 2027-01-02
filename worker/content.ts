import { webVersion } from '../shared/build'
import { Hono } from 'hono'
import { z } from 'zod'
import { dateOnly, key, money, name, note, pkDate } from '../shared/domain'
import { audit, client, cursor, db, fail, json, now, placeholders, requireRole, safeLink, throttle, uid } from './core'
import type { AppContext } from './core'
import { alert, runOutbox } from './alerts'
import { ownerAttachment } from './academics'
import { serveAttachment } from './files'

export const notices=new Hono<AppContext>()
notices.use('*',async(c,next)=>{requireRole(c,'owner','parent','student');await next()})
notices.get('/',async c=>{
  const user=c.get('session')
  const before=cursor(c)
  const selected=c.req.query('notice')
  const id=selected?key.parse(selected):null
  const rows=await db(c).all<{page:string}>(`SELECT a.id,a.title,a.body,a.link,a.attachment_id,a.pinned,a.promotional,a.published_at,a.version,
    (SELECT json_group_array(cl.name) FROM announcement_targets at JOIN classes cl ON cl.id=at.class_id WHERE at.announcement_id=a.id) targets,
    (r.version=a.version AND r.read_at IS NOT NULL) acknowledged,
    a.pinned||printf('%015d',a.published_at)||a.id page FROM announcements a
    LEFT JOIN announcement_reads r ON r.announcement_id=a.id AND r.user_id=?
    WHERE a.status='published' AND (? IS NULL OR a.id=?) AND (?='' OR a.pinned||printf('%015d',a.published_at)||a.id<?)
    ORDER BY a.pinned DESC,a.published_at DESC,a.id DESC LIMIT 41`,user.id,id,id,before,before)
  return c.json({rows:rows.slice(0,40),next:rows.length===41?rows[39].page:null})
})
notices.post('/:id/read',async c=>{
  const id=key.parse(c.req.param('id'))
  const result=await db(c).run(`INSERT INTO announcement_reads SELECT id,?,version,? FROM announcements WHERE id=? AND status='published'
    ON CONFLICT(announcement_id,user_id) DO UPDATE SET version=excluded.version,read_at=excluded.read_at`,c.get('session').id,now(),id)
  if(!result.meta.changes) fail(404,'Notice unavailable')
  return c.json({ok:true})
})
export const ownerContent=new Hono<AppContext>()
ownerContent.get('/notices',async c=>{
  const rows=await db(c).all(`SELECT a.id,a.title,a.body,a.link,a.attachment_id,a.pinned,a.promotional,a.status,a.version,a.published_at,
    (SELECT json_group_array(t.class_id) FROM announcement_targets t WHERE t.announcement_id=a.id) targets,
    (SELECT COUNT(*) FROM announcement_reads r WHERE r.announcement_id=a.id AND r.version=a.version) reads
    FROM announcements a ORDER BY a.pinned DESC,a.published_at DESC,a.rowid DESC LIMIT 80`)
  const [jobs,classes]=await Promise.all([
    db(c).all(`SELECT j.state,COUNT(*) total FROM outbox_jobs j GROUP BY j.state
      UNION ALL SELECT 'read',COUNT(*) FROM notification_recipients WHERE read_at IS NOT NULL`),
    db(c).all('SELECT id,name FROM classes ORDER BY name'),
  ])
  return c.json({rows,jobs,classes})
})
const target=z.object({classes:z.array(key).max(30).default([]),promotional:z.boolean().default(false)})
const audienceSql=(classes:string[])=>classes.length?`AND EXISTS(SELECT 1 FROM student_enrollments e JOIN students s ON s.id=e.student_id
  WHERE e.class_id IN (${placeholders(classes)}) AND e.ended_on IS NULL AND s.status='active' AND (s.user_id=u.id OR EXISTS(
    SELECT 1 FROM guardian_student_links l WHERE l.student_id=s.id AND l.guardian_id=u.id)))`:''
ownerContent.post('/notices/preview',async c=>{
  const data=await json(c,target)
  const result=await db(c).one(`SELECT COUNT(*) accounts,SUM((SELECT COUNT(*) FROM push_subscriptions p JOIN device_sessions d ON d.id=p.session_id
    WHERE d.user_id=u.id AND d.revoked_at IS NULL AND d.idle_until>? AND d.expires_at>?)) devices FROM users u
    WHERE u.status='active' AND (?=0 OR u.promotional=1) ${audienceSql(data.classes)}`,now(),now(),Number(data.promotional),...data.classes)
  return c.json(result)
})
ownerContent.post('/notices',async c=>{
  const data=await json(c,target.extend({id:key.optional(),title:name,body:note.min(1),link:z.string().max(1500).refine(safeLink,'Enter a vetted HTTPS URL').nullable(),
    attachmentId:key.nullable(),pinned:z.boolean(),status:z.enum(['draft','published','archived']),confirmed:z.boolean().default(false)}))
  if(data.status==='published' && !data.confirmed) fail(422,'Confirm that the notice contains general academy information only')
  await ownerAttachment(c,data.attachmentId)
  const database=db(c), id=data.id??uid(), operation=uid(), classes=[...new Set(data.classes)]
  const first=await database.one<{status:string;version:number}>('SELECT status,version FROM announcements WHERE id=?',id)
  const version=(first?.version??0)+1
  const writes=[database.stmt(`INSERT INTO announcements(id,title,body,link,attachment_id,pinned,promotional,status,published_at,version,operation_id) VALUES(?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET title=excluded.title,body=excluded.body,link=excluded.link,attachment_id=excluded.attachment_id,
    pinned=excluded.pinned,promotional=excluded.promotional,status=excluded.status,published_at=excluded.published_at,version=excluded.version,operation_id=excluded.operation_id
    WHERE announcements.version=?`,id,data.title,data.body,data.link,data.attachmentId,Number(data.pinned),Number(data.promotional),
    data.status,data.status==='published'?now():null,version,operation,first?.version??0)]
  const notConflicted='EXISTS(SELECT 1 FROM announcements WHERE id=? AND operation_id=?)'
  writes.push(database.stmt('DELETE FROM announcement_targets WHERE announcement_id=? AND '+notConflicted,id,id,operation))
  for(const classId of classes) writes.push(database.stmt('INSERT INTO announcement_targets SELECT ?,? WHERE '+notConflicted,id,classId,id,operation))
  if(data.status==='published') writes.push(...alert(c,{eventKey:'announcement:'+id+':'+version,kind:'announcement',title:data.title,body:'Open the academy feed to read the notice.',
    audience:'announcement',path:'/portal/updates',reference:id,guard:{sql:notConflicted,params:[id,operation]}}))
  writes.push(audit(c,data.status,'announcement',id))
  const results=await database.batch(writes)
  if(!results[0].meta.changes) fail(409,'Another edit was saved. Refresh this notice.')
  c.executionCtx.waitUntil(runOutbox(c.env))
  return c.json({id},201)
})
export const publicApi=new Hono<AppContext>()
publicApi.get('/web-release',c=>c.json({version:webVersion}))
publicApi.get('/profile',async c=>{
  const [profile,classes,achievements,courses,promotions]=await Promise.all([
    db(c).one('SELECT name,director,introduction,whatsapp,address,session_start,session_end FROM academy_settings WHERE id=1'),
    db(c).all('SELECT name FROM classes WHERE listed=1 ORDER BY name LIMIT 100'),
    db(c).all('SELECT id,title,description,(photo_id IS NOT NULL AND photo_consent=1) photo FROM achievements WHERE published=1 AND (identifiable=0 OR consent_on IS NOT NULL) ORDER BY rowid DESC LIMIT 50'),
    db(c).all('SELECT id,title,description,duration,fee,start_on,end_on,availability FROM course_offerings WHERE published=1 ORDER BY start_on LIMIT 80'),
    db(c).all('SELECT id,title,description,link FROM public_promotions WHERE published=1 ORDER BY updated_at DESC,id LIMIT 30'),
  ])
  return c.json({profile,classes,achievements,courses,promotions})
})
publicApi.get('/achievements/:id/photo',async c=>{
  const id=key.parse(c.req.param('id'))
  const file=await db(c).one<{id:string;uploader:string;name:string;mime:string;bytes:number;chunks:number;purpose:string}>(`
    SELECT a.id,a.uploader,a.name,a.mime,a.bytes,a.chunks,a.purpose FROM achievements ac JOIN attachments a ON a.id=ac.photo_id
    WHERE ac.id=? AND ac.published=1 AND ac.identifiable=1 AND ac.photo_consent=1 AND ac.consent_on<=?
    AND a.purpose='achievement_photo' AND a.mime='image/webp'`,id,pkDate())
  if(!file) return fail(404,'Attachment unavailable')
  return serveAttachment(c,file.id,file,true)
})
publicApi.post('/inquiries',async c=>{
  await throttle(c,'inquiry:'+client(c),8,3_600_000)
  const data=await json(c,z.object({courseId:key.nullable(),name,contact:z.string().trim().min(5).max(160),message:note.max(1000),consent:z.literal(true)}))
  if(data.courseId && !await db(c).one('SELECT id FROM course_offerings WHERE id=? AND published=1',data.courseId)) fail(404,'Course unavailable')
  await db(c).run('INSERT INTO inquiries VALUES(?,?,?,?,?,?,NULL)',uid(),data.courseId,data.name,data.contact,data.message,now())
  return c.json({ok:true},201)
})
ownerContent.get('/marketing',async c=>{
  const [achievements,courses,inquiries,promotions]=await Promise.all([
    db(c).all('SELECT id,title,description,identifiable,consent_on,published,photo_id,photo_consent FROM achievements ORDER BY rowid DESC LIMIT 80'),
    db(c).all('SELECT id,title,description,duration,fee,start_on,end_on,availability,published FROM course_offerings ORDER BY rowid DESC LIMIT 80'),
    db(c).all(`SELECT i.id,i.name,i.contact,i.message,i.created_at,i.closed_at,o.title course FROM inquiries i
      LEFT JOIN course_offerings o ON o.id=i.course_id ORDER BY i.created_at DESC LIMIT 80`),
    db(c).all('SELECT id,title,description,link,published FROM public_promotions ORDER BY updated_at DESC,id LIMIT 60'),
  ])
  return c.json({achievements,courses,inquiries,promotions})
})
const story=z.object({kind:z.literal('achievement'),id:key.optional(),title:name,description:note,identifiable:z.boolean(),consentOn:dateOnly.nullable(),published:z.boolean(),photoId:key.nullable().default(null),photoConsent:z.boolean().default(false)})
const course=z.object({kind:z.literal('course'),id:key.optional(),title:name,description:note,duration:name,fee:money,start:dateOnly.nullable(),end:dateOnly.nullable(),availability:name,published:z.boolean()})
const promotion=z.object({kind:z.literal('promotion'),id:key.optional(),title:name,description:note.min(1),
  link:z.string().max(1500).refine(safeLink,'Enter a vetted HTTPS URL').nullable(),published:z.boolean(),confirmed:z.boolean().default(false)})
ownerContent.post('/marketing',async c=>{
  const data=await json(c,z.discriminatedUnion('kind',[story,course,promotion]))
  const id=data.id??uid()
  const database=db(c)
  let write:D1PreparedStatement
  if(data.kind==='achievement') {
    if(data.published && data.identifiable && (!data.consentOn || data.consentOn>pkDate())) fail(422,'Record prior consent for an identifiable public achievement')
    if(data.photoId) {
      if(data.published && (!data.identifiable || !data.photoConsent)) fail(422,'Confirm owner and guardian consent before publishing a photo')
      if(!await database.one(`SELECT id FROM attachments WHERE id=? AND uploader=? AND purpose='achievement_photo'`,data.photoId,c.get('session').id)) fail(422,'Upload a dedicated public achievement photo')
    }
    write=database.stmt(`INSERT INTO achievements(id,title,description,identifiable,consent_on,published,photo_id,photo_consent)
      VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,description=excluded.description,
      identifiable=excluded.identifiable,consent_on=excluded.consent_on,published=excluded.published,photo_id=excluded.photo_id,photo_consent=excluded.photo_consent`,
      id,data.title,data.description,Number(data.identifiable),data.consentOn,Number(data.published),data.photoId,Number(data.photoConsent))

  } else if(data.kind==='promotion') {
    if(data.published&&!data.confirmed) fail(422,'Confirm the post contains only public academy information')
    write=database.stmt(`INSERT INTO public_promotions VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
      title=excluded.title,description=excluded.description,link=excluded.link,published=excluded.published,
      updated_at=excluded.updated_at,actor=excluded.actor`,id,data.title,data.description,data.link,Number(data.published),now(),c.get('session').id)
  } else {
    write=database.stmt(`INSERT INTO course_offerings VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,description=excluded.description,
      duration=excluded.duration,fee=excluded.fee,start_on=excluded.start_on,end_on=excluded.end_on,availability=excluded.availability,published=excluded.published`,
      id,data.title,data.description,data.duration,data.fee,data.start,data.end,data.availability,Number(data.published))
  }
  await database.batch([write,audit(c,'save',data.kind,id)])
  return c.json({id},201)
})
ownerContent.post('/marketing/inquiries/:id/close',async c=>{
  const id=key.parse(c.req.param('id'))
  await db(c).batch([db(c).stmt('UPDATE inquiries SET closed_at=COALESCE(closed_at,?) WHERE id=?',now(),id),audit(c,'close','inquiry',id)])
  return c.json({ok:true})
})
