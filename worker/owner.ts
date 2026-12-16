import { Hono } from 'hono'
import { z } from 'zod'
import { dateOnly, ids, key, money, name, note, pkDate } from '../shared/domain'
import { audit, cursor, db, digest, fail, json, now, placeholders, requireRecent, requireRole, token, uid } from './core'
import type { AppContext, Ctx } from './core'
import { revokeDevice } from './auth'

export const owner = new Hono<AppContext>()
owner.use('*', async (c,next) => { requireRole(c,'owner'); await next() })
const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/u)
const settings = z.object({
  name, director: name, introduction: note, whatsapp: z.string().regex(/^(?:\+?[1-9]\d{8,14})?$/u),
  address: note, working_days: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  session_start: time, session_end: time, late_at: time, absent_review: time,
  checkout: z.boolean(), payment_details: note, payment_qr: key.nullable().default(null),
  reminder_days: z.array(z.number().int().min(-14).max(90)).max(12),
}).refine(s => s.session_start <= s.late_at && s.late_at <= s.absent_review && s.absent_review <= s.session_end, 'Check the session and threshold times')
const bool = (value: unknown) => Boolean(value)
export async function readSettings(c: Ctx) {
  return db(c).one<{
    id: number; name: string; director: string; introduction: string; whatsapp: string; address: string; working_days: string;
    session_start: string; session_end: string; late_at: string; absent_review: string; checkout: number;
    payment_details: string; payment_qr: string | null; reminder_days: string; configured: number
  }>('SELECT * FROM academy_settings WHERE id=1')
}
owner.get('/overview', async c => {
  const day = pkDate()
  const database = db(c)
  const [stats, activity, notice, settings] = await Promise.all([
    database.one(`SELECT (SELECT COUNT(*) FROM students WHERE status='active') roster,
      (SELECT EXISTS(SELECT 1 FROM students WHERE id LIKE 'demo-%')) demo,
      (SELECT COUNT(*) FROM attendance_records a JOIN students s ON s.id=a.student_id WHERE day=? AND a.status IN ('present','late') AND s.status='active') attended,
      (SELECT COUNT(*) FROM attendance_records a JOIN students s ON s.id=a.student_id WHERE day=? AND s.status='active') marked,
      (SELECT COUNT(*) FROM daily_reports WHERE day=?) reports,
      (SELECT COUNT(*) FROM fee_invoices WHERE paid<amount AND due_on<=?) fees,
      (SELECT COUNT(*) FROM leave_requests WHERE status='pending') leave_count,
      (SELECT COUNT(*) FROM outbox_jobs WHERE state IN ('queued','attempting')) jobs`,day,day,day,day),
    database.all(`SELECT 'attendance' kind,a.status title,u.name detail,a.marked_at created_at FROM attendance_records a
      JOIN students s ON s.id=a.student_id JOIN users u ON u.id=s.user_id WHERE day=?
      UNION ALL SELECT 'learning', 'Learning report published',u.name,r.published_at FROM daily_reports r
      JOIN students s ON s.id=r.student_id JOIN users u ON u.id=s.user_id WHERE day=? ORDER BY created_at DESC LIMIT 5`, day,day),
    database.one("SELECT id,title,body FROM announcements WHERE status='published' ORDER BY pinned DESC,published_at DESC LIMIT 1"),
    readSettings(c),
  ])
  return c.json({ day, stats, activity, notice, configured: bool(settings?.configured), session: { starts: settings?.session_start, ends: settings?.session_end } })
})
owner.get('/settings', async c => {
  const saved = await readSettings(c)
  if (!saved) return fail(404,'Settings unavailable')
  const [holidays, classes, batches, subjects, versions, units, exams, plans] = await Promise.all([
    db(c).all('SELECT day,label FROM holidays ORDER BY day LIMIT 100'),
    db(c).all('SELECT id,name,listed FROM classes ORDER BY name LIMIT 100'),
    db(c).all('SELECT id,class_id,name FROM batches ORDER BY name LIMIT 100'),
    db(c).all('SELECT id,class_id,name,weight FROM subjects ORDER BY name LIMIT 100'),
    db(c).all('SELECT id,subject_id,name FROM curriculum_versions ORDER BY name LIMIT 100'),
    db(c).all('SELECT id,version_id,title,weight FROM curriculum_units ORDER BY rowid LIMIT 300'),
    db(c).all('SELECT id,class_id,title,day FROM exams ORDER BY day LIMIT 100'),
    db(c).all('SELECT id,class_id,title,notes FROM teaching_plans ORDER BY rowid DESC LIMIT 100'),
  ])
  return c.json({ settings: { ...saved, checkout: bool(saved.checkout), working_days: JSON.parse(saved.working_days), reminder_days: JSON.parse(saved.reminder_days) }, holidays, classes, batches, subjects, versions, units, exams, plans })
})
owner.put('/settings', async c => {
  const data = await json(c,settings)
  if (data.payment_qr && !await db(c).one("SELECT id FROM attachments WHERE id=? AND uploader=? AND mime LIKE 'image/%'",data.payment_qr,c.get('session').id)) fail(422,'Upload a verified QR image first')
  await db(c).batch([
    db(c).stmt(`UPDATE academy_settings SET name=?,director=?,introduction=?,whatsapp=?,address=?,working_days=?,session_start=?,session_end=?,
      late_at=?,absent_review=?,checkout=?,payment_details=?,payment_qr=?,reminder_days=?,configured=1 WHERE id=1`,
      data.name,data.director,data.introduction,data.whatsapp,data.address,JSON.stringify([...new Set(data.working_days)]),data.session_start,data.session_end,
      data.late_at,data.absent_review,Number(data.checkout),data.payment_details,data.payment_qr,JSON.stringify([...new Set(data.reminder_days)])),
    audit(c,'update','settings','1'),
  ])
  return c.json({ ok: true })
})
const catalogue = z.discriminatedUnion('kind',[
  z.object({kind:z.literal('class'),name,listed:z.boolean().default(false),id:key.optional()}),
  z.object({kind:z.literal('batch'),name,classId:key}),
  z.object({kind:z.literal('subject'),name,classId:key,weight:z.number().int().min(1).max(100).default(1)}),
  z.object({kind:z.literal('version'),name,subjectId:key}),
  z.object({kind:z.literal('unit'),name,versionId:key,weight:z.number().int().min(1).max(2000)}),
  z.object({kind:z.literal('exam'),name,classId:key,day:dateOnly}),
  z.object({kind:z.literal('holiday'),name,day:dateOnly}),
  z.object({kind:z.literal('plan'),name,classId:key,notes:note}),
])
owner.post('/catalogue',async c => {
  const data = await json(c,catalogue)
  const database = db(c)
  const id = uid()
  let statement: D1PreparedStatement
  switch(data.kind) {
    case 'class': statement = data.id ? database.stmt('UPDATE classes SET name=?,listed=? WHERE id=?',data.name,Number(data.listed),data.id)
      : database.stmt('INSERT INTO classes VALUES(?,?,?)',id,data.name,Number(data.listed)); break
    case 'batch': statement = database.stmt('INSERT INTO batches VALUES(?,?,?)',id,data.classId,data.name); break
    case 'subject': statement = database.stmt('INSERT INTO subjects VALUES(?,?,?,?)',id,data.classId,data.name,data.weight); break
    case 'version': statement = database.stmt('INSERT INTO curriculum_versions VALUES(?,?,?)',id,data.subjectId,data.name); break
    case 'unit':
      if (await database.one("SELECT 1 FROM student_subjects WHERE version_id=?",data.versionId)) fail(409,'Create a new curriculum version before adding units')
      statement = database.stmt(`INSERT INTO curriculum_units SELECT ?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM student_subjects WHERE version_id=?)`,
        id,data.versionId,data.name,data.weight,data.versionId); break
    case 'exam': statement = database.stmt('INSERT INTO exams VALUES(?,?,?,?)',id,data.classId,data.name,data.day); break
    case 'holiday': statement = database.stmt('INSERT INTO holidays VALUES(?,?) ON CONFLICT(day) DO UPDATE SET label=excluded.label',data.day,data.name); break
    case 'plan': statement = database.stmt('INSERT INTO teaching_plans VALUES(?,?,?,?)',id,data.classId,data.name,data.notes); break
  }
  const result = await database.batch([statement,audit(c,'save',data.kind,data.kind==='class' ? data.id ?? id : id)])
  if (!result[0].meta.changes) fail(409,'The catalogue changed. Refresh before saving.')
  return c.json({id},201)
})
const assignment = z.object({ subjectId:key, versionId:key.nullable().default(null), baseline:z.number().min(0).max(100).nullable().default(null), completedUnits:z.array(key).max(60).default([]) })
const student = z.object({
  name, reference:key, familyId:key.optional(), familyName:name.optional(), classId:key, batchId:key.nullable().default(null),
  joinedOn:dateOnly, baselineOn:dateOnly.nullable().default(null), subjects:z.array(assignment).max(32).default([]),
  fee:z.object({anchor:z.number().int().min(1).max(31),dueWindow:z.number().int().min(1).max(31),amount:money,discount:money,
    start:dateOnly,paidThrough:dateOnly.nullable(),opening:money}).nullable().default(null),
}).refine(s => s.familyId || s.familyName,'Choose or name a family')
  .refine(s => s.joinedOn<=pkDate() && (!s.baselineOn || (s.baselineOn>=s.joinedOn && s.baselineOn<=pkDate())), 'Check joining and baseline dates')
  .refine(s => !s.fee || (s.fee.discount<=s.fee.amount && s.fee.start>=s.joinedOn),'Check fee dates and discount')
const rosterSql = `SELECT s.id,s.user_id,s.family_id,s.reference,s.joined_on,s.baseline_on,s.status,u.name,f.name family,
 e.class_id,e.batch_id,cl.name class_name FROM students s JOIN users u ON u.id=s.user_id
 JOIN families f ON f.id=s.family_id LEFT JOIN student_enrollments e ON e.student_id=s.id AND e.ended_on IS NULL
 LEFT JOIN classes cl ON cl.id=e.class_id`
owner.get('/students', async c => {
  const before = cursor(c)
  const search = '%'+(c.req.query('q') ?? '').slice(0,100)+'%'
  const students = await db(c).all<{id:string}>(rosterSql+" WHERE (?='' OR s.id>?) AND (u.name LIKE ? OR s.reference LIKE ?) ORDER BY s.id LIMIT 51",before,before,search,search)
  const [families, guardians] = await Promise.all([
    db(c).all('SELECT id,name FROM families ORDER BY name LIMIT 200'),
    db(c).all(`SELECT u.id,u.name,u.status,g.student_id FROM guardians p JOIN users u ON u.id=p.user_id
      LEFT JOIN guardian_student_links g ON g.guardian_id=u.id ORDER BY u.name LIMIT 400`),
  ])
  return c.json({ students: students.slice(0,50), next: students.length===51 ? students[49].id : null, families, guardians })
})
async function memberships(c:Ctx,classId:string,batchId:string|null) {
  const database=db(c)
  if (!await database.one('SELECT id FROM classes WHERE id=?',classId) ||
      (batchId && !await database.one('SELECT id FROM batches WHERE id=? AND class_id=?',batchId,classId))) fail(422,'Choose a valid class and batch')
}
export async function subjectAssignments(c:Ctx,enrollment:string,classId:string,choices:z.infer<typeof assignment>[],baseline:string|null) {
  const database = db(c)
  if (new Set(choices.map(s=>s.subjectId)).size!==choices.length) fail(422,'Select each subject once')
  const checks = await Promise.all(choices.map(async choice => {
    const subject = await database.one<{ weight:number }>('SELECT weight FROM subjects WHERE id=? AND class_id=?',choice.subjectId,classId)
    if (!subject || (choice.versionId && !await database.one('SELECT id FROM curriculum_versions WHERE id=? AND subject_id=?',choice.versionId,choice.subjectId))) {
      return fail(422,'Subject or curriculum does not match the class')
    }
    if ((choice.baseline!==null || choice.completedUnits.length) && !baseline) fail(422,'Enter the date of the documented baseline')
    return { choice, weight:subject.weight }
  }))
  const statements: D1PreparedStatement[]=[]
  for (const {choice,weight} of checks) {
    const id = uid()
    statements.push(database.stmt('INSERT INTO student_subjects VALUES(?,?,?,?,?)',id,enrollment,choice.subjectId,choice.versionId,weight))
    if (choice.completedUnits.length) {
      const units=await database.all<{id:string;weight:number}>('SELECT id,weight FROM curriculum_units WHERE version_id=?',choice.versionId)
      const selected=new Set(choice.completedUnits)
      const completed=units.filter(unit=>selected.has(unit.id))
      if (choice.baseline!==null || completed.length!==selected.size || selected.size!==choice.completedUnits.length) fail(422,'Choose valid units or an estimate')
      const percent=completed.reduce((total,unit)=>total+unit.weight,0)/units.reduce((total,unit)=>total+unit.weight,0)*100
      statements.push(database.stmt('INSERT INTO syllabus_progress VALUES(?,?,?,?,?,?)',id,'weighted',percent,percent===100?'completed':'coverage',baseline,now()))
      for (const unit of completed) statements.push(database.stmt('INSERT INTO progress_units VALUES(?,?)',id,unit.id))
    } else if (choice.baseline!==null) {
      statements.push(database.stmt('INSERT INTO syllabus_progress VALUES(?,?,?,?,?,?)',id,'estimated',choice.baseline,choice.baseline===100?'completed':'coverage',baseline,now()))
    }
  }
  return statements
}
async function studentStatements(c:Ctx,data:z.infer<typeof student>) {
  const database=db(c)
  await memberships(c,data.classId,data.batchId)
  const id=uid(), user=uid(), enrollment=uid(), family=data.familyId ?? uid()
  const statements=[
    database.stmt("INSERT INTO users(id,role,name,language,created_at) VALUES(?,'student',?,'en',?)", user,data.name,now()),
    database.stmt("INSERT INTO students VALUES(?,?,?,?,?,?,'active')",id,user,family,data.reference,data.joinedOn,data.baselineOn),
    database.stmt('INSERT INTO student_enrollments VALUES(?,?,?,?,?,NULL)',enrollment,id,data.classId,data.batchId,data.joinedOn),
    ...await subjectAssignments(c,enrollment,data.classId,data.subjects,data.baselineOn),
    audit(c,'create','student',id),
  ]
  if (!data.familyId) statements.unshift(database.stmt('INSERT INTO families VALUES(?,?)',family,data.familyName))
  if (data.fee) {
    const fee=data.fee
    statements.push(database.stmt('INSERT INTO fee_plans VALUES(?,?,?,?,?,?,?)',id,fee.anchor,fee.dueWindow,fee.amount,fee.discount,fee.start,fee.paidThrough))
    if(fee.opening) statements.push(database.stmt("INSERT INTO fee_invoices(id,student_id,cycle_start,cycle_end,due_on,amount,kind) VALUES(?,?,?,?,?,?,'opening')",uid(),id,fee.start,fee.start,fee.start,fee.opening))
  }
  return {id,statements}
}
owner.post('/students',async c => {
  const result=await studentStatements(c,await json(c,student))
  await db(c).batch(result.statements)
  return c.json({id:result.id},201)
})
owner.post('/students/import',async c => {
  const {rows,commit}=await json(c,z.object({rows:z.array(student).min(1).max(12),commit:z.boolean()}))
  const references=rows.map(row=>row.reference)
  if(new Set(references).size!==references.length) fail(422,'The CSV contains duplicate student references')
  if(await db(c).one(`SELECT id FROM students WHERE reference IN (${placeholders(references)})`,...references)) fail(409,'A student reference already exists')
  const prepared=await Promise.all(rows.map(row=>studentStatements(c,row)))
  if(commit) await db(c).batch(prepared.flatMap(row=>row.statements))
  return c.json({rows:rows.map(row=>({name:row.name,reference:row.reference,joinedOn:row.joinedOn})),committed:commit},commit?201:200)
})
owner.get('/students/:id',async c=>{
  const id=key.parse(c.req.param('id'))
  const student = await db(c).one(rosterSql+' WHERE s.id=?',id)
  if (!student) fail(404,'Student unavailable')
  const [enrollments,subjects,fee]=await Promise.all([
    db(c).all(`SELECT e.id,e.started_on,e.ended_on,cl.name class_name FROM student_enrollments e
      JOIN classes cl ON cl.id=e.class_id WHERE e.student_id=? ORDER BY started_on DESC LIMIT 100`,id),
    db(c).all(`SELECT ss.id,ss.subject_id,ss.version_id,su.name,p.percent,p.mode,p.phase
      FROM student_subjects ss JOIN student_enrollments e ON e.id=ss.enrollment_id JOIN subjects su ON su.id=ss.subject_id
      LEFT JOIN syllabus_progress p ON p.student_subject_id=ss.id WHERE e.student_id=? AND e.ended_on IS NULL`,id),
    db(c).one('SELECT * FROM fee_plans WHERE student_id=?',id),
  ])
  return c.json({student,enrollments,subjects,fee})
})
owner.post('/students/:id/promote',async c=>{
  const id=key.parse(c.req.param('id'))
  const data=await json(c,z.object({classId:key,batchId:key.nullable().default(null),start:dateOnly,subjects:z.array(assignment).max(32)}))
  await memberships(c,data.classId,data.batchId)
  const enrollment=uid()
  const current=await db(c).one<{id:string;started_on:string}>('SELECT id,started_on FROM student_enrollments WHERE student_id=? AND ended_on IS NULL',id)
  if (!current || data.start<current.started_on || data.start>pkDate()) return fail(422,'Choose a valid promotion date')
  await db(c).batch([
    db(c).stmt('UPDATE student_enrollments SET ended_on=? WHERE id=? AND ended_on IS NULL',data.start,current.id),
    db(c).stmt('INSERT INTO student_enrollments VALUES(?,?,?,?,?,NULL)',enrollment,id,data.classId,data.batchId,data.start),
    ...await subjectAssignments(c,enrollment,data.classId,data.subjects,null),audit(c,'promote','student',id),
  ])
  return c.json({ok:true})
})
owner.post('/students/:id/subjects',async c=>{
  const id=key.parse(c.req.param('id'))
  const data=await json(c,z.object({subjects:z.array(assignment).min(1).max(32)}))
  const enrolled=await db(c).one<{id:string;class_id:string}>('SELECT id,class_id FROM student_enrollments WHERE student_id=? AND ended_on IS NULL',id)
  if(!enrolled) return fail(404,'Current enrollment unavailable')
  await db(c).batch([...await subjectAssignments(c,enrolled.id,enrolled.class_id,data.subjects,null),audit(c,'assign','subject',id)])
  return c.json({ok:true})
})
owner.patch('/students/:id/status',async c=>{
  const id=key.parse(c.req.param('id'))
  const {status}=await json(c,z.object({status:z.enum(['active','archived'])}))
  await db(c).batch([
    db(c).stmt('UPDATE students SET status=? WHERE id=?',status,id),
    db(c).stmt('UPDATE users SET status=? WHERE id=(SELECT user_id FROM students WHERE id=?)',status,id),
    ...status==='archived'?[
      db(c).stmt('UPDATE device_sessions SET revoked_at=? WHERE user_id=(SELECT user_id FROM students WHERE id=?)',now(),id),
      db(c).stmt('UPDATE activation_invites SET revoked_at=? WHERE user_id=(SELECT user_id FROM students WHERE id=?)',now(),id),
      db(c).stmt('DELETE FROM push_subscriptions WHERE session_id IN (SELECT d.id FROM device_sessions d JOIN students s ON s.user_id=d.user_id WHERE s.id=?)',id),
    ]:[],
    audit(c,status,'student',id),
  ])
  return c.json({ok:true})
})
owner.post('/guardians',async c=>{
  const data=await json(c,z.object({name,students:ids,verified:z.literal(true)}))
  const id=uid()
  await db(c).batch([
    db(c).stmt("INSERT INTO users(id,role,name,language,created_at) VALUES(?,'parent',?,'ur',?)",id,data.name,now()),
    db(c).stmt('INSERT INTO guardians VALUES(?,?)',id,now()),
    ...data.students.map(student=>db(c).stmt('INSERT INTO guardian_student_links VALUES(?,?,?)',id,student,now())),
    audit(c,'create','guardian',id),
  ])
  return c.json({id},201)
})
owner.put('/guardians/:id/links',async c=>{
  const id=key.parse(c.req.param('id'))
  const data=await json(c,z.object({students:z.array(key).max(40),verified:z.literal(true)}))
  await db(c).batch([
    db(c).stmt('DELETE FROM guardian_student_links WHERE guardian_id=?',id),
    ...[...new Set(data.students)].map(student=>db(c).stmt('INSERT INTO guardian_student_links VALUES(?,?,?)',id,student,now())),
    audit(c,'replace_links','guardian',id),
  ])
  return c.json({ok:true})
})
owner.get('/devices',async c=>{
  const before=cursor(c)
  const devices=await db(c).all<{id:string}>(`SELECT d.id,d.label,d.created_at,d.seen_at,d.expires_at,d.revoked_at,u.name,u.role
    FROM device_sessions d JOIN users u ON u.id=d.user_id WHERE (?='' OR d.id>?) ORDER BY d.id LIMIT 51`,before,before)
  const invites=await db(c).all(`SELECT i.id,u.name,i.role,i.expires_at,i.consumed_by,i.revoked_at FROM activation_invites i JOIN users u ON u.id=i.user_id ORDER BY i.created_at DESC LIMIT 50`)
  return c.json({devices:devices.slice(0,50),next:devices.length===51?devices[49].id:null,invites})
})
owner.post('/devices/:id/revoke',async c=>{
  requireRecent(c)
  const id=key.parse(c.req.param('id'))
  if(c.get('session').sessionId===id) fail(422,'Use sign out for your current device')
  await revokeDevice(c,id)
  await audit(c,'revoke','device',id).run()
  return c.json({ok:true})
})
owner.post('/invites',async c=>{
  requireRecent(c)
  const {userId,hours}=await json(c,z.object({userId:key,hours:z.number().int().min(1).max(168).default(48)}))
  const raw=token(), id=uid(), expiresAt=now()+hours*3_600_000
  const result=await db(c).run(`INSERT INTO activation_invites(id,digest,user_id,role,expires_at,created_at)
    SELECT ?,?,id,role,?,? FROM users WHERE id=? AND role IN ('parent','student') AND status='active'`,id,await digest(raw),expiresAt,now(),userId)
  if(!result.meta.changes) fail(404,'Active guardian or student unavailable')
  await audit(c,'create','invite',id).run()
  return c.json({id,expiresAt,link:c.env.APP_ORIGIN+'/activate#'+raw},201)
})
owner.post('/invites/:id/revoke',async c=>{
  requireRecent(c)
  const id=key.parse(c.req.param('id'))
  await db(c).batch([db(c).stmt('UPDATE activation_invites SET revoked_at=? WHERE id=? AND consumed_by IS NULL',now(),id),audit(c,'revoke','invite',id)])
  return c.json({ok:true})
})
owner.get('/audit',async c=>{
  const before=cursor(c)
  const rows=await db(c).all<{page:string}>(`SELECT a.id,a.action,a.entity,a.entity_id,a.created_at,u.name,printf('%015d',a.created_at)||a.id page
    FROM audit_logs a LEFT JOIN users u ON u.id=a.actor WHERE (?='' OR printf('%015d',a.created_at)||a.id<?)
    ORDER BY a.created_at DESC,a.id DESC LIMIT 51`,before,before)
  return c.json({rows:rows.slice(0,50),next:rows.length===51?rows[49].page:null})
})
