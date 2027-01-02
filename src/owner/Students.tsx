import { readinessLabels } from '../../shared/push-readiness'
import { AddMasterSubject } from './SubjectCatalogue'
import { ArrowRight, CirclePlus, Clipboard, QrCode, Upload, UserPlus, Users } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Route, Routes, useParams, useNavigate } from 'react-router-dom'
import { anchorDay, pkDate } from '../../shared/calendar'
import { api, invalidate, useApi } from '../api'
import { signWithPasskey } from '../Access'
import { ActionForm, Alert, asDate, asMoney, joiningLabel, Check, check, Checklist, DialogBox, Empty, Field, FormDialog, initials, Input, Load, nullable, num, many, PageTitle, Panel, Select, Status, toPaisa, val } from '../ui'
import { studyNames } from '../../shared/domain'
import type { JoiningPrecision, StudyMode } from '../../shared/domain'
import type { Catalogue, Student, StudentsData } from './model'

type Enrollment={id:string;class_name:string;started_on:string;ended_on:string|null}
type LifecycleEntry={id:string;kind:'inactive'|'withdrawn';starts_on:string;ends_on:string|null;reason:string}
type Detail={student:Student;lifecycle:LifecycleEntry[];enrollments:Enrollment[];subjects:{id:string;subject_id:string;name:string;percent:number|null}[];fee:FeePlan|null}
type FeePlan={anchor:number;due_window:number;amount:number;discount:number;starts_on:string;paid_through:string|null}
function selectedSubjects(f:FormData) {
  return many(f,'subjects').map(subjectId=>({
    subjectId,versionId:nullable(f,'version-'+subjectId),baseline:nullable(f,'baseline-'+subjectId)===null?null:num(f,'baseline-'+subjectId),completedUnits:many(f,'units-'+subjectId),
  }))
}
function SubjectFields({catalogue,row,baseline,initiallySelected}:{catalogue:Catalogue;row:Catalogue['subjects'][number];baseline:boolean;initiallySelected:boolean}) {
  const {t}=useTranslation()
  const [version,setVersion]=useState('')
  const [selected,setSelected]=useState(initiallySelected)
  const versions=catalogue.versions.filter(candidate=>candidate.subject_id===row.id)
  const units=catalogue.units.filter(candidate=>candidate.version_id===version)
  const curriculum=versions.length>0&&<Field label="Curriculum version"><select name={'version-'+row.id} value={version} onChange={event=>setVersion(event.target.value)}>
    <option value="">{t('Optional')}</option>{versions.map(candidate=><option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
  </select></Field>
  return <div className="stack subject-entry" role="group" aria-label={row.name}>
    <label className="check"><input type="checkbox" name="subjects" value={row.id} checked={selected} onChange={event=>setSelected(event.target.checked)}/><bdi>{row.name}</bdi></label>
    {selected&&(!baseline?curriculum:<>
      <Input label="Current coverage (%)" name={'baseline-'+row.id} type="number" min={0} max={100}/>
      {curriculum&&<details><summary>{t('Advanced curriculum options')}</summary>
        {curriculum}{units.length>0&&<fieldset className="fieldset" key={version}><legend>{t('Documented completed units')}</legend>
          <Checklist name={'units-'+row.id} items={units.map(unit=>({id:unit.id,name:unit.title}))} translateItems={false}/>
        </fieldset>}
      </details>}
    </>)}
  </div>
}
function Subjects({catalogue,classId,baseline=false,excluded=[],defaults=false,additional=false}:{catalogue:Catalogue;classId:string;baseline?:boolean;excluded?:string[];defaults?:boolean;additional?:boolean}) {
  const {t}=useTranslation()
  const [added,setAdded]=useState<string[]>([])
  const subjects=catalogue.subjects.filter(row=>row.class_id===classId&&row.assignment!=='removed'&&!excluded.includes(row.id))
  return <div className="stack">{subjects.length?<fieldset className="stack fieldset"><legend>{t('Assigned subjects')}</legend>{subjects.map(row=>
    <SubjectFields catalogue={catalogue} row={row} baseline={baseline} initiallySelected={added.includes(row.id)||(defaults&&row.assignment==='default')} key={row.id}/>
  )}</fieldset>:<p className="muted">{t('No subjects assigned.')}</p>}
    {additional&&<AddMasterSubject classId={classId} onAdded={id=>setAdded(current=>[...current,id])}/>}
  </div>
}
function BaselineTests({subjects}:{subjects:Catalogue['subjects']}) {
  const {t}=useTranslation()
  const [count,setCount]=useState(1)
  return <details><summary>{t("Documented physical test marks")}</summary>
    <div className="stack">
      <p>{t("Enter only existing marked records. The test date must fall within the documented baseline.")}</p>
      {Array.from({length:count},(_,index)=><fieldset className="fieldset form-grid" key={index}><legend>{t("Test")} {index+1}</legend>
        <Select label="Subject" name={'test-subject-'+index} items={subjects} optional translateItems={false}/>
        <Input label="Test topic" name={'test-topic-'+index}/>
        <Input label="Test date" name={'test-day-'+index} type="date" max={pkDate()}/>
        <Input label="Total marks" name={'test-total-'+index} type="number" min={1}/>
        <Input label="Obtained marks" name={'test-marks-'+index} type="number" min={0}/>
      </fieldset>)}
      {count<8&&<button type="button" className="button outline" onClick={()=>setCount(count+1)}>{t("Add another test")}</button>}
    </div>
  </details>
}
function SelectClass({catalogue,initial='',baseline=false,promotion=false}:{catalogue:Catalogue;initial?:string;baseline?:boolean;promotion?:boolean}) {
  const {t}=useTranslation()
  const [classId,setClassId]=useState(initial)
  return <><div className="form-grid"><Field label="Class"><select name="classId" required value={classId} onChange={event=>setClassId(event.target.value)}>
    <option value="">{t("Choose…")}</option>{catalogue.classes.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></Field>
    <Select key={classId} label="Batch" name="batchId" optional items={catalogue.batches.filter(row=>row.class_id===classId)} translateItems={false}/></div>
    {classId&&<Subjects key={classId} catalogue={catalogue} classId={classId} baseline={baseline&&!promotion}/>}
    {classId&&baseline&&<BaselineTests key={'tests-'+classId} subjects={catalogue.subjects.filter(row=>row.class_id===classId)}/> }</>
}
function FeeFields({fee,joined=pkDate(),registration=false}:{fee?:FeePlan|null;joined?:string;registration?:boolean}) {
  return <div className="form-grid"><Input label="Monthly fee (PKR)" name="amount" type="number" min={0} initial={fee?fee.amount/100:''}/>
    <Input label="Sibling discount (PKR)" name="discount" type="number" min={0} initial={(fee?.discount??0)/100}/>
    <Input label="Billing anchor day" name="anchor" type="number" min={1} max={31} initial={fee?.anchor??(registration?Number(joined.slice(-2)):joined===pkDate()?'':Number(joined.slice(-2)))}/>
    {!registration&&<Input label="Due window (days)" name="window" type="number" min={1} max={31} initial={fee?.due_window??10}/>}
    <Input label="First billing date" name="start" type="date" initial={fee?.starts_on??''}/>
    {!registration&&<Input label="Paid through" name="paidThrough" type="date" initial={fee?.paid_through??''}/>}
    <Input label="Documented opening balance (PKR)" name="opening" type="number" min={0} initial={0}/>
  </div>
}
export function Invite({userId,name,label='Invite'}:{userId:string;name:string;label?:string}) {
  const {t}=useTranslation()
  const [invite,setInvite]=useState<{link:string;qr:string}|null>(null)
  const [copy,setCopy]=useState(false)
  return <DialogBox title={t('Activate a device for {{name}}',{name})} trigger={<button className="button outline"><QrCode size={17}/> {t(label)}</button>}>
    {()=>invite?<div className="stack"><p>{t("Share this single-use link privately with the verified recipient. They can scan the QR or open the link.")}</p>
      <img className="qr" src={invite.qr} alt={t("Single-use activation QR")}/>
      <Field label="Activation link"><input readOnly dir="ltr" value={invite.link} onFocus={event=>event.target.select()}/></Field>
      <button className="button outline" onClick={()=>void navigator.clipboard.writeText(invite.link).then(()=>setCopy(true)).catch(()=>setCopy(false))}><Clipboard size={17}/>{t(copy?'Copied':'Copy link')}</button>
    </div>:<ActionForm button="Verify and create invitation" save={async f=>{
      await signWithPasskey(true)
      const {link}=await api<{link:string}>('/owner/invites','POST',{userId,hours:num(f,'hours'),replace:check(f,'replace')})
      const qr=await (await import('qrcode')).toDataURL(link,{width:220,margin:2})
      setInvite({link,qr})
    }}><Input label="Expires in hours" name="hours" type="number" min={1} max={168} initial={48} required/>
      <Check name="replace" label="Cancel previous unused links"/></ActionForm>}
  </DialogBox>
}
function CsvImport() {
  const [rows,setRows]=useState<unknown[]>([])
  const {t,i18n}=useTranslation()
  const [preview,setPreview]=useState<{name:string;reference:string;joining_precision:JoiningPrecision;joining_value:string|null}[]>([])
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
        joinedOn:row.joinedOn||undefined,effectiveSince:row.effectiveSince||undefined,
        joiningHistory:row.joiningPrecision?{precision:row.joiningPrecision,value:row.joiningValue||null}:undefined,baselineOn:row.baselineOn||null,subjects:row.subjects?JSON.parse(row.subjects):[],
        baselineTests:row.baselineTests?JSON.parse(row.baselineTests):[],status:row.status||undefined,
        fee:row.fee?JSON.parse(row.fee):null,
      }))
      const verified=await api<{rows:typeof preview}>('/owner/students/import','POST',{rows:mapped,commit:false})
      setRows(mapped);setPreview(verified.rows)
    } catch(error){setError(error instanceof Error?error.message:'CSV preview failed')}
  }
  return <DialogBox title="Import existing students" trigger={<button className="button outline"><Upload size={17}/>{t("Import CSV")}</button>}>{()=> <div className="stack">
    <p>{t("Up to 12 rows per import. Use")} <code>name,reference,familyName,classId,joinedOn</code>{t("headers. Optional columns are")} <code>familyId,joiningPrecision,joiningValue,effectiveSince,baselineOn,subjects,baselineTests,fee,status</code>{t(". Use catalogue IDs and ISO dates.")}</p>
    <Field label="CSV file"><input type="file" accept=".csv,text/csv" onChange={event=>{const file=event.target.files?.[0];if(file) void read(file)}}/></Field>
    {error&&<Alert error>{error}</Alert>}{saved&&<Alert>Import committed.</Alert>}
    {preview.length>0&&<ActionForm button="Confirm import" save={async()=>{await api('/owner/students/import','POST',{rows,commit:true});setSaved(true);setPreview([])}}>
      <div className="list">{preview.map(row=><div className="list-row" key={row.reference}><strong className="grow">{row.name}</strong><span>{row.reference} · {joiningLabel(row,t,i18n.language)}</span></div>)}</div>
    </ActionForm>}
  </div>}</DialogBox>
}
const studyOptions=Object.entries(studyNames).map(([id,name])=>({id,name}))
const registrationSteps=['Student details','Parent / Family Information','Subjects and coverage','Fees','Review and confirm']
const joiningChoices=[
  {id:'unknown',name:'Joining date unknown'},{id:'exact',name:'Exact joining date known'},
  {id:'month',name:'Approximate joining month and year'},{id:'year',name:'Joining year only'},
]
function firstFeeCycle(from:string,anchor:number) {
  const first=anchorDay(from,anchor)
  return first<from?anchorDay(from,anchor,1):first
}
function Registration({catalogue,data}:{catalogue:Catalogue;data:StudentsData}) {
  const {t}=useTranslation()
  return <DialogBox title="Add student" trigger={<button className="button primary"><CirclePlus size={19}/>{t('Add student')}</button>}>
    {close=><RegistrationForm catalogue={catalogue} data={data} close={close}/>}
  </DialogBox>
}
function RegistrationForm({catalogue,data,close}:{catalogue:Catalogue;data:StudentsData;close:()=>void}) {
  const {t,i18n}=useTranslation()
  const [step,setStep]=useState(0)
  const [classId,setClassId]=useState('')
  const [precision,setPrecision]=useState<JoiningPrecision>('unknown')
  const [joiningValue,setJoiningValue]=useState('')
  const [effective,setEffective]=useState('')
  const [familyMode,setFamilyMode]=useState('new')
  const [study,setStudy]=useState<StudyMode>('exam')
  const [familyId,setFamilyId]=useState('')
  const parents=[...new Map(data.guardians.filter(row=>row.family_id===familyId&&row.status==='active')
    .map(row=>[row.id,row])).values()]
  const [review,setReview]=useState<FormData>()
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [saved,setSaved]=useState<{id:string;userId:string;name:string;active:boolean;studentAccess:boolean;parent?:{id:string;name:string}}>()
  const [reference]=useState(()=> 'SA-'+crypto.randomUUID().slice(0,12))
  const form=useRef<HTMLFormElement>(null)
  const heading=useRef<HTMLHeadingElement>(null)
  const saving=useRef(false)
  const effectiveSince=effective||(precision==='exact'&&joiningValue?joiningValue:pkDate())
  const changeStep=(next:number)=>{
    setError('')
    setStep(next)
    requestAnimationFrame(()=>heading.current?.focus())
  }
  async function advance() {
    if(!form.current||saving.current) return
    const fields=form.current.querySelectorAll(`[data-step="${step}"] input, [data-step="${step}"] select`) as unknown as NodeListOf<HTMLInputElement>
    for(const field of fields) if(!field.reportValidity()) return
    const f=new FormData(form.current)
    if(step===0&&joiningValue&&joiningValue>pkDate()) {setError('Joining information cannot be in the future.');return}
    if(step===3&&!nullable(f,'amount')&&toPaisa(f,'opening')>0) {setError('Enter a monthly fee to record an opening balance.');return}
    if(step<4) {setReview(f);changeStep(step+1);return}
    saving.current=true
    setBusy(true)
    setError('')
    try {
      const anchor=num(f,'anchor')||Number(effectiveSince.slice(-2))
      const fee=nullable(f,'amount')===null?null:{anchor,dueWindow:num(f,'window')||10,amount:toPaisa(f,'amount'),discount:toPaisa(f,'discount'),
        start:val(f,'start')||firstFeeCycle(effectiveSince,anchor),paidThrough:nullable(f,'paidThrough'),opening:toPaisa(f,'opening')}
      const subjects=selectedSubjects(f)
      const baselineTests=Array.from({length:8},(_,index)=>({
        subjectId:val(f,'test-subject-'+index),topic:val(f,'test-topic-'+index),day:val(f,'test-day-'+index),
        total:num(f,'test-total-'+index),marks:nullable(f,'test-marks-'+index)===null?null:num(f,'test-marks-'+index),
      })).filter(test=>test.subjectId||test.topic||test.day||test.total||test.marks!==null)
      const hasProgress=baselineTests.length>0||subjects.some(subject=>subject.baseline!==null||subject.completedUnits.length)
      const parentName=val(f,'parentName')
      const chosenParent=parents.find(row=>row.id===val(f,'parentId'))
      if(parentName&&!check(f,'parentAuthorized')) throw new Error('Confirm the parent can view these children.')
      const result=await api<{id:string;userId:string;guardianId?:string}>('/owner/students','POST',{
        name:val(f,'name'),reference:val(f,'reference')||reference,familyId:familyMode==='existing'?val(f,'familyId'):undefined,
        familyName:familyMode==='new'?val(f,'familyName'):undefined,classId,batchId:nullable(f,'batchId'),effectiveSince,
        joiningHistory:{precision,value:precision==='unknown'?null:joiningValue},baselineOn:hasProgress?nullable(f,'baselineOn'):null,
        subjects,fee,status:val(f,'status'),baselineTests,studyMode:study,portalEnabled:check(f,'portalEnabled'),
        parent:parentName?{name:parentName,whatsapp:val(f,'whatsapp'),authorized:true}:undefined,parentId:chosenParent?.id,
      })
      setSaved({...result,name:val(f,'name'),active:val(f,'status')==='active',studentAccess:check(f,'portalEnabled'),
        parent:result.guardianId?{id:result.guardianId,name:parentName||chosenParent?.name||''}:undefined})
      void invalidate()
    } catch(error) {
      setError(error instanceof Error?error.message:'The student could not be saved')
    } finally {saving.current=false;setBusy(false)}
  }
  if(saved) return <RegistrationActions saved={saved} data={data} close={close}/>
  const reviewFamily=review&&(familyMode==='existing'?data.families.find(row=>row.id===val(review,'familyId'))?.name:val(review,'familyName'))
  const reviewSubjects=review?catalogue.subjects.filter(row=>many(review,'subjects').includes(row.id)):[]
  const className=catalogue.classes.find(row=>row.id===classId)?.name
  const reviewAnchor=review?(num(review,'anchor')||Number(effectiveSince.slice(-2))):null
  return <form ref={form} noValidate className="form stack registration-form" onSubmit={event=>{event.preventDefault();void advance()}}>
    <div className="registration-step"><span className="eyebrow">{t('Step {{step}} of 5',{step:step+1})}</span>
      <h3 ref={heading} tabIndex={-1}>{t(registrationSteps[step])}</h3></div>
    <div className="stack" data-step="0" hidden={step!==0}>
      <Input label="Student name" name="name" required/>
      <Field label="Study mode"><select value={study} onChange={event=>setStudy(event.target.value as StudyMode)}>
        {studyOptions.map(row=><option key={row.id} value={row.id}>{t(row.name)}</option>)}
      </select></Field>
      <Check label="Enable Student App" name="portalEnabled" initial/>
      <div className="form-grid"><Field label="Class"><select name="classId" value={classId} required onChange={event=>setClassId(event.target.value)}>
        <option value="">{t('Choose…')}</option>{catalogue.classes.map(row=><option value={row.id} key={row.id}>{row.name}</option>)}
      </select></Field><Select key={classId} label="Batch" name="batchId" optional items={catalogue.batches.filter(row=>row.class_id===classId)} translateItems={false}/></div>
      <Field label="Joining information"><select value={precision} onChange={event=>{setPrecision(event.target.value as JoiningPrecision);setJoiningValue('')}}>
        {joiningChoices.map(row=><option value={row.id} key={row.id}>{t(row.name)}</option>)}
      </select></Field>
      {precision!=='unknown'&&<Field label={precision==='exact'?'Joining date':precision==='month'?'Joining month and year':'Joining year'}>
        <input key={precision} type={precision==='exact'?'date':precision==='month'?'month':'number'} value={joiningValue} required
          min={precision==='year'?1000:undefined} step={precision==='year'?1:undefined}
          max={precision==='year'?pkDate().slice(0,4):precision==='month'?pkDate().slice(0,7):pkDate()} onChange={event=>setJoiningValue(event.target.value)}/>
      </Field>}
      <details><summary>{t('Optional enrollment details')}</summary><div className="stack">
        <Field label="Effective enrollment date" hint="The app starts attendance and enrollment records from this date. Leave it blank to use the known exact date or today.">
          <input type="date" value={effective} max={pkDate()} onChange={event=>setEffective(event.target.value)}/>
        </Field>
        <Input label="Student reference (optional)" name="reference" placeholder={t('Generated if left blank')}/>
        <Select label="Student status" name="status" initial="active" items={[{id:'active',name:'Active'},{id:'archived',name:'Archived'}]}/>
      </div></details>
    </div>
    <div className="stack" data-step="1" hidden={step!==1}>
      <Field label="Family option"><select value={familyMode} onChange={event=>setFamilyMode(event.target.value)}>
        <option value="new">{t('Create a new family')}</option><option value="existing" disabled={!data.families.length}>{t('Choose an existing family')}</option>
      </select></Field>
      {familyMode==='new'?<Input label="New family name" name="familyName" required/>:
        <>
          <Field label="Existing family"><select name="familyId" required value={familyId} onChange={event=>setFamilyId(event.target.value)}>
            <option value="">{t('Choose…')}</option>{data.families.map(row=><option value={row.id} key={row.id}>{row.name}</option>)}
          </select></Field>
          {parents.length>0&&<Select key={familyId} label="Link Sibling to this parent" name="parentId" items={parents} translateItems={false} optional/>}
        </>}
      {familyMode==='new'&&<div className="form-grid"><Input label="Parent name (optional)" name="parentName"/>
        <Input label="Parent WhatsApp (optional)" name="whatsapp" type="tel"/>
        <Check label="I confirmed this parent can view these children" name="parentAuthorized"/>
      </div>}
      <p>{t('You can activate the Parent App after saving the student.')}</p>
    </div>
    <div className="stack" data-step="2" hidden={step!==2}>
      {study!=='diary'&&<Field label="Current academic progress as of" hint="Use today for current coverage, or enter the date of the documented progress.">
        <input type="date" name="baselineOn" defaultValue={pkDate()} min={effectiveSince} max={pkDate()}/>
      </Field>}
      <p>{study==='diary'?t('Select subjects for school work and tests.'):t('Select the subjects this student takes. Leave coverage blank if unknown. Enter 0 only if none has been taught.')}</p>
      {classId&&<Subjects key={classId+study} catalogue={catalogue} classId={classId} baseline={study!=='diary'} defaults={study!=='diary'} additional/>}
      {classId&&study!=='diary'&&<BaselineTests key={'tests-'+classId} subjects={catalogue.subjects.filter(row=>row.class_id===classId)}/>}
    </div>
    <div className="stack" data-step="3" hidden={step!==3}>
      <p>{t('Leave the monthly fee blank to set it up later. The first cycle starts on the billing day, on or after the first billing date.')}</p>
      <FeeFields key={effectiveSince} joined={effectiveSince} registration/>
      <details><summary>{t('Advanced fee migration details')}</summary><div className="form-grid">
        <Input label="Due window (days)" name="window" type="number" min={1} max={31} initial={10}/>
        <Input label="Paid through" name="paidThrough" type="date"/>
      </div></details>
    </div>
    {step===4&&review&&<dl className="registration-review">
      <dt>{t('Student name')}</dt><dd><bdi>{val(review,'name')}</bdi></dd>
      <dt>{t('Class')}</dt><dd>{className}</dd>
      <dt>{t('Study mode')}</dt><dd>{t(studyNames[study])}</dd>
      <dt>{t('Joining information')}</dt><dd>{joiningLabel({joining_precision:precision,joining_value:joiningValue||null},t,i18n.language)}</dd>
      <dt>{t('Effective enrollment date')}</dt><dd>{asDate(effectiveSince,i18n.language)}</dd>
      <dt>{t('Family')}</dt><dd>{reviewFamily}</dd>
      <dt>{t('Subjects')}</dt><dd>{reviewSubjects.length?reviewSubjects.map(row=>{
        const percent=nullable(review,'baseline-'+row.id)
        const coverage=many(review,'units-'+row.id).length?t('Documented completed units'):percent===null?t('Unknown'):percent+'%'
        return <div key={row.id}><bdi>{row.name}</bdi> · {coverage}</div>
      }):t('No subjects selected')}</dd>
      <dt>{t('Monthly fee (PKR)')}</dt><dd>{nullable(review,'amount')===null?t('Set up later'):<bdi>{asMoney(toPaisa(review,'amount'))}</bdi>}</dd>
      {nullable(review,'amount')!==null&&reviewAnchor!==null&&<>
        <dt>{t('Billing anchor day')}</dt><dd>{reviewAnchor}</dd>
        <dt>{t('First billing cycle')}</dt><dd>{asDate(firstFeeCycle(val(review,'start')||effectiveSince,reviewAnchor),i18n.language)}</dd>
        <dt>{t('Sibling discount (PKR)')}</dt><dd><bdi>{asMoney(toPaisa(review,'discount'))}</bdi></dd>
        <dt>{t('Documented opening balance (PKR)')}</dt><dd><bdi>{asMoney(toPaisa(review,'opening'))}</bdi></dd>
      </>}
    </dl>}
    {error&&<Alert error>{t(error)}</Alert>}
    <div className="form-actions button-group">
      {step>0&&<button className="button outline" type="button" disabled={busy} onClick={()=>changeStep(step-1)}>{t('Back')}</button>}
      <button className="button primary" disabled={busy}>{t(busy?'Saving…':step===4?'Save student':'Continue')}</button>
    </div>
  </form>
}
function RegistrationActions({saved,data,close}:{saved:{id:string;userId:string;name:string;active:boolean;studentAccess:boolean;parent?:{id:string;name:string}};data:StudentsData;close:()=>void}) {
  const {t}=useTranslation()
  const [guardian,setGuardian]=useState<{id:string;name:string}|null>(saved.parent??null)
  const guardians=[...new Map(data.guardians.filter(row=>row.status==='active').map(row=>[row.id,row])).values()]
  return <div className="stack inner">
    <Alert>Student saved.</Alert>
    <div className="button-group"><Link className="button outline" to={'/portal/students/'+saved.id} onClick={close}>{t('Open student record')}</Link>
      {saved.active&&saved.studentAccess&&<Invite name={saved.name} userId={saved.userId} label="Activate Student App"/>}
      {guardian&&<Invite name={guardian.name} userId={guardian.id} label="Activate Parent App"/>}
    </div>
    {saved.active&&<div className="button-group">
      {guardians.length>0&&<FormDialog title="Link Sibling" outline save={async f=>{
        const id=val(f,'guardian')
        await api('/owner/guardians/'+id+'/students','POST',{studentId:saved.id,verified:check(f,'verified')})
        const existing=guardians.find(row=>row.id===id)
        if(existing) setGuardian(existing)
      }}><Select label="Parent" name="guardian" items={guardians} translateItems={false}/>
        <Check name="verified" label="I confirmed this guardian’s authorization" required/></FormDialog>}
      <FormDialog title="Add parent" outline save={async f=>{
        const name=val(f,'name')
        const result=await api<{id:string}>('/owner/guardians','POST',{name,students:[saved.id],verified:check(f,'verified'),whatsapp:val(f,'whatsapp')})
        setGuardian({name,id:result.id})
      }}><Input label="Parent name" name="name" required/><Input label="Parent WhatsApp (optional)" name="whatsapp" type="tel"/><Check name="verified" label="I verified this guardian’s identity and authorization" required/></FormDialog>
    </div>}
  </div>
}

function Roster({catalogue}:{catalogue:Catalogue}) {
  const {t}=useTranslation()
  const [search,setSearch]=useState('')
  const [before,setBefore]=useState('')
  const [status,setStatus]=useState('active')
  const query=useApi<StudentsData>('/owner/students?q='+encodeURIComponent(search)+'&before='+encodeURIComponent(before)+'&status='+status)
  return <Load query={query}>{data=>{
    const guardians=[...new Map(data.guardians.map(row=>[row.id,row])).values()]
    const eligibleStudents=data.students.filter(row=>row.status==='active')
    return <div className="stack"><PageTitle title="Students & families" subtitle="Manage enrolments, documented baselines and authorized guardians.">
      <CsvImport/><Registration catalogue={catalogue} data={data}/></PageTitle>
      <Panel title="Student records" icon={<Users size={20}/>}>
        <div className="filter-bar"><input type="search" aria-label={t('Search students')} placeholder={t('Search by name or reference')} value={search} onChange={event=>{setSearch(event.target.value);setBefore('')}}/>
          <select value={status} aria-label={t('Student status filter')} onChange={event=>{setStatus(event.target.value);setBefore('')}}>
            {[['active','Active'],['inactive','Inactive'],['archived','Withdrawn / archived'],['all','All students']].map(([value,label])=><option key={value} value={value}>{t(label)}</option>)}
          </select></div>
        {data.students.length?<div className="list">{data.students.map(row=><article key={row.id} className="list-row roster-row">
          <div className="roster-identity"><span className="avatar">{initials(row.name)}</span>
            <div className="roster-copy"><strong><bdi>{row.name}</bdi></strong><small>{row.class_name} · {row.family}</small><small className="student-reference"><bdi>{row.reference}</bdi></small><small>{t(readinessLabels[row.notification_readiness])}</small></div>
            <Status value={row.status}/>
          </div>
          <div className="button-group roster-actions">
            {row.status==='active'&&Boolean(row.portal_enabled)&&<Invite userId={row.user_id} name={row.name} label="Activate Student App"/>}
            <Link className="button outline" to={'/portal/students/'+row.id}>{t('View profile')} <ArrowRight size={17}/></Link>
          </div>
        </article>)}</div>:<Empty>No students match your search.</Empty>}
        {data.next&&<button className="button outline" onClick={()=>setBefore(data.next??'')}>{t("Next page")}</button>}{before&&<button className="text-button" onClick={()=>setBefore('')}>{t("First page")}</button>}
      </Panel>
      <Panel title="Parent / Family Information" action={<FormDialog title="Add parent" icon={<UserPlus size={17}/>} save={f=>api('/owner/guardians','POST',{
        name:val(f,'name'),students:many(f,'students'),verified:check(f,'verified'),whatsapp:val(f,'whatsapp'),
      })}><Input label="Parent name" name="name" required/><fieldset className="fieldset"><legend>{t("Link students")}</legend><Checklist name="students" items={eligibleStudents}/></fieldset>
        <Check name="verified" label="I verified this guardian’s identity and authorization"/></FormDialog>}>
        {guardians.length?<div className="list">{guardians.map(row=>{
          const ids=data.guardians.filter(link=>link.id===row.id&&link.student_id).map(link=>link.student_id!)
          return <div key={row.id} className="list-row"><div className="grow"><strong>{row.name}</strong><small>{t('Linked students: {{count}}',{count:ids.length})}</small></div><Invite userId={row.id} name={row.name} label="Activate Parent App"/>
            <FormDialog title={t('Manage links for {{name}}',{name:row.name})} label="Edit links" outline save={f=>api('/owner/guardians/'+row.id+'/links','PUT',{
              students:[...new Set([...ids.filter(id=>!eligibleStudents.some(student=>student.id===id)),...many(f,'students')])],verified:check(f,'verified'),
            })}><Checklist name="students" items={eligibleStudents} selected={ids}/><Check name="verified" label="I confirmed this guardian’s authorization"/></FormDialog></div>
        })}</div>:<Empty>No guardians have been linked.</Empty>}
      </Panel>
    </div>
  }}</Load>
}
function StudentDetail({catalogue}:{catalogue:Catalogue}) {
  const {t,i18n}=useTranslation()
  const {id}=useParams()
  const query=useApi<Detail>('/owner/students/'+id)
  return <Load query={query}>{data=><div className="stack">
    <PageTitle translateTitle={false} title={data.student.name} subtitle={data.student.class_name+' · '+joiningLabel(data.student,t,i18n.language)}>
      <Link className="button outline" to="/portal/students">{t('Student records')}</Link>
      {data.student.status==='active'&&Boolean(data.student.portal_enabled)&&<Invite name={data.student.name} userId={data.student.user_id} label="Activate Student App"/>}
    </PageTitle>
    <StudentLifecycle student={data.student} history={data.lifecycle}/>
    <Panel title="Study mode">
      <ActionForm save={f=>api('/owner/students/'+id+'/study','PATCH',{studyMode:val(f,'studyMode'),portalEnabled:check(f,'portalEnabled')})}>
        <Select name="studyMode" label="Study mode" initial={data.student.study_mode} items={studyOptions}/>
        <Check name="portalEnabled" label="Enable Student App" initial={Boolean(data.student.portal_enabled)}/>
      </ActionForm>
    </Panel>
    <div className="two-column"><Panel title="Enrollment history" action={<FormDialog title="Promote student" outline save={f=>api('/owner/students/'+id+'/promote','POST',{
      classId:val(f,'classId'),batchId:nullable(f,'batchId'),start:val(f,'start'),subjects:selectedSubjects(f),
    })}><Input label="Promotion date" name="start" type="date" initial={pkDate()} max={pkDate()} required/><SelectClass catalogue={catalogue} promotion/></FormDialog>}>
      <div className="list">{data.enrollments.map(row=><div className="list-row" key={row.id}><strong className="grow">{row.class_name}</strong><span>{asDate(row.started_on,i18n.language)}{row.ended_on?' – '+asDate(row.ended_on,i18n.language):''}</span></div>)}</div>
    </Panel><Panel title="Current subjects" action={<FormDialog title="Assign subjects" outline save={f=>api('/owner/students/'+id+'/subjects','POST',{subjects:selectedSubjects(f)})}>
      <Subjects catalogue={catalogue} classId={data.student.class_id} excluded={data.subjects.map(row=>row.subject_id)}/>
    </FormDialog>}>
      <div className="list">{data.subjects.map(row=><div className="list-row" key={row.id}><strong className="grow">{row.name}</strong><span>{row.percent===null?t('Unknown'):row.percent+'%'}</span></div>)}</div>
      <Link className="button outline" to={'/portal/academics/progress/'+id}>{t("Open syllabus progress")}</Link>
    </Panel></div>
    <Panel title="Fee plan" action={<FormDialog title="Edit fee plan" outline save={f=>api('/owner/fees/plans/'+id,'PUT',{
      anchor:num(f,'anchor'),window:num(f,'window'),amount:toPaisa(f,'amount'),discount:toPaisa(f,'discount'),
      startsOn:val(f,'start')||data.student.effective_since,paidThrough:nullable(f,'paidThrough'),opening:toPaisa(f,'opening'),
    })}><FeeFields fee={data.fee} joined={data.student.effective_since}/></FormDialog>}>
      <p className="panel-copy">{data.fee?t('Monthly cycle begins on day {{day}}.',{day:data.fee.anchor}):t('A fee plan has not been configured.')}</p>
      <button className="button outline" onClick={()=>void api('/owner/fees/reconcile','POST',{studentId:id,months:1}).then(invalidate)}>{t("Generate current and next invoice")}</button>
    </Panel>
  </div>}</Load>
}
function StudentLifecycle({student,history}:{student:Student;history:LifecycleEntry[]}) {
  const {t,i18n}=useTranslation()
  const navigate=useNavigate()
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const path='/owner/students/'+student.id
  async function resume() {
    if(busy) return
    setBusy(true);setError('')
    try {
      if(student.status==='archived') await signWithPasskey(true)
      await api(path+'/status','PATCH',{status:'active'})
      await invalidate()
    } catch(error) {setError(error instanceof Error?error.message:'The request could not be completed')}
    finally {setBusy(false)}
  }
  return <Panel title="Student lifecycle">
    <div className="inner stack"><div className="row-between"><Status value={student.status}/>
      {student.lifecycle_on&&<time>{asDate(student.lifecycle_on,i18n.language)}</time>}</div>
      {student.lifecycle_reason&&<p>{student.lifecycle_reason}</p>}
      <div className="button-group">
        {student.status==='active'&&<FormDialog title="Pause attendance" label="Pause" outline save={f=>api(path+'/status','PATCH',{
          status:'inactive',effectiveOn:val(f,'day'),reason:val(f,'reason'),
        })}><p>{t('Existing reports and balances stay available. Future attendance and automatic fees pause.')}</p>
          <Input label="Effective date" name="day" type="date" initial={pkDate()} min={student.effective_since} max={pkDate()} required/>
          <Input label="Reason (optional)" name="reason"/>
        </FormDialog>}
        {student.status!=='active'&&<button className="button primary" disabled={busy} onClick={()=>void resume()}>{t(student.status==='inactive'?'Reactivate':'Restore student')}</button>}
        {student.status!=='archived'&&<FormDialog title="Withdraw student" label="Withdraw" outline save={f=>api(path+'/status','PATCH',{
          status:'archived',effectiveOn:val(f,'day'),reason:val(f,'reason'),
        })}><p>{t('Withdrawal stops routine activity and closes this student’s portal. It preserves Academy records and sibling access.')}</p>
          <Input label="Effective date" name="day" type="date" initial={pkDate()} min={student.lifecycle_on??student.effective_since} max={pkDate()} required/>
          <Input label="Reason (optional)" name="reason"/>
        </FormDialog>}
      </div>
      {student.status==='inactive'&&<p>{t('After reactivation, billing resumes at the next eligible anchor. Earlier balances remain unchanged.')}</p>}
      {error&&<Alert error>{error}</Alert>}
      {history.length>0&&<details><summary>{t('Status history')}</summary><div className="list">{history.map(row=>
        <div className="list-row" key={row.id}><div className="grow"><strong>{t(row.kind==='inactive'?'Inactive':'Withdrawn / archived')}</strong>
          <small>{asDate(row.starts_on,i18n.language)}{row.ends_on?' – '+asDate(row.ends_on,i18n.language):''}</small>{row.reason&&<p>{row.reason}</p>}</div></div>)}</div></details>}
      <details><summary>{t('Permanent deletion')}</summary>
        <p>{t('Only unused student records can be deleted. Linked records and activated devices require archival.')}</p>
        <FormDialog title="Permanently delete unused student" label="Delete unused record" outline button="Permanently delete" save={async f=>{
          await signWithPasskey(true)
          await api(path,'DELETE',{reference:val(f,'reference')})
          navigate('/portal/students',{replace:true})
        }}><p>{t('This removes the student and empty enrollment. Family accounts and audit history are retained.')}</p>
          <p><bdi>{student.reference}</bdi></p><Input label="Enter the student reference" name="reference" required/>
        </FormDialog>
      </details>
    </div>
  </Panel>
}
export default function Students() {
  const catalogue=useApi<Catalogue>('/owner/settings')
  return <Load query={catalogue}>{data=><Routes><Route index element={<Roster catalogue={data}/>}/><Route path=":id" element={<StudentDetail catalogue={data}/>}/></Routes>}</Load>
}
