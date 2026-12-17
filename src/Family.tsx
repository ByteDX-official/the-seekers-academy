import { Bell, BookOpen, CalendarDays, ChevronDown, ClipboardCheck, Clock3, Download, GraduationCap, MessageCircle, ReceiptText, Share2, Smartphone, Wallet } from 'lucide-react'
import { lazy, Suspense, useRef, useState } from 'react'
import { Link, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { Account, JoiningPrecision } from '../shared/domain'
import { pkDate } from '../shared/calendar'
import { api, invalidate, upload, useApi } from './api'
import { languageOptions } from './Language'
import { useInstall, useLite } from './device'
import { PinnedNotice } from './Updates'
import Updates from './Updates'
import { ActionForm, Alert, asDate, asMoney, asTime, Attachment, Check, check, Empty, file, FileField, FormDialog, initials, joiningLabel, Input, LineLink, Load, PageTitle, Panel, Ring, Select, Status, Textarea, val } from './ui'

const MarksChart=lazy(()=>import('./MarksChart'))
type Child={id:string;name:string;class_name:string;joining_precision:JoiningPrecision;joining_value:string|null;baseline_on:string|null;duration_days:number|null}
type Attendance={day:string;status:string;arrival_at:number|null;checkout_at:number|null}
type Subject={id:string;subject:string;percent:number|null;phase:string|null;mode:string|null;baseline_on:string|null;updated_at:number|null;version:string|null}
type Coverage={overall:{percent:number|null;known:number;total:number;knownWeight:number;totalWeight:number};subjects:Subject[];revision:{day:string;subject:string;remarks:string}[]}
type Report={day:string;version:number;published_at:number;data:{
  coverage?:Coverage|null;
  activities:{id:string;subject:string|null;types:string[];topic:string;remarks:string;attachment_id:string|null}[];
  homework:{id:string;subject:string|null;title:string;description:string;due_on:string|null;status:string;remarks:string;attachment_id:string|null}[];
}}
export type Assessment={id:string;topic:string;subject:string;day:string;is_baseline:number;marks:number|null;total:number;status:string|null;remarks:string|null}
type Records={attendance:{attended:number;total:number;records:Attendance[];next:string|null};coverage:Coverage;reports:Report[];next:string|null;testNext:string|null;tests:Assessment[];
  examSchedule:{id:string;title:string;day:string}[];testAggregate:{marks:number;total:number};fees?:{balance:number;due_on:string|null}}
type Invoice={id:string;cycle_start:string;cycle_end:string;due_on:string;amount:number;paid:number;discount:number;kind:string}
type FeeData={invoices:Invoice[];payments:{id:string;receipt:string;received_on:string;amount:number;reversed:number}[];
  proofs:{id:string;status:string;reference:string;attachment_id:string}[];details:{payment_details:string;payment_qr:string|null}}

function StudentPicker({child,children,onChange}:{child:Child;children:Child[];onChange:(id:string)=>void}) {
  const {t,i18n}=useTranslation()
  return <div className="student-picker"><span className="avatar large">{initials(child.name)}</span><div><strong>{child.name}</strong><small>{child.class_name} · {joiningLabel(child,t,i18n.language)}{child.duration_days!==null&&<> · <bdi>{child.duration_days}</bdi> {t('days')}</>}</small></div>
    {children.length>1&&<label className="select-inline"><select aria-label={t('Switch student')} value={child.id} onChange={event=>onChange(event.target.value)}>
      {children.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select><ChevronDown size={16}/></label>}
  </div>
}
function AttendanceList({records}:{records:Attendance[]}) {
  const {t,i18n}=useTranslation()
  if(!records.length) return <Empty icon={<CalendarDays size={25}/>}>{t('No attendance has been recorded.')}</Empty>
  return <div className="list">{records.map(row=><div className="list-row" key={row.day}><span className="feature-icon muted"><CalendarDays size={18}/></span>
    <div className="grow"><strong>{asDate(row.day,i18n.language)}</strong>{row.arrival_at&&<small dir="ltr">{asTime(row.arrival_at)}{row.checkout_at?' → '+asTime(row.checkout_at):''}</small>}</div>
    <Status value={row.status}/></div>)}</div>
}
function SubjectRows({coverage}:{coverage:Coverage}) {
  const {t,i18n}=useTranslation()
  return coverage.subjects.length?<div className="subject-list">{coverage.subjects.map(row=><div className="subject-row" key={row.id}>
    <div className="row-between"><strong>{row.subject}</strong><span dir="ltr">{row.percent===null?t('Unknown'):row.percent+'%'}</span></div>
    <div className="progress-track" aria-hidden="true"><i style={{width:(row.percent??0)+'%'}}/></div>
    <small>{row.mode?t(row.mode==='estimated'?'Estimated':'Weighted units'):t('Unknown')}{row.phase?' · '+t(({coverage:'Coverage',completed:'Completed',revision:'Revision',exam:'Exam preparation'} as Record<string,string>)[row.phase]):''}
      {row.updated_at?' · '+asDate(row.updated_at,i18n.language):''}{row.baseline_on?' · '+t('Baseline')+' '+asDate(row.baseline_on,i18n.language):''}</small>
  </div>)}</div>:<Empty/>
}
function Reports({reports,snapshots=false}:{reports:Report[];snapshots?:boolean}) {
  const {t,i18n}=useTranslation()
  const visible=reports.filter(row=>row.data.activities.length||row.data.homework.length)
  return visible.length?<div className="timeline">{visible.map(row=><article key={row.day}>
    <h3>{asDate(row.day,i18n.language)} {row.version>1&&<small>· {t('Corrected')}</small>}</h3>
    {row.data.activities.map(item=><div className="timeline-item" key={item.id}><span className="feature-icon gold"><BookOpen size={17}/></span>
      <div><strong>{item.topic||item.subject||item.types.map(type=>t(type)).join(' · ')}</strong><small>{[item.subject,...item.types.map(type=>t(type))].filter(Boolean).join(' · ')}</small>
        {item.remarks&&<p className="pre-wrap">{item.remarks}</p>}<Attachment id={item.attachment_id}/></div></div>)}
    {row.data.homework.map(item=><div className="timeline-item" key={item.id}><span className="feature-icon blue"><ClipboardCheck size={17}/></span>
      <div><strong>{item.title}</strong><small>{t('Homework')}{item.due_on?' · '+t('Due')+' '+asDate(item.due_on,i18n.language):''}</small><p>{item.description}</p>
        <Status value={item.status}/>{item.remarks&&<p>{item.remarks}</p>}<Attachment id={item.attachment_id}/></div></div>)}
    {snapshots&&row.data.coverage&&<details>
      <summary>{t('Syllabus snapshot')} · {asDate(row.published_at,i18n.language)}</summary>
      <SubjectRows coverage={row.data.coverage}/>
    </details>}
  </article>)}</div>:<Empty icon={<BookOpen size={26}/>}>{t('No learning update published yet.')}</Empty>
}
function Tests({records,before,changePage}:{records:Records;before:string;changePage:(value:string)=>void}) {
  const {t,i18n}=useTranslation()
  return <div className="stack">
    <Panel title="Assessment history" icon={<ClipboardCheck size={20}/>}>
      {records.testAggregate.total>0&&<div className="test-summary"><div><small>{t('Marked assessments')}</small><strong dir="ltr">{records.testAggregate.marks} / {records.testAggregate.total}</strong></div>
        <Suspense fallback={null}><MarksChart tests={records.tests}/></Suspense></div>}
      {records.tests.length?<div className="list">{records.tests.map(row=><div key={row.id} className="list-row"><span className="feature-icon blue"><ClipboardCheck size={19}/></span>
        <div className="grow"><strong>{row.topic}</strong><small>{row.subject} · {asDate(row.day,i18n.language)}{Boolean(row.is_baseline)&&' · '+t('Baseline')}</small>{row.remarks&&<p>{row.remarks}</p>}</div>
        {row.status==='scored'?<strong className="score" dir="ltr">{row.marks} / {row.total}</strong>:<Status value={row.status??'pending'} label={row.status?undefined:'Scheduled'}/>}</div>)}</div>:<Empty>{t('No results published yet.')}</Empty>}
      {records.testNext&&<button className="button outline" onClick={()=>changePage(records.testNext??'')}>{t('Older tests')}</button>}
      {before&&<button className="text-button" onClick={()=>changePage('')}>{t('Newest tests')}</button>}
    </Panel>
    <Panel title="Upcoming exams"  icon={<GraduationCap size={20}/>}>{records.examSchedule.length?<div className="list">{records.examSchedule.map(row=><div className="list-row" key={row.id}>
      <strong className="grow">{row.title}</strong><time>{asDate(row.day,i18n.language)}</time></div>)}</div>:<Empty>{t('No exams scheduled.')}</Empty>}</Panel>
  </div>
}
function Fees({child}:{child:Child}) {
  const query=useApi<FeeData>('/parent/fees/'+child.id)
  const {t,i18n}=useTranslation()
  return <Load query={query}>{data=><div className="stack">
    <Panel title="Fee statement" icon={<Wallet size={20}/>}>
      {data.invoices.length?<div className="list">{data.invoices.map(row=><div className="list-row" key={row.id}>
        <div className="grow"><strong>{asDate(row.cycle_start,i18n.language)} – {asDate(row.cycle_end,i18n.language)}</strong>
          <small>{t('Due')} {asDate(row.due_on,i18n.language)} · <bdi>{asMoney(row.amount-row.paid)}</bdi> {t('Outstanding')}</small></div>
        <Status value={row.paid===row.amount?'verified':'pending'} label={row.paid===row.amount?'Paid':row.due_on<pkDate()?'Overdue':row.cycle_start>pkDate()?'Advance invoice':'Outstanding'}/></div>)}</div>:<Empty/>}
    </Panel>
    <div className="two-column"><Panel title="Bank transfer details"><p className="panel-copy pre-wrap">{data.details.payment_details||t('Contact the academy')}</p><Attachment id={data.details.payment_qr}/></Panel>
    <Panel title="Payment proofs" action={<SubmitProof key={child.id} studentId={child.id}/>}>
      {data.proofs.length?<div className="list">{data.proofs.map(row=><div className="list-row" key={row.id}><strong className="grow">{row.reference}</strong><Status value={row.status}/><Attachment id={row.attachment_id}/></div>)}</div>:<Empty/>}
    </Panel></div>
    <Panel title="Receipts" icon={<ReceiptText size={20}/>}>{data.payments.length?<div className="list">{data.payments.map(row=><div className="list-row" key={row.id}>
      <span className="feature-icon gold"><ReceiptText size={18}/></span><div className="grow"><strong dir="ltr">{row.receipt}</strong><small>{asDate(row.received_on,i18n.language)} · {asMoney(row.amount)}</small></div>
      {row.reversed===1&&<Status value="archived" label="Reversed"/>}<Link className="button outline" to={'/portal/receipt/'+row.id}>{t('Receipt')}</Link>
    </div>)}</div>:<Empty/>}</Panel>
  </div>}</Load>
}
const decodeKey=(value:string)=>Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/')),char=>char.charCodeAt(0))
function SubmitProof({studentId}:{studentId:string}) {
  const attachmentId=useRef<string|null>(null)
  return <FormDialog title="Submit payment proof" save={async f=>{
    const attachment=file(f)
    if(!attachment) throw new Error('Choose a payment proof file')
    attachmentId.current??=(await upload(attachment)).id
    const result=await api('/parent/proofs','POST',{studentId,attachmentId:attachmentId.current,reference:val(f,'reference')})
    attachmentId.current=null
    return result
  }}><Input label="Reference" name="reference" required/><FileField onChange={()=>{attachmentId.current=null}}/></FormDialog>
}
export function DeviceOptions({user,contact}:{user:Account;contact?:string}) {
  const {t}=useTranslation()
  const install=useInstall()
  const {lite,setLite}=useLite()
  const push=useApi<{enabled:boolean;publicKey:string|null}>('/push/config')
  const [note,setNote]=useState('')
  const [error,setError]=useState('')
  async function act(action:()=>Promise<unknown>,success:string) {
    setError('');setNote('')
    try { await action();setNote(success) } catch(error) {setError(error instanceof Error?error.message:'The request could not be completed')}
  }
  async function enable() {
    if(!('Notification' in window)||!('PushManager' in window)||!navigator.serviceWorker) throw new Error('Push is unavailable in this browser. On iPhone, open the installed Home Screen app.')
    if(!push.data?.publicKey) throw new Error('Push is disabled. Your in-app updates are available.')
    const registration=await navigator.serviceWorker.getRegistration()
    if(!registration?.active) throw new Error('Open the built local preview or install the app first.')
    const permission=await Notification.requestPermission()
    if(permission!=='granted') throw new Error('Notifications were not allowed. Change the permission in your browser settings to try again.')
    const existing=await registration.pushManager.getSubscription()
    const publicKey=decodeKey(push.data.publicKey)
    const oldKey=existing?.options.applicationServerKey
    if(existing && oldKey && new Uint8Array(oldKey).some((byte,index)=>byte!==publicKey[index])) await existing.unsubscribe()
    const subscription=await registration.pushManager.getSubscription()??await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:publicKey})
    await api('/push/subscription','PUT',subscription.toJSON())
  }
  return <div className="two-column"><Panel title="Language">
    <ActionForm button="Save preferences" save={f=>api('/auth/preferences','PATCH',{language:val(f,'language'),promotional:check(f,'promotional')})}>
      <Select label="Display language" name="language" initial={user.language} items={languageOptions} translateItems={false}/>
      <Check name="promotional" label="Promotional alerts" initial={user.promotional}/>
    </ActionForm>
  </Panel><Panel title="Install the app" icon={<Smartphone size={19}/>}>
    <div className="stack inner"><p>{t('Protect your device with a screen lock if it is shared.')}</p><p>{t('On iPhone, use Share → Add to Home Screen in Safari.')}</p>
      {install.ready&&<button className="button outline" onClick={()=>void install.install()}><Download size={18}/>{t('Install')}</button>}
      <label className="check"><input type="checkbox" checked={lite} onChange={event=>setLite(event.target.checked)}/>{t('Lite mode')}</label>
      {contact&&<a className="button outline" href={'https://wa.me/'+contact.replace(/^\+/u,'')} target="_blank" rel="noreferrer"><MessageCircle size={18}/>{t('Official WhatsApp')}</a>}
      <button className="button outline" onClick={()=>void act(async()=>{
        const url=location.origin+'/academy'
        if(navigator.share) await navigator.share({title:t('The Seeker’s Academy'),url})
        else await navigator.clipboard.writeText(url)
      },'Public profile link ready.')}><Share2 size={18}/>{t('Share academy profile')}</button>
    </div>
  </Panel><Panel title="Device notifications" icon={<Bell size={19}/>}>
    <div className="stack inner">
      {push.data?.enabled===false&&<p>{t("Push is disabled. Your in-app updates are available.")}</p>}
      <button className="button outline" disabled={!push.data?.enabled} onClick={()=>void act(enable,'Push enabled for this device.')}>{t('Enable notifications')}</button>
      <button className="button outline" onClick={()=>void act(async()=>{
        const registration=await navigator.serviceWorker?.getRegistration()
        const subscription=await registration?.pushManager.getSubscription()
        await api('/push/subscription','DELETE')
        await subscription?.unsubscribe()
      },'Push disabled for this device.')}>{t('Disable notifications')}</button>
      <button className="button outline" onClick={()=>void act(async()=>{await api('/push/test','POST');await invalidate()},'Check the Updates tab for your test alert.')}>{t('Send test alert')}</button>
      {note&&<Alert>{t(note)}</Alert>}{error&&<Alert error>{t(error)}</Alert>}
    </div>
  </Panel></div>
}
function Profile({user,children,contact}:{user:Account;children:Child[];contact?:string}) {
  const {t,i18n}=useTranslation()
  const submission=useRef<{key:string;content:string}|null>(null)
  const leave=useApi<{rows:{id:string;name:string;from_day:string;to_day:string;reason:string;status:string}[]}>('/parent/leave',user.role==='parent')
  return <div className="stack"><PageTitle title="Profile" subtitle={user.name}/><DeviceOptions user={user} contact={contact}/>
    {user.role==='parent'&&<Panel title="Leave requests" action={children.length>0?<FormDialog title="Request leave" save={async f=>{
      const data={studentId:val(f,'studentId'),from:val(f,'from'),to:val(f,'to'),reason:val(f,'reason')}
      const content=JSON.stringify(data)
      if(submission.current?.content!==content) submission.current={key:crypto.randomUUID(),content}
      const result=await api('/parent/leave','POST',{...data,requestKey:submission.current.key})
      submission.current=null
      return result
    }}><Select label="Choose a student" name="studentId" items={children} initial={children[0]?.id} translateItems={false}/>
      <div className="form-grid"><Input label="From" name="from" type="date" initial={pkDate()} min={pkDate()} required/><Input label="To" name="to" type="date" initial={pkDate()} min={pkDate()} required/></div>
      <Textarea label="Reason (optional)" name="reason"/></FormDialog>:undefined}>
      <Load query={leave}>{data=>data.rows.length?<div className="list">{data.rows.map(row=><div key={row.id} className="list-row">
        <div className="grow"><strong>{row.name}</strong><small>{asDate(row.from_day,i18n.language)} – {asDate(row.to_day,i18n.language)}</small></div><Status value={row.status}/></div>)}</div>:<Empty>{t('No leave requests yet.')}</Empty>}</Load>
    </Panel>}
  </div>
}
function HomeDashboard({child,records,user}:{child:Child;records:Records;user:Account}) {
  const {t,i18n}=useTranslation()
  const today=records.attendance.records.find(row=>row.day===pkDate())
  const last=records.reports.find(row=>row.data.activities.length||row.data.homework.length)
  const latestTest=records.tests.find(row=>row.status)
  return <div className="stack">
    <PinnedNotice/>
    <section className="family-hero"><div><div className="eyebrow">{t('Today at the academy')}</div><h1>{t('Welcome back')}, <bdi>{user.name.split(' ')[0]}</bdi>.</h1><p>{asDate(pkDate(),i18n.language,{weekday:'long'})}</p></div><GraduationCap aria-hidden="true" className="hero-cap" size={154} strokeWidth={1}/></section>
    <div className="metric-grid family-metrics">
      <Panel className="metric"><span className="feature-icon green"><CalendarDays size={22}/></span><small>{t('Attendance today')}</small><Status value={today?.status??'unmarked'}/><LineLink to="/portal/attendance">{t('View attendance')}</LineLink></Panel>
      <Panel className="metric"><span className="feature-icon purple"><BookOpen size={22}/></span><small>{t('Syllabus coverage')}</small><strong>{records.coverage.overall.percent===null?t('Unknown'):records.coverage.overall.percent+'%'}</strong><LineLink to="/portal/learning">{t('View learning')}</LineLink></Panel>
      <Panel className="metric"><span className="feature-icon blue"><ClipboardCheck size={22}/></span><small>{t('Tests')}</small><strong dir="ltr">{latestTest?.status==='scored'?latestTest.marks+' / '+latestTest.total:latestTest?t(latestTest.status==='absent'?'Absent':'Not assessed'):'—'}</strong><LineLink to="/portal/tests">{t('View tests')}</LineLink></Panel>
      {records.fees&&<Panel className="metric"><span className="feature-icon gold"><Wallet size={22}/></span><small>{t('Fee balance')}</small><strong dir="ltr">{asMoney(records.fees.balance)}</strong><LineLink to="/portal/fees">{t('View fees')}</LineLink></Panel>}
    </div>
    <div className="two-column"><Panel title="Latest learning" icon={<BookOpen size={19}/>} action={<LineLink to="/portal/learning">{t('View all')}</LineLink>}>
      <Reports reports={last?[last]:[]}/></Panel>
      <Panel title="Syllabus coverage" icon={<GraduationCap size={21}/>}><div className="coverage-summary"><Ring value={records.coverage.overall.percent} label={t('Coverage')}/>
        <div><strong><bdi>{records.coverage.overall.known} / {records.coverage.overall.total}</bdi> {t('subjects with known coverage')}</strong>
        <p>{t('Coverage measures what has been taught.')}</p>{child.baseline_on&&<small>{t('Baseline')} {asDate(child.baseline_on,i18n.language)}</small>}</div></div>
        <SubjectRows coverage={{...records.coverage,subjects:records.coverage.subjects.slice(0,3)}}/></Panel>
    </div>
  </div>
}
export default function Family({user}:{user:Account}) {
  const {t,i18n}=useTranslation()
  const prefix=user.role==='parent'?'/parent':'/student'
  const query=useApi<{children:Child[];contact:{whatsapp:string}}> (prefix+'/children')
  const [preferred,setPreferred]=useState(sessionStorage.getItem('academy-child')??'')
  const location=useLocation()
  const navigate=useNavigate()
  const requested=new URLSearchParams(location.search).get('child')
  const child=query.data?.children.find(row=>row.id===(requested??preferred))??query.data?.children[0]
  const [before,setBefore]=useState('')
  const [attendanceBefore,setAttendanceBefore]=useState('')
  const [testBefore,setTestBefore]=useState('')
  const params=new URLSearchParams()
  if(before&&location.pathname.endsWith('/learning')) params.set('before',before)
  if(attendanceBefore&&location.pathname.endsWith('/attendance')) params.set('attendanceBefore',attendanceBefore)
  if(testBefore&&location.pathname.endsWith('/tests')) params.set('testBefore',testBefore)
  const data=useApi<Records>(prefix+'/children/'+(child?.id??'')+(params.size?'?'+params:''),Boolean(child))
  return <Routes>
    <Route path="updates" element={<Updates/>}/>
    <Route path="profile" element={<Profile user={user} children={query.data?.children??[]} contact={query.data?.contact.whatsapp}/>}/>
    <Route path="*" element={<Load query={query}>{information=>child?<div className="stack">
      <StudentPicker child={child} children={information.children} onChange={id=>{setPreferred(id);setBefore('');setAttendanceBefore('');setTestBefore('');sessionStorage.setItem('academy-child',id);if(requested) navigate(location.pathname,{replace:true})}}/>
      <Load query={data}>{records=><Routes>
        <Route index element={<HomeDashboard child={child} records={records} user={user}/>}/>
        <Route path="attendance" element={<><PageTitle title="Attendance history"/><Panel title="Attendance rate" icon={<Clock3 size={20}/>}>
          <div className="coverage-summary"><Ring value={records.attendance.total?Math.round(records.attendance.attended/records.attendance.total*100):null} label={t('Attendance')}/>
            <span>{records.attendance.attended} / {records.attendance.total} {t('marked working sessions attended')}</span></div><AttendanceList records={records.attendance.records}/>
          {records.attendance.next&&<button className="button outline" onClick={()=>setAttendanceBefore(records.attendance.next??'')}>{t('Older attendance')}</button>}
          {attendanceBefore&&<button className="text-button" onClick={()=>setAttendanceBefore('')}>{t('Newest attendance')}</button>}</Panel></>}/>
        <Route path="learning" element={<div className="stack"><PageTitle title={user.role==='parent'?'Learning':'Study'}/><Panel title="Syllabus coverage"><div className="coverage-summary">
          <Ring value={records.coverage.overall.percent} label={t('Coverage')}/><div><strong>{records.coverage.overall.known}/{records.coverage.overall.total} {t('subjects with known coverage')}</strong>
            <p>{t('Coverage measures what has been taught.')}</p><small>{t('Known weight')} {records.coverage.overall.knownWeight}/{records.coverage.overall.totalWeight}</small></div>
        </div><SubjectRows coverage={records.coverage}/></Panel>
          {records.coverage.revision.length>0&&<Panel title="Revision and practice"><div className="list">{records.coverage.revision.map((row,index)=><div className="list-row" key={row.day+index}>
            <div><strong>{row.subject}</strong><p>{row.remarks}</p></div><time>{asDate(row.day,i18n.language)}</time></div>)}</div></Panel>}
          <Panel title="Learning reports"><Reports reports={records.reports} snapshots/>
            {records.next&&<button className="button outline" onClick={()=>setBefore(records.next??'')}>{t('Older reports')}</button>}
            {before&&<button className="text-button" onClick={()=>setBefore('')}>{t('Newest reports')}</button>}</Panel></div>}/>
        <Route path="tests" element={<><PageTitle title="Tests"/><Tests records={records} before={testBefore} changePage={setTestBefore}/></>}/>
        {user.role==='parent'&&<Route path="fees" element={<><PageTitle title="Fees"/><Fees child={child}/></>}/>}
        <Route path="*" element={<Empty>Screen unavailable.</Empty>}/>
      </Routes>}</Load></div>:<Empty>{t('No linked students yet.')}</Empty>}</Load>}/>
  </Routes>
}
