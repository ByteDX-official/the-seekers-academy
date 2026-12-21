import { Hono } from 'hono'
import { z } from 'zod'
import { dateOnly, diaryStatus, key, note, pkDate } from '../shared/domain'
import { db, fail, json, now, operationalOn, uid } from './core'
import type { AppContext } from './core'

export const schoolDiary=new Hono<AppContext>()
schoolDiary.get('/school-diary',async c=>{
  const day=dateOnly.parse(c.req.query('day')??pkDate())
  const rows=await db(c).all(`SELECT s.id,u.name,e.class_id,cl.name class_name,d.status,d.version,d.remarks,d.subject_id,
    (${operationalOn('s','?1')} AND s.study_mode IN ('diary','combined')) editable FROM students s JOIN users u ON u.id=s.user_id
    JOIN student_enrollments e ON e.student_id=s.id AND e.started_on<=?1 AND (e.ended_on IS NULL OR e.ended_on>?1)
    JOIN classes cl ON cl.id=e.class_id LEFT JOIN school_diary d ON d.student_id=s.id AND d.day=?1
    WHERE ((${operationalOn('s','?1')} AND s.study_mode IN ('diary','combined')) OR d.status IS NOT NULL) ORDER BY u.name LIMIT 250`,day)
  return c.json({rows})
})
schoolDiary.put('/school-diary/:id',async c=>{
  const id=key.parse(c.req.param('id'))
  const data=await json(c,z.object({
    day:dateOnly,status:diaryStatus,expectedVersion:z.number().int().nonnegative(),remarks:note.optional(),subjectId:key.nullable().optional(),
  }))
  if(data.day>pkDate()) return fail(422,'Choose today or a previous day')
  const database=db(c),time=now(),actor=c.get('session').id
  const [result]=await database.batch([
    database.stmt(`INSERT INTO school_diary(student_id,day,status,actor,updated_at,remarks,subject_id)
      SELECT s.id,?,?,?,?,COALESCE(?,''),? FROM students s
      JOIN student_enrollments e ON e.student_id=s.id AND e.started_on<=? AND (e.ended_on IS NULL OR e.ended_on>?)
      WHERE s.id=? AND ${operationalOn('s','?1')} AND s.study_mode IN ('diary','combined')
        AND (? IS NULL OR EXISTS(SELECT 1 FROM subjects WHERE id=? AND class_id=e.class_id))
        AND COALESCE((SELECT version FROM school_diary WHERE student_id=s.id AND day=?),0)=?
      ON CONFLICT(student_id,day) DO UPDATE SET status=excluded.status,actor=excluded.actor,
        updated_at=excluded.updated_at,version=school_diary.version+1,
        remarks=CASE WHEN ? THEN excluded.remarks ELSE school_diary.remarks END,
        subject_id=CASE WHEN ? THEN excluded.subject_id ELSE school_diary.subject_id END`,
      data.day,data.status,actor,time,data.remarks??null,data.subjectId??null,data.day,data.day,id,
      data.subjectId??null,data.subjectId??null,data.day,data.expectedVersion,Number(data.remarks!==undefined),Number(data.subjectId!==undefined)),
    database.stmt(`INSERT INTO audit_logs SELECT ?,?,'mark','school_diary',?,? WHERE changes()>0`,uid(),actor,id,time),
  ])
  if(!result.meta.changes) return fail(409,'Diary entry changed or is unavailable. Refresh and try again.')
  return c.json({ok:true})
})
