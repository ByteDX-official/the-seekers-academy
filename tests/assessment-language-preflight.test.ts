import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import { strToU8, zipSync } from 'fflate'
import { expect, it } from 'vitest'
import { languageBundle, languageReview, planLanguageReconciliation, reviewLanguageInventory } from '../shared/assessment/language-release'
import { urduReleaseFixture } from './language-release-fixture'

const hash=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex')
const run=(script:string,...args:string[])=>spawnSync(process.execPath,['--disable-warning=ExperimentalWarning',script,...args],{encoding:'utf8'})

it('requires the manifest-registered safe English review and prepares 929 identities',()=>{
  const dir=mkdtempSync(join(tmpdir(),'academy-english-release-'))
  try {
    const counts={'board-objective':439,'board-subjective':456,reading:42,held:57,excluded:164,'reference-only':45}
    const inventory=Object.entries(counts).flatMap(([status,count])=>
      Array.from({length:count},(_,i)=>({id:`${status}-${i}`,status})))
    const aliases=[...inventory.slice(1,9),...inventory.filter(row=>row.status==='excluded').slice(0,3)]
      .map(({id:from})=>({from,to:'board-objective-0'}))
    const review=languageReview.parse({inventory,aliases})
    expect(()=>reviewLanguageInventory('english',{...review,aliases:aliases.map((alias,i)=>
      i===8?{...alias,from:'board-objective-9'}:alias)})).toThrow('929 source identities')
    const members:Record<string,Uint8Array>={}
    const member=(name:string,body:unknown)=>{members[`English_10_${name}.json`]=strToU8(JSON.stringify(body))}
    const standard='Verb_MCQs Spelling_MCQs Vocabulary_MCQs Grammar_MCQs Short_Questions English_To_Urdu_Paragraphs Poetry Essays Paragraph_Writing Direct_Indirect Pairs_Of_Words Urdu_To_English_Paragraphs Textbook_Writing_And_Practice_Exercises'
    for(const name of standard.split(' ')) member(name,[])
    const sourceMetadata={sourceCoordinates:{textbookUnitNumber:1,pdfPage:10}}
    const rows=(status:string)=>review.inventory.filter(row=>row.status===status)
    const answers=[...rows('board-objective'),...rows('reading')].map(({id})=>({id,correctOption:'B',correctAnswerText:'Two'}))
    member('Vocabulary_MCQs',answers.map(answer=>({id:answer.id,answerData:answer,sourceMetadata,
      governance:{syllabusEligibility:{status:'included'},generationReadiness:{status:answer.id.startsWith('reading')?
        'ready_for_auto_selection_textbook_rc_mcq':'ready_for_auto_selection_mcq'}},
      studentFacing:{questionText:`Fictional choice ${answer.id}`,options:['One','Two','Three','Four']},
    })))
    member('Short_Questions',rows('board-subjective').map(({id})=>({id,sourceMetadata,
      governance:{syllabusEligibility:{status:'included'},generationReadiness:{status:'ready'}},
      studentFacing:{questionText:`Fictional short question ${id}`},
    })))
    member('MCQ_Answer_Keys',{answers})
    member('Source_Inventory',{})
    member('Archival',[...rows('held'),...rows('excluded'),...rows('reference-only')])
    member('Integration_Review',{...review,archivalCollections:['Archival']})
    const zip=join(dir,'ByteDX_English_10_QuestionBank_Final_Integration.zip')
    const pack=()=>{
      member('Master_Manifest',{files:Object.entries(members).filter(([name])=>!name.endsWith('Master_Manifest.json'))
        .map(([path,bytes])=>({path,sha256:hash(bytes),sizeBytes:bytes.length}))})
      writeFileSync(zip,zipSync(members))
    }
    const intake=(destination:string)=>run('scripts/assessment-language-intake.mjs','english',zip,join(dir,destination),'--final')
    pack()
    expect(intake('legacy').stderr).toContain('Missing archive member: English_10_Integration_Review_Safe.json')
    member('Integration_Review_Safe',{...review,archivalCollections:['Archival']})
    writeFileSync(zip,zipSync(members))
    expect(intake('unregistered').stderr).toContain('Archive integrity check failed for English_10_Integration_Review_Safe.json')
    pack()
    const prepared=intake('prepared')
    expect(prepared.status,prepared.stderr).toBe(0)
    const bundle=languageBundle.parse(JSON.parse(readFileSync(join(dir,'prepared','language-reconciliation.json'),'utf8')))
    expect(bundle.questions).toHaveLength(929)
    expect(reviewLanguageInventory('english',bundle.index).counts).toEqual(counts)
    expect(bundle.questions.some(item=>item.languageSource?.id.startsWith('held-'))).toBe(false)
  } finally {rmSync(dir,{recursive:true,force:true})}
})

it('prepares the 580-record Urdu final layout and checks it against D1 without writes',()=>{
  const dir=mkdtempSync(join(tmpdir(),'academy-language-release-'))
  try {
    const fixture=urduReleaseFixture()
    const prefix='Urdu_10_'
    const members:Record<string,Uint8Array>={}
    const member=(name:string,body:unknown)=>{members[prefix+name+'.json']=strToU8(JSON.stringify(body))}
    const standard='Textbook_MCQs Grammar_MCQs Short_Questions Nazm_Tashreeh Ghazal_Tashreeh Prose_Tashreeh Chapter_Summaries Essays Comprehension_Passages'
    for(const name of standard.split(' ')) member(name,[])
    member('Essays',fixture.questions.slice(1).map(item=>({
      id:item.languageSource!.id,studentFacing:{essayTitle:'Fictional topic '+item.id},generationReadiness:'ready',
      syllabusEligibility:'included',sourceProvenance:{pdfPage:12},
    })))
    const answer={id:'board-0',correctOption:'B',correctAnswerText:'Two'}
    member('Textbook_MCQs',[{...answer,chapterNumber:3,subcategory:'prose',generationReadiness:'ready',syllabusEligibility:'included',
      sourceProvenance:{pdfPage:13},studentFacing:{questionText:'Fictional numbered choice',options:['One','Two','Three','Four']}}])
    member('MCQ_Answer_Keys',{answers:[answer]})
    member('Source_Inventory',{})
    member('Archival',fixture.index.inventory.slice(480).map(({id})=>({id})))
    member('Integration_Review',{inventory:fixture.index.inventory,aliases:[],archivalCollections:['Archival']})
    const manifest=()=>member('Master_Manifest',{files:Object.entries(members).filter(([name])=>!name.endsWith('Master_Manifest.json'))
      .map(([path,bytes])=>({path,sha256:hash(bytes),sizeBytes:bytes.length}))})
    const zip=join(dir,'ByteDX_Urdu_10_QuestionBank_Final_Integration.zip')
    const output=join(dir,'prepared')
    manifest()
    writeFileSync(zip,zipSync(members))
    const prepared=run('scripts/assessment-language-intake.mjs','urdu',zip,output,'--final')
    expect(prepared.status,prepared.stderr).toBe(0)
    const bundle=languageBundle.parse(JSON.parse(readFileSync(join(output,'language-reconciliation.json'),'utf8')))
    expect(bundle.questions).toHaveLength(480)
    expect(bundle.questions.find(item=>item.type==='mcq')?.answer).toBe(1)
    expect(bundle.index.inventory).toHaveLength(580)
    expect(bundle.questions.some(item=>item.languageSource?.id==='central')).toBe(false)

    const dbPath=join(dir,'backup.sqlite')
    const db=new DatabaseSync(dbPath)
    db.exec('CREATE TABLE assessment_questions(institution TEXT, catalogue TEXT, medium TEXT, id TEXT, revision INTEGER, active INTEGER, body TEXT)')
    const candidate=bundle.questions[0]
    const old={...candidate,id:'stable-existing-id',body:[{format:'text',lang:'ur',text:'Earlier fictional question'}],
      type:'writing',options:undefined,answer:undefined}
    const archived={...old,id:'archived-row',languageSource:{...old.languageSource,id:'central'},type:'central-idea'}
    const insert=db.prepare("INSERT INTO assessment_questions VALUES('academy',?,'ur',?,1,1,?)")
    for(const item of [old,archived]) insert.run(item.catalogue,item.id,JSON.stringify(item))
    db.close()
    const checked=run('scripts/assessment-language-preflight.mjs',zip,join(output,'reviewed-index.json'),dbPath)
    expect(checked.status,checked.stderr).toBe(0)
    expect(JSON.parse(checked.stdout)).toMatchObject({additions:479,updates:1,retired:1,effective:480,readyForOwnerDryRun:true})
    const read=new DatabaseSync(dbPath,{readOnly:true})
    expect(read.prepare('SELECT count(*) n FROM assessment_questions WHERE active=1').get()?.n).toBe(2)
    read.close()

    member('MCQ_Answer_Keys',{answers:[{...answer,correctOption:'A'}]})
    writeFileSync(zip,zipSync(members))
    expect(run('scripts/assessment-language-intake.mjs','urdu',zip,join(dir,'tampered'),'--final').stderr).toContain('Archive integrity')
    manifest()
    writeFileSync(zip,zipSync(members))
    expect(run('scripts/assessment-language-intake.mjs','urdu',zip,join(dir,'bad-answer'),'--final').stderr).toContain('omit selectable')
  } finally {rmSync(dir,{recursive:true,force:true})}
})

it('preserves stable IDs and classifies history, holds, aliases and retired records',()=>{
  const fixture=urduReleaseFixture()
  const {index,questions}=fixture
  const make=(i:number,id:string,source:string,active=1,revision=1)=>{
    const item={...questions[i],id,revision,languageSource:{...questions[i].languageSource,id:source}}
    return {id,revision,active,body:JSON.stringify(item)}
  }
  index.aliases=[{from:'archive-1',to:'board-0'}]
  index.inventory.find(row=>row.id==='archive-0')!.status='held'
  const rows=[make(0,'old-board','board-0',1,3),make(2,'old-inactive','board-2',0,2),make(3,'held','archive-0'),
    make(4,'alias','archive-1'),make(5,'legacy-missing','out-of-release'),make(6,'central-row','central')]
  const current=JSON.parse(rows[0].body)
  current.body=[{format:'text',lang:'ur',text:'Previous'}]
  rows[0].body=JSON.stringify(current)
  rows.push({...rows[0],id:'zzz-copy',body:JSON.stringify({...current,id:'zzz-copy',equivalent:'zzz-copy'})})
  const plan=planLanguageReconciliation(fixture,rows)
  expect(plan.writes.find(row=>row.source==='board-0')?.item).toMatchObject({id:'old-board',revision:4})
  expect(plan.writes.find(row=>row.source==='board-2')?.item).toMatchObject({id:'old-inactive',revision:3})
  expect(plan.retired.map(row=>row.reason)).toEqual(['held','duplicate','retired','central-idea','duplicate identity'])
  const updated=plan.writes.find(row=>row.source==='board-0')!.item
  const retry=planLanguageReconciliation(fixture,[
    ...rows.map(row=>({...row,active:0})),
    {id:updated.id,revision:updated.revision,active:1,body:JSON.stringify(updated)},
  ])
  expect(retry.conflicts).toEqual([])
  expect(retry.report.unchanged).toContain('board-0')
  expect(()=>reviewLanguageInventory('urdu',{...index,inventory:index.inventory.slice(1)})).toThrow('final release')
})
