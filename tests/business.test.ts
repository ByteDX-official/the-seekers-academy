import { createECDH, randomBytes } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import type { SQLInputValue } from 'node:sqlite'
import { describe, expect, it, vi } from 'vitest'
import { alert, runOutbox } from '../worker/alerts'
import { b64 } from '../worker/core'
import type { Env } from '../worker/core'
import { feeReminders, reconcile } from '../worker/fees'

function testDatabase() {
  const sql=new DatabaseSync(':memory:')
  for(const file of readdirSync('migrations').filter(file=>file.endsWith('.sql')).sort()) {
    sql.exec(readFileSync('migrations/'+file,'utf8'))
  }
  function prepare(query:string) {
    return {bind(...values:SQLInputValue[]) {
      const statement=sql.prepare(query)
      return {
        first:async()=>statement.get(...values)??null,
        all:async()=>({results:statement.all(...values)}),
        run:async()=>({meta:statement.run(...values)}),
      }
    }}
  }
  const DB={prepare,async batch(statements:{run:()=>Promise<unknown>}[]) {
    sql.exec('BEGIN')
    try {
      const results=[]
      for(const statement of statements) results.push(await statement.run())
      sql.exec('COMMIT')
      return results
    } catch(error) {sql.exec('ROLLBACK');throw error}
  }} as unknown as D1Database
  sql.exec(`INSERT INTO users(id,role,name,language,created_at) VALUES
    ('owner','owner','Example owner','en',0),('parent','parent','Example parent','ur',0),('student','student','Example student','en',0);
    INSERT INTO families VALUES('family','Example household');
    INSERT INTO students VALUES('child','student','family','EXAMPLE-1','2027-12-31',NULL,'active');
    INSERT INTO guardians VALUES('parent',0);
    INSERT INTO guardian_student_links VALUES('parent','child',0);`)
  return {sql,env:{DB,PUSH_ENABLED:'false'} as Env}
}

describe('invoice and reminder transactions',()=>{
  it('preserves advance snapshots, then sends the real due-date reminder once with no student recipient',async()=>{
    const {sql,env}=testDatabase()
    try {
      sql.exec("INSERT INTO fee_plans VALUES('child',31,20,700000,50000,'2027-12-31','2028-01-30')")
      await reconcile(env,'2028-02-13')
      const invoices=sql.prepare('SELECT id,cycle_start,cycle_end,due_on,amount FROM fee_invoices ORDER BY cycle_start').all()
      expect(invoices).toMatchObject([
        {cycle_start:'2028-01-31',cycle_end:'2028-02-28',due_on:'2028-02-19',amount:650000},
        {cycle_start:'2028-02-29',cycle_end:'2028-03-30',due_on:'2028-03-19',amount:650000},
      ])
      sql.exec("UPDATE fee_plans SET amount=800000 WHERE student_id='child'")
      await reconcile(env,'2028-02-13')
      expect(sql.prepare('SELECT id,cycle_start,cycle_end,due_on,amount FROM fee_invoices ORDER BY cycle_start').all()).toEqual(invoices)
      await feeReminders(env,'2028-02-10')
      expect(sql.prepare('SELECT cadence FROM fee_reminders').all()).toEqual([])
      await feeReminders(env,'2028-02-20')
      await feeReminders(env,'2028-02-20')
      expect(sql.prepare('SELECT cadence FROM fee_reminders').all()).toEqual([{cadence:1000}])
      expect(sql.prepare('SELECT user_id FROM notification_recipients').all()).toEqual([{user_id:'parent'}])
      const advance=String(invoices[1].id)
      sql.prepare('UPDATE fee_invoices SET paid=amount WHERE id=?').run(advance)
      await feeReminders(env,'2028-02-26')
      await feeReminders(env,'2028-03-20')
      expect(sql.prepare('SELECT COUNT(*) total FROM fee_reminders').get()).toEqual({total:1})
    } finally {sql.close()}
  })
})

function pushKeys() {
  const key=createECDH('prime256v1')
  const publicKey=b64(key.generateKeys())
  const secret=key.getPrivateKey()
  const privateKey=Buffer.alloc(32)
  secret.copy(privateKey,privateKey.length-secret.length)
  return {publicKey,privateKey:b64(privateKey)}
}

describe('leased Web Push provider adapter',()=>{
  it('leases once across workers, retries after backoff, and preserves unread feed on failure and expiry',async()=>{
    const {sql,env}=testDatabase()
    try {
      const vapid=pushKeys(),browser=pushKeys()
      Object.assign(env,{PUSH_ENABLED:'true',VAPID_SUBJECT:'mailto:test@example.invalid',
        VAPID_PUBLIC_KEY:vapid.publicKey,VAPID_PRIVATE_KEY:vapid.privateKey})
      const expires=Date.now()+300000
      sql.prepare("INSERT INTO device_sessions VALUES('device','fixture-digest','parent','Fictional device',0,0,?,?,NULL,NULL)").run(expires,expires)
      sql.prepare("INSERT INTO push_subscriptions VALUES('sub','device','https://fcm.googleapis.com/fcm/send/fictional',?,?,0)")
        .run(browser.publicKey,b64(randomBytes(16)))
      const event={eventKey:'event-one',kind:'test',title:'Notification test',body:'A test',path:'/portal/updates',audience:'self' as const,userId:'parent'}
      await env.DB.batch(alert(env,event))
      await env.DB.batch(alert(env,event))
      const send=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null,{status:503})).mockResolvedValueOnce(new Response(null,{status:410}))
      await Promise.all([runOutbox(env,send),runOutbox(env,send)])
      expect(send).toHaveBeenCalledTimes(1)
      expect(send.mock.calls[0][1]).toMatchObject({redirect:'manual',headers:{'content-encoding':'aes128gcm'}})
      expect(sql.prepare('SELECT state,attempts,last_status FROM outbox_jobs').get()).toEqual({state:'queued',attempts:1,last_status:503})
      await runOutbox(env,send)
      expect(send).toHaveBeenCalledTimes(1)
      sql.exec('UPDATE outbox_jobs SET available_at=0')
      await runOutbox(env,send)
      expect(send).toHaveBeenCalledTimes(2)
      expect(sql.prepare('SELECT state,attempts,last_status FROM outbox_jobs').get()).toEqual({state:'failed',attempts:2,last_status:410})
      expect(sql.prepare('SELECT COUNT(*) total FROM push_subscriptions').get()).toEqual({total:0})
      expect(sql.prepare('SELECT user_id,read_at FROM notification_recipients').all()).toEqual([{user_id:'parent',read_at:null}])
    } finally {sql.close()}
  })
  it('skips obsolete announcement deliveries and distinguishes provider acceptance from read',async()=>{
    const {sql,env}=testDatabase()
    try {
      const vapid=pushKeys(),browser=pushKeys()
      Object.assign(env,{PUSH_ENABLED:'true',VAPID_SUBJECT:'mailto:test@example.invalid',
        VAPID_PUBLIC_KEY:vapid.publicKey,VAPID_PRIVATE_KEY:vapid.privateKey})
      const expires=Date.now()+300000
      sql.prepare("INSERT INTO device_sessions VALUES('device','fixture-digest','parent','Fictional device',0,0,?,?,NULL,NULL)").run(expires,expires)
      sql.prepare("INSERT INTO push_subscriptions VALUES('sub','device','https://fcm.googleapis.com/fcm/send/fictional',?,?,0)")
        .run(browser.publicKey,b64(randomBytes(16)))
      sql.exec("INSERT INTO announcements(id,title,body,status,version) VALUES('notice','Community notice','Fictional','published',1)")
      const notice={kind:'announcement',title:'Community notice',body:'Fictional',path:'/portal/updates',audience:'announcement' as const,reference:'notice'}
      await env.DB.batch(alert(env,{...notice,eventKey:'announcement:notice:1'}))
      sql.exec("UPDATE announcements SET version=2 WHERE id='notice'")
      await env.DB.batch(alert(env,{...notice,eventKey:'announcement:notice:2'}))
      const send=vi.fn<typeof fetch>().mockResolvedValue(new Response(null,{status:201}))
      await runOutbox(env,send)
      expect(send).toHaveBeenCalledTimes(1)
      expect(sql.prepare(`SELECT event_key,state,r.read_at FROM outbox_jobs j JOIN notifications n ON j.notification_id=n.id
        JOIN notification_recipients r ON r.notification_id=n.id AND r.user_id='parent' ORDER BY event_key`).all())
        .toEqual([{event_key:'announcement:notice:1',state:'skipped',read_at:null},{event_key:'announcement:notice:2',state:'accepted',read_at:null}])
    } finally {sql.close()}
  })
})
