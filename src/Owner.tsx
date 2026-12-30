import { displayTimeRange } from '../shared/time-display'
import { InstallAction } from './Install'
import { ArrowDownRight, ArrowRight, Bell, BookOpen, CalendarDays, CheckCircle2, ClipboardCheck, Clock3, GraduationCap, LayoutGrid, Megaphone, Plus, ReceiptText, UserRoundPlus, Users, Wallet, Settings, Smartphone, ListChecks, Store, Shield, Download } from 'lucide-react'
import { lazy, Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Route, Routes } from 'react-router-dom'
import { useApi } from './api'
import { asDate, asTime, Empty, LineLink, Load, Panel, PageTitle, Ring, Status } from './ui'
import Updates from './Updates'
const Students=lazy(()=>import('./owner/Students'))
const Attendance=lazy(()=>import('./owner/Attendance'))
const LeaveReview=lazy(()=>import('./owner/Attendance').then(module=>({default:module.LeaveReview})))
const Academics=lazy(()=>import('./owner/Academics'))
const Assessment=lazy(()=>import('./owner/Assessment'))
const Administration=lazy(()=>import('./owner/Administration'))
const SchoolDiary=lazy(()=>import('./owner/SchoolDiary'))
const Messages=lazy(()=>import('./owner/Messages'))
const Billing=lazy(()=>import('./owner/Billing'))
type Overview={day:string;configured:boolean;session:{starts:string;ends:string};stats:{demo:number;roster:number;attended:number;marked:number;reports:number;fees:number;leave_count:number;proof_count:number;jobs:number};activity:{kind:string;title:string;detail:string;created_at:number}[];notice:{id:string;title:string;body:string}|null}
function OverviewPage() {
  const {t,i18n}=useTranslation()
  const query=useApi<Overview>('/owner/overview',true,15_000)
  return <Load query={query}>{data=>{
    const stats=data.stats
    const pending=Math.max(0,stats.roster-stats.marked)
    const progress=stats.roster?Math.round(stats.marked/stats.roster*100):null
    const tiles=[
      {label:'Active students',value:stats.roster,detail:'Current enrolments',icon:Users,color:'blue',to:'/portal/students'},
      {label:'Attended today',value:stats.attended,detail:t('{{count}} unmarked',{count:pending}),icon:CalendarDays,color:'green',to:'/portal/attendance'},
      {label:'Learning reports',value:stats.reports,detail:'Published today',icon:BookOpen,color:'purple',to:'/portal/academics'},
      {label:'Fees due',value:stats.fees,detail:'Invoices with a balance',icon:Wallet,color:'gold',to:'/portal/fees'},
    ]
    const shortcuts=[
      {label:'Take attendance',detail:'Check in and manage exceptions',icon:ClipboardCheck,color:'green',to:'/portal/attendance'},
      {label:'Test Generator',detail:'Create, review and print Academy examination papers.',icon:ListChecks,color:'purple',to:'/portal/assessment'},
      {label:'Log learning',detail:'Activities, homework and reports',icon:BookOpen,color:'blue',to:'/portal/academics'},
      {label:'Collect a fee',detail:'Payments and family receipts',icon:ReceiptText,color:'gold',to:'/portal/fees?collect=1'},
      ...(stats.proof_count?[{label:'Review payment proofs',detail:t('Pending payment proofs: {{count}}',{count:stats.proof_count}),icon:Wallet,color:'gold',to:'/portal/fees?review=pending'}]:[]),
      {label:'Publish a notice',detail:'Announcements and class updates',icon:Megaphone,color:'purple',to:'/portal/notices'},
      {label:'School diary',detail:'Mark school work',icon:BookOpen,color:'blue',to:'/portal/school-diary'},
      {label:'Send notification',detail:'Choose who receives it',icon:Bell,color:'purple',to:'/portal/messages'},
      ...(stats.leave_count?[{label:'Review leave',detail:t('Pending requests: {{count}}',{count:stats.leave_count}),icon:CalendarDays,color:'blue',to:'/portal/leave'}]:[]),
      {label:'Add a student',detail:'Enrolments and family links',icon:UserRoundPlus,color:'green',to:'/portal/students'},
    ]
    return <div className="dashboard stack">
      <PageTitle eyebrow={stats.demo?'Development demo · fictional data':'Owner workspace'} title="Academy dashboard" subtitle={asDate(data.day,i18n.language,{weekday:'long'})}>
        <InstallAction compact/>
        <Link className="button primary" to="/portal/students"><Plus size={19}/>{t('Add student')}</Link>
      </PageTitle>
      <section className="owner-hero">
        <div className="hero-copy"><div className="hero-tag"><span/>Asia/Karachi</div><h2>{t('Today’s academy session')}</h2>
          <p><Clock3 size={17}/> <bdi>{displayTimeRange(data.session.starts,data.session.ends,i18n.language)}</bdi> PKT</p>
          <Link className="button primary" to="/portal/attendance">{t('Open attendance')} <ArrowRight size={18}/></Link>
        </div>
        <div className="hero-art" aria-hidden="true"><div className="hero-orbit orbit-one"/><div className="hero-orbit orbit-two"/><div className="hero-orbit orbit-three"/>
          <div className="book book-bottom"/><div className="book book-top"/><GraduationCap size={145} strokeWidth={1.3}/><i className="star one"/><i className="star two"/><i className="star three"/></div>
      </section>
      {!data.configured&&<div className="setup-strip"><span className="feature-icon gold"><Settings size={19}/></span><div className="grow"><strong>{t('Set up your academy')}</strong><small>{t("Add your calendar, class catalogue and verified bank details.")}</small></div><Link className="button outline" to="/portal/settings">{t('Open setup')} <ArrowRight size={16}/></Link></div>}
      <section className="metric-grid" aria-label={t("Today’s metrics")}>{tiles.map(({label,value,detail,icon:Icon,color,to})=><Link key={label} to={to} className="panel metric metric-link">
        <div className="row-between"><span className={'feature-icon '+color}><Icon size={23}/></span><ArrowDownRight className="metric-arrow" size={18}/></div>
        <small>{t(label)}</small><strong>{value}</strong><span className="metric-detail">{t(detail)}</span>
      </Link>)}</section>
      <div className="dashboard-grid">
        <Panel title="Quick actions" icon={<LayoutGrid size={19}/>}>
          <div className="shortcut-grid">{shortcuts.map(({label,detail,icon:Icon,color,to})=><Link className="shortcut" key={label} to={to}>
            <span className={'feature-icon '+color}><Icon size={21}/></span><span className="grow"><strong>{t(label)}</strong><small>{t(detail)}</small></span><ArrowRight size={17}/></Link>)}</div>
        </Panel>
        <Panel title="Session overview" icon={<Clock3 size={19}/>} action={<LineLink to="/portal/attendance">{t('Attendance')}</LineLink>}>
          <div className="session-panel"><Ring value={progress} label={t('Marked')}/><div className="session-legend">
            <div><i className="green-dot"/><span>{t('Attended')}</span><strong>{stats.attended}</strong></div>
            <div><i className="purple-dot"/><span>{t('Other marked')}</span><strong>{Math.max(0,stats.marked-stats.attended)}</strong></div>
            <div><i className="gray-dot"/><span>{t('Unmarked')}</span><strong>{pending}</strong></div>
          </div></div>
        </Panel>
      </div>
      <div className="dashboard-grid">
        <Panel title="Recent activity" icon={<ListChecks size={20}/>}>
          {data.activity.length?<div className="list">{data.activity.map((item,index)=><div className="list-row" key={item.created_at+':'+index}>
            <span className={'feature-icon '+(item.kind==='attendance'?'green':'blue')}>{item.kind==='attendance'?<CheckCircle2 size={18}/>:<BookOpen size={18}/>}</span>
            <div className="grow"><strong>{item.detail}</strong><small>{item.kind==='attendance'?<Status value={item.title}/>:t(item.title)}</small></div><time>{asTime(item.created_at,i18n.language)}</time></div>)}</div>:<Empty>Today’s recorded updates will appear here.</Empty>}
        </Panel>
        <Panel title="Academy notice" icon={<Bell size={19}/>} action={<LineLink to="/portal/notices">{t('Manage')}</LineLink>}>
          {data.notice?<div className="inner stack"><strong>{data.notice.title}</strong><p>{data.notice.body}</p></div>:<Empty>No announcement has been published.</Empty>}
          <div className="pending-jobs"><span>{t('Notification jobs pending: {{count}}',{count:stats.jobs})}</span><Link to="/portal/notices">{t('View status')} <ArrowRight size={15}/></Link></div>
        </Panel>
      </div>
    </div>
  }}</Load>
}
const more=[
  {title:'Fees & receipts',description:'Invoices, payment proofs and the ledger',path:'fees',icon:Wallet,color:'gold'},
  {title:'Send notification',description:'Private messages and delivery history',path:'messages',icon:Bell,color:'purple'},
  {title:'Notices & notifications',description:'Announcements, targeting and push status',path:'notices',icon:Megaphone,color:'purple'},
  {title:'Leave history',description:'Review previous requests from guardians',path:'leave',icon:CalendarDays,color:'green'},
  {title:'Public profile & Code Minor',description:'Course catalogue, achievements and inquiries',path:'marketing',icon:Store,color:'blue'},
  {title:'Academy settings',description:'Setup, calendar and curriculum catalogue',path:'settings',icon:Settings,color:'blue'},
  {title:'Devices & invitations',description:'Device sessions and activation links',path:'devices',icon:Smartphone,color:'green'},
  {title:'Backup',description:'Download owner-only operational data',path:'backup',icon:Download,color:'gold'},
  {title:'Audit log',description:'Review actions and corrections',path:'audit',icon:Shield,color:'purple'},
]
function More() {
  const {t}=useTranslation()
  return <div className="stack"><PageTitle title="More"/><div className="public-grid">{more.map(({title,description,path,icon:Icon,color})=><Link className="shortcut panel" key={path} to={'/portal/'+path}>
    <span className={'feature-icon '+color}><Icon size={22}/></span><span className="grow"><strong>{t(title)}</strong><small>{t(description)}</small></span><ArrowRight size={18}/></Link>)}</div></div>
}
export default function Owner() {
  const {t}=useTranslation()
  return <Suspense fallback={<div role="status" className="route-loading">{t("Loading…")}</div>}><Routes>
    <Route index element={<OverviewPage/>}/>
    <Route path="students/*" element={<Students/>}/>
    <Route path="attendance" element={<Attendance/>}/>
    <Route path="school-diary" element={<SchoolDiary/>}/>
    <Route path="messages" element={<Messages/>}/>
    <Route path="academics/*" element={<Academics/>}/>
    <Route path="assessment" element={<Assessment/>}/>
    <Route path="fees" element={<Billing/>}/>
    <Route path="updates" element={<Updates/>}/>
    <Route path="more" element={<More/>}/>
    {more.filter(row=>!['fees','leave','messages'].includes(row.path)).map(row=><Route key={row.path} path={row.path} element={<Administration section={row.path}/>}/>)}
    <Route path="leave" element={<LeaveReview/>}/>
    <Route path="*" element={<Empty>Screen unavailable.</Empty>}/>
  </Routes></Suspense>
}
