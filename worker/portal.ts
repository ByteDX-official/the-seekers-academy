import { Hono } from 'hono'
import { dateOnly, key, pkDate, daysBetween } from '../shared/domain'
import { cursor, db, fail, requireRole, studentScope } from './core'
import type { StudyMode } from '../shared/domain'
import type { AppContext } from './core'
import { studentCoverage } from './academics'

export const portal=new Hono<AppContext>()
portal.get('/children',async c=>{
  const viewer=requireRole(c,'parent','student')
  const [children,contact]=await Promise.all([
    db(c).all<{id:string;joining_precision:string;joining_value:string|null}>(`SELECT s.id,u.name,cl.name class_name,s.study_mode,s.joining_precision,
      CASE WHEN s.joining_precision='exact' THEN COALESCE(s.joining_value,s.joined_on) ELSE s.joining_value END joining_value,s.baseline_on
      FROM students s JOIN users u ON u.id=s.user_id JOIN student_enrollments e ON e.student_id=s.id AND e.ended_on IS NULL
      JOIN classes cl ON cl.id=e.class_id WHERE s.status='active' AND
      (s.user_id=? OR EXISTS(SELECT 1 FROM guardian_student_links l WHERE l.student_id=s.id AND l.guardian_id=?)) ORDER BY u.name LIMIT 100`,
      viewer.id,viewer.id),
    db(c).one('SELECT whatsapp FROM academy_settings WHERE id=1'),
  ])
  return c.json({children:children.map(child=>{
    const exact=child.joining_precision==='exact'?child.joining_value:null
    return {...child,joined_on:exact,duration_days:exact?daysBetween(exact,pkDate()):null}
  }),contact})
})
portal.get('/children/:id',async c=>{
  const viewer=requireRole(c,'parent','student')
  const id=key.parse(c.req.param('id'))
  const before=cursor(c)
  await studentScope(c,id)
  const database=db(c)
  const today=pkDate()
  const student=await database.one<{study_mode:StudyMode;paused:number}>(`SELECT s.study_mode,
    EXISTS(SELECT 1 FROM student_lifecycle_intervals l WHERE l.student_id=s.id AND l.kind='inactive' AND l.ends_on IS NULL) paused
    FROM students s WHERE s.id=?`,id)
  const exam=student?.study_mode!=='diary'
  const diary=student?.study_mode!=='exam'
  const attendanceBefore=c.req.query('attendanceBefore')??''
  const testBefore=c.req.query('testBefore')??''
  if (attendanceBefore) dateOnly.parse(attendanceBefore)
  if (testBefore && !/^\d{4}-\d{2}-\d{2}[A-Za-z0-9_-]{1,80}$/u.test(testBefore)) fail(422,'Invalid cursor')
  const [attendance,latest,coverage,reports,tests,aggregate,exams,schoolDiary,chapters,fees]=await Promise.all([
    database.one<{attended:number;total:number}>(`SELECT COALESCE(SUM(status IN ('present','late')),0) attended,COUNT(*) total FROM attendance_records
      WHERE student_id=? AND status IN ('present','late','absent') AND day<=?`,id,today),
    database.all<{day:string}>(`SELECT day,status,arrival_at,checkout_at,marked_at FROM attendance_records
      WHERE student_id=? AND day<=? AND (?='' OR day<?) ORDER BY day DESC LIMIT 31`,id,today,attendanceBefore,attendanceBefore),
    exam?studentCoverage(c,id):Promise.resolve(null),
    database.all<{day:string;version:number;payload:string;published_at:number}>(`SELECT day,version,payload,published_at FROM daily_reports
      WHERE student_id=? AND (?='' OR day<?) ORDER BY day DESC LIMIT 31`,id,before,before),
    database.all<{day:string;id:string}>(`SELECT t.id,t.topic,t.day,t.total,t.is_baseline,s.name subject,r.published_status status,
      r.published_marks marks,r.published_remarks remarks,CASE WHEN r.published_status IS NOT NULL THEN t.published_at END published_at FROM test_results r JOIN physical_tests t ON t.id=r.test_id
      JOIN subjects s ON s.id=t.subject_id WHERE r.student_id=? AND (r.published_status IS NOT NULL OR t.day>=?)
        AND (?='' OR t.day||t.id<?) ORDER BY t.day DESC,t.id DESC LIMIT 61`,id,today,testBefore,testBefore),
    database.one<{marks:number;total:number}>(`SELECT COALESCE(SUM(r.published_marks),0) marks,COALESCE(SUM(t.total),0) total
      FROM test_results r JOIN physical_tests t ON t.id=r.test_id WHERE r.student_id=? AND r.published_status='scored'`,id),
    exam?database.all(`SELECT x.id,x.title,x.day FROM exams x JOIN student_enrollments e ON e.class_id=x.class_id
      WHERE e.ended_on IS NULL AND e.student_id=? AND x.day>=? ORDER BY x.day LIMIT 20`,id,today):Promise.resolve([]),
    diary?database.all(`SELECT d.day,d.status,d.remarks,su.name subject FROM school_diary d
      LEFT JOIN subjects su ON su.id=d.subject_id WHERE d.student_id=? AND d.day<=? ORDER BY d.day DESC LIMIT 30`,id,today):Promise.resolve([]),
    exam?database.all(`SELECT cu.id,cu.title,su.name subject,cu.weight,(pu.unit_id IS NOT NULL) completed
      FROM student_enrollments e JOIN student_subjects ss ON ss.enrollment_id=e.id JOIN subjects su ON su.id=ss.subject_id
      JOIN curriculum_units cu ON cu.version_id=ss.version_id JOIN syllabus_progress sp ON sp.student_subject_id=ss.id AND sp.mode='weighted'
      LEFT JOIN progress_units pu ON pu.student_subject_id=ss.id AND pu.unit_id=cu.id
      WHERE e.student_id=? AND e.ended_on IS NULL ORDER BY su.name,cu.title LIMIT 150`,id):Promise.resolve([]),
    viewer.role==='parent'?database.one(`SELECT COALESCE(SUM(amount-paid),0) balance,MIN(CASE WHEN paid<amount THEN due_on END) due_on,
      (SELECT p.id FROM payments p JOIN payment_allocations a ON a.payment_id=p.id JOIN fee_invoices i ON i.id=a.invoice_id
        WHERE i.student_id=? AND NOT EXISTS(SELECT 1 FROM ledger_adjustments la WHERE la.payment_id=p.id)
        ORDER BY p.created_at DESC LIMIT 1) latest_receipt
      FROM fee_invoices WHERE student_id=? AND cycle_start<=?`,id,id,today):Promise.resolve(null),
  ])
  return c.json({
    studyMode:student?.study_mode??'exam',paused:Boolean(student?.paused),schoolDiary,chapters,
    attendance:{...attendance,records:latest.slice(0,30),next:latest.length===31?latest[29].day:null},coverage,reports:reports.slice(0,30).map(({payload,...row})=>{
      const data=JSON.parse(payload)
      if(!exam) delete data.coverage
      return {...row,data}
    }),
    next:reports.length===31?reports[29].day:null,tests:tests.slice(0,60),testNext:tests.length===61?tests[59].day+tests[59].id:null,examSchedule:exams,
    testAggregate:aggregate??{marks:0,total:0},
    ...(viewer.role==='parent'?{fees}:{}),
  })
})
