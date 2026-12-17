import { Hono } from 'hono'
import { z } from 'zod'
import { addDays, attendance, dateOnly, daysBetween, ids, key, note, pkDate, pkTime } from '../shared/domain'
import { activeStudents, db, fail, json, now, requireRole, studentScope, uid } from './core'
import type { AppContext, Ctx } from './core'
import { alert, runOutbox } from './alerts'
import { readSettings } from './owner'

const change=z.object({
  day: dateOnly, students: ids.refine(values=>values.length<=8,'Mark up to eight students per request'), status: attendance.optional(), mode:z.enum(['manual','checkin','checkout','bulk']).default('manual'),
  confirmed:z.boolean().default(false),
  expectedVersion:z.number().int().nonnegative().optional(),
})
type Change=z.infer<typeof change>
export const staffAttendance=new Hono<AppContext>()
staffAttendance.get('/attendance',async c=>{
  const day=dateOnly.parse(c.req.query('day')??pkDate())
  const [records,settings,calendar]=await Promise.all([
    db(c).all(`SELECT s.id,u.name,cl.name class_name,e.class_id,a.status,a.arrival_at,a.checkout_at,a.marked_at,a.version
      FROM students s JOIN users u ON u.id=s.user_id JOIN student_enrollments e ON e.student_id=s.id AND e.started_on<=? AND (e.ended_on IS NULL OR e.ended_on>?)
      JOIN classes cl ON cl.id=e.class_id LEFT JOIN attendance_records a ON a.student_id=s.id AND a.day=?
      WHERE s.status='active' AND s.joined_on<=? ORDER BY u.name LIMIT 250`,day,day,day,day),
    readSettings(c),db(c).one<{label:string}>('SELECT label FROM holidays WHERE day=?',day),
  ])
  return c.json({day,records,calendar:calendar?.label??null,session:settings?{
    session_start:settings.session_start,session_end:settings.session_end,late_at:settings.late_at,
    absent_review:settings.absent_review,checkout:Boolean(settings.checkout),working_days:JSON.parse(settings.working_days),
  }:null})
})
staffAttendance.post('/attendance',async c=>{
  const data=await json(c,change)
  if(data.day>pkDate()) fail(422,'Attendance cannot be recorded for a future day')
  if((data.mode==='checkin' || data.mode==='checkout') && (data.day!==pkDate() || data.students.length!==1)) fail(422,'Live check-in and check-out apply to one student today')
  if(data.expectedVersion!==undefined && (data.students.length!==1 || data.mode==='bulk')) fail(422,'Select one student for a versioned attendance change')
  if((data.mode==='manual' || data.mode==='bulk') && (!data.status || (!data.confirmed && data.expectedVersion===undefined))) fail(422,'Confirm the selected attendance status')
  if(data.mode==='bulk' && data.status!=='present') fail(422,'Bulk marking records present for unmarked students only')
  await activeStudents(c,data.students)
  const database=db(c)
  const settings=await readSettings(c)
  if(!settings) return fail(409,'Configure the session first')
  if(data.mode==='checkout' && !settings.checkout) fail(409,'Check-out is disabled')
  if ((data.mode==='checkin' || data.mode==='bulk') && (
    !JSON.parse(settings.working_days).includes(new Date(data.day+'T12:00:00Z').getUTCDay()) ||
    await database.one('SELECT day FROM holidays WHERE day=?',data.day)
  )) fail(409,'This is outside the configured working calendar. Use a confirmed manual exception.')
  const old=await database.one<{late_at:string}>('SELECT late_at FROM attendance_sessions WHERE day=?',data.day)
  const status=data.mode==='checkin' ? (pkTime()>(old?.late_at??settings.late_at)?'late':'present') : data.status
  const statements=[sessionStatement(c,data.day,settings)]
  const valid=await database.one<{total:number}>(`SELECT COUNT(*) total FROM students WHERE joined_on<=? AND id IN (${data.students.map(()=>'?').join(',')})`,data.day,...data.students)
  if(valid?.total!==data.students.length) fail(422,'Attendance predates the student’s joining date')
  for(const id of data.students) statements.push(...attendanceChange(c,id,data,status,undefined,data.mode!=='checkout'||Boolean(settings.notify_checkout)))
  const rowIndex=statements.length
  if(data.students.length===1) statements.push(database.stmt(`SELECT status,arrival_at,checkout_at,marked_at,version
    FROM attendance_records WHERE day=? AND student_id=?`,data.day,data.students[0]))
  const changes=await database.binding.batch<{version:number}>(statements)
  const row=changes[rowIndex]?.results[0]??null
  if(data.expectedVersion!==undefined && !changes[1].meta.changes && (row?.version??0)!==data.expectedVersion) {
    fail(409,'Attendance changed on another device. Review the current status and try again.')
  }
  c.executionCtx.waitUntil(runOutbox(c.env))
  return c.json({ok:true,changed:changes.slice(1,rowIndex).some(change=>change.meta.changes>0),row})
})
function sessionStatement(c:Ctx,day:string,settings:NonNullable<Awaited<ReturnType<typeof readSettings>>>) {
  return db(c).stmt('INSERT OR IGNORE INTO attendance_sessions VALUES(?,?,?,?)',day,settings.session_start,settings.session_end,settings.late_at)
}
function attendanceChange(c:Ctx,id:string,data:Change,status:Change['status'],extraGuard?:{sql:string;params:unknown[]},notify=true) {
  const database=db(c), at=now(), actor=c.get('session').id, operation=uid()
  const condition=extraGuard??{sql:'1',params:[]}
  const expected=data.expectedVersion??null
  const statements:D1PreparedStatement[]=[]
  if(data.mode==='checkout') {
    statements.push(database.stmt(`UPDATE attendance_records SET checkout_at=?,marked_at=?,actor=?,operation_id=?,version=version+1
      WHERE day=? AND student_id=? AND status IN ('present','late') AND checkout_at IS NULL AND (? IS NULL OR version=?)`,at,at,actor,operation,data.day,id,expected,expected))
  } else {
    const live=data.mode==='checkin'
    const conflict=data.mode==='bulk'?'DO NOTHING':`DO UPDATE SET status=excluded.status,
      arrival_at=CASE WHEN excluded.status IN ('present','late') THEN COALESCE(attendance_records.arrival_at,excluded.arrival_at) ELSE NULL END,
      checkout_at=CASE WHEN excluded.status IN ('present','late') THEN attendance_records.checkout_at ELSE NULL END,
      marked_at=excluded.marked_at,actor=excluded.actor,operation_id=excluded.operation_id,version=attendance_records.version+1
      WHERE (excluded.arrival_at IS NULL AND attendance_records.status<>excluded.status)
        OR (excluded.arrival_at IS NOT NULL AND attendance_records.arrival_at IS NULL)`
    statements.push(database.stmt(`INSERT INTO attendance_records(day,student_id,status,arrival_at,marked_at,actor,operation_id)
      SELECT ?,?,?,?,?,?,? WHERE (${condition.sql}) AND (? IS NULL OR ?=COALESCE(
        (SELECT version FROM attendance_records WHERE day=? AND student_id=?),0)) ON CONFLICT(day,student_id) ${conflict}`,
      data.day,id,status,live?at:null,at,actor,operation,...condition.params,expected,expected,data.day,id))
  }
  const guard={sql:'EXISTS(SELECT 1 FROM attendance_records WHERE day=? AND student_id=? AND operation_id=?)',params:[data.day,id,operation]}
  statements.push(database.stmt(`INSERT INTO audit_logs SELECT ?,?,'mark','attendance',?,? WHERE ${guard.sql}`,uid(),actor,id,at,...guard.params))
  if(notify && !extraGuard && (data.mode==='checkout' || status!=='holiday')) statements.push(...alert(c,{
    eventKey:'attendance:'+operation,kind:'attendance',title:data.mode==='checkout'?'Check-out recorded':'Attendance updated',
    body:data.mode==='checkout'?data.day+' · Check-out recorded':data.day+' · '+({present:'Present',late:'Late',absent:'Absent',leave:'Approved leave',holiday:'Holiday'}[status??'present']),
    path:'/portal',audience:'family',studentId:id,guard,
  }))
  return statements
}
staffAttendance.get('/leave',async c=>{
  const id=c.req.query('request') ? key.parse(c.req.query('request')) : null
  const rows=await db(c).all(`SELECT l.id,l.student_id,l.from_day,l.to_day,l.reason,l.status,u.name student,g.name guardian
    FROM leave_requests l JOIN students s ON s.id=l.student_id JOIN users u ON u.id=s.user_id JOIN users g ON g.id=l.guardian_id
    WHERE (? IS NULL OR l.id=?) ORDER BY CASE l.status WHEN 'pending' THEN 0 ELSE 1 END,l.created_at DESC LIMIT 100`,id,id)
  if(id&&!rows.length) return fail(404,'Leave request unavailable')
  return c.json({rows})
})
staffAttendance.post('/leave/:id',async c=>{
  const id=key.parse(c.req.param('id'))
  const {decision}=await json(c,z.object({decision:z.enum(['approved','rejected'])}))
  const request=await db(c).one<{student_id:string;guardian_id:string;from_day:string;to_day:string;status:string;joined_on:string}>(
    'SELECT l.*,s.joined_on FROM leave_requests l JOIN students s ON s.id=l.student_id WHERE l.id=?',id)
  if(!request) return fail(404,'Leave request unavailable')
  if(request.status!=='pending') fail(409,'This request has already been reviewed')
  const settings=await readSettings(c)
  if(!settings) return fail(409,'Configure session first')
  const at=now()
  const database=db(c)
  const operation=uid()
  const guard={sql:'EXISTS(SELECT 1 FROM leave_requests WHERE id=? AND review_operation=?)',params:[id,operation]}
  const statements=[
    database.stmt("UPDATE leave_requests SET status=?,decided_at=?,review_operation=? WHERE id=? AND status='pending'",decision,at,operation,id),
    ...alert(c,{eventKey:'leave:'+id,kind:'leave',title:'Leave request '+decision,body:request.from_day+' · '+request.to_day,path:'/portal/profile',
      audience:'self',studentId:request.student_id,userId:request.guardian_id,push:Boolean(settings.notify_leave),guard}),
  ]
  if(decision==='approved') {
    for(let day=request.from_day;day<=request.to_day;day=addDays(day,1)) {
      if(day<request.joined_on) continue
      if(!JSON.parse(settings.working_days).includes(new Date(day+'T12:00:00Z').getUTCDay())) continue
      statements.push(sessionStatement(c,day,settings),...attendanceChange(c,request.student_id,{
        day,students:[request.student_id],mode:'manual',status:'leave',confirmed:true,
      },'leave',{
        sql:guard.sql+" AND NOT EXISTS(SELECT 1 FROM holidays WHERE day=?) AND NOT EXISTS(SELECT 1 FROM attendance_records WHERE day=? AND student_id=? AND status IN ('present','late','holiday'))",
        params:[...guard.params,day,day,request.student_id],
      }))
    }
  }
  statements.push(database.stmt(`INSERT INTO audit_logs SELECT ?,?,?,'leave',?,? WHERE ${guard.sql}`,
    uid(),c.get('session').id,decision,id,at,...guard.params))
  const results=await database.batch(statements)
  if(!results[0].meta.changes) fail(409,'This request has already been reviewed')
  c.executionCtx.waitUntil(runOutbox(c.env))
  return c.json({ok:true})
})
export const parentLeave=new Hono<AppContext>()
parentLeave.get('/leave',async c=>{
  const session=requireRole(c,'parent')
  const rows=await db(c).all(`SELECT l.id,u.name,l.from_day,l.to_day,l.reason,l.status FROM leave_requests l JOIN students s ON s.id=l.student_id
    JOIN users u ON u.id=s.user_id JOIN guardian_student_links g ON g.student_id=s.id AND g.guardian_id=l.guardian_id
    WHERE l.guardian_id=? AND s.status='active' ORDER BY l.created_at DESC LIMIT 40`,session.id)
  return c.json({rows})
})
parentLeave.post('/leave',async c=>{
  const user=requireRole(c,'parent')
  const data=await json(c,z.object({studentId:key,from:dateOnly,to:dateOnly,reason:note.default(''),requestKey:key.optional()}))
  await studentScope(c,data.studentId)
  const id=uid()
  const database=db(c)
  const requestKey=data.requestKey??null
  const retry=async()=>requestKey ? database.one<{id:string;student_id:string;from_day:string;to_day:string;reason:string}>(
    'SELECT id,student_id,from_day,to_day,reason FROM leave_requests WHERE guardian_id=? AND request_key=?',user.id,requestKey) : null
  const checkRetry=(existing:NonNullable<Awaited<ReturnType<typeof retry>>>)=>{
    if(existing.student_id!==data.studentId||existing.from_day!==data.from||existing.to_day!==data.to||existing.reason!==data.reason) {
      return fail(409,'This leave request key was already used')
    }
    return c.json({id:existing.id})
  }
  const existing=await retry()
  if(existing) return checkRetry(existing)
  if(data.from>data.to || daysBetween(data.from,data.to)>13 || data.from<pkDate()) fail(422,'Choose up to 14 days beginning today or later')
  const guard={sql:'EXISTS(SELECT 1 FROM leave_requests WHERE id=?)',params:[id]}
  const result=await database.batch([
    database.stmt(`INSERT INTO leave_requests(id,student_id,guardian_id,from_day,to_day,reason,created_at,request_key)
      SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM guardian_student_links g JOIN students s ON s.id=g.student_id WHERE g.guardian_id=? AND g.student_id=? AND s.status='active')
      AND NOT EXISTS(SELECT 1 FROM leave_requests WHERE student_id=? AND guardian_id=? AND status<>'rejected' AND from_day<=? AND to_day>=?) ON CONFLICT DO NOTHING`,
      id,data.studentId,user.id,data.from,data.to,data.reason,now(),requestKey,user.id,data.studentId,data.studentId,user.id,data.to,data.from),
    database.stmt(`INSERT INTO audit_logs SELECT ?,?,'request','leave',?,? WHERE ${guard.sql}`,uid(),user.id,id,now(),id),
    ...alert(c,{eventKey:'leave-submission:'+id,kind:'owner-leave',title:'Leave request submitted',body:data.from+' · '+data.to,
      path:'/portal/leave?request='+id,audience:'owner',studentId:data.studentId,reference:id,guard}),
  ])
  if(!result[0].meta.changes) {
    const raced=await retry()
    if(raced) return checkRetry(raced)
    fail(409,'A request already covers part of the selected range')
  }
  c.executionCtx.waitUntil(runOutbox(c.env))
  return c.json({id},201)
})
