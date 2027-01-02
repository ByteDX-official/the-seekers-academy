import { urduReleaseFixture } from "../language-release-fixture"
import { sourceNumber } from '../../shared/assessment/source-location'
import { expect, test } from '@playwright/test'
import type { APIRequestContext } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { spawnSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { strFromU8, unzipSync } from 'fflate'
import { answerKey, eligibilityFor } from '../../shared/assessment/engine'
import { compilePattern } from '../../shared/assessment/pattern-layout'
import type { SavedPaper } from '../../shared/assessment/paper'
import type { Pattern, Question } from '../../shared/assessment/schema'
import { pkDate } from '../../shared/calendar'
import { draftCatalogue, mathematicsDrafts } from '../../academic/pectaa-2027/math-drafts'
import { mathPattern } from '../../academic/pectaa-2027/patterns'
import { mathematicsCatalogue, mathematicsSyllabus } from '../../academic/pectaa-2027/mathematics'
import { companionChapters, englishCatalogue, scope2027, urduCatalogue } from '../../academic/pectaa-2027/textbooks'
import { pectaaPatterns, pectaaSyllabuses } from '../../worker/assessment/pectaa'
import { mathFormattingFixtures } from '../math-textbook-fixtures'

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

test('private Mathematics source review generates and exports real-source papers',async({page,context,browser})=>{
  const pathToBank=process.env.ACADEMY_PRIVATE_MATH_BANK
  test.skip(!pathToBank,'Private textbook source review requires a separate local dataset.')
  test.setTimeout(260_000)
  execute(`INSERT OR IGNORE INTO users(id,role,name,language,created_at) VALUES('assessment-fixture-owner','owner','Fictional Owner','en',0);
    INSERT OR IGNORE INTO subjects(id,class_id,name,weight) VALUES('demo-math','grade-10','Mathematics',2);
    UPDATE classes SET listed=1 WHERE id='grade-10'; UPDATE academy_settings SET configured=1 WHERE id=1`)
  await context.addCookies([session("role='owner'",'private-math-review')])
  const {questions}=JSON.parse(readFileSync(pathToBank!,'utf8')) as {questions:Question[]}
  const structured=questions.some(item=>item.textbookTask?.localReview?.sourcePages)
  if(structured) {
    const archivedBank=process.env.ACADEMY_PRIVATE_MATH_ARCHIVE
    const archive=archivedBank?JSON.parse(readFileSync(archivedBank,'utf8')) as {questions:Question[]}:{questions}
    const review=archive.questions.filter(item=>item.textbookTask?.kind==='review-mcq')
    expect(review).toHaveLength(120)
    expect(review.every(item=>item.options?.length===4&&item.answer!==undefined)).toBe(true)
    const printedKeys=new Map(review.map(item=>[item.id,item.answer]))
    expect(questions.filter(item=>item.textbookTask?.kind==='review-mcq')
      .every(item=>printedKeys.get(item.id)===item.answer)).toBe(true)
    expect(questions.every(item=>item.body.every(block=>block.format!=='source-crop'||block.role==='diagram'))).toBe(true)
  }
  const output=process.env.ACADEMY_ASSESSMENT_ARTIFACTS!
  const request=page.request
  let batch:Question[]=[],size=0
  async function importBatch() {
    const result=await request.post(path+'import',{headers:{Origin:origin},
      data:{apply:true,data:{schemaVersion:1,questions:batch}}})
    expect(result.status(),result.ok()?'':(await result.json()).error?.message).toBe(200)
    batch=[];size=0
  }
  for(const question of questions) {
    const bytes=Buffer.byteLength(JSON.stringify(question))
    if(size+bytes>165_000||batch.length>=24) await importBatch()
    batch.push(question);size+=bytes
  }
  if(batch.length) await importBatch()
  const grade=scope2027(mathematicsCatalogue)
  const template=pectaaPatterns.find(row=>row.id==='pectaa-mathematics-daily')!.value
  function custom(marks:25|30):Pattern {
    const options=marks===25?[[1,5,5],[2,7,6],[4,3,2]]:[[1,8,8],[2,7,6],[5,3,2]]
    return {...template,sections:template.sections.map((section,index)=>({...section,groups:section.groups.map(group=>({
      ...group,marks:options[index][0],count:options[index][1],attempt:options[index][2],
    }))}))}
  }
  async function paper(marks:25|30|75) {
    const pattern=marks===75?undefined:custom(marks)
    const response=await request.post(path+'generate',{headers:{Origin:origin},data:{
      meta:{title:'Private Mathematics review · '+marks+' marks',classId:'grade-10',subjectId:'demo-math',showStudentFields:true},
      ...(marks===75?{patternId:'pectaa-1266-maths-board-em'}:{}),
      request:{scope:grade,coverage:(marks===75?mathematicsCatalogue.chapters.map(row=>row.id):['unit-1','unit-2','unit-3','unit-4']).map(chapter=>({chapter})),
        pattern,seed:structured&&marks===75?'private-review-75-compact-28':'private-review-'+marks},
    }})
    expect(response.status(),response.ok()?'':(await response.json()).error?.message).toBe(201)
    const result=await response.json() as SavedPaper
    expect(result.snapshot.generated.total).toBe(marks)
    expect(result.snapshot.privateMathReview).toBe(true)
    return result
  }
  const saved=[] as SavedPaper[]
  for(const marks of [25,30,75] as const) saved.push(await paper(marks))
  for(const {snapshot:{generated}} of saved) {
    const check=eligibilityFor(generated.request,mathematicsSyllabus,mathematicsCatalogue)
    expect(generated.sets[0].items.every(item=>check(item.question)==='eligible')).toBe(true)
  }
  const items=saved[2].snapshot.generated.sets[0].items
  expect(items).toHaveLength(52)
  expect(answerKey(saved[2].snapshot.generated.sets[0]).map(item=>item.number)).toEqual(Array.from({length:15},(_,index)=>index+1))
  const reviewCount=items.filter(item=>item.question.textbookTask?.kind==='review-mcq').length
  if(structured) expect(reviewCount).toBe(13)
  else expect([12,13]).toContain(reviewCount)
  const first=saved[0]
  const original=first.snapshot.generated.sets[0].items[0]
  const {questions:alternatives}=await write<{questions:Question[]}>(request,'replacements',{paper:first.id,slot:1},200)
  expect(alternatives.length).toBeGreaterThan(0)
  expect(alternatives.every(item=>item.equivalent!==original.question.equivalent)).toBe(true)
  const checkAlternative=eligibilityFor(first.snapshot.generated.request,mathematicsSyllabus,mathematicsCatalogue)
  expect(alternatives.every(item=>checkAlternative(item)==='eligible')).toBe(true)
  const locked=Object.fromEntries(first.snapshot.generated.sets[0].items.slice(1).map(item=>[item.number,item.question.id]))
  const {meta,generated}=first.snapshot
  const replaced=await write<SavedPaper>(request,'generate',{meta,previous:{id:first.id,revision:first.revision},
    replacementSlot:1,request:{...generated.request,locked:{...locked,1:alternatives[0].id}}})
  expect(replaced.snapshot.generated.sets[0].items[0].question.id).toBe(alternatives[0].id)
  const automatic=await write<SavedPaper>(request,'generate',{meta,previous:{id:first.id,revision:replaced.revision},
    replacementSlot:1,request:{...generated.request,locked}})
  expect(automatic.snapshot.generated.sets[0].items[0].question.id).not.toBe(alternatives[0].id)
  expect(automatic.snapshot.generated.sets[0].items.slice(1).map(item=>item.question.id)).toEqual(Object.values(locked))
  const anonymous=await browser.newContext({baseURL:origin})
  expect((await anonymous.request.get(path+'papers/'+first.id)).status()).toBe(401)
  await anonymous.close()
  await page.goto('/portal/assessment')
  await page.getByRole('button',{name:'Saved papers',exact:true}).click()
  for(const [index,marks] of [25,30,75].entries()) {
    const paper=index===0?automatic:saved[index]
    if(structured) writeFileSync(output+'/private-math-'+marks+'.json',JSON.stringify(paper.snapshot),{mode:0o600})
    await page.locator('.assessment-history').filter({hasText:saved[index].snapshot.meta.title}).getByRole('button',{name:'Open paper'}).click()
    await expect(page.getByText(/^A4 pages/u)).toBeVisible()
    await expect(page.locator('.assessment-sheet').first()).not.toContainText(/Private textbook review|Notice 1266 pairing|Reviewed syllabus status/iu)
    for(const [button,extension] of [['Download PDF','pdf'],['Download DOCX','docx']]) {
      const download=page.waitForEvent('download',{timeout:45_000})
      await page.getByRole('button',{name:button,exact:true}).click()
      await (await download).saveAs(output+'/private-math-'+marks+'.'+extension)
    }
    if(structured) {
      const word=unzipSync(new Uint8Array(readFileSync(output+'/private-math-'+marks+'.docx')))
      const document=strFromU8(word['word/document.xml'])
      expect(/<m:oMath>/u.test(document)).toBe(true)
      expect(document).not.toContain('<w:br w:type="page"/>')
      const diagramCount=paper.snapshot.generated.sets[0].items.flatMap(item=>item.question.body)
        .filter(block=>block.format==='source-crop'||block.format==='diagram').length
      expect(Object.keys(word).filter(name=>name.startsWith('word/media/'))).toHaveLength(diagramCount+1)
    }
  }
  await page.getByLabel('MCQ answer key',{exact:true}).check()
  const keyDownload=page.waitForEvent('download')
  await page.getByRole('button',{name:'Download DOCX',exact:true}).click()
  const keyFile=output+'/private-math-75-mcq-key.docx'
  await (await keyDownload).saveAs(keyFile)
  const keyDocument=strFromU8(unzipSync(new Uint8Array(readFileSync(keyFile)))['word/document.xml'])
  expect(keyDocument).toContain('MCQ answer key')
  expect(keyDocument).not.toContain('<m:oMath>')
  if(structured) {
    const matrix=questions.find(q=>q.type==='mcq'&&q.refs[0].chapter==='unit-3'&&JSON.stringify(q.body).includes('"matrix"'))!
    const draft=await write<SavedPaper>(request,'generate',{meta:{...first.snapshot.meta,title:'Matrix spacing · 30 marks'},
      request:{scope:grade,coverage:[{chapter:'unit-3'},{chapter:'unit-4'}],pattern:custom(30),seed:'matrix-spacing',
        locked:{1:matrix.id,9:'math-src-4-e1-q8-p1'}}})
    await page.reload()
    await page.getByRole('button',{name:'Saved papers',exact:true}).click()
    await page.locator('.assessment-history').filter({hasText:draft.snapshot.meta.title}).getByRole('button',{name:'Open paper'}).click()
    await expect(page.getByText(/^A4 pages/u)).toBeVisible()
    const matrixCell=page.locator('.assessment-sheet mtd').first()
    expect(await matrixCell.evaluate(cell=>parseFloat(getComputedStyle(cell).paddingInlineStart))).toBeGreaterThan(1)
    expect(await matrixCell.evaluate(cell=>cell.getBoundingClientRect().width-cell.firstElementChild!.getBoundingClientRect().width)).toBeGreaterThan(1)
    for(const ext of ['pdf','docx']) {
      const download=page.waitForEvent('download')
      await page.getByRole('button',{name:'Download '+ext.toUpperCase()}).click()
      await (await download).saveAs(output+'/matrix-spacing-30.'+ext)
    }
    const doc=strFromU8(unzipSync(readFileSync(output+'/matrix-spacing-30.docx'))['word/document.xml'])
    expect(doc).toContain('<m:cGp m:val="145"/>')
    expect(doc).toContain('<w:br/>')
  }
})

test('private language imports produce exact board and chapter papers',async({page,context,browser})=>{
  const directory=process.env.ACADEMY_LANGUAGE_REVIEW_DIR
  const output=process.env.ACADEMY_ASSESSMENT_ARTIFACTS
  test.skip(!directory||!output,'Private language source banks require external fixtures.')
  test.setTimeout(190_000)
  setupFixtures()
  await context.addCookies([session("role='owner'",'language-review')])
  const request=page.request
  const family=await browser.newContext({baseURL:origin})
  await family.addCookies([session("id='demo-guardian-1'",'language-guardian')])
  expect((await family.request.get(path+'papers')).status()).toBe(403)
  await page.goto('/portal/assessment')
  const saved=page.getByRole('button',{name:'Saved papers',exact:true})
  const curriculum=page.getByRole('button',{name:'Curriculum and imports',exact:true})
  const data=await (await request.get(path+'catalogue')).json() as {subjects:{id:string;name:string;class_id:string}[]}
  for(const [name,book,chapter,count,objective] of [
    ['english',englishCatalogue,1,942,19],
    ['urdu',urduCatalogue,15,477,15],
  ] as const) {
    const root=directory+'/'+name
    const files=readdirSync(root).filter(file=>file.startsWith(name+'-review-')).sort().map(file=>root+'/'+file)
    const sample=JSON.parse(readFileSync(files[0],'utf8')) as {questions:Question[]}
    const first=sample.questions[0]
    await write(request,'import',{apply:false,data:{schemaVersion:1,questions:[{...first,languageSource:{...first.languageSource,localReview:undefined}}]}},422)
    const conflict=await write<{conflicts:string[]}>(request,'import',{apply:false,data:{schemaVersion:1,questions:[first,first]}},422)
    expect(conflict).toHaveProperty('error')
    await curriculum.click()
    await page.getByLabel('Versioned JSON dataset').setInputFiles(files)
    await page.getByRole('button',{name:'Validate import',exact:true}).click()
    await expect(page.getByText('Dry run complete · Entries '+count+' · Identical 0')).toBeVisible()
    await page.getByRole('button',{name:'Apply reviewed import',exact:true}).click()
    await expect(page.getByText('Import applied · Entries '+count+' · Identical 0')).toBeVisible()
    const lookedUp=await write<{identical:number}>(request,'import',{apply:false,data:{schemaVersion:1,questions:[first]}},200)
    expect(lookedUp.identical).toBe(1)
    const subjectId=data.subjects.find(item=>item.class_id==='grade-10'&&item.name.toLowerCase()===name)!.id
    const rules=pectaaSyllabuses.find(entry=>entry.value.scope.catalogue===book.id)!.value
    const meta={title:name+' chapter test',classId:'grade-10',subjectId}
    const daily:Pattern={kind:'custom',title:'Chapter test',duration:40,sections:[
      {title:name==='urdu'?'سوال ۱ · مختصر جواب':'Q1 · Short answers',instructions:'',groups:[{count:2,attempt:2,types:['short'],marks:2,chapters:[]}]},
    ]}
    const requestBase={scope:scope2027(book),coverage:[{chapter:'unit-'+chapter}],seed:'chapter-'+name,pattern:daily}
    const chapterTest=await write<SavedPaper>(request,'generate',{meta,request:requestBase})
    expect(chapterTest.snapshot.generated.sets[0].items.every(item=>item.question.refs[0].chapter==='unit-'+chapter)).toBe(true)
    const alternatives=await write<{questions:Question[]}>(request,'replacements',{paper:chapterTest.id,slot:1},200)
    expect(alternatives.questions.length).toBeGreaterThan(0)
    expect(alternatives.questions.every(item=>item.refs[0].chapter==='unit-'+chapter)).toBe(true)
    if(name==='urdu') {
      const summary={...daily,sections:[{...daily.sections[0],groups:[{count:1,attempt:1,types:['prose'],marks:5,skills:['summary'],chapters:[]}]}]}
      await write(request,'generate',{meta,request:{...requestBase,pattern:summary}},422)
      await write(request,'generate',{meta:{...meta,instructions:'مرکزی خیال لکھیں۔'},request:requestBase},422)
    }
    const board=await write<SavedPaper>(request,'generate',{meta:{...meta,title:name+' full board'},patternId:'pectaa-1266-'+name+'-board',
      request:{scope:scope2027(book),coverage:rules.rules.filter(rule=>rule.effect==='include').map(rule=>rule.ref),seed:'official-'+name}})
    const items=board.snapshot.generated.sets[0].items
    expect(board.snapshot.generated.total).toBe(75)
    expect(board.snapshot.privateLanguageReview).toBe(true)
    expect(answerKey(board.snapshot.generated.sets[0])).toHaveLength(objective)
    expect(items.every(item=>item.question.languageSource?.kind!=='reading')).toBe(true)
    if(name==='urdu') {
      expect(Object.fromEntries(Object.entries(Object.groupBy(items.slice(0,15),item=>item.question.skills![0]))
        .map(([skill,rows])=>[skill,rows?.length??0]))).toEqual({prose:7,nazm:2,ghazal:1,
        'parts-of-speech':2,'double-meaning':1,pronunciation:1,'simile-metaphor':1})
      expect(new Set(items.filter(item=>item.section===1&&item.group===0).map(item=>item.question.refs[0].chapter)).size).toBe(4)
      const passage=items.find(item=>item.question.type==='comprehension')?.question.body[0]
      expect(passage?.format==='passage'&&passage.questions.length).toBe(5)
    } else {
      expect(Object.values(Object.groupBy(items.slice(0,19),item=>item.question.skills![0])).map(rows=>rows?.length??0)).toEqual([5,4,5,5])
    }
    await page.reload()
    await saved.click()
    for(const [key,paper] of [['daily',chapterTest],['board',board]] as const) {
      await page.locator('.assessment-history').filter({hasText:paper.snapshot.meta.title}).getByRole('button',{name:'Open paper'}).click()
      await expect(page.getByText(/^A4 pages/u)).toBeVisible()
      const sheet=page.locator('.assessment-sheet')
      await expect(sheet.first()).toHaveAttribute('dir',name==='urdu'?'rtl':'ltr')
      if(name==='urdu'&&key==='board') await expect(sheet.locator('u')).toHaveCount(6)
      for(const ext of ['pdf','docx']) {
        const download=page.waitForEvent('download')
        await page.getByRole('button',{name:'Download '+ext.toUpperCase(),exact:true}).click()
        const file=output+'/'+name+'-'+key+'.'+ext
        await (await download).saveAs(file)
        if(ext==='docx'&&name==='urdu'&&key==='board') {
          const word=strFromU8(unzipSync(readFileSync(file))['word/document.xml'])
          expect(word).toContain('<w:bidi/>')
          expect(word.match(/<w:u w:val="single"\/>/gu)).toHaveLength(6)
        }
      }
    }
    expect((await family.request.get(path+'papers/'+board.id)).status()).toBe(403)
  }
  await family.close()
})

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
  await page.getByText('Advanced',{exact:true}).click()
  await page.getByRole('combobox',{name:'Curriculum',exact:true}).selectOption('mathematics-ssc2-practice')
  await page.getByLabel('Test title',{exact:true}).fill('Mathematics · English practice')
  await page.getByRole('button',{name:'Select all',exact:true}).click()
  await page.getByRole('button',{name:'Next · Pattern',exact:true}).click()
  await page.getByRole('button',{name:'Generate paper',exact:true}).click()
  await page.getByRole('button',{name:'Next · Preview and export',exact:true}).click()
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
    const specimenPattern:Pattern=name==='urdu-ur'?{kind:'custom',title:'معروضی مشق',duration:25,
      sections:[{title:'معروضی سوالات',instructions:'',groups:[{types:['mcq'],count:12,attempt:12,marks:1,chapters:[]}]}]}:
      generated.snapshot.generated.request.pattern
    const sample=await write<SavedPaper>(request,'generate',{meta:{...generated.snapshot.meta,subjectId:subject,title},
      request:{...generated.snapshot.generated.request,pattern:specimenPattern,coverage:chapters,locked:name==='math-ur'?{1:'mathematics-1-0-0-ur'}:{},scope:{...generated.snapshot.generated.request.scope,catalogue,medium:variant}}})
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
  expect(await (await owner.get(path+query+'en')).json()).toMatchObject({questions:[]})
  const {subjects}=await (await owner.get(path+'catalogue')).json() as {subjects:{id:string;name:string;class_id:string}[]}
  const editions=[
    {book:englishCatalogue,slug:'pectaa-english-en',title:'2027 English · Original practice',marks:75,patternId:'pectaa-english-original-practice'},
  ]
  await page.goto('/portal/assessment')
  await expect(page.getByRole('heading',{name:'Test Generator',exact:true})).toBeVisible()
  await page.getByRole('combobox',{name:'Class',exact:true}).selectOption('grade-10')
  await page.getByRole('combobox',{name:'Subject',exact:true}).selectOption('demo-math')
  await page.getByText('Advanced',{exact:true}).click()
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

test('Owner verifies the Mathematics textbook hold, replacements and board layout',async({page,context,browser})=>{
  test.setTimeout(260_000)
  setupFixtures()
  await context.addCookies([session("role='owner'",'owner-release')])
  const shortPattern=await write<{id:string}>(page.request,'pattern',{value:{
    kind:'custom',title:'Short circle review',duration:10,sections:[{title:'Circle review',instructions:'',groups:[
      {types:['mcq'],attempt:1,count:1,marks:1,chapters:[]},{types:['short'],attempt:1,count:1,marks:2,chapters:[]},
    ]}],
  }})
  const artifacts=process.env.ACADEMY_ASSESSMENT_ARTIFACTS??'test-results/assessment'
  mkdirSync(artifacts,{recursive:true})
  await page.goto('/portal/assessment')
  await expect(page.getByRole('combobox',{name:'Class',exact:true})).toHaveValue('grade-10')
  const subject=page.getByRole('combobox',{name:'Subject',exact:true})
  const pattern=page.getByRole('combobox',{name:'Paper pattern',exact:true})
  const layout=page.getByRole('combobox',{name:'Print layout',exact:true})
  const spacing=page.getByRole('combobox',{name:'Paper formatting',exact:true})
  const mode=page.getByRole('combobox',{name:'Syllabus mode',exact:true})
  const next=()=>page.getByRole('button',{name:'Next · Pattern',exact:true}).click()
  const preview=()=>page.getByRole('button',{name:'Next · Preview and export',exact:true}).click()
  const setup=()=>page.getByRole('button',{name:'Close preview',exact:true}).click()
  const choose=(name:RegExp)=>page.getByRole('checkbox',{name}).check()
  const selectAll=()=>page.getByRole('button',{name:'Select all',exact:true}).click()
  const title=(value:string)=>page.getByLabel('Test title',{exact:true}).fill(value)
  const paperResponse=()=>page.waitForResponse(result=>result.url().endsWith(path+'generate')&&result.request().method()==='POST')
  const passed=async(response:Awaited<ReturnType<typeof paperResponse>>)=>{
    expect(response.status(),await response.text()).toBe(201)
    return response.json() as Promise<SavedPaper>
  }
  const generatePaper=async()=>{
    const response=paperResponse()
    await page.getByRole('button',{name:'Generate paper',exact:true}).click()
    const saved=await passed(await response)
    await expect(page.getByRole('heading',{name:'Review questions',exact:true})).toBeVisible()
    return saved
  }
  const exportPaper=async(file:string,stem?:string)=>{
    let word=''
    await expect(page.getByText(/^A4 pages/u)).toBeVisible()
    for(const ext of ['pdf','docx'] as const) {
      const download=page.waitForEvent('download',{timeout:30_000})
      await page.getByRole('button',{name:'Download '+ext.toUpperCase(),exact:true}).click()
      const output=artifacts+'/'+file+'.'+ext
      const result=await download
      if(stem) expect(result.suggestedFilename()).toBe(stem+'.'+ext)
      await result.saveAs(output)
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
  await expect(mode).toHaveValue('smart')
  const mathScope=scope2027(mathematicsCatalogue)
  const mathTemplate=pectaaPatterns.find(row=>row.id==='pectaa-mathematics-daily')!.value
  const request=page.request
  const result=await write<{counts:{eligible:number};issue:string}>(request,'eligibility',{
    scope:mathScope,coverage:[{chapter:'unit-2'},{chapter:'unit-3'}],pattern:mathTemplate,seed:'empty-math',
  },200)
  expect(result.counts.eligible).toBe(0)
  expect(result.issue).toContain('No approved textbook questions')
  await write(request,'generate',{meta:{title:'Rights hold',classId:'grade-10',subjectId:'demo-math'},
    request:{scope:mathScope,coverage:[{chapter:'unit-2'}],pattern:mathTemplate,seed:'empty-math'}},422)
  const fixtures=mathFormattingFixtures()
  // Local formatting/replacement fixtures deliberately stand apart from the empty publisher-authorized bank.
  const missingGrant=structuredClone(fixtures.find(item=>item.provenance==='textbook')!)
  missingGrant.evidence!.document=undefined
  await write(request,'import',{data:{schemaVersion:1,questions:[missingGrant]},apply:true},422)
  const book=englishCatalogue.textbooks![0]
  const privateLanguage={id:'test-local-language',equivalent:'test-local-language',revision:1,medium:'en',catalogue:englishCatalogue.id,
    type:'short',marks:2,difficulty:'easy',refs:[{chapter:'unit-1'}],provenance:'textbook',reuse:'private',verification:'reviewed',
    body:[{format:'text',text:'Fictional private review boundary.',lang:'en'}],
    evidence:{source:book.source,page:'Fictional fixture only'},
    alignment:{curriculumVersion:englishCatalogue.curriculumVersion,edition:book.id,textbook:book.source,pages:'Fictional fixture',reviewed:'2027-01-01'},
    languageSource:{id:'test-local-language',kind:'exercise',localReview:true}}
  const rejected=await write<{error:{message:string}}>(request,'import',{data:{schemaVersion:1,questions:[privateLanguage]},apply:false},422)
  expect(rejected.error.message).toContain('authorized local Owner workspace')
  for(let start=0;start<fixtures.length;start+=30) {
    await write(request,'import',{data:{schemaVersion:1,questions:fixtures.slice(start,start+30)},apply:true},200)
  }
  await title('FORMAT SPECIMEN · Mathematics 25 marks')
  await choose(/^2\. Quadratic Equations/u)
  await choose(/^3\. Matrices/u)
  await page.setViewportSize({width:390,height:850})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await expect(page.locator('#assessment-setup')).toHaveCSS('padding','16px')
  const nextButton=page.getByRole('navigation',{name:'Assessment wizard navigation'}).getByRole('button',{name:'Next · Pattern'})
  await expect(nextButton).toBeInViewport()
  expect((await nextButton.boundingBox())?.height).toBeGreaterThanOrEqual(44)
  await page.screenshot({path:artifacts+'/math-wizard-mobile.png'})
  await nextButton.click()
  await expect(page.getByRole('heading',{name:'Pattern',exact:true})).toBeFocused()
  await expect(page.getByRole('heading',{name:'Pattern',exact:true})).toBeInViewport()
  await page.setViewportSize({width:1440,height:1000})
  await expect(page.getByRole('heading',{name:'Paper pattern',exact:true}).locator('../..').locator('.assessment-step-body')).toHaveCSS('padding','20px')
  await page.locator('.assessment-category > summary').nth(1).click()
  await page.getByRole('spinbutton',{name:'Given questions',exact:true}).fill('7')
  await page.getByRole('spinbutton',{name:'Attempted questions',exact:true}).fill('6')
  await page.getByRole('button',{name:'Check eligible pool',exact:true}).click()
  await expect(page.getByText(/eligible:\s*\d+/u)).toBeVisible()
  await page.screenshot({path:artifacts+'/wizard-pattern.png',fullPage:true})
  const daily=await generatePaper()
  expect(daily.snapshot.generated.total).toBe(25)
  expect(daily.snapshot.generated.request.pattern.sections[1].groups[0]).toMatchObject({count:7,attempt:6})
  const review=page.getByRole('region',{name:'Review questions',exact:true})
  const reviewHeading=review.getByRole('heading',{name:'Review questions',exact:true})
  const reviewPages=review.getByRole('navigation',{name:'Question pages'})
  const firstQuestion=review.locator('article').first()
  await expect(firstQuestion.locator('.assessment-question-content + small')).toContainText(/Chapter /u)
  await expect(firstQuestion.locator('.assessment-question-content li')).toHaveCount(4)
  await expect(firstQuestion.locator('.assessment-question-content li > span')).toHaveText(['A.','B.','C.','D.'])
  await expect(review.locator('article + nav')).toHaveCount(1)
  await reviewPages.getByRole('button',{name:'Next',exact:true}).click()
  await expect(reviewPages).toContainText('Page 2 /')
  await expect(reviewHeading).toBeFocused()
  await expect(firstQuestion.locator('strong').first()).toHaveText('9.')
  await reviewPages.getByRole('button',{name:'Previous',exact:true}).click()
  await expect(reviewHeading).toBeInViewport()
  await page.getByRole('checkbox',{name:'Lock question',exact:true}).nth(1).check()
  const automatic=paperResponse()
  await page.getByRole('button',{name:'Auto Replace',exact:true}).first().click()
  const replaced=await passed(await automatic)
  expect(replaced.id).toBe(daily.id)
  expect(replaced.snapshot.generated.sets[0].items[0].question.id).not.toBe(daily.snapshot.generated.sets[0].items[0].question.id)
  expect(replaced.snapshot.generated.sets[0].items[1]).toEqual(daily.snapshot.generated.sets[0].items[1])
  await page.getByRole('button',{name:'Choose manually',exact:true}).first().click()
  const picker=page.getByRole('dialog',{name:/Choose manually/u})
  await expect(picker.getByRole('button',{name:'Close',exact:true})).toBeFocused()
  await page.setViewportSize({width:390,height:780})
  const dialogBounds=await picker.boundingBox()
  expect(dialogBounds?.x).toBeGreaterThan(0)
  expect((dialogBounds?.x??0)+(dialogBounds?.width??0)).toBeLessThan(390)
  await page.keyboard.press('Escape')
  await page.setViewportSize({width:1440,height:1000})
  await expect(picker).toHaveCount(0)
  await expect(page.getByRole('button',{name:'Choose manually',exact:true}).first()).toBeFocused()
  await page.getByRole('button',{name:'Choose manually',exact:true}).first().click()
  const chapters=picker.getByRole('combobox',{name:'Chapter',exact:true})
  await expect(chapters.locator('option').nth(1)).toBeAttached()
  const manualOptions=await chapters.locator('option').evaluateAll(items=>items.map(item=>(item as HTMLOptionElement).value).filter(Boolean))
  await chapters.selectOption(manualOptions[0])
  const exercise=picker.getByRole('combobox',{name:'Example, exercise or review',exact:true})
  await expect(exercise).toBeVisible()
  const exercises=await exercise.locator('option').evaluateAll(items=>items.map(item=>(item as HTMLOptionElement).value).filter(Boolean))
  await exercise.selectOption(exercises.find(value=>value.startsWith('review-'))!)
  const question=picker.getByRole('combobox',{name:'Question number',exact:true})
  await question.selectOption('q-1')
  const part=picker.getByRole('combobox',{name:'Subpart',exact:true})
  await expect(part).toBeVisible()
  const parts=await part.locator('option').evaluateAll(items=>items.map(item=>(item as HTMLOptionElement).value).filter(Boolean))
  await part.selectOption(parts[0])
  await expect(picker.locator('.assessment-question-content li')).toHaveCount(4)
  await page.screenshot({path:artifacts+'/math-wizard-manual.png'})
  const manual=paperResponse()
  await picker.getByRole('button',{name:'Choose question',exact:true}).first().click()
  expect((await passed(await manual)).revision).toBeGreaterThan(replaced.revision)
  await page.screenshot({path:artifacts+'/wizard-questions.png',fullPage:true})
  await preview()
  await expect(spacing).toHaveValue('1.3')
  for(const value of ['1.1','1.3','1.8','1.5']) {
    const formatted=page.waitForResponse(result=>result.url().endsWith(path+'format')&&result.request().method()==='POST')
    await spacing.selectOption(value)
    expect((await formatted).status()).toBe(200)
    await expect(page.locator('.assessment-sheet').first()).toHaveCSS('line-height',String(Number((13*Number(value)).toFixed(1)))+'px')
    await expect(page.getByText(/^A4 pages/u)).toBeVisible()
  }
  await page.getByRole('navigation',{name:'Assessment wizard navigation'}).getByRole('button',{name:'Back',exact:true}).click()
  await preview()
  await expect(spacing).toHaveValue('1.5')
  await page.getByRole('button',{name:'Saved papers',exact:true}).click()
  await page.locator('.assessment-history').filter({hasText:'Mathematics 25 marks'}).filter({has:page.getByRole('button',{name:'Open paper'})}).getByRole('button',{name:'Open paper'}).click()
  await expect(spacing).toHaveValue('1.5')
  await page.getByRole('button',{name:'Generate',exact:true}).click()
  const dailyStem='FORMAT_SPECIMEN_·_Mathematics_25_marks_25_Marks'
  await exportPaper('math-format-25',dailyStem)
  expect(strFromU8(unzipSync(readFileSync(artifacts+'/math-format-25.docx'))['word/styles.xml'])).toContain('w:line="360" w:lineRule="auto"')
  await page.screenshot({path:artifacts+'/wizard-preview.png',fullPage:true})
  await page.getByLabel('MCQ answer key',{exact:true}).check()
  expect(await exportPaper('math-format-key',dailyStem+'_MCQ_Answer_Key')).toContain('MCQ answer key')
  await page.getByRole('button',{name:'Save Test',exact:true}).click()
  await expect(page.getByRole('button',{name:'Schedule physical test',exact:true})).toBeVisible()
  await setup()

  await title('Maths 1')
  await next()
  await page.locator('.assessment-category > summary').first().click()
  await page.getByRole('spinbutton',{name:'Given questions',exact:true}).fill('8')
  const longCategory=page.locator('.assessment-category').nth(2)
  await longCategory.locator('summary').first().click()
  await longCategory.getByRole('spinbutton',{name:'Marks per question',exact:true}).fill('5')
  const custom=await generatePaper()
  expect(custom.snapshot.generated.total).toBe(30)
  expect(custom.snapshot.generated.request.pattern.sections[1].groups[0]).toMatchObject({count:7,attempt:6})
  const fullBookDraft=await write<SavedPaper>(page.request,'generate',{meta:custom.snapshot.meta,
    request:{...custom.snapshot.generated.request,syllabus:undefined,fullBookPractice:true}},201)
  const forEdit=fullBookDraft.snapshot.generated.sets[0].items.find(item=>item.question.type!=='mcq'&&
    item.question.body.length===1&&item.question.body[0].format==='text')!
  const blockedEdit=await write<{error:{message:string}}>(page.request,'edit',{id:fullBookDraft.id,revision:fullBookDraft.revision,
    title:fullBookDraft.snapshot.meta.title,instructions:'',showStudentFields:true,edits:{['A-'+forEdit.number]:'Changed stem'}},422)
  expect(blockedEdit.error.message).toContain('preserve their reviewed wording')
  await preview()
  await exportPaper('math-format-30','Maths_1_30_Marks')
  await setup()

  await title('FORMAT SPECIMEN · 75-mark Mathematics pairing')
  await selectAll()
  await next()
  await pattern.selectOption('pectaa-1266-maths-board-em')
  const board=await generatePaper()
  expect(board.snapshot.generated.total).toBe(75)
  expect(board.snapshot.generated.sets[0].items).toHaveLength(52)
  expect(board.snapshot.generated.sets[0].items.filter(item=>item.question.textbookTask?.kind==='review-mcq')).toHaveLength(13)
  expect(board.snapshot.generated.sets[0].items.filter(item=>item.question.textbookTask?.kind==='conceptual-mcq')).toHaveLength(2)
  await write(page.request,'generate',{meta:board.snapshot.meta,patternId:'pectaa-1266-maths-board-em',
    request:{...board.snapshot.generated.request,syllabus:undefined,fullBookPractice:true}},422)
  await preview()
  await expect(page.locator('.assessment-sheet').first()).toContainText('2½ Hours')
  await expect(page.locator('.assessment-sheet').first()).not.toContainText(/Private textbook review|Notice 1266 pairing|Reviewed syllabus status/iu)
  const partTwo=page.locator('.assessment-sheet h3').filter({hasText:/^Part II$/u})
  await expect(partTwo).toBeVisible()
  expect(await partTwo.evaluate(heading=>heading.getBoundingClientRect().bottom<=heading.nextElementSibling!.getBoundingClientRect().top)).toBe(true)
  const boardWord=await exportPaper('math-format-75','FORMAT_SPECIMEN_·_75-mark_Mathematics_pairing_75_Marks')
  expect(boardWord).toContain('2½ Hours')
  expect(boardWord).not.toMatch(/Private textbook review|Notice 1266 pairing|Reviewed syllabus status/iu)
  const normalPages=await page.locator('.assessment-sheet').count()
  await expect(page.locator('.assessment-sheet').first().locator('[data-question-type]:not([data-question-type="mcq"])')).toHaveCount(0)
  await spacing.selectOption('1.8')
  await expect(spacing).toBeEnabled()
  await expect(page.getByText(/^A4 pages/u)).toBeVisible()
  await expect(page.locator('.assessment-sheet').first()).toHaveCSS('line-height','23.4px')
  expect(await page.locator('.assessment-sheet').count()).toBeGreaterThanOrEqual(normalPages)
  await spacing.selectOption('1.3')
  await expect(spacing).toBeEnabled()
  await layout.selectOption('two')
  await expect(page.getByText('Choose an A4 layout with separate objective and subjective pages.',{exact:true})).toBeVisible()
  await layout.selectOption('compact')
  await setup()

  await title('FORMAT SPECIMEN · circle review for two copies')
  await page.getByRole('button',{name:'Clear all',exact:true}).click()
  await choose(/^8\. Chords/u)
  await next()
  await pattern.selectOption(shortPattern.id)
  expect((await generatePaper()).snapshot.generated.total).toBe(3)
  await preview()
  await layout.selectOption('two')
  const two=await exportPaper('math-format-two-copy','FORMAT_SPECIMEN_·_circle_review_for_two_copies_3_Marks_Two_Copies')
  expect(two).toContain('w:insideH w:val="dashed"')
  expect(two.match(/circle review for two copies/gu)).toHaveLength(2)
  await page.evaluate(()=>{window.print=()=>{
    document.documentElement.dataset.printed=document.title
    document.documentElement.dataset.printedSpacing=(document.querySelector('#assessment-print-host .assessment-sheet') as HTMLElement).style.lineHeight
  }})
  await page.getByRole('button',{name:'Print',exact:true}).click()
  await expect(page.locator('html')).toHaveAttribute('data-printed','FORMAT SPECIMEN · circle review for two copies')
  await expect(page.locator('html')).toHaveAttribute('data-printed-spacing','1.3')
  const printed=await page.pdf({path:artifacts+'/math-format-print.pdf',preferCSSPageSize:true})
  expect(printed.subarray(0,5).toString()).toBe('%PDF-')
  await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')))
  await expect(page.locator('#assessment-print-host')).toHaveCount(0)
  await layout.selectOption('compact')
  await setup()

  for(const [subjectId,heading,code] of [
    ['demo-eng','English · 15-mark practice','english'],
    ['assessment-urdu','اردو · ۱۵ نمبروں کی مشق','urdu'],
  ]) {
    await subject.selectOption(subjectId)
    await title(heading)
    if(code==='urdu') {
      await expect(page.getByRole('checkbox',{name:/اولڈ ایج ہوم|وغیرہ/u})).toHaveCount(0)
      await mode.selectOption('full')
      await expect(page.getByRole('checkbox',{name:/اولڈ ایج ہوم/u})).toBeVisible()
      await selectAll()
      await expect(page.getByRole('button',{name:'Next · Pattern',exact:true})).toBeDisabled()
      await page.getByRole('checkbox',{name:/I confirm this practice paper/u}).check()
      await next()
      await expect(pattern.locator('option[value="pectaa-1266-maths-board-em"]')).toHaveCount(0)
      await expect(pattern.locator('option[value="pectaa-1266-urdu-board"]')).toHaveCount(0)
      await page.getByRole('button',{name:'Setup',exact:true}).click()
      await mode.selectOption('smart')
      await selectAll()
      await next()
      await expect(pattern.locator('option[value="pectaa-1266-urdu-board"]')).toHaveCount(1)
      break
    }
    await selectAll()
    await next()
    const dailyPractice=await generatePaper()
    expect(dailyPractice.snapshot.generated.total).toBe(15)
    expect(dailyPractice.snapshot.generated.sets[0].items.some(item=>item.question.type==='poetry')).toBe(false)
    await preview()
    await exportPaper('uat-'+code+'-30')
    if(code==='english') {
      await page.getByRole('button',{name:'Pattern',exact:true}).click()
      const firstCategory=page.locator('.assessment-category').first()
      await firstCategory.locator('summary').first().click()
      await firstCategory.getByRole('button',{name:'Disable category',exact:true}).click()
      await page.getByRole('combobox',{name:'Additional category',exact:true}).selectOption('poetry:5:summary')
      await page.getByRole('button',{name:'Add category',exact:true}).click()
      const summary=await generatePaper()
      expect(summary.snapshot.generated.total).toBe(15)
      expect(summary.snapshot.generated.sets[0].items.some(item=>item.question.type==='poetry')).toBe(true)
      await preview()
      await exportPaper('uat-english-30-summary')
    }
    await setup()
    await title(code==='english'?'English · 75-mark practice':'اردو · ۷۵ نمبروں کی مشق')
    await next()
    await pattern.selectOption('pectaa-'+code+'-original-practice')
    const language=await generatePaper()
    expect(language.snapshot.generated.total).toBe(75)
    expect(language.snapshot.generated.syllabus?.revision).toBe('1266')
    await preview()
    await exportPaper('uat-'+code+'-75')
    await setup()
  }

  await page.request.post(path+'replacements',{data:{paper:daily.id,slot:1},headers:{Origin:origin}}).then(result=>expect(result.status()).toBe(422))
  const anonymous=await browser.newContext({baseURL:origin})
  const response=await anonymous.request.post(path+'replacements',{data:{paper:daily.id,slot:1},headers:{Origin:origin}})
  expect(response.status()).toBe(401)
  await anonymous.close()
})

test('fictional language banks support 50-mark custom papers and readable Urdu exports',async({page,context})=>{
  test.setTimeout(120_000)
  setupFixtures()
  await context.addCookies([session("role='owner'",'language-custom-fixture')])
  const request=page.request
  const {subjects}=await (await request.get(path+'catalogue')).json() as {subjects:{id:string;name:string;class_id:string}[]}
  const csp:string[]=[]
  page.on('console',message=>{
    if(/violates.*Content Security Policy/iu.test(message.text())) csp.push(message.text().split('violates')[1])
  })
  for(const book of [englishCatalogue,urduCatalogue]) {
    const rtl=book.subject==='urdu'
    const scope=scope2027(book)
    const companion=book.companions![0]
    const companionChapter=rtl?companionChapters.urdu:companionChapters.english
    const boardPattern=pectaaPatterns.find(entry=>entry.id==='pectaa-1266-'+book.subject+'-board')!
    const rules=pectaaSyllabuses.find(entry=>entry.value.scope.catalogue===book.id)!.value
    const coverage=rules.rules.filter(rule=>rule.effect==='include').map(rule=>rule.ref)
    const configuration=rtl?[
      ['mcq',8,8,1],['short',6,5,2],['writing',1,1,12,'essay'],['prose',2,1,5,'summary'],
      ['comprehension',1,1,8],['prose',2,1,7,'prose-explanation',undefined,'passage'],['poetry',1,1,2,'nazm'],
    ] as const:[
      ['mcq',2,2,1,'verb-form'],['mcq',2,2,1,'spelling'],['mcq',2,2,1,'meaning'],['mcq',2,2,1,'grammar'],
      ['short',6,5,2,undefined,'unit-1'],['poetry',1,1,5,'summary','unit-9'],
      ['grammar',3,3,1,'reported-speech',companionChapter,'indirect-speech'],['grammar',2,2,1,'word-pair'],
      ['translation',1,1,5,'urdu-passage',companionChapter,'urdu-to-english'],
      ['translation',2,1,5,'english-passage','unit-6','passage'],['writing',2,1,12,'essay',companionChapter],
    ] as const
    const customSections:Pattern['sections']=configuration.slice(0,rtl?6:configuration.length).map(([type,count,attempt,marks,skill,chapter])=>({
      title:skill??type,instructions:'',groups:[{types:[type],count,attempt,marks,skills:skill?[skill]:undefined,
        chapters:chapter?[chapter]:rtl?[]:coverage.filter(ref=>ref.chapter!=='unit-6').map(ref=>ref.chapter),
        sourceRange:skill==='urdu-passage'?{from:1,to:8}:undefined}],
    }))
    const pattern:Pattern={kind:'custom',title:'Fictional custom 50',duration:65,sections:customSections}
    const rows:Question[]=[]
    function add(type:string,marks:number,skills:string[],ref:Question['refs'][number],number?:number) {
      const index=rows.length
      const id='fictional-'+book.subject+'-'+index
      const lang:'en'|'ur'=scope.medium==='ur'?'ur':'en'
      const prose='سکول کی لائبریری میں بچوں نے نئی کتابیں دیکھیں۔ انہوں نے کہانی پڑھ کر اپنے دوستوں کے ساتھ اس پر بات کی۔'
      const text=(text:string)=>({format:'text' as const,lang,text})
      const body:Question['body']=type==='comprehension'?[{format:'passage',lang,text:prose.repeat(5)+' '+index,
        questions:Array.from({length:5},(_,i)=>({id:'part-'+i,text:'طلبہ نے لائبریری میں کیا کام کیا؟'}))}]:
        rtl&&type==='prose'&&skills.includes('passage')?[{format:'inline',lang,runs:[
          {format:'text',text:prose.repeat(3)+' '+index+' '},
          ...['لائبریری','کتابیں','کہانی'].map(word=>({format:'text' as const,text:word+' ',underline:true as const})),
        ]}]:rtl&&type==='poetry'?[text('باغ میں بچوں نے دیکھا ایک پھول '+index+'\nصبح کے موسم میں چمکا ایک پھول')]:
        [text(rtl?'یہ فرضی مشق ہے۔ '+index:'Fictional assessment question '+index+'.')]
      const source=ref.chapter===companionChapter?companion:book.textbooks![0]
      rows.push({id,equivalent:id,revision:1,catalogue:book.id,medium:scope.medium,refs:[ref],
        type,marks,difficulty:'medium',provenance:'textbook',verification:'reviewed',reuse:'original',skills,body,
        languageSource:{kind:type==='short'?'exercise':'textbook',id,locator:number?{number}:undefined},
        alignment:{curriculumVersion:book.curriculumVersion!,edition:source.id,textbook:source.source,pages:'Fixture',reviewed:'2026-01-01'},
        ...(type==='mcq'?{options:['A','B','C','D'].map(option=>[text(option)]),answer:0}:{}),
      })
    }
    for(const section of compilePattern(boardPattern.value).sections) for(const {group} of section) {
      group.slots?.forEach((slot,index)=>{
        const ref=slot?.refs?.[index%slot.refs.length]
        if(ref) add(group.types[0],group.marks,slot.skills??[],ref)
      })
    }
    for(const [type,count,,marks,skill,chapter,sourceSkill] of configuration) {
      for(let i=0;i<count+1;i++) {
        const ref={chapter:chapter??(rtl?'unit-3':'unit-1')}
        add(type,marks===1?1:marks+1,sourceSkill?[sourceSkill]:skill?[skill]:[],ref,skill==='urdu-passage'?[2,8][i]:undefined)
      }
    }
    if(!rtl) add('translation',8,['urdu-to-english'],{chapter:companionChapter},9)
    const quote=(value:string)=>"'"+value.replaceAll("'","''")+"'"
    execute('INSERT INTO assessment_questions(institution,id,revision,catalogue,medium,type,chapter,body,active) VALUES '+
      rows.map(row=>"('academy',"+quote(row.id)+",1,"+[row.catalogue,row.medium,row.type,row.refs[0].chapter,JSON.stringify(row)]
        .map(quote).join(',')+',1)').join(','))
    const subjectId=subjects.find(entry=>entry.class_id==='grade-10'&&entry.name.toLowerCase()===book.subject)!.id
    if(!rtl) {
      await page.goto('/portal/assessment')
      await page.getByRole('combobox',{name:'Class',exact:true}).selectOption('grade-10')
      await page.getByRole('combobox',{name:'Subject',exact:true}).selectOption(subjectId)
      await page.getByLabel('Test title',{exact:true}).fill('Category controls check')
      await page.getByRole('button',{name:'Select all',exact:true}).click()
      await page.getByRole('button',{name:'Next · Pattern',exact:true}).click()
      const additional=page.getByRole('combobox',{name:'Additional category',exact:true})
      await expect(additional.locator('option[value="mcq:1"]')).toHaveCount(0)
      const objective=page.locator('.assessment-category').filter({has:page.getByText(/^Objective \(MCQs\)/u)})
      await objective.locator('summary').first().click()
      await objective.getByRole('combobox',{name:'MCQ topic'}).selectOption('spelling')
      await page.getByRole('navigation',{name:'Assessment wizard navigation'}).getByRole('button',{name:'Back'}).click()
      await expect(page.getByLabel('Test title')).toHaveValue('Category controls check')
      await page.getByRole('button',{name:'Next · Pattern',exact:true}).click()
      await objective.locator('summary').first().click()
      await expect(objective.getByRole('combobox',{name:'MCQ topic'})).toHaveValue('spelling')
      await objective.getByRole('combobox',{name:'MCQ topic'}).selectOption('')
      await objective.getByText(/Category chapters.*Inherits Setup/u).click()
      const drugAbuse=objective.getByRole('checkbox',{name:'Drug Abuse',exact:true})
      await expect(drugAbuse).toBeChecked()
      await drugAbuse.uncheck()
      await expect(drugAbuse).not.toBeChecked()
      await objective.getByRole('button',{name:'Use Setup coverage'}).click()
      await expect(drugAbuse).toBeChecked()
      await objective.getByRole('button',{name:'Move down'}).click()
      await expect(page.locator('.assessment-category > summary').first()).toContainText('Short answers')
      await page.setViewportSize({width:390,height:780})
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
      await page.setViewportSize({width:1440,height:1000})
    }
    const title='Fictional '+book.subject+' custom 50'
    const meta={title,classId:'grade-10',subjectId}
    const input={scope,coverage,pattern,seed:'custom-language-retest'}
    const pool=await write<{shortages:unknown[];issue?:string}>(request,'eligibility',input,200)
    expect(pool.shortages).toEqual([])
    expect(pool.issue).toBeUndefined()
    const custom=await write<SavedPaper>(request,'generate',{meta,request:input})
    const generated=custom.snapshot.generated
    expect(generated.total).toBe(50)
    expect(new Set(generated.sets[0].items.map(item=>item.question.id)).size).toBe(generated.sets[0].items.length)
    const replacement=await write<{questions:Question[]}>(request,'replacements',{paper:custom.id,slot:rtl?15:17},200)
    expect(replacement.questions.length).toBeGreaterThan(0)
    const essay=pattern.sections.find(section=>section.groups[0].skills?.includes('essay'))!
    const smaller={...pattern,sections:[essay,...pattern.sections.filter(section=>section!==essay)].map(section=>({
      ...section,groups:section.groups.map(group=>group.skills?.includes('essay')?{...group,marks:2}:group),
    }))}
    const reordered=await write<SavedPaper>(request,'generate',{meta:{...meta,title:title.replace('50','40')},
      request:{...input,pattern:smaller}})
    expect(reordered.snapshot.generated.total).toBe(40)
    expect(reordered.snapshot.generated.sets[0].items[0]).toMatchObject({number:1,question:{skills:['essay']}})
    if(!rtl) {
      const items=generated.sets[0].items
      expect(items.filter(item=>item.question.refs[0].chapter==='unit-6').every(item=>item.question.skills?.includes('passage'))).toBe(true)
      const slot=items.find(item=>item.question.skills?.includes('urdu-to-english'))!
      const alternatives=await write<{questions:Question[]}>(request,'replacements',{paper:custom.id,slot:slot.number},200)
      expect(alternatives.questions.map(sourceNumber)).toEqual([sourceNumber(slot.question)===2?8:2])
      const outside=await write<{questions:Question[]}>(request,'replacements',{paper:custom.id,slot:slot.number,search:'9'},200)
      expect(outside.questions).toHaveLength(0)
      const before=Object.fromEntries(items.filter(item=>item!==slot).map(item=>[item.number,item.question.id]))
      const swapped=await write<SavedPaper>(request,'generate',{meta,previous:{id:custom.id,revision:custom.revision},
        replacementSlot:slot.number,request:{...generated.request,locked:before}})
      expect(sourceNumber(swapped.snapshot.generated.sets[0].items[slot.number-1].question)).toBe(sourceNumber(alternatives.questions[0]))
      const u2e=pattern.sections.find(section=>section.groups[0].skills?.includes('urdu-passage'))!
      const alias={...u2e,groups:[{...u2e.groups[0],skills:['urdu-to-english']}]}
      await write(request,'generate',{meta,request:{...input,pattern:{...pattern,sections:[...pattern.sections,alias]}}},422)
      const excluded={...pattern,sections:[{...u2e,groups:[{...u2e.groups[0],chapterOverride:true,chapters:[]}]}]}
      const report=await write<{shortages:{available:number}[]}>(request,'eligibility',{...input,pattern:excluded},200)
      expect(report.shortages).toMatchObject([{available:0}])
    }
    const boardTitle='Fictional '+book.subject+' board 75'
    const board=await write<SavedPaper>(request,'generate',{meta:{...meta,title:boardTitle},patternId:boardPattern.id,
      request:{scope,coverage,seed:'board-language-retest'}})
    expect(board.snapshot.generated.total).toBe(75)
    if(!rtl) {
      const items=board.snapshot.generated.sets[0].items
      const shorts=items.filter(item=>item.section===1).map(item=>item.question.refs[0].chapter)
      expect(shorts.slice(0,4).every(ref=>['unit-1','unit-2','unit-3','unit-5','review-1'].includes(ref))).toBe(true)
      expect(shorts.slice(4).every(ref=>['unit-6','unit-8','unit-9','review-2'].includes(ref))).toBe(true)
      expect(items.filter(item=>item.section===2).map(item=>item.question.refs[0].chapter)).toEqual(['unit-1','unit-8'])
    }
    await page.goto('/portal/assessment')
    await page.getByRole('button',{name:'Saved papers',exact:true}).click()
    await page.locator('.assessment-history').filter({hasText:rtl?boardTitle:title}).getByRole('button',{name:'Open paper'}).click()
    await expect(page.getByText(/^A4 pages/u)).toBeVisible()
    const sheet=page.locator('.assessment-sheet')
    await expect(sheet.first()).toHaveAttribute('dir',rtl?'rtl':'ltr')
    if(!rtl) await expect(sheet.getByText('Attempt 5 of 6',{exact:false})).toBeVisible()
    if(rtl) {
      await expect(sheet.first().locator('[data-question-type]:not([data-question-type="mcq"])')).toHaveCount(0)
      await expect(sheet.locator('u')).toHaveCount(6)
      expect(await sheet.locator('u').first().evaluate(node=>getComputedStyle(node).fontWeight)).toBe('700')
      const firstMisra=sheet.locator('[data-question-type="poetry"] [lang="ur"]').first()
      expect(await firstMisra.evaluate(first=>{
        const right=first.getBoundingClientRect()
        const left=first.nextElementSibling?.getBoundingClientRect()
        return Boolean(left&&Math.abs(right.top-left.top)<1&&right.left>=left.right)
      })).toBe(true)
    }
    const artifacts=process.env.ACADEMY_ASSESSMENT_ARTIFACTS??'test-results/assessment'
    mkdirSync(artifacts,{recursive:true})
    const expectedPages=await sheet.count()
    const specimen=rtl?'fictional-urdu-board':'fictional-english-custom'
    for(const ext of ['pdf','docx']) {
      const download=page.waitForEvent('download')
      await page.getByRole('button',{name:'Download '+ext.toUpperCase(),exact:true}).click()
      const file=artifacts+'/'+specimen+'.'+ext
      await (await download).saveAs(file)
      if(ext==='pdf') {
        const {PDFDocument}=await import('pdf-lib')
        expect((await PDFDocument.load(readFileSync(file))).getPageCount()).toBe(expectedPages)
      } else if(rtl) {
        const xml=strFromU8(unzipSync(readFileSync(file))['word/document.xml'])
        expect(xml.match(/<w:u w:val="single"\/>/gu)).toHaveLength(6)
        expect(xml).toContain('<w:bidiVisual/>')
        expect(xml).toContain('<w:rFonts w:ascii="Noto Nastaliq Urdu" w:hAnsi="Noto Nastaliq Urdu" w:eastAsia="Noto Nastaliq Urdu" w:cs="Noto Nastaliq Urdu"/>')
        expect(xml).toContain('<w:szCs w:val="24"/>')
        expect(xml).toContain('<w:rtl/><w:cs/><w:lang w:val="ur-PK" w:bidi="ur-PK"/>')
        expect(xml).toMatch(/<w:r><w:rPr><w:rFonts[^>]+Noto Nastaliq Urdu[^>]+\/><w:b\/><w:bCs\/>.*?<w:u w:val="single"\/>/u)
      }
    }
    await sheet.first().screenshot({path:artifacts+'/'+specimen+'-preview.png'})
    if(rtl) {
      await page.evaluate(()=>{window.print=()=>{document.documentElement.dataset.printed='ready'}})
      await page.getByRole('button',{name:'Print',exact:true}).click()
      await expect(page.locator('html')).toHaveAttribute('data-printed','ready')
      const printed=await page.pdf({path:artifacts+'/'+specimen+'-print.pdf',preferCSSPageSize:true})
      const {PDFDocument}=await import('pdf-lib')
      expect((await PDFDocument.load(printed)).getPageCount()).toBe(expectedPages)
      await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')))
      await page.getByRole('button',{name:'Close preview',exact:true}).click()
      await page.locator('.assessment-history').filter({hasText:title}).getByRole('button',{name:'Open paper'}).click()
      await expect(page.getByText(/^A4 pages/u)).toBeVisible()
      await expect(sheet.getByRole('heading',{name:/اقتباس کی تشریح/u})).toHaveCSS('font-family',/Noto Nastaliq Urdu/u)
      for(const ext of ['pdf','docx']) {
        const download=page.waitForEvent('download')
        await page.getByRole('button',{name:'Download '+ext.toUpperCase(),exact:true}).click()
        await (await download).saveAs(artifacts+'/fictional-urdu-custom.'+ext)
      }
    }
    expect(csp).toEqual([])
  }
})

test('replacement API deduplicates imported textbook records before counting and paging',async({context,page})=>{
  setupFixtures()
  await context.addCookies([session("role='owner'",'dedup-fixture')])
  const base=mathFormattingFixtures().find(item=>item.type==='subjective'&&item.refs[0].chapter==='unit-1')!
  const prompt={format:'text' as const,lang:'en' as const,text:'Simplify this fictional fraction.'}
  const chapter='unit-1',exercise='ex-1-2'
  const fraction:Question={...base,id:'dedup-fraction',equivalent:'dedup-fraction',refs:[{chapter,exercise,item:'q-7'}],
    body:[prompt,{format:'math',expression:{kind:'fraction',rows:[['x','2']]}}]}
  const alias:Question={...fraction,id:'dedup-legacy-copy',equivalent:'dedup-legacy-copy',
    body:[{...prompt,text:'Simplify this  fictional fraction.'},{format:'math',expression:{kind:'formula',tree:{
      kind:'row',items:[{kind:'fraction',numerator:{kind:'token',value:'x'},denominator:{kind:'token',value:'2'}}],
    }}}]}
  const part=(n:number):Question=>({...fraction,id:'dedup-part-'+n,equivalent:'dedup-part-'+n,
    refs:[{...fraction.refs[0],part:'part-'+n}]})
  const others=Array.from({length:13},(_,i):Question=>{
    const id='dedup-item-'+(i+8)
    return {...fraction,id,equivalent:id,refs:[{chapter,exercise,item:'q-'+(i+8)}],
      body:[{...prompt,text:'Fictional textbook exercise '+(i+8)}]}
  })
  const imported=[fraction,part(1),part(2),...others]
  const request=page.request
  await write(request,'import',{apply:true,data:{schemaVersion:1,questions:imported}},200)
  const warning=await write<{duplicates:string[][]}>(request,'import',{apply:true,data:{schemaVersion:1,questions:[alias]}},200)
  expect(warning.duplicates).toEqual([[fraction.id,alias.id]])
  expect(execute("SELECT count(*) AS n FROM assessment_questions WHERE id IN ('dedup-fraction','dedup-legacy-copy')")[0].results[0].n).toBe(2)

  const group={types:['short'],chapters:[],marks:2,count:1,attempt:1}
  const pattern:Pattern={title:'Identity fixture',kind:'custom',duration:15,sections:[{title:'Short',instructions:'',groups:[group]}]}
  const seed={scope:scope2027(mathematicsCatalogue),fullBookPractice:true,coverage:[{chapter,exercise}],seed:'dedup-fixture',pattern}
  const meta={title:'Replacement identity fixture',classId:'grade-10',subjectId:'demo-math'}
  const draft=await write<SavedPaper>(request,'generate',{meta,request:{...seed,locked:{1:others[0].id}}})
  const input={paper:draft.id,slot:1}
  type Result={questions:Question[];next:number|null;total:number}
  const first=await write<Result>(request,'replacements',input,200)
  const second=await write<Result>(request,'replacements',{...input,offset:first.next},200)
  expect(first.total).toBe(15)
  expect(first.questions).toHaveLength(12)
  expect(second.questions).toHaveLength(3)
  expect(second.next).toBeNull()
  const search=await write<Result>(request,'replacements',{...input,search:'simplify',ref:{chapter,exercise,item:'q-7'}},200)
  expect(search.questions.map(item=>item.id)).toEqual([fraction.id,part(1).id,part(2).id])
  const pool=await write<{counts:{eligible:number};duplicates:string[][]}>(request,'eligibility',seed,200)
  expect(pool.counts.eligible).toBe(16)
  expect(pool.duplicates).toEqual([[fraction.id,alias.id]])
  const chosen=await write<SavedPaper>(request,'generate',{meta,request:{...seed,locked:{1:alias.id}}})
  const replaced=await write<SavedPaper>(request,'generate',{meta,previous:{id:chosen.id,revision:chosen.revision},
    replacementSlot:1,request:{...seed,locked:{}}})
  expect([fraction.id,alias.id]).not.toContain(replaced.snapshot.generated.sets[0].items[0].question.id)

  const forbidden:Question={id:'held-central-idea',equivalent:'held-central-idea',catalogue:urduCatalogue.id,medium:'ur',
    difficulty:'medium',revision:1,type:'central-idea',marks:5,refs:[{chapter:'unit-3'}],body:[{...prompt,lang:'ur'}],
    provenance:'original',verification:'reviewed',reuse:'original'}
  await write(request,'import',{apply:true,data:{schemaVersion:1,questions:[forbidden]}},422)
  await write(request,'generate',{meta:{...meta,subjectId:'assessment-urdu'},
    request:{...seed,scope:scope2027(urduCatalogue),coverage:forbidden.refs,pattern:{...pattern,
      sections:[{title:'Held fixture',instructions:'',groups:[{...group,types:['central-idea']}]}]}}},422)
})

test('local language reconciliation requires approval and preserves historical revisions',async({page,context})=>{
  setupFixtures()
  await context.addCookies([session("role='owner'",'language-reconciliation')])
  const bundle=urduReleaseFixture()
  const [next]=bundle.questions
  const old={...next,id:'revision-original-id',body:[{format:'text',lang:'ur',text:'Prior fictional wording'}]}
  const archived={...old,id:'revision-archival-id',languageSource:{...old.languageSource,id:'central'}}
  const duplicate={...old,id:'revision-zzz-copy',equivalent:'revision-zzz-copy'}
  const quote=(value:string)=>"'"+value.replaceAll("'","''")+"'"
  execute("INSERT INTO assessment_questions VALUES "+[old,archived,duplicate].map(item=>
    "('academy',"+quote(item.id)+",1,"+quote(item.catalogue)+",'ur','writing',"+
    quote(item.refs[0].chapter)+","+quote(JSON.stringify(item))+",1)").join(','))
  const endpoint='language-reconciliation'
  type Review={approval:string;report:{additions:string[];updates:string[];unchanged:string[];retired:{id:string}[]}}
  await write(page.request,endpoint,{bundle,approval:'a'.repeat(43)},409)
  const dry=await write<Review>(page.request,endpoint,{bundle},200)
  expect(dry.report.updates).toEqual([next.languageSource!.id])
  expect(dry.report.additions).toHaveLength(479)
  expect(dry.report.retired).toMatchObject([{id:archived.id},{id:duplicate.id,reason:'duplicate identity'}])
  expect(execute("SELECT count(*) n FROM assessment_questions WHERE id LIKE 'revision-%' AND active=1")[0].results[0].n).toBe(3)

  await write(page.request,endpoint,{bundle,approval:dry.approval},200)
  const stored=execute("SELECT id,revision,active,body FROM assessment_questions WHERE id LIKE 'revision-%' ORDER BY id,revision")[0].results
  expect(stored.map(({id,revision,active})=>({id,revision,active}))).toEqual([
    {id:archived.id,revision:1,active:0},{id:old.id,revision:1,active:0},{id:old.id,revision:2,active:1},
    {id:duplicate.id,revision:1,active:0},
  ])
  expect(JSON.parse(String(stored[1].body))).toEqual(old)
  await write(page.request,endpoint,{bundle,approval:dry.approval},409)
  const retry=await write<Review>(page.request,endpoint,{bundle},200)
  expect(retry.report).toMatchObject({additions:[],updates:[],retired:[]})
  expect(retry.report.unchanged).toHaveLength(480)
  await write(page.request,endpoint,{bundle,approval:retry.approval},200)
  expect(execute("SELECT count(*) n FROM assessment_questions WHERE medium='ur'")[0].results[0].n).toBe(483)
})
