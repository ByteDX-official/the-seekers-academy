import { useTranslation } from 'react-i18next'
import { BookOpen, ClipboardCheck, GraduationCap, Plus } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, Route, Routes, useParams, useSearchParams } from 'react-router-dom'
import { activityTypes } from '../../shared/domain'
import { pkDate } from '../../shared/calendar'
import { api, upload, useApi } from '../api'
import { Alert, asDate, Attachment, Check, check, Checklist, DayChooser, Empty, Field, file, FileField, FormDialog, Input, Load, many, nullable, num, PageTitle, Panel, Select, Status, Textarea, val, ActionForm, statusNames } from '../ui'
import type { Catalogue, StudentsData, Subject } from './model'

type Roster={id:string;name:string;class_id:string;class_name:string;status:string|null;subject_ids:string}
type Activity={id:string;subject_id:string|null;topic:string;remarks:string;internal_notes:string;types:string;selected:string;attachment_id:string|null}
type Homework={id:string;subject_id:string|null;title:string;description:string;due_on:string|null;selected:string;attachment_id:string|null}
type CheckRow={id:string;name:string;status:string;remarks:string}
type Test={id:string;topic:string;day:string;total:number;published_at:number|null;subject:string}
type Template={id:string;name:string;types:string;topic:string;remarks:string;internal_notes:string}
type Desk={templates:Template[];activities:Activity[];assignments:Homework[];roster:Roster[];reports:{student_id:string;version:number}[];tests:Test[];subjects:Subject[]}

function DiaryFields({desk,activity,homework,day,kind}:{desk:Desk;activity?:Activity;homework?:Homework;day:string;kind:'activity'|'homework'}) {
  const {t}=useTranslation()
  const [template,setTemplate]=useState('')
  const chosen=desk.templates.find(row=>row.id===template)
  const [group,setGroup]=useState('')
  const [subject,setSubject]=useState(activity?.subject_id??homework?.subject_id??'')
  const classes=[...new Map(desk.roster.map(row=>[row.class_id,row.class_name]))]
  const matching=desk.roster.filter(row=>(!group||row.class_id===group)&&(!subject||(JSON.parse(row.subject_ids) as string[]).includes(subject)))
  const prior=activity?JSON.parse(activity.selected) as string[]:homework?(JSON.parse(homework.selected) as CheckRow[]).map(row=>row.id):null
  const selected=prior??matching.filter(row=>['present','late'].includes(row.status??'')).map(row=>row.id)
  return <>
    <div className="form-grid"><Field label="Class filter"><select value={group} onChange={e=>{setGroup(e.target.value);setSubject('')}}>
      <option value="">{t("All classes")}</option>{classes.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></Field>
      <Field label="Subject"><select name="subjectId" value={subject} onChange={e=>setSubject(e.target.value)}><option value="">{t("Optional")}</option>
        {desk.subjects.filter(row=>!group||row.class_id===group).map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></Field></div>
    {kind==='activity'?<>
      {!activity&&desk.templates.length>0&&<Field label="Apply saved template"><select value={template} onChange={event=>setTemplate(event.target.value)}><option value="">{t("Choose…")}</option>
        {desk.templates.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></Field>}
      <div key={template} className="stack">
      <fieldset className="fieldset"><legend>{t("Actual activity types")}</legend><Checklist translateItems name="types" items={activityTypes.map(name=>({id:name,name}))} selected={activity||chosen?JSON.parse((activity??chosen)!.types) as string[]:[]}/></fieldset>
      <Input label="Topic" name="topic" initial={activity?.topic??chosen?.topic}/><Textarea label="Published remarks" name="remarks" initial={activity?.remarks??chosen?.remarks}/>
      <details><summary>{t("Private teaching notes")}</summary><Textarea label="Private teaching notes" name="internalNotes" initial={activity?.internal_notes??chosen?.internal_notes}/></details></div>
    </>:<><Input label="Homework title" name="title" initial={homework?.title} required/>
      <Input label="Due date" name="due" type="date" initial={homework?.due_on??''} min={day}/><Textarea label="Assignment description" name="description" initial={homework?.description}/></>}
    <details><summary>{t("Attach material")}</summary><FileField label="Attach material"/></details><fieldset className="fieldset"><legend>{t("Selected students")}</legend><Checklist key={group+':'+subject} name="students" items={matching} selected={selected}/></fieldset>
    {matching.length===0&&<Alert>No students match this selection.</Alert>}
    <Check label="I verified participation for any selected students without check-in" name="exceptions" initial={Boolean(prior)}/>
  </>
}
function DiaryForm({desk,day,activity,homework,kind}:{desk:Desk;day:string;activity?:Activity;homework?:Homework;kind:'activity'|'homework'}) {
  const {t}=useTranslation()
  const editor=useRef<HTMLDetailsElement>(null)
  const [revision,setRevision]=useState(0)
  const id=activity?.id??homework?.id
  const save=async(f:FormData)=>{
      const attachment=file(f)
      const attachmentId=attachment?(await upload(attachment)).id:activity?.attachment_id??homework?.attachment_id??null
      const fields={id,day,kind,subjectId:nullable(f,'subjectId'),students:many(f,'students'),attachmentId,exceptions:check(f,'exceptions')}
      const values=kind==='activity'?{types:many(f,'types'),topic:val(f,'topic'),remarks:val(f,'remarks'),internalNotes:val(f,'internalNotes')}:
        {title:val(f,'title'),description:val(f,'description'),due:nullable(f,'due')}
      return api('/owner/diary','POST',{...fields,...values})
  }
  const content=<DiaryFields desk={desk} day={day} activity={activity} homework={homework} kind={kind}/>
  if(!id) return <details className="quick-diary" ref={editor}><summary>{t(kind==='activity'?'Log activity':'Assign homework')}</summary>
    <ActionForm key={revision} save={save} button="Save draft" onSave={()=>{
      if(editor.current) editor.current.open=false
      setRevision(current=>current+1)
    }}>{content}</ActionForm></details>
  return <FormDialog title={kind==='activity'?'Edit activity':'Edit homework'} label="Edit"
    outline button="Save draft" save={save}>{content}</FormDialog>
}
function HomeworkChecks({homework}:{homework:Homework}) {
  const {t}=useTranslation()
  const rows=JSON.parse(homework.selected) as CheckRow[]
  const options=['assigned','completed','practice',...homework.due_on&&homework.due_on<=pkDate()?['not_submitted']:[]]
  return <details className="homework-checks"><summary>{t('Check homework')}</summary><div className="stack">
    {rows.map(row=><ActionForm key={row.id+':'+row.status} button="Save check" className="compact-action" save={f=>api('/owner/homework/'+homework.id+'/check','POST',{
      studentId:row.id,status:val(f,'status'),remarks:val(f,'remarks'),
    })}>
      <strong>{row.name}</strong><div className="form-grid"><Select label="Verified status" name="status" initial={row.status==='assigned'?'completed':row.status}
        items={[...new Set([...options,row.status])].map(id=>({id,name:statusNames[id]}))}/><Input label="Teacher remarks" name="remarks" initial={row.remarks}/></div>
    </ActionForm>)}
  </div></details>
}
function NewTest({desk}:{desk:Desk}) {
  const {t}=useTranslation()
  const [subject,setSubject]=useState('')
  return <FormDialog title="Schedule physical test" label="New test" icon={<Plus size={17}/>} save={f=>api('/owner/tests','POST',{
    topic:val(f,'topic'),subjectId:val(f,'subjectId'),day:val(f,'day'),total:num(f,'total'),students:many(f,'students'),reminder:check(f,'reminder'),
  })}>
    <Input label="Test topic" name="topic" required/>
    <Field label="Subject"><select name="subjectId" required value={subject} onChange={event=>setSubject(event.target.value)}>
      <option value="">{t("Choose…")}</option>{desk.subjects.map(row=><option key={row.id} value={row.id}>{row.name} · {desk.roster.find(s=>s.class_id===row.class_id)?.class_name??'Class'}</option>)}</select></Field>
    <div className="form-grid"><Input label="Test date" name="day" type="date" initial={pkDate()} required/><Input label="Total marks" name="total" type="number" min={1} required/></div>
    <Check name="reminder" label="Send a reminder the day before the physical test"/>
    <fieldset className="fieldset"><legend>{t("Selected students")}</legend><Checklist name="students" items={desk.roster.filter(row=>(JSON.parse(row.subject_ids) as string[]).includes(subject))}/></fieldset>
  </FormDialog>
}
function DeskPage() {
  const {t,i18n}=useTranslation()
  const [params]=useSearchParams()
  const requestedDay=params.get('day')
  const [day,setDay]=useState(requestedDay&&/^\d{4}-\d{2}-\d{2}$/u.test(requestedDay)?requestedDay:pkDate())
  const query=useApi<Desk>('/owner/academics?day='+day)
  return <Load query={query}>{desk=>{
    const targets=new Set([
      ...desk.activities.flatMap(row=>JSON.parse(row.selected) as string[]),
      ...desk.assignments.flatMap(row=>(JSON.parse(row.selected) as CheckRow[]).map(student=>student.id)),
      ...desk.reports.map(row=>row.student_id),
    ])
    return <div className="stack"><PageTitle title="Academics" subtitle="Record actual learning, verify homework and publish the day’s reports."><DayChooser day={day} onChange={setDay}/><Link className="button outline" to="/portal/school-diary">{t('School diary')}</Link>
      </PageTitle><div className="two-column"><DiaryForm key={day+':activity'} desk={desk} day={day} kind="activity"/><DiaryForm key={day+':homework'} desk={desk} day={day} kind="homework"/></div>
      <div className="two-column">
        <Panel title="Learning diary" icon={<BookOpen size={20}/>} action={<FormDialog title="Save diary template" label="Templates" outline save={f=>api('/owner/diary-templates','POST',{
          name:val(f,'name'),types:many(f,'types'),topic:val(f,'topic'),remarks:val(f,'remarks'),internalNotes:val(f,'internalNotes'),
        })}><Input label="Template name" name="name" required/><Checklist translateItems name="types" items={activityTypes.map(name=>({id:name,name}))}/>
          <Input label="Topic" name="topic"/><Textarea label="Published remarks" name="remarks"/><Textarea label="Private teaching notes" name="internalNotes"/>
        </FormDialog>}>{desk.activities.length?<div className="list">{desk.activities.map(row=><div className="list-row" key={row.id}>
          <span className="feature-icon blue"><BookOpen size={19}/></span><div className="grow"><strong>{row.topic||desk.subjects.find(subject=>subject.id===row.subject_id)?.name||t('Learning activity')}</strong>
            <small>{(JSON.parse(row.types) as string[]).map(type=>t(type)).join(' · ')} · {t('{{count}} selected',{count:(JSON.parse(row.selected) as string[]).length})}</small>{row.remarks&&<p>{row.remarks}</p>}</div>
          <Attachment id={row.attachment_id}/><DiaryForm desk={desk} day={day} activity={row} kind="activity"/>
          <FormDialog title="Remove this diary entry?" label="Remove" outline button="Remove" save={()=>api('/owner/diary/activity/'+row.id,'DELETE')}><p>{t("Publish the day again to correct any previous reports.")}</p></FormDialog>
        </div>)}</div>:<Empty>No activities recorded for this date.</Empty>}</Panel>
        <Panel title="Homework" icon={<ClipboardCheck size={20}/>}>{desk.assignments.length?<div className="list">{desk.assignments.map(row=><div className="list-row" key={row.id}>
          <div className="grow"><strong>{row.title}</strong><small>{row.due_on?t('Due')+' '+asDate(row.due_on,i18n.language):t('No due date')} · {t('{{count}} selected',{count:(JSON.parse(row.selected) as CheckRow[]).length})}</small></div>
          <DiaryForm desk={desk} day={day} homework={row} kind="homework"/>
          <FormDialog title="Remove this homework draft?" label="Remove" outline button="Remove" save={()=>api('/owner/diary/homework/'+row.id,'DELETE')}><p>{t("Publish the day again to correct any previous reports.")}</p></FormDialog><HomeworkChecks homework={row}/>
        </div>)}</div>:<Empty>No homework recorded for this date.</Empty>}</Panel>
      </div>
      <Panel title="Daily closing" icon={<ClipboardCheck size={20}/>} action={<FormDialog title="Publish learning reports" button="Confirm and publish" save={async f=>{
        const students=many(f,'students')
        if(!students.length||!check(f,'confirmed')) throw new Error('Select students and confirm the review')
        for(let index=0;index<students.length;index+=4) {
          await api('/owner/daily-close','POST',{day,students:students.slice(index,index+4),confirmed:true})
        }
      }}><fieldset className="fieldset"><legend>{t("Review selected students")}</legend><Checklist name="students" items={desk.roster.filter(row=>targets.has(row.id))} selected={[...targets]}/></fieldset>
        <Check name="confirmed" label="I reviewed these activities, homework and published remarks"/></FormDialog>}>
        <p className="panel-copy">{t('Students with records: {{students}} · Reports published: {{reports}}',{students:targets.size,reports:desk.reports.length})}</p>
      </Panel>
      <div className="actions"><Link className="button outline" to="/portal/assessment">{t("Test Generator")}</Link></div>
      <div className="two-column"><Panel title="Syllabus & revision" icon={<GraduationCap size={21}/>} action={<Link className="button outline" to="/portal/academics/progress">{t("Open syllabus")}</Link>}>
        <p className="panel-copy">{t("Update cumulative coverage, baseline dates and verified exam preparation.")}</p>
      </Panel><Panel title="Physical tests" icon={<ClipboardCheck size={20}/>} action={<NewTest desk={desk}/>}>
        {desk.tests.length?<div className="list">{desk.tests.map(row=><div className="list-row" key={row.id}>
          <div className="grow"><strong>{row.topic}</strong><small>{row.subject} · {asDate(row.day,i18n.language)} · {t('{{count}} marks',{count:row.total})}</small></div>
          <Status value={row.published_at?'published':'pending'} label={row.published_at?'Published':'Draft'}/>
          <Link className="button outline" to={'/portal/academics/tests/'+row.id}>{t("Results")}</Link></div>)}</div>:<Empty>No physical tests scheduled.</Empty>}
      </Panel></div>
    </div>
  }}</Load>
}
type StudentProgress={editable:boolean;subjects:{id:string;subject:string;percent:number|null;mode:string|null;phase:string|null;baseline_on:string|null;ended_on:string|null;version:string|null}[];
  units:{id:string;student_subject_id:string;title:string;weight:number;completed:number}[];
  revision:{day:string;subject:string;remarks:string}[];overall:{percent:number|null;known:number;total:number}}
function ProgressDetails() {
  const {t,i18n}=useTranslation()
  const {id}=useParams()
  const query=useApi<StudentProgress>('/owner/progress/'+id)
  return <Load query={query}>{data=><div className="stack"><PageTitle title="Syllabus & revision"><Link className="button outline" to="/portal/academics/progress">{t("Select student")}</Link>
      {data.editable&&<FormDialog title="Schedule revision reminder" save={f=>api('/owner/revision-reminders','POST',{studentId:id,day:val(f,'day'),title:val(f,'title')})}>
        <Input label="Reminder date" name="day" type="date" initial={pkDate()} min={pkDate()} required/>
        <Input label="Reminder title" name="title" required/>
      </FormDialog>}
    </PageTitle>
    <Panel title="Current coverage"><p className="panel-copy">{t('Weighted average: {{percent}} · {{known}}/{{total}} subjects with known coverage',{percent:data.overall.percent===null?t('Unknown'):data.overall.percent+'%',known:data.overall.known,total:data.overall.total})}</p>
      {data.subjects.length?<div className="list">{data.subjects.map(row=><div key={row.id} className="coverage-row">
        <div className="coverage-identity"><div><strong><bdi>{row.subject}</bdi>{row.ended_on?' · '+t('Prior enrollment'):''}</strong><small>{t(row.mode==='estimated'?'Estimated':row.mode==='weighted'?'Weighted units':'Unknown')}{row.version?' · '+row.version:''}{row.baseline_on?' · '+t('Baseline')+' '+asDate(row.baseline_on,i18n.language):''}</small></div>
        <strong>{row.percent===null?t('Unknown'):row.percent+'%'}</strong></div>
        <div className="coverage-actions">
        {data.editable&&!row.ended_on&&row.mode!=='weighted'&&row.percent!==100&&<ActionForm key={row.id+':'+row.percent} className="compact-action" button="Save coverage" save={f=>api('/owner/progress','POST',{
          assignments:[row.id],mode:'estimated',percent:nullable(f,'percent')===null?null:num(f,'percent'),phase:row.phase==='completed'?'coverage':row.phase??'coverage',
        })}><Input label="Estimated % (empty for unknown)" name="percent" type="number" min={0} max={100} initial={row.percent??''}/></ActionForm>}
        {data.editable&&!row.ended_on&&<FormDialog title={t('Update {{subject}}',{subject:row.subject})} label="Coverage details" outline save={f=>api('/owner/progress','POST',{
          assignments:[row.id],mode:val(f,'mode'),percent:nullable(f,'percent')===null?null:num(f,'percent'),
          completed:many(f,'completed'),phase:val(f,'phase'),correct:check(f,'correct'),revision:val(f,'revision'),baseline:nullable(f,'baseline'),
        })}>
          <Select label="Coverage mode" name="mode" initial="preserve" items={[{id:'preserve',name:'Keep verified coverage'},{id:'estimated',name:'Owner estimate'},{id:'weighted',name:'Completed weighted units'}]}/>
          <Input label="New estimate (used only in estimate mode)" name="percent" type="number" min={0} max={100} initial={row.percent??''}/>
          {data.units.some(unit=>unit.student_subject_id===row.id)&&<fieldset className="fieldset"><legend>{t("Completed units")}</legend><Checklist name="completed"
            items={data.units.filter(unit=>unit.student_subject_id===row.id).map(unit=>({id:unit.id,name:unit.title+' · '+t('Weight')+' '+unit.weight}))}
            selected={data.units.filter(unit=>unit.student_subject_id===row.id&&unit.completed).map(unit=>unit.id)}/></fieldset>}
          <Select label="Preparation phase" name="phase" initial={row.phase??'coverage'} items={[{id:'coverage',name:'Syllabus coverage'},{id:'completed',name:'Syllabus completed'},{id:'revision',name:'Revision and practice'},{id:'exam',name:'Final exam preparation'}]}/>
          <Input label="Documented baseline date" name="baseline" type="date" initial={row.baseline_on??''} max={pkDate()}/>
          <Textarea label="Actual revision or practice" name="revision"/><Check label="Confirm a coverage correction or change of mode" name="correct"/>
        </FormDialog>}
        </div>
      </div>)}</div>:<Empty>No subjects assigned.</Empty>}
    </Panel>
    <Panel title="Revision history">{data.revision.length?<div className="list">{data.revision.map((row,index)=><div className="list-row" key={row.day+index}>
      <div className="grow"><strong>{row.subject}</strong><p>{row.remarks}</p></div><time>{asDate(row.day,i18n.language)}</time></div>)}</div>:<Empty/>}</Panel>
  </div>}</Load>
}
function BulkProgress({students}:{students:StudentsData['students']}) {
  const {t}=useTranslation()
  const [selected,setSelected]=useState('')
  const [subject,setSubject]=useState('')
  const [version,setVersion]=useState('')
  const [mode,setMode]=useState('estimated')
  const catalogue=useApi<Catalogue>('/owner/settings')
  const roster=students.filter(row=>row.class_id===selected&&row.status==='active')
  const subjects=catalogue.data?.subjects.filter(row=>row.class_id===selected)??[]
  const versions=catalogue.data?.versions.filter(row=>row.subject_id===subject)??[]
  const units=catalogue.data?.units.filter(row=>row.version_id===version)??[]
  return <FormDialog title="Bulk syllabus coverage" save={async f=>{
    const selectedStudents=many(f,'students')
    if(!selectedStudents.length) throw new Error('Select one or more students')
    const enrolled=await Promise.all(selectedStudents.map(id=>api<{subjects:{id:string;subject_id:string;version_id:string|null}[]}>('/owner/students/'+id)))
    const assignments=enrolled.map(row=>row.subjects.find(entry=>entry.subject_id===subject))
    if(assignments.some(row=>!row || (mode==='weighted' && row.version_id!==version))) throw new Error('Check that students share the selected subject and curriculum')
    const keys=assignments.map(row=>row!.id)
    for(let index=0;index<keys.length;index+=6) {
      await api('/owner/progress','POST',{assignments:keys.slice(index,index+6),mode,completed:many(f,'units'),
        percent:mode==='estimated'?num(f,'percent'):null,phase:val(f,'phase'),correct:check(f,'correct')})
    }
  }}>
    <Field label="Class filter"><select value={selected} onChange={e=>{setSelected(e.target.value);setSubject('');setVersion('')}}>
      <option value="">{t("Choose…")}</option>{catalogue.data?.classes.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></Field>
    <Field label="Subject"><select value={subject} onChange={e=>{setSubject(e.target.value);setVersion('')}} required>
      <option value="">{t("Choose…")}</option>{subjects.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></Field>
    <Checklist key={selected} name="students" items={roster}/>
    <Field label="Coverage mode"><select value={mode} onChange={e=>setMode(e.target.value)}><option value="estimated">{t("Owner estimate")}</option><option value="weighted">{t("Weighted units")}</option></select></Field>
    {mode==='estimated'?<Input label="Verified estimated coverage %" name="percent" type="number" min={0} max={100} required/>:<>
      <Field label="Curriculum version"><select value={version} onChange={e=>setVersion(e.target.value)} required><option value="">{t("Choose…")}</option>
        {versions.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></Field>
      <fieldset className="fieldset"><legend>{t("Completed units for all selected learners")}</legend><Checklist key={version} name="units"
        items={units.map(row=>({id:row.id,name:row.title}))}/></fieldset>
    </>}
    <Select label="Preparation phase" name="phase" initial="coverage" items={[{id:'coverage',name:'Coverage'},{id:'revision',name:'Revision'},{id:'exam',name:'Exam preparation'}]}/>
    <Check name="correct" label="Confirm corrections or coverage mode changes"/>
  </FormDialog>
}
function ProgressList() {
  const {t}=useTranslation()
  const [search,setSearch]=useState('')
  const [before,setBefore]=useState('')
  const roster=useApi<StudentsData>('/owner/students?q='+encodeURIComponent(search)+'&before='+encodeURIComponent(before))
  return <div className="stack"><PageTitle title="Syllabus & revision"><BulkProgress students={roster.data?.students??[]}/></PageTitle><Panel title="Select a student"><div className="filter-bar"><input type="search" placeholder={t("Search students")} aria-label={t("Search students")} value={search} onChange={e=>{setBefore('');setSearch(e.target.value)}}/></div>
    <Load query={roster}>{data=>data.students.length?<div className="list">{data.students.map(row=><Link className="list-row" key={row.id} to={'/portal/academics/progress/'+row.id}><strong className="grow">{row.name}</strong><span>{row.class_name}</span></Link>)}
    {data.next&&<button className="button outline" onClick={()=>setBefore(data.next??'')}>{t("Next page")}</button>}</div>:<Empty/>}</Load></Panel></div>
}
function TestDetails() {
  const {t,i18n}=useTranslation()
  const {id}=useParams()
  const query=useApi<{test:Test;results:{id:string;name:string;status:string;marks:number|null;remarks:string}[]}>('/owner/tests/'+id)
  return <Load query={query}>{data=><div className="stack"><PageTitle translateTitle={false} title={data.test.topic} subtitle={asDate(data.test.day,i18n.language)+' · '+t('{{count}} total marks',{count:data.test.total})}>
    <FormDialog title="Publish physical test results" button="Confirm publish" save={()=>api('/owner/tests/'+id+'/publish','POST',{confirmed:true})}>
      <p>{t("Publish the verified marks and statuses to the selected students and guardians. Draft entries remain private.")}</p>
    </FormDialog></PageTitle>
    <Panel title="Results"><div className="list">{data.results.map(row=><div className="list-row" key={row.id}>
      <div className="grow"><strong>{row.name}</strong><small>{row.remarks}</small></div>{row.status==='scored'?<strong>{row.marks} / {data.test.total}</strong>:<Status value={row.status}/>}
      {data.test.day<=pkDate()&&<ActionForm key={row.id+':'+row.status+':'+row.marks} className="compact-action" button="Save result" save={f=>{
        const status=val(f,'status')
        return api('/owner/tests/'+id+'/result','PUT',{studentId:row.id,status,marks:status==='scored'&&nullable(f,'marks')!==null?num(f,'marks'):null,remarks:val(f,'remarks')})
      }}><div className="form-grid"><Input label="Obtained marks" name="marks" type="number" min={0} max={data.test.total} initial={row.marks??''}/>
        <Select label="Test status" name="status" initial={row.status==='pending'?'scored':row.status} items={[{id:'pending',name:'Pending'},{id:'scored',name:'Scored'},{id:'absent',name:'Absent'},{id:'not_assessed',name:'Not assessed'}]}/></div>
        <details><summary>{t('Remarks')}</summary><Textarea label="Remarks" name="remarks" initial={row.remarks}/></details>
      </ActionForm>}
    </div>)}</div></Panel></div>}</Load>
}
export default function Academics() {
  return <Routes><Route index element={<DeskPage/>}/><Route path="progress" element={<ProgressList/>}/><Route path="progress/:id" element={<ProgressDetails/>}/><Route path="tests/:id" element={<TestDetails/>}/></Routes>
}
