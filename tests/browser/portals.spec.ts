import { spawnSync } from 'node:child_process'
import { readFileSync, mkdirSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import type { APIRequestContext, BrowserContext, Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { pkDate } from '../../shared/domain'

const origin='http://localhost:5173'
const day=pkDate()
const secret=()=>readFileSync('.dev.vars','utf8').match(/^OWNER_SETUP_TOKEN=(.+)$/mu)?.[1].trim()??''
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
async function shot(page:Page,name:string) {
  const directory=process.env.ACADEMY_SCREENSHOTS??'test-results/screenshots'
  mkdirSync(directory,{recursive:true})
  await page.evaluate(async()=>{ await document.fonts.ready })
  await page.screenshot({path:directory+'/'+name+'.png',fullPage:true,animations:'disabled'})
}
async function activate(page:Page,link:string) {
  await page.goto(link)
  await expect(page).toHaveURL(origin+'/activate')
  await page.getByRole('button',{name:'Activate and continue'}).click()
  await expect(page).toHaveURL(origin+'/portal')
}
async function axe(page:Page) {
  const results=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()
  expect(results.violations.map(row=>({id:row.id,impact:row.impact,targets:row.nodes.map(node=>node.target)}))).toEqual([])
}
test('owner, sibling guardians and student use isolated portals and complete the local pilot',async({page,context,browser})=>{
  test.setTimeout(160_000)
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
  await page.getByLabel('Owner name').fill('Sir Hamza')
  await page.getByLabel('Setup token').fill(secret())
  await page.getByRole('button',{name:'Create owner passkey'}).click()
  await expect(page.getByLabel('Recovery code')).toBeVisible()
  expect((await page.getByLabel('Recovery code').inputValue()).length).toBeGreaterThanOrEqual(43)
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
  await expect(page.getByText('Amina Awan',{exact:true})).toBeVisible()
  await page.setViewportSize({width:1440,height:1000})
  await post(request,'/owner/attendance',{day,students:['demo-s4'],status:'late',mode:'manual',confirmed:true})
  const png=readFileSync('public/icons/192.png')
  const file=await request.post('/api/files',{headers:{Origin:origin,'Content-Type':'image/png','X-File-Name':'exercise.png'},data:png})
  expect(file.status()).toBe(201)
  const {id:fileId}=await file.json() as {id:string}
  for(const rejected of [
    {type:'image/png',bytes:Buffer.from('<html>invalid</html>'),status:415},
    {type:'application/pdf',bytes:Buffer.alloc(1048577),status:413},
  ]) expect((await request.post('/api/files',{headers:{Origin:origin,'Content-Type':rejected.type},data:rejected.bytes})).status()).toBe(rejected.status)
  const chunked=Buffer.concat([Buffer.from('%PDF-1.7\n'),Buffer.alloc(1048576-15,32),Buffer.from('%%EOF\n')])
  const chunkFile=await request.post('/api/files',{headers:{Origin:origin,'Content-Type':'application/pdf'},data:chunked})
  expect(chunkFile.status()).toBe(201)
  const chunkId=(await chunkFile.json() as {id:string}).id
  expect((await(await request.get('/api/files/'+chunkId)).body()).equals(chunked)).toBe(true)
  await post(request,'/owner/diary',{kind:'activity',day,subjectId:'demo-math',students:['demo-s1'],types:['Revision','Written practice'],
    topic:'Quadratic equations',remarks:'Reviewed factorisation.',internalNotes:'Owner-only planning',attachmentId:fileId})
  await post(request,'/owner/daily-close',{day,students:['demo-s1','demo-s2'],confirmed:true})
  const first=await get<{reports:{student_id:string;version:number}[]}>(request,'/owner/academics?day='+day)
  await post(request,'/owner/daily-close',{day,students:['demo-s1','demo-s2'],confirmed:true})
  const second=await get<{reports:{student_id:string;version:number}[]}>(request,'/owner/academics?day='+day)
  expect(second.reports).toEqual(first.reports)
  expect(second.reports.some(row=>row.student_id==='demo-s2')).toBe(false)
  await post(request,'/owner/progress',{assignments:['demo-s1-eng'],mode:'preserve',percent:null,phase:'exam',revision:'Prepared a past paper'})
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
  await activate(parent,parentInvite.link)
  await expect(parent.locator('html')).toHaveAttribute('dir','rtl')
  await expect(parent.getByRole('combobox',{name:'طالب علم تبدیل کریں'})).toBeVisible()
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
  const parentData=await get<{coverage:{subjects:{subject:string;percent:number|null;phase:string}[]};tests:{id:string;marks:number|null;status:string}[];reports:unknown}>(parent.request,'/parent/children/demo-s1')
  expect(parentData.coverage.subjects.find(row=>row.subject==='English')).toMatchObject({percent:100,phase:'exam'})
  expect(parentData.tests.find(row=>row.id===timetable.id)).toMatchObject({marks:0,status:'scored'})
  expect(JSON.stringify(parentData)).not.toContain('Owner-only planning')
  const diagnostic=spawnSync(process.execPath,['node_modules/wrangler/bin/wrangler.js','d1','execute','DB','--local','--persist-to',process.env.ACADEMY_TEST_STATE??'',
    '--command',"UPDATE activation_invites SET expires_at=0 WHERE user_id='demo-s2-user';"],{encoding:'utf8',env:process.env})
  expect(diagnostic.status,diagnostic.stderr).toBe(0)
  const privateOther=await get<{tests:{id:string;marks:number|null;status:string}[]}>(other.request,'/parent/children/demo-s4')
  expect(privateOther.tests.find(row=>row.id===timetable.id)).toMatchObject({marks:null,status:'absent'})
  expect((await write(other.request,'/auth/activate',{token:expired.link.split('#')[1]})).status()).toBe(401)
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
  expect((await student.request.get('/api/student/children/demo-s2')).status()).toBe(404)
  expect((await write(student.request,'/owner/invites',{userId:'demo-guardian-1'})).status()).toBe(403)
  expect(await get(student.request,'/student/children/demo-s1')).not.toHaveProperty('fees')
  expect((await write(student.request,'/auth/activate',{token:studentInvite.link.split('#')[1]})).status()).toBe(401)
  const third=await browser.newContext({baseURL:origin})
  const activation={token:secondGuardian.link.split('#')[1]}
  const race=await Promise.all([write(third.request,'/auth/activate',activation),write(third.request,'/auth/activate',activation)])
  expect(race.map(item=>item.status()).sort()).toEqual([200,401])
  expect((await get<{children:{id:string}[]}>(third.request,'/parent/children')).children.map(row=>row.id)).toContain('demo-s2')
  expect((await request.post('/api/owner/attendance',{headers:{Origin:'https://elsewhere.example'},data:{}})).status()).toBe(403)
  await post(parent.request,'/parent/leave',{studentId:'demo-s2',from:day,to:day,reason:'Fictional request'})
  const leaves=await get<{rows:{id:string}[]}>(request,'/owner/leave')
  await post(request,'/owner/leave/'+leaves.rows[0].id,{decision:'approved'})
  const payment={idempotency:'example-sibling-payment',familyId:'demo-family-1',amount:250000,method:'cash',receivedOn:day,confirmed:true,
    allocations:[{invoiceId:'demo-inv-0',amount:150000},{invoiceId:'demo-inv-1',amount:100000}]}
  const paid=await post<{id:string;receipt:string}>(request,'/owner/fees/payments',payment)
  expect(await post(request,'/owner/fees/payments',payment)).toEqual(paid)
  expect((await write(request,'/owner/fees/payments',{...payment,amount:250001})).status()).toBe(409)
  const proofFile=await parent.request.post('/api/files',{headers:{Origin:origin,'Content-Type':'image/png','X-File-Name':'fictional-bank-proof.png'},data:png})
  expect(proofFile.status()).toBe(201)
  const proofId=(await proofFile.json() as {id:string}).id
  const proof=await post<{id:string}>(parent.request,'/parent/proofs',{attachmentId:proofId,studentId:'demo-s1',reference:'FICTIONAL-TRANSFER'})
  expect((await other.request.get('/api/files/'+proofId)).status()).toBe(404)
  expect((await request.get('/api/files/'+proofId)).status()).toBe(200)
  const transfer=await post<{id:string}>(request,'/owner/fees/payments',{
    ...payment,idempotency:'fictional-verified-transfer',amount:40000,method:'transfer',reference:'FICTIONAL-TRANSFER',proofId:proof.id,
    allocations:[{invoiceId:'demo-inv-0',amount:40000}],
  })
  expect(transfer.id).toBe('fictional-verified-transfer')
  const parentReceipt=await get<{total:number;rows:unknown[]}>(parent.request,'/receipts/'+paid.id)
  expect(parentReceipt).toMatchObject({total:250000})
  expect(parentReceipt.rows).toHaveLength(2)
  expect((await other.request.get('/api/receipts/'+paid.id)).status()).toBe(404)
  await post(request,'/owner/guardians/demo-guardian-3/links',{students:['demo-s3'],verified:true},'PUT')
  expect((await other.request.get('/api/parent/children/demo-s4')).status()).toBe(404)
  await post(request,'/owner/fees/payments/'+paid.id+'/reverse',{reason:'Fictional verification correction'})
  const reversed=await get<{rows:{reversed:number}[]}>(parent.request,'/receipts/'+paid.id)
  expect(reversed.rows.every(row=>Boolean(row.reversed))).toBe(true)
  const imported={name:'Nadia Example',reference:'CSV-EXAMPLE',familyName:'Example household',classId:'grade-10',
    joinedOn:day,baselineOn:day,subjects:[{subjectId:'demo-math',baseline:35}]}
  const preview=await post<{committed:boolean}>(request,'/owner/students/import',{rows:[imported],commit:false})
  expect(preview.committed).toBe(false)
  await post(request,'/owner/students/import',{rows:[imported],commit:true})
  expect((await write(request,'/owner/students/import',{rows:[imported],commit:true})).status()).toBe(409)
  const csv=await get<{students:{id:string;name:string}[]}>(request,'/owner/students?q=Nadia')
  const migrated=csv.students[0].id
  await post(request,'/owner/students/'+migrated+'/promote',{classId:'first-year',start:day,subjects:[]})
  expect((await get<{enrollments:unknown[]}>(request,'/owner/students/'+migrated)).enrollments).toHaveLength(2)
  const notice=await post<{id:string}>(request,'/owner/notices',{title:'Class 10 practice',body:'Class 10 reminder for the community feed.',link:null,
    attachmentId:null,pinned:true,status:'published',confirmed:true,classes:['grade-10']})
  expect((await get<{rows:{id:string}[]}>(other.request,'/announcements')).rows.some(row=>row.id===notice.id)).toBe(true)
  expect((await get<{rows:{title:string}[]}>(parent.request,'/notifications')).rows.filter(row=>row.title==='Class 10 practice')).toHaveLength(1)
  expect((await get<{rows:{title:string}[]}>(other.request,'/notifications')).rows.some(row=>row.title==='Class 10 practice')).toBe(false)
  await post(parent.request,'/push/test')
  expect((await get<{rows:{kind:string}[]}>(parent.request,'/notifications')).rows.some(row=>row.kind==='test')).toBe(true)
  await post(request,'/owner/fees/reconcile',{months:2})
  await post(request,'/owner/fees/reconcile',{months:2})
  const schedule='/cdn-cgi/local/scheduled?format=json&cron='+encodeURIComponent('*/10 * * * *')
  expect((await request.get(schedule)).status()).toBe(200)
  expect((await request.get(schedule)).status()).toBe(200)
  await expect.poll(async()=>(await get<{reminders:unknown[]}>(request,'/owner/fees')).reminders.length).toBeGreaterThan(0)
  const invalidAchievement=await write(request,'/owner/marketing',{
    kind:'achievement',title:'Fictional achievement',description:'Local test only',identifiable:true,consentOn:null,published:true,
  })
  expect(invalidAchievement.status()).toBe(422)
  const course=await post<{id:string}>(request,'/owner/marketing',{
    kind:'course',title:'Fictional digital skills course',description:'Local test fixture',duration:'Two weeks',fee:250000,
    start:day,end:null,availability:'Open for pilot',published:true,
  })
  await post(request,'/public/inquiries',{courseId:course.id,name:'Fictional visitor',contact:'demo@example.invalid',message:'Local test',consent:true})
  await page.goto('/code-minor')
  await expect(page.getByRole('heading',{name:'Fictional digital skills course'})).toBeVisible()
  await shot(page,'code-minor-desktop')
  await page.goto('/academy')
  await expect(page.getByRole('heading',{name:/Focused learning/})).toBeVisible()
  await shot(page,'public-desktop')
  await student.pageErrors().then(found=>expect(found).toEqual([]))
  const deviceRows=await get<{devices:{id:string;name:string;role:string}[]}>(request,'/owner/devices')
  const device=deviceRows.devices.find(row=>row.role==='student'&&row.name==='Amina Awan')
  expect(device).toBeTruthy()
  await post(request,'/owner/devices/'+device!.id+'/revoke')
  expect((await student.request.get('/api/student/children')).status()).toBe(401)
  await expect.poll(()=>parent.evaluate(async()=>Boolean(await navigator.serviceWorker.getRegistration()))).toBe(true)
  const manifest=await parent.request.get('/manifest.webmanifest')
  expect((await manifest.json()).start_url).toBe('/portal')
  await parentContext.setOffline(true)
  await parent.reload()
  await expect(parent.getByText('You’re offline. Reconnect to view private records.')).toBeVisible()
  await expect(parent.getByText('Amina Awan',{exact:true})).toHaveCount(0)
  await parentContext.setOffline(false)
  await post(parent.request,'/auth/logout')
  expect((await parent.request.get('/api/parent/children')).status()).toBe(401)
  const badAttempts=[]
  for(let index=0;index<22;index++) badAttempts.push((await write(third.request,'/auth/activate',{token:'A'.repeat(43)})).status())
  expect(badAttempts).toContain(429)
  const measurements=await page.evaluate(()=>{
    const navigation=performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming
    const metrics=(window as unknown as {__academyMetrics:{lcp:number;shifts:number}}).__academyMetrics
    return {duration:Math.round(navigation.duration),transferSize:navigation.transferSize,lcp:Math.round(metrics.lcp),cls:metrics.shifts}
  })
  console.log('Local Chromium navigation measurements',measurements)
  expect(errors).toEqual([])
  await Promise.all([parentContext.close(),foreign.close(),studentContext.close(),third.close()])
})
