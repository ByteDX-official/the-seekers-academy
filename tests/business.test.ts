import { createECDH, randomBytes } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import type { SQLInputValue } from 'node:sqlite'
import { describe, expect, it, vi } from 'vitest'
import { alert, runOutbox } from '../worker/alerts'
import { b64, digest } from '../worker/core'
import worker from '../worker/index'
import type { Env } from '../worker/core'
import { feeReminders, reconcile } from '../worker/fees'
import { romanUrdu } from '../src/locales/roman-urdu'

function testDatabase(lastMigration=10) {
  const sql=new DatabaseSync(':memory:')
  for(const file of readdirSync('migrations').filter(file=>file.endsWith('.sql')).sort()) {
    if(Number(file.slice(0,4))<=lastMigration) sql.exec(readFileSync('migrations/'+file,'utf8'))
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
    INSERT INTO students(id,user_id,family_id,reference,joined_on,baseline_on,status) VALUES('child','student','family','EXAMPLE-1','2027-12-31',NULL,'active');
    INSERT INTO guardians(user_id,verified_at) VALUES('parent',0);
    INSERT INTO guardian_student_links VALUES('parent','child',0);`)
  return {sql,env:{DB,PUSH_ENABLED:'false'} as Env}
}

describe('owner acceptance migration and localization',()=>{
  it('upgrades the previous schema while preserving passkeys, active sessions, enrollments, and original dates',()=>{
    const {sql}=testDatabase(6)
    try {
      sql.exec(`INSERT INTO passkeys(id,user_id,public_key,counter,transports) VALUES('fictional-key','owner','fictional-public-key',1,'[]');
        INSERT INTO device_sessions VALUES('owner-session','owner-digest','owner','Fictional laptop',0,0,9999999999999,9999999999999,0,NULL);
        INSERT INTO student_enrollments VALUES('enrollment','child','grade-10',NULL,'2027-12-31',NULL);
        INSERT INTO fee_plans VALUES('child',31,10,540000,0,'2027-12-31',NULL);`)
      sql.exec(readFileSync('migrations/0007_owner_acceptance.sql','utf8'))
      expect(sql.prepare('SELECT joined_on,joining_precision,joining_value FROM students').get())
        .toEqual({joined_on:'2027-12-31',joining_precision:'exact',joining_value:'2027-12-31'})
      expect(sql.prepare('SELECT started_on FROM student_enrollments').get()).toEqual({started_on:'2027-12-31'})
      expect(sql.prepare('SELECT anchor,amount FROM fee_plans').get()).toEqual({anchor:31,amount:540000})
      expect(sql.prepare('SELECT id,counter FROM passkeys').get()).toEqual({id:'fictional-key',counter:1})
      expect(sql.prepare('SELECT id,digest,revoked_at FROM device_sessions').get())
        .toEqual({id:'owner-session',digest:'owner-digest',revoked_at:null})
      expect(sql.prepare("SELECT COALESCE(display_language,language) language FROM users WHERE id='parent'").get()).toEqual({language:'ur'})
      sql.exec("UPDATE users SET display_language='ur-Latn' WHERE id='parent'")
      expect(sql.prepare("SELECT COALESCE(display_language,language) language FROM users WHERE id='parent'").get()).toEqual({language:'ur-Latn'})
      expect(()=>sql.exec("UPDATE users SET display_language='other' WHERE id='parent'")).toThrow()
      expect(sql.prepare('PRAGMA foreign_key_check').all()).toEqual([])
    } finally {sql.close()}
  })
  it('preserves the 0007 rows and credentials when adding shared profiles and study modes',async()=>{
    const {sql,env}=testDatabase(7)
    try {
      sql.exec(`INSERT INTO passkeys(id,user_id,public_key,counter,transports) VALUES('example-key','owner','fictional-public-key',7,'[]');
        INSERT INTO device_sessions VALUES('owner-session','owner-digest','owner','Fictional laptop',0,0,9999999999999,9999999999999,0,NULL);
        INSERT INTO device_sessions VALUES('parent-session','parent-digest','parent','Fictional phone',0,0,9999999999999,9999999999999,NULL,NULL);
        INSERT INTO student_enrollments VALUES('enrollment','child','grade-10',NULL,'2027-12-31',NULL);
        INSERT INTO fee_plans VALUES('child',31,10,540000,0,'2027-12-31',NULL);
        INSERT INTO attendance_sessions VALUES('2027-12-31','14:00','18:00','14:30');
        INSERT INTO attendance_records(day,student_id,status,marked_at,actor) VALUES('2027-12-31','child','present',123,'owner');
        INSERT INTO notifications(id,event_key,kind,title,body,path,created_at) VALUES('old-notice','old-event','test','Example','Example','/portal/updates',0);
        INSERT INTO notification_recipients VALUES('old-notice','parent',5);
        INSERT INTO audit_logs VALUES('old-audit','owner','test','student','child',0);
        UPDATE users SET display_language='ur-Latn' WHERE id='parent';`)
      const legacyCredentials={owner:'o'.repeat(43),parent:'p'.repeat(43)}
      for(const [profile,credential] of Object.entries(legacyCredentials)) {
        sql.prepare('UPDATE device_sessions SET digest=? WHERE id=?').run(await digest(credential),profile+'-session')
      }
      const tables=['users','passkeys','device_sessions','student_enrollments','guardians','guardian_student_links','fee_plans',
        'attendance_records','notifications','notification_recipients','audit_logs']
      const before=tables.map(table=>sql.prepare('SELECT '+(table==='guardians'?'user_id,verified_at':'*')+' FROM '+table+' ORDER BY rowid').all())
      sql.exec(readFileSync('migrations/0008_predeployment.sql','utf8'))
      expect(tables.map(table=>sql.prepare('SELECT '+(table==='guardians'?'user_id,verified_at':'*')+' FROM '+table+' ORDER BY rowid').all())).toEqual(before)
      expect(sql.prepare('SELECT study_mode,portal_enabled FROM students').get()).toEqual({study_mode:'exam',portal_enabled:1})
      expect(sql.prepare('SELECT COUNT(*) total FROM installations').get()).toEqual({total:0})
      expect(sql.prepare('PRAGMA foreign_key_check').all()).toEqual([])
      Object.assign(env,{APP_ORIGIN:'http://localhost:5173',APP_ENV:'development'})
      for(const [role,credential] of Object.entries(legacyCredentials)) {
        const response=await worker.fetch(new Request(env.APP_ORIGIN+'/api/auth/session',{
          headers:{Cookie:'academy-local='+credential},
        }),env,{} as ExecutionContext)
        expect(response.status).toBe(200)
        expect(await response.json()).toMatchObject({user:{role},scope:role+'-session',sharedDevice:false,needsSetup:false})
      }
    } finally {sql.close()}
  })
  it('keeps Roman Urdu labels in Latin script, with all message placeholders intact',()=>{
    expect(romanUrdu).toMatchObject({Present:'Hazir',Absent:'Ghair hazir','Attendance today':'Aaj ki hazri',Save:'Save karein'})
    const tokens=(value:string)=>(value.match(/\{\{\w+\}\}/gu)??[]).sort()
    for(const [key,value] of Object.entries(romanUrdu)) {
      expect(value,key).not.toMatch(/\p{Script=Arabic}/u)
      expect(tokens(value),key).toEqual(tokens(key))
    }
  })
})

describe('production compatibility at migration 0009',()=>{
  it('maps class names and preserves populated academy data and credentials through migration 0011',async()=>{
    const {sql,env}=testDatabase(8)
    try {
      sql.exec(`INSERT INTO subjects VALUES('chem-ten','grade-10','Chemistry',3),('chem-nine','grade-9',' CHEMISTRY ',2),
        ('sci-one','grade-9','Computer Science',1),('sci-two','grade-9','computer  SCIENCE',2),('sci-ten','grade-10','Computer Science',2);
        INSERT INTO curriculum_versions VALUES('chem-v','chem-ten','Fictional chapters');
        INSERT INTO curriculum_units VALUES('chem-unit','chem-v','Lesson One',4);
        INSERT INTO student_enrollments VALUES('enroll-nine','child','grade-10',NULL,'2027-12-31',NULL);
        INSERT INTO student_subjects VALUES('enrolled-chem','enroll-nine','chem-ten','chem-v',3);
        INSERT INTO syllabus_progress(student_subject_id,mode,percent,phase,baseline_on,updated_at) VALUES('enrolled-chem','weighted',100,'completed','2027-12-31',100);
        INSERT INTO progress_units VALUES('enrolled-chem','chem-unit');
        INSERT INTO attendance_sessions VALUES('2027-12-31','14:00','18:00','14:30');
        INSERT INTO attendance_records(day,student_id,status,arrival_at,checkout_at,marked_at,actor) VALUES('2027-12-31','child','present',10,20,30,'owner');
        INSERT INTO physical_tests(id,subject_id,topic,day,total,actor) VALUES('physical','chem-ten','Fictional exam','2027-12-31',100,'owner');
        INSERT INTO test_results(test_id,student_id,status,marks,remarks) VALUES('physical','child','scored',87,'Fictional result');
        INSERT INTO fee_plans VALUES('child',31,10,540000,0,'2027-12-31',NULL);
        INSERT INTO fee_invoices(id,student_id,cycle_start,cycle_end,due_on,amount) VALUES('invoice','child','2027-12-31','2028-01-30','2028-01-09',540000);
        INSERT INTO payments VALUES('example-payment','EXAMPLE-RECEIPT','family',150000,'cash','2027-12-31',NULL,'owner',0,'test');
        INSERT INTO payment_allocations VALUES('example-payment','invoice',150000);
        INSERT INTO notifications(id,event_key,kind,title,body,path,created_at) VALUES('notice','fixture-event','test','Sample','Fictional text','/portal/updates',0);
        INSERT INTO notification_recipients VALUES('notice','parent',NULL);
        INSERT INTO passkeys(id,user_id,public_key,counter,transports) VALUES('example-passkey','owner','fixture-only',4,'[]');
        INSERT INTO device_sessions VALUES('owner-device','owner-digest','owner','Fictional laptop',0,0,9999999999999,9999999999999,0,NULL),
          ('parent-device','parent-digest','parent','Fictional phone',0,0,9999999999999,9999999999999,NULL,NULL),
          ('child-device','child-digest','student','Fictional tablet',0,0,9999999999999,9999999999999,NULL,NULL);
        INSERT INTO push_subscriptions VALUES('parent-endpoint','parent-device','https://fcm.googleapis.com/fixture','dummy','dummy',0);
        INSERT INTO installations(id,digest,active_session_id,created_at) VALUES('fixture-phone','fixture-digest','child-device',0);
        INSERT INTO installation_profiles VALUES('child-device','fixture-phone',1);
        INSERT INTO installation_subscriptions VALUES('shared-endpoint','fixture-phone','https://fcm.googleapis.com/shared-fixture','dummy','dummy',0);`)
      const cookie='o'.repeat(43)
      sql.prepare("UPDATE device_sessions SET digest=? WHERE id='owner-device'").run(await digest(cookie))
      const names=sql.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all().map(row=>String(row.name))
      const snapshot=()=>names.map(name=>sql.prepare('SELECT * FROM "'+name+'" ORDER BY rowid').all())
      const before=snapshot()
      sql.exec(readFileSync('migrations/0009_catalogue_lifecycle.sql','utf8'))
      expect(snapshot()).toEqual(before)
      expect(sql.prepare('PRAGMA foreign_key_check').all()).toEqual([])
      expect(sql.prepare("SELECT name_key FROM master_subjects ORDER BY name_key").all()).toEqual([{name_key:'chemistry'}])
      const links=sql.prepare('SELECT subject_id,master_id FROM class_subject_assignments ORDER BY subject_id').all()
      expect(links.map(row=>row.subject_id)).toEqual(['chem-nine','chem-ten'])
      expect(links[0].master_id).toEqual(links[1].master_id)
      sql.exec(readFileSync('migrations/0010_notification_readiness.sql','utf8'))
      const tables=sql.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all()
      const beforeAssessment=()=>tables.map(({name})=>sql.prepare('SELECT * FROM "'+String(name)+'" ORDER BY rowid').all())
      const preAssessmentRows=beforeAssessment()
      sql.exec(readFileSync('migrations/0011_assessment_engine.sql','utf8'))
      expect(beforeAssessment()).toEqual(preAssessmentRows)
      expect(sql.prepare('PRAGMA foreign_key_check').all()).toEqual([])
      Object.assign(env,{APP_ORIGIN:'http://localhost:5173',APP_ENV:'development'})
      const response=await worker.fetch(new Request(env.APP_ORIGIN+'/api/auth/session',{headers:{Cookie:'academy-local='+cookie}}),env,{} as ExecutionContext)
      expect(await response.json()).toMatchObject({user:{role:'owner'},scope:'owner-device',needsSetup:false})
    } finally {sql.close()}
  })
})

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
  it('queues an owner review notice once and sends only to the owner device',async()=>{
    const {sql,env}=testDatabase()
    try {
      const vapid=pushKeys(),browser=pushKeys()
      Object.assign(env,{PUSH_ENABLED:'true',VAPID_SUBJECT:'mailto:test@example.invalid',VAPID_PUBLIC_KEY:vapid.publicKey,VAPID_PRIVATE_KEY:vapid.privateKey})
      const expires=Date.now()+300000
      const session=sql.prepare('INSERT INTO device_sessions VALUES(?,?,?,?,0,0,?,?,NULL,NULL)')
      const sub=sql.prepare('INSERT INTO push_subscriptions VALUES(?,?,?,?,?,0)')
      for(const id of ['owner','parent']) {
        session.run(id+'-device',id+'-digest',id,'Fictional device',expires,expires)
        sub.run(id+'-sub',id+'-device','https://fcm.googleapis.com/fcm/send/fictional-'+id,browser.publicKey,b64(randomBytes(16)))
      }
      const event={eventKey:'proof-submission:fictional',kind:'owner-proof',title:'Payment proof submitted',body:'Fictional reference',
        path:'/portal/fees?proof=fictional',studentId:'child',audience:'owner' as const}
      await env.DB.batch(alert(env,event))
      await env.DB.batch(alert(env,event))
      expect(sql.prepare('SELECT user_id FROM notification_recipients').all()).toEqual([{user_id:'owner'}])
      expect(sql.prepare('SELECT subscription_id FROM outbox_jobs').all()).toEqual([{subscription_id:'owner-sub'}])
      const send=vi.fn<typeof fetch>().mockResolvedValue(new Response(null,{status:201}))
      await runOutbox(env,send)
      expect(send).toHaveBeenCalledTimes(1)
      expect(send.mock.calls[0][0]).toBe('https://fcm.googleapis.com/fcm/send/fictional-owner')
    } finally {sql.close()}
  })
  it('queues one push for two authorized recipients on one phone and retains the remaining profile when one is removed',async()=>{
    const {sql,env}=testDatabase()
    try {
      const vapid=pushKeys(),browser=pushKeys()
      Object.assign(env,{PUSH_ENABLED:'true',VAPID_SUBJECT:'mailto:test@example.invalid',
        VAPID_PUBLIC_KEY:vapid.publicKey,VAPID_PRIVATE_KEY:vapid.privateKey})
      const expires=Date.now()+300000
      const session=sql.prepare("INSERT INTO device_sessions VALUES(?,?,?,'Fictional phone',0,0,?,?,NULL,NULL)")
      for(const id of ['student','parent']) session.run(id+'-session',id+'-digest',id,expires,expires)
      sql.exec(`INSERT INTO installations(id,digest,active_session_id,created_at) VALUES('phone','phone-digest','student-session',0);
        INSERT INTO installation_profiles VALUES('parent-session','phone',1),('student-session','phone',1);`)
      sql.prepare("INSERT INTO installation_subscriptions VALUES('phone-sub','phone','https://fcm.googleapis.com/fcm/send/fictional',?,?,0)")
        .run(browser.publicKey,b64(randomBytes(16)))
      const event={eventKey:'shared-daily',kind:'learning',title:'School diary updated',body:'Fictional report',
        path:'/portal/learning',audience:'learning' as const,studentId:'child'}
      await env.DB.batch(alert(env,event))
      await env.DB.batch(alert(env,event))
      expect(sql.prepare('SELECT user_id FROM notification_recipients ORDER BY user_id').all()).toEqual([{user_id:'parent'},{user_id:'student'}])
      expect(sql.prepare('SELECT subscription_id FROM outbox_jobs').all()).toEqual([{subscription_id:'phone-sub'}])
      sql.exec("UPDATE device_sessions SET revoked_at=1 WHERE id='student-session'; DELETE FROM installation_profiles WHERE session_id='student-session'")
      const send=vi.fn<typeof fetch>().mockResolvedValue(new Response(null,{status:201}))
      await runOutbox(env,send)
      expect(send).toHaveBeenCalledTimes(1)
      expect(sql.prepare('SELECT id FROM installation_subscriptions').all()).toEqual([{id:'phone-sub'}])
      await env.DB.batch(alert(env,{...event,eventKey:'shared-diary-later'}))
      sql.exec("UPDATE installation_profiles SET push_enabled=0 WHERE session_id='parent-session'")
      await runOutbox(env,send)
      expect(send).toHaveBeenCalledTimes(1)
      expect(sql.prepare('SELECT state FROM outbox_jobs ORDER BY rowid').all()).toEqual([{state:'accepted'},{state:'skipped'}])
      expect(sql.prepare('SELECT COUNT(*) total FROM notification_recipients').get()).toEqual({total:4})
    } finally {sql.close()}
  })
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

describe('device notification onboarding',()=>{
  it('adds readiness to a populated previous schema without modifying sessions, passkeys or subscriptions',()=>{
    const {sql}=testDatabase(9)
    try {
      sql.exec(`INSERT INTO passkeys(id,user_id,public_key,counter,transports) VALUES('example-key','owner','fictional-key',7,'[]');
        INSERT INTO device_sessions VALUES('owner-phone','owner-digest','owner','Fictional phone',0,0,9999999999999,9999999999999,NULL,NULL);
        INSERT INTO device_sessions VALUES('parent-phone','parent-digest','parent','Fictional phone',0,0,9999999999999,9999999999999,NULL,NULL);
        INSERT INTO push_subscriptions VALUES('example-push','owner-phone','https://fcm.googleapis.com/fcm/send/example','test','test',0);
        INSERT INTO installations(id,digest,active_session_id,created_at) VALUES('telephone','test-digest','parent-phone',0);
        INSERT INTO installation_profiles VALUES('parent-phone','telephone',1);
        INSERT INTO installation_subscriptions VALUES('shared-push','telephone','https://fcm.googleapis.com/fcm/send/shared','test','test',0);`)
      const prior=['passkeys','device_sessions','push_subscriptions','installation_profiles','installation_subscriptions']
      const rows=()=>prior.map(table=>sql.prepare('SELECT * FROM '+table+' ORDER BY rowid').all())
      const before=rows()
      sql.exec(readFileSync('migrations/0010_notification_readiness.sql','utf8'))
      expect(rows()).toEqual(before)
      expect(sql.prepare('PRAGMA foreign_key_check').all()).toEqual([])
    } finally {sql.close()}
  })

  it('requires current profile consent, deduplicates an installation, reports readiness and repairs expired endpoints',async()=>{
    const {sql,env}=testDatabase()
    try {
      const vapid=pushKeys()
      Object.assign(env,{APP_ORIGIN:'http://localhost:5173',APP_ENV:'development',PUSH_ENABLED:'true',VAPID_SUBJECT:'mailto:fixture@example.invalid',
        VAPID_PUBLIC_KEY:vapid.publicKey,VAPID_PRIVATE_KEY:vapid.privateKey})
      const expires=Date.now()+1_800_000
      const phone='p'.repeat(43), owner='o'.repeat(43), child='c'.repeat(43)
      const addSession=sql.prepare("INSERT INTO device_sessions VALUES(?,?,?,'Fictional phone',0,0,?,?,NULL,NULL)")
      for(const [id,role,credential] of [['parent-session','parent',phone],['student-session','student',child],['owner-session','owner',owner]]) {
        addSession.run(id,await digest(credential),role,expires,expires)
      }
      sql.prepare("INSERT INTO installations(id,digest,active_session_id,created_at) VALUES('phone',?,'student-session',0)").run(await digest(phone))
      sql.exec("INSERT INTO installation_profiles VALUES('student-session','phone',0),('parent-session','phone',0)")
      const request=async(path:string,role:string|null,method='GET',data?:unknown)=>{
        // Reset unrelated per-account rate buckets in this fixture for sequential API assertions.
        sql.exec('DELETE FROM rate_limits')
        const headers=new Headers({Origin:env.APP_ORIGIN,'Content-Type':'application/json'})
        if(role==='owner') headers.set('Cookie','academy-local='+owner)
        if(role&&role!=='owner') {
          headers.set('Cookie','academy-device='+phone)
          headers.set('X-Academy-Profile',role+'-session')
        }
        return worker.fetch(new Request(env.APP_ORIGIN+'/api'+path,{method,headers,body:data===undefined?undefined:JSON.stringify(data)}),env,{} as ExecutionContext)
      }
      const config=()=>request('/push/config','student').then(response=>response.json())
      expect((await request('/push/config',null)).status).toBe(401)
      expect(await config()).toMatchObject({enabled:true,subscribed:false,requiresProfileConsent:true})
      expect((await request('/push/readiness','parent','PUT',{permission:'granted'})).status).toBe(409)
      expect((await request('/push/readiness','student','PUT',{permission:'granted'})).status).toBe(200)
      const studentStatus=async()=>{
        const response=await request('/owner/devices','owner')
        expect(response.status).toBe(200)
        const data=await response.json() as {devices:{id:string;notification_readiness:string}[]}
        return data.devices.find(device=>device.id==='student-session')?.notification_readiness
      }
      expect(await studentStatus()).toBe('missing')
      const endpoint='https://fcm.googleapis.com/fcm/send/fictional-device'
      const keys={p256dh:pushKeys().publicKey,auth:b64(randomBytes(16))}
      const register=(role:string,manual:boolean,target=endpoint)=>request('/push/subscription',role,'PUT',{endpoint:target,keys,manual})
      expect((await register('student',false)).status).toBe(409)
      expect((await register('student',true)).status).toBe(200)
      expect(await studentStatus()).toBe('subscribed')
      expect(await config()).toMatchObject({subscribed:true,requiresProfileConsent:false,endpointDigest:await digest(endpoint)})
      sql.exec("UPDATE installations SET active_session_id='parent-session'")
      expect((await register('parent',false)).status).toBe(409)
      expect((await register('parent',true)).status).toBe(200)
      expect(sql.prepare('SELECT count(*) total FROM installation_subscriptions').get()).toEqual({total:1})
      expect((await request('/push/subscription','parent','DELETE')).status).toBe(200)
      sql.exec("UPDATE installations SET active_session_id='student-session'")
      expect(await config()).toMatchObject({subscribed:true})
      await env.DB.batch(alert(env,{eventKey:'test-failure',kind:'test',title:'Test',body:'Fixture',
        path:'/portal/updates',audience:'self',userId:'student'}))
      await runOutbox(env,vi.fn<typeof fetch>().mockResolvedValue(new Response(null,{status:410})))
      expect(await studentStatus()).toBe('missing')
      const expired=await register('student',false)
      expect(expired.status).toBe(409)
      expect(await expired.json()).toMatchObject({error:{diagnostic:'PUSH-EXPIRED'}})
      expect((await register('student',false,endpoint+'-renewed')).status).toBe(200)
      expect(await studentStatus()).toBe('subscribed')
    } finally {sql.close()}
  })
})

describe('public Android release and association',()=>{
  it('serves only a matching staged production release and rejects SPA fallback and direct descriptor access',async()=>{
    const {academyOrigin,academyPackage,apkPath,assetLinksPath,releaseDescriptor}=await import('../shared/android')
    const {androidResponse}=await import('../worker/android')
    const certificate='A1:'.repeat(31)+'A1'
    const release={packageId:academyPackage,version:'1.0.0',versionCode:1,sha256:'c'.repeat(64),certificate,size:3,channel:'direct',minimumVersionCode:1,policy:'optional',publishedAt:'2026-12-28',notes:'First release',available:true}
    let staged=true
    const assets={fetch(request:Request) {
      const path=new URL(request.url).pathname
      if(path===releaseDescriptor) return Promise.resolve(Response.json(release))
      if(staged&&path===apkPath) return Promise.resolve(new Response(request.method==='HEAD'?null:new Uint8Array([1,2,3]),{
        headers:{'Content-Type':'application/octet-stream','Content-Length':'3'},
      }))
      return Promise.resolve(new Response('<html/>',{headers:{'Content-Type':'text/html'}}))
    }} as Fetcher
    const open=(path:string,origin=academyOrigin)=>androidResponse(new Request(origin+path),assets,origin)
    const association=await open(assetLinksPath)
    expect(association?.status).toBe(200)
    expect(association?.headers.get('Content-Type')).toContain('application/json')
    expect(await association?.json()).toEqual([{relation:['delegate_permission/common.handle_all_urls'],
      target:{namespace:'android_app',package_name:academyPackage,sha256_cert_fingerprints:[certificate]}}])
    const download=await open(apkPath)
    expect(download?.headers.get('Content-Disposition')).toBe('attachment; filename="seekers-academy.apk"')
    expect(Array.from(new Uint8Array(await download!.arrayBuffer()))).toEqual([1,2,3])
    expect(await (await open('/api/public/android-release'))?.json()).toMatchObject({release:{path:apkPath}})
    expect((await open(assetLinksPath,'http://localhost:5173'))?.status).toBe(404)
    expect((await open(releaseDescriptor))?.status).toBe(404)
    staged=false
    expect((await open(assetLinksPath))?.status).toBe(404)
    expect(await (await open('/api/public/android-release'))?.json()).toEqual({release:null})
  })
})

describe('subscription repair races',()=>{
  it('retains a replacement endpoint when the older in-flight delivery expires',async()=>{
    const {sql,env}=testDatabase()
    try {
      const vapid=pushKeys()
      Object.assign(env,{PUSH_ENABLED:'true',VAPID_SUBJECT:'mailto:fixture@example.invalid',
        VAPID_PUBLIC_KEY:vapid.publicKey,VAPID_PRIVATE_KEY:vapid.privateKey})
      const end=Date.now()+300000
      sql.prepare("INSERT INTO device_sessions VALUES('device','digest','parent','Fictional phone',0,0,?,?,NULL,NULL)").run(end,end)
      const endpoint='https://fcm.googleapis.com/fcm/send/fictional-obsolete'
      const replacement='https://fcm.googleapis.com/fcm/send/fictional-replacement'
      sql.prepare("INSERT INTO push_subscriptions VALUES('sub','device',?,?,?,0)").run(endpoint,pushKeys().publicKey,b64(randomBytes(16)))
      await env.DB.batch(alert(env,{eventKey:'repair-race',kind:'test',title:'Test',body:'Fixture',
        path:'/portal/updates',audience:'self',userId:'parent'}))
      await runOutbox(env,async()=>{
        sql.prepare("UPDATE push_subscriptions SET endpoint=? WHERE id='sub'").run(replacement)
        return new Response(null,{status:410})
      })
      expect(sql.prepare("SELECT endpoint FROM push_subscriptions WHERE id='sub'").get()).toEqual({endpoint:replacement})
      expect(sql.prepare('SELECT digest FROM expired_push_endpoints').get()).toEqual({digest:await digest(endpoint)})
    } finally {sql.close()}
  })

  it('restores an expired legacy subscription only for a new session of the same account',async()=>{
    const {sql,env}=testDatabase()
    try {
      Object.assign(env,{APP_ORIGIN:'http://localhost:5173',APP_ENV:'development',PUSH_ENABLED:'true'})
      const end=Date.now()+300000
      const parent='p'.repeat(43), student='s'.repeat(43)
      const add=sql.prepare("INSERT INTO device_sessions VALUES(?,?,?,'Fictional phone',0,0,?,?,NULL,NULL)")
      add.run('old','old-digest','parent',0,0)
      add.run('current-parent',await digest(parent),'parent',end,end)
      add.run('current-other',await digest(student),'student',end,end)
      const endpoint='https://fcm.googleapis.com/fcm/send/fictional-obsolete'
      const keys={p256dh:pushKeys().publicKey,auth:b64(randomBytes(16))}
      sql.prepare("INSERT INTO push_subscriptions VALUES('sub','old',?,?,?,0)").run(endpoint,keys.p256dh,keys.auth)
      const register=(cookie:string)=>worker.fetch(new Request(env.APP_ORIGIN+'/api/push/subscription',{
        method:'PUT',headers:{Origin:env.APP_ORIGIN,Cookie:'academy-local='+cookie,'Content-Type':'application/json'},
        body:JSON.stringify({endpoint,keys,manual:false}),
      }),env,{} as ExecutionContext)
      expect((await register(student)).status).toBe(409)
      expect((await register(parent)).status).toBe(200)
      expect(sql.prepare('SELECT session_id,endpoint FROM push_subscriptions').all()).toEqual([{session_id:'current-parent',endpoint}])
      expect(sql.prepare("SELECT count(*) total FROM push_subscriptions WHERE id='sub'").get()).toEqual({total:0})
    } finally {sql.close()}
  })
})
