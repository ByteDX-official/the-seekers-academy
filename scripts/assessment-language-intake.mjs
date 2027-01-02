import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { unzipSync } from 'fflate'
import { z } from 'zod'
import { fileURLToPath } from 'node:url'

registerHooks({resolve(specifier,context,next){
  return next(specifier.startsWith('.')&&!/\.[a-z]+$/u.test(specifier)?specifier+'.ts':specifier,context)
}})

const {englishCatalogue,urduCatalogue,englishExcludedUnits,urduExcludedUnits,companionChapters,scope2027,languageSyllabus}=await import('../academic/pectaa-2027/textbooks.ts')
const {dataset,question}=await import('../shared/assessment/schema.ts')
const {eligibility,prohibitedUrduPrompt,urduQuestionAllowed}=await import('../shared/assessment/engine.ts')
const {checkLanguageQuestions,languageBundle,languageReview,reviewLanguageInventory}=await import('../shared/assessment/language-release.ts')

const lists={
  english:'Verb_MCQs Spelling_MCQs Vocabulary_MCQs Grammar_MCQs Short_Questions English_To_Urdu_Paragraphs Poetry Essays Paragraph_Writing Direct_Indirect Pairs_Of_Words Urdu_To_English_Paragraphs Textbook_Writing_And_Practice_Exercises',
  urdu:'Textbook_MCQs Grammar_MCQs Short_Questions Nazm_Tashreeh Ghazal_Tashreeh Prose_Tashreeh Chapter_Summaries Essays Comprehension_Passages',
}
const [subject,input,destination,reviewFile]=process.argv.slice(2)
if(!Object.hasOwn(lists,subject)||!input||!destination) throw new Error('Provide english or urdu, the extracted private archive directory and a new private output directory.')

const repo=fileURLToPath(new URL('../',import.meta.url))
function privateDirectory(value) {
  const path=realpathSync(value), location=relative(repo,path)
  if(location!=='..'&&!location.startsWith('..'+sep)&&!isAbsolute(location)) throw new Error('Use storage outside the checkout.')
  return path
}
const final=reviewFile==='--final'
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
const prefix=subject[0].toUpperCase()+subject.slice(1)+'_10_'
const manifestName=prefix+'Master_Manifest.json'
let readMember,archiveSha256
if(final) {
  const archive=privateDirectory(input)
  if(basename(archive)!=='ByteDX_'+subject[0].toUpperCase()+subject.slice(1)+'_10_QuestionBank_Final_Integration.zip') {
    throw new Error('Use the authoritative final integration ZIP for this subject.')
  }
  if(statSync(archive).size>24_000_000) throw new Error('Archive exceeds the local preparation limit.')
  const bytes=readFileSync(archive)
  archiveSha256=digest(bytes)
  let expanded=0
  const names=new Set()
  const members=unzipSync(bytes,{filter(entry){
    if(entry.name.includes(String.fromCharCode(92))||entry.name.startsWith('/')||entry.name.includes(':')||
      entry.name.split('/').some(part=>part==='..'||part==='.')||names.has(entry.name)) throw new Error('Unsafe or repeated ZIP member path.')
    names.add(entry.name)
    expanded+=entry.originalSize
    if(expanded>48_000_000) throw new Error('Expanded ZIP exceeds the local preparation limit.')
    return entry.name.endsWith('.json')
  }})
  const roots=Object.keys(members).filter(name=>name.split('/').at(-1)===manifestName)
  if(roots.length!==1) throw new Error('Unsupported archive layout. Expected one subject master manifest.')
  const root=roots[0].slice(0,-manifestName.length)
  readMember=name=>{
    const member=members[root+name]
    if(!member) throw new Error('Missing archive member: '+name)
    return Buffer.from(member)
  }
} else {
  const sourceDir=privateDirectory(input)
  readMember=name=>readFileSync(privateDirectory(join(sourceDir,name)))
}
const manifest=JSON.parse(readMember(manifestName).toString('utf8'))
const manifestFiles=new Map((manifest.files??manifest.includedFiles).map(entry=>[entry.path??entry.relativePath,entry]))
function load(name) {
  const file=prefix+name+'.json'
  const bytes=readMember(file)
  const entry=manifestFiles.get(file)
  if(!entry||digest(bytes)!==entry.sha256?.toLowerCase()||bytes.length!==(entry.fileSizeBytes??entry.sizeBytes)) throw new Error('Archive integrity check failed for '+file)
  return JSON.parse(bytes.toString('utf8'))
}
const audit=final?languageReview.extend({
  archivalCollections:z.array(z.string().regex(/^[A-Za-z0-9_]+$/u)).optional(),
  locators:z.record(z.string(),z.strictObject({number:z.number().int().min(1).max(9999),exercise:z.string().optional()})).optional(),
}).parse(load(subject==='english'?'Integration_Review_Safe':'Integration_Review')):null
const review=audit?reviewLanguageInventory(subject,audit):null
const holds=!final&&reviewFile?JSON.parse(readFileSync(privateDirectory(resolve(reviewFile)),'utf8')):{}
const outputPath=resolve(destination)
privateDirectory(dirname(outputPath))
if(final) mkdirSync(outputPath,{mode:0o700})
const outputDir=privateDirectory(outputPath)
const catalogue=subject==='english'?englishCatalogue:urduCatalogue
const [book]=catalogue.textbooks
const [companion]=catalogue.companions
const medium=book.medium
const omitted=subject==='english'?englishExcludedUnits:urduExcludedUnits
const archiveInventory=load('Source_Inventory')
const rules=languageSyllabus(catalogue,omitted)
const scope={scope:scope2027(catalogue),syllabus:rules.id,coverage:catalogue.chapters.map(({id:chapter})=>({chapter})),pattern:{kind:'custom'}}
const keyFile=load('MCQ_Answer_Keys')
const answerRows=Object.values(keyFile).filter(Array.isArray).flat()
const keys=new Map(answerRows.map(item=>[item.id,item]))
if(final&&keys.size!==answerRows.length) throw new Error('Repeated answer register ID.')

const text=(value,lang=medium)=>({format:'text',text:value,lang})
const comparable=value=>typeof value==='string'?value.normalize('NFC').trim().replace(/\s+/gu,' '):''
function annotated(value,spans,lang=medium) {
  if(typeof value!=='string'||!value.trim()) throw new Error('Missing printable wording')
  if(!spans?.length) return text(value,lang)
  const points=[...value]
  const marks=spans.map(span=>{
    const fragment=[...span.text]
    const start=Number.isInteger(span.startChar)?span.startChar:points.findIndex((_,index)=>points.slice(index,index+fragment.length).join('')===span.text)
    if(start<0||points.slice(start,start+fragment.length).join('')!==span.text||
      Number.isInteger(span.endChar)&&span.endChar!==start+fragment.length) throw new Error('Unresolved emphasis coordinates')
    const styles=Array.isArray(span.styles)?span.styles:[span.style]
    const emphasis={...(styles.some(style=>['underline','underline_and_quoted'].includes(style))?{underline:true}:{}),
      ...(styles.some(style=>['bold','bold_target'].includes(style))?{bold:true}:{})}
    if(!Object.keys(emphasis).length) throw new Error('Unknown emphasis style')
    return {start,end:start+fragment.length,emphasis}
  }).sort((a,b)=>a.start-b.start)
  let last=0
  const runs=[]
  for(const mark of marks) {
    if(mark.start<last) throw new Error('Overlapping emphasis')
    if(mark.start>last) runs.push({format:'text',text:points.slice(last,mark.start).join('')})
    runs.push({format:'text',text:points.slice(mark.start,mark.end).join(''),...mark.emphasis})
    last=mark.end
  }
  if(last<points.length) runs.push({format:'text',text:points.slice(last).join('')})
  return {format:'inline',lang,runs}
}

function mcq(row,stem,spans) {
  const invalid='Unverified or conflicting four-option answer'
  const saved=keys.get(row.id)
  const answer=row.answerData??row
  const options=Array.isArray(row.studentFacing.options)?row.studentFacing.options:
    [...'ABCD'].map(letter=>row.studentFacing.options?.[letter])
  const index=/^[ABCD]$/u.test(answer.correctOption??'')?'ABCD'.indexOf(answer.correctOption):-1
  const labels=options.map(comparable)
  if(!saved||labels.length!==4||labels.some(value=>!value)||new Set(labels.map(value=>value.toLowerCase())).size!==4||
    index<0||answer.correctOption!==saved.correctOption||labels[index]!==comparable(answer.correctAnswerText)||
    labels[index]!==comparable(saved.correctAnswerText)) throw new Error(invalid)
  return {type:'mcq',marks:1,body:[annotated(stem,spans)],options:options.map(option=>[text(option)]),answer:index}
}

function mapEnglish(row,file) {
  const f=row.studentFacing
  const coords=row.sourceMetadata.sourceCoordinates
  const pool=row.governance.generationReadiness.status
  const official=row.provenanceClassification==='authentic_official_model_or_mock_mcq'||row.sourceMetadata.origin==='official_board_mock_2026_27'
  const grammar=coords.sourceBookId==='PTB_GRAMMAR_9_10'||file==='Verb_MCQs'||file==='Grammar_MCQs'&&!coords.textbookUnitNumber
  const chapter=coords.textbookUnitNumber?'unit-'+coords.textbookUnitNumber:grammar?companionChapters.english:null
  const item={chapter,edition:grammar?companion:book,source:grammar?companion.source:book.source,kind:'textbook',
    page:coords.pdfPage?'PDF p. '+coords.pdfPage:coords.printedPage?'Printed p. '+coords.printedPage:null}
  if(coords.sourceBookId==='PECTAA_ALP_2026_1266') Object.assign(item,{source:'pectaa-1266-english-model',provenance:'model',page:'PDF pp. 4–6 · '+coords.originalQuestionNumber})
  if(coords.sourceBookId==='BISEGRW_MOCK_2026_27') Object.assign(item,{source:'grw-english-mock',provenance:'mock',page:file==='Short_Questions'?'PDF p. 2 · Q2':'PDF p. 1 · '+coords.originalQuestionNumber})
  const reading=pool==='ready_for_auto_selection_textbook_rc_mcq'
  if(pool.endsWith('_mcq')) {
    item.kind=reading?'reading':official?'official':'adapted'
    const skill=reading?'reading':{Verb_MCQs:'verb-form',Spelling_MCQs:'spelling',Vocabulary_MCQs:'meaning',Grammar_MCQs:'grammar'}[file]
    return {...item,...mcq(row,f.questionText,f.formattingSpans),skills:[skill]}
  }
  switch(file) {
    case 'Short_Questions': return {...item,type:'short',marks:2,skills:['closed-text-review'],body:[annotated(f.questionText,f.formattingSpans)]}
    case 'English_To_Urdu_Paragraphs': return {...item,type:'translation',marks:8,skills:['passage'],body:[text(f.passageText)]}
    case 'Poetry': return {...item,type:'poetry',marks:5,skills:[f.stanzaText?'stanza':'summary'],
      body:f.stanzaText?[text(f.stanzaText)]:[text(f.poemTitle)]}
    case 'Essays': return {...item,type:'writing',marks:15,skills:['essay'],body:[text(f.topicTitle)]}
    case 'Paragraph_Writing': return {...item,type:'writing',marks:15,skills:f.alternativeEnglishMediumWordLimit?['paragraph','ten-sentences']:['paragraph'],body:[text(f.topicTitle)]}
    case 'Direct_Indirect': return {...item,type:'grammar',marks:1,skills:['indirect-speech'],body:[text(f.questionText)]}
    case 'Pairs_Of_Words': return {...item,type:'grammar',marks:1,skills:['word-pair'],body:[text(f.promptText)]}
    case 'Urdu_To_English_Paragraphs': return {...item,type:'translation',marks:8,skills:['urdu-to-english'],body:[text(f.urduParagraphText,'ur')]}
    default: throw new Error('Outside board and reading pools')
  }
}

const urduGrammarSkill={grammar_sarf_o_nahw:'parts-of-speech',grammar_zumaani_mutashabih:'double-meaning',
  grammar_talaffuz_aerab:'pronunciation',grammar_tashbeeh_istiara:'simile-metaphor'}
function mapUrdu(row,file) {
  const f=row.studentFacing, source=row.sourceProvenance
  const grammar=['Grammar_MCQs','Essays','Comprehension_Passages'].includes(file)
  const item={chapter:grammar?companionChapters.urdu:'unit-'+row.chapterNumber,edition:grammar?companion:book,
    source:grammar?companion.source:book.source,kind:'textbook',page:'PDF p. '+(source.pdfPage??row.pdfPage)}
  switch(file) {
    case 'Textbook_MCQs':
    case 'Grammar_MCQs': {
      if(['official_model_paper_verified','textbook_appendix_model_paper_verified'].includes(source.originType)) item.kind='official'
      if(source.originType==='official_model_paper_verified') Object.assign(item,{source:'pectaa-1266-urdu-model',provenance:'model',page:'PDF p. 11 · '+source.officialModelPaperRef})
      if(source.originType==='textbook_appendix_model_paper_verified') Object.assign(item,{source:book.source,edition:book})
      if(source.originType==='adapted_from_prescribed_grammar_book') item.kind='adapted'
      return {...item,...mcq(row,f.questionText,row.formattingSpans),skills:[grammar?urduGrammarSkill[row.pairingGroup]:row.subcategory]}
    }
    case 'Short_Questions':
      if(source.originType!=='textbook_exercise_exact'||!row.exerciseReference) throw new Error('Short question lacks a textbook exercise reference')
      return {...item,kind:'exercise',type:'short',marks:2,skills:[row.subcategory],body:[text(f.questionText)]}
    case 'Nazm_Tashreeh':
    case 'Ghazal_Tashreeh': return {...item,type:'poetry',marks:2,skills:[file==='Nazm_Tashreeh'?'nazm':'ghazal'],body:[text(f.fullSherText)]}
    case 'Prose_Tashreeh':
      if(row.formattingSpans?.length!==3||!row.formattingSpans.every(span=>span.style==='underline')) throw new Error('Prose requires three reviewed underlines')
      return {...item,type:'prose',marks:10,skills:['passage'],body:[annotated(f.passageText,row.formattingSpans)]}
    case 'Chapter_Summaries': return {...item,type:'prose',marks:5,skills:['summary'],body:[text(f.promptText)]}
    case 'Essays': return {...item,type:'writing',marks:15,skills:['essay'],body:[text(f.essayTitle)]}
    case 'Comprehension_Passages':
      if(!row.linkedBlockIndivisible||f.totalMarks!==10||f.questions.length!==5||f.questions.some(part=>part.marks!==2)) throw new Error('Invalid linked comprehension')
      return {...item,type:'comprehension',marks:10,skills:['passage-with-five-items'],body:[{format:'passage',lang:'ur',text:f.passageText,
        questions:f.questions.map(part=>({id:part.childQuestionId,text:part.questionText}))}]}
    default: throw new Error('Unknown Urdu source category')
  }
}

const records=[], ledger=[], questions=[]
const ids=new Set()
const standard=lists[subject].split(' ')
for(const file of [...standard,...audit?.archivalCollections??[]]) {
  const raw=load(file)
  for(const row of Array.isArray(raw)?raw:raw.records) {
    if(typeof row.id!=='string'||ids.has(row.id)) throw new Error('Missing or duplicate source record ID')
    ids.add(row.id)
    records.push({file:prefix+file+'.json',record:row})
    if(review&&!review.sources.has(row.id)) throw new Error('A source record is absent from the audited inventory.')
    if(review&&!review.expected.has(row.id)) {
      ledger.push({id:row.id,status:'archival',reason:review.aliases.has(row.id)?'duplicate':review.sources.get(row.id)})
      continue
    }
    if(!standard.includes(file)) throw new Error('A selectable record appears in an archival collection.')
    const status=subject==='english'?row.governance.generationReadiness.status:row.generationReadiness
    const disposition=subject==='english'?row.governance.syllabusEligibility.status:row.syllabusEligibility
    const unit=subject==='english'?row.sourceMetadata.sourceCoordinates.textbookUnitNumber:row.chapterNumber
    const reason=holds[row.id]??(disposition!=='included'||omitted.includes(unit)||!/^ready(?:$|_for_auto_selection)/u.test(status)?
      disposition+' / '+status:null)
    if(reason) {ledger.push({id:row.id,status:'held',reason});continue}
    try {
      const {chapter,edition,source,kind,page,...value}=(subject==='english'?mapEnglish:mapUrdu)(row,file)
      if(!chapter||!page||!catalogue.chapters.some(entry=>entry.id===chapter)) throw new Error('Unresolved edition or chapter coordinate')
      const id=row.id.toLowerCase().replaceAll('_','-')
      const printed=subject==='english'&&chapter===companionChapters.english&&
        (file==='Pairs_Of_Words'||file==='Urdu_To_English_Paragraphs')?row.sourceMetadata.sourceCoordinates.originalQuestionNumber:undefined
      const locator=audit?.locators?.[row.id]??(final&&/^\d+$/u.test(String(printed))?{number:Number(printed)}:undefined)
      const candidate={...value,id,revision:1,equivalent:id,catalogue:catalogue.id,medium,refs:[{chapter}],difficulty:'medium',
        provenance:value.provenance??'textbook',verification:'reviewed',reuse:'private',languageSource:{id:row.id,kind,localReview:true,locator},
        evidence:{source,page},alignment:{curriculumVersion:catalogue.curriculumVersion,edition:edition.id,textbook:edition.source,pages:page,reviewed:'2027-01-01'}}
      const checked=question.safeParse(candidate)
      if(!checked.success) throw new Error(checked.error.issues.map(issue=>issue.path.join('.')+': '+issue.message).join('; '))
      if(prohibitedUrduPrompt(value.body.map(block=>block.text??'').join(' '))||!urduQuestionAllowed(checked.data,catalogue)||
        eligibility(checked.data,scope,rules,catalogue)!=='eligible') throw new Error('Outside verified current selection rules')
      questions.push(checked.data)
      ledger.push({id:row.id,question:id,status:'selectable',type:value.type,kind,chapter})
    } catch(error) {
      ledger.push({id:row.id,status:'held',reason:error.message})
    }
  }
}
if(records.length!==(review?review.sources.size:subject==='english'?1203:571)||new Set(questions.map(q=>q.id)).size!==questions.length) throw new Error('Source totals or normalized identities disagree')
if(Object.entries(holds).some(([id,reason])=>!ids.has(id)||typeof reason!=='string'||!reason.trim())) {
  throw new Error('The academic hold ledger contains an unknown ID or blank reason.')
}

const write=(name,value)=>writeFileSync(join(outputDir,name),JSON.stringify(value),{flag:'wx',mode:0o600})
const batches=[], descriptors=[]
let batch=[]
function flush() {
  if(!batch.length) return
  const body=dataset.parse({schemaVersion:1,questions:batch})
  const filename=subject+'-review-'+String(batches.length+1).padStart(2,'0')+'.json'
  if(Buffer.byteLength(JSON.stringify(body))>170000) throw new Error('Split the oversized source batch')
  write(filename,body)
  batches.push(filename)
  descriptors.push({file:filename,sha256:digest(JSON.stringify(body))})
  batch=[]
}
const checkedRelease=review?checkLanguageQuestions({
  index:{subject,archiveSha256,inventory:audit.inventory,aliases:audit.aliases,batches:[]},questions,
},catalogue.id,medium):null
for(const item of questions) {
  if(batch.length===100||Buffer.byteLength(JSON.stringify([...batch,item]))>158000) flush()
  batch.push(item)
}
flush()
const counts={source:records.length,selectable:questions.length,[final?'archival':'held']:records.length-questions.length,
  types:Object.fromEntries(Object.entries(Object.groupBy(questions,item=>item.type)).map(([type,items])=>[type,items.length])),
  kind:Object.fromEntries(Object.entries(Object.groupBy(questions,item=>item.languageSource.kind)).map(([type,items])=>[type,items.length]))}
write('private-archive.json',{schemaVersion:1,counts,archiveInventory,records,ledger})
if(checkedRelease) {
  const index={subject,archiveSha256,inventory:audit.inventory,aliases:audit.aliases,batches:descriptors}
  write('reviewed-index.json',index)
  write('language-reconciliation.json',languageBundle.parse({index,questions}))
  write('private-intake-report.json',{subject,counts,batches,inventory:checkedRelease.counts,
    effective:checkedRelease.effective,duplicates:checkedRelease.duplicates,aliases:audit.aliases.length})
} else write('private-intake-report.json',{subject,counts,batches})
console.log(JSON.stringify({subject,counts,batches:batches.length}))
