import { Hono } from 'hono'
import { z } from 'zod'
import { key, name } from '../shared/domain'
import { audit, db, fail, json, uid } from './core'
import type { AppContext, Ctx } from './core'

const names=z.object({name})
const normalized=(value:string)=>value.trim().replace(/[ \t\r\n\u00a0]+/gu,' ')
const nameKey=(value:string)=>normalized(value).replace(/[A-Z]/gu,ch=>ch.toLowerCase())
type SubjectOption={id:string;name:string;archived:number}
export const subjects=new Hono<AppContext>()

export function saveLegacySubject(c:Ctx,id:string,classId:string,label:string,weight:number) {
  const database=db(c), name=normalized(label), normalizedName=nameKey(label)
  return [
    database.stmt('INSERT INTO master_subjects(id,name,name_key) VALUES(?,?,?) ON CONFLICT(name_key) DO NOTHING',uid(),name,normalizedName),
    database.stmt('INSERT INTO subjects(id,class_id,name,weight) VALUES(?,?,?,?)',id,classId,label,weight),
    database.stmt(`INSERT INTO class_subject_assignments
      SELECT ?,?,id,'default' FROM master_subjects WHERE name_key=? AND archived=0`,classId,id,normalizedName),
  ]
}

subjects.get('/master-subjects',async c=>{
  const database=db(c)
  const [masters,assignments,unresolved]=await Promise.all([
    database.all(`SELECT m.id,m.name,m.archived,(SELECT count(*) FROM class_subject_assignments a
      WHERE a.master_id=m.id AND a.assignment='default') assigned_count FROM master_subjects m ORDER BY m.name COLLATE NOCASE,m.id`),
    database.all(`SELECT class_id,subject_id,master_id,assignment FROM class_subject_assignments WHERE assignment<>'removed'`),
    database.all(`SELECT s.id,s.name,s.class_id,c.name class_name FROM subjects s JOIN classes c ON c.id=s.class_id
      WHERE NOT EXISTS(SELECT 1 FROM class_subject_assignments a WHERE a.subject_id=s.id) ORDER BY c.name,s.name`),
  ])
  return c.json({masters,assignments,unresolved})
})
subjects.post('/master-subjects',async c=>{
  const data=await json(c,names)
  const id=uid()
  await db(c).batch([
    db(c).stmt('INSERT INTO master_subjects(id,name,name_key) VALUES(?,?,?)',id,normalized(data.name),nameKey(data.name)),
    audit(c,'create','master_subject',id),
  ])
  return c.json({id},201)
})
subjects.patch('/master-subjects/:id',async c=>{
  const id=key.parse(c.req.param('id'))
  const data=await json(c,z.object({name:name.optional(),archived:z.boolean().optional()}))
  const database=db(c)
  const [result]=await database.batch([
    database.stmt(`UPDATE master_subjects SET name=COALESCE(?,name),name_key=COALESCE(?,name_key),archived=COALESCE(?,archived)
      WHERE id=? AND (?=0 OR NOT EXISTS(SELECT 1 FROM class_subject_assignments a WHERE a.master_id=master_subjects.id
        AND (a.assignment<>'removed' OR EXISTS(SELECT 1 FROM student_subjects ss JOIN student_enrollments e ON e.id=ss.enrollment_id
          JOIN students s ON s.id=e.student_id WHERE ss.subject_id=a.subject_id AND e.ended_on IS NULL AND s.status='active'))))`,
      data.name?normalized(data.name):null,data.name?nameKey(data.name):null,data.archived===undefined?null:Number(data.archived),id,Number(data.archived===true)),
    database.stmt("INSERT INTO audit_logs SELECT ?,?,'update','master_subject',?,? WHERE changes()>0",
      uid(),c.get('session').id,id,Date.now()),
  ])
  if(!result.meta.changes) return fail(409,'Remove current class assignments and active enrollments before archiving this subject.')
  return c.json({ok:true})
})

function materialize(c:Ctx,classId:string,masters:string,assignment:'optional'|'default') {
  const database=db(c)
  const a=`SELECT m.id,m.name FROM master_subjects m JOIN json_each(?) chosen ON chosen.value=m.id
    WHERE m.archived=0 AND NOT EXISTS(SELECT 1 FROM class_subject_assignments a WHERE a.class_id=? AND a.master_id=m.id)`
  return [
    database.stmt(`INSERT INTO subjects(id,class_id,name,weight)
      SELECT lower(hex(randomblob(16))),?,m.name,1 FROM (${a}) m`,classId,masters,classId),
    database.stmt(`INSERT INTO class_subject_assignments(class_id,subject_id,master_id,assignment)
      SELECT ?,s.id,m.id,? FROM (${a}) m JOIN subjects s ON s.class_id=? AND s.name=m.name`,classId,assignment,masters,classId,classId),
  ]
}
subjects.put('/classes/:id/subjects',async c=>{
  const classId=key.parse(c.req.param('id'))
  const data=await json(c,z.object({masters:z.array(key).max(250)}))
  const ids=[...new Set(data.masters)], selected=JSON.stringify(ids)
  const database=db(c)
  const valid=await database.one<{count:number}>(`SELECT count(*) count FROM master_subjects
    WHERE archived=0 AND id IN (SELECT value FROM json_each(?))`,selected)
  if(valid?.count!==ids.length || !await database.one('SELECT id FROM classes WHERE id=?',classId)) return fail(422,'Choose an existing class and active subjects.')
  const operation=uid()
  await database.batch([
    database.stmt(`INSERT INTO write_preconditions SELECT ?,COUNT(*)=? FROM master_subjects
      WHERE archived=0 AND id IN (SELECT value FROM json_each(?))`,operation,ids.length,selected),
    ...materialize(c,classId,selected,'default'),
    database.stmt(`UPDATE class_subject_assignments SET assignment=CASE
      WHEN master_id IN (SELECT value FROM json_each(?)) THEN 'default'
      WHEN assignment='default' THEN 'removed' ELSE assignment END WHERE class_id=?`,selected,classId),
    audit(c,'assign','class_subjects',classId),
    database.stmt('DELETE FROM write_preconditions WHERE id=?',operation),
  ])
  return c.json({ok:true})
})
subjects.post('/classes/:id/subjects/:master',async c=>{
  const classId=key.parse(c.req.param('id')), masterId=key.parse(c.req.param('master'))
  const database=db(c)
  const master=await database.one<SubjectOption>('SELECT id,name,archived FROM master_subjects WHERE id=?',masterId)
  if(!master||master.archived||!await database.one('SELECT id FROM classes WHERE id=?',classId)) return fail(404,'Class or subject unavailable')
  const operation=uid()
  await database.batch([
    database.stmt('INSERT INTO write_preconditions SELECT ?,EXISTS(SELECT 1 FROM master_subjects WHERE id=? AND archived=0)',operation,masterId),
    ...materialize(c,classId,JSON.stringify([masterId]),'optional'),
    database.stmt("UPDATE class_subject_assignments SET assignment='optional' WHERE class_id=? AND master_id=? AND assignment='removed'",classId,masterId),
    audit(c,'assign','class_subjects',classId),
    database.stmt('DELETE FROM write_preconditions WHERE id=?',operation),
  ])
  const row=await database.one<{subject_id:string}>('SELECT subject_id FROM class_subject_assignments WHERE class_id=? AND master_id=?',classId,masterId)
  return c.json({id:row?.subject_id})
})
subjects.delete('/classes/:id/subjects/:master',async c=>{
  const classId=key.parse(c.req.param('id')), masterId=key.parse(c.req.param('master'))
  const database=db(c)
  const [result]=await database.batch([
    database.stmt("UPDATE class_subject_assignments SET assignment='removed' WHERE class_id=? AND master_id=? AND assignment<>'removed'",classId,masterId),
    database.stmt("INSERT INTO audit_logs SELECT ?,?,'remove','class_subjects',?,? WHERE changes()>0",
      uid(),c.get('session').id,classId,Date.now()),
  ])
  if(!result.meta.changes) return fail(404,'Class or subject unavailable')
  return c.json({ok:true})
})
subjects.post('/subjects/:id/resolve',async c=>{
  const id=key.parse(c.req.param('id'))
  const {master}=await json(c,z.object({master:key}))
  const database=db(c)
  const [result]=await database.batch([
    database.stmt(`INSERT INTO class_subject_assignments SELECT s.class_id,s.id,m.id,'default' FROM subjects s
      JOIN master_subjects m ON m.id=? AND m.archived=0 WHERE s.id=?`,master,id),
    database.stmt("INSERT INTO audit_logs SELECT ?,?,'resolve','class_subjects',?,? WHERE changes()>0",uid(),c.get('session').id,id,Date.now()),
  ])
  if(!result.meta.changes) return fail(404,'Class or subject unavailable')
  return c.json({ok:true})
})
