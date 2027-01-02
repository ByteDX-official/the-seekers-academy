import type { WordUrduFont } from './assessment/word'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { pkDate } from '../../shared/calendar'
import { latestSyllabus } from '../../shared/assessment/provenance'
import { mathematicsTextbookId, textbookMathematics } from '../../shared/assessment/mathematics-locations'
import { compilePattern } from '../../shared/assessment/pattern-layout'
import { attemptedMarks, contains, sameScope } from '../../shared/assessment/engine'
import type { PaperSet } from '../../shared/assessment/engine'
import { defaultPaperLineSpacing, paperLineSpacings } from '../../shared/assessment/paper'
import type { PaperLineSpacing, SavedPaper } from '../../shared/assessment/paper'
import type { Catalogue, Coordinate, PaperMeta, Pattern, Question, Selection, Syllabus } from '../../shared/assessment/schema'
import { api, queryClient, useApi } from '../api'
import { Alert, Field, Load, PageTitle, Panel } from '../ui'
import Bank from './assessment/Bank'
import PatternForm from './assessment/PatternForm'
import DailyPattern from './assessment/DailyPattern'
import ReplacementPicker from './assessment/ReplacementPicker'
import { QuestionContent } from './assessment/QuestionBlocks'
import { mathQuestionLocation } from './assessment/math-locator'
import { questionReference } from './assessment/question-reference'
import { defaultPattern } from '../../shared/assessment/practice-pattern'
import { layoutPages, paperSectionTitle } from './assessment/render'
import type { Layout } from './assessment/render'
import './assessment/assessment.css'

const base='/owner/assessment/'
type Option={id:string;name:string}
type Resources={classes:Option[];subjects:(Option&{class_id:string})[];catalogues:Catalogue[];
  languageReconciliation?:boolean;references?:Record<string,Pattern>;patterns:{id:string;value:Pattern}[];syllabuses:{id:string;value:Syllabus}[]}
type History={papers:{id:string;title:string;state:string;revision:number;updated_at:number}[];next:number|null}
type Tab='Generate'|'Question bank'|'Saved papers'|'Curriculum and imports'
const defaults={classId:'grade-10',subjectId:'',catalogue:'',medium:'en' as Question['medium'],session:'2026-27'}
const wizard=['Setup','Pattern','Questions','Preview'] as const
const spacingNames=['Compact','Normal','Relaxed','Spacious'] as const
type Diagnostics={counts:Record<string,number>;duplicates?:string[][];availability?:{available:number}[];shortages:{category:string;skills?:string[];types:string[];marks:number;needed:number;available:number;emptySlots:number}[];issue?:string}
function subjectKey(name:string) {
  const key=name.trim().toLowerCase()
  return /^(maths?|mathematics|ریاضی)$/u.test(key)?'mathematics':/^(english|انگریزی)$/u.test(key)?'english':
    /^(urdu|اردو)$/u.test(key)?'urdu':''
}
const mediumOptions=[{id:'en',label:'English'},{id:'ur',label:'اردو'},{id:'bilingual',label:'English / اردو'}] as const
function remembered():typeof defaults {
  try {
    const previous=JSON.parse(localStorage.getItem('academy-assessment-selection')??'null') as Partial<typeof defaults>|null
    const value={...defaults,...previous}
    if(value.catalogue==='mathematics-ssc2-practice'&&value.medium==='en') value.catalogue=mathematicsTextbookId
    return value
  } catch {return defaults}
}
function Preview({paper,set,keys,layout}:{paper:SavedPaper;set:PaperSet;keys:boolean;layout:Layout}) {
  const {t}=useTranslation()
  const ref=useRef<HTMLDivElement>(null)
  const [result,setResult]=useState<{pages:number;error?:string}|null>(null)
  useEffect(()=>{
    const view=ref.current
    if(!view) return
    let active=true
    const host=document.createElement('div')
    host.style.cssText='position:fixed;top:0;left:-10000px;width:794px;pointer-events:none'
    host.setAttribute('aria-hidden','true')
    document.body.appendChild(host)
    const observer=new ResizeObserver(()=>{
      view.style.setProperty('--paper-zoom',String(Math.min(1,view.clientWidth/794)))
    })
    observer.observe(view)
    layoutPages(host,paper.snapshot,set,layout,keys).then(pages=>{
      if(!active) return
      view.replaceChildren(...pages)
      setResult({pages:pages.length})
    }).catch(error=>{
      if(active) setResult({pages:0,error:error instanceof Error?error.message:t('Unable to prepare the paper preview.')})
    }).finally(()=>host.remove())
    return ()=>{active=false;observer.disconnect();host.remove();view.replaceChildren();setResult(null)}
  },[paper,set,keys,layout,t])
  return <>
    <p aria-live="polite">{result?.error?t(result.error):result?t('A4 pages')+' · '+result.pages:t('Preparing print preview…')}</p>
    {result&&textbookMathematics(paper.snapshot.generated.catalogue)&&!keys&&layout==='compact'&&
      result.pages>(paper.snapshot.generated.request.pattern.kind==='board'?2:1)&&
      <p role="status">This paper uses extra pages to keep the type and equations readable.</p>}
    <div className="assessment-preview" ref={ref}/>
  </>
}
export default function Assessment() {
  const resources=useApi<Resources>(base+'catalogue')
  return <Load query={resources}>{data=><AssessmentView data={data} refresh={()=>resources.refetch()}/>}</Load>
}

function AssessmentView({data,refresh}:{data:Resources;refresh:()=>Promise<unknown>}) {
  const {t}=useTranslation()
  const [tab,setTab]=useState<Tab>('Generate')
  const [step,setStep]=useState(0)
  const [fullBook,setFullBook]=useState(false)
  const [bankCatalogueId,setBankCatalogue]=useState('')
  const [bankMedium,setBankMedium]=useState<Question['medium']>('en')
  const [confirmed,setConfirmed]=useState(false)
  const [questionPage,setQuestionPage]=useState(0)
  const wizardHeading=useRef<HTMLHeadingElement>(null)
  const questionHeading=useRef<HTMLHeadingElement>(null)
  function changeQuestionPage(next:number) {
    setQuestionPage(next)
    setManual(null)
    requestAnimationFrame(()=>{
      questionHeading.current?.focus({preventScroll:true})
      questionHeading.current?.scrollIntoView({block:'start',behavior:'instant'})
    })
  }
  function go(next:number) {
    setManual(null)
    setStep(next)
    requestAnimationFrame(()=>{
      wizardHeading.current?.focus({preventScroll:true})
      wizardHeading.current?.scrollIntoView({block:'start',behavior:'instant'})
    })
  }
  const [prefs,setPrefs]=useState(remembered)
  const [title,setTitle]=useState('')
  const [coverage,updateCoverage]=useState<Coordinate[]>([])
  function setCoverage(value:Coordinate[]) {updateCoverage(value);setCoverageReport(null)}
  const [syllabusId,setSyllabus]=useState('')
  const [chosenPattern,setChosenPattern]=useState('')
  const [currentPattern,editPattern]=useState<Pattern|null>(null)
  const [difficulty,setDifficulty]=useState<Selection['difficulty']>('mixed')
  const [sets,setSets]=useState(1)
  const [recent,setRecent]=useState(0)
  const [paper,setPaper]=useState<SavedPaper|null>(null)
  const [setLabel,setSetLabel]=useState('A')
  const [locked,setLocked]=useState<Record<string,string>>({})
  const [manual,setManual]=useState<number|null>(null)
  const [layout,setLayout]=useState<Layout>('compact')
  const [wordFont,setWordFont]=useState<WordUrduFont>('Noto Nastaliq Urdu')
  const [keys,showKeys]=useState(false)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [coverageReport,setCoverageReport]=useState<Diagnostics|null>(null)
  const [pending,setPending]=useState(false)
  const guard=useRef(false)
  const [historyPage,setHistoryPage]=useState(0)
  const history=useApi<History>(base+'papers?offset='+historyPage,tab==='Saved papers')
  const [testDay,setTestDay]=useState(pkDate())
  const [scheduling,setScheduling]=useState(false)
  const [testId,setTestId]=useState('')
  const [releaseFile,setReleaseFile]=useState<File|null>(null)
  const [releaseReview,setReleaseReview]=useState<{
    approval?:string|null;applied:boolean;report:{additions:string[];updates:string[];unchanged:string[];
      retired:{id:string;source:string;reason:string}[];conflicts:string[];duplicates:string[][];effective:number;aliases:{from:string;to:string}[]}
  }|null>(null)
  const [importFiles,setImportFiles]=useState<File[]>([])
  const [report,setReport]=useState<{received:number;identical:number;conflicts:string[];duplicates:string[][];duplicateScanLimited:boolean;applied:boolean}|null>(null)
  const classId=data.classes.some(item=>item.id===prefs.classId)?prefs.classId:''
  const subjects=data.subjects.filter(item=>item.class_id===classId)
  const subjectId=subjects.some(item=>item.id===prefs.subjectId)?prefs.subjectId:''
  const subject=subjectKey(subjects.find(item=>item.id===subjectId)?.name??'')
  const catalogues=data.catalogues.filter(item=>!subject||item.subject===subject)
  const catalogue=catalogues.find(item=>item.id===prefs.catalogue)??catalogues[0]??data.catalogues[0]
  const generating=tab==='Generate'
  const mathSetup=textbookMathematics(catalogue)
  const mathReview=Boolean(paper&&textbookMathematics(paper.snapshot.generated.catalogue))
  const supported=mediumOptions.filter(option=>catalogue.textbooks?.length
    ?catalogue.textbooks.some(book=>book.medium===option.id)
    :catalogue.subject==='english'?option.id==='en':catalogue.subject==='urdu'?option.id==='ur':true)
  const bankCatalogue=data.catalogues.find(item=>item.id===bankCatalogueId)??catalogue
  const bankMedia=mediumOptions.filter(option=>bankCatalogue.textbooks?.length
    ?bankCatalogue.textbooks.some(book=>book.medium===option.id)
    :bankCatalogue.subject==='mathematics'||option.id===(bankCatalogue.subject==='urdu'?'ur':'en'))
  const bankVariant=bankMedia.some(option=>option.id===bankMedium)?bankMedium:bankMedia[0].id
  const variant=supported.some(option=>option.id===prefs.medium)?prefs.medium:supported[0].id
  const syllabuses=data.syllabuses.filter(row=>row.value.scope.catalogue===catalogue.id&&
    row.value.scope.session===prefs.session&&row.value.scope.medium===variant)
  const mandatory=!fullBook&&catalogue.status==='reviewed'&&catalogue.grade===10&&prefs.session==='2026-27'
  const latest=mandatory?latestSyllabus(catalogue,scope(),syllabuses.map(row=>row.value)):null
  const startingPattern=catalogue.status==='reviewed'
    ?data.patterns.find(item=>item.id==='pectaa-'+catalogue.subject+'-daily')?.value??defaultPattern:defaultPattern
  const chapterPattern=catalogue.subject==='mathematics'?'pectaa-maths-chapter-review':
    catalogue.subject==='urdu'?'pectaa-urdu-chapter-review':'pectaa-language-chapter-review'
  const subjectPatterns=[chapterPattern,'pectaa-'+catalogue.subject+'-daily','pectaa-'+catalogue.subject+'-original-practice']
  const scopedPatterns=data.patterns.filter(item=>item.value.official?!fullBook&&sameScope(item.value.official.scope,scope())
    :(!item.value.catalogue||item.value.catalogue===catalogue.id)&&
      (!item.id.startsWith('pectaa-')||catalogue.status==='reviewed'&&subjectPatterns.includes(item.id)))
  const patternOption=scopedPatterns.find(item=>item.id===chosenPattern)
  const activePattern=patternOption?.value.official?patternOption.value:currentPattern?.kind==='custom'?currentPattern:startingPattern
  const set=paper?.snapshot.generated.sets.find(item=>item.label===setLabel)??paper?.snapshot.generated.sets[0]
  const roster=useApi<{students:Option[]}>(base+'roster?'+new URLSearchParams({subject:paper?.snapshot.meta.subjectId??'',day:testDay}),Boolean(scheduling&&paper&&testDay))
  const selectedRules=fullBook?null:latest??syllabuses.find(entry=>entry.id===syllabusId)?.value
  const visible=(ref:Coordinate)=>!selectedRules||(
    selectedRules.rules.some(rule=>rule.effect==='include'&&(contains(ref,rule.ref)||contains(rule.ref,ref)))&&
    !selectedRules.rules.some(rule=>rule.effect==='exclude'&&!rule.type&&contains(rule.ref,ref)))
  const chapters=catalogue.chapters.filter(chapter=>visible({chapter:chapter.id}))
  const selectedChapters=coverage.filter(ref=>chapters.some(chapter=>chapter.id===ref.chapter)&&visible(ref))
  function scope(){return {catalogue:catalogue.id,session:prefs.session,exam:Number(prefs.session.slice(0,4))+1,medium:variant}}
  function makeRequest():Selection {
    return {scope:scope(),coverage:selectedChapters,syllabus:fullBook?undefined:mandatory?latest?.id:syllabusId||undefined,
      fullBookPractice:fullBook&&confirmed?true:undefined,pattern:activePattern,
      seed:crypto.randomUUID(),difficulty,sets,recent,locked,exclude:[]}
  }
  function preferences(value:typeof prefs) {
    setPrefs(value)
    setCoverageReport(null)
    try {localStorage.setItem('academy-assessment-selection',JSON.stringify(value))} catch { /* Keep selection for this page. */ }
  }
  function catalogueChanged(id:string) {
    preferences({...prefs,catalogue:id,medium:data.catalogues.find(item=>item.id===id)?.textbooks?.[0].medium??prefs.medium})
    setCoverage([]);setSyllabus('');setChosenPattern('');editPattern(null)
  }
  async function perform(action:()=>Promise<void>) {
    if(guard.current) return
    guard.current=true;setPending(true);setError('');setNotice('')
    try {
      await action()
      await queryClient.invalidateQueries({predicate:query=>String(query.queryKey[0]).startsWith(base+'papers?')})
    } catch(error) {setError(error instanceof Error?error.message:t('The request could not be completed'))}
    finally {guard.current=false;setPending(false)}
  }
  function open(value:SavedPaper) {
    setPaper(value);setQuestionPage(0);setSetLabel('A');setLocked({});showKeys(false);setManual(null);setScheduling(false);setTestId('')
  }
  function changeLineSpacing(lineSpacing:PaperLineSpacing) {
    if(!paper||guard.current) return
    const previous=paper
    setPaper({...paper,snapshot:{...paper.snapshot,lineSpacing}})
    if(paper.state==='draft') void perform(async()=>{
      try {
        setPaper(await api<SavedPaper>(base+'format','POST',{id:paper.id,revision:paper.revision,lineSpacing}))
      } catch(error) {
        setPaper(previous)
        throw error
      }
    })
  }
  function startScope(useFullBook:boolean) {
    setFullBook(useFullBook);setConfirmed(false);setSyllabus('');setChosenPattern('');editPattern(null);setCoverageReport(null)
  }
  function changePattern(value:Pattern|null) {
    editPattern(value);setCoverageReport(null)
  }
  async function checkPool() {
    await perform(async()=>setCoverageReport(await api<Diagnostics>(base+'eligibility','POST',makeRequest())))
  }
  async function newPaper() {
    await perform(async()=>{
      const request=makeRequest()
      const meta:PaperMeta={classId,subjectId,title:title.trim(),showStudentFields:true,instructions:''}
      const patternId=patternOption?.value.official?patternOption.id:undefined
      const result=await api<SavedPaper>(base+'generate','POST',{meta,request:{...request,locked:{},...(patternId?{pattern:undefined}:{})},patternId})
      open(result);go(2);setNotice(t('Draft saved.'))
    })
  }
  function regenerate(number?:number,choice?:string) {
    if(!paper||!set) return
    void perform(async()=>{
      const {meta,generated}=paper.snapshot
      const request={...generated.request,seed:crypto.randomUUID(),locked:{...locked},exclude:[] as string[]}
      if(number!==undefined) {
        if(generated.sets.length!==1) throw new Error(t('Replace questions in single-set drafts.'))
        for(const item of set.items) if(item.number!==number) request.locked[item.number]=item.question.id
        if(choice) request.locked[number]=choice
        else delete request.locked[number]
      }
      const id=data.patterns.find(entry=>entry.value.kind!=='custom'&&JSON.stringify(entry.value)===JSON.stringify(generated.request.pattern))?.id
      const saved=await api<SavedPaper>(base+'generate','POST',{meta,request:{...request,...(id?{pattern:undefined}:{})},patternId:id,replacementSlot:number,previous:{id:paper.id,revision:paper.revision}})
      setPaper(saved);setManual(null);setNotice(t(number?'Question replaced.':'Draft saved.'))
    })
  }
  const changeTab=(next:Tab)=>{setManual(null);setTab(next);setError('');setNotice('')}
  const setupReady=Boolean(classId&&subjectId&&subject&&title.trim()&&selectedChapters.length&&
    (!mandatory||latest)&&(!fullBook||confirmed))
  const usefulChapters=chapters.filter(chapter=>chapter.number>0)
  const reference=(!fullBook&&prefs.session==='2026-27'&&catalogue.status==='reviewed')?data.references?.[catalogue.subject]:undefined
  const wizardQuestions=paper&&set&&(tab==='Generate'?step===2:false)
  const wizardPreview=paper&&set&&(tab==='Saved papers'||tab==='Generate'&&step===3)
  const shownQuestions=set?.items.slice(questionPage*8,questionPage*8+8)??[]
  const diagnostics=coverageReport&&<div className="stack" aria-live="polite">
    <p>{Object.entries(coverageReport.counts).map(([name,value])=>t(name)+': '+value).join(' · ')}</p>
    {coverageReport.shortages.map((row,index)=><p key={index}>{row.category} · {(row.skills??row.types).join(' / ')} · {row.marks} {t('marks')} ·
      {' '+row.available+'/'+row.needed+' '+t('eligible questions')}{row.emptySlots>0&&' · '+row.emptySlots+' '+t('slots with no eligible questions')}</p>)}
    {Boolean(coverageReport.duplicates?.length)&&<p>{t('Duplicate question records')} · {coverageReport.duplicates?.map(ids=>ids.join(', ')).join(' · ')}</p>}
    {coverageReport.issue&&<Alert error>{t(coverageReport.issue)}</Alert>}
  </div>
  return <div className={'stack assessment'+(generating?' assessment-wizard':'')}>
    <PageTitle title="Test Generator" subtitle="Create, review and print Academy examination papers.">
      <Link className="button outline" to="/portal/academics">{t('Academics')}</Link>
    </PageTitle>
    <nav aria-label={t('Test Generator')} className="assessment-tabs">{(['Generate','Question bank','Saved papers','Curriculum and imports'] as const).map(item=>
      <button key={item} className={'button '+(tab===item?'primary':'outline')} aria-pressed={tab===item} onClick={()=>changeTab(item)}>{t(item)}</button>)}</nav>
    {error&&!generating&&<Alert error>{t(error)}</Alert>}{notice&&<Alert>{notice}</Alert>}
    {pending&&<p role="status">{t('Working…')}</p>}
    {tab==='Generate'&&<><ol className="assessment-steps" aria-label={t('Test Generator')}>
      {wizard.map((name,index)=><li key={name}><button type="button" className={step===index?'active':''}
        aria-current={step===index?'step':undefined} disabled={pending||index===1&&!setupReady||index>=2&&!paper}
        onClick={()=>go(index)}>{t(name)}</button></li>)}
    </ol><h2 className="assessment-step-title" ref={wizardHeading} tabIndex={-1}>{t(wizard[step])}</h2></>}
    {tab==='Generate'&&step===0&&<form id="assessment-setup" className="panel stack assessment-step-body" onSubmit={event=>{event.preventDefault();if(setupReady) go(1)}}>
      <div className="assessment-fields">
        <Field label="Class"><select required value={classId} onChange={event=>{preferences({...prefs,classId:event.target.value,subjectId:''});setCoverage([]);startScope(false)}}>
          <option value="">{t('Choose…')}</option>{data.classes.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
        <Field label="Subject"><select required value={subjectId} onChange={event=>{
          const selected=subjects.find(item=>item.id===event.target.value)
          const match=data.catalogues.find(item=>item.status==='reviewed'&&item.subject===subjectKey(selected?.name??''))
          preferences({...prefs,subjectId:event.target.value,catalogue:match?.id??'',medium:match?.textbooks?.[0].medium??'en'})
          setCoverage([]);startScope(false)
        }}><option value="">{t('Choose…')}</option>{subjects.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
        <Field label="Test title"><input required maxLength={120} value={title} onChange={event=>setTitle(event.target.value)} placeholder={t('Monthly assessment')}/></Field>
      </div>
      <details className="assessment-fieldset"><summary>{t('Advanced')}</summary><div className="assessment-fields">
        <Field label="Curriculum"><select value={catalogue.id} onChange={event=>{catalogueChanged(event.target.value);startScope(false)}}>{catalogues.map(item=>
          <option key={item.id} value={item.id}>{item.subject} · {item.edition}</option>)}</select></Field>
        <Field label="Medium"><select value={variant} disabled={supported.length===1} onChange={event=>{
          preferences({...prefs,medium:event.target.value as Question['medium']});setSyllabus('')
        }}>{supported.map(option=><option key={option.id} value={option.id}>{option.label}</option>)}</select></Field>
        <Field label="Academic session"><input required pattern="[0-9]{4}-[0-9]{2}" value={prefs.session} onChange={event=>{
          preferences({...prefs,session:event.target.value});setSyllabus('')
        }}/></Field>
        <Field label="Difficulty"><select value={difficulty} onChange={event=>{setDifficulty(event.target.value as Selection['difficulty']);setCoverageReport(null)}}>
          {['mixed','easy','medium','hard'].map(value=><option key={value} value={value}>{t(value)}</option>)}</select></Field>
        {!mandatory&&!fullBook&&syllabuses.length>0&&<Field label="Syllabus revision"><select value={syllabusId} onChange={event=>setSyllabus(event.target.value)}>
          <option value="">{t('Full syllabus')}</option>
          {syllabuses.map(item=><option key={item.id} value={item.id}>{item.value.revision}</option>)}</select></Field>}
        <Field label="Equivalent sets"><select value={sets} onChange={event=>setSets(Number(event.target.value))}>{[1,2,3].map(value=><option key={value}>{value}</option>)}</select></Field>
        <Field label="Avoid questions from recent finalized papers"><input type="number" min={0} max={10} value={recent} onChange={event=>setRecent(Number(event.target.value))}/></Field>
      </div></details>
      {catalogue.status==='reviewed'&&<Field label="Syllabus mode"><select value={fullBook?'full':prefs.session==='2026-27'?'smart':'session'} onChange={event=>startScope(event.target.value==='full')}>
        <option value={prefs.session==='2026-27'?'smart':'session'}>{prefs.session==='2026-27'?
          t('Reviewed smart syllabus')+(latest?' · '+latest.revision:''):t('Full syllabus')}</option>
        <option value="full">{t('Full Book practice')}</option>
      </select></Field>}
      {fullBook&&<label className="check"><input type="checkbox" checked={confirmed} onChange={event=>setConfirmed(event.target.checked)}/>
        {t('I confirm this practice paper may include topics excluded from the current examination.')}</label>}
      {subjectId&&!subject&&<Alert error>{t('No reviewed curriculum is linked to this subject.')}</Alert>}
      {mathSetup&&<Alert>Mathematics 10th — English Medium. This edition uses the reviewed textbook bank. Check the eligible pool before generating.</Alert>}
      {catalogue.status==='practice'&&<Alert>Original practice materials. Official 2027 curriculum, syllabus and patterns require reviewed sources.</Alert>}
      <fieldset className="assessment-fieldset">
        <legend>{t('Chapter coverage')}</legend>
        <div className="actions"><button type="button" className="button outline" onClick={()=>setCoverage(usefulChapters.map(chapter=>({chapter:chapter.id})))}>{t('Select all')}</button>
          <button type="button" className="button outline" onClick={()=>setCoverage([])}>{t('Clear all')}</button></div>
        <div className="assessment-fields assessment-chapters">{usefulChapters.map(chapter=>{
          const selectable=chapter.detail.filter(visible)
          return <div key={chapter.id}>
          <label className="check"><input type="checkbox" checked={coverage.some(ref=>ref.chapter===chapter.id&&Object.keys(ref).length===1)}
            onChange={event=>setCoverage([...coverage.filter(ref=>ref.chapter!==chapter.id),...(event.target.checked?[{chapter:chapter.id}]:[])])}/>
            <span>{chapter.number}. {chapter.name}</span></label>
          {selectable.length>0&&<details><summary>{t('Topics and exercises')}</summary>{selectable.map(ref=><label className="check" key={JSON.stringify(ref)}><input type="checkbox"
            checked={coverage.some(item=>JSON.stringify(item)===JSON.stringify(ref))}
            onChange={event=>setCoverage(event.target.checked?[...coverage.filter(item=>item.chapter!==chapter.id||Object.keys(item).length>1),ref]:
              coverage.filter(item=>JSON.stringify(item)!==JSON.stringify(ref)))}/>
            <span>{Object.entries(ref).filter(([key])=>key!=='chapter').map(([,value])=>value.startsWith('ex-')
              ?t('Exercise')+' '+value.slice(3).replaceAll('-','.'):value.replaceAll('-',' ')).join(' / ')}</span></label>)}</details>}
        </div>})}</div>
      </fieldset>
    </form>}
    {tab==='Generate'&&step===1&&<Panel title="Paper pattern"><div className="stack assessment-step-body">
      <Field label="Paper pattern"><select value={patternOption?.id??''} onChange={event=>{
        const id=event.target.value;setChosenPattern(id)
        changePattern(scopedPatterns.find(item=>item.id===id)?.value??null)
      }}><option value="">{t('Custom paper')}</option>{scopedPatterns.map(item=>
        <option key={item.id} value={item.id}>{item.value.title} · {item.value.kind}</option>)}</select></Field>
      {catalogue.status==='reviewed'&&catalogue.subject!=='mathematics'&&
        <Alert>{t('Language papers use original practice content. Official prescribed passages and verses are unavailable for export.')}</Alert>}
      {reference&&<details className="assessment-fieldset"><summary>{t('Official 2027 reference')}</summary>
        <ol>{compilePattern(reference).sections.map((section,index)=><li key={index}>
          <strong>{reference.sections[index].title}</strong> {reference.sections[index].instructions}
          <ul>{section.map(({group,headings},position)=><li key={position}>
            {headings.map(heading=>heading.title).join(' · ')} {group.types.join(' / ')} · {group.attempt}/{group.count} × {group.marks}
          </li>)}</ul></li>)}</ol>
      </details>}
      <DailyPattern key={catalogue.id+chosenPattern} value={activePattern} subject={catalogue.subject} chapters={chapters} coverage={selectedChapters} change={changePattern} availability={coverageReport?.availability}/>
      <details className="assessment-fieldset"><summary>{t('Paper options and saved patterns')}</summary>
        <div className="stack">
          <PatternForm value={activePattern} change={changePattern}/>
          {activePattern.kind==='custom'&&<div className="actions">
            <button type="button" className="button outline" disabled={pending} onClick={()=>void perform(async()=>{
              const result=await api<{id:string}>(base+'pattern','POST',{value:{...activePattern,catalogue:catalogue.id}})
              await refresh();setChosenPattern(result.id);setNotice(t('Pattern saved.'))
            })}>{t('Save as new pattern')}</button>
            {patternOption?.id.startsWith('custom-')&&<><button type="button" className="button outline" disabled={pending} onClick={()=>void perform(async()=>{
              await api(base+'pattern','POST',{id:chosenPattern,value:{...activePattern,catalogue:catalogue.id},original:patternOption.value});await refresh();setNotice(t('Pattern saved.'))
            })}>{t('Update saved pattern')}</button>
            <button type="button" className="button outline" disabled={pending} onClick={()=>void perform(async()=>{
              await api(base+'pattern/'+chosenPattern+'/archive','POST');await refresh();setChosenPattern('')
            })}>{t('Archive pattern')}</button></>}
          </div>}
        </div>
      </details>
      <div className="actions">
        <button type="button" className="button outline" disabled={pending||!setupReady} onClick={()=>void checkPool()}>{t('Check eligible pool')}</button>
      </div>
      {diagnostics}
    </div></Panel>}
    {tab==='Question bank'&&<Panel title="Question bank"><div className="stack">
      <div className="assessment-fields">
        <Field label="Curriculum"><select value={bankCatalogue.id} onChange={event=>setBankCatalogue(event.target.value)}>{data.catalogues.map(item=><option key={item.id} value={item.id}>{item.subject} · {item.edition}</option>)}</select></Field>
        <Field label="Medium"><select value={bankVariant} disabled={bankMedia.length===1}
          onChange={event=>setBankMedium(event.target.value as Question['medium'])}>{bankMedia.map(option=>
            <option key={option.id} value={option.id}>{option.label}</option>)}</select></Field>
      </div>
      <Bank key={bankCatalogue.id+bankVariant} catalogue={bankCatalogue} medium={bankVariant}/>
    </div></Panel>}
    {tab==='Saved papers'&&<Panel title="Saved papers"><Load query={history}>{data=><div className="stack">
      {!data.papers.length&&<p>{t('No saved papers yet.')}</p>}
      {data.papers.map(row=><div className="assessment-history" key={row.id}><div><strong>{row.title}</strong><p>{t(row.state)} · v{row.revision}</p></div>
        <button className="button outline" onClick={()=>void perform(async()=>open(await api<SavedPaper>(base+'papers/'+row.id)))} disabled={pending}>{t('Open paper')}</button></div>)}
      <div className="actions">
        {historyPage>0&&<button className="button outline" onClick={()=>setHistoryPage(historyPage-30)}>{t('Previous')}</button>}
        {data.next!==null&&<button className="button outline" onClick={()=>setHistoryPage(data.next!)}>{t('Next')}</button>}
      </div>
    </div>}</Load></Panel>}
    {tab==='Curriculum and imports'&&<Panel title="Curriculum and imports"><div className="stack">
      {data.catalogues.map(item=><details className="assessment-fieldset" key={item.id}>
        <summary>{item.subject} · {item.edition} · {t(item.status)}</summary>
        <p>{item.jurisdiction} · {t('Grade')} {item.grade}{item.curriculumVersion&&' · '+item.curriculumVersion}</p>
        {item.textbooks?.map(book=><p key={book.medium}>{book.medium} · {book.id} · {book.source}</p>)}
        <ol>{item.chapters.map(chapter=><li key={chapter.id}>{chapter.name} <small>{chapter.id}</small></li>)}</ol>
        {item.sources.map(source=><p key={source.id}>{source.url?<a href={source.url} target="_blank" rel="noreferrer">{source.title}</a>:source.title} · {source.authority} · {source.revision} · {source.pages} · {t(source.verification)}</p>)}
        {data.syllabuses.filter(entry=>entry.value.scope.catalogue===item.id).map(entry=><details key={entry.id}><summary>
          {entry.value.scope.session} · {entry.value.scope.medium} · {entry.value.revision} · {entry.value.authoritySource}</summary>
          {entry.value.document&&<p>{entry.value.document.title} · {entry.value.document.authority} · {entry.value.document.pages} ·
            {' SHA-256 '}<code>{entry.value.document.sha256}</code></p>}
          <ul>{entry.value.rules.map((rule,index)=><li key={index}>{rule.effect} · {Object.values(rule.ref).join(' / ')} {rule.type}</li>)}</ul>
        </details>)}
      </details>)}
      {data.languageReconciliation&&<fieldset className="assessment-fieldset stack">
        <legend>{t('Final language bank reconciliation')}</legend>
        <Field label="Prepared language reconciliation JSON"><input type="file" disabled={pending} accept=".json,application/json"
          onChange={event=>{setReleaseFile(event.target.files?.[0]??null);setReleaseReview(null)}}/></Field>
        <div className="actions">
          <button type="button" className="button outline" disabled={pending||!releaseFile} onClick={()=>void perform(async()=>{
            setReleaseReview(null)
            if(releaseFile!.size>4_190_000) throw new Error(t('The reconciliation file is too large.'))
            setReleaseReview(await api<NonNullable<typeof releaseReview>>(base+'language-reconciliation','POST',
              {bundle:JSON.parse(await releaseFile!.text())}))
          })}>{t('Dry-run language reconciliation')}</button>
          <button type="button" className="button primary" disabled={pending||!releaseFile||!releaseReview?.approval||releaseReview.applied}
            onClick={()=>void perform(async()=>{
              const approval=releaseReview!.approval
              setReleaseReview(null)
              await (await import('../Access')).signWithPasskey(true)
              setReleaseReview(await api<NonNullable<typeof releaseReview>>(base+'language-reconciliation','POST',
                {bundle:JSON.parse(await releaseFile!.text()),approval}))
              await refresh()
            })}>{t('Apply reviewed language reconciliation')}</button>
        </div>
        {releaseReview&&<Alert error={releaseReview.report.conflicts.length>0}>
          {t(releaseReview.applied?'Language reconciliation applied':'Language reconciliation dry run')} ·
          {' '+t('Effective selectable')+' '+releaseReview.report.effective}
          <p>{t('Additions')} {releaseReview.report.additions.length} · {t('Updates')} {releaseReview.report.updates.length} ·
            {' '+t('Unchanged')+' '+releaseReview.report.unchanged.length} · {t('Retired')} {releaseReview.report.retired.length}</p>
          {releaseReview.report.conflicts.length>0&&<p>{t('Conflicting IDs')} {releaseReview.report.conflicts.join(', ')}</p>}
          {releaseReview.report.updates.length>0&&<details><summary>{t('Updated source IDs')}</summary><p>{releaseReview.report.updates.join(', ')}</p></details>}
          {releaseReview.report.retired.length>0&&<details><summary>{t('Retired source IDs')}</summary><ul>
            {releaseReview.report.retired.map(row=><li key={row.id}>{row.source} · {row.reason}</li>)}
          </ul></details>}
          {releaseReview.report.aliases.length>0&&<details><summary>{t('Reviewed duplicate mappings')} · {releaseReview.report.aliases.length}</summary>
            <ul>{releaseReview.report.aliases.map(({from,to})=><li key={from}>{from} → {to}</li>)}</ul></details>}
          {releaseReview.report.duplicates.length>0&&<p>{t('Duplicate question records')} ·
            {' '+releaseReview.report.duplicates.map(ids=>ids.join(', ')).join(' · ')}</p>}
        </Alert>}
      </fieldset>}
      <Field label="Versioned JSON dataset"><input type="file" multiple disabled={pending} accept=".json,application/json"
        onChange={event=>{setImportFiles(Array.from(event.target.files??[]));setReport(null)}}/></Field>
      <p>{t('Confirm document applicability and reuse rights before applying an academic import.')}</p>
      <div className="actions">{[false,true].map(apply=><button key={String(apply)} disabled={!importFiles.length||pending||(apply&&(!report||report.applied||report.conflicts.length>0))}
        className={'button '+(apply?'primary':'outline')} onClick={()=>void perform(async()=>{
          setReport(null)
          if(importFiles.length>24||importFiles.some(file=>file.size>178000)) throw new Error(t('Select up to 24 JSON batches below 178 KB each.'))
          const total={received:0,identical:0,conflicts:[] as string[],duplicates:[] as string[][],duplicateScanLimited:false,applied:apply}
          for(const [index,file] of importFiles.entries()) {
            try {
              const batch=await api<typeof total>(base+'import','POST',{apply,data:JSON.parse(await file.text())})
              total.received+=batch.received;total.identical+=batch.identical;total.conflicts.push(...batch.conflicts)
              total.duplicates.push(...batch.duplicates)
              total.duplicateScanLimited ||= batch.duplicateScanLimited
            } catch(error) {
              const message=error instanceof Error?error.message:t('The request could not be completed')
              throw new Error((index+1)+' / '+importFiles.length+' · '+file.name+' · '+message,{cause:error})
            }
          }
          setReport(total);if(apply) await refresh()
        })}>{t(apply?'Apply reviewed import':'Validate import')}</button>)}</div>
      {report&&<Alert error={report.conflicts.length>0}>{t(report.applied?'Import applied':'Dry run complete')} · {t('Entries')} {report.received} · {t('Identical')} {report.identical}
        {report.conflicts.length>0&&<p>{t('Conflicting IDs')} {report.conflicts.join(', ')}</p>}
        {report.duplicates.length>0&&<p>{t('Duplicate question records')} · {[...new Set(report.duplicates.map(ids=>ids.join(', ')))].join(' · ')}</p>}
        {report.duplicateScanLimited&&<p>{t('Duplicate scan limited to the first 1,500 active records in the affected catalogues.')}</p>}</Alert>}
    </div></Panel>}
    {wizardQuestions&&paper&&set&&<section className="panel" aria-labelledby="assessment-question-heading">
      <div className="panel-head"><h2 id="assessment-question-heading" ref={questionHeading} tabIndex={-1}>{t('Review questions')}</h2></div>
      <div className="stack assessment-step-body">
      {mathReview&&<p><strong>Mathematics 10th — English Medium</strong></p>}
      {shownQuestions.map((item,index)=><article className="assessment-bank-item stack" key={item.number}>
        {!mathReview&&(index===0||shownQuestions[index-1].section!==item.section)&&
          <h3>{paperSectionTitle(paper.snapshot,item.section)}</h3>}
        <QuestionContent question={item.question} number={item.number}/>
        <small>{mathReview?mathQuestionLocation(paper.snapshot.generated.catalogue,item.question):
          <>{questionReference(paper.snapshot.generated.catalogue,item.question)} · {item.marks} {t('marks')}</>}</small>
        {paper.state==='draft'&&set.label==='A'&&<div className="actions">
          <label className="check"><input type="checkbox" checked={locked[item.number]===item.question.id} onChange={event=>{
            const next={...locked}
            if(event.target.checked) next[item.number]=item.question.id
            else delete next[item.number]
            setLocked(next)
          }}/>{t('Lock question')}</label>
          {paper.snapshot.generated.sets.length===1&&<>
            <button type="button" className="button outline" disabled={pending||Boolean(locked[item.number])}
              onClick={()=>regenerate(item.number)}>{t('Auto Replace')}</button>
            <button type="button" className="button outline" disabled={pending||Boolean(locked[item.number])}
              aria-haspopup="dialog" onClick={()=>{setError('');setManual(item.number)}}>{t('Choose manually')}</button>
          </>}
        </div>}
        {manual===item.number&&<ReplacementPicker key={item.number} paper={paper} slot={item.number} busy={pending} error={error}
          onChoose={id=>regenerate(item.number,id)} onClose={()=>setManual(null)}/>}
      </article>)}
      {set.items.length>8&&<nav className="actions" aria-label={t('Question pages')}>
        <button type="button" className="button outline" disabled={questionPage===0||pending} onClick={()=>changeQuestionPage(questionPage-1)}>{t('Previous')}</button>
        <span aria-live="polite">{t('Page')} {questionPage+1} / {Math.ceil(set.items.length/8)}</span>
        <button type="button" className="button outline" disabled={(questionPage+1)*8>=set.items.length||pending}
          onClick={()=>changeQuestionPage(questionPage+1)}>{t('Next')}</button>
      </nav>}
      <div className="actions">
        {paper.state==='draft'&&<button type="button" className="button outline" disabled={pending} onClick={()=>regenerate()}>{t('Regenerate unlocked questions')}</button>}
      </div>
    </div></section>}
    {wizardPreview&&paper&&set&&<Panel title="Paper preview"><div className="stack assessment-step-body">
      <div className="assessment-history"><div><h2>{paper.snapshot.meta.title}</h2><p>{t(paper.state)} · v{paper.revision}</p></div>
        <button className="button outline" onClick={()=>tab==='Generate'?go(0):setPaper(null)}>{t('Close preview')}</button></div>
      <div className="assessment-fields">
        <Field label="Paper set"><select value={set.label} onChange={event=>setSetLabel(event.target.value)}>{paper.snapshot.generated.sets.map(item=><option key={item.label}>{item.label}</option>)}</select></Field>
        <Field label="Print layout"><select value={layout} onChange={event=>setLayout(event.target.value as Layout)}>
          <option value="standard">{t('Standard A4')}</option><option value="compact">{t('Compact A4')}</option><option value="two">{t('Two copies per sheet')}</option>
        </select></Field>
        <Field label="Paper formatting"><select value={paper.snapshot.lineSpacing??defaultPaperLineSpacing} disabled={pending}
          onChange={event=>changeLineSpacing(Number(event.target.value) as PaperLineSpacing)}>
          {paperLineSpacings.map((value,index)=><option key={value} value={value}>{t(spacingNames[index])} ({value.toFixed(1)})</option>)}
        </select></Field>
        {paper.snapshot.generated.catalogue.subject!=='mathematics'&&<Field label="DOCX Urdu font">
          <select value={wordFont} onChange={event=>setWordFont(event.target.value as WordUrduFont)}>
            <option>Noto Nastaliq Urdu</option><option value="Arial">Arial (Windows fallback)</option>
          </select>
        </Field>}
        <label className="check"><input type="checkbox" checked={keys} onChange={event=>showKeys(event.target.checked)}/>{t('MCQ answer key')}</label>
      </div>
      <Preview paper={paper} set={set} keys={keys} layout={layout}/>
      <p>{t('For searchable text in a PDF, choose Print and use Save as PDF when your browser offers it.')}</p>
      <div id="assessment-export-actions" tabIndex={-1} className="actions">
        {(['pdf','word','print'] as const).map(kind=><button className="button outline" key={kind} disabled={pending} onClick={()=>void perform(async()=>{
          if(kind==='word') await (await import('./assessment/word')).outputWord(paper.snapshot,set,layout,keys,wordFont)
          else await (await import('./assessment/pdf-print')).outputPdf(paper.snapshot,set,layout,kind,keys)
        })}>{t(kind==='pdf'?'Download PDF':kind==='word'?'Download DOCX':'Print')}</button>)}
        <button className="button outline" disabled={pending} onClick={()=>void perform(async()=>{
          open(await api<SavedPaper>(base+'duplicate','POST',{id:paper.id}));setNotice(t('Draft saved.'))
        })}>{t('Duplicate as draft')}</button>
        {paper.state==='draft'?<button className="button primary" disabled={pending} onClick={()=>void perform(async()=>{
          setPaper(await api<SavedPaper>(base+'finalize','POST',{id:paper.id,revision:paper.revision}));setNotice(t('Paper finalized.'))
        })}>{t('Save Test')}</button>:<button className="button primary" onClick={()=>setScheduling(!scheduling)}>{t('Schedule physical test')}</button>}
      </div>
      {paper.state==='draft'&&<details className="assessment-fieldset"><summary>{t('Edit draft and choose questions')}</summary><div className="stack">
        <form className="stack" key={paper.id+'-'+paper.revision} onSubmit={event=>{
          event.preventDefault()
          const form=new FormData(event.currentTarget)
          const edits=Object.fromEntries([...form.entries()].filter(([key,value])=>key.startsWith('edit-')&&String(value).trim()).map(([key,value])=>[key.slice(5),String(value).trim()]))
          void perform(async()=>{
            setPaper(await api<SavedPaper>(base+'edit','POST',{id:paper.id,revision:paper.revision,title:form.get('title'),
              instructions:form.get('instructions'),date:form.get('date')||undefined,showStudentFields:form.has('student'),edits}))
            setNotice(t('Draft saved.'))
          })
        }}>
          <div className="assessment-fields">
            <Field label="Test title"><input name="title" defaultValue={paper.snapshot.meta.title} required maxLength={120}/></Field>
            <Field label="Test date"><input type="date" name="date" defaultValue={paper.snapshot.meta.date}/></Field>
            <label className="check"><input type="checkbox" name="student" defaultChecked={paper.snapshot.meta.showStudentFields}/>{t('Show student name field')}</label>
          </div>
          <Field label="Paper instructions"><textarea name="instructions" dir="auto" defaultValue={paper.snapshot.meta.instructions} maxLength={1000}/></Field>
          {!textbookMathematics(paper.snapshot.generated.catalogue)&&paper.snapshot.generated.request.pattern.kind==='custom'&&!paper.snapshot.generated.syllabus&&<details><summary>{t('Private text edits')}</summary>
            {paper.snapshot.generated.sets.flatMap(item=>item.items.filter(question=>question.question.type!=='mcq'&&question.question.body.length===1&&question.question.body[0].format==='text')
              .map(question=><Field key={item.label+'-'+question.number} label={item.label+' · '+question.number}>
                <textarea dir="auto" name={'edit-'+item.label+'-'+question.number} maxLength={2200}
                  defaultValue={paper.snapshot.edits?.[item.label+'-'+question.number]} placeholder={question.question.body[0].format==='text'?question.question.body[0].text:undefined}/>
              </Field>))}
          </details>}
          <button className="button outline" disabled={pending}>{t('Save draft edits')}</button>
        </form>
        <button type="button" className="button outline" onClick={()=>{setTab('Generate');go(2)}}>{t('Review questions')}</button>
      </div></details>}
      {scheduling&&paper.state==='final'&&<form className="stack" onSubmit={event=>{
        event.preventDefault()
        const form=new FormData(event.currentTarget)
        void perform(async()=>{
          const result=await api<{id:string}>(base+'schedule','POST',{id:paper.id,day:testDay,students:form.getAll('student'),reminder:form.has('reminder')})
          setTestId(result.id);setScheduling(false)
        })
      }}>
        <Field label="Test date"><input type="date" required value={testDay} onChange={event=>setTestDay(event.target.value)}/></Field>
        <Load query={roster}>{data=><><div className="assessment-fields">{data.students.map(item=><label className="check" key={item.id}>
          <input type="checkbox" name="student" value={item.id} defaultChecked/>{item.name}</label>)}</div>
          {!data.students.length&&<p>{t('No eligible students are enrolled in this subject.')}</p>}
          <label className="check"><input type="checkbox" name="reminder"/>{t('Send scheduled test reminder')}</label>
          <button className="button primary" disabled={pending||!data.students.length}>{t('Save physical test')}</button></>}</Load>
      </form>}
      {testId&&<Link className="button outline" to={'/portal/academics/tests/'+testId}>{t('Open test results')}</Link>}
    </div></Panel>}
    {generating&&<nav className="assessment-wizard-nav actions" aria-label={t('Assessment wizard navigation')}>
      {error&&manual===null&&<p className="assessment-wizard-error" role="alert">{t(error)}</p>}
      <button type="button" className="button outline" disabled={step===0||pending} onClick={()=>go(step-1)}>{t('Back')}</button>
      <span className="assessment-marks" role="status">{step>=2&&paper?paper.snapshot.generated.total:attemptedMarks(activePattern)} {t('marks')}</span>
      {step===0?<button form="assessment-setup" className="button primary" disabled={!setupReady}>{t('Next')} · {t('Pattern')}</button>:
        step===1?<button type="button" className="button primary" disabled={!setupReady||pending} onClick={()=>void newPaper()}>{t('Generate paper')}</button>:
        step===2?<button type="button" className="button primary" disabled={pending} onClick={()=>go(3)}>{t('Next')} · {t('Preview and export')}</button>:
        <button type="button" className="button primary" onClick={()=>{
          const actions=document.getElementById('assessment-export-actions')
          actions?.scrollIntoView({block:'center'});actions?.focus({preventScroll:true})
        }}>{t('Export options')}</button>}
    </nav>}
  </div>
}
