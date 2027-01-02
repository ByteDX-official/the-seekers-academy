import { readinessStatus, studentReadinessSql } from './push-readiness'
import { saveLegacySubject } from './subjects'
import { Hono } from 'hono'
import { z } from 'zod'
import { dateOnly, ids, joiningHistory, key, money, name, note, pkDate, studyMode } from '../shared/domain'
import { activeStudents, operationalStudent, audit, cursor, db, digest, fail, json, now, placeholders, requireRecent, requireRole, token, uid } from './core'
import type { AppContext, Ctx } from './core'
import { revokeDevice } from './auth'

export const owner = new Hono<AppContext>()
owner.use('*', async (c,next) => { requireRole(c,'owner'); await next() })
const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/u)
const settings = z.object({
  name, director: name, introduction: note, whatsapp: z.string().regex(/^(?:\+?[1-9]\d{8,14})?$/u),
  address: note, working_days: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  session_start: time, session_end: time, late_at: time, absent_review: time,
  checkout: z.boolean(), notify_checkout:z.boolean().optional(), notify_leave:z.boolean().optional(), payment_details: note, payment_qr: key.nullable().default(null),
  reminder_days: z.array(z.number().int().min(-14).max(90)).max(12), overdue_reminder:z.boolean().optional(),
}).refine(s => s.session_start <= s.late_at && s.late_at <= s.absent_review && s.absent_review <= s.session_end, 'Check the session and threshold times')
const bool = (value: unknown) => Boolean(value)
export async function readSettings(c: Ctx) {
  return db(c).one<{
    id: number; name: string; director: string; introduction: string; whatsapp: string; address: string; working_days: string;
    session_start: string; session_end: string; late_at: string; absent_review: string; checkout: number;notify_checkout:number;notify_leave:number;
    payment_details: string; payment_qr: string | null; reminder_days: string; overdue_reminder:number; configured: number
  }>('SELECT * FROM academy_settings WHERE id=1')
}
owner.get('/overview', async c => {
  const day = pkDate()
  const database = db(c)
  const [stats, activity, notice, settings] = await Promise.all([
    database.one(`SELECT (SELECT COUNT(*) FROM students s WHERE ${operationalStudent()}) roster,
      (SELECT EXISTS(SELECT 1 FROM students WHERE id LIKE 'demo-%')) demo,
      (SELECT COUNT(*) FROM attendance_records a JOIN students s ON s.id=a.student_id WHERE day=? AND a.status IN ('present','late') AND ${operationalStudent()}) attended,
      (SELECT COUNT(*) FROM attendance_records a JOIN students s ON s.id=a.student_id WHERE day=? AND ${operationalStudent()}) marked,
      (SELECT COUNT(*) FROM daily_reports WHERE day=?) reports,
      (SELECT COUNT(*) FROM fee_invoices WHERE paid<amount AND due_on<=?) fees,
      (SELECT COUNT(*) FROM leave_requests WHERE status='pending') leave_count,
      (SELECT COUNT(*) FROM payment_proofs WHERE status='pending') proof_count,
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
    db(c).all(`SELECT s.id,s.class_id,COALESCE(m.name,s.name) name,s.weight,COALESCE(a.assignment,'default') assignment,a.master_id
      FROM subjects s LEFT JOIN class_subject_assignments a ON a.subject_id=s.id LEFT JOIN master_subjects m ON m.id=a.master_id
      ORDER BY name COLLATE NOCASE`),
    db(c).all('SELECT id,subject_id,name FROM curriculum_versions ORDER BY name LIMIT 100'),
    db(c).all('SELECT id,version_id,title,weight FROM curriculum_units ORDER BY rowid LIMIT 300'),
    db(c).all('SELECT id,class_id,title,day FROM exams ORDER BY day LIMIT 100'),
    db(c).all('SELECT id,class_id,title,notes FROM teaching_plans ORDER BY rowid DESC LIMIT 100'),
  ])
  return c.json({ settings: { ...saved, checkout: bool(saved.checkout),notify_checkout:bool(saved.notify_checkout),notify_leave:bool(saved.notify_leave), overdue_reminder:bool(saved.overdue_reminder), working_days: JSON.parse(saved.working_days), reminder_days: JSON.parse(saved.reminder_days) }, holidays, classes, batches, subjects, versions, units, exams, plans })
})
owner.put('/settings', async c => {
  const data = await json(c,settings)
  if (data.payment_qr && !await db(c).one("SELECT id FROM attachments WHERE id=? AND uploader=? AND mime LIKE 'image/%' AND purpose='private'",data.payment_qr,c.get('session').id)) fail(422,'Upload a verified QR image first')
  await db(c).batch([
    db(c).stmt(`UPDATE academy_settings SET name=?,director=?,introduction=?,whatsapp=?,address=?,working_days=?,session_start=?,session_end=?,
      late_at=?,absent_review=?,checkout=?,notify_checkout=COALESCE(?,notify_checkout),notify_leave=COALESCE(?,notify_leave),payment_details=?,payment_qr=?,reminder_days=?,overdue_reminder=COALESCE(?,overdue_reminder),configured=1 WHERE id=1`,
      data.name,data.director,data.introduction,data.whatsapp,data.address,JSON.stringify([...new Set(data.working_days)]),data.session_start,data.session_end,
      data.late_at,data.absent_review,Number(data.checkout),data.notify_checkout===undefined?null:Number(data.notify_checkout),
      data.notify_leave===undefined?null:Number(data.notify_leave),data.payment_details,data.payment_qr,JSON.stringify([...new Set(data.reminder_days)]),data.overdue_reminder===undefined?null:Number(data.overdue_reminder)),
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
  if(data.kind==='subject') {
    await database.batch([...saveLegacySubject(c,id,data.classId,data.name,data.weight),audit(c,'save','subject',id)])
    return c.json({id},201)
  }
  let statement: D1PreparedStatement
  switch(data.kind) {
    case 'class': statement = data.id ? database.stmt('UPDATE classes SET name=?,listed=? WHERE id=?',data.name,Number(data.listed),data.id)
      : database.stmt('INSERT INTO classes VALUES(?,?,?)',id,data.name,Number(data.listed)); break
    case 'batch': statement = database.stmt('INSERT INTO batches VALUES(?,?,?)',id,data.classId,data.name); break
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
const whatsapp=z.string().trim().max(35).transform(value=>value.replace(/[ ()-]/gu,''))
  .pipe(z.string().regex(/^(?:\+?[1-9]\d{8,14}|03\d{9})?$/u,'Enter a WhatsApp number with country code'))
  .transform(value=>value.startsWith('03')?'+92'+value.slice(1):value)
const assignment = z.object({ subjectId:key, versionId:key.nullable().default(null), baseline:z.number().min(0).max(100).nullable().default(null), completedUnits:z.array(key).max(60).default([]) })
const student = z.object({
  name, reference:key, studyMode:studyMode.default('exam'),portalEnabled:z.boolean().default(true),
  parent:z.object({name,whatsapp:whatsapp.optional(),authorized:z.literal(true)}).optional(),parentId:key.optional(),
  familyId:key.optional(), familyName:name.optional(), classId:key, batchId:key.nullable().default(null),
  joinedOn:dateOnly.optional(), joiningHistory:joiningHistory.optional(), effectiveSince:dateOnly.optional(),
  baselineOn:dateOnly.nullable().default(null), subjects:z.array(assignment).max(32).default([]),
  status:z.enum(['active','archived']).default('active'),
  baselineTests:z.array(z.object({subjectId:key,topic:name,day:dateOnly,total:z.number().int().min(1).max(2000),
    marks:z.number().int().min(0),remarks:note.default('')})).max(8).default([]),
  fee:z.object({anchor:z.number().int().min(1).max(31),dueWindow:z.number().int().min(1).max(31),amount:money,discount:money,
    start:dateOnly,paidThrough:dateOnly.nullable(),opening:money}).nullable().default(null),
}).refine(s => s.familyId || s.familyName || s.parent?.name,'Choose or name a family')
  .refine(s=>!s.parentId||(Boolean(s.familyId)&&!s.parent),'Select a parent from the existing family')
  .transform(s=>{
    const history=s.joiningHistory??(s.joinedOn?{precision:'exact' as const,value:s.joinedOn}:{precision:'unknown' as const,value:null})
    return {...s,history,effectiveSince:s.effectiveSince??(history.precision==='exact'?history.value:pkDate())}
  })
  .refine(s=>s.effectiveSince<=pkDate() && (!s.history.value || (s.history.value<=pkDate()&&s.effectiveSince>=s.history.value)), 'Check joining information and the effective enrollment date')
  .refine(s => !s.baselineOn || (s.baselineOn>=s.effectiveSince && s.baselineOn<=pkDate()), 'Check the academic progress date')
  .refine(s=>s.baselineTests.every(test=>s.baselineOn && test.day>=s.effectiveSince && test.day<=s.baselineOn && test.marks<=test.total
    && s.subjects.some(subject=>subject.subjectId===test.subjectId)), 'Check documented test dates, marks and assigned subjects')
  .refine(s=>new Set(s.baselineTests.map(test=>JSON.stringify([test.subjectId,test.day,test.topic]))).size===s.baselineTests.length, 'Remove duplicated baseline tests')
  .refine(s => !s.fee || (s.fee.discount<=s.fee.amount && s.fee.start>=s.effectiveSince),'Check fee dates and discount')
const rosterSql = `SELECT s.id,s.user_id,s.family_id,s.reference,s.joined_on,s.joined_on effective_since,s.joining_precision,
 CASE WHEN s.joining_precision='exact' THEN COALESCE(s.joining_value,s.joined_on) ELSE s.joining_value END joining_value,s.baseline_on,CASE WHEN s.status='archived' THEN 'archived' WHEN l.kind='inactive' THEN 'inactive' ELSE 'active' END status,l.id lifecycle_id,l.starts_on lifecycle_on,l.reason lifecycle_reason,s.study_mode,s.portal_enabled,u.name,f.name family,
 e.class_id,e.batch_id,cl.name class_name,${studentReadinessSql} notification_readiness FROM students s JOIN users u ON u.id=s.user_id
 JOIN families f ON f.id=s.family_id LEFT JOIN student_enrollments e ON e.student_id=s.id AND e.ended_on IS NULL
 LEFT JOIN classes cl ON cl.id=e.class_id LEFT JOIN student_lifecycle_intervals l ON l.student_id=s.id AND l.ends_on IS NULL`
owner.get('/students', async c => {
  const before = cursor(c)
  const search = '%'+(c.req.query('q') ?? '').slice(0,100)+'%'
  const filter=z.enum(['active','inactive','archived','all']).parse(c.req.query('status')??'active')
  const students = await db(c).all<{id:string}>(`SELECT r.* FROM (${rosterSql}) r
    WHERE (?='all' OR r.status=?) AND (?='' OR r.id>?) AND (r.name LIKE ? OR r.reference LIKE ?) ORDER BY r.id LIMIT 51`,
    filter,filter,before,before,search,search)
  const [families, guardians] = await Promise.all([
    db(c).all('SELECT id,name FROM families ORDER BY name LIMIT 200'),
    db(c).all(`SELECT u.id,u.name,u.status,p.whatsapp,g.student_id,s.family_id FROM guardians p JOIN users u ON u.id=p.user_id
      LEFT JOIN guardian_student_links g ON g.guardian_id=u.id LEFT JOIN students s ON s.id=g.student_id ORDER BY u.name LIMIT 400`),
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
    const subject = await database.one<{ weight:number }>(`SELECT s.weight FROM subjects s LEFT JOIN class_subject_assignments a ON a.subject_id=s.id
      WHERE s.id=? AND s.class_id=? AND (a.assignment IS NULL OR a.assignment<>'removed')`,choice.subjectId,classId)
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
      statements.push(database.stmt('INSERT INTO syllabus_progress(student_subject_id,mode,percent,phase,baseline_on,updated_at) VALUES(?,?,?,?,?,?)',id,'weighted',percent,percent===100?'completed':'coverage',baseline,now()))
      for (const unit of completed) statements.push(database.stmt('INSERT INTO progress_units VALUES(?,?)',id,unit.id))
    } else if (choice.baseline!==null) {
      statements.push(database.stmt('INSERT INTO syllabus_progress(student_subject_id,mode,percent,phase,baseline_on,updated_at) VALUES(?,?,?,?,?,?)',id,'estimated',choice.baseline,choice.baseline===100?'completed':'coverage',baseline,now()))
    }
  }
  return statements
}
async function studentStatements(c:Ctx,data:z.infer<typeof student>) {
  const database=db(c)
  await memberships(c,data.classId,data.batchId)
  if(data.familyId&&!await database.one('SELECT id FROM families WHERE id=?',data.familyId)) fail(422,'Family unavailable')
  if(data.parentId&&!await database.one(`SELECT 1 FROM guardian_student_links gl JOIN students s ON s.id=gl.student_id
    JOIN users u ON u.id=gl.guardian_id AND u.status='active' WHERE gl.guardian_id=? AND s.family_id=?`,data.parentId,data.familyId)) {
    fail(422,'Select a parent from the existing family')
  }
  const id=uid(), user=uid(), enrollment=uid(), family=data.familyId ?? uid()
  const guardianId=data.parent?uid():data.parentId
  const statements=[
    database.stmt("INSERT INTO users(id,role,name,language,created_at,status) VALUES(?,'student',?,'en',?,?)", user,data.name,now(),data.status),
    database.stmt(`INSERT INTO students(id,user_id,family_id,reference,joined_on,baseline_on,status,joining_precision,joining_value,study_mode,portal_enabled)
      VALUES(?,?,?,?,?,?,?,?,?,?,?)`,id,user,family,data.reference,data.effectiveSince,data.baselineOn,data.status,data.history.precision,data.history.value,data.studyMode,Number(data.portalEnabled)),
    database.stmt('INSERT INTO student_enrollments VALUES(?,?,?,?,?,NULL)',enrollment,id,data.classId,data.batchId,data.effectiveSince),
    ...await subjectAssignments(c,enrollment,data.classId,data.subjects,data.baselineOn),
    audit(c,'create','student',id),
  ]
  for(const test of data.baselineTests) {
    const testId=uid()
    statements.push(
      database.stmt(`INSERT INTO physical_tests(id,subject_id,topic,day,total,published_at,actor,is_baseline)
        VALUES(?,?,?,?,?,?,?,1)`,testId,test.subjectId,test.topic,test.day,test.total,now(),c.get('session').id),
      database.stmt(`INSERT INTO test_results(test_id,student_id,status,marks,remarks,published_status,published_marks,published_remarks)
        VALUES(?,?,'scored',?,?,'scored',?,?)`,testId,id,test.marks,test.remarks,test.marks,test.remarks),
      audit(c,'import_baseline','physical_test',testId),
    )
  }
  if (!data.familyId) statements.unshift(database.stmt('INSERT INTO families VALUES(?,?)',family,data.familyName??data.parent?.name))
  if (data.fee) {
    const fee=data.fee
    statements.push(database.stmt('INSERT INTO fee_plans VALUES(?,?,?,?,?,?,?)',id,fee.anchor,fee.dueWindow,fee.amount,fee.discount,fee.start,fee.paidThrough))
    if(fee.opening) statements.push(database.stmt("INSERT INTO fee_invoices(id,student_id,cycle_start,cycle_end,due_on,amount,kind) VALUES(?,?,?,?,?,?,'opening')",uid(),id,fee.start,fee.start,fee.start,fee.opening))
  }
  if(data.parent&&guardianId) statements.push(
    database.stmt("INSERT INTO users(id,role,name,language,created_at) VALUES(?,'parent',?,'ur',?)",guardianId,data.parent.name,now()),
    database.stmt('INSERT INTO guardians(user_id,verified_at,whatsapp) VALUES(?,?,?)',guardianId,now(),data.parent.whatsapp||null),
    audit(c,'create','guardian',guardianId),
    database.stmt(`INSERT INTO guardian_student_links SELECT ?,s.id,? FROM students s WHERE s.family_id=? AND s.status='active'`,
      guardianId,now(),family),
  )
  if(data.parentId) statements.push(database.stmt('INSERT INTO guardian_student_links VALUES(?,?,?)',data.parentId,id,now()))
  return {id,user,guardianId,statements}
}
owner.post('/students',async c => {
  const result=await studentStatements(c,await json(c,student))
  await db(c).batch(result.statements)
  return c.json({id:result.id,userId:result.user,guardianId:result.guardianId},201)
})
owner.post('/students/import',async c => {
  const {rows,commit}=await json(c,z.object({rows:z.array(student).min(1).max(12),commit:z.boolean()}))
  const references=rows.map(row=>row.reference)
  if(new Set(references).size!==references.length) fail(422,'The CSV contains duplicate student references')
  if(await db(c).one(`SELECT id FROM students WHERE reference IN (${placeholders(references)})`,...references)) fail(409,'A student reference already exists')
  const prepared=await Promise.all(rows.map(row=>studentStatements(c,row)))
  if(commit) await db(c).batch(prepared.flatMap(row=>row.statements))
  return c.json({rows:rows.map(row=>({name:row.name,reference:row.reference,joining_precision:row.history.precision,
    joining_value:row.history.value,effective_since:row.effectiveSince})),committed:commit},commit?201:200)
})
owner.get('/students/:id',async c=>{
  const id=key.parse(c.req.param('id'))
  const student = await db(c).one(rosterSql+' WHERE s.id=?',id)
  if (!student) fail(404,'Student unavailable')
  const [enrollments,subjects,fee,lifecycle]=await Promise.all([
    db(c).all(`SELECT e.id,e.started_on,e.ended_on,cl.name class_name FROM student_enrollments e
      JOIN classes cl ON cl.id=e.class_id WHERE e.student_id=? ORDER BY started_on DESC LIMIT 100`,id),
    db(c).all(`SELECT ss.id,ss.subject_id,ss.version_id,su.name,p.percent,p.mode,p.phase
      FROM student_subjects ss JOIN student_enrollments e ON e.id=ss.enrollment_id JOIN subjects su ON su.id=ss.subject_id
      LEFT JOIN syllabus_progress p ON p.student_subject_id=ss.id WHERE e.student_id=? AND e.ended_on IS NULL`,id),
    db(c).one('SELECT * FROM fee_plans WHERE student_id=?',id),
    db(c).all('SELECT id,kind,starts_on,ends_on,reason FROM student_lifecycle_intervals WHERE student_id=? ORDER BY starts_on DESC,created_at DESC LIMIT 50',id),
  ])
  return c.json({student,enrollments,subjects,fee,lifecycle})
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
// Run after the relationship or student change, in the same D1 batch.
function revokeUnlinkedGuardians(c:Ctx, guardian?:string, student?:string) {
  const database=db(c)
  const where=`SELECT u.id FROM users u WHERE u.role='parent' AND (? IS NULL OR u.id=?)
    AND (? IS NULL OR EXISTS(SELECT 1 FROM guardian_student_links WHERE student_id=? AND guardian_id=u.id))
    AND NOT EXISTS(SELECT 1 FROM guardian_student_links g JOIN students s ON s.id=g.student_id
      WHERE g.guardian_id=u.id AND s.status='active')`
  const ids=[guardian??null,guardian??null,student??null,student??null]
  return [
    database.stmt('UPDATE device_sessions SET revoked_at=? WHERE revoked_at IS NULL AND user_id IN ('+where+')',now(),...ids),
    database.stmt('UPDATE activation_invites SET revoked_at=? WHERE revoked_at IS NULL AND consumed_by IS NULL AND user_id IN ('+where+')',now(),...ids),
    database.stmt('DELETE FROM push_subscriptions WHERE session_id IN (SELECT id FROM device_sessions WHERE user_id IN ('+where+'))',...ids),
  ]
}
owner.patch('/students/:id/study',async c=>{
  const id=key.parse(c.req.param('id'))
  const data=await json(c,z.object({studyMode,portalEnabled:z.boolean().optional()}))
  const database=db(c)
  const [result]=await database.batch([
    database.stmt('UPDATE students SET study_mode=?,portal_enabled=COALESCE(?,portal_enabled) WHERE id=?',data.studyMode,
      data.portalEnabled===undefined?null:Number(data.portalEnabled),id),
    ...(data.portalEnabled===false?[
      database.stmt('UPDATE device_sessions SET revoked_at=? WHERE revoked_at IS NULL AND user_id=(SELECT user_id FROM students WHERE id=?)',now(),id),
      database.stmt('UPDATE activation_invites SET revoked_at=? WHERE revoked_at IS NULL AND user_id=(SELECT user_id FROM students WHERE id=?)',now(),id),
      database.stmt('DELETE FROM push_subscriptions WHERE session_id IN (SELECT d.id FROM device_sessions d JOIN students s ON s.user_id=d.user_id WHERE s.id=?)',id),
    ]:[]),
    database.stmt(`INSERT INTO audit_logs SELECT ?,?,'update','study_mode',?,? WHERE EXISTS(SELECT 1 FROM students WHERE id=?)`,uid(),c.get('session').id,id,now(),id),
  ])
  if(!result.meta.changes) return fail(404,'Student unavailable')
  return c.json({ok:true})
})
owner.patch('/students/:id/status',async c=>{
  const id=key.parse(c.req.param('id'))
  const data=await json(c,z.object({status:z.enum(['active','inactive','archived']),effectiveOn:dateOnly.default(pkDate),reason:note.default('')}))
  const database=db(c)
  const student=await database.one<{status:string;joined_on:string;user_id:string;interval:string|null;starts_on:string|null}>(`
    SELECT s.status,s.joined_on,s.user_id,l.id interval,l.starts_on FROM students s
    LEFT JOIN student_lifecycle_intervals l ON l.student_id=s.id AND l.ends_on IS NULL WHERE s.id=?`,id)
  if(!student) return fail(404,'Student unavailable')
  const status=student.status==='archived'?'archived':student.interval?'inactive':'active'
  if(data.status===status) return c.json({ok:true})
  if((data.status==='active'&&data.effectiveOn!==pkDate()) || data.effectiveOn>pkDate() || data.effectiveOn<student.joined_on || (student.starts_on&&data.effectiveOn<student.starts_on)) {
    return fail(422,'Choose an effective date between enrollment and today, in lifecycle order.')
  }
  if(data.status==='inactive'&&status==='archived') return fail(409,'Restore this student before pausing attendance.')
  if(status==='archived') requireRecent(c)
  const operation=uid(), actor=c.get('session').id, time=now()
  const writes=[
    database.stmt(`INSERT INTO write_preconditions SELECT ?,EXISTS(SELECT 1 FROM students s
      LEFT JOIN student_lifecycle_intervals l ON l.student_id=s.id AND l.ends_on IS NULL WHERE s.id=? AND s.status=? AND l.id IS ?
      AND NOT EXISTS(SELECT 1 FROM student_lifecycle_intervals p WHERE p.student_id=s.id AND p.ends_on>?))`,
      operation,id,student.status,student.interval,data.effectiveOn),
    database.stmt('UPDATE student_lifecycle_intervals SET ends_on=? WHERE id=? AND ends_on IS NULL',data.effectiveOn,student.interval),
  ]
  if(data.status!=='active') writes.push(database.stmt('INSERT INTO student_lifecycle_intervals VALUES(?,?,?,?,NULL,?,?,?)',
    uid(),id,data.status==='inactive'?'inactive':'withdrawn',data.effectiveOn,data.reason,actor,time))
  if(status==='archived'&&!student.interval) {
    // An archive predating this release has no known archive date. Record the restoration boundary only.
    writes.push(database.stmt("INSERT INTO student_lifecycle_intervals VALUES(?,?,'withdrawn',?,?,'',?,?)",
      uid(),id,data.effectiveOn,data.effectiveOn,actor,time))
  }
  writes.push(
    database.stmt('UPDATE students SET status=? WHERE id=?',data.status==='archived'?'archived':'active',id),
    database.stmt('UPDATE users SET status=? WHERE id=?',data.status==='archived'?'archived':'active',student.user_id),
  )
  if(data.status==='archived') writes.push(
    ...revokeUnlinkedGuardians(c,undefined,id),
    database.stmt('UPDATE device_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL',time,student.user_id),
    database.stmt('UPDATE activation_invites SET revoked_at=? WHERE user_id=? AND consumed_by IS NULL AND revoked_at IS NULL',time,student.user_id),
    database.stmt('DELETE FROM push_subscriptions WHERE session_id IN (SELECT id FROM device_sessions WHERE user_id=?)',student.user_id),
  )
  writes.push(audit(c,data.status==='inactive'?'pause':data.status==='archived'?'withdraw':status==='archived'?'restore':'reactivate','student',id),
    database.stmt('DELETE FROM write_preconditions WHERE id=?',operation))
  await database.batch(writes)
  return c.json({ok:true})
})

const retainedStudentTables=['guardian_student_links','attendance_records','leave_requests','activity_recipients','homework_recipients',
  'homework_checks','daily_reports','test_results','fee_plans','fee_invoices','payment_proofs','notifications','revision_reminders','school_diary','student_lifecycle_intervals']
owner.delete('/students/:id',async c=>{
  requireRecent(c)
  const id=key.parse(c.req.param('id'))
  const {reference}=await json(c,z.object({reference:key}))
  const database=db(c)
  const student=await database.one<{user_id:string;reference:string}>('SELECT user_id,reference FROM students WHERE id=?',id)
  if(!student) return fail(404,'Student unavailable')
  if(reference!==student.reference) return fail(422,'Enter the exact student reference to confirm deletion.')
  const operation=uid(),time=now()
  const retained=retainedStudentTables.map(table=>`EXISTS(SELECT 1 FROM ${table} WHERE student_id=s.id)`).join(' OR ')
  const eligible=`SELECT 1 FROM students s WHERE s.id=? AND s.reference=? AND s.baseline_on IS NULL
    AND NOT (${retained})
    AND NOT EXISTS(SELECT 1 FROM student_enrollments e WHERE e.student_id=s.id AND
      (e.ended_on IS NOT NULL OR EXISTS(SELECT 1 FROM student_subjects ss WHERE ss.enrollment_id=e.id)))
    AND NOT EXISTS(SELECT 1 FROM device_sessions WHERE user_id=s.user_id)`
  try {
    await database.batch([
      database.stmt(`INSERT INTO write_preconditions SELECT ?,EXISTS(${eligible})`,operation,id,reference),
      database.stmt('UPDATE activation_invites SET revoked_at=? WHERE user_id=? AND consumed_by IS NULL AND revoked_at IS NULL',time,student.user_id),
      database.stmt("UPDATE users SET status='archived' WHERE id=?",student.user_id),
      database.stmt('DELETE FROM student_enrollments WHERE student_id=?',id),
      database.stmt('DELETE FROM students WHERE id=?',id),
      audit(c,'delete','unused_student',id),
      database.stmt('DELETE FROM write_preconditions WHERE id=?',operation),
    ])
  } catch(error) {
    if(error instanceof Error&&/CONSTRAINT|FOREIGN KEY/iu.test(error.message)) {
      return fail(409,'This student has linked records or devices and cannot be deleted. Archive the student instead.')
    }
    throw error
  }
  return c.json({ok:true})
})
owner.post('/guardians',async c=>{
  const data=await json(c,z.object({name,students:ids,verified:z.literal(true),whatsapp:whatsapp.optional()}))
  await activeStudents(c,data.students)
  const id=uid()
  await db(c).batch([
    db(c).stmt("INSERT INTO users(id,role,name,language,created_at) VALUES(?,'parent',?,'ur',?)",id,data.name,now()),
    db(c).stmt('INSERT INTO guardians(user_id,verified_at,whatsapp) VALUES(?,?,?)',id,now(),data.whatsapp||null),
    ...data.students.map(student=>db(c).stmt('INSERT INTO guardian_student_links VALUES(?,?,?)',id,student,now())),
    audit(c,'create','guardian',id),
  ])
  return c.json({id},201)
})
owner.post('/guardians/:id/students',async c=>{
  const id=key.parse(c.req.param('id'))
  const {studentId}=await json(c,z.object({studentId:key,verified:z.literal(true)}))
  const database=db(c)
  if(!await database.one(`SELECT g.user_id FROM guardians g JOIN users u ON u.id=g.user_id WHERE g.user_id=? AND u.status='active'`,id)) {
    return fail(404,'Guardian unavailable')
  }
  await activeStudents(c,[studentId])
  const at=now()
  await database.batch([
    database.stmt('INSERT INTO guardian_student_links VALUES(?,?,?) ON CONFLICT DO NOTHING',id,studentId,at),
    database.stmt(`INSERT INTO audit_logs SELECT ?,?,'link','guardian',?,? WHERE changes()>0`,uid(),c.get('session').id,id,at),
  ])
  return c.json({ok:true})
})
owner.put('/guardians/:id/links',async c=>{
  const id=key.parse(c.req.param('id'))
  const data=await json(c,z.object({students:z.array(key).max(40),verified:z.literal(true)}))
  if(!await db(c).one('SELECT user_id FROM guardians WHERE user_id=?',id)) fail(404,'Guardian unavailable')
  const students=[...new Set(data.students)]
  const prior=await db(c).all<{student_id:string}>('SELECT student_id FROM guardian_student_links WHERE guardian_id=?',id)
  const additions=students.filter(student=>!prior.some(row=>row.student_id===student))
  if(additions.length) await activeStudents(c,additions)
  await db(c).batch([
    db(c).stmt('DELETE FROM guardian_student_links WHERE guardian_id=?',id),
    ...students.map(student=>db(c).stmt('INSERT INTO guardian_student_links VALUES(?,?,?)',id,student,now())),
    ...revokeUnlinkedGuardians(c,id),
    audit(c,'replace_links','guardian',id),
  ])
  return c.json({ok:true})
})
owner.get('/devices',async c=>{
  const before=cursor(c)
  const devices=await db(c).all<{id:string}>(`SELECT d.id,d.label,d.created_at,d.seen_at,d.expires_at,d.revoked_at,u.name,u.role,p.installation_id,${readinessStatus} notification_readiness
    FROM device_sessions d JOIN users u ON u.id=d.user_id LEFT JOIN installation_profiles p ON p.session_id=d.id
    LEFT JOIN device_notification_readiness r ON r.session_id=d.id WHERE (?='' OR d.id>?) ORDER BY d.id LIMIT 51`,before,before)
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
owner.post('/installations/:id/revoke',async c=>{
  requireRecent(c)
  const id=key.parse(c.req.param('id'))
  const database=db(c)
  await database.batch([
    database.stmt(`UPDATE device_sessions SET revoked_at=? WHERE revoked_at IS NULL AND id IN (SELECT session_id FROM installation_profiles WHERE installation_id=?)`,now(),id),
    database.stmt('DELETE FROM installation_subscriptions WHERE installation_id=?',id),
    database.stmt('UPDATE installations SET active_session_id=NULL,revoked_at=? WHERE id=? AND revoked_at IS NULL',now(),id),
    audit(c,'revoke','installation',id),
  ])
  return c.json({ok:true})
})
owner.post('/invites',async c=>{
  requireRecent(c)
  const {userId,hours,replace}=await json(c,z.object({userId:key,hours:z.number().int().min(1).max(168).default(48),replace:z.boolean().default(false)}))
  const raw=token(), id=uid(), expiresAt=now()+hours*3_600_000
  const database=db(c)
  const [result]=await database.batch([database.stmt(`INSERT INTO activation_invites(id,digest,user_id,role,expires_at,created_at)
    SELECT ?,?,id,role,?,? FROM users WHERE id=? AND status='active' AND (
      (role='student' AND EXISTS(SELECT 1 FROM students s WHERE s.user_id=users.id AND s.status='active' AND s.portal_enabled=1)) OR
      (role='parent' AND EXISTS(SELECT 1 FROM guardian_student_links g JOIN students s ON s.id=g.student_id WHERE g.guardian_id=users.id AND s.status='active'))
    )`,id,await digest(raw),expiresAt,now(),userId),
    ...(replace?[database.stmt(`UPDATE activation_invites SET revoked_at=? WHERE user_id=? AND id<>?
      AND revoked_at IS NULL AND consumed_by IS NULL AND EXISTS(SELECT 1 FROM activation_invites WHERE id=?)`,now(),userId,id,id)]:[]),
    database.stmt("INSERT INTO audit_logs SELECT ?,?,?,'invite',?,? WHERE EXISTS(SELECT 1 FROM activation_invites WHERE id=?)",
      uid(),c.get('session').id,replace?'replace':'create',id,now(),id),
  ])
  if(!result.meta.changes) fail(404,'Active guardian or student unavailable')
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
