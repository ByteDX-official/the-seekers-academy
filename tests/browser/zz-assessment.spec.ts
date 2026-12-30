import { expect, test } from '@playwright/test'
import type { APIRequestContext } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { spawnSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync } from 'node:fs'
import { strFromU8, unzipSync } from 'fflate'
import type { SavedPaper } from '../../shared/assessment/paper'
import { pkDate } from '../../shared/calendar'
import { draftCatalogue, mathematicsDrafts } from '../../academic/pectaa-2027/math-drafts'
import { mathPattern } from '../../academic/pectaa-2027/patterns'
import { mathematicsCatalogue } from '../../academic/pectaa-2027/mathematics'
import { englishCatalogue, scope2027, urduCatalogue } from '../../academic/pectaa-2027/textbooks'
import { pectaaPatterns } from '../../worker/assessment/pectaa'

const origin='http://localhost:5173'
const path='/api/owner/assessment/'
function execute(command:string) {
  const state=process.env.ACADEMY_TEST_STATE
  if(!state) throw new Error('Use isolated local assessment fixtures')
  const result=spawnSync(process.execPath,['node_modules/wrangler/bin/wrangler.js','d1','execute','DB','--local','--persist-to',state,'--json','--command',command],
    {encoding:'utf8',env:process.env})
  expect(result.status,result.stderr).toBe(0)
  return JSON.parse(result.stdout) as {results:Record<string,unknown>[]}[]
}
function session(user:string,role:string) {
  const token=randomBytes(32).toString('base64url'),at=Date.now()
  const digest=createHash('sha256').update(token).digest('base64url')
  execute(`INSERT INTO device_sessions(id,digest,user_id,label,created_at,seen_at,idle_until,expires_at,reauth_at)
    SELECT 'assessment-'||'${role}','${digest}',id,'Assessment test',${at},${at},${at+90_000_000},${at+90_000_000},${at}
    FROM users WHERE ${user};`)
  return {name:'academy-local',value:token,url:origin,httpOnly:true,sameSite:'Strict' as const}
}
async function write<T>(request:APIRequestContext,endpoint:string,data:unknown,expected=201):Promise<T> {
  const response=await request.post(path+endpoint,{data,headers:{Origin:origin}})
  const text=await response.text()
  expect(response.status(),text.slice(0,350)).toBe(expected)
  return JSON.parse(text) as T
}

function setupFixtures() {
  execute("INSERT OR IGNORE INTO users(id,role,name,language,created_at) VALUES('assessment-fixture-owner','owner','Fictional Owner','en',0)")
  const demo=execute("SELECT count(*) n FROM students WHERE id='demo-s1'")
  if(demo[0].results[0].n===0) {
    const fixture=spawnSync(process.execPath,['scripts/demo.mjs'],{encoding:'utf8',env:process.env})
    expect(fixture.status,fixture.stderr).toBe(0)
  }
  execute(`INSERT OR IGNORE INTO subjects(id,class_id,name,weight) VALUES('assessment-urdu','grade-10','Urdu',1);
    UPDATE users SET language='en',display_language='en' WHERE role='owner'`)
}

test('assessment owner workflow uses isolated APIs, real documents and the existing results ledger',async({page,context,browser})=>{
  test.setTimeout(140_000)
  setupFixtures()
  await context.addCookies([session("role='owner'",'owner')])
  const request=page.request
  const anonymous=await browser.newContext({baseURL:origin})
  const family=await browser.newContext({baseURL:origin})
  const student=await browser.newContext({baseURL:origin})
  await family.addCookies([session("id='demo-guardian-1'",'parent')])
  await student.addCookies([session("id='demo-s1-user'",'student')])
  expect((await anonymous.request.get(path+'catalogue')).status()).toBe(401)
  for(const account of [family,student]) {
    expect((await account.request.get(path+'catalogue')).status()).toBe(403)
    expect((await account.request.get(path+'questions?catalogue=mathematics-ssc2-practice&medium=en')).status()).toBe(403)
    expect((await account.request.post(path+'generate',{data:{},headers:{Origin:origin}})).status()).toBe(403)
  }
  await page.goto('/portal/assessment')
  await expect(page.getByRole('heading',{name:'Test Generator',exact:true})).toBeVisible()
  const axes=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()
  expect(axes.violations.map(item=>[item.id,item.nodes.map(node=>node.target)])).toEqual([])
  const artifacts=process.env.ACADEMY_ASSESSMENT_ARTIFACTS??'test-results/assessment'
  mkdirSync(artifacts,{recursive:true})
  await page.getByRole('combobox',{name:'Class',exact:true}).selectOption('grade-10')
  await page.getByRole('combobox',{name:'Subject',exact:true}).selectOption('demo-math')
  await page.getByRole('combobox',{name:'Curriculum',exact:true}).selectOption('mathematics-ssc2-practice')
  await page.getByLabel('Test title',{exact:true}).fill('Mathematics · English practice')
  await page.getByRole('button',{name:'Select all',exact:true}).click()
  await page.getByRole('button',{name:'Generate paper',exact:true}).click()
  await expect(page.getByRole('heading',{name:'Paper preview'})).toBeVisible()
  const history=await (await request.get(path+'papers')).json() as {papers:{id:string}[]}
  const access=await request.get(path+'papers/'+history.papers[0].id)
  const generated=await access.json() as SavedPaper
  expect(access.headers()['cache-control']).toBe('private, no-store')
  expect(generated.snapshot.generated.total).toBe(25)
  expect(generated.snapshot.generated.sets[0].items).toHaveLength(12)
  for(const account of [family,student]) expect((await account.request.get(path+'papers/'+generated.id)).status()).toBe(403)
  await page.screenshot({path:artifacts+'/assessment-desktop.png',fullPage:true})
  for(const width of [320,390,768]) {
    await page.setViewportSize({width,height:850})
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  }
  await page.setViewportSize({width:390,height:850})
  await page.screenshot({path:artifacts+'/assessment-mobile.png',fullPage:true})
  await page.setViewportSize({width:1440,height:1000})

  const save=async(label:string,kind:'PDF'|'DOCX')=>{
    const received=page.waitForEvent('download',{timeout:30000})
    await page.getByRole('button',{name:'Download '+kind,exact:true}).click()
    const file=artifacts+'/'+label+'.'+kind.toLowerCase()
    await (await received).saveAs(file)
    const bytes=readFileSync(file)
    if(kind==='PDF') {
      expect(bytes.subarray(0,5).toString()).toBe('%PDF-')
      expect(bytes.length).toBeGreaterThan(15000)
    } else {
      const parts=unzipSync(bytes)
      const document=strFromU8(parts['word/document.xml'])
      expect(document).toContain('<w:t xml:space="preserve">')
      expect(document).toContain('<w:pgSz w:w="11906" w:h="16838"/>')
      expect(parts['word/media/picture1.png']).toBeDefined()
      if(label.endsWith('-ur')) expect(document).toContain('<w:bidi/>')
      if(label==='math-ur') expect(document).toContain('<m:sSup>')
      if(label==='advanced-notation') {
        expect(document).toContain('<m:f>')
        expect(document).toContain('<m:rad>')
        expect(document).toContain('<m:m>')
        expect(document).toContain('<m:begChr m:val="|"/>')
        expect(document).toContain('Complete 1 of 2 whole options')
        expect(parts['word/media/picture2.png']).toBeDefined()
      }
    }
  }
  const searchable=async(label:string)=>{
    await page.evaluate(()=>{
      window.print=()=>{document.documentElement.dataset.printed='yes'}
      delete document.documentElement.dataset.printed
    })
    await page.getByRole('button',{name:'Print',exact:true}).click()
    await expect(page.locator('html')).toHaveAttribute('data-printed','yes')
    await page.pdf({path:artifacts+'/'+label+'.pdf',preferCSSPageSize:true})
    await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')))
    await expect(page.locator('#assessment-print-host')).toHaveCount(0)
  }
  await save('math-en','PDF')
  await save('math-en','DOCX')
  const imported={
    schemaVersion:1,
    questions:[{id:'assessment-import-fictional',equivalent:'assessment-import-fictional',
      catalogue:'mathematics-ssc2-practice',revision:1,medium:'en',type:'short',marks:2,difficulty:'easy',
      refs:[{chapter:'strand-1'}],body:[{format:'text',lang:'en',text:'Fictional local import question. Factor x² − 9.'}],
      provenance:'private',verification:'unverified',reuse:'private'}],
  }
  const dry=await write<{received:number;applied:boolean}>(request,'import',{data:imported,apply:false},200)
  expect(dry).toMatchObject({received:1,applied:false})
  await write(request,'import',{data:imported,apply:true},200)
  expect(await write(request,'import',{data:imported,apply:true},200)).toMatchObject({received:1,identical:1,applied:true})
  const bank=await request.get(path+'questions?catalogue=mathematics-ssc2-practice&medium=en&q=Fictional+local+import')
  expect(await bank.json()).toMatchObject({questions:[{id:imported.questions[0].id}]})
  const conflict={...imported,questions:[{...imported.questions[0],marks:3}]}
  await write(request,'import',{data:conflict,apply:true},409)
  await write(request,'private-question/'+imported.questions[0].id+'/archive',{},200)
  expect(await (await request.get(path+'questions?catalogue=mathematics-ssc2-practice&medium=en&q=Fictional+local+import')).json())
    .toMatchObject({questions:[]})
  const first=generated.snapshot.generated.sets[0].items[0]
  const lock=Object.fromEntries(generated.snapshot.generated.sets[0].items.slice(1).map(item=>[item.number,item.question.id]))
  const replaced=await write<SavedPaper>(request,'generate',{meta:generated.snapshot.meta,previous:{id:generated.id,revision:1},
    request:{...generated.snapshot.generated.request,locked:lock,exclude:[first.question.equivalent]}})
  expect(replaced.snapshot.generated.sets[0].items[0].question.equivalent).not.toBe(first.question.equivalent)
  expect(replaced.snapshot.generated.sets[0].items.slice(1)).toEqual(generated.snapshot.generated.sets[0].items.slice(1))
  await write(request,'finalize',{id:replaced.id,revision:1},409)
  const finalized=await write<SavedPaper>(request,'finalize',{id:replaced.id,revision:2},200)
  expect(finalized.state).toBe('final')
  await write(request,'finalize',{id:replaced.id,revision:3},409)
  const scheduled=await write<{id:string}>(request,'schedule',{id:finalized.id,day:pkDate(),students:['demo-s1']})
  await write(request,'schedule',{id:finalized.id,day:pkDate(),students:['demo-s1']},409)
  const existing=await (await request.get('/api/owner/tests/'+scheduled.id)).json() as {test:{total:number};results:unknown[]}
  expect(existing.test.total).toBe(25)
  expect(existing.results).toHaveLength(1)

  await page.getByRole('button',{name:'Saved papers',exact:true}).click()
  await page.getByRole('button',{name:'Open paper',exact:true}).first().click()
  await page.getByLabel('MCQ answer key',{exact:true}).check()
  await save('math-en-answer-key','DOCX')
  await page.getByLabel('MCQ answer key',{exact:true}).uncheck()
  for(const [subject,catalogue,variant,name,title] of [
    ['demo-math','mathematics-ssc2-practice','ur','math-ur','ریاضی کا مشقی پرچہ'],
    ['demo-eng','english-ssc2-practice','en','english-en','English practice assessment'],
    ['assessment-urdu','urdu-ssc2-practice','ur','urdu-ur','اردو کا مشقی پرچہ'],
  ] as const) {
    const catalogueBody=await (await request.get(path+'catalogue')).json() as {catalogues:{id:string;chapters:{id:string}[]}[]}
    const chapters=catalogueBody.catalogues.find(item=>item.id===catalogue)!.chapters.map(item=>({chapter:item.id}))
    const sample=await write<SavedPaper>(request,'generate',{meta:{...generated.snapshot.meta,subjectId:subject,title},
      request:{...generated.snapshot.generated.request,coverage:chapters,locked:name==='math-ur'?{1:'mathematics-1-0-0-ur'}:{},scope:{...generated.snapshot.generated.request.scope,catalogue,medium:variant}}})
    expect(sample.snapshot.generated.sets[0].items).toHaveLength(12)
    await page.reload()
    await page.getByRole('button',{name:'Saved papers',exact:true}).click()
    await expect(page.getByText(title,{exact:true}).first()).toBeVisible()
    await page.getByRole('button',{name:'Open paper',exact:true}).first().click()
    await expect(page.getByRole('heading',{name:title,exact:true}).first()).toBeVisible()
    await page.getByRole('combobox',{name:'Print layout',exact:true}).selectOption('compact')
    await save(name,'PDF')
    await save(name,'DOCX')
    if(name==='math-ur') await searchable('math-ur-searchable')
  }
  const token=(value:string)=>({kind:'token',value})
  const formal={schemaVersion:1,questions:[{id:'cloud-formula-specimen',equivalent:'cloud-formula-specimen',revision:1,
    catalogue:'mathematics-ssc2-practice',medium:'en',provenance:'original',verification:'reviewed',reuse:'original',
    type:'short',marks:2,difficulty:'medium',refs:[{chapter:'strand-1'}],body:[
      {format:'text',lang:'en',text:'Evaluate the displayed expression. Then name the points in the diagram.'},
      {format:'math',expression:{kind:'formula',tree:{kind:'fraction',
        numerator:{kind:'determinant',rows:[[token('2'),token('5')],[token('1'),token('3')]]},
        denominator:{kind:'root',value:token('16'),degree:token('4')},
      }}},
      {format:'diagram',alt:'A circle with a horizontal diameter connecting A and B',lines:[[20,50,80,50]],
        circles:[{x:50,y:50,r:30}],labels:[{x:15,y:47,text:'A'},{x:83,y:47,text:'B'}]},
    ],
  }]}
  await write(request,'import',{apply:true,data:formal},200)
  const leaf={count:1,attempt:1,marks:2,types:['short'],chapters:[]}
  const advanced={kind:'custom',title:'Advanced notation',duration:15,sections:[{title:'Rendered choices',instructions:'',
    groups:[{...leaf,slots:[{refs:[{chapter:'strand-1'}]}]}],
    choices:[{title:'Alternative questions',attempt:1,options:[
      {title:'First option',groups:[leaf]},{title:'Second option',groups:[leaf]},
    ]}],
  }]}
  const advancedPaper=await write<SavedPaper>(request,'generate',{meta:{...generated.snapshot.meta,title:'Advanced notation'},
    request:{...generated.snapshot.generated.request,pattern:advanced,locked:{1:'cloud-formula-specimen'}}})
  expect(advancedPaper.snapshot.generated.total).toBe(4)
  await page.reload()
  await page.getByRole('button',{name:'Saved papers',exact:true}).click()
  await expect(page.getByText('Advanced notation',{exact:true}).first()).toBeVisible()
  await page.getByRole('button',{name:'Open paper',exact:true}).first().click()
  await expect(page.locator('math mfrac')).toHaveCount(1)
  await expect(page.getByRole('img',{name:'A circle with a horizontal diameter connecting A and B'})).toBeVisible()
  await save('advanced-notation','PDF')
  await save('advanced-notation','DOCX')

  const shortPattern={kind:'custom',title:'Two copies',duration:15,sections:[{title:'Short quiz',instructions:'',
    groups:[{count:2,attempt:2,marks:1,types:['mcq'],chapters:[]}]}]}
  await write<SavedPaper>(request,'generate',{meta:{...generated.snapshot.meta,title:'Two copies'},request:{...generated.snapshot.generated.request,pattern:shortPattern}})
  await page.reload()
  await page.getByRole('button',{name:'Saved papers',exact:true}).click()
  await expect(page.getByText('Two copies',{exact:true}).first()).toBeVisible()
  await page.getByRole('button',{name:'Open paper',exact:true}).first().click()
  await page.getByRole('combobox',{name:'Print layout',exact:true}).selectOption('two')
  await save('math-two-copy','PDF')
  await searchable('math-two-copy-searchable')
  const leaks=await page.evaluate(async()=>{
    const keys=await caches.keys()
    const entries=await Promise.all(keys.map(async key=>(await (await caches.open(key)).keys()).map(request=>request.url)))
    return entries.flat().filter(url=>new URL(url).pathname.startsWith('/api/owner/assessment'))
  })
  expect(leaks).toEqual([])
  await anonymous.close();await family.close();await student.close()
})

test('notice 1266 mathematics structure exports three clearly labeled local practice specimens',async({page,context})=>{
  test.setTimeout(155_000)
  setupFixtures()
  await context.addCookies([session("role='owner'",'format-owner')])
  const request=page.request
  const artifacts=process.env.ACADEMY_ASSESSMENT_ARTIFACTS??'test-results/assessment'
  mkdirSync(artifacts,{recursive:true})
  await write(request,'import',{apply:true,data:{schemaVersion:1,catalogue:draftCatalogue}},200)
  for(const medium of ['en','ur','bilingual'] as const) {
    // The fixture mark is local practice only. Published draft records retain their unverified status.
    const fixtures=mathematicsDrafts(medium).map(item=>({...item,verification:'reviewed'}))
    for(let offset=0;offset<fixtures.length;offset+=72) {
      await write(request,'import',{apply:true,data:{schemaVersion:1,questions:fixtures.slice(offset,offset+72)}},200)
    }
    const title='Mathematics structure specimen · '+medium
    const paper=await write<SavedPaper>(request,'generate',{
      meta:{title,classId:'grade-10',subjectId:'demo-math',instructions:'Practice format specimen. The textbook edition and exercise links are pending review.'},
      request:{scope:{catalogue:draftCatalogue.id,session:'2026-27',exam:2027,medium},pattern:mathPattern,
        coverage:draftCatalogue.chapters.map(({id})=>({chapter:id})),difficulty:'mixed',seed:'notice-1266-format-review'},
    })
    expect(paper.snapshot.generated.total).toBe(75)
    expect(paper.snapshot.generated.sets[0].items).toHaveLength(52)
    expect(paper.snapshot.generated.syllabus).toBeNull()
    await page.goto('/portal/assessment')
    await page.getByRole('button',{name:'Saved papers',exact:true}).click()
    await expect(page.getByText(title,{exact:true}).first()).toBeVisible()
    await page.getByRole('button',{name:'Open paper',exact:true}).first().click()
    await expect(page.getByText(/Original Academy practice|اکیڈمی کا مشقی پرچہ/u)).toBeVisible()
    for(const type of ['PDF','DOCX'] as const) {
      const received=page.waitForEvent('download',{timeout:45000})
      await page.getByRole('button',{name:'Download '+type,exact:true}).click()
      const file=artifacts+'/mathematics-1266-practice-'+medium+'.'+type.toLowerCase()
      await (await received).saveAs(file)
      const bytes=readFileSync(file)
      if(type==='PDF') expect(bytes.subarray(0,5).toString()).toBe('%PDF-')
      else {
        const xml=strFromU8(unzipSync(bytes)['word/document.xml'])
        expect(xml).toContain('<m:begChr m:val="|"/>')
        expect(xml).toContain('Practice format specimen')
        expect(xml.includes('<w:bidi/>')).toBe(medium!=='en')
      }
    }
  }
})

test('edition-backed Owner papers use notice 1266 and export three original specimens',async({page,context,browser})=>{
  test.setTimeout(180_000)
  setupFixtures()
  await context.addCookies([session("role='owner'",'owner-edition')])
  const artifacts=process.env.ACADEMY_ASSESSMENT_ARTIFACTS??'test-results/assessment'
  mkdirSync(artifacts,{recursive:true})
  const owner=page.request
  const student=await browser.newContext({baseURL:origin})
  await student.addCookies([session("id='demo-s1-user'",'student-edition')])
  const query='questions?catalogue='+mathematicsCatalogue.id+'&medium='
  expect((await student.request.get(path+query+'en')).status()).toBe(403)
  expect((await owner.get(path+query+'ur')).status()).toBe(422)
  expect((await owner.get(path+query+'bilingual')).status()).toBe(422)
  const {subjects}=await (await owner.get(path+'catalogue')).json() as {subjects:{id:string;name:string;class_id:string}[]}
  const editions=[
    {book:mathematicsCatalogue,slug:'pectaa-math-en',title:'2027 Mathematics · Notice 1266',marks:75,patternId:'pectaa-1266-maths-board-em'},
    {book:englishCatalogue,slug:'pectaa-english-en',title:'2027 English · Original practice',marks:75,patternId:'pectaa-english-original-practice'},
    {book:urduCatalogue,slug:'pectaa-urdu-ur',title:'۲۰۲۷ اردو · درسی اسباق کی مشق',marks:75,patternId:'pectaa-urdu-original-practice'},
  ]
  await page.goto('/portal/assessment')
  await expect(page.getByRole('heading',{name:'Test Generator',exact:true})).toBeVisible()
  await page.getByRole('combobox',{name:'Class',exact:true}).selectOption('grade-10')
  await page.getByRole('combobox',{name:'Subject',exact:true}).selectOption('demo-math')
  await expect(page.getByRole('combobox',{name:'Curriculum',exact:true})).toHaveValue(mathematicsCatalogue.id)
  await expect(page.getByRole('combobox',{name:'Medium',exact:true})).toHaveValue('en')
  await expect(page.getByRole('combobox',{name:'Medium',exact:true})).toBeDisabled()
  const a11y=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()
  expect(a11y.violations.map(item=>item.id)).toEqual([])
  await page.setViewportSize({width:390,height:850})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.screenshot({path:artifacts+'/pectaa-catalogue-mobile.png',fullPage:true})
  await page.setViewportSize({width:1440,height:1000})
  for(const {book,slug,title,marks,patternId} of editions) {
    const names=book.subject==='mathematics'?['mathematics','maths','math']:[book.subject]
    const subjectId=subjects.find(item=>item.class_id==='grade-10'&&names.includes(item.name.toLowerCase()))?.id
    expect(subjectId).toBeDefined()
    const pattern=pectaaPatterns.find(item=>item.id===patternId)!.value
    const data={meta:{title,classId:'grade-10',subjectId,showStudentFields:true,instructions:''},
      request:{scope:scope2027(book),coverage:book.chapters.map(({id:chapter})=>({chapter})),seed:'released-curriculum',pattern},
      ...(pattern.kind!=='custom'?{patternId}:{})}
    const paper=await write<SavedPaper>(owner,'generate',data)
    expect(paper.snapshot.generated.total).toBe(marks)
    expect(paper.snapshot.generated.syllabus?.revision).toBe('1266')
    expect(paper.snapshot.generated.sets[0].items.every(item=>item.question.verification==='reviewed')).toBe(true)
    expect((await student.request.get(path+'papers/'+paper.id)).status()).toBe(403)
    await page.reload()
    await page.getByRole('button',{name:'Saved papers',exact:true}).click()
    const row=page.locator('.assessment-history').filter({hasText:title})
    await row.getByRole('button',{name:'Open paper',exact:true}).click()
    await expect(page.getByRole('heading',{name:'Paper preview'})).toBeVisible()
    for(const ext of ['pdf','docx'] as const) {
      const download=page.waitForEvent('download')
      await page.getByRole('button',{name:'Download '+ext.toUpperCase(),exact:true}).click()
      const file=artifacts+'/'+slug+'.'+ext
      await (await download).saveAs(file)
      const data=readFileSync(file)
      if(ext==='pdf') expect(data.subarray(0,5).toString()).toBe('%PDF-')
      else {
        const doc=strFromU8(unzipSync(data)['word/document.xml'])
        expect(doc).toContain(title)
        expect(doc).toContain('<w:t xml:space="preserve">')
        if(scope2027(book).medium==='ur') expect(doc).toContain('<w:bidi/>')
      }
    }
    await page.screenshot({path:artifacts+'/'+slug+'.png',fullPage:true})
    await page.getByRole('button',{name:'Generate',exact:true}).click()
  }
  await student.close()
})

test('Owner can create, replace, save and export the release samples from the generator',async({page,context})=>{
  test.setTimeout(210_000)
  setupFixtures()
  await context.addCookies([session("role='owner'",'owner-release')])
  const shortPattern=await write<{id:string}>(page.request,'pattern',{value:{
    kind:'custom',title:'Short circle review',duration:10,sections:[{title:'Circle review',instructions:'',groups:[
      {types:['mcq'],attempt:1,count:1,marks:1,chapters:[]},
      {types:['short'],attempt:1,count:1,marks:2,chapters:[]},
    ]}],
  }})
  const artifacts=process.env.ACADEMY_ASSESSMENT_ARTIFACTS??'test-results/assessment'
  mkdirSync(artifacts,{recursive:true})
  await page.goto('/portal/assessment')
  await expect(page.getByRole('combobox',{name:'Class',exact:true})).toHaveValue('grade-10')
  const subject=page.getByRole('combobox',{name:'Subject',exact:true})
  const pattern=page.getByRole('combobox',{name:'Paper pattern',exact:true})
  const title=page.getByLabel('Test title',{exact:true})
  const layout=page.getByRole('combobox',{name:'Print layout',exact:true})
  const clear=page.getByRole('button',{name:'Clear all',exact:true})
  const chooseChapter=(name:RegExp)=>page.getByRole('checkbox',{name}).check()
  const clickGenerate=async()=>{
    const response=page.waitForResponse(result=>result.url().endsWith(path+'generate')&&result.request().method()==='POST')
    await page.getByRole('button',{name:'Generate paper',exact:true}).click()
    const result=await response
    expect(result.status(),await result.text()).toBe(201)
    await expect(page.getByRole('heading',{name:'Paper preview'})).toBeVisible()
    return result.json() as Promise<SavedPaper>
  }
  const close=()=>page.getByRole('button',{name:'Close preview',exact:true}).click()
  const exportPaper=async(file:string)=>{
    let word=''
    for(const ext of ['pdf','docx'] as const) {
      const download=page.waitForEvent('download',{timeout:25_000})
      await page.getByRole('button',{name:'Download '+ext.toUpperCase(),exact:true}).click()
      const output=artifacts+'/'+file+'.'+ext
      await (await download).saveAs(output)
      const bytes=readFileSync(output)
      if(ext==='pdf') expect(bytes.subarray(0,5).toString()).toBe('%PDF-')
      else {
        word=strFromU8(unzipSync(bytes)['word/document.xml'])
        expect(word).toContain('<w:pgSz w:w="11906" w:h="16838"/>')
        expect(word).toContain('<w:t xml:space="preserve">')
      }
    }
    return word
  }

  await subject.selectOption('demo-math')
  await expect(page.getByRole('combobox',{name:'Medium',exact:true})).toHaveValue('en')
  await expect(page.getByRole('combobox',{name:'Syllabus mode',exact:true})).toHaveValue(mathematicsCatalogue.id+'-1266')
  await pattern.selectOption('pectaa-mathematics-daily')
  await title.fill('Mathematics · 25-mark chapters 2 and 3')
  await chooseChapter(/^2\. Quadratic Equations/u)
  await chooseChapter(/^3\. Matrices/u)
  await page.getByRole('spinbutton',{name:'MCQ count',exact:true}).fill('3')
  await page.getByRole('spinbutton',{name:'Short-question count',exact:true}).fill('7')
  const daily=await clickGenerate()
  expect(daily.snapshot.generated.total).toBe(25)
  expect(daily.snapshot.generated.sets[0].items.filter(item=>item.question.type==='mcq')).toHaveLength(3)
  await page.getByText('Edit draft and choose questions',{exact:true}).click()
  const replacement=page.waitForResponse(result=>result.url().endsWith(path+'generate')&&result.request().method()==='POST')
  await page.getByRole('button',{name:'Replace',exact:true}).first().click()
  const replacementResponse=await replacement
  expect(replacementResponse.status(),await replacementResponse.text()).toBe(201)
  const replaced=await replacementResponse.json() as SavedPaper
  expect(replaced.id).toBe(daily.id)
  expect(replaced.revision).toBeGreaterThan(daily.revision)
  expect(replaced.snapshot.generated.sets[0].items[0].question.id).not.toBe(daily.snapshot.generated.sets[0].items[0].question.id)
  await exportPaper('math-25-chapters')
  await page.getByLabel('MCQ answer key',{exact:true}).check()
  const answerWord=await exportPaper('math-25-mcq-key')
  expect(answerWord).toContain('MCQ answer key')
  expect(answerWord).not.toContain('Chapter coverage')
  await close()

  await pattern.selectOption('pectaa-1266-maths-board-em')
  await title.fill('Mathematics · 75-mark PECTAA pattern')
  await page.getByRole('button',{name:'Select all',exact:true}).click()
  const board=await clickGenerate()
  expect(board.snapshot.generated.total).toBe(75)
  expect(board.snapshot.generated.sets[0].items).toHaveLength(52)
  await exportPaper('math-75-pectaa')
  await layout.selectOption('two')
  await page.getByRole('button',{name:'Download PDF',exact:true}).click()
  await expect(page.getByText('This paper exceeds half an A4 sheet at a readable size. Choose compact A4.',{exact:true})).toBeVisible()
  await close()

  await pattern.selectOption(shortPattern.id)
  await title.fill('Mathematics · circle review for two copies')
  await clear.click()
  await chooseChapter(/^8\. Chords/u)
  expect((await clickGenerate()).snapshot.generated.total).toBe(3)
  await layout.selectOption('two')
  const twoWord=await exportPaper('math-two-copies-a4')
  expect(twoWord).toContain('w:insideH w:val="dashed"')
  expect(twoWord.match(/circle review for two copies/gu)).toHaveLength(2)
  await page.evaluate(()=>{window.print=()=>{document.documentElement.dataset.printed='yes'}})
  await page.getByRole('button',{name:'Print',exact:true}).click()
  await expect(page.locator('html')).toHaveAttribute('data-printed','yes')
  await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')))
  await expect(page.locator('#assessment-print-host')).toHaveCount(0)
  await close()

  for(const [subjectId,heading,chapter,file] of [
    ['demo-eng','English · chapter review','My Beloved Pakistan','english-chapter-compact'],
    ['assessment-urdu','اردو · سبق کی مختصر مشق','سر سید کا بچپن','urdu-chapter-compact'],
  ]) {
    await subject.selectOption(subjectId)
    await title.fill(heading)
    await chooseChapter(new RegExp(chapter,'u'))
    expect((await clickGenerate()).snapshot.generated.total).toBe(8)
    await layout.selectOption('compact')
    const doc=await exportPaper(file)
    expect(doc).toContain('w:top="630"')
    if(subjectId==='assessment-urdu') expect(doc).toContain('<w:bidi/>')
    await close()
  }
})
