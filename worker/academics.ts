import { Hono } from 'hono'
import { z } from 'zod'
import { activityTypes, dateOnly, ids, key, name, note, overallCoverage, pkDate } from '../shared/domain'
import { activeStudents, operationalStudent, operationalOn, audit, db, digest, fail, json, now, placeholders, uid } from './core'
import type { AppContext, Ctx } from './core'
import { alert, runOutbox } from './alerts'

export const academics=new Hono<AppContext>()
const base=z.object({id:key.optional(),day:dateOnly,subjectId:key.nullable(),students:ids,attachmentId:key.nullable().default(null),exceptions:z.boolean().default(false)})
const activity=base.extend({types:z.array(z.enum(activityTypes)).min(1).max(9),topic:z.string().trim().max(160),remarks:note,internalNotes:note.default('')})
const homework=base.extend({title:name,description:note,due:dateOnly.nullable()})
const draft=z.discriminatedUnion('kind',[activity.extend({kind:z.literal('activity')}),homework.extend({kind:z.literal('homework')})])
type Activity={id:string;day:string;subject:string|null;types:string;topic:string;remarks:string;attachment_id:string|null;internal_notes?:string}
type Homework={id:string;day:string;due_on:string|null;subject:string|null;title:string;description:string;attachment_id:string|null;status:string;remarks:string}
export async function ownerAttachment(c:Ctx,id:string|null) {
  if(id && !await db(c).one('SELECT id FROM attachments WHERE id=? AND uploader=? AND purpose=?',id,c.get('session').id,'private')) fail(422,'Attachment unavailable')
}
export async function studentCoverage(c:Ctx,studentId:string,includeHistory=false) {
  const rows=await db(c).all<{id:string;subject:string;weight:number;percent:number|null;phase:string|null;mode:string|null;baseline_on:string|null;updated_at:number|null;version:string|null;ended_on:string|null}>(`SELECT ss.id,s.name subject,ss.weight,p.percent,p.phase,p.mode,p.baseline_on,p.updated_at,v.name version,e.ended_on
    FROM student_subjects ss JOIN student_enrollments e ON e.id=ss.enrollment_id JOIN subjects s ON s.id=ss.subject_id
    LEFT JOIN syllabus_progress p ON p.student_subject_id=ss.id LEFT JOIN curriculum_versions v ON v.id=ss.version_id
    WHERE e.student_id=? AND (? OR e.ended_on IS NULL) ORDER BY e.ended_on,s.name`,studentId,Number(includeHistory))
  const revision=await db(c).all(`SELECT r.day,r.remarks,s.name subject FROM revision_events r JOIN student_subjects ss ON ss.id=r.student_subject_id
    JOIN subjects s ON s.id=ss.subject_id JOIN student_enrollments e ON e.id=ss.enrollment_id WHERE e.student_id=? ORDER BY r.day DESC LIMIT 60`,studentId)
  return {subjects:rows,overall:overallCoverage(rows.filter(row=>row.ended_on===null)),revision}
}
academics.get('/academics',async c=>{
  const day=dateOnly.parse(c.req.query('day')??pkDate())
  const [activities,assignments,roster,reports,tests,subjects,templates]=await Promise.all([
    db(c).all(`SELECT l.id,l.day,l.types,l.topic,l.remarks,l.internal_notes,l.subject_id,sub.name subject,l.attachment_id,
      (SELECT json_group_array(ar.student_id) FROM activity_recipients ar WHERE ar.activity_id=l.id) selected
      FROM learning_activities l LEFT JOIN subjects sub ON sub.id=l.subject_id WHERE l.day=? ORDER BY l.updated_at DESC LIMIT 80`,day),
    db(c).all(`SELECT h.id,h.day,h.due_on,h.title,h.description,h.attachment_id,h.subject_id,sub.name subject,
      (SELECT json_group_array(json_object('id',hr.student_id,'name',u.name,'status',COALESCE(hc.status,'assigned'),'remarks',COALESCE(hc.remarks,'')))
      FROM homework_recipients hr JOIN students s ON s.id=hr.student_id JOIN users u ON u.id=s.user_id
      LEFT JOIN homework_checks hc ON hc.homework_id=h.id AND hc.student_id=s.id WHERE hr.homework_id=h.id) selected
      FROM homework_assignments h LEFT JOIN subjects sub ON sub.id=h.subject_id WHERE h.day=? ORDER BY h.updated_at DESC LIMIT 80`,day),
    db(c).all(`SELECT s.id,u.name,e.class_id,cl.name class_name,a.status,
      (SELECT json_group_array(ss.subject_id) FROM student_subjects ss WHERE ss.enrollment_id=e.id) subject_ids
      FROM students s JOIN users u ON u.id=s.user_id
      JOIN student_enrollments e ON e.student_id=s.id AND e.started_on<=? AND (e.ended_on IS NULL OR e.ended_on>?)
      JOIN classes cl ON cl.id=e.class_id
      LEFT JOIN attendance_records a ON a.student_id=s.id AND a.day=?3 WHERE ${operationalOn('s','?3')} ORDER BY u.name LIMIT 250`,day,day,day),
    db(c).all('SELECT student_id,version,published_at FROM daily_reports WHERE day=?',day),
    db(c).all(`SELECT t.id,t.topic,t.day,t.total,t.published_at,s.name subject FROM physical_tests t
      JOIN subjects s ON s.id=t.subject_id ORDER BY t.day DESC,t.id DESC LIMIT 60`),
    db(c).all('SELECT id,name,class_id FROM subjects ORDER BY name LIMIT 160'),
    db(c).all('SELECT id,name,types,topic,remarks,internal_notes FROM diary_templates ORDER BY name LIMIT 80'),
  ])
  return c.json({day,activities,assignments,roster,reports,tests,subjects,templates})
})
academics.post('/diary-templates',async c=>{
  const data=await json(c,z.object({name,types:z.array(z.enum(activityTypes)).min(1).max(9),topic:z.string().trim().max(160),remarks:note,internalNotes:note}))
  const id=uid()
  await db(c).batch([db(c).stmt(`INSERT INTO diary_templates VALUES(?,?,?,?,?,?,?) ON CONFLICT(name) DO UPDATE SET types=excluded.types,
    topic=excluded.topic,remarks=excluded.remarks,internal_notes=excluded.internal_notes,actor=excluded.actor`,
    id,data.name,JSON.stringify(data.types),data.topic,data.remarks,data.internalNotes,c.get('session').id),
    audit(c,'save','diary_template',id)])
  return c.json({ok:true})
})
academics.post('/diary',async c=>{
  const data=await json(c,draft)
  if(data.day>pkDate()) fail(422,'Log actual activity on or before today')
  if(data.kind==='homework' && data.due && data.due<data.day) fail(422,'Due date precedes assignment')
  await activeStudents(c,data.students,data.subjectId,data.day)
  await ownerAttachment(c,data.attachmentId)
  const database=db(c)
  const arrived=await database.all<{student_id:string}>(`SELECT student_id FROM attendance_records WHERE day=? AND status IN ('present','late')
    AND student_id IN (${placeholders(data.students)})`,data.day,...data.students)
  if(arrived.length!==data.students.length && !data.exceptions) fail(422,'Confirm the actual participation of selected students without attendance')
  const id=data.id??uid(),at=now(),actor=c.get('session').id
  const statements:D1PreparedStatement[]=[]
  if(data.kind==='activity') {
    statements.push(database.stmt(`INSERT INTO learning_activities VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
      day=excluded.day,subject_id=excluded.subject_id,types=excluded.types,topic=excluded.topic,remarks=excluded.remarks,
      internal_notes=excluded.internal_notes,attachment_id=excluded.attachment_id,updated_at=excluded.updated_at`,
      id,data.day,data.subjectId,JSON.stringify([...new Set(data.types)]),data.topic,data.remarks,data.internalNotes,data.attachmentId,actor,at))
    statements.push(database.stmt('DELETE FROM activity_recipients WHERE activity_id=?',id))
    for(const student of data.students) statements.push(database.stmt('INSERT INTO activity_recipients VALUES(?,?)',id,student))
  } else {
    statements.push(database.stmt(`INSERT INTO homework_assignments VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
      day=excluded.day,due_on=excluded.due_on,subject_id=excluded.subject_id,title=excluded.title,description=excluded.description,
      attachment_id=excluded.attachment_id,updated_at=excluded.updated_at`,
      id,data.day,data.due,data.subjectId,data.title,data.description,data.attachmentId,actor,at))
    statements.push(database.stmt(`DELETE FROM homework_recipients WHERE homework_id=? AND student_id NOT IN (${placeholders(data.students)})`,id,...data.students))
    for(const student of data.students) statements.push(database.stmt('INSERT OR IGNORE INTO homework_recipients VALUES(?,?)',id,student))
  }
  statements.push(audit(c,data.id?'correct_draft':'draft',data.kind,id))
  await database.batch(statements)
  return c.json({id},201)
})
academics.delete('/diary/:kind/:id',async c=>{
  const id=key.parse(c.req.param('id'))
  const kind=z.enum(['activity','homework']).parse(c.req.param('kind'))
  const table=kind==='activity'?'learning_activities':'homework_assignments'
  await db(c).batch([db(c).stmt('DELETE FROM '+table+' WHERE id=?',id),audit(c,'delete_draft',kind,id)])
  return c.json({ok:true})
})
academics.post('/homework/:id/check',async c=>{
  const id=key.parse(c.req.param('id'))
  const data=await json(c,z.object({studentId:key,status:z.enum(['assigned','completed','practice','not_submitted']),remarks:note}))
  const database=db(c)
  const assignment=await database.one<{due_on:string|null}>(`SELECT h.due_on FROM homework_assignments h JOIN homework_recipients r ON r.homework_id=h.id
    WHERE h.id=? AND r.student_id=?`,id,data.studentId)
  if(!assignment) return fail(404,'Assignment unavailable')
  if(data.status==='not_submitted' && (!assignment.due_on || assignment.due_on>pkDate())) fail(422,'Only verify a missed submission once it is due')
  await database.batch([database.stmt(`INSERT INTO homework_checks VALUES(?,?,?,?,?,?) ON CONFLICT(homework_id,student_id)
    DO UPDATE SET status=excluded.status,remarks=excluded.remarks,checked_at=excluded.checked_at,actor=excluded.actor`,
    id,data.studentId,data.status,data.remarks,now(),c.get('session').id),audit(c,'check','homework',id)])
  return c.json({ok:true})
})
academics.post('/daily-close',async c=>{
  const data=await json(c,z.object({day:dateOnly,students:ids.refine(values=>values.length<=4,'Publish up to four students per request'),confirmed:z.literal(true)}))
  if(data.day>pkDate()) fail(422,'Choose today or a previous day')
  await activeStudents(c,data.students,null,data.day)
  const database=db(c)
  const revision=await database.one<{revision:number}>('SELECT revision FROM diary_day_revisions WHERE day=?',data.day)
  const precondition=uid()
  const statements:D1PreparedStatement[]=[]
  const empty:string[]=[]
  for(const student of data.students) {
    const [activities,homework]=await Promise.all([
      database.all<Activity>(`SELECT l.id,l.day,sub.name subject,l.types,l.topic,l.remarks,l.attachment_id
        FROM learning_activities l JOIN activity_recipients r ON r.activity_id=l.id
        LEFT JOIN subjects sub ON sub.id=l.subject_id WHERE l.day=? AND r.student_id=? ORDER BY l.id`,data.day,student),
      database.all<Homework>(`SELECT h.id,h.day,h.due_on,sub.name subject,h.title,h.description,h.attachment_id,
        COALESCE(hc.status,'assigned') status,COALESCE(hc.remarks,'') remarks FROM homework_assignments h
        JOIN homework_recipients r ON r.homework_id=h.id LEFT JOIN subjects sub ON sub.id=h.subject_id
        LEFT JOIN homework_checks hc ON hc.homework_id=h.id AND hc.student_id=r.student_id
        WHERE h.day=? AND r.student_id=? ORDER BY h.id`,data.day,student),
    ])
    const prior=await database.one('SELECT 1 FROM daily_reports WHERE student_id=? AND day=?',student,data.day)
    if(!activities.length && !homework.length && !prior) { empty.push(student); continue }
    const coverage=activities.length||homework.length?await studentCoverage(c,student):null
    const snapshot=JSON.stringify({activities:activities.map(row=>({...row,types:JSON.parse(row.types)})),homework,coverage})
    const hash=await digest(snapshot), operation=uid()
    statements.push(database.stmt(`INSERT INTO daily_reports(student_id,day,version,digest,payload,published_at,operation_id) VALUES(?,?,1,?,?,?,?)
      ON CONFLICT(student_id,day) DO UPDATE SET version=daily_reports.version+1,digest=excluded.digest,
      payload=excluded.payload,published_at=excluded.published_at,operation_id=excluded.operation_id WHERE daily_reports.digest<>excluded.digest`,
      student,data.day,hash,snapshot,now(),operation))
    const check='EXISTS(SELECT 1 FROM daily_reports WHERE student_id=? AND day=? AND operation_id=?)'
    statements.push(database.stmt('DELETE FROM report_files WHERE student_id=? AND day=? AND '+check,student,data.day,student,data.day,operation))
    const files=new Set([...activities,...homework].map(row=>row.attachment_id).filter(Boolean))
    for(const file of files) statements.push(database.stmt('INSERT INTO report_files SELECT ?,?,? WHERE '+check,student,data.day,file,student,data.day,operation))
    statements.push(...alert(c,{eventKey:'daily:'+operation,kind:'learning',title:'Daily learning update',body:data.day+' · A learning update was published.',
      path:'/portal/learning',studentId:student,audience:'learning',guard:{sql:check,params:[student,data.day,operation]}}))
    statements.push(database.stmt(`INSERT INTO audit_logs SELECT ?,?,'publish','daily_report',?,? WHERE ${check}`,uid(),c.get('session').id,student,now(),student,data.day,operation))
  }
  if(statements.length) await database.batch([
    database.stmt(`INSERT INTO write_preconditions SELECT ?,COALESCE((SELECT revision FROM diary_day_revisions WHERE day=?),0)=?`,
      precondition,data.day,revision?.revision??0),
    ...statements,database.stmt('DELETE FROM write_preconditions WHERE id=?',precondition),
  ])
  c.executionCtx.waitUntil(runOutbox(c.env))
  return c.json({ok:true,empty})
})
academics.post('/revision-reminders',async c=>{
  const data=await json(c,z.object({studentId:key,day:dateOnly,title:name}))
  if(data.day<pkDate()) fail(422,'Choose today or a future date')
  await activeStudents(c,[data.studentId])
  const id=uid()
  await db(c).batch([
    db(c).stmt('INSERT INTO revision_reminders VALUES(?,?,?,?,?,?)',id,data.studentId,data.day,data.title,c.get('session').id,now()),
    audit(c,'schedule','revision_reminder',id),
  ])
  return c.json({id},201)
})
academics.get('/progress/:student',async c=>{
  const student=key.parse(c.req.param('student'))
  const coverage=await studentCoverage(c,student,true)
  const editable=await db(c).one(`SELECT id FROM students s WHERE s.id=? AND ${operationalStudent()}`,student)
  const units=await db(c).all(`SELECT ss.id student_subject_id,cu.id,cu.title,cu.weight,(pu.unit_id IS NOT NULL) completed
    FROM student_subjects ss JOIN student_enrollments e ON e.id=ss.enrollment_id
    JOIN curriculum_units cu ON cu.version_id=ss.version_id LEFT JOIN progress_units pu ON pu.student_subject_id=ss.id AND pu.unit_id=cu.id
    WHERE e.student_id=? AND e.ended_on IS NULL ORDER BY cu.title`,student)
  return c.json({...coverage,units,editable:Boolean(editable)})
})
academics.post('/progress',async c=>{
  const data=await json(c,z.object({
    assignments:ids.refine(values=>values.length<=6,'Update up to six learners per request'),mode:z.enum(['estimated','weighted','preserve']),percent:z.number().min(0).max(100).nullable(),
    completed:z.array(key).max(80).default([]),phase:z.enum(['coverage','completed','revision','exam']),correct:z.boolean().default(false),
    revision:note.default(''),baseline:dateOnly.nullable().default(null),
  }))
  const database=db(c)
  const statements:D1PreparedStatement[]=[]
  const precondition=uid()
  for(const id of data.assignments) {
    const current=await database.one<{version_id:string|null;student_id:string;subject_id:string;mode:'estimated'|'weighted'|null;percent:number|null;baseline_on:string|null;joined_on:string;operation_id:string|null;updated_at:number|null}>(
      `SELECT ss.version_id,e.student_id,ss.subject_id,p.mode,p.percent,p.baseline_on,p.updated_at,p.operation_id,s.joined_on
      FROM student_subjects ss JOIN student_enrollments e ON e.id=ss.enrollment_id JOIN students s ON s.id=e.student_id
      LEFT JOIN syllabus_progress p ON p.student_subject_id=ss.id WHERE ss.id=? AND e.ended_on IS NULL AND ${operationalStudent()}`,id)
    if(!current) return fail(404,'Current subject assignment unavailable')
    if(data.baseline && (data.baseline<current.joined_on || data.baseline>pkDate())) fail(422,'Baseline date must be between joining and today')
    const mode=data.mode==='preserve'?(current.mode??'estimated'):data.mode
    let percent=data.mode==='preserve'?current.percent:data.percent
    const updates:D1PreparedStatement[]=[]
    if(data.mode==='weighted') {
      const units=await database.all<{id:string;weight:number}>('SELECT id,weight FROM curriculum_units WHERE version_id=?',current.version_id)
      const completed=new Set(data.completed)
      const matched=units.filter(unit=>completed.has(unit.id))
      if(!units.length || completed.size!==matched.length) fail(422,'Choose units from the assigned curriculum version')
      percent=Math.round(matched.reduce((sum,unit)=>sum+unit.weight,0)/units.reduce((sum,unit)=>sum+unit.weight,0)*10000)/100
      if(matched.length<units.length) percent=Math.min(99.99,percent)
      updates.push(database.stmt('DELETE FROM progress_units WHERE student_subject_id=?',id))
      if(matched.length) updates.push(database.stmt(`INSERT INTO progress_units
        SELECT ?,id FROM curriculum_units WHERE version_id=? AND id IN (${placeholders(matched)})`,
        id,current.version_id,...matched.map(unit=>unit.id)))
    }
    if(data.mode==='estimated') updates.push(database.stmt('DELETE FROM progress_units WHERE student_subject_id=?',id))
    if((current.mode && current.mode!==mode || current.percent===100 && percent!==100) && !data.correct) fail(422,'Confirm the coverage correction or change of mode')
    if(data.phase==='completed' && percent!==100) fail(422,'Only verified 100% coverage can be marked complete')
    const phase=percent===100 && data.phase==='coverage'?'completed':data.phase
    statements.push(
      database.stmt(`INSERT INTO write_preconditions SELECT ?,EXISTS(
        SELECT 1 FROM student_subjects ss JOIN student_enrollments e ON e.id=ss.enrollment_id
        JOIN students s ON s.id=e.student_id LEFT JOIN syllabus_progress p ON p.student_subject_id=ss.id
        WHERE ss.id=? AND e.ended_on IS NULL AND ${operationalStudent()} AND p.operation_id IS ? AND p.updated_at IS ?)`,
        precondition+':'+id,id,current.operation_id,current.updated_at),
      ...updates,
      database.stmt(`INSERT INTO syllabus_progress(student_subject_id,mode,percent,phase,baseline_on,updated_at,operation_id)
        VALUES(?,?,?,?,?,?,?) ON CONFLICT(student_subject_id) DO UPDATE SET mode=excluded.mode,percent=excluded.percent,
        phase=excluded.phase,baseline_on=excluded.baseline_on,updated_at=excluded.updated_at,operation_id=excluded.operation_id`,
        id,mode,percent,phase,data.baseline??current.baseline_on,now(),precondition),
      database.stmt('INSERT INTO progress_events VALUES(?,?,?,?,?)',uid(),id,c.get('session').id,
        JSON.stringify({previous:{mode:current.mode,percent:current.percent},mode,percent,phase}),now()))
    if(data.revision) statements.push(database.stmt('INSERT INTO revision_events VALUES(?,?,?,?)',uid(),id,data.revision,pkDate()))
  }
  statements.push(audit(c,'update','progress',data.assignments[0]),
    database.stmt(`DELETE FROM write_preconditions WHERE id IN (${placeholders(data.assignments)})`,...data.assignments.map(id=>precondition+':'+id)))
  await database.batch(statements)
  return c.json({ok:true})
})
academics.post('/tests',async c=>{
  const data=await json(c,z.object({topic:name,subjectId:key,day:dateOnly,total:z.number().int().positive().max(2000),students:ids,reminder:z.boolean().default(false)}))
  await activeStudents(c,data.students,data.subjectId,data.day)
  const id=uid()
  const database=db(c)
  await database.batch([
    database.stmt('INSERT INTO physical_tests(id,subject_id,topic,day,total,actor,reminder) VALUES(?,?,?,?,?,?,?)',id,data.subjectId,data.topic,data.day,data.total,c.get('session').id,Number(data.reminder)),
    ...data.students.map(student=>database.stmt('INSERT INTO test_results(test_id,student_id) VALUES(?,?)',id,student)),
    audit(c,'create','physical_test',id),
  ])
  return c.json({id},201)
})
academics.get('/tests/:id',async c=>{
  const id=key.parse(c.req.param('id'))
  const test=await db(c).one('SELECT id,topic,day,total,published_at,version FROM physical_tests WHERE id=?',id)
  if(!test) fail(404,'Test unavailable')
  const results=await db(c).all(`SELECT r.student_id id,u.name,r.status,r.marks,r.remarks,r.published_status
    FROM test_results r JOIN students s ON s.id=r.student_id JOIN users u ON u.id=s.user_id WHERE test_id=? ORDER BY u.name`,id)
  return c.json({test,results})
})
academics.put('/tests/:id/result',async c=>{
  const id=key.parse(c.req.param('id'))
  const data=await json(c,z.object({studentId:key, status:z.enum(['pending','scored','absent','not_assessed']), marks:z.number().int().min(0).nullable(),remarks:note})
    .refine(row=>row.status==='scored'?row.marks!==null:row.marks===null,'Enter marks only for assessed students'))
  const test=await db(c).one<{total:number;day:string}>('SELECT total,day FROM physical_tests WHERE id=?',id)
  if(!test) return fail(404,'Test unavailable')
  if((data.marks??0)>test.total || (data.status!=='pending' && test.day>pkDate())) fail(422,'Check test date and mark range')
  const changes=await db(c).run('UPDATE test_results SET status=?,marks=?,remarks=? WHERE student_id=? AND test_id=?',data.status,data.marks,data.remarks,data.studentId,id)
  if(!changes.meta.changes) fail(404,'Student not selected for this test')
  await audit(c,'draft_result','physical_test',id).run()
  return c.json({ok:true})
})
academics.post('/tests/:id/publish',async c=>{
  const id=key.parse(c.req.param('id'))
  await json(c,z.object({confirmed:z.literal(true)}))
  const database=db(c)
  const test=await database.one<{topic:string;day:string;version:number;published_digest:string|null;draft_revision:number}>('SELECT topic,day,version,published_digest,draft_revision FROM physical_tests WHERE id=?',id)
  if(!test) return fail(404,'Test unavailable')
  const results=await database.all<{student_id:string;status:string;marks:number|null;remarks:string;published_status:string|null;published_marks:number|null;published_remarks:string|null}>(
    'SELECT student_id,status,marks,remarks,published_status,published_marks,published_remarks FROM test_results WHERE test_id=? ORDER BY student_id',id)
  const assessed=results.filter(row=>row.status!=='pending')
  if(test.day>pkDate() || !assessed.length) fail(422,'Record a result before publishing')
  if(results.some(row=>row.published_status && row.status==='pending')) fail(422,'Correct published results with a marked, absent or not assessed status')
  const hash=await digest(JSON.stringify(assessed.map(({student_id,status,marks,remarks})=>({student_id,status,marks,remarks}))))
  if(hash===test.published_digest) return c.json({ok:true})
  const version=test.version+1,operation=uid()
  const guard={sql:'EXISTS(SELECT 1 FROM physical_tests WHERE id=? AND publish_operation=?)',params:[id,operation]}
  const writes=[database.stmt('UPDATE physical_tests SET published_at=?,published_digest=?,version=?,publish_operation=? WHERE id=? AND version=? AND draft_revision=?',now(),hash,version,operation,id,test.version,test.draft_revision)]
  for(const row of assessed) {
    if(row.published_status===row.status && row.published_marks===row.marks && row.published_remarks===row.remarks) continue
    writes.push(database.stmt(`UPDATE test_results SET published_status=?,published_marks=?,published_remarks=? WHERE test_id=? AND student_id=? AND ${guard.sql}`,
      row.status,row.marks,row.remarks,id,row.student_id,...guard.params))
    writes.push(...alert(c,{eventKey:'test:'+id+':'+version+':'+row.student_id,kind:'test',title:'Physical test result published',
      body:test.topic,path:'/portal/tests',audience:'learning',studentId:row.student_id,guard}))
  }
  writes.push(audit(c,'publish','physical_test',id))
  const changes=await database.batch(writes)
  if(!changes[0].meta.changes) fail(409,'The results changed. Review and publish again.')
  c.executionCtx.waitUntil(runOutbox(c.env))
  return c.json({ok:true})
})
