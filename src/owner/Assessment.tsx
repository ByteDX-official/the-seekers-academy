import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { pkDate } from '../../shared/calendar'
import { latestSyllabus } from '../../shared/assessment/provenance'
import { compilePattern } from '../../shared/assessment/pattern-layout'
import { attemptedMarks, eligibility, matchesGroup, sameScope } from '../../shared/assessment/engine'
import type { PaperSet } from '../../shared/assessment/engine'
import type { SavedPaper } from '../../shared/assessment/paper'
import type { Catalogue, Coordinate, PaperMeta, Pattern, Question, Selection, Syllabus } from '../../shared/assessment/schema'
import { api, queryClient, useApi } from '../api'
import { Alert, Field, Load, PageTitle, Panel } from '../ui'
import Bank from './assessment/Bank'
import PatternForm from './assessment/PatternForm'
import { defaultPattern } from '../../shared/assessment/practice-pattern'
import { previewDocument } from './assessment/render'
import type { Layout } from './assessment/render'
import './assessment/assessment.css'

const base='/owner/assessment/'
type Option={id:string;name:string}
type Resources={classes:Option[];subjects:(Option&{class_id:string})[];catalogues:Catalogue[];
  patterns:{id:string;value:Pattern}[];syllabuses:{id:string;value:Syllabus}[]}
type History={papers:{id:string;title:string;state:string;revision:number;updated_at:number}[];next:number|null}
type Tab='Generate'|'Question bank'|'Saved papers'|'Curriculum and imports'
const defaults={classId:'grade-10',subjectId:'',catalogue:'',medium:'en' as Question['medium'],session:'2026-27'}
const questionCountLabels:Record<string,string>={mcq:'MCQ count',short:'Short-question count',long:'Long-question count'}
const mediumOptions=[{id:'en',label:'English'},{id:'ur',label:'اردو'},{id:'bilingual',label:'English / اردو'}] as const
function remembered():typeof defaults {
  try {
    const previous=JSON.parse(localStorage.getItem('academy-assessment-selection')??'null') as Partial<typeof defaults>|null
    return {...defaults,...previous}
  } catch {return defaults}
}
function Preview({paper,set,keys}:{paper:SavedPaper;set:PaperSet;keys:boolean}) {
  const ref=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const node=ref.current
    if(!node) return
    node.replaceChildren(previewDocument(paper.snapshot,set,keys))
    return ()=>node.replaceChildren()
  },[paper,set,keys])
  return <div className="assessment-preview" ref={ref}/>
}
export default function Assessment() {
  const resources=useApi<Resources>(base+'catalogue')
  return <Load query={resources}>{data=><AssessmentView data={data} refresh={()=>resources.refetch()}/>}</Load>
}

function AssessmentView({data,refresh}:{data:Resources;refresh:()=>Promise<unknown>}) {
  const {t}=useTranslation()
  const [tab,setTab]=useState<Tab>('Generate')
  const [prefs,setPrefs]=useState(remembered)
  const [title,setTitle]=useState('')
  const [coverage,setCoverage]=useState<Coordinate[]>([])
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
  const [layout,setLayout]=useState<Layout>('standard')
  const [keys,showKeys]=useState(false)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [coverageReport,setCoverageReport]=useState<Record<string,number>|null>(null)
  const [pending,setPending]=useState(false)
  const guard=useRef(false)
  const [historyPage,setHistoryPage]=useState(0)
  const history=useApi<History>(base+'papers?offset='+historyPage,tab==='Saved papers')
  const [testDay,setTestDay]=useState(pkDate())
  const [scheduling,setScheduling]=useState(false)
  const [testId,setTestId]=useState('')
  const [importFile,setImportFile]=useState<File|null>(null)
  const [report,setReport]=useState<{received:number;identical:number;conflicts:string[];applied:boolean}|null>(null)
  const classId=data.classes.some(item=>item.id===prefs.classId)?prefs.classId:''
  const subjects=data.subjects.filter(item=>item.class_id===classId)
  const subjectId=subjects.some(item=>item.id===prefs.subjectId)?prefs.subjectId:''
  const catalogue=data.catalogues.find(item=>item.id===prefs.catalogue)??data.catalogues[0]
  const supported=mediumOptions.filter(option=>catalogue.textbooks?.length
    ?catalogue.textbooks.some(book=>book.medium===option.id)
    :catalogue.subject==='english'?option.id==='en':catalogue.subject==='urdu'?option.id==='ur':true)
  const variant=supported.some(option=>option.id===prefs.medium)?prefs.medium:supported[0].id
  const syllabuses=data.syllabuses.filter(row=>row.value.scope.catalogue===catalogue.id&&
    row.value.scope.session===prefs.session&&row.value.scope.medium===variant)
  const mandatory=catalogue.status==='reviewed'&&catalogue.grade===10&&prefs.session==='2026-27'
  const latest=mandatory?latestSyllabus(catalogue,scope(),syllabuses.map(row=>row.value)):null
  const startingPattern=catalogue.status==='reviewed'?data.patterns.find(item=>item.id===(catalogue.subject==='mathematics'
    ?'pectaa-maths-chapter-review':catalogue.subject==='urdu'?'pectaa-urdu-chapter-review':'pectaa-language-chapter-review'))?.value??defaultPattern:defaultPattern
  const subjectPatterns=catalogue.status==='reviewed'?['pectaa-'+catalogue.subject+'-original-practice',
    ...(catalogue.subject==='mathematics'?['pectaa-mathematics-daily']:[])]:[]
  const scopedPatterns=data.patterns.filter(item=>item.value.official?sameScope(item.value.official.scope,scope())
    :!item.id.startsWith('pectaa-')||item.value===startingPattern||subjectPatterns.includes(item.id))
  const patternOption=scopedPatterns.find(item=>item.id===chosenPattern)
  const activePattern=patternOption?.value.official?patternOption.value:currentPattern?.kind==='custom'?currentPattern:startingPattern
  const quickCounts=activePattern.kind==='custom'&&activePattern.sections.every(section=>!section.choices?.length&&
    section.groups.every(group=>!group.slots?.length&&!group.chapters.length&&group.attempt===group.count&&
      group.types.length===1&&Boolean(questionCountLabels[group.types[0]])))
  const set=paper?.snapshot.generated.sets.find(item=>item.label===setLabel)??paper?.snapshot.generated.sets[0]
  const roster=useApi<{students:Option[]}>(base+'roster?'+new URLSearchParams({subject:paper?.snapshot.meta.subjectId??'',day:testDay}),Boolean(scheduling&&paper&&testDay))
  const selectedChapters=coverage.filter(ref=>catalogue.chapters.some(chapter=>chapter.id===ref.chapter))
  function scope(){return {catalogue:catalogue.id,session:prefs.session,exam:Number(prefs.session.slice(0,4))+1,medium:variant}}
  function makeRequest():Selection {
    return {scope:scope(),coverage:selectedChapters,syllabus:mandatory?latest?.id:syllabusId||undefined,pattern:activePattern,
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
    setPaper(value);setSetLabel('A');setLocked({});showKeys(false);setManual(null);setScheduling(false);setTestId('')
  }
  async function newPaper() {
    await perform(async()=>{
      const request=makeRequest()
      const meta:PaperMeta={classId,subjectId,title:title.trim(),showStudentFields:true,instructions:''}
      const patternId=patternOption?.value.official?patternOption.id:undefined
      const result=await api<SavedPaper>(base+'generate','POST',{meta,request:{...request,locked:{},...(patternId?{pattern:undefined}:{})},patternId})
      open(result);setNotice(t('Draft saved.'))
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
        const current=set.items.find(item=>item.number===number)
        if(choice) request.locked[number]=choice
        else if(current) {delete request.locked[number];request.exclude.push(current.question.equivalent)}
      }
      const id=data.patterns.find(entry=>entry.value.kind!=='custom'&&JSON.stringify(entry.value)===JSON.stringify(generated.request.pattern))?.id
      const saved=await api<SavedPaper>(base+'generate','POST',{meta,request:{...request,...(id?{pattern:undefined}:{})},patternId:id,previous:{id:paper.id,revision:paper.revision}})
      setPaper(saved);setManual(null);setNotice(t('Draft saved.'))
    })
  }
  const changeTab=(next:Tab)=>{setTab(next);setError('');setNotice('')}
  return <div className="stack assessment">
    <PageTitle title="Test Generator" subtitle="Create, review and print Academy examination papers.">
      <Link className="button outline" to="/portal/academics">{t('Academics')}</Link>
    </PageTitle>
    <nav aria-label={t('Test Generator')} className="assessment-tabs">{(['Generate','Question bank','Saved papers','Curriculum and imports'] as const).map(item=>
      <button key={item} className={'button '+(tab===item?'primary':'outline')} aria-pressed={tab===item} onClick={()=>changeTab(item)}>{t(item)}</button>)}</nav>
    {error&&<Alert error>{t(error)}</Alert>}{notice&&<Alert>{notice}</Alert>}
    {pending&&<p role="status">{t('Working…')}</p>}
    {tab==='Generate'&&<Panel title="New paper"><form className="stack" onSubmit={event=>{event.preventDefault();void newPaper()}}>
      <div className="assessment-fields">
        <Field label="Class"><select required value={classId} onChange={event=>preferences({...prefs,classId:event.target.value,subjectId:''})}>
          <option value="">{t('Choose…')}</option>{data.classes.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
        <Field label="Subject"><select required value={subjectId} onChange={event=>{
          const selected=subjects.find(item=>item.id===event.target.value)
          const match=data.catalogues.find(item=>selected&&(selected.name.toLowerCase()===item.subject||
            (item.subject==='mathematics'&&/^maths?$/iu.test(selected.name))||
            (item.subject==='urdu'&&selected.name==='اردو')))
          preferences({...prefs,subjectId:event.target.value,catalogue:match?.id??prefs.catalogue,medium:match?.textbooks?.[0].medium??prefs.medium})
          if(match?.id!==prefs.catalogue){setCoverage([]);setSyllabus('');setChosenPattern('');editPattern(null)}
        }}><option value="">{t('Choose…')}</option>{subjects.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
        <Field label="Test title"><input required maxLength={120} value={title} onChange={event=>setTitle(event.target.value)} placeholder={t('Monthly assessment')}/></Field>
        <Field label="Curriculum"><select value={catalogue.id} onChange={event=>catalogueChanged(event.target.value)}>{data.catalogues.map(item=>
          <option key={item.id} value={item.id}>{item.subject} · {item.edition}</option>)}</select></Field>
        <Field label="Medium"><select value={variant} disabled={supported.length===1} onChange={event=>{
          preferences({...prefs,medium:event.target.value as Question['medium']});setSyllabus('')
        }}>{supported.map(option=><option key={option.id} value={option.id}>{option.label}</option>)}</select></Field>
        <Field label="Academic session"><input required pattern="[0-9]{4}-[0-9]{2}" value={prefs.session} onChange={event=>{
          preferences({...prefs,session:event.target.value});setSyllabus('')
        }}/></Field>
        <Field label="Syllabus mode"><select value={mandatory?latest?.id??'':syllabusId} disabled={mandatory} onChange={event=>setSyllabus(event.target.value)}>
          {(!mandatory||!latest)&&<option value="">{t(mandatory?'Reviewed syllabus pending':catalogue.status==='reviewed'?'Full syllabus':'Original practice scope')}</option>}
          {(mandatory?syllabuses.filter(entry=>entry.id===latest?.id):syllabuses).map(item=><option key={item.id} value={item.id}>{t('Reviewed smart syllabus')} · {item.value.revision}</option>)}</select></Field>
        <Field label="Difficulty"><select value={difficulty} onChange={event=>setDifficulty(event.target.value as Selection['difficulty'])}>
          {['mixed','easy','medium','hard'].map(value=><option key={value} value={value}>{t(value)}</option>)}</select></Field>
        <Field label="Paper pattern"><select value={patternOption?.id??''} onChange={event=>{
          const id=event.target.value;setChosenPattern(id)
          editPattern(data.patterns.find(item=>item.id===id)?.value??null)
        }}><option value="">{t('Custom paper')}</option>{scopedPatterns.map(item=><option key={item.id} value={item.id}>{item.value.title} · {item.value.kind}</option>)}</select></Field>
      </div>
      {quickCounts&&<div className="assessment-fields">{activePattern.sections.flatMap((section,index)=>section.groups.map((group,position)=>
        <Field key={index+':'+position} label={questionCountLabels[group.types[0]]}><input type="number" min={1} max={40}
          value={group.count} onChange={event=>{
            const count=event.target.valueAsNumber
            if(!Number.isInteger(count)||count<1||count>40) return
            editPattern({...activePattern,sections:activePattern.sections.map((entry,i)=>i===index
              ?{...entry,groups:entry.groups.map((row,j)=>j===position?{...row,count,attempt:count}:row)}:entry)})
          }}/></Field>))}</div>}
      {catalogue.status==='practice'&&<Alert>Original practice materials. Official 2027 curriculum, syllabus and patterns require reviewed sources.</Alert>}
      <fieldset className="assessment-fieldset">
        <legend>{t('Chapter coverage')}</legend>
        <div className="actions"><button type="button" className="button outline" onClick={()=>setCoverage(catalogue.chapters.map(chapter=>({chapter:chapter.id})))}>{t('Select all')}</button>
          <button type="button" className="button outline" onClick={()=>setCoverage([])}>{t('Clear all')}</button></div>
        <div className="assessment-fields">{catalogue.chapters.map(chapter=>{
          const selectable=chapter.detail.filter(ref=>!ref.item&&!ref.part&&!ref.section&&(!ref.topic||!ref.exercise))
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
      <details className="assessment-fieldset"><summary>{t('Paper options and saved patterns')} · {attemptedMarks(activePattern)} {t('marks')}</summary>
        <div className="stack">
          <div className="assessment-fields">
            <Field label="Equivalent sets"><select value={sets} onChange={event=>setSets(Number(event.target.value))}>{[1,2,3].map(value=><option key={value}>{value}</option>)}</select></Field>
            <Field label="Avoid questions from recent finalized papers"><input type="number" min={0} max={10} value={recent} onChange={event=>setRecent(Number(event.target.value))}/></Field>
          </div>
          <PatternForm value={activePattern} change={editPattern}/>
          {activePattern.kind==='custom'&&<div className="actions">
            <button type="button" className="button outline" disabled={pending} onClick={()=>void perform(async()=>{
              const result=await api<{id:string}>(base+'pattern','POST',{value:activePattern})
              await refresh();setChosenPattern(result.id);setNotice(t('Pattern saved.'))
            })}>{t('Save as new pattern')}</button>
            {patternOption?.id.startsWith('custom-')&&<><button type="button" className="button outline" disabled={pending} onClick={()=>void perform(async()=>{
              await api(base+'pattern','POST',{id:chosenPattern,value:activePattern,original:patternOption.value});await refresh();setNotice(t('Pattern saved.'))
            })}>{t('Update saved pattern')}</button>
            <button type="button" className="button outline" disabled={pending} onClick={()=>void perform(async()=>{
              await api(base+'pattern/'+chosenPattern+'/archive','POST');await refresh();setChosenPattern('')
            })}>{t('Archive pattern')}</button></>}
          </div>}
        </div>
      </details>
      <div className="actions">
        <button className="button primary" disabled={pending||!selectedChapters.length||Boolean(mandatory&&!latest)}>{t('Generate paper')}</button>
        <button type="button" className="button outline" disabled={pending||!selectedChapters.length||Boolean(mandatory&&!latest)} onClick={()=>void perform(async()=>{
          const data=await api<{counts:Record<string,number>}>(base+'eligibility','POST',makeRequest())
          setCoverageReport(data.counts)
        })}>{t('Check eligible pool')}</button>
      </div>
      {coverageReport&&<p role="status">{Object.entries(coverageReport).map(([key,value])=>t(key)+': '+value).join(' · ')}</p>}
    </form></Panel>}
    {tab==='Question bank'&&<Panel title="Question bank"><div className="stack">
      <div className="assessment-fields">
        <Field label="Curriculum"><select value={catalogue.id} onChange={event=>catalogueChanged(event.target.value)}>{data.catalogues.map(item=><option key={item.id} value={item.id}>{item.subject} · {item.edition}</option>)}</select></Field>
        <Field label="Medium"><select value={variant} disabled={supported.length===1}
          onChange={event=>preferences({...prefs,medium:event.target.value as Question['medium']})}>{supported.map(option=>
            <option key={option.id} value={option.id}>{option.label}</option>)}</select></Field>
      </div>
      <Bank key={catalogue.id+variant} catalogue={catalogue} medium={variant}/>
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
      <Field label="Versioned JSON dataset"><input type="file" accept=".json,application/json" onChange={event=>{setImportFile(event.target.files?.[0]??null);setReport(null)}}/></Field>
      <p>{t('Confirm document applicability and reuse rights before applying an academic import.')}</p>
      <div className="actions">{[false,true].map(apply=><button key={String(apply)} disabled={!importFile||pending||(apply&&(!report||report.conflicts.length>0))}
        className={'button '+(apply?'primary':'outline')} onClick={()=>void perform(async()=>{
          if(!importFile||importFile.size>178000) throw new Error(t('Use a JSON batch below 178 KB.'))
          const report=await api<{received:number;identical:number;conflicts:string[];applied:boolean}>(base+'import','POST',{apply,data:JSON.parse(await importFile.text())})
          setReport(report);if(apply) await refresh()
        })}>{t(apply?'Apply reviewed import':'Validate import')}</button>)}</div>
      {report&&<Alert error={report.conflicts.length>0}>{t(report.applied?'Import applied':'Dry run complete')} · {t('Entries')} {report.received} · {t('Identical')} {report.identical}
        {report.conflicts.length>0&&<p>{t('Conflicting IDs')} {report.conflicts.join(', ')}</p>}</Alert>}
    </div></Panel>}
    {paper&&set&&(tab==='Generate'||tab==='Saved papers')&&<Panel title="Paper preview"><div className="stack">
      <div className="assessment-history"><div><h2>{paper.snapshot.meta.title}</h2><p>{t(paper.state)} · v{paper.revision}</p></div>
        <button className="button outline" onClick={()=>setPaper(null)}>{t('Close preview')}</button></div>
      <div className="assessment-fields">
        <Field label="Paper set"><select value={set.label} onChange={event=>setSetLabel(event.target.value)}>{paper.snapshot.generated.sets.map(item=><option key={item.label}>{item.label}</option>)}</select></Field>
        <Field label="Print layout"><select value={layout} onChange={event=>setLayout(event.target.value as Layout)}>
          <option value="standard">{t('Standard A4')}</option><option value="compact">{t('Compact A4')}</option><option value="two">{t('Two copies per sheet')}</option>
        </select></Field>
        <label className="check"><input type="checkbox" checked={keys} onChange={event=>showKeys(event.target.checked)}/>{t('MCQ answer key')}</label>
      </div>
      <Preview paper={paper} set={set} keys={keys}/>
      <p>{t('For searchable text in a PDF, choose Print and use Save as PDF when your browser offers it.')}</p>
      <div className="actions">
        {(['pdf','word','print'] as const).map(kind=><button className="button outline" key={kind} disabled={pending} onClick={()=>void perform(async()=>{
          if(kind==='word') await (await import('./assessment/word')).outputWord(paper.snapshot,set,layout,keys)
          else await (await import('./assessment/pdf-print')).outputPdf(paper.snapshot,set,layout,kind,keys)
        })}>{t(kind==='pdf'?'Download PDF':kind==='word'?'Download DOCX':'Print')}</button>)}
        <button className="button outline" disabled={pending} onClick={()=>void perform(async()=>{
          open(await api<SavedPaper>(base+'duplicate','POST',{id:paper.id}));setNotice(t('Draft saved.'))
        })}>{t('Duplicate as draft')}</button>
        {paper.state==='draft'?<button className="button primary" disabled={pending} onClick={()=>void perform(async()=>{
          setPaper(await api<SavedPaper>(base+'finalize','POST',{id:paper.id,revision:paper.revision}));setNotice(t('Paper finalized.'))
        })}>{t('Finalize saved draft')}</button>:<button className="button primary" onClick={()=>setScheduling(!scheduling)}>{t('Schedule physical test')}</button>}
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
            <label className="check"><input type="checkbox" name="student" defaultChecked={paper.snapshot.meta.showStudentFields}/>{t('Show name and roll number fields')}</label>
          </div>
          <Field label="Paper instructions"><textarea name="instructions" dir="auto" defaultValue={paper.snapshot.meta.instructions} maxLength={1000}/></Field>
          {paper.snapshot.generated.request.pattern.kind==='custom'&&!paper.snapshot.generated.syllabus&&<details><summary>{t('Private text edits')}</summary>
            {paper.snapshot.generated.sets.flatMap(item=>item.items.filter(question=>question.question.type!=='mcq'&&question.question.body.length===1&&question.question.body[0].format==='text')
              .map(question=><Field key={item.label+'-'+question.number} label={item.label+' · '+question.number}>
                <textarea dir="auto" name={'edit-'+item.label+'-'+question.number} maxLength={2200}
                  defaultValue={paper.snapshot.edits?.[item.label+'-'+question.number]} placeholder={question.question.body[0].format==='text'?question.question.body[0].text:undefined}/>
              </Field>))}
          </details>}
          <button className="button outline" disabled={pending}>{t('Save draft edits')}</button>
        </form>
        <button className="button outline" disabled={pending} onClick={()=>regenerate()}>{t('Regenerate unlocked questions')}</button>
        {set.label==='A'&&set.items.map(item=><div key={item.number} className="assessment-history">
          <label className="check"><input type="checkbox" checked={locked[item.number]===item.question.id} onChange={event=>{
            const values={...locked}
            if(event.target.checked) values[item.number]=item.question.id
            else delete values[item.number]
            setLocked(values)
          }}/>{t('Lock question')} {item.number} · {item.question.type}</label>
          {paper.snapshot.generated.sets.length===1&&<div className="actions">
            <button className="button outline" disabled={pending||Boolean(locked[item.number])} onClick={()=>regenerate(item.number)}>{t('Replace')}</button>
            <button className="button outline" disabled={pending||Boolean(locked[item.number])} onClick={()=>setManual(manual===item.number?null:item.number)}>{t('Choose manually')}</button>
          </div>}
        </div>)}
        {manual!==null&&<Bank key={manual} catalogue={paper.snapshot.generated.catalogue} medium={paper.snapshot.generated.request.scope.medium}
          onChoose={id=>regenerate(manual,id)} attempted={set.items[manual-1]?.question.id} eligible={question=>{
            const generated=paper.snapshot.generated
            const slot=set.items[manual-1]
            const {group}=compilePattern(generated.request.pattern).sections[slot.section][slot.group]
            const position=set.items.slice(0,manual-1).filter(item=>item.section===slot.section&&item.group===slot.group).length
            return matchesGroup(question,group,position)&&eligibility(question,generated.request,generated.syllabus,generated.catalogue)==='eligible'
          }}/>}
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
  </div>
}
