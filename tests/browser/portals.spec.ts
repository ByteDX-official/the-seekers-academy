import { createHash, randomBytes } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { readFileSync, mkdirSync, mkdtempSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { chromium, expect, test } from '@playwright/test'
import type { APIRequestContext, BrowserContext, Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { addDays, pkDate } from '../../shared/domain'
import { maxPdf } from '../fixtures'

const origin='http://localhost:5173'
const day=pkDate()
function fixtureSql(command:string) {
  const state=process.env.ACADEMY_TEST_STATE
  if(!state) throw new Error('Fixture SQL requires isolated test state')
  const result=spawnSync(process.execPath,['node_modules/wrangler/bin/wrangler.js','d1','execute','DB','--local','--persist-to',state,'--json','--command',command],{encoding:'utf8',env:process.env})
  expect(result.status,result.stderr).toBe(0)
  return JSON.parse(result.stdout) as {results:Record<string,unknown>[]}[]
}
type Screen=[path:string,name:string,heading:string|RegExp]
async function gallery(page:Page,screens:Screen[]) {
  for(const [path,name,heading] of screens) {
    await page.setViewportSize({width:1440,height:1000})
    await page.goto(path)
    await expect(page.getByRole('heading',{name:heading,level:1,exact:typeof heading==='string'})).toBeVisible()
    await axe(page)
    await shot(page,name+'-desktop')
    for(const width of [320,360,375,412,430,768,1024,1440,390]) {
      await page.setViewportSize({width,height:844})
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth),{message:name+' at '+width+' px'}).toBeLessThanOrEqual(width)
    }
    await shot(page,name+'-mobile')
  }
}
const secret=()=>readFileSync((process.env.ACADEMY_TEST_STATE??'')+'/.dev.vars','utf8').match(/^OWNER_SETUP_TOKEN=(.+)$/mu)?.[1].trim()??''
async function write(request:APIRequestContext,path:string,data:unknown={},method='POST') {
  return request.fetch('/api'+path,{method,headers:{Origin:origin},data})
}
async function post<T>(request:APIRequestContext,path:string,data:unknown={},method='POST'):Promise<T> {
  const response=await write(request,path,data,method)
  expect(response.ok(),path+' '+response.status()+' '+(await response.text()).slice(0,150)).toBe(true)
  return response.json() as Promise<T>
}
async function get<T>(request:APIRequestContext,path:string):Promise<T> {
  const response=await request.get('/api'+path)
  expect(response.ok(),path+' '+response.status()).toBe(true)
  return response.json() as Promise<T>
}
async function virtual(context:BrowserContext,page:Page) {
  const cdp=await context.newCDPSession(page)
  await cdp.send('WebAuthn.enable')
  await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{
    protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true,
  }})
}
async function shot(page:Page,name:string,fullPage=true) {
  const directory=process.env.ACADEMY_SCREENSHOTS??'test-results/screenshots'
  mkdirSync(directory,{recursive:true})
  await page.evaluate(async()=>{ await document.fonts.ready })
  await page.screenshot({path:directory+'/'+name+'.png',fullPage,animations:'disabled'})
}
async function activate(page:Page,link:string) {
  await page.goto(link)
  await expect(page).toHaveURL(origin+'/activate')
  await page.getByRole('button',{name:'Activate and continue'}).click()
  await expect(page).toHaveURL(origin+'/portal')
}
async function axe(page:Page) {
  const results=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze()
  expect(results.violations.map(row=>({id:row.id,impact:row.impact,targets:row.nodes.map(node=>({selector:node.target,reason:node.failureSummary}))})),page.url()).toEqual([])
}
test('owner, sibling guardians and student use isolated portals and complete the local pilot',async({page,context,browser})=>{
  test.setTimeout(520_000)
  await virtual(context,page)
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.addInitScript(()=>{
    const metrics={lcp:0,shifts:0}
    Object.defineProperty(window,'__academyMetrics',{value:metrics})
    new PerformanceObserver(list=>{
      const entries=list.getEntries()
      metrics.lcp=entries.at(-1)?.startTime??metrics.lcp
    }).observe({type:'largest-contentful-paint',buffered:true})
    new PerformanceObserver(list=>{
      for(const entry of list.getEntries()) {
        const shift=entry as PerformanceEntry&{value:number;hadRecentInput:boolean}
        if(!shift.hadRecentInput) metrics.shifts+=shift.value
      }
    }).observe({type:'layout-shift',buffered:true})
  })
  await page.goto('/setup')
  await expect(page.getByRole('heading',{name:'Set up owner access'})).toBeVisible()
  await shot(page,'owner-bootstrap-desktop')
  await page.setViewportSize({width:390,height:844})
  await shot(page,'owner-bootstrap-mobile')
  await page.setViewportSize({width:1440,height:1000})
  await page.getByLabel('Owner name').fill('Sir Hamza')
  await page.getByLabel('Setup token').fill(secret())
  await page.getByRole('button',{name:'Create owner passkey'}).click()
  await expect(page.getByLabel('Recovery code')).toBeVisible()
  const recoveryCode=await page.getByLabel('Recovery code').inputValue()
  expect(recoveryCode.length).toBeGreaterThanOrEqual(43)
  await page.getByRole('button',{name:'I saved my recovery code'}).click()
  await expect(page.getByRole('heading',{name:'Academy dashboard'})).toBeVisible()
  await page.goto('/portal/settings')
  await page.getByRole('button',{name:'Setup wizard'}).click()
  await expect(page.getByRole('heading',{name:'Academy and session'})).toBeVisible()
  await page.getByRole('button',{name:'Close',exact:true}).click()
  await page.goto('/portal')
  const request=page.request
  expect((await request.get('/api/unknown')).status()).toBe(404)
  expect((await (await request.get('/.dev.vars')).text()).includes(secret())).toBe(false)
  expect((await write(request,'/auth/bootstrap/options',{name:'Second owner',secret:secret()})).status()).toBe(409)
  expect((await request.get('/api/auth/session')).headers()['cache-control']).toBe('private, no-store')
  const fixture=spawnSync(process.execPath,['scripts/demo.mjs'],{encoding:'utf8',env:process.env})
  expect(fixture.status,fixture.stderr).toBe(0)
  await page.reload()
  await expect(page.getByText('Development demo · fictional data')).toBeVisible()
  await axe(page)
  await shot(page,'owner-desktop')
  await page.setViewportSize({width:390,height:844})
  await shot(page,'owner-mobile')
  await page.goto('/portal/attendance')
  await expect(page.getByRole('heading',{name:'Student roll'})).toBeVisible()
  await expect(page.getByRole('button',{name:/^Check (in|out)$/})).toHaveCount(0)
  expect((await write(request,'/owner/attendance',{day,students:['demo-s1'],mode:'checkin'})).status()).toBe(422)
  await expect(page.getByText('Amina Awan',{exact:true})).toBeVisible()
  const fastRow=page.getByRole('group',{name:'Talha Malik',exact:true})
  let attendanceWrites=0
  await page.route('**/api/owner/attendance',async route=>{
    if(route.request().method()!=='POST') return route.continue()
    attendanceWrites++
    await new Promise(resolve=>setTimeout(resolve,300))
    return route.continue()
  })
  await fastRow.getByRole('button',{name:'Absent',exact:true}).click()
  await expect(fastRow.getByRole('button',{name:'Present',exact:true})).toBeDisabled()
  await expect(fastRow.getByRole('button',{name:'Absent',exact:true})).toHaveAttribute('aria-pressed','false')
  await fastRow.getByRole('button',{name:'Present',exact:true}).dispatchEvent('click')
  await expect(fastRow.getByRole('button',{name:'Absent',exact:true})).toHaveAttribute('aria-pressed','true')
  await expect(fastRow.getByRole('status')).toHaveText('Saved')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(attendanceWrites).toBe(1)
  await page.unroute('**/api/owner/attendance')
  await fastRow.getByRole('button',{name:'Present',exact:true}).click()
  await expect(fastRow.getByRole('button',{name:'Present',exact:true})).toHaveAttribute('aria-pressed','true')
  expect((await get<{records:{id:string;status:string;arrival_at:number|null;version:number}[]}>(request,'/owner/attendance?day='+day))
    .records.find(row=>row.id==='demo-s6')).toMatchObject({status:'present',arrival_at:null,version:2})
  expect((await write(request,'/owner/attendance',{day,students:['demo-s6'],status:'holiday',expectedVersion:1})).status()).toBe(409)
  await page.route('**/api/owner/attendance',route=>route.fulfill({status:503,json:{error:{message:'Attendance could not be saved'}}}),{times:1})
  await fastRow.getByRole('button',{name:'Late',exact:true}).click()
  await expect(fastRow.getByRole('alert')).toHaveText('Attendance could not be saved')
  await expect(fastRow.getByRole('button',{name:'Present',exact:true})).toHaveAttribute('aria-pressed','true')
  await page.setViewportSize({width:1440,height:1000})
  await page.goto('/portal/students/demo-s1')
  await page.getByRole('button',{name:'Activate Student App',exact:true}).click()
  await page.getByRole('button',{name:'Verify and create invitation'}).click()
  await expect(page.getByRole('img',{name:'Single-use activation QR'})).toBeVisible()
  await page.getByRole('button',{name:'Close',exact:true}).click()
  await post(request,'/owner/attendance',{day,students:['demo-s4'],status:'late',mode:'manual',confirmed:true})
  await post(request,'/owner/attendance',{day,students:['demo-s6'],status:'present',mode:'bulk',confirmed:true})
  const roll=await get<{records:{id:string;status:string;arrival_at:number|null;version:number}[]}>(request,'/owner/attendance?day='+day)
  expect(roll.records.find(row=>row.id==='demo-s6')).toMatchObject({status:'present',arrival_at:null,version:2})
  await post(request,'/owner/attendance',{day,students:['demo-s6'],status:'present',mode:'bulk',confirmed:true})
  expect((await get<typeof roll>(request,'/owner/attendance?day='+day)).records.find(row=>row.id==='demo-s6')?.version).toBe(2)
  await post(request,'/owner/attendance',{day,students:['demo-s7'],status:'holiday',mode:'manual',confirmed:true})
  expect((await write(request,'/owner/diary',{kind:'activity',day,subjectId:'demo-math',students:['demo-s8'],types:['Revision'],topic:'Actual attendance required',remarks:''})).status()).toBe(201)
  await post(request,'/owner/attendance',{day,students:['demo-s8'],status:'absent',mode:'manual',confirmed:true})
  expect((await write(request,'/owner/diary',{kind:'activity',day,subjectId:'demo-math',students:['demo-s8'],types:['Revision'],topic:'Require exception confirmation',remarks:''})).status()).toBe(422)
  const png=readFileSync('public/icons/192.png')
  const file=await request.post('/api/files',{headers:{Origin:origin,'Content-Type':'image/png','X-File-Name':'exercise.png'},data:png})
  expect(file.status()).toBe(201)
  const {id:fileId}=await file.json() as {id:string}
  for(const rejected of [
    {type:'image/png',bytes:Buffer.from('<html>invalid</html>'),status:415},
    {type:'application/pdf',bytes:Buffer.alloc(1048577),status:413},
  ]) expect((await request.post('/api/files',{headers:{Origin:origin,'Content-Type':rejected.type},data:rejected.bytes})).status()).toBe(rejected.status)
  const chunked=maxPdf()
  const chunkFile=await request.post('/api/files',{headers:{Origin:origin,'Content-Type':'application/pdf'},data:chunked})
  expect(chunkFile.status()).toBe(201)
  const chunkId=(await chunkFile.json() as {id:string}).id
  const downloaded=await request.get('/api/files/'+chunkId)
  expect((await downloaded.body()).equals(chunked)).toBe(true)
  expect(downloaded.headers()).toMatchObject({'cache-control':'private, no-store','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; sandbox"})
  expect(downloaded.headers()['content-disposition']).toMatch(/^attachment;/u)
  const oldBudget=Number(fixtureSql('SELECT bytes FROM attachment_budget')[0].results[0].bytes)
  fixtureSql('UPDATE attachment_budget SET bytes='+(104857600-png.length)+' WHERE id=1')
  const quota=await Promise.all([1,2].map(index=>request.post('/api/files',{
    headers:{Origin:origin,'Content-Type':'image/png','X-File-Name':'quota-'+index+'.png'},data:png,
  })))
  expect(quota.map(item=>item.status()).sort()).toEqual([201,409])
  const quotaId=(await quota.find(item=>item.ok())!.json() as {id:string}).id
  expect(Number(fixtureSql('SELECT bytes FROM attachment_budget')[0].results[0].bytes)).toBe(104857600)
  fixtureSql("DELETE FROM attachments WHERE id='"+quotaId+"'; UPDATE attachment_budget SET bytes="+oldBudget+" WHERE id=1;")
  fixtureSql("DELETE FROM attachment_chunks WHERE attachment_id='"+chunkId+"' AND seq=7;")
  expect((await request.get('/api/files/'+chunkId)).status()).toBe(404)
  await post(request,'/owner/diary',{kind:'activity',day,subjectId:'demo-math',students:['demo-s1'],types:['Revision','Written practice'],
    topic:'Quadratic equations',remarks:'Reviewed factorisation.',internalNotes:'Owner-only planning',attachmentId:fileId})
  await post(request,'/owner/daily-close',{day,students:['demo-s1','demo-s2'],confirmed:true})
  const first=await get<{reports:{student_id:string;version:number}[]}>(request,'/owner/academics?day='+day)
  await post(request,'/owner/daily-close',{day,students:['demo-s1','demo-s2'],confirmed:true})
  const second=await get<{reports:{student_id:string;version:number}[]}>(request,'/owner/academics?day='+day)
  expect(second.reports).toEqual(first.reports)
  expect(second.reports.some(row=>row.student_id==='demo-s2')).toBe(false)
  const assignment=await post<{id:string}>(request,'/owner/diary',{kind:'homework',day,subjectId:'demo-eng',students:['demo-s1'],
    title:'Fictional reading assignment',description:'Read the marked paragraph.',due:addDays(day,1)})
  expect((await write(request,'/owner/homework/'+assignment.id+'/check',{studentId:'demo-s1',status:'not_submitted',remarks:''})).status()).toBe(422)
  await post(request,'/owner/homework/'+assignment.id+'/check',{studentId:'demo-s1',status:'completed',remarks:'Checked written answers.'})
  await post(request,'/owner/diary',{kind:'activity',day,subjectId:'demo-eng',students:['demo-s1'],types:['Concept explanation'],
    topic:'Fictional reading lesson',remarks:'Discussed the central idea.'})
  const weighting={assignments:['demo-s1-subject'],mode:'weighted',percent:null,phase:'coverage',completed:['demo-unit-1']}
  expect((await write(request,'/owner/progress',weighting)).status()).toBe(422)
  await post(request,'/owner/progress',{...weighting,correct:true})
  const progress=await get<{subjects:{subject:string;mode:string;percent:number|null}[]}>(request,'/owner/progress/demo-s1')
  expect(progress.subjects.find(row=>row.subject==='Mathematics')).toMatchObject({mode:'weighted',percent:66.67})
  await post(request,'/owner/progress',{assignments:['demo-s1-eng'],mode:'preserve',percent:null,phase:'exam',revision:'Prepared a past paper'})
  await post(request,'/owner/daily-close',{day,students:['demo-s1'],confirmed:true})
  const timetable=await post<{id:string}>(request,'/owner/tests',{day,topic:'Algebra practice',subjectId:'demo-math',total:20,students:['demo-s1','demo-s4']})
  await post(request,'/owner/tests/'+timetable.id+'/result',{studentId:'demo-s1',status:'scored',marks:0,remarks:''},'PUT')
  await post(request,'/owner/tests/'+timetable.id+'/result',{studentId:'demo-s4',status:'absent',marks:null,remarks:''},'PUT')
  await post(request,'/owner/tests/'+timetable.id+'/publish',{confirmed:true})
  const invite=async(userId:string)=>post<{link:string}>(request,'/owner/invites',{userId})
  const [parentInvite,otherInvite,studentInvite,secondGuardian,expired]=await Promise.all([
    invite('demo-guardian-1'),invite('demo-guardian-3'),invite('demo-s1-user'),invite('demo-guardian-2'),invite('demo-s2-user'),
  ])
  const parentContext=await browser.newContext({baseURL:origin,viewport:{width:1440,height:1000}})
  const parent=await parentContext.newPage()
  await parent.goto('/activate')
  await parent.getByLabel('Invitation link').fill(parentInvite.link)
  await parent.getByRole('button',{name:'Activate and continue'}).click()
  await expect(parent).toHaveURL(origin+'/portal')
  const cookies=await parentContext.cookies()
  const cookie=cookies.find(item=>item.name==='academy-local')
  expect(cookie).toMatchObject({httpOnly:true,sameSite:'Strict',path:'/',domain:'localhost'})
  expect(cookie?.expires??0).toBeGreaterThan(Date.now()/1000+30*86400)
  const restarted=await browser.newContext({baseURL:origin,storageState:await parentContext.storageState()})
  expect((await get<{user:{role:string}}>(restarted.request,'/auth/session')).user.role).toBe('parent')
  await restarted.close()
  await expect(parent.locator('html')).toHaveAttribute('dir','rtl')
  await expect(parent.getByRole('group',{name:'طالب علم تبدیل کریں'})).toBeVisible()
  await parent.reload()
  await expect(parent).toHaveURL(origin+'/portal')
  await expect(parent.getByRole('heading',{name:/خوش آمدید/})).toBeVisible()
  await shot(parent,'parent-urdu-desktop')
  await parent.setViewportSize({width:390,height:844})
  await shot(parent,'parent-urdu-mobile')
  await parent.setViewportSize({width:1440,height:1000})
  await post(parent.request,'/auth/preferences',{language:'en',promotional:false},'PATCH')
  await parent.reload()
  await expect(parent.getByRole('heading',{name:'Welcome back, Hira.'})).toBeVisible()
  await axe(parent)
  await shot(parent,'parent-desktop')
  await parent.setViewportSize({width:390,height:844})
  await shot(parent,'parent-mobile')
  const foreign=await browser.newContext({baseURL:origin})
  const other=await foreign.newPage()
  await activate(other,otherInvite.link)
  expect((await other.request.get('/api/parent/children/demo-s1')).status()).toBe(404)
  expect((await other.request.get('/api/files/'+fileId)).status()).toBe(404)
  expect((await parent.request.get('/api/files/'+fileId)).status()).toBe(200)
  expect((await parent.request.get('/api/files/'+chunkId)).status()).toBe(404)
  const parentData=await get<{coverage:{subjects:{subject:string;percent:number|null;phase:string}[]};tests:{id:string;marks:number|null;status:string}[];reports:{day:string;version:number;data:{activities:unknown[];homework:{status:string}[];coverage:unknown}}[]}>(parent.request,'/parent/children/demo-s1')
  expect(parentData.coverage.subjects.find(row=>row.subject==='English')).toMatchObject({percent:100,phase:'exam'})
  expect(parentData.tests.find(row=>row.id===timetable.id)).toMatchObject({marks:0,status:'scored'})
  expect(JSON.stringify(parentData)).not.toContain('Owner-only planning')
  const report=parentData.reports.find(row=>row.day===day)
  expect(report?.version).toBeGreaterThan(1)
  expect(report?.data.activities).toHaveLength(2)
  expect(report?.data.homework).toMatchObject([{status:'completed'}])
  expect(report?.data.coverage).toBeTruthy()
  expect(report?.data).not.toHaveProperty('missingSubjects')
  expect((await write(parent.request,'/parent/leave',{studentId:'demo-s3',from:day,to:day})).status()).toBe(403)
  expect((await parent.request.get('/api/parent/fees/demo-s3')).status()).toBe(404)
  const late=await get<{attendance:{total:number;attended:number}}>(parent.request,'/parent/children/demo-s2')
  expect(late.attendance).toMatchObject({total:1,attended:1})
  await post(request,'/owner/tests/'+timetable.id+'/result',{studentId:'demo-s1',status:'scored',marks:6,remarks:'Corrected documented result.'},'PUT')
  expect((await get<typeof parentData>(parent.request,'/parent/children/demo-s1')).tests.find(row=>row.id===timetable.id)?.marks).toBe(0)
  await post(request,'/owner/tests/'+timetable.id+'/publish',{confirmed:true})
  expect((await get<typeof parentData>(parent.request,'/parent/children/demo-s1')).tests.find(row=>row.id===timetable.id)?.marks).toBe(6)
  fixtureSql("UPDATE activation_invites SET expires_at=0 WHERE user_id='demo-s2-user';")
  const privateOther=await get<{tests:{id:string;marks:number|null;status:string}[]}>(other.request,'/parent/children/demo-s4')
  expect(privateOther.tests.find(row=>row.id===timetable.id)).toMatchObject({marks:null,status:'absent'})
  const expiredResponse=await write(other.request,'/auth/activate',{token:expired.link.split('#')[1]})
  expect(expiredResponse.status()).toBe(401)
  expect(await expiredResponse.json()).toMatchObject({error:{diagnostic:'ACT-03'}})
  const studentContext=await browser.newContext({baseURL:origin,viewport:{width:1440,height:1000}})
  const student=await studentContext.newPage()
  await activate(student,studentInvite.link)
  await expect(student.getByRole('heading',{name:'Welcome back, Amina.'})).toBeVisible()
  await axe(student)
  await shot(student,'student-desktop')
  await student.setViewportSize({width:390,height:844})
  await shot(student,'student-mobile')
  await student.setViewportSize({width:320,height:760})
  expect(await student.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  expect((await student.request.get('/api/parent/fees/demo-s1')).status()).toBe(403)
  expect((await write(student.request,'/owner/homework/'+assignment.id+'/check',{studentId:'demo-s1',status:'completed',remarks:'Invalid change'})).status()).toBe(403)
  expect((await parent.request.get('/api/owner/backup')).status()).toBe(403)
  expect((await student.request.get('/api/student/children/demo-s2')).status()).toBe(404)
  expect((await write(student.request,'/owner/invites',{userId:'demo-guardian-1'})).status()).toBe(403)
  expect(await get(student.request,'/student/children/demo-s1')).not.toHaveProperty('fees')
  expect((await write(student.request,'/auth/activate',{token:studentInvite.link.split('#')[1]})).status()).toBe(401)
  const third=await browser.newContext({baseURL:origin})
  const activation={token:secondGuardian.link.split('#')[1]}
  const race=await Promise.all([write(third.request,'/auth/activate',activation),write(third.request,'/auth/activate',activation)])
  expect(race.map(item=>item.status()).sort()).toEqual([200,401])
  expect((await get<{children:{id:string}[]}>(third.request,'/parent/children')).children.map(row=>row.id)).toContain('demo-s2')
  fixtureSql("UPDATE device_sessions SET idle_until="+(Date.now()+2*86400_000)+" WHERE user_id='demo-guardian-2'")
  expect((await third.request.get('/api/parent/children')).status()).toBe(200)
  expect(Number(fixtureSql("SELECT idle_until FROM device_sessions WHERE user_id='demo-guardian-2'")[0].results[0].idle_until)).toBeGreaterThan(Date.now()+80*86400_000)
  const spent=await invite('demo-guardian-2')
  const tokenId=(await get<{invites:{id:string;name:string;consumed_by:string|null;revoked_at:number|null}[]}>(request,'/owner/devices')).invites.find(row=>row.name==='Bilal Awan'&&!row.consumed_by&&!row.revoked_at)?.id
  expect(tokenId).toBeTruthy()
  await post(request,'/owner/invites/'+tokenId+'/revoke')
  expect((await write(third.request,'/auth/activate',{token:spent.link.split('#')[1]})).status()).toBe(401)
  expect((await request.post('/api/owner/attendance',{headers:{Origin:'https://elsewhere.example'},data:{}})).status()).toBe(403)
  expect((await get<{enabled:boolean}>(request,'/push/config')).enabled).toBe(false)
  type ReviewFeed={rows:{id:string;title:string;kind:string;path:string}[]}
  const submittedLeave={id:'historical-leave'}
  const rejectedLeave={id:'historical-leave-rejected'}
  expect((await write(parent.request,'/parent/leave',{studentId:'demo-s2',from:day,to:day})).status()).toBe(403)
  fixtureSql(`INSERT INTO leave_requests(id,student_id,guardian_id,from_day,to_day,reason,created_at) VALUES
    ('${submittedLeave.id}','demo-s2','demo-guardian-1','${day}','${day}','Fictional request',1),
    ('${rejectedLeave.id}','demo-s2','demo-guardian-1','${addDays(day,1)}','${addDays(day,1)}','Fictional request',2);`)
  await page.goto('/portal/leave?request='+submittedLeave.id)
  await expect(page.getByText('Fictional request')).toBeVisible()
  await page.getByRole('button',{name:'Approve',exact:true}).click()
  await expect(page.getByText('Approved',{exact:true})).toBeVisible()
  expect((await write(request,'/owner/leave/'+submittedLeave.id,{decision:'approved'})).status()).toBe(409)
  await page.goto('/portal/leave?request='+rejectedLeave.id)
  await page.getByRole('button',{name:'Reject',exact:true}).click()
  await expect(page.getByText('Rejected',{exact:true})).toBeVisible()
  for(const viewer of [parent,other,student]){
    expect((await get<ReviewFeed>(viewer.request,'/notifications')).rows.some(row=>row.kind==='owner-leave')).toBe(false)
    expect((await viewer.request.get('/api/owner/leave?request='+submittedLeave.id)).status()).toBe(403)
  }
  const leaveOutcomes=(await get<ReviewFeed>(parent.request,'/notifications')).rows.map(row=>row.title)
  for(const title of ['Leave request approved','Leave request rejected']) expect(leaveOutcomes.filter(value=>value===title)).toHaveLength(1)

  const payment={idempotency:'example-sibling-payment',familyId:'demo-family-1',amount:250000,method:'cash',receivedOn:day,confirmed:true,
    allocations:[{invoiceId:'demo-inv-0',amount:150000},{invoiceId:'demo-inv-1',amount:100000}]}
  const paid=await post<{id:string;receipt:string}>(request,'/owner/fees/payments',payment)
  expect(await post(request,'/owner/fees/payments',payment)).toEqual(paid)
  expect((await write(request,'/owner/fees/payments',{...payment,amount:250001})).status()).toBe(409)
  const rejectedUpload=await parent.request.post('/api/files',{headers:{Origin:origin,'Content-Type':'image/png','X-File-Name':'fictional-bank-proof.png'},data:png})
  expect(rejectedUpload.status()).toBe(403)
  const proofFile=await request.post('/api/files',{headers:{Origin:origin,'Content-Type':'image/png','X-File-Name':'fictional-bank-proof.png'},data:png})
  expect(proofFile.status()).toBe(201)
  const proofId=(await proofFile.json() as {id:string}).id
  const proof={id:'historical-proof'}
  expect((await write(parent.request,'/parent/proofs',{attachmentId:proofId,studentId:'demo-s1',reference:'FICTIONAL-TRANSFER'})).status()).toBe(403)
  fixtureSql(`INSERT INTO payment_proofs(id,student_id,guardian_id,attachment_id,reference,created_at)
    VALUES('${proof.id}','demo-s1','demo-guardian-1','${proofId}','FICTIONAL-TRANSFER',1);`)
  expect((await other.request.get('/api/files/'+proofId)).status()).toBe(404)
  expect((await request.get('/api/files/'+proofId)).status()).toBe(200)
  for(const viewer of [parent,other,student]){
    expect((await viewer.request.get('/api/owner/fees/proofs/'+proof.id)).status()).toBe(403)
    expect((await get<ReviewFeed>(viewer.request,'/notifications')).rows.some(row=>row.kind==='owner-proof')).toBe(false)
  }
  expect((await get<{proof:{status:string}}>(request,'/owner/fees/proofs/'+proof.id)).proof.status).toBe('pending')
  await page.goto('/portal/fees?proof='+proof.id)
  await expect(page.getByRole('heading',{name:'Review payment proof',exact:true})).toBeVisible()
  await expect(page.getByText('FICTIONAL-TRANSFER')).toBeVisible()
  await shot(page,'owner-proof-review-desktop')
  await page.setViewportSize({width:390,height:844})
  await shot(page,'owner-proof-review-mobile')
  await page.setViewportSize({width:1440,height:1000})

  const transferData={
    ...payment,idempotency:'fictional-verified-transfer',amount:40000,method:'transfer',reference:'FICTIONAL-TRANSFER',proofId:proof.id,
    allocations:[{invoiceId:'demo-inv-0',amount:40000}],
  }
  const transfer=await post<{id:string}>(request,'/owner/fees/payments',transferData)
  expect(transfer.id).toBe('fictional-verified-transfer')
  expect(await post(request,'/owner/fees/payments',transferData)).toEqual(transfer)
  const rejectedFile=await request.post('/api/files',{headers:{Origin:origin,'Content-Type':'image/png','X-File-Name':'fictional-rejected-proof.png'},data:png})
  expect(rejectedFile.status()).toBe(201)
  const rejectedProof={id:'historical-proof-rejected'}
  const rejectedId=(await rejectedFile.json() as {id:string}).id
  fixtureSql(`INSERT INTO payment_proofs(id,student_id,guardian_id,attachment_id,reference,created_at)
    VALUES('${rejectedProof.id}','demo-s1','demo-guardian-1','${rejectedId}','FICTIONAL-REJECTED',1);`)
  await post(request,'/owner/fees/proofs/'+rejectedProof.id+'/reject')
  expect((await write(request,'/owner/fees/proofs/'+rejectedProof.id+'/reject')).status()).toBe(409)
  const proofOutcomes=(await get<ReviewFeed>(parent.request,'/notifications')).rows.filter(row=>row.kind==='proof-decision')
  expect(proofOutcomes.map(row=>row.title).sort()).toEqual(['Payment proof rejected','Payment proof verified'])
  for(const viewer of [other,student]){
    expect((await get<ReviewFeed>(viewer.request,'/notifications')).rows.some(row=>['proof-decision','leave'].includes(row.kind))).toBe(false)
  }
  expect(fixtureSql("SELECT COUNT(*) total FROM outbox_jobs")[0].results[0].total).toBe(0)
  const parentReceipt=await get<{total:number;rows:unknown[]}>(parent.request,'/receipts/'+paid.id)
  expect(parentReceipt).toMatchObject({total:250000})
  expect(parentReceipt.rows).toHaveLength(2)
  expect((await other.request.get('/api/receipts/'+paid.id)).status()).toBe(404)
  await post(request,'/owner/guardians/demo-guardian-2/links',{students:['demo-s2'],verified:true},'PUT')
  const limited=await get<{rows:unknown[];total:number}>(third.request,'/receipts/'+paid.id)
  expect(limited.total).toBe(100000)
  expect(limited.rows).toHaveLength(1)
  expect((await third.request.get('/api/parent/fees/demo-s1')).status()).toBe(404)
  await post(request,'/owner/guardians/demo-guardian-2/links',{students:[],verified:true},'PUT')
  expect((await third.request.get('/api/parent/children')).status()).toBe(401)
  await post(request,'/owner/guardians/demo-guardian-2/links',{students:['demo-s2'],verified:true},'PUT')
  expect((await third.request.get('/api/parent/children')).status()).toBe(401)
  await post(request,'/owner/guardians/demo-guardian-3/links',{students:['demo-s3'],verified:true},'PUT')
  expect((await other.request.get('/api/parent/children/demo-s4')).status()).toBe(404)
  const elapsedInvite=await invite('demo-guardian-2')
  await post(third.request,'/auth/activate',{token:elapsedInvite.link.split('#')[1]})
  fixtureSql("UPDATE device_sessions SET expires_at=0 WHERE revoked_at IS NULL AND user_id='demo-guardian-2'")
  expect((await third.request.get('/api/parent/children')).status()).toBe(401)
  await post(request,'/owner/fees/payments/'+paid.id+'/reverse',{reason:'Fictional verification correction'})
  const reversed=await get<{rows:{reversed:number}[]}>(parent.request,'/receipts/'+paid.id)
  expect(reversed.rows.every(row=>Boolean(row.reversed))).toBe(true)
  const imported={name:'Nadia Example',reference:'CSV-EXAMPLE',familyName:'Example household',classId:'grade-10',
    joinedOn:day,baselineOn:day,subjects:[{subjectId:'demo-math',baseline:35}],
    baselineTests:[{subjectId:'demo-math',topic:'Documented fictional result',day,total:20,marks:0}]}
  expect((await write(request,'/owner/students/import',{rows:[{...imported,reference:'CSV-ROLLBACK'},{...imported,reference:'CSV-INVALID',familyId:'unavailable'}],commit:true})).status()).toBe(422)
  expect((await get<{students:unknown[]}>(request,'/owner/students?q=CSV-ROLLBACK')).students).toEqual([])
  const preview=await post<{committed:boolean}>(request,'/owner/students/import',{rows:[imported],commit:false})
  expect(preview.committed).toBe(false)
  await post(request,'/owner/students/import',{rows:[imported],commit:true})
  expect((await write(request,'/owner/students/import',{rows:[imported],commit:true})).status()).toBe(409)
  const csv=await get<{students:{id:string;name:string}[]}>(request,'/owner/students?q=Nadia')
  const migrated=csv.students[0].id
  const stored=fixtureSql("SELECT r.marks,t.is_baseline FROM test_results r JOIN physical_tests t ON t.id=r.test_id WHERE r.student_id='"+migrated+"'")
  expect(stored[0].results).toEqual([{marks:0,is_baseline:1}])
  await post(request,'/owner/students/'+migrated+'/promote',{classId:'first-year',start:day,subjects:[]})
  expect((await get<{enrollments:unknown[]}>(request,'/owner/students/'+migrated)).enrollments).toHaveLength(2)
  const notice=await post<{id:string}>(request,'/owner/notices',{title:'Class 10 practice',body:'Class 10 reminder for the community feed.',link:null,
    attachmentId:null,pinned:true,status:'published',confirmed:true,classes:['grade-10']})
  expect((await get<{rows:{id:string}[]}>(other.request,'/announcements')).rows.some(row=>row.id===notice.id)).toBe(true)
  expect((await get<{rows:{title:string}[]}>(parent.request,'/notifications')).rows.filter(row=>row.title==='Class 10 practice')).toHaveLength(1)
  expect((await get<{rows:{title:string}[]}>(other.request,'/notifications')).rows.some(row=>row.title==='Class 10 practice')).toBe(false)
  await post(parent.request,'/announcements/'+notice.id+'/read')
  expect((await get<{rows:{id:string;acknowledged:number}[]}>(parent.request,'/announcements')).rows.find(row=>row.id===notice.id)?.acknowledged).toBe(1)
  await post(request,'/owner/notices',{id:notice.id,title:'Fictional practice update',body:'Revised information.',link:null,
    attachmentId:null,pinned:true,status:'archived',classes:['grade-10']})
  expect((await get<{rows:{id:string}[]}>(parent.request,'/announcements')).rows.some(row=>row.id===notice.id)).toBe(false)
  expect((await get<{rows:{title:string}[]}>(parent.request,'/notifications')).rows.some(row=>row.title==='Class 10 practice')).toBe(false)
  await post(parent.request,'/push/test')
  expect((await get<{rows:{kind:string}[]}>(parent.request,'/notifications')).rows.some(row=>row.kind==='test')).toBe(true)
  await post(request,'/owner/fees/reconcile',{months:2})
  await post(request,'/owner/fees/reconcile',{months:2})
  const upcoming=(await get<{invoices:{id:string;cycle_start:string;amount:number}[]}>(parent.request,'/parent/fees/demo-s1')).invoices.find(row=>row.cycle_start>day)!
  expect(upcoming).toBeTruthy()
  await post(request,'/owner/fees/payments',{...payment,idempotency:'advance-verified',amount:upcoming.amount,
    allocations:[{invoiceId:upcoming.id,amount:upcoming.amount}]})
  expect((await get<{invoices:{id:string;paid:number}[]}>(parent.request,'/parent/fees/demo-s1')).invoices.find(row=>row.id===upcoming.id)?.paid).toBe(upcoming.amount)
  const concurrent=(await get<{invoices:{id:string;student_id:string;family_id:string;amount:number;paid:number}[]}>(request,'/owner/fees')).invoices
    .find(row=>row.student_id==='demo-s4'&&row.paid===0)!
  expect(concurrent).toBeTruthy()
  const paymentRace=await Promise.all(['a','b'].map(suffix=>write(request,'/owner/fees/payments',{
    ...payment,idempotency:'concurrent-'+suffix,familyId:concurrent.family_id,amount:concurrent.amount,
    allocations:[{invoiceId:concurrent.id,amount:concurrent.amount}],
  })))
  expect(paymentRace.map(row=>row.status()).sort()).toEqual([201,409])
  const schedule='/cdn-cgi/local/scheduled?format=json&cron='+encodeURIComponent('*/10 * * * *')
  expect((await request.get(schedule)).status()).toBe(200)
  expect((await request.get(schedule)).status()).toBe(200)
  await expect.poll(async()=>(await get<{reminders:unknown[]}>(request,'/owner/fees')).reminders.length).toBeGreaterThan(0)
  const invalidAchievement=await write(request,'/owner/marketing',{
    kind:'achievement',title:'Fictional achievement',description:'Local test only',identifiable:true,consentOn:null,published:true,
  })
  expect(invalidAchievement.status()).toBe(422)
  const logo=readFileSync('public/assets/branding/academy-mark.webp')
  const photoUpload=await request.post('/api/files',{headers:{Origin:origin,'Content-Type':'image/webp','X-File-Purpose':'achievement_photo'},data:logo})
  expect(photoUpload.status()).toBe(201)
  const photoId=(await photoUpload.json() as {id:string}).id
  const achievement={kind:'achievement',title:'Fictional consent example',description:'Owner-verified local example.',identifiable:true,
    consentOn:day,published:true,photoId}
  expect((await write(request,'/owner/marketing',achievement)).status()).toBe(422)
  const publicId=(await post<{id:string}>(request,'/owner/marketing',{...achievement,photoConsent:true})).id
  expect((await parent.request.get('/api/files/'+photoId)).status()).toBe(404)
  const publishedPhoto=await request.get('/api/public/achievements/'+publicId+'/photo')
  expect(publishedPhoto.headers()['cache-control']).toBe('private, no-store')
  expect((await publishedPhoto.body()).equals(logo)).toBe(true)
  await post(request,'/owner/marketing',{...achievement,id:publicId,published:false,photoConsent:false})
  expect((await request.get('/api/public/achievements/'+publicId+'/photo')).status()).toBe(404)
  await post(request,'/owner/revision-reminders',{studentId:'demo-s1',day,title:'Fictional revision practice'})
  expect((await request.get(schedule)).status()).toBe(200)
  await expect.poll(async()=>(await get<{rows:{title:string;body:string}[]}>(parent.request,'/notifications')).rows.filter(row=>row.body==='Fictional revision practice').length).toBe(1)
  const promotion={kind:'promotion',title:'Fictional academy news',description:'A local review fixture announcement.',
    link:null,published:true}
  expect((await write(request,'/owner/marketing',promotion)).status()).toBe(422)
  await post(request,'/owner/marketing',{...promotion,confirmed:true})
  const course=await post<{id:string}>(request,'/owner/marketing',{
    kind:'course',title:'Fictional digital skills course',description:'Local test fixture',duration:'Two weeks',fee:250000,
    start:day,end:null,availability:'Open for pilot',published:true,
  })
  await post(request,'/public/inquiries',{courseId:course.id,name:'Fictional visitor',contact:'demo@example.invalid',message:'Local test',consent:true})
  await page.goto('/portal/students')
  await page.getByRole('button',{name:'Add student',exact:true}).click()
  let wizard=page.getByRole('dialog')
  await wizard.getByLabel('Student name').fill('Fictional Unknown Learner')
  await wizard.getByRole('combobox',{name:'Class',exact:true}).selectOption('grade-10')
  await expect(wizard.getByRole('combobox',{name:'Joining information',exact:true})).toHaveValue('unknown')
  await wizard.getByRole('button',{name:'Continue'}).click()
  await wizard.getByLabel('New family name').fill('Fictional new family')
  await wizard.getByLabel('Parent name (optional)').fill('Fictional Parent')
  await wizard.getByLabel('Parent WhatsApp (optional)').fill('+923000000000')
  await wizard.getByRole('checkbox',{name:'I confirmed this parent can view these children'}).check()
  await wizard.getByRole('button',{name:'Continue'}).click()
  await wizard.getByRole('checkbox',{name:'Mathematics'}).check()
  await wizard.getByRole('checkbox',{name:'English',exact:true}).check()
  await wizard.getByRole('group',{name:'English',exact:true}).getByRole('spinbutton',{name:'Current coverage (%)'}).fill('0')
  await wizard.getByRole('button',{name:'Continue'}).click()
  await wizard.getByLabel('Monthly fee (PKR)').fill('2500')
  await wizard.getByLabel('Documented opening balance (PKR)').fill('200')
  await wizard.getByRole('button',{name:'Continue'}).click()
  await expect(wizard.getByRole('definition').filter({hasText:'Joining date unknown'})).toBeVisible()
  await shot(page,'owner-registration-desktop',false)
  await page.setViewportSize({width:390,height:844})
  await shot(page,'owner-registration-mobile',false)
  await page.setViewportSize({width:1440,height:1000})
  await wizard.getByRole('button',{name:'Save student'}).click()
  await expect(wizard.getByText('Student saved.')).toBeVisible()
  await expect(wizard.getByRole('button',{name:'Activate Student App'})).toBeVisible()
  await expect(wizard.getByRole('button',{name:'Activate Parent App'})).toBeVisible()
  const unknownId=(await wizard.getByRole('link',{name:'Open student record'}).getAttribute('href'))!.split('/').at(-1)
  await wizard.getByRole('link',{name:'Open student record'}).click()
  await expect(page.getByText(/Joined information|Joining date unknown/)).toBeVisible()
  const unknown=await get<{student:{joining_precision:string;joining_value:string|null;effective_since:string};subjects:{name:string;percent:number|null}[];fee:{amount:number}}>(request,'/owner/students/'+unknownId)
  expect(unknown.student).toMatchObject({joining_precision:'unknown',joining_value:null,effective_since:day})
  expect(unknown.subjects.find(row=>row.name==='Mathematics')?.percent).toBeNull()
  expect(unknown.subjects.find(row=>row.name==='English')?.percent).toBe(0)
  expect(unknown.fee.amount).toBe(250000)
  expect(fixtureSql("SELECT COUNT(*) total FROM attendance_records WHERE student_id='"+unknownId+"'")[0].results[0].total).toBe(0)

  await page.goto('/portal/students')
  await page.getByRole('button',{name:'Add student',exact:true}).click()
  wizard=page.getByRole('dialog')
  await wizard.getByLabel('Student name').fill('Fictional Approximate Learner')
  await wizard.getByRole('combobox',{name:'Class',exact:true}).selectOption('grade-10')
  await wizard.getByRole('combobox',{name:'Joining information',exact:true}).selectOption('month')
  await wizard.getByRole('textbox',{name:'Joining month and year',exact:true}).fill('2022-11')
  await wizard.getByRole('button',{name:'Continue'}).click()
  await wizard.getByRole('combobox',{name:'Family option',exact:true}).selectOption('existing')
  await wizard.getByRole('combobox',{name:'Existing family',exact:true}).selectOption('demo-family-1')
  await wizard.getByRole('combobox',{name:'Link Sibling to this parent',exact:true}).selectOption('demo-guardian-1')
  for(let step=0;step<3;step++) await wizard.getByRole('button',{name:'Continue'}).click()
  await expect(wizard.getByText('Joined around November 2022')).toBeVisible()
  await wizard.getByRole('button',{name:'Save student'}).click()
  await expect(wizard.getByText('Student saved.')).toBeVisible()
  await expect(wizard.getByRole('button',{name:'Activate Parent App'})).toBeVisible()
  const approxId=(await wizard.getByRole('link',{name:'Open student record'}).getAttribute('href'))!.split('/').at(-1)
  await wizard.getByRole('link',{name:'Open student record'}).click()
  await expect(page.getByText(/Joined around November 2022/)).toBeVisible()
  const approximate=await get<{children:{id:string;joining_precision:string;joining_value:string|null;duration_days:number|null}[]}>(parent.request,'/parent/children')
  expect(approximate.children.find(row=>row.id===approxId)).toMatchObject({joining_precision:'month',joining_value:'2022-11',duration_days:null})
  expect(approximate.children.find(row=>row.id==='demo-s1')?.duration_days).toBeGreaterThan(0)

  await page.goto('/portal/fees?collect=1')
  await page.getByRole('button',{name:/Amina Awan/}).click()
  await page.getByLabel('Total received (PKR)').fill('150')
  await page.getByRole('button',{name:'Record verified payment'}).click()
  const manualReceipt=page.getByRole('link',{name:/Receipt · SA-/})
  await expect(manualReceipt).toBeVisible()
  const manualId=(await manualReceipt.getAttribute('href'))!.split('/').at(-1)
  expect((await get<ReviewFeed>(parent.request,'/notifications')).rows.filter(row=>row.path==='/portal/receipt/'+manualId)).toHaveLength(1)
  expect((await other.request.get('/api/receipts/'+manualId)).status()).toBe(404)
  await parent.goto('/portal/fees?child=demo-s1')
  await expect(parent.getByRole('button',{name:'Submit payment proof'})).toHaveCount(0)
  await parent.goto('/portal/profile')
  await expect(parent.getByRole('button',{name:'Request leave'})).toHaveCount(0)

  const modeData=()=>get<{studyMode:string;coverage:unknown;schoolDiary:{status:string;remarks:string}[];examSchedule:unknown[]}>(
    parent.request,'/parent/children/demo-s1')
  expect((await modeData()).studyMode).toBe('exam')
  await post(request,'/owner/students/demo-s1/study',{studyMode:'diary'},'PATCH')
  await page.goto('/portal/school-diary')
  const diaryRow=page.getByRole('group',{name:'Amina Awan',exact:true})
  await diaryRow.getByRole('button',{name:'Completed',exact:true}).click()
  await expect(diaryRow.getByRole('button',{name:'Completed',exact:true})).toHaveAttribute('aria-pressed','true')
  expect((await write(request,'/owner/school-diary/demo-s1',{day,status:'partial',expectedVersion:0},'PUT')).status()).toBe(409)
  expect((await write(other.request,'/owner/school-diary/demo-s1',{day,status:'partial',expectedVersion:1},'PUT')).status()).toBe(403)
  expect(await modeData()).toMatchObject({studyMode:'diary',coverage:null,schoolDiary:[{status:'completed'}],examSchedule:[]})
  await gallery(parent,[['/portal?child=demo-s1','parent-diary',/Welcome back/]])
  await expect(parent.getByRole('heading',{name:'Syllabus coverage'})).toHaveCount(0)
  await post(request,'/owner/students/demo-s1/study',{studyMode:'combined'},'PATCH')
  const combined=await modeData()
  expect(combined).toMatchObject({studyMode:'combined',schoolDiary:[{status:'completed'}]})
  expect(combined.coverage).toBeTruthy()
  await gallery(parent,[['/portal?child=demo-s1','parent-combined',/Welcome back/]])
  await gallery(student,[['/portal','student-combined','Welcome back, Amina.']])
  await post(request,'/owner/students/demo-s1/study',{studyMode:'diary'},'PATCH')
  await gallery(student,[['/portal','student-diary','Welcome back, Amina.']])
  await post(request,'/owner/students/demo-s1/study',{studyMode:'exam'},'PATCH')
  expect((await modeData()).schoolDiary).toEqual([])
  expect(fixtureSql("SELECT status FROM school_diary WHERE student_id='demo-s1'")[0].results[0].status).toBe('completed')

  await page.goto('/portal/messages')
  await page.getByLabel('Notification title',{exact:true}).first().fill('Fictional class update')
  await page.getByLabel('Notification message',{exact:true}).first().fill('This is a fictional Class 10 message.')
  await page.getByRole('combobox',{name:'Target audience'}).selectOption('parent')
  await page.getByText('Choose specific recipients',{exact:true}).click()
  await page.getByRole('group',{name:'Selected classes'}).getByRole('checkbox',{name:'Class 10',exact:true}).check()
  await page.getByRole('button',{name:'Send notification',exact:true}).click()
  await expect(page.getByText('Notification sent to the app.')).toBeVisible()
  const template={id:'family-message-fixture',title:'Fictional family update',body:'Private exercise details',
    category:'Custom Message',audience:{role:'parent',families:['demo-family-1'],parents:['demo-guardian-1']},destination:'learning',
    variants:{'ur-Latn':{title:'Ghar ki ittela',body:'Yeh azmaishi ittela hai.'}}}
  const sent=await post(request,'/owner/messages',template)
  expect(await post(request,'/owner/messages',template)).toEqual(sent)
  const outcome=(await get<ReviewFeed>(parent.request,'/notifications')).rows
  const customNotice=outcome.find(row=>row.title===template.title)!
  expect(outcome.filter(row=>row.title===template.title)).toHaveLength(1)
  expect(outcome.some(row=>row.title==='Fictional class update')).toBe(true)
  expect((await get<ReviewFeed>(student.request,'/notifications')).rows.some(row=>row.title===template.title)).toBe(false)
  expect((await get<ReviewFeed>(other.request,'/notifications')).rows.some(row=>row.title===template.title)).toBe(false)
  expect((await get<ReviewFeed>(other.request,'/announcements')).rows.some(row=>row.title===template.title)).toBe(false)
  await post(request,'/owner/messages',{...template,id:'one-student-message',title:'Fictional student update',audience:{role:'student',students:['demo-s1']}})
  expect((await get<ReviewFeed>(student.request,'/notifications')).rows.some(row=>row.title==='Fictional student update')).toBe(true)
  const batchClass=fixtureSql("SELECT class_id FROM student_enrollments WHERE student_id='demo-s1' AND ended_on IS NULL")[0].results[0].class_id
  expect(batchClass).toBe('grade-10')
  fixtureSql("INSERT INTO batches(id,class_id,name) VALUES('fictional-class-10-batch','grade-10','Fictional Batch'); UPDATE student_enrollments SET batch_id='fictional-class-10-batch' WHERE student_id='demo-s1' AND ended_on IS NULL")
  const byBatch={role:'everyone',classes:['grade-10'],batches:['fictional-class-10-batch']}
  const batchRecipients=await post<{count:number}>(request,'/owner/messages/preview',{audience:byBatch,category:'Holiday',optional:false})
  expect(batchRecipients.count).toBe(2)
  const messageFile=await request.post('/api/files',{headers:{Origin:origin,'Content-Type':'image/png','X-File-Name':'fictional-message.png'},data:png})
  expect(messageFile.ok()).toBe(true)
  const attachmentId=(await messageFile.json()).id as string
  expect((await write(request,'/owner/messages',{...template,id:'protected-payment-file',audience:byBatch,attachment:proofId})).status()).toBe(404)
  await post(request,'/owner/messages',{...template,id:'batch-message-fixture',title:'Fictional batch update',audience:byBatch,attachment:attachmentId})
  for(const recipient of [parent,student]) {
    expect((await get<ReviewFeed>(recipient.request,'/notifications')).rows.some(row=>row.title==='Fictional batch update')).toBe(true)
  }
  expect((await get<ReviewFeed>(other.request,'/notifications')).rows.some(row=>row.title==='Fictional batch update')).toBe(false)
  expect((await parent.request.get('/api/files/'+attachmentId)).status()).toBe(200)
  expect((await other.request.get('/api/files/'+attachmentId)).status()).toBe(404)
  await post(parent.request,'/auth/preferences',{language:'ur-Latn',promotional:false},'PATCH')
  expect((await get<ReviewFeed>(parent.request,'/notifications')).rows.some(row=>row.title==='Ghar ki ittela')).toBe(true)
  await post(parent.request,'/auth/preferences',{language:'en',promotional:false},'PATCH')
  expect(await post(request,'/owner/messages/preview',{audience:{role:'parent',parents:['demo-guardian-1']},category:'Study Motivation',optional:false})).toEqual({count:0})
  await page.goto('/portal/messages')
  await page.getByRole('combobox',{name:'Use a template'}).selectOption('0')
  await page.getByRole('combobox',{name:'Target audience'}).selectOption('student')
  await expect(page.getByText('Live preview').filter({visible:true})).toBeVisible()
  await axe(page)
  await shot(page,'owner-composer-desktop')
  await page.setViewportSize({width:390,height:844})
  await shot(page,'owner-composer-mobile')
  await post(request,'/owner/students/demo-s1/study',{studyMode:'combined'},'PATCH')
  await gallery(page,[['/portal/school-diary','owner-school-diary','School diary'],
    ['/portal/fees?collect=1','owner-quick-payment','Record payment']])
  await post(request,'/owner/students/demo-s1/study',{studyMode:'exam'},'PATCH')

  const shared=await browser.newContext({baseURL:origin})
  const sharedPage=await shared.newPage()
  await activate(sharedPage,(await invite('demo-guardian-1')).link)
  const parentScope=(await get<{scope:string}>(shared.request,'/auth/session')).scope
  const stale=await shared.newPage()
  await stale.goto('/portal')
  await expect(stale.getByRole('heading',{name:'Welcome back, Hira.'})).toBeVisible()
  await sharedPage.goto('/profiles')
  await sharedPage.getByRole('link',{name:'Add profile'}).click()
  await sharedPage.getByLabel('Invitation link').fill((await invite('demo-s1-user')).link)
  await sharedPage.getByRole('button',{name:'Activate and continue'}).click()
  await expect(sharedPage.getByRole('heading',{name:'Welcome back, Amina.'})).toBeVisible()
  await expect(stale.getByRole('heading',{name:'Welcome back, Amina.'})).toBeVisible()
  const studentScope=(await get<{scope:string}>(shared.request,'/auth/session')).scope
  const scopeHeader=(value:string)=>({headers:{'X-Academy-Profile':value}})
  expect((await shared.request.get('/api/parent/fees/demo-s1',scopeHeader(parentScope))).status()).toBe(409)
  expect((await shared.request.get('/api/parent/fees/demo-s1',scopeHeader(studentScope))).status()).toBe(403)
  expect((await shared.request.get('/api/student/children/demo-s3',scopeHeader(studentScope))).status()).toBe(404)
  expect((await shared.request.get('/api/student/children/demo-s1')).status()).toBe(409)
  await gallery(sharedPage,[['/profiles','shared-profiles','Profiles on this phone']])
  await sharedPage.goto('/open-update?notice='+customNotice.id)
  await expect(sharedPage).toHaveURL(origin+'/portal/learning')
  await expect(sharedPage.getByRole('heading',{name:'Learning',level:1})).toBeVisible()
  const active=(await get<{user:{role:string}}>(shared.request,'/auth/session')).user
  expect(active.role).toBe('parent')
  const profiles=(await get<{profiles:{id:string;role:string}[]}>(shared.request,'/auth/profiles')).profiles
  expect(profiles.map(profile=>profile.role).sort()).toEqual(['parent','student'])
  await sharedPage.goto('/profiles')
  await sharedPage.getByRole('button',{name:/Amina Awan/}).click()
  await expect(sharedPage.getByRole('heading',{name:'Welcome back, Amina.'})).toBeVisible()
  await sharedPage.goto('/profiles')
  await sharedPage.getByRole('button',{name:'Manage profiles'}).click()
  await sharedPage.getByRole('button',{name:'Remove Amina Awan'}).click()
  await expect(sharedPage.getByText('Amina Awan',{exact:true})).toHaveCount(0)
  const parentProfile=profiles.find(profile=>profile.role==='parent')!
  await post(request,'/owner/devices/'+parentProfile.id+'/revoke')
  expect((await write(shared.request,'/auth/profiles/select',{id:parentProfile.id})).status()).toBe(404)
  const blocked=await shared.request.get('/api/parent/fees/demo-s1',scopeHeader(parentProfile.id))
  expect(blocked.status()).toBe(409)
  const deviceList=await get<{devices:{id:string;installation_id:string|null}[]}>(request,'/owner/devices')
  const installationId=deviceList.devices.find(row=>row.id===parentProfile.id)?.installation_id
  expect(installationId).toBeTruthy()
  await post(request,'/owner/installations/'+installationId+'/revoke')
  expect((await get<{profiles:unknown[]}>(shared.request,'/auth/profiles')).profiles).toEqual([])
  expect((await write(shared.request,'/notifications/open',{id:customNotice.id})).status()).toBe(404)
  await shared.close()

  const master=await post<{id:string}>(request,'/owner/master-subjects',{name:'Fictional Chemistry'})
  expect((await write(request,'/owner/master-subjects',{name:'fictional   CHEMISTRY'})).status()).toBe(409)
  await post(request,'/owner/classes/grade-9/subjects',{masters:[master.id]},'PUT')
  await page.goto('/portal/settings')
  await page.getByLabel('Assignment class').selectOption('grade-10')
  await page.getByLabel('Copy subjects from class').selectOption('grade-9')
  await expect(page.getByRole('checkbox',{name:'Fictional Chemistry',exact:true})).toBeChecked()
  await Promise.all([
    page.waitForResponse(response=>response.url().endsWith('/api/owner/classes/grade-10/subjects')&&response.ok()),
    page.getByRole('button',{name:'Save class subjects'}).click(),
  ])
  const mapped=await get<{assignments:{class_id:string;master_id:string;subject_id:string}[]}>(request,'/owner/master-subjects')
  const subjects=mapped.assignments.filter(row=>row.master_id===master.id)
  expect(subjects.map(row=>row.class_id).sort()).toEqual(['grade-10','grade-9'])
  expect(new Set(subjects.map(row=>row.subject_id)).size).toBe(2)
  const ninth=subjects.find(row=>row.class_id==='grade-9')!.subject_id
  const tenth=subjects.find(row=>row.class_id==='grade-10')!.subject_id
  expect((await write(request,'/owner/master-subjects/'+master.id,{archived:true},'PATCH')).status()).toBe(409)
  const version=await post<{id:string}>(request,'/owner/catalogue',{kind:'version',name:'Fictional Grade 9 Chemistry',subjectId:ninth})
  const chapter=await post<{id:string}>(request,'/owner/catalogue',{kind:'unit',name:'Matter and change',versionId:version.id,weight:1})
  const general=await post<{id:string}>(request,'/owner/master-subjects',{name:'Fictional Computer Science'})
  const optional=await post<{id:string}>(request,'/owner/classes/grade-9/subjects/'+general.id)
  await page.goto('/portal/students')
  await page.getByRole('button',{name:'Add student',exact:true}).click()
  const onboarding=page.getByRole('dialog')
  await onboarding.getByLabel('Student name').fill('Fictional Inline Subject Learner')
  await onboarding.getByRole('combobox',{name:'Class',exact:true}).selectOption('grade-9')
  await onboarding.getByRole('button',{name:'Continue'}).click()
  await onboarding.getByLabel('New family name').fill('Fictional inline family')
  await onboarding.getByRole('button',{name:'Continue'}).click()
  await expect(onboarding.getByRole('checkbox',{name:'Fictional Chemistry',exact:true})).toBeChecked()
  await expect(onboarding.getByRole('checkbox',{name:'Fictional Computer Science',exact:true})).not.toBeChecked()
  await onboarding.getByText('Add a subject for this student',{exact:true}).click()
  await onboarding.getByLabel('New master subject').fill('Fictional General Science')
  await onboarding.getByRole('button',{name:'Create and add subject'}).click()
  await expect(onboarding.getByRole('checkbox',{name:'Fictional General Science',exact:true})).toBeChecked()
  await onboarding.getByRole('button',{name:'Back',exact:true}).click()
  await expect(onboarding.getByLabel('New family name')).toHaveValue('Fictional inline family')
  await onboarding.getByRole('button',{name:'Close',exact:true}).click()
  const baseLearner={name:'Fictional Extended Student Name',familyId:'demo-family-1',parentId:'demo-guardian-1',classId:'grade-9',joinedOn:addDays(day,-35)}
  expect((await write(request,'/owner/students',{...baseLearner,reference:'CROSS-CURRICULUM',subjects:[{subjectId:tenth}]})).status()).toBe(422)
  const lifecycle=await post<{id:string;userId:string}>(request,'/owner/students',{
    ...baseLearner,reference:'FICTIONAL-LIFECYCLE-REFERENCE-WITHOUT-SPACES',subjects:[{subjectId:ninth,versionId:version.id},{subjectId:optional.id}],
    fee:{anchor:Number(day.slice(-2)),dueWindow:10,amount:400000,discount:0,start:addDays(day,-35),paidThrough:null,opening:0},
  })
  const otherChem=await post<{id:string}>(request,'/owner/students',{
    name:'Fictional Grade Ten Learner',familyName:'Fictional Grade Ten Family',classId:'grade-10',reference:'CHEM-GRADE-TEN',joinedOn:day,subjects:[{subjectId:tenth}],
  })
  const info=await get<{subjects:{id:string;subject_id:string}[]}>(request,'/owner/students/'+lifecycle.id)
  await post(request,'/owner/progress',{
    assignments:[info.subjects.find(row=>row.subject_id===ninth)!.id],mode:'weighted',percent:null,completed:[chapter.id],phase:'completed',correct:true,
  })
  const chemProgress=await get<{subjects:{percent:number|null}[]}>(request,'/owner/progress/'+otherChem.id)
  expect(chemProgress.subjects[0].percent).toBeNull()
  await post(request,'/owner/classes/grade-9/subjects',{masters:[]},'PUT')
  expect((await get<typeof info>(request,'/owner/students/'+lifecycle.id)).subjects.map(row=>row.subject_id).sort()).toEqual([ninth,optional.id].sort())
  await post(request,'/owner/classes/grade-9/subjects/'+general.id,{},'DELETE')
  expect((await get<typeof info>(request,'/owner/students/'+lifecycle.id)).subjects.some(row=>row.subject_id===optional.id)).toBe(true)
  await page.setViewportSize({width:390,height:844})
  await page.goto('/portal/settings')
  await page.getByRole('heading',{name:'Master subject catalogue',exact:true}).scrollIntoViewIfNeeded()
  await shot(page,'owner-subject-catalogue-mobile',false)
  await page.getByRole('heading',{name:'Class subject assignments',exact:true}).scrollIntoViewIfNeeded()
  await shot(page,'owner-class-subjects-mobile',false)


  const firstDevice=await browser.newContext({baseURL:origin})
  const lostResponseDevice=await browser.newContext({baseURL:origin})
  const oldLink=await invite(lifecycle.userId)
  const freshLink=await post<{link:string}>(request,'/owner/invites',{userId:lifecycle.userId,replace:true})
  const attempt='z'.repeat(43)
  const cancelled=await write(firstDevice.request,'/auth/activate',{token:oldLink.link.split('#')[1],attempt})
  expect(cancelled.status()).toBe(401)
  expect(await cancelled.json()).toMatchObject({error:{diagnostic:'ACT-01'}})
  const validToken=freshLink.link.split('#')[1]
  const firstActivation=await post<{scope:string}>(firstDevice.request,'/auth/activate',{token:validToken,attempt})
  const lost=await post<{scope:string}>(lostResponseDevice.request,'/auth/activate',{token:validToken,attempt})
  expect(firstActivation.scope).toBe(lost.scope)
  expect((await get<{scope:string}>(lostResponseDevice.request,'/auth/session')).scope).toBe(firstActivation.scope)
  const used=await write(lostResponseDevice.request,'/auth/activate',{token:validToken,attempt:'a'.repeat(43)})
  expect(used.status()).toBe(401)
  expect(await used.json()).toMatchObject({error:{diagnostic:'ACT-02'}})

  await post(request,'/owner/students/'+lifecycle.id+'/status',{status:'inactive',reason:'Fictional temporary absence'},'PATCH')
  expect((await get<{students:{id:string}[]}>(request,'/owner/students')).students.some(row=>row.id===lifecycle.id)).toBe(false)
  expect((await get<{students:{id:string}[]}>(request,'/owner/students?status=inactive')).students.some(row=>row.id===lifecycle.id)).toBe(true)
  expect((await get<{records:{id:string}[]}>(request,'/owner/attendance?day='+day)).records.some(row=>row.id===lifecycle.id)).toBe(false)
  expect((await write(request,'/owner/attendance',{day,students:[lifecycle.id],status:'present',expectedVersion:0})).status()).toBe(422)
  expect((await lostResponseDevice.request.get('/api/student/children/'+lifecycle.id)).status()).toBe(200)
  await post(request,'/owner/fees/reconcile',{months:2,studentId:lifecycle.id})
  expect((await get<{invoices:unknown[]}>(request,'/owner/fees/collect?student='+lifecycle.id)).invoices).toEqual([])
  await gallery(page,[['/portal/students/'+lifecycle.id,'owner-student-lifecycle','Fictional Extended Student Name']])
  await page.getByRole('button',{name:'Reactivate',exact:true}).click()
  await expect(page.getByRole('button',{name:'Pause',exact:true})).toBeVisible()
  await post(request,'/owner/fees/reconcile',{months:2,studentId:lifecycle.id})
  const resumed=fixtureSql("SELECT cycle_start FROM fee_invoices WHERE student_id='"+lifecycle.id+"' ORDER BY cycle_start")[0].results
  expect(resumed.length).toBeGreaterThan(0)
  for(const invoice of resumed) expect(String(invoice.cycle_start)>=day).toBe(true)
  expect((await get<{scope:string}>(firstDevice.request,'/auth/session')).scope).toBe(firstActivation.scope)
  await post(request,'/owner/students/'+lifecycle.id+'/status',{status:'archived'},'PATCH')
  expect((await firstDevice.request.get('/api/student/children')).status()).toBe(401)
  expect((await parent.request.get('/api/parent/children/'+lifecycle.id)).status()).toBe(404)
  expect((await parent.request.get('/api/parent/children/demo-s1')).status()).toBe(200)
  expect((await write(request,'/owner/students/'+lifecycle.id,{reference:'FICTIONAL-LIFECYCLE-REFERENCE-WITHOUT-SPACES'},'DELETE')).status()).toBe(409)
  await post(request,'/owner/students/'+lifecycle.id+'/status',{status:'active'},'PATCH')
  expect((await firstDevice.request.get('/api/student/children')).status()).toBe(401)
  const unused=await post<{id:string}>(request,'/owner/students',{name:'Fictional duplicate entry',familyName:'Fictional review family',classId:'grade-9',
    reference:'FICTIONAL-UNUSED',joiningHistory:{precision:'unknown',value:null}})
  expect((await write(request,'/owner/students/'+unused.id,{reference:'WRONG'},'DELETE')).status()).toBe(422)
  await post(request,'/owner/students/'+unused.id,{reference:'FICTIONAL-UNUSED'},'DELETE')
  expect((await request.get('/api/owner/students/'+unused.id)).status()).toBe(404)
  await firstDevice.close()
  await lostResponseDevice.close()

  await gallery(page,[['/portal/academics/progress/'+lifecycle.id,'owner-long-syllabus','Syllabus & revision']])
  await page.setViewportSize({width:320,height:780})
  await page.addStyleTag({content:'html {font-size: 125% !important;}'})
  await expect(page.getByText('Fictional Computer Science',{exact:true})).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  const brokenWords=await page.locator('.coverage-identity strong bdi').evaluateAll(labels=>labels.flatMap(label=>{
    const text=label.firstChild
    if(!text) return []
    const value=text.textContent??''
    return [...value.matchAll(/\p{L}{4,}/gu)].filter(match=>{
      const range=document.createRange()
      range.setStart(text,match.index)
      range.setEnd(text,match.index+match[0].length)
      return range.getClientRects().length>1
    }).map(match=>match[0])
  }))
  expect(brokenWords).toEqual([])
  await page.setViewportSize({width:390,height:844})
  await shot(page,'owner-syllabus-large-text-mobile')
  await gallery(page,[
    ['/portal/students','owner-students','Students & families'],
    ['/portal/students/demo-s1','owner-student-detail','Amina Awan'],
    ['/portal/attendance','owner-attendance','Attendance'],
    ['/portal/academics','owner-academics','Academics'],
    ['/portal/academics/progress','owner-syllabus-list','Syllabus & revision'],
    ['/portal/academics/progress/demo-s1','owner-syllabus','Syllabus & revision'],
    ['/portal/academics/tests/'+timetable.id,'owner-physical-test','Algebra practice'],
    ['/portal/more','owner-more','More'],
    ['/portal/fees','owner-billing','Fees & receipts'],
    ['/portal/receipt/'+paid.id,'owner-receipt','Receipt'],
    ['/portal/notices','owner-notices','Notices & notifications'],
    ['/portal/leave','owner-leave','Leave requests'],
    ['/portal/marketing','owner-marketing','Public profile & Code Minor'],
    ['/portal/settings','owner-settings','Academy settings'],
    ['/portal/devices','owner-devices','Devices & invitations'],
    ['/portal/backup','owner-backup','Backup'],
    ['/portal/audit','owner-audit','Audit log'],
    ['/portal/updates','owner-updates','Updates'],
  ])
  await gallery(parent,[
    ['/portal/attendance','parent-attendance','Attendance history'],
    ['/portal/learning','parent-learning','Learning'],
    ['/portal/tests','parent-tests','Tests'],
    ['/portal/fees','parent-fees','Fees'],
    ['/portal/receipt/'+transfer.id,'parent-receipt','Receipt'],
    ['/portal/updates','parent-updates','Updates'],
    ['/portal/profile','parent-profile','Profile'],
  ])
  await gallery(student,[
    ['/portal/attendance','student-attendance','Attendance history'],
    ['/portal/learning','student-study','Study'],
    ['/portal/tests','student-tests','Tests'],
    ['/portal/updates','student-updates','Updates'],
    ['/portal/profile','student-profile','Profile'],
  ])
  await post(parent.request,'/auth/preferences',{language:'ur',promotional:false},'PATCH')
  await gallery(parent,[
    ['/portal/learning','parent-urdu-learning','تعلیم'],
    ['/portal/fees','parent-urdu-fees','فیس'],
    ['/portal/updates','parent-urdu-updates','اطلاعات'],
    ['/portal/profile','parent-urdu-profile','پروفائل'],
  ])
  await post(parent.request,'/auth/preferences',{language:'en',promotional:false},'PATCH')
  await parent.goto('/portal/profile')
  await parent.getByRole('combobox',{name:'Display language'}).selectOption('ur-Latn')
  await parent.getByRole('button',{name:'Save preferences'}).click()
  await expect(parent.locator('html')).toHaveAttribute('lang','ur-Latn')
  await expect(parent.locator('html')).toHaveAttribute('dir','ltr')
  const romanRestart=await browser.newContext({baseURL:origin,storageState:await parentContext.storageState()})
  const romanPage=await romanRestart.newPage()
  await gallery(romanPage,[
    ['/portal?child=demo-s1','parent-roman','Khush aamdeed, Hira.'],
    ['/portal/fees?child=demo-s1','parent-roman-fees','Fees'],
    ['/portal/updates','parent-roman-updates','Ittilaat'],
  ])
  await romanRestart.close()
  await post(parent.request,'/auth/preferences',{language:'en',promotional:false},'PATCH')
  await parent.reload()
  await expect(parent.locator('html')).toHaveAttribute('dir','ltr')
  await expect(parent.locator('html')).toHaveAttribute('lang','en')
  await post(request,'/auth/preferences',{language:'ur-Latn',promotional:false},'PATCH')
  await gallery(page,[['/portal/attendance','owner-roman-attendance','Hazri']])
  await post(request,'/auth/preferences',{language:'en',promotional:false},'PATCH')
  await page.goto('/portal')
  await expect(page.locator('html')).toHaveAttribute('lang','en')
  await post(student.request,'/auth/preferences',{language:'ur-Latn',promotional:false},'PATCH')
  await gallery(student,[['/portal/tests','student-roman-tests','Test']])
  await post(student.request,'/auth/preferences',{language:'en',promotional:false},'PATCH')
  const publicContext=await browser.newContext({baseURL:origin,reducedMotion:'reduce'})
  const publicPage=await publicContext.newPage()
  await gallery(publicPage,[
    ['/','public-welcome',/Make every/],
    ['/academy','public',/Focused learning/],
    ['/code-minor','code-minor',/Skills today/],
    ['/access','public-access','Welcome to your portal'],
    ['/activate','public-activate','Activate your device'],
    ['/recover','public-recover','Recover owner access'],
  ])
  await publicPage.getByRole('combobox',{name:'Display language'}).selectOption('ur-Latn')
  await gallery(publicPage,[
    ['/academy','public-roman-academy',/Tawajjo se parhai/],
    ['/activate','public-roman-activate','Apni device activate karein'],
  ])
  await publicContext.close()
  await page.setViewportSize({width:1440,height:1000})
  await page.goto('/code-minor')
  await expect(page.getByRole('heading',{name:'Fictional digital skills course'})).toBeVisible()
  await shot(page,'code-minor-desktop')
  await page.goto('/academy')
  await expect(page.getByRole('heading',{name:/Focused learning/})).toBeVisible()
  await shot(page,'public-desktop')
  await student.pageErrors().then(found=>expect(found).toEqual([]))
  const deviceRows=await get<{devices:{id:string;name:string;role:string}[]}>(request,'/owner/devices')
  const currentStudent=(await get<{scope:string}>(student.request,'/auth/session')).scope
  const device=deviceRows.devices.find(row=>row.id===currentStudent&&row.role==='student'&&row.name==='Amina Awan')
  expect(device).toBeTruthy()
  await post(request,'/owner/devices/'+device!.id+'/revoke')
  expect((await student.request.get('/api/student/children')).status()).toBe(401)
  await expect.poll(()=>parent.evaluate(async()=>Boolean(await navigator.serviceWorker.getRegistration()))).toBe(true)
  const manifest=await parent.request.get('/manifest.webmanifest')
  expect((await manifest.json()).start_url).toBe('/portal')
  await parent.goto('/portal')
  await expect(parent.getByRole('heading',{name:'Welcome back, Hira.'})).toBeVisible()
  await expect(parent.locator('html')).toHaveAttribute('lang','en')
  await expect.poll(()=>parent.evaluate(()=>Boolean(navigator.serviceWorker.controller))).toBe(true)
  await parentContext.setOffline(true)
  await parent.reload()
  await expect(parent.getByText('You’re offline. Reconnect to view private records.')).toBeVisible()
  await expect(parent.getByText('Amina Awan',{exact:true})).toHaveCount(0)
  await parentContext.setOffline(false)
  await parent.goto('/portal')
  await expect(parent.getByRole('heading',{name:'Welcome back, Hira.'})).toBeVisible()
  await post(parent.request,'/auth/logout')
  expect((await parent.request.get('/api/parent/children')).status()).toBe(401)
  const badAttempts=[]
  for(let index=0;index<22;index++) badAttempts.push((await write(third.request,'/auth/activate',{token:'A'.repeat(43)})).status())
  expect(badAttempts).toContain(429)
  const ownerDevice=await browser.newContext({baseURL:origin})
  const recovered=await ownerDevice.newPage()
  await virtual(ownerDevice,recovered)
  await recovered.goto('/recover')
  await recovered.getByLabel('Recovery code').fill(recoveryCode)
  await recovered.getByRole('button',{name:'Create owner passkey'}).click()
  await expect(recovered.getByRole('button',{name:'I saved my recovery code'})).toBeVisible()
  expect(await recovered.getByLabel('Recovery code').inputValue()!==recoveryCode).toBe(true)
  await recovered.getByRole('button',{name:'I saved my recovery code'}).click()
  await expect(recovered.getByRole('heading',{name:'Academy dashboard'})).toBeVisible()
  expect((await write(recovered.request,'/auth/recovery/options',{secret:recoveryCode})).status()).toBe(401)
  expect((await request.get('/api/owner/fees')).status()).toBe(401)
  await post(recovered.request,'/auth/logout')
  await recovered.goto('/access')
  await recovered.getByRole('button',{name:'Sign in with owner passkey'}).click()
  await expect(recovered.getByRole('heading',{name:'Academy dashboard'})).toBeVisible()
  fixtureSql("UPDATE device_sessions SET reauth_at=0 WHERE user_id=(SELECT id FROM users WHERE role='owner') AND revoked_at IS NULL")
  expect((await recovered.request.get('/api/owner/backup-tables')).status()).toBe(403)
  await ownerDevice.close()
  const measurements=await page.evaluate(()=>{
    const navigation=performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming
    const metrics=(window as unknown as {__academyMetrics:{lcp:number;shifts:number}}).__academyMetrics
    return {duration:Math.round(navigation.duration),transferSize:navigation.transferSize,lcp:Math.round(metrics.lcp),cls:metrics.shifts}
  })
  console.log('Local Chromium navigation measurements',measurements)
  expect(errors).toEqual([])
  await Promise.all([parentContext.close(),foreign.close(),studentContext.close(),third.close()])
})

test('built service worker configures branded privacy-safe notifications and routes a synthetic click',async({page})=>{
  const handlers=new Map<string,(event:unknown)=>void>()
  const shown:{title:string;options?:NotificationOptions}[]=[]
  const clickTargets:string[]=[]
  const scope={
    URL,Request,Response,Headers,location:new URL(origin+'/sw.js'),
    addEventListener(type:string,fn:(event:unknown)=>void){handlers.set(type,fn)},
    registration:{scope:origin+'/',async showNotification(title:string,options?:NotificationOptions){shown.push({title,options})}},
    clients:{async matchAll(){return [{
      url:origin,
      async navigate(path:string){clickTargets.push(path)},
      async focus(){clickTargets.push('focused')},
    }]}},
  }
  const bundle=await page.request.get('/sw.js')
  expect(bundle.ok()).toBe(true)
  runInNewContext(await bundle.text(),{...scope,self:scope},{filename:'sw.js'})
  async function dispatch(type:string,properties:Record<string,unknown>) {
    let pending:Promise<unknown>|undefined
    const handler=handlers.get(type)
    expect(handler).toBeDefined()
    handler!({...properties,waitUntil(promise:Promise<unknown>){pending=promise}})
    await pending
  }
  const id='3de68c6c-5d62-4a5f-83a6-49f404469918'
  await dispatch('push',{data:{json:()=>({notice:id,kind:'attendance',body:'Private fictional content'})}})
  await dispatch('push',{data:{json:()=>({notice:'https://example.invalid/'})}})
  await dispatch('notificationclick',{notification:{data:{notice:id},close(){}}})
  expect(shown[0]).toMatchObject({title:'The Seeker’s Academy',options:{body:'An attendance update is available.',
    icon:'/icons/192.png',badge:'/icons/notification-badge.png',tag:'/open-update?notice='+id}})
  expect(shown[1]).toMatchObject({options:{body:'You have a new academy update.',tag:'/portal/updates'}})
  expect(clickTargets).toEqual(['/open-update?notice='+id,'focused'])
  await page.goto('/open-update?notice='+id)
  await expect(page.getByText('Notification unavailable')).toBeVisible()
  const manifest=await (await page.request.get('/manifest.webmanifest')).json()
  expect(manifest).toMatchObject({name:'The Seeker’s Academy',short_name:'Seeker’s Academy',icons:[
    {src:'/icons/192.png',sizes:'192x192',purpose:'any'},
    {src:'/icons/512.png',sizes:'512x512',purpose:'any'},
    {src:'/icons/maskable.png',sizes:'512x512',purpose:'maskable'},
  ]})
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href','/icons/apple-touch.png')
  for(const path of ['/icons/apple-touch.png','/icons/notification-badge.png']) {
    const resource=await page.request.get(path)
    expect(resource.ok()).toBe(true)
    expect(resource.headers()['content-type']).toContain('image/png')
  }
})

test('installation offers native prompting, safe browser guidance and an installed state',async({page,browser})=>{
  await page.goto('/access')
  await expect(page.getByRole('button',{name:'Install Academy App'})).toHaveCount(0)
  await page.getByRole('button',{name:'Installation help'}).click()
  await expect(page.getByText(/look for Install in the address bar/)).toBeVisible()
  await page.evaluate(()=>{
    const event=new Event('beforeinstallprompt',{cancelable:true})
    Object.defineProperties(event,{prompt:{value:async()=>{}},userChoice:{value:Promise.resolve({outcome:'dismissed'})}})
    window.dispatchEvent(event)
  })
  await page.getByRole('button',{name:'Install Academy App'}).click()
  await expect(page.getByText(/Installation cancelled/)).toBeVisible()
  await page.evaluate(()=>window.dispatchEvent(new Event('appinstalled')))
  await expect(page.getByRole('button',{name:'Installation help'})).toHaveCount(0)

  const devices=[
    ['Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/129.0.0.0 Mobile Safari/537.36',/three-dot menu/],
    ['Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 SamsungBrowser/23.0 Chrome/115.0.0.0 Mobile Safari/537.36',/In Samsung Internet/],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1',/In Safari, tap Share/],
    ['Mozilla/5.0 (Linux; Android 13; Pixel; wv) AppleWebKit/537.36 Chrome/129.0.0.0 Mobile Safari/537.36 Instagram',/using the chat menu/],
  ] as const
  for(const [userAgent,guidance] of devices) {
    const context=await browser.newContext({baseURL:origin,userAgent,viewport:{width:390,height:844}})
    const mobile=await context.newPage()
    await mobile.goto('/access')
    await mobile.getByRole('button',{name:'Installation help'}).click()
    await expect(mobile.getByText(guidance)).toBeVisible()
    if(userAgent.includes('Android 13)')&&!userAgent.includes('SamsungBrowser')) {
      await axe(mobile)
      await shot(mobile,'android-install-help-mobile')
    }
    if(userAgent.includes('iPhone')) await shot(mobile,'ios-install-help-mobile')
    if(userAgent.includes('Instagram')) {
      await mobile.goto('/activate')
      await expect(mobile.getByRole('button',{name:'Activate and continue'})).toBeDisabled()
      await mobile.getByText('Open in Chrome or Safari',{exact:true}).click()
      await expect(mobile.getByText(/Open the chat menu/)).toBeVisible()
    }
    await context.close()
  }
  const installed=await browser.newContext({baseURL:origin})
  await installed.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}))
  const standalone=await installed.newPage()
  await standalone.goto('/access')
  await expect(standalone.getByRole('button',{name:'Installation help'})).toHaveCount(0)
  await installed.close()
})

test('the head captures native installation before React and diagnostics are safe across entry routes',async({page,context})=>{
  await context.grantPermissions(['clipboard-read','clipboard-write'])
  await page.setViewportSize({width:320,height:800})
  await page.route('**/pwa-init.js',async route=>{
    const response=await route.fetch()
    const substitution=`
      if (document.getElementById('root')) throw new Error('Install bootstrap ran after document head');
      const earlyInstall = new Event('beforeinstallprompt', {cancelable:true});
      Object.defineProperty(earlyInstall, 'prompt', {value:async()=>({outcome:'accepted'})});
      window.dispatchEvent(earlyInstall);
    `
    await route.fulfill({response,body:(await response.text())+substitution})
  })
  await page.goto('/activate#fictional-diagnostic-invitation')
  const selector=page.locator('.access-header select')
  await expect(selector).toBeVisible()
  await expect(page.locator('.access-header .brand')).toBeVisible()
  await expect(page.getByRole('button',{name:'Install Academy App'})).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320)
  await page.getByText('Installation diagnostics',{exact:true}).click()
  await expect(page.getByText('Available with expected settings')).toBeVisible()
  await expect(page.getByText('192, 512 and maskable PNG verified')).toBeVisible()
  await expect(page.getByText('Received',{exact:true})).toBeVisible()
  await expect(page.getByText('Yes',{exact:true})).toBeVisible()
  await page.getByRole('button',{name:'Copy diagnostics'}).click()
  const report=await page.evaluate(()=>navigator.clipboard.readText())
  expect(report).toContain('Native installation event: Received')
  expect(report).not.toMatch(/fictional-diagnostic|localhost|academy-local|Cookie/iu)
  await axe(page)
  await shot(page,'activation-install-diagnostics-mobile')
  await selector.selectOption('ur')
  await expect(page.locator('html')).toHaveAttribute('dir','rtl')
  await expect(page.locator('.access-header .brand')).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320)
  await selector.selectOption('ur-Latn')
  await expect(page.locator('html')).toHaveAttribute('dir','ltr')
  await expect(page.getByText('App installation ki jaanch')).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320)
  await shot(page,'activation-diagnostics-roman-urdu-mobile')
  await selector.selectOption('en')
  await page.setViewportSize({width:1440,height:1000})
  await shot(page,'activation-install-diagnostics-desktop')
  await page.locator('.access-header .brand').click()
  await expect(page.getByRole('button',{name:'Install Academy App'})).toBeVisible()
  await page.getByRole('button',{name:'Install Academy App'}).click()
  await expect(page.getByText(/Installation requested/)).toBeVisible()
  await expect(page.getByRole('button',{name:'Installation help'})).toBeVisible()
  await page.evaluate(()=>window.dispatchEvent(new Event('appinstalled')))
  await expect(page.getByRole('button',{name:'Installation help'})).toHaveCount(0)
  for(const path of ['/','/access','/activate','/portal']) {
    const document=await page.request.get(path,{headers:{Accept:'text/html'}})
    expect(document.status(),path).toBe(200)
    expect(await document.text()).toContain('<link rel="manifest" href="/manifest.webmanifest">')
  }
  const manifest=await page.request.get('/manifest.webmanifest',{maxRedirects:0})
  expect(manifest.status()).toBe(200)
  expect(manifest.headers()['content-type']).toMatch(/application\/manifest\+json/iu)
  expect(await manifest.json()).toMatchObject({id:'/',scope:'/',start_url:'/portal',display:'standalone'})
  await expect.poll(()=>page.evaluate(async()=>{
    const registration=await navigator.serviceWorker.getRegistration('/')
    return registration?.active?.scriptURL
  })).toBe(origin+'/sw.js')
  // Standard Playwright contexts are private browsing. A clean regular Chromium profile
  // allows the browser's own installability check to run past its incognito gate.
  const profileDir=mkdtempSync(process.env.ACADEMY_TEST_STATE+'/chrome-install-')
  const regular=await chromium.launchPersistentContext(profileDir,{executablePath:process.env.ACADEMY_CHROMIUM||undefined})
  try {
    const installedCheck=regular.pages()[0]
    await installedCheck.goto(origin+'/access')
    await expect.poll(()=>installedCheck.evaluate(async()=>Boolean((await navigator.serviceWorker.getRegistration('/'))?.active))).toBe(true)
    const cdp=await regular.newCDPSession(installedCheck)
    expect((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors).toEqual([])
    await cdp.detach()
  } finally { await regular.close() }
  for(const path of ['/.well-known/assetlinks.json','/downloads/academy.apk','/downloads/academy-release.json']) {
    const response=await page.request.get(path,{headers:{Accept:'text/html'},maxRedirects:0})
    expect(response.status(),path).toBe(404)
    expect(response.headers()['content-type']).toContain('application/json')
  }
  const release=await page.request.get('/api/public/android-release')
  expect(await release.json()).toEqual({release:null})
})

test('notification onboarding follows real activation and handles default, granted, blocked and unsupported browser states',async({browser})=>{
  // Device APIs and provider registration responses are simulated. Authentication uses local Wrangler/D1.
  const invitation=randomBytes(32).toString('base64url')
  const hash=createHash('sha256').update(invitation).digest('base64url')
  fixtureSql(`INSERT INTO users(id,role,name,language,created_at) VALUES('push-student-user','student','Example Learner','en',0);
    INSERT INTO families VALUES('push-family','Example Family');
    INSERT INTO students(id,user_id,family_id,reference,joined_on,status) VALUES('push-student','push-student-user','push-family','EXAMPLE-PUSH','${day}','active');
    INSERT INTO activation_invites VALUES('push-invite','${hash}','push-student-user','student',${Date.now()+1_800_000},NULL,NULL,0);
    DELETE FROM rate_limits;`)
  const context=await browser.newContext({baseURL:origin,viewport:{width:390,height:844}})
  await context.addInitScript(()=>{
    const saved=sessionStorage.getItem('test-permission') as NotificationPermission|null
    let permission:NotificationPermission=saved??'default'
    let subscribed=false
    const subscription={
      endpoint:'https://fcm.googleapis.com/fcm/send/fixture-only',
      options:{applicationServerKey:null},expirationTime:null,
      toJSON:()=>({endpoint:'https://fcm.googleapis.com/fcm/send/fixture-only',keys:{p256dh:'fixture',auth:'fixture'}}),
    }
    Object.defineProperty(Notification,'permission',{configurable:true,get:()=>permission})
    Notification.requestPermission=async()=>{
      sessionStorage.setItem('test-permissions-tapped',String(Number(sessionStorage.getItem('test-permissions-tapped')??0)+1))
      permission='granted'
      sessionStorage.setItem('test-permission','granted')
      return permission
    }
    if(sessionStorage.getItem('test-unsupported')==='1') {
      delete (window as Partial<Window & typeof globalThis>).PushManager
      return
    }
    Object.defineProperty(ServiceWorkerRegistration.prototype,'pushManager',{configurable:true,get:()=>({
      getSubscription:async()=>subscribed?subscription:null,
      subscribe:async()=>{subscribed=true;return subscription},
    })})
  })
  let confirmed=false
  let holdFirstRegistration:()=>void=()=>{}
  const firstRegistration=new Promise<void>(resolve=>{holdFirstRegistration=resolve})
  const writes:boolean[]=[]
  const reported:string[]=[]
  await context.route('**/api/push/config',async route=>route.fulfill({json:{enabled:true,publicKey:'AQID',subscribed:confirmed,
    optedOut:false,sharedDevice:false,requiresProfileConsent:false,endpointDigest:null}}))
  await context.route('**/api/push/readiness',async route=>{
    reported.push(route.request().postDataJSON().permission)
    await route.fulfill({json:{ok:true}})
  })
  await context.route('**/api/push/subscription',async route=>{
    writes.push(route.request().postDataJSON().manual)
    if(writes.length===1) {
      await firstRegistration
      await route.fulfill({status:409,json:{error:{message:'Temporary fixture failure'}}})
      return
    }
    confirmed=true
    await route.fulfill({json:{ok:true}})
  })
  const page=await context.newPage()
  await activate(page,origin+'/activate#'+invitation)
  const card=page.getByRole('region',{name:'Stay Connected with Your Academy'})
  await expect(card).toBeVisible()
  await expect.poll(()=>reported.includes('default')).toBe(true)
  expect(await page.evaluate(()=>sessionStorage.getItem('test-permissions-tapped'))).toBeNull()
  await axe(page)
  await shot(page,'notification-onboarding-mobile')
  await card.getByRole('button',{name:'Enable notifications'}).click()
  await expect.poll(()=>writes.length).toBe(1)
  await expect(card.getByText('Notifications are enabled for this profile.')).toHaveCount(0)
  holdFirstRegistration()
  await expect(card.getByRole('alert')).toContainText('Could not enable notifications')
  await card.getByRole('button',{name:'Enable notifications'}).click()
  await expect(card.getByText('Notifications are enabled for this profile.')).toBeVisible()
  expect(writes).toEqual([true,true])
  expect(await page.evaluate(()=>sessionStorage.getItem('test-permissions-tapped'))).toBe('1')
  await page.reload()
  await expect.poll(()=>writes).toEqual([true,true,false])
  await expect(card).toHaveCount(0)
  expect(await page.evaluate(()=>sessionStorage.getItem('test-permissions-tapped'))).toBe('1')
  await page.evaluate(()=>sessionStorage.setItem('test-permission','denied'))
  await page.reload()
  await expect(card.getByText(/allow notifications/)).toBeVisible()
  await expect(card.getByRole('button',{name:'Enable notifications'})).toHaveCount(0)
  await card.getByRole('button',{name:'Not now'}).click()
  await page.reload()
  await expect(card).toHaveCount(0)
  await expect.poll(()=>reported.includes('denied')).toBe(true)
  await page.evaluate(()=>sessionStorage.setItem('test-unsupported','1'))
  await page.reload()
  await expect.poll(()=>reported.includes('unsupported')).toBe(true)
  await context.close()
})

test('release presentation keeps Karachi time and excludes native controls in a browser',async({page})=>{
  await page.setViewportSize({width:390,height:844})
  await page.goto('/academy')
  await expect(page.getByText('Academy hours')).toBeVisible()
  const time=page.getByText(/\d{1,2}:\d{2} [AP]M – \d{1,2}:\d{2} [AP]M/u)
  await expect(time).toBeVisible()
  await expect(page.getByRole('button',{name:'Check for updates'})).toHaveCount(0)
  await shot(page,'public-12-hour-mobile')
  await page.getByRole('combobox').selectOption('ur')
  await expect(page.locator('html')).toHaveAttribute('dir','rtl')
  await expect(page.getByText('اکیڈمی کے اوقات')).toBeVisible()
  await page.getByRole('combobox').selectOption('ur-Latn')
  await expect(page.locator('html')).toHaveAttribute('dir','ltr')
  await expect(page.getByText('Academy ke auqaat')).toBeVisible()
  const website=await page.request.get('/api/public/web-release')
  expect(await website.json()).toMatchObject({version:expect.any(String)})
  await axe(page)
})

test('web activation is deferred while a form is edited and retries after leaving it',async({page})=>{
  await page.addInitScript(()=>{
    const container=new EventTarget()
    const worker=Object.assign(new EventTarget(),{state:'installed',postMessage:(data:{type:string;manual:boolean})=>{
      if(data.type!=='ACADEMY_REQUEST_UPDATE') return
      const channel=new MessageChannel()
      channel.port1.onmessage=event=>{
        channel.port1.close()
        if(event.data!==true) return
        sessionStorage.setItem('web-update-activated','1')
        const accepted=new Event('message')
        Object.assign(accepted,{data:{type:'ACADEMY_UPDATE_ACCEPTED'},source:worker})
        container.dispatchEvent(accepted)
        worker.state='activated'
        worker.dispatchEvent(new Event('statechange'))
      }
      // These model the waiting Worker's same-origin MessagePort handshake.
      const message=new Event('message')
      Object.assign(message,{data:{type:'ACADEMY_CAN_UPDATE',manual:data.manual},source:worker,ports:[channel.port2]})
      container.dispatchEvent(message)
    }})
    const registration=Object.assign(new EventTarget(),{active:null,waiting:null as typeof worker|null,installing:null,update:async()=>{}})
    Object.assign(container,{controller:{},register:async()=>registration})
    Object.defineProperty(navigator,'serviceWorker',{configurable:true,value:container})
    document.addEventListener('academy-test-web-release',()=>{registration.waiting=worker})
    document.addEventListener('academy-test-time-progress',()=>{
      const wall=Date.now.bind(Date)
      Date.now=()=>wall()+25_000
    })
  })
  await page.goto('/academy')
  await page.getByRole('button',{name:'Ask about admission'}).first().click()
  const field=page.getByLabel('Your name')
  await field.fill('Fictional unsaved draft')
  await page.evaluate(()=>document.dispatchEvent(new Event('academy-test-web-release')))
  await page.evaluate(()=>{window.setTimeout(()=>document.dispatchEvent(new Event('academy-test-time-progress')),3_000)})
  await expect(field).toHaveValue('Fictional unsaved draft')
  await expect.poll(()=>page.evaluate(()=>sessionStorage.getItem('web-update-activated'))).toBeNull()
  await expect(page.getByText('An app update is ready.')).toBeVisible({timeout:9_000})
  await shot(page,'web-update-deferred')
  await page.getByRole('button',{name:'Close',exact:true}).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button',{name:'Apply when ready'}).click()
  await expect.poll(()=>page.evaluate(()=>sessionStorage.getItem('web-update-activated'))).toBe('1')
})
