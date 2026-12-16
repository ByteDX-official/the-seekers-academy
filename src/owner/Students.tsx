import { ArrowRight, CirclePlus, Clipboard, QrCode, Upload, UserPlus, Users } from 'lucide-react'
import { useState } from 'react'
import { Link, Route, Routes, useParams } from 'react-router-dom'
import { pkDate } from '../../shared/calendar'
import { api, invalidate, useApi } from '../api'
import { signWithPasskey } from '../Access'
import { ActionForm, Alert, asDate, Check, check, Checklist, DialogBox, Empty, Field, FormDialog, initials, Input, Load, nullable, num, many, PageTitle, Panel, Select, Status, toPaisa, val } from '../ui'
import type { Catalogue, Student, StudentsData } from './model'

type Enrollment={id:string;class_name:string;started_on:string;ended_on:string|null}
type Detail={student:Student;enrollments:Enrollment[];subjects:{id:string;subject_id:string;name:string;percent:number|null}[];fee:FeePlan|null}
type FeePlan={anchor:number;due_window:number;amount:number;discount:number;starts_on:string;paid_through:string|null}
function selectedSubjects(f:FormData) {
  return many(f,'subjects').map(subjectId=>({
    subjectId,versionId:nullable(f,'version-'+subjectId),baseline:nullable(f,'baseline-'+subjectId)===null?null:num(f,'baseline-'+subjectId),
  }))
}
function Subjects({catalogue,classId,baseline=false,excluded=[]}:{catalogue:Catalogue;classId:string;baseline?:boolean;excluded?:string[]}) {
  const subjects=catalogue.subjects.filter(row=>row.class_id===classId&&!excluded.includes(row.id))
  return subjects.length?<fieldset className="stack fieldset"><legend>Assigned subjects</legend>{subjects.map(row=><div className="assignment-fields" key={row.id}>
    <Check name="subjects" value={row.id} label={row.name}/>
    {catalogue.versions.some(version=>version.subject_id===row.id)&&<Select label="Curriculum version" name={'version-'+row.id} optional items={catalogue.versions.filter(version=>version.subject_id===row.id)}/>}
    {baseline&&<Input label={row.name+' baseline %'} name={'baseline-'+row.id} type="number" min={0} max={100}/>}
  </div>)}</fieldset>:<p className="muted">Add class subjects in Academy settings.</p>
}
function SelectClass({catalogue,initial='',baseline=false,promotion=false}:{catalogue:Catalogue;initial?:string;baseline?:boolean;promotion?:boolean}) {
  const [classId,setClassId]=useState(initial)
  return <><div className="form-grid"><Field label="Class"><select name="classId" required value={classId} onChange={event=>setClassId(event.target.value)}>
    <option value="">Choose…</option>{catalogue.classes.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></Field>
    <Select key={classId} label="Batch" name="batchId" optional items={catalogue.batches.filter(row=>row.class_id===classId)}/></div>
    {classId&&<Subjects key={classId} catalogue={catalogue} classId={classId} baseline={baseline&&!promotion}/>}</>
}
function FeeFields({fee,joined=pkDate()}:{fee?:FeePlan|null;joined?:string}) {
  return <div className="form-grid"><Input label="Monthly fee (PKR)" name="amount" type="number" min={0} initial={fee?fee.amount/100:''}/>
    <Input label="Sibling discount (PKR)" name="discount" type="number" min={0} initial={(fee?.discount??0)/100}/>
    <Input label="Billing anchor day" name="anchor" type="number" min={1} max={31} initial={fee?.anchor??Number(joined.slice(-2))}/>
    <Input label="Due window (days)" name="window" type="number" min={1} max={31} initial={fee?.due_window??10}/>
    <Input label="First billing date" name="start" type="date" initial={fee?.starts_on??''}/>
    <Input label="Paid through" name="paidThrough" type="date" initial={fee?.paid_through??''}/>
    <Input label="Documented opening balance (PKR)" name="opening" type="number" min={0} initial={0}/>
  </div>
}
export function Invite({userId,name}:{userId:string;name:string}) {
  const [invite,setInvite]=useState<{link:string;qr:string}|null>(null)
  const [copy,setCopy]=useState(false)
  return <DialogBox title={'Activate a device for '+name} trigger={<button className="button outline"><QrCode size={17}/> Invite</button>}>
    {()=>invite?<div className="stack"><p>Share this single-use link privately with the verified recipient. They can scan the QR or open the link.</p>
      <img className="qr" src={invite.qr} alt="Single-use activation QR"/>
      <Field label="Activation link"><input readOnly dir="ltr" value={invite.link} onFocus={event=>event.target.select()}/></Field>
      <button className="button outline" onClick={()=>void navigator.clipboard.writeText(invite.link).then(()=>setCopy(true)).catch(()=>setCopy(false))}><Clipboard size={17}/>{copy?'Copied':'Copy link'}</button>
    </div>:<ActionForm button="Verify and create invitation" save={async f=>{
      await signWithPasskey(true)
      const {link}=await api<{link:string}>('/owner/invites','POST',{userId,hours:num(f,'hours')})
      const qr=await (await import('qrcode')).toDataURL(link,{width:220,margin:2})
      setInvite({link,qr})
    }}><Input label="Expires in hours" name="hours" type="number" min={1} max={168} initial={48} required/></ActionForm>}
  </DialogBox>
}
function CsvImport() {
  const [rows,setRows]=useState<unknown[]>([])
  const [preview,setPreview]=useState<{name:string;reference:string;joinedOn:string}[]>([])
  const [error,setError]=useState('')
  const [saved,setSaved]=useState(false)
  async function read(file:File) {
    setError('');setPreview([]);setRows([]);setSaved(false)
    try {
      if(file.size>128*1024) throw new Error('CSV exceeds 128 KiB')
      const {default: Papa}=await import('papaparse')
      const result=Papa.parse<Record<string,string>>(await file.text(),{header:true,skipEmptyLines:'greedy'})
      if(result.errors.length) throw new Error('Check the CSV headers and field counts')
      const mapped=result.data.map(row=>({
        name:row.name,reference:row.reference,familyName:row.familyName||undefined,familyId:row.familyId||undefined,classId:row.classId,
        joinedOn:row.joinedOn,baselineOn:row.baselineOn||null,subjects:row.subjects?JSON.parse(row.subjects):[],
        fee:row.fee?JSON.parse(row.fee):null,
      }))
      const verified=await api<{rows:typeof preview}>('/owner/students/import','POST',{rows:mapped,commit:false})
      setRows(mapped);setPreview(verified.rows)
    } catch(error){setError(error instanceof Error?error.message:'CSV preview failed')}
  }
  return <DialogBox title="Import existing students" trigger={<button className="button outline"><Upload size={17}/> Import CSV</button>}>{()=> <div className="stack">
    <p>Up to 12 rows per import. Use <code>name,reference,familyName,classId,joinedOn</code> headers. Optional columns are <code>familyId,baselineOn,subjects,fee</code>. Use catalogue IDs and ISO dates.</p>
    <Field label="CSV file"><input type="file" accept=".csv,text/csv" onChange={event=>{const file=event.target.files?.[0];if(file) void read(file)}}/></Field>
    {error&&<Alert error>{error}</Alert>}{saved&&<Alert>Import committed.</Alert>}
    {preview.length>0&&<ActionForm button="Confirm import" save={async()=>{await api('/owner/students/import','POST',{rows,commit:true});setSaved(true);setPreview([])}}>
      <div className="list">{preview.map(row=><div className="list-row" key={row.reference}><strong className="grow">{row.name}</strong><span>{row.reference} · {row.joinedOn}</span></div>)}</div>
    </ActionForm>}
  </div>}</DialogBox>
}
function Roster({catalogue}:{catalogue:Catalogue}) {
  const [search,setSearch]=useState('')
  const [before,setBefore]=useState('')
  const query=useApi<StudentsData>('/owner/students?q='+encodeURIComponent(search)+'&before='+encodeURIComponent(before))
  return <Load query={query}>{data=>{
    const guardians=[...new Map(data.guardians.map(row=>[row.id,row])).values()]
    return <div className="stack"><PageTitle title="Students & families" subtitle="Manage enrolments, documented baselines and authorized guardians.">
      <CsvImport/><FormDialog title="Add student" icon={<CirclePlus size={19}/>} save={f=>{
        const fee=nullable(f,'amount')===null?null:{anchor:num(f,'anchor'),dueWindow:num(f,'window'),amount:toPaisa(f,'amount'),discount:toPaisa(f,'discount'),
          start:val(f,'start')||val(f,'joinedOn'),paidThrough:nullable(f,'paidThrough'),opening:toPaisa(f,'opening')}
        return api('/owner/students','POST',{name:val(f,'name'),reference:val(f,'reference'),familyId:val(f,'familyId')||undefined,
          familyName:val(f,'familyName')||undefined,classId:val(f,'classId'),batchId:nullable(f,'batchId'),joinedOn:val(f,'joinedOn'),
          baselineOn:nullable(f,'baselineOn'),subjects:selectedSubjects(f),fee})
      }}><div className="form-grid"><Input label="Student name" name="name" required/><Input label="Unique reference" name="reference" required placeholder="e.g. SA-018"/>
        <Input label="Joining date" name="joinedOn" type="date" max={pkDate()} initial={pkDate()} required/><Input label="Documented baseline date" name="baselineOn" type="date" max={pkDate()}/>
        <Select label="Existing family" name="familyId" items={data.families} optional/><Input label="New family name" name="familyName"/></div>
        <SelectClass catalogue={catalogue} baseline/>
        <details><summary>Fee plan and opening balance</summary><FeeFields/></details>
      </FormDialog></PageTitle>
      <Panel title="Student records" icon={<Users size={20}/>}>
        <div className="filter-bar"><input type="search" aria-label="Search students" placeholder="Search by name or reference" value={search} onChange={event=>{setSearch(event.target.value);setBefore('')}}/></div>
        {data.students.length?<div className="list">{data.students.map(row=><div key={row.id} className="list-row roster-row"><span className="avatar">{initials(row.name)}</span>
          <div className="grow"><strong>{row.name}</strong><small>{row.reference} · {row.class_name} · {row.family}</small></div><Status value={row.status}/>
          <Invite userId={row.user_id} name={row.name}/><Link className="button outline" to={'/portal/students/'+row.id}>View <ArrowRight size={17}/></Link></div>)}</div>:<Empty>No students match your search.</Empty>}
        {data.next&&<button className="button outline" onClick={()=>setBefore(data.next??'')}>Next page</button>}{before&&<button className="text-button" onClick={()=>setBefore('')}>First page</button>}
      </Panel>
      <Panel title="Authorized guardians" action={<FormDialog title="Add verified guardian" icon={<UserPlus size={17}/>} save={f=>api('/owner/guardians','POST',{
        name:val(f,'name'),students:many(f,'students'),verified:check(f,'verified'),
      })}><Input label="Guardian name" name="name" required/><fieldset className="fieldset"><legend>Link students</legend><Checklist name="students" items={data.students}/></fieldset>
        <Check name="verified" label="I verified this guardian’s identity and authorization"/></FormDialog>}>
        {guardians.length?<div className="list">{guardians.map(row=>{
          const ids=data.guardians.filter(link=>link.id===row.id&&link.student_id).map(link=>link.student_id!)
          return <div key={row.id} className="list-row"><div className="grow"><strong>{row.name}</strong><small>{ids.length} linked students</small></div><Invite userId={row.id} name={row.name}/>
            <FormDialog title={'Manage links for '+row.name} label="Edit links" outline save={f=>api('/owner/guardians/'+row.id+'/links','PUT',{
              students:[...new Set([...ids.filter(id=>!data.students.some(student=>student.id===id)),...many(f,'students')])],verified:check(f,'verified'),
            })}><Checklist name="students" items={data.students} selected={ids}/><Check name="verified" label="I confirmed this guardian’s authorization"/></FormDialog></div>
        })}</div>:<Empty>No guardians have been linked.</Empty>}
      </Panel>
    </div>
  }}</Load>
}
function StudentDetail({catalogue}:{catalogue:Catalogue}) {
  const {id}=useParams()
  const query=useApi<Detail>('/owner/students/'+id)
  return <Load query={query}>{data=><div className="stack">
    <PageTitle title={data.student.name} subtitle={data.student.class_name+' · Joined '+asDate(data.student.joined_on)}>
      <Link className="button outline" to="/portal/students">Student records</Link><Invite name={data.student.name} userId={data.student.user_id}/>
      <FormDialog title="Change student status" label={data.student.status==='active'?'Archive':'Reactivate'} outline save={()=>api('/owner/students/'+id+'/status','PATCH',{status:data.student.status==='active'?'archived':'active'})}>
        <p>Confirm changing the current enrollment’s access. The student’s history remains available to the owner.</p>
      </FormDialog>
    </PageTitle>
    <div className="two-column"><Panel title="Enrollment history" action={<FormDialog title="Promote student" outline save={f=>api('/owner/students/'+id+'/promote','POST',{
      classId:val(f,'classId'),batchId:nullable(f,'batchId'),start:val(f,'start'),subjects:selectedSubjects(f),
    })}><Input label="Promotion date" name="start" type="date" initial={pkDate()} max={pkDate()} required/><SelectClass catalogue={catalogue} promotion/></FormDialog>}>
      <div className="list">{data.enrollments.map(row=><div className="list-row" key={row.id}><strong className="grow">{row.class_name}</strong><span>{asDate(row.started_on)}{row.ended_on?' – '+asDate(row.ended_on):''}</span></div>)}</div>
    </Panel><Panel title="Current subjects" action={<FormDialog title="Assign subjects" outline save={f=>api('/owner/students/'+id+'/subjects','POST',{subjects:selectedSubjects(f)})}>
      <Subjects catalogue={catalogue} classId={data.student.class_id} excluded={data.subjects.map(row=>row.subject_id)}/>
    </FormDialog>}>
      <div className="list">{data.subjects.map(row=><div className="list-row" key={row.id}><strong className="grow">{row.name}</strong><span>{row.percent===null?'Unknown':row.percent+'%'}</span></div>)}</div>
      <Link className="button outline" to={'/portal/academics/progress/'+id}>Open syllabus progress</Link>
    </Panel></div>
    <Panel title="Fee plan" action={<FormDialog title="Edit fee plan" outline save={f=>api('/owner/fees/plans/'+id,'PUT',{
      anchor:num(f,'anchor'),window:num(f,'window'),amount:toPaisa(f,'amount'),discount:toPaisa(f,'discount'),
      startsOn:val(f,'start')||data.student.joined_on,paidThrough:nullable(f,'paidThrough'),opening:toPaisa(f,'opening'),
    })}><FeeFields fee={data.fee} joined={data.student.joined_on}/></FormDialog>}>
      <p className="panel-copy">{data.fee?'Monthly cycle begins on day '+data.fee.anchor+'.':'A fee plan has not been configured.'}</p>
      <button className="button outline" onClick={()=>void api('/owner/fees/reconcile','POST',{studentId:id,months:1}).then(invalidate)}>Generate current and next invoice</button>
    </Panel>
  </div>}</Load>
}
export default function Students() {
  const catalogue=useApi<Catalogue>('/owner/settings')
  return <Load query={catalogue}>{data=><Routes><Route index element={<Roster catalogue={data}/>}/><Route path=":id" element={<StudentDetail catalogue={data}/>}/></Routes>}</Load>
}
