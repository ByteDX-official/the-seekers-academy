import { Bell, BookOpen, CalendarDays, ClipboardCheck, Clock3, Download, GraduationCap, MessageCircle, ReceiptText, Share2, Smartphone, Wallet } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { Link, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { Account, JoiningPrecision, StudyMode } from '../shared/domain'
import { diaryNames } from '../shared/domain'
import { pkDate } from '../shared/calendar'
import { api, invalidate, useApi } from './api'
import { languageOptions } from './Language'
import { useInstall, useLite } from './device'
import { PinnedNotice } from './Updates'
import Updates from './Updates'
import { ActionForm, Alert, asDate, asMoney, asTime, Attachment, Check, check, Empty, initials, joiningLabel, LineLink, Load, PageTitle, Panel, Ring, Select, Status, val } from './ui'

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
type DiaryEntry={day:string;status:keyof typeof diaryNames;remarks:string;subject:string|null}
type Records={studyMode:StudyMode;schoolDiary:DiaryEntry[];chapters:{id:string;subject:string;title:string;completed:number}[];attendance:{attended:number;total:number;records:Attendance[];next:string|null};coverage:Coverage|null;reports:Report[];next:string|null;testNext:string|null;tests:Assessment[];
  examSchedule:{id:string;title:string;day:string}[];testAggregate:{marks:number;total:number};fees?:{balance:number;due_on:string|null;latest_receipt:string|null}}
type Invoice={id:string;cycle_start:string;cycle_end:string;due_on:string;amount:number;paid:number;discount:number;kind:string}
type FeeData={invoices:Invoice[];payments:{id:string;receipt:string;received_on:string;amount:number;reversed:number}[];
  details:{payment_details:string;payment_qr:string|null}}

function StudentPicker({child,children,onChange}:{child:Child;children:Child[];onChange:(id:string)=>void}) {
  const {t,i18n}=useTranslation()
  return <div className="stack">
    {children.length>1&&<div className="button-group" role="group" aria-label={t('Switch student')}>{children.map(row=><button
      type="button" className={'button '+(row.id===child.id?'primary':'outline')} aria-pressed={row.id===child.id} key={row.id} onClick={()=>onChange(row.id)}>
      <bdi>{row.name}</bdi></button>)}</div>}
    <div className="student-picker"><span className="avatar large">{initials(child.name)}</span>
      <div><strong>{child.name}</strong><small>{child.class_name} · {joiningLabel(child,t,i18n.language)}{child.duration_days!==null&&<> · <bdi>{child.duration_days}</bdi> {t('days')}</>}</small></div>
    </div>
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
    {records.studyMode!=='diary'&&<Panel title="Upcoming exams" icon={<GraduationCap size={20}/>}>{records.examSchedule.length?<div className="list">{records.examSchedule.map(row=><div className="list-row" key={row.id}>
      <strong className="grow">{row.title}</strong><time>{asDate(row.day,i18n.language)}</time></div>)}</div>:<Empty>{t('No exams scheduled.')}</Empty>}</Panel>}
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
    <Panel title="Bank transfer details"><p className="panel-copy pre-wrap">{data.details?.payment_details||t('Contact the academy')}</p><Attachment id={data.details?.payment_qr}/></Panel>
    <Panel title="Receipts" icon={<ReceiptText size={20}/>}>{data.payments.length?<div className="list">{data.payments.map(row=><div className="list-row" key={row.id}>
      <span className="feature-icon gold"><ReceiptText size={18}/></span><div className="grow"><strong dir="ltr">{row.receipt}</strong><small>{asDate(row.received_on,i18n.language)} · {asMoney(row.amount)}</small></div>
      {row.reversed===1&&<Status value="archived" label="Reversed"/>}<Link className="button outline" to={'/portal/receipt/'+row.id}>{t('Receipt')}</Link>
    </div>)}</div>:<Empty/>}</Panel>
  </div>}</Load>
}
const decodeKey=(value:string)=>Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/')),char=>char.charCodeAt(0))
export function DeviceOptions({user,contact}:{user:Account;contact?:string}) {
  const {t}=useTranslation()
  const install=useInstall()
  const {lite,setLite}=useLite()
  const push=useApi<{enabled:boolean;publicKey:string|null;sharedDevice:boolean}>('/push/config')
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
        await api('/push/subscription','DELETE')
      },'Push disabled for this device.')}>{t('Disable notifications')}</button>
      <button className="button outline" onClick={()=>void act(async()=>{await api('/push/test','POST');await invalidate()},'Check the Updates tab for your test alert.')}>{t('Send test alert')}</button>
      {note&&<Alert>{t(note)}</Alert>}{error&&<Alert error>{t(error)}</Alert>}
    </div>
  </Panel></div>
}
function Profile({user,contact}:{user:Account;contact?:string}) {
  const {t}=useTranslation()
  return <div className="stack"><PageTitle title="Profile" subtitle={user.name}>
    <Link className="button outline" to="/profiles">{t('Profiles on this phone')}</Link>
  </PageTitle><DeviceOptions user={user} contact={contact}/></div>
}
function SchoolDiary({rows,home=false}:{rows:DiaryEntry[];home?:boolean}) {
  const {t,i18n}=useTranslation()
  const entries=home?rows.slice(0,1):rows
  return <Panel title="School diary" icon={<ClipboardCheck size={19}/>}>
    {entries.length?<div className="list">{entries.map(row=><div className="list-row" key={row.day}>
      <div className="grow"><strong>{asDate(row.day,i18n.language)}</strong>{row.subject&&<small>{row.subject}</small>}{row.remarks&&<p>{row.remarks}</p>}</div>
      <Status value={row.status==='none'?'unmarked':row.status==='partial'?'pending':'completed'} label={diaryNames[row.status]}/>
    </div>)}</div>:<Empty>{t('No school diary update recorded.')}</Empty>}
  </Panel>
}
function HomeDashboard({records,user,contact}:{records:Records;user:Account;contact?:string}) {
  const {t,i18n}=useTranslation()
  const today=records.attendance.records.find(row=>row.day===pkDate())
  const last=records.reports.find(row=>row.data.activities.length||row.data.homework.length)
  const latestTest=records.tests.find(row=>row.status)
  const nextTest=records.tests.filter(row=>!row.status&&row.day>=pkDate()).at(-1)
  const coverage=records.coverage
  return <div className="stack">
    <section className="family-hero"><div><div className="eyebrow">{t('Today at the academy')}</div><h1>{t('Welcome back')}, <bdi>{user.name.split(' ')[0]}</bdi>.</h1><p>{asDate(pkDate(),i18n.language,{weekday:'long'})}</p></div><GraduationCap aria-hidden="true" className="hero-cap" size={154} strokeWidth={1}/></section>
    <div className="two-column">
      <Panel title="Attendance today" icon={<CalendarDays size={22}/>} action={<LineLink to="/portal/attendance">{t('View attendance')}</LineLink>}>
        <div className="inner"><Status value={today?.status??'unmarked'}/>{today?.arrival_at&&<span> · <bdi>{asTime(today.arrival_at)}</bdi></span>}</div>
      </Panel>
      {records.studyMode!=='exam'&&<SchoolDiary rows={records.schoolDiary} home/>}
    </div>
    <Panel title="Latest learning" icon={<BookOpen size={19}/>} action={<LineLink to="/portal/learning">{t('View all')}</LineLink>}>
      <Reports reports={last?[last]:[]}/>
    </Panel>
    {coverage&&<Panel title="Syllabus coverage" icon={<GraduationCap size={21}/>} action={<LineLink to="/portal/learning">{t('View learning')}</LineLink>}>
      <div className="coverage-summary"><Ring value={coverage.overall.percent} label={t('Coverage')}/>
        <div><strong><bdi>{coverage.overall.known} / {coverage.overall.total}</bdi> {t('subjects with known coverage')}</strong>
        <p>{t('Coverage measures what has been taught.')}</p></div></div>
      <SubjectRows coverage={{...coverage,subjects:coverage.subjects.slice(0,3)}}/>
    </Panel>}
    <div className="two-column">
      <Panel title="Tests" icon={<ClipboardCheck size={20}/>} action={<LineLink to="/portal/tests">{t('View tests')}</LineLink>}>
        {latestTest||nextTest?<div className="inner stack">{latestTest&&<div><strong>{latestTest.topic}</strong> · {latestTest.status==='scored'?<bdi>{latestTest.marks} / {latestTest.total}</bdi>:<Status value={latestTest.status??'pending'}/>}</div>}
          {nextTest&&<p>{t('Scheduled')} · {nextTest.topic} · {asDate(nextTest.day,i18n.language)}</p>}</div>:<Empty>No results published yet.</Empty>}
      </Panel>
      {records.fees&&<Panel title="Fee balance" icon={<Wallet size={20}/>} action={<LineLink to="/portal/fees">{t('View fees')}</LineLink>}>
        <div className="inner stack"><strong dir="ltr">{asMoney(records.fees.balance)}</strong>
          {records.fees.due_on&&<p>{t('Due')} · {asDate(records.fees.due_on,i18n.language)}</p>}
          {records.fees.latest_receipt&&<LineLink to={'/portal/receipt/'+records.fees.latest_receipt}>{t('Latest receipt')}</LineLink>}
        </div></Panel>}
    </div>
    {contact&&<a className="button outline family-contact" target="_blank" rel="noreferrer" href={'https://wa.me/'+contact.replace(/^\+/u,'')}><MessageCircle size={20}/>{t('Official WhatsApp')}</a>}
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
    <Route path="profile" element={<Profile user={user} contact={query.data?.contact?.whatsapp}/>}/>
    <Route path="*" element={<Load query={query}>{information=>child?<div className="stack">
      {location.pathname==='/portal'&&<PinnedNotice/>}
      <StudentPicker child={child} children={information.children} onChange={id=>{setPreferred(id);setBefore('');setAttendanceBefore('');setTestBefore('');sessionStorage.setItem('academy-child',id);if(requested) navigate(location.pathname,{replace:true})}}/>
      <Load query={data}>{records=><Routes>
        <Route index element={<HomeDashboard records={records} user={user} contact={information.contact?.whatsapp}/>}/>
        <Route path="attendance" element={<><PageTitle title="Attendance history"/><Panel title="Attendance rate" icon={<Clock3 size={20}/>}>
          <div className="coverage-summary"><Ring value={records.attendance.total?Math.round(records.attendance.attended/records.attendance.total*100):null} label={t('Attendance')}/>
            <span>{records.attendance.attended} / {records.attendance.total} {t('marked working sessions attended')}</span></div><AttendanceList records={records.attendance.records}/>
          {records.attendance.next&&<button className="button outline" onClick={()=>setAttendanceBefore(records.attendance.next??'')}>{t('Older attendance')}</button>}
          {attendanceBefore&&<button className="text-button" onClick={()=>setAttendanceBefore('')}>{t('Newest attendance')}</button>}</Panel></>}/>
        <Route path="learning" element={<div className="stack"><PageTitle title={user.role==='parent'?'Learning':'Study'}/>{records.coverage&&<Panel title="Syllabus coverage"><div className="coverage-summary">
          <Ring value={records.coverage.overall.percent} label={t('Coverage')}/><div><strong>{records.coverage.overall.known}/{records.coverage.overall.total} {t('subjects with known coverage')}</strong>
            <p>{t('Coverage measures what has been taught.')}</p><small>{t('Known weight')} {records.coverage.overall.knownWeight}/{records.coverage.overall.totalWeight}</small></div>
        </div><SubjectRows coverage={records.coverage}/></Panel>}
          {Boolean(records.coverage?.revision.length)&&<Panel title="Revision and practice"><div className="list">{records.coverage?.revision.map((row,index)=><div className="list-row" key={row.day+index}>
            <div><strong>{row.subject}</strong><p>{row.remarks}</p></div><time>{asDate(row.day,i18n.language)}</time></div>)}</div></Panel>}
          {records.chapters.length>0&&<Panel title="Chapter progress"><div className="list">{records.chapters.map(chapter=><div className="list-row" key={chapter.id}>
            <div className="grow"><strong>{chapter.title}</strong><small>{chapter.subject}</small></div>
            <Status value={chapter.completed?'completed':'unmarked'} label={chapter.completed?'Completed':'Not yet recorded'}/>
          </div>)}</div></Panel>}
          {records.studyMode!=='exam'&&<SchoolDiary rows={records.schoolDiary}/>}
          <Panel title="Learning reports"><Reports reports={records.reports} snapshots/>
            {records.next&&<button className="button outline" onClick={()=>setBefore(records.next??'')}>{t('Older reports')}</button>}
            {before&&<button className="text-button" onClick={()=>setBefore('')}>{t('Newest reports')}</button>}</Panel></div>}/>
        <Route path="tests" element={<><PageTitle title="Tests"/><Tests records={records} before={testBefore} changePage={setTestBefore}/></>}/>
        {user.role==='parent'&&<Route path="fees" element={<><PageTitle title="Fees"/><Fees child={child}/></>}/>}
        <Route path="*" element={<Empty>Screen unavailable.</Empty>}/>
      </Routes>}</Load></div>:<Empty>{t('No linked students yet.')}</Empty>}</Load>}/>
  </Routes>
}
