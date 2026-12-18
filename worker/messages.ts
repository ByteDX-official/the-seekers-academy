import { Hono } from 'hono'
import { z } from 'zod'
import { key, language, name, note } from '../shared/domain'
import { audienceRoles, categories, destinations } from '../shared/notifications'
import { alert, customAudienceSql, runOutbox } from './alerts'
import { audit, db, digest, fail, json, now } from './core'
import type { AppContext, Ctx } from './core'

const selection=z.array(key).max(40).default([])
const audience=z.object({
  role:z.enum(audienceRoles),classes:selection,batches:selection,students:selection,parents:selection,families:selection,
}).refine(value=>value.parents.length===0||value.role==='parent','Choose Parents to send directly to a parent')
const variant=z.object({title:name,body:note.min(1)})
const message=variant.extend({
  id:key,category:z.enum(categories),audience,optional:z.boolean().default(false),
  destination:z.enum(['updates','attendance','learning','tests','fees']).default('updates'),
  attachment:key.nullable().default(null),announcement:key.nullable().default(null),
  variants:z.partialRecord(language,variant).default({}),
}).refine(value=>value.destination!=='fees'||value.audience.role==='parent','Choose Parents for fee messages')

const recipients=async(c:Ctx,scope:z.infer<typeof audience>,optional:boolean)=>db(c).one<{count:number}>(`
  SELECT COUNT(*) count FROM users u CROSS JOIN (SELECT ? audience,? optional) m WHERE ${customAudienceSql}`,
  JSON.stringify(scope),Number(optional))
const optionalCategory=(category:string)=>['Study Motivation','Code Minor / Computer Course'].includes(category)
export const messages=new Hono<AppContext>()
messages.get('/messages',async c=>{
  const database=db(c)
  const [students,parents,families,classes,batches,announcements,history]=await Promise.all([
    database.all(`SELECT s.id,u.name FROM students s JOIN users u ON u.id=s.user_id WHERE s.status='active' ORDER BY u.name LIMIT 250`),
    database.all(`SELECT u.id,u.name FROM users u WHERE u.role='parent' AND u.status='active' ORDER BY u.name LIMIT 250`),
    database.all('SELECT id,name FROM families ORDER BY name LIMIT 200'),
    database.all('SELECT id,name FROM classes ORDER BY name LIMIT 100'),
    database.all('SELECT id,name,class_id FROM batches ORDER BY name LIMIT 100'),
    database.all("SELECT id,title name FROM announcements WHERE status='published' ORDER BY published_at DESC LIMIT 60"),
    database.all(`SELECT m.id,m.category,m.audience,m.sent_at,n.title,n.body,
      (SELECT COUNT(*) FROM notification_recipients r WHERE r.notification_id=n.id) recipient_count,
      (SELECT COUNT(*) FROM notification_recipients r WHERE r.notification_id=n.id AND r.read_at IS NOT NULL) read_count
      FROM custom_messages m JOIN notifications n ON n.kind='custom' AND n.reference_id=m.id ORDER BY m.sent_at DESC LIMIT 50`),
  ])
  return c.json({students,parents,families,classes,batches,announcements,history})
})
messages.post('/messages/preview',async c=>{
  const data=await json(c,z.object({audience,optional:z.boolean(),category:z.enum(categories)}))
  return c.json({count:(await recipients(c,data.audience,data.optional||optionalCategory(data.category)))?.count??0})
})
messages.post('/messages',async c=>{
  const data=await json(c,message)
  const database=db(c)
  const fingerprint=await digest(JSON.stringify(data))
  const existing=()=>database.one<{fingerprint:string}>('SELECT fingerprint FROM custom_messages WHERE id=?',data.id)
  const prior=await existing()
  if(prior) {
    if(prior.fingerprint!==fingerprint) return fail(409,'This message was already sent. Start a new message.')
    return c.json({id:data.id})
  }
  const actor=c.get('session').id
  if(data.attachment&&!await database.one(`SELECT a.id FROM attachments a WHERE a.id=? AND a.uploader=? AND a.purpose='private'
    AND NOT EXISTS(SELECT 1 FROM payment_proofs p WHERE p.attachment_id=a.id)`,data.attachment,actor)) {
    return fail(404,'Attachment unavailable')
  }
  if(data.announcement&&!await database.one("SELECT id FROM announcements WHERE id=? AND status='published'",data.announcement)) {
    return fail(404,'Notice unavailable')
  }
  const optional=data.optional||optionalCategory(data.category)
  if(!(await recipients(c,data.audience,optional))?.count) return fail(422,'No profiles match this audience.')
  try {
    await database.batch([
      database.stmt('INSERT INTO custom_messages VALUES(?,?,?,?,?,?,?,?,?,?)',data.id,fingerprint,data.category,
        JSON.stringify(data.audience),JSON.stringify(data.variants),data.attachment,data.announcement,Number(optional),actor,now()),
      ...alert(c,{eventKey:'custom:'+data.id,kind:'custom',audience:'custom',title:data.title,body:data.body,
        path:destinations[data.destination],reference:data.id}),
      audit(c,'send','custom_message',data.id),
    ])
  } catch(error) {
    if((await existing())?.fingerprint===fingerprint) return c.json({id:data.id})
    throw error
  }
  c.executionCtx.waitUntil(runOutbox(c.env))
  return c.json({id:data.id},201)
})
