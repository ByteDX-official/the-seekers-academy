import { Hono } from 'hono'
import { z } from 'zod'
import { addDays, cycleFor, dateOnly, key, money, note, pkDate } from '../shared/domain'
import { audit, cursor, db, digest, fail, json, now, placeholders, requireRecent, requireRole, studentScope, uid } from './core'
import type { AppContext, Ctx, Env } from './core'
import { alert, runOutbox } from './alerts'

export const fees = new Hono<AppContext>()
export const parentFees = new Hono<AppContext>()
type FeePlan={student_id:string;anchor:number;due_window:number;amount:number;discount:number;starts_on:string;paid_through:string|null}
export async function reconcile(env:Env,day=pkDate(),months=1,student?:string,after='') {
  const database=db(env)
  const pageSize=Math.min(12,Math.floor(30/(months+1)))
  const plans=await database.all<FeePlan>(`SELECT p.* FROM fee_plans p JOIN students s ON s.id=p.student_id
    WHERE s.status='active' AND (? IS NULL OR p.student_id=?) AND p.student_id>? ORDER BY p.student_id LIMIT ?`,student??null,student??null,after,pageSize+1)
  const writes:D1PreparedStatement[]=[]
  for(const plan of plans.slice(0,pageSize)) {
    for(let offset=1-months;offset<=1;offset++) {
      const cycle=cycleFor(day,plan.anchor,plan.due_window,offset)
      if(cycle.end<plan.starts_on || (plan.paid_through && cycle.start<=plan.paid_through)) continue
      const cycleStart=cycle.start<plan.starts_on?plan.starts_on:cycle.start
      const minimum=addDays(cycleStart,plan.due_window-1)
      const due=minimum<cycle.end?minimum:cycle.end
      writes.push(database.stmt(`INSERT INTO fee_invoices(id,student_id,cycle_start,cycle_end,due_on,amount,discount)
        VALUES(?,?,?,?,?,?,?) ON CONFLICT(student_id,cycle_start,kind) DO NOTHING`,uid(),plan.student_id,cycleStart,cycle.end,due,plan.amount-plan.discount,plan.discount))
    }
  }
  if(writes.length) await database.batch(writes)
  return plans.length>pageSize?plans[pageSize-1].student_id:null
}
// The distinct ledger key keeps the due-date reminder independent of cycle offsets.
const overdueCadence=1000
export async function feeReminders(env:Env,day=pkDate()) {
  const database=db(env)
  const settings=await database.one<{reminder_days:string;overdue_reminder:number}>('SELECT reminder_days,overdue_reminder FROM academy_settings WHERE id=1')
  const cadence:number[]=JSON.parse(settings?.reminder_days??'[]')
  const dates=cadence.map(offset=>addDays(day,-offset))
  if(!dates.length && !settings?.overdue_reminder) return
  const invoices=await database.all<{id:string;student_id:string;cadence:number}>(`
    WITH due AS (
      SELECT i.id,i.student_id,i.cycle_start,
        CASE WHEN ? AND i.due_on=? THEN ${overdueCadence} ELSE CAST(julianday(?) - julianday(i.cycle_start) AS INTEGER) END cadence
      FROM fee_invoices i JOIN students s ON s.id=i.student_id
      WHERE i.paid<i.amount AND s.status='active' AND i.kind='cycle'
        AND ((? AND i.due_on=?) OR i.cycle_start IN (${placeholders(dates.length?dates:[null])}))
    )
    SELECT id,student_id,cadence FROM due
    WHERE NOT EXISTS(SELECT 1 FROM fee_reminders f WHERE f.invoice_id=due.id AND f.cadence=due.cadence)
    ORDER BY cycle_start,id LIMIT 3`,Number(settings?.overdue_reminder??0),addDays(day,-1),day,
    Number(settings?.overdue_reminder??0),addDays(day,-1),...(dates.length?dates:[null]))
  for(const invoice of invoices) {
    await database.batch([
      database.stmt('INSERT OR IGNORE INTO fee_reminders SELECT id,? FROM fee_invoices WHERE id=? AND paid<amount',invoice.cadence,invoice.id),
      ...alert(env,{eventKey:'fee:'+invoice.id+':'+invoice.cadence,kind:'fee',title:invoice.cadence===overdueCadence?'Academy fee overdue':'Academy fee reminder',
        body:'Review your current balance in the fee statement.',path:'/portal/fees',audience:'family',studentId:invoice.student_id,reference:invoice.id,
        guard:{sql:'EXISTS(SELECT 1 FROM fee_invoices WHERE id=? AND paid<amount)',params:[invoice.id]}}),
    ])
  }
}
fees.get('/fees',async c=>{
  const before=cursor(c)
  const filter=z.enum(['all','open','paid']).parse(c.req.query('status')??'all')
  const database=db(c)
  const invoices=await database.all<{page:string}>(`SELECT i.id,i.student_id,i.cycle_start,i.cycle_end,i.due_on,i.amount,i.discount,i.paid,i.kind,
    u.name,s.family_id,f.name family,i.due_on||i.id page FROM fee_invoices i JOIN students s ON s.id=i.student_id
    JOIN users u ON u.id=s.user_id JOIN families f ON f.id=s.family_id
    WHERE (?='all' OR (?='paid' AND i.paid=i.amount) OR (?='open' AND i.paid<i.amount)) AND (?='' OR i.due_on||i.id<?)
    ORDER BY i.due_on DESC,i.id DESC LIMIT 61`,filter,filter,filter,before,before)
  const [proofs,payments,reminders]=await Promise.all([
    database.all(`SELECT p.id,p.student_id,p.attachment_id,p.reference,p.status,u.name FROM payment_proofs p
      JOIN students s ON s.id=p.student_id JOIN users u ON u.id=s.user_id ORDER BY (p.status='pending') DESC,p.created_at DESC LIMIT 60`),
    database.all(`SELECT p.id,p.receipt,p.amount,p.received_on,p.method,f.name family,(l.id IS NOT NULL) reversed FROM payments p
      JOIN families f ON f.id=p.family_id LEFT JOIN ledger_adjustments l ON l.payment_id=p.id ORDER BY p.created_at DESC LIMIT 60`),
    database.all(`SELECT f.invoice_id,f.cadence,u.name FROM fee_reminders f JOIN fee_invoices i ON i.id=f.invoice_id
      JOIN students s ON s.id=i.student_id JOIN users u ON u.id=s.user_id ORDER BY i.cycle_start DESC LIMIT 60`),
  ])
  return c.json({invoices:invoices.slice(0,60),next:invoices.length===61?invoices[59].page:null,proofs,payments,reminders})
})
fees.get('/fees/proofs/:id',async c=>{
  const id=key.parse(c.req.param('id'))
  const database=db(c)
  const proof=await database.one<{family_id:string}>(`SELECT p.id,p.student_id,p.attachment_id,p.reference,p.status,p.created_at,s.family_id,
    u.name,g.name guardian FROM payment_proofs p JOIN students s ON s.id=p.student_id
    JOIN users u ON u.id=s.user_id JOIN users g ON g.id=p.guardian_id WHERE p.id=?`,id)
  if(!proof) return fail(404,'Payment proof unavailable')
  const invoices=await database.all(`SELECT i.id,i.student_id,i.cycle_start,i.cycle_end,i.due_on,i.amount,i.discount,i.paid,
    u.name,s.family_id,f.name family FROM fee_invoices i JOIN students s ON s.id=i.student_id
    JOIN users u ON u.id=s.user_id JOIN families f ON f.id=s.family_id WHERE s.family_id=? AND i.paid<i.amount
    ORDER BY i.due_on,i.id LIMIT 60`,proof.family_id)
  return c.json({proof,invoices})
})
function proofDecision(c:Ctx,id:string,student:string,guardian:string,decision:'verified'|'rejected',guard:{sql:string;params:unknown[]}) {
  return alert(c,{eventKey:'proof-decision:'+id,kind:'proof-decision',title:decision==='verified'?'Payment proof verified':'Payment proof rejected',
    body:decision==='verified'?'Your verified transfer has been recorded.':'The academy could not verify this transfer.',
    path:'/portal/fees',audience:'self',studentId:student,userId:guardian,reference:id,guard})
}
fees.put('/fees/plans/:student',async c=>{
  const student=key.parse(c.req.param('student'))
  const data=await json(c,z.object({anchor:z.number().int().min(1).max(31),window:z.number().int().min(1).max(31),amount:money,
    discount:money,startsOn:dateOnly,paidThrough:dateOnly.nullable(),opening:money.default(0)})
    .refine(input=>input.discount<=input.amount,'Discount exceeds the monthly fee'))
  const row=await db(c).one<{joined_on:string;anchor:number|null;starts_on:string|null;paid_through:string|null;cycle_count:number}>(`
    SELECT s.joined_on,p.anchor,p.starts_on,p.paid_through,(SELECT COUNT(*) FROM fee_invoices i WHERE i.student_id=s.id AND i.kind='cycle') cycle_count
    FROM students s LEFT JOIN fee_plans p ON p.student_id=s.id WHERE s.id=?`,student)
  if(!row || data.startsOn<row.joined_on) return fail(422,'Fee cycle cannot begin before joining')
  if(row.cycle_count && (data.anchor!==row.anchor || data.startsOn!==row.starts_on || data.paidThrough!==row.paid_through)) {
    fail(409,'Existing invoices preserve the original cycle. Adjust future fee amounts or discounts here.')
  }
  const database=db(c)
  const writes=[database.stmt(`INSERT INTO fee_plans VALUES(?,?,?,?,?,?,?) ON CONFLICT(student_id) DO UPDATE SET
    anchor=excluded.anchor,due_window=excluded.due_window,amount=excluded.amount,discount=excluded.discount,starts_on=excluded.starts_on,paid_through=excluded.paid_through`,
    student,data.anchor,data.window,data.amount,data.discount,data.startsOn,data.paidThrough)]
  if(data.opening) writes.push(database.stmt(`INSERT INTO fee_invoices(id,student_id,cycle_start,cycle_end,due_on,amount,kind)
    SELECT ?,?,?,?,?,?,'opening' WHERE NOT EXISTS(SELECT 1 FROM fee_invoices WHERE student_id=? AND kind='opening')`,
    uid(),student,data.startsOn,data.startsOn,data.startsOn,data.opening,student))
  writes.push(audit(c,'save','fee_plan',student))
  await database.batch(writes)
  return c.json({ok:true})
})
fees.post('/fees/reconcile',async c=>{
  const data=await json(c,z.object({months:z.number().int().min(1).max(12).default(1),studentId:key.optional(),after:key.optional()}))
  const next=await reconcile(c.env,pkDate(),data.months,data.studentId,data.after)
  return c.json({ok:true,next})
})
const allocation=z.object({invoiceId:key,amount:money.positive()})
fees.post('/fees/payments',async c=>{
  const data=await json(c,z.object({
    idempotency:key,familyId:key,amount:money.positive(),receivedOn:dateOnly,method:z.enum(['cash','transfer']),
    reference:z.string().trim().max(120).optional(),proofId:key.optional(),confirmed:z.literal(true),
    allocations:z.array(allocation).max(30).default([]),oldestFirst:z.boolean().default(false),
  }).refine(input=>input.receivedOn<=pkDate(),'Payment date cannot be in the future')
    .refine(input=>input.method!=='transfer' || Boolean(input.reference),'Enter the verified transfer reference'))
  const database=db(c)
  const fingerprint=await digest(JSON.stringify(data))
  const existing=await database.one<{fingerprint:string;receipt:string}>('SELECT fingerprint,receipt FROM payments WHERE id=?',data.idempotency)
  if(existing) {
    if(existing.fingerprint!==fingerprint) fail(409,'Payment request key has already been used')
    return c.json({id:data.idempotency,receipt:existing.receipt})
  }
  if(data.proofId && data.method!=='transfer') fail(422,'Payment proofs require a verified transfer')
  const proof=data.proofId?await database.one<{student_id:string;guardian_id:string;status:string;family_id:string}>(`
    SELECT p.student_id,p.guardian_id,p.status,s.family_id FROM payment_proofs p JOIN students s ON s.id=p.student_id WHERE p.id=?`,data.proofId):null
  if(data.proofId && (!proof || proof.status!=='pending' || proof.family_id!==data.familyId)) fail(409,'Payment proof is unavailable for this family')
  let allocations=data.allocations
  if(data.oldestFirst && !allocations.length) {
    const outstanding=await database.all<{id:string;balance:number}>(`SELECT i.id,i.amount-i.paid balance FROM fee_invoices i JOIN students s ON s.id=i.student_id
      WHERE s.family_id=? AND i.paid<i.amount ORDER BY i.due_on,i.cycle_start,i.id LIMIT 30`,data.familyId)
    let remaining=data.amount
    allocations=[]
    for(const invoice of outstanding) {
      if(!remaining) break
      const amount=Math.min(remaining,invoice.balance)
      allocations.push({invoiceId:invoice.id,amount})
      remaining-=amount
    }
  }
  const keys=allocations.map(row=>row.invoiceId)
  if(!keys.length || new Set(keys).size!==keys.length || allocations.reduce((total,row)=>total+row.amount,0)!==data.amount) fail(422,'Allocate the entire amount across distinct invoices')
  const invoices=await database.all<{id:string;student_id:string;balance:number}>(`SELECT i.id,i.student_id,i.amount-i.paid balance FROM fee_invoices i JOIN students s ON s.id=i.student_id
    WHERE s.family_id=? AND i.id IN (${placeholders(keys)})`,data.familyId,...keys)
  if(invoices.length!==keys.length || invoices.some(row=>(allocations.find(allocation=>allocation.invoiceId===row.id)?.amount??0)>row.balance)) fail(409,'Invoice balances or family selections changed')
  if(proof && !invoices.some(row=>row.student_id===proof.student_id)) fail(422,'Allocate part of the verified payment to the student on the proof')
  const receipt='SA-'+data.receivedOn.replaceAll('-','')+'-'+uid().slice(0,12).toUpperCase()
  const writes=[database.stmt('INSERT INTO payments VALUES(?,?,?,?,?,?,?,?,?,?)',data.idempotency,receipt,data.familyId,data.amount,data.method,
    data.receivedOn,data.reference||null,c.get('session').id,now(),fingerprint)]
  for(const row of allocations) writes.push(database.stmt('INSERT INTO payment_allocations VALUES(?,?,?)',data.idempotency,row.invoiceId,row.amount))
  if(data.proofId&&proof) writes.push(database.stmt("UPDATE payment_proofs SET status='verified',payment_id=? WHERE id=?",data.idempotency,data.proofId),
    ...proofDecision(c,data.proofId,proof.student_id,proof.guardian_id,'verified',{
      sql:"EXISTS(SELECT 1 FROM payment_proofs WHERE id=? AND status='verified' AND payment_id=?)",params:[data.proofId,data.idempotency],
    }))
  writes.push(audit(c,'record','payment',data.idempotency))
  try { await database.batch(writes) }
  catch(error) {
    const retry=await database.one<{fingerprint:string;receipt:string}>('SELECT fingerprint,receipt FROM payments WHERE id=?',data.idempotency)
    if(retry?.fingerprint===fingerprint) return c.json({id:data.idempotency,receipt:retry.receipt})
    throw error
  }
  if(proof) c.executionCtx.waitUntil(runOutbox(c.env))
  return c.json({id:data.idempotency,receipt},201)
})
fees.post('/fees/payments/:id/reverse',async c=>{
  requireRecent(c)
  const payment=key.parse(c.req.param('id'))
  const {reason}=await json(c,z.object({reason:note.min(3)}))
  const database=db(c)
  await database.batch([database.stmt('INSERT INTO ledger_adjustments VALUES(?,?,?,?,?)',uid(),payment,reason,c.get('session').id,now()),audit(c,'reverse','payment',payment)])
  return c.json({ok:true})
})
fees.post('/fees/proofs/:id/reject',async c=>{
  const id=key.parse(c.req.param('id'))
  const database=db(c)
  const proof=await database.one<{student_id:string;guardian_id:string;status:string}>('SELECT student_id,guardian_id,status FROM payment_proofs WHERE id=?',id)
  if(!proof || proof.status!=='pending') return fail(409,'Proof is no longer pending')
  const operation=uid()
  const guard={sql:'EXISTS(SELECT 1 FROM payment_proofs WHERE id=? AND review_operation=?)',params:[id,operation]}
  const [result]=await database.batch([
    database.stmt("UPDATE payment_proofs SET status='rejected',review_operation=? WHERE id=? AND status='pending'",operation,id),
    database.stmt(`INSERT INTO audit_logs SELECT ?,?,'reject','payment_proof',?,? WHERE ${guard.sql}`,uid(),c.get('session').id,id,now(),...guard.params),
    ...proofDecision(c,id,proof.student_id,proof.guardian_id,'rejected',guard),
  ])
  if(!result.meta.changes) fail(409,'Proof is no longer pending')
  c.executionCtx.waitUntil(runOutbox(c.env))
  return c.json({ok:true})
})
parentFees.get('/fees/:student',async c=>{
  const account=requireRole(c,'parent')
  const student=key.parse(c.req.param('student'))
  await studentScope(c,student)
  const database=db(c)
  const [invoices,payments,proofs,details]=await Promise.all([
    database.all('SELECT id,cycle_start,cycle_end,due_on,amount,paid,discount,kind FROM fee_invoices WHERE student_id=? ORDER BY cycle_start DESC LIMIT 60',student),
    database.all(`SELECT p.id,p.receipt,p.received_on,p.method,SUM(a.amount) amount,(l.id IS NOT NULL) reversed FROM payments p
      JOIN payment_allocations a ON a.payment_id=p.id JOIN fee_invoices i ON i.id=a.invoice_id
      LEFT JOIN ledger_adjustments l ON l.payment_id=p.id WHERE i.student_id=? GROUP BY p.id ORDER BY p.created_at DESC LIMIT 60`,student),
    database.all('SELECT id,status,reference,attachment_id,created_at FROM payment_proofs WHERE student_id=? AND guardian_id=? ORDER BY created_at DESC LIMIT 40',student,account.id),
    database.one('SELECT payment_details,payment_qr FROM academy_settings WHERE id=1'),
  ])
  return c.json({invoices,payments,proofs,details})
})
parentFees.post('/proofs',async c=>{
  const session=requireRole(c,'parent')
  const data=await json(c,z.object({studentId:key,attachmentId:key,reference:note.min(1).max(120)}))
  await studentScope(c,data.studentId)
  if(!await db(c).one('SELECT id FROM attachments WHERE id=? AND uploader=?',data.attachmentId,session.id)) fail(404,'Attachment unavailable')
  const id=uid()
  const database=db(c)
  const saved=await database.batch([
    database.stmt(`INSERT INTO payment_proofs(id,student_id,guardian_id,attachment_id,reference,created_at)
      SELECT ?,g.student_id,g.guardian_id,a.id,?,? FROM guardian_student_links g JOIN students s ON s.id=g.student_id
      JOIN attachments a ON a.id=? AND a.uploader=g.guardian_id AND a.purpose='private'
      WHERE g.student_id=? AND g.guardian_id=? AND s.status='active' ON CONFLICT(attachment_id) DO NOTHING`,id,data.reference,now(),data.attachmentId,data.studentId,session.id),
    database.stmt(`INSERT INTO audit_logs SELECT ?,?,'submit','proof',?,? WHERE EXISTS(SELECT 1 FROM payment_proofs WHERE id=?)`,
      uid(),session.id,id,now(),id),
    ...alert(c,{eventKey:'proof-submission:'+id,kind:'owner-proof',title:'Payment proof submitted',body:data.reference,
      path:'/portal/fees?proof='+id,audience:'owner',studentId:data.studentId,reference:id,
      guard:{sql:'EXISTS(SELECT 1 FROM payment_proofs WHERE id=?)',params:[id]}}),
  ])
  if(!saved[0].meta.changes) {
    const retry=await database.one<{id:string;reference:string}>(`SELECT p.id,p.reference FROM payment_proofs p
      JOIN guardian_student_links l ON l.guardian_id=p.guardian_id AND l.student_id=p.student_id
      JOIN students s ON s.id=p.student_id AND s.status='active'
      WHERE p.attachment_id=? AND p.student_id=? AND p.guardian_id=?`,data.attachmentId,data.studentId,session.id)
    if(!retry) return fail(404,'Student or attachment unavailable')
    if(retry.reference!==data.reference) return fail(409,'This attachment was already submitted')
    return c.json({id:retry.id})
  }
  c.executionCtx.waitUntil(runOutbox(c.env))
  return c.json({id},201)
})
export const receipts=new Hono<AppContext>()
receipts.get('/:id',async c=>{
  const session=requireRole(c,'owner','parent')
  const id=key.parse(c.req.param('id'))
  const database=db(c)
  const receipts=await database.all<{amount:number}>(`SELECT p.receipt,p.received_on,p.method,a.amount,i.cycle_start,i.cycle_end,u.name,
    (l.id IS NOT NULL) reversed FROM payments p JOIN payment_allocations a ON a.payment_id=p.id JOIN fee_invoices i ON i.id=a.invoice_id
    JOIN students s ON s.id=i.student_id JOIN users u ON u.id=s.user_id LEFT JOIN ledger_adjustments l ON l.payment_id=p.id
    WHERE p.id=? AND (?='owner' OR (s.status='active' AND EXISTS(SELECT 1 FROM guardian_student_links g WHERE g.student_id=s.id AND g.guardian_id=?)))
    ORDER BY u.name,i.cycle_start`,id,session.role,session.id)
  if(!receipts.length) fail(404,'Receipt unavailable')
  return c.json({rows:receipts,total:receipts.reduce((sum,row)=>sum+row.amount,0)})
})
export async function runScheduled(env:Env,scheduledTime=Date.now()) {
  const database=db(env)
  const day=pkDate(scheduledTime)
  const stateKey='fees:'+day
  const state=await database.one<{cursor:string|null}>('SELECT cursor FROM maintenance_state WHERE key=?',stateKey)
  if(!state || state.cursor!==null) {
    const next=await reconcile(env,day,1,undefined,state?.cursor??'')
    await database.run(`INSERT INTO maintenance_state(key,created_at,cursor) VALUES(?,?,?)
      ON CONFLICT(key) DO UPDATE SET cursor=excluded.cursor
      WHERE maintenance_state.cursor IS NOT NULL AND (excluded.cursor IS NULL OR excluded.cursor>maintenance_state.cursor)`,stateKey,now(),next)
  } else {
    await feeReminders(env,day)
    const upcoming=await database.all<{id:string;student_id:string;topic:string}>(`SELECT t.id,r.student_id,t.topic FROM physical_tests t
      JOIN test_results r ON r.test_id=t.id JOIN students s ON s.id=r.student_id
      WHERE t.reminder=1 AND t.published_at IS NULL AND t.day=? AND s.status='active'
        AND NOT EXISTS(SELECT 1 FROM notifications n WHERE n.event_key='test-reminder:'||t.id||':'||r.student_id)
      ORDER BY t.id,r.student_id LIMIT 3`,addDays(day,1))
    for(const test of upcoming) await database.batch(alert(env,{
      eventKey:'test-reminder:'+test.id+':'+test.student_id,kind:'test',title:'Physical test tomorrow',body:test.topic,
      path:'/portal/tests',audience:'learning',studentId:test.student_id,
    }))
    const revisions=await database.all<{id:string;student_id:string;title:string}>(`SELECT r.id,r.student_id,r.title
      FROM revision_reminders r JOIN students s ON s.id=r.student_id WHERE r.day=? AND s.status='active'
      AND NOT EXISTS(SELECT 1 FROM notifications n WHERE n.event_key='revision-reminder:'||r.id)
      ORDER BY r.id LIMIT 2`,day)
    for(const revision of revisions) await database.batch(alert(env,{
      eventKey:'revision-reminder:'+revision.id,kind:'learning',title:'Revision reminder',body:revision.title,
      path:'/portal/learning',audience:'learning',studentId:revision.student_id,
    }))
  }
  await runOutbox(env)
  const at=now()
  await database.batch([
    database.stmt('DELETE FROM rate_limits WHERE key IN (SELECT key FROM rate_limits WHERE expires_at<? LIMIT 100)',at),
    database.stmt('DELETE FROM auth_challenges WHERE id IN (SELECT id FROM auth_challenges WHERE expires_at<? LIMIT 100)',at),
    database.stmt('DELETE FROM maintenance_state WHERE created_at<?',at-7*86_400_000),
    database.stmt(`DELETE FROM attachments WHERE id IN (SELECT a.id FROM attachments a WHERE a.created_at<?
      AND NOT EXISTS(SELECT 1 FROM report_files r WHERE r.attachment_id=a.id)
      AND NOT EXISTS(SELECT 1 FROM learning_activities l WHERE l.attachment_id=a.id)
      AND NOT EXISTS(SELECT 1 FROM homework_assignments h WHERE h.attachment_id=a.id)
      AND NOT EXISTS(SELECT 1 FROM announcements n WHERE n.attachment_id=a.id)
      AND NOT EXISTS(SELECT 1 FROM payment_proofs p WHERE p.attachment_id=a.id)
      AND NOT EXISTS(SELECT 1 FROM academy_settings s WHERE s.payment_qr=a.id)
      AND NOT EXISTS(SELECT 1 FROM achievements ac WHERE ac.photo_id=a.id) LIMIT 8)`,at-86_400_000),
  ])
}
