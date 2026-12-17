import { CalendarDays, Check, ClipboardCheck, Clock3, LogOut, UserCheck, Users } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'
import { pkDate } from '../../shared/calendar'
import { ApiError, api, invalidate, queryClient, useApi } from '../api'
import { Alert, asDate, asTime, DayChooser, Empty, FormDialog, initials, Load, PageTitle, Panel, Status, statusNames } from '../ui'

const statuses=['present','late','absent','leave','holiday'] as const
type Mark=typeof statuses[number]
type Saved={status:Mark|null;arrival_at:number|null;checkout_at:number|null;version:number|null}
type Student=Saved&{id:string;name:string;class_name:string;class_id:string}
type Roll={day:string;records:Student[];calendar:string|null;session:{session_start:string;session_end:string;late_at:string;absent_review:string;checkout:boolean;working_days:number[]}}
type Leave={id:string;student:string;guardian:string;reason:string;status:string;from_day:string;to_day:string}
type Feedback={state:'saving'|'saved'|'error';message?:string}
type Mode='manual'|'checkin'|'checkout'

function LeaveReviewRow({row}:{row:Leave}) {
  const {t,i18n}=useTranslation()
  const lock=useRef(false)
  const [feedback,setFeedback]=useState<Feedback>()
  async function review(decision:'approved'|'rejected') {
    if(lock.current) return
    lock.current=true
    setFeedback({state:'saving'})
    try {
      await api('/owner/leave/'+row.id,'POST',{decision})
      await invalidate()
      setFeedback({state:'saved'})
    } catch(error) {
      if(error instanceof ApiError&&error.status===409) await invalidate()
      setFeedback({state:'error',message:error instanceof Error?error.message:'Unable to review this request'})
    } finally {lock.current=false}
  }
  return <div className="list-row review-row">
    <div className="grow"><strong>{row.student}</strong><small>{row.guardian} · {asDate(row.from_day,i18n.language)} – {asDate(row.to_day,i18n.language)}</small>{row.reason&&<p className="pre-wrap">{row.reason}</p>}</div>
    <Status value={row.status}/>
    {row.status==='pending'&&<div className="button-group">
      <button className="button primary" disabled={feedback?.state==='saving'} onClick={()=>void review('approved')}>{t('Approve')}</button>
      <button className="button outline" disabled={feedback?.state==='saving'} onClick={()=>void review('rejected')}>{t('Reject')}</button>
    </div>}
    {feedback&&<RowFeedback feedback={feedback}/>}
  </div>
}
export function LeaveReview() {
  const [params]=useSearchParams()
  const {t}=useTranslation()
  const selected=params.get('request')
  const requests=useApi<{rows:Leave[]}>('/owner/leave'+(selected?'?request='+encodeURIComponent(selected):''),true,15_000)
  return <div className="stack"><PageTitle title="Leave requests">
    {selected&&<Link className="button outline" to="/portal/leave">{t('All leave requests')}</Link>}
  </PageTitle><Panel title={selected?'Review leave request':'Guardian requests'} icon={<CalendarDays size={20}/>}>
    <Load query={requests}>{data=>data.rows.length?<div className="list">{data.rows.map(row=><LeaveReviewRow key={row.id} row={row}/>)}</div>:<Empty>No leave requests yet.</Empty>}</Load>
  </Panel></div>
}

function RowFeedback({feedback}:{feedback:Feedback}) {
  const {t}=useTranslation()
  return feedback.state==='error'?<span className="row-feedback attendance-error" role="alert">{t(feedback.message??'The request could not be completed')}</span>:
    <span className="row-feedback" role="status">{feedback.state==='saved'&&<Check size={14} aria-hidden="true"/>}
      {t(feedback.state==='saving'?'Saving…':'Saved')}</span>
}

export default function Attendance() {
  const {t}=useTranslation()
  const [day,setDay]=useState(pkDate)
  const [group,setGroup]=useState('')
  const [search,setSearch]=useState('')
  const [feedback,setFeedback]=useState<Record<string,Feedback>>({})
  const busy=useRef(new Set<string>())
  const path='/owner/attendance?day='+day
  const query=useApi<Roll>(path)
  async function mark(row:Student,mode:Mode,status?:Mark) {
    const key=day+':'+row.id
    if(busy.current.has(key)) return
    busy.current.add(key)
    setFeedback(current=>({...current,[key]:{state:'saving'}}))
    try {
      await queryClient.cancelQueries({queryKey:[path],exact:true})
      const result=await api<{row:Saved|null}>('/owner/attendance','POST',{day,students:[row.id],mode,status,expectedVersion:row.version??0})
      if(result.row) {
        const saved=result.row
        queryClient.setQueryData<Roll>([path],current=>current&&({...current,records:current.records.map(student=>
          student.id===row.id&&(student.version??0)<=(saved.version??0)?{...student,...saved}:student)}))
      } else if(mode!=='manual') {
        throw new Error('Attendance could not be saved')
      }
      void queryClient.invalidateQueries({predicate:entry=>String(entry.queryKey[0]).startsWith('/owner/overview')})
      setFeedback(current=>({...current,[key]:{state:'saved'}}))
    } catch(error) {
      if(error instanceof ApiError&&error.status===409) await queryClient.invalidateQueries({queryKey:[path],exact:true})
      setFeedback(current=>({...current,[key]:{state:'error',message:error instanceof Error?error.message:'Attendance could not be saved'}}))
    } finally {busy.current.delete(key)}
  }

  return <Load query={query}>{data=>{
    const visible=data.records.filter(row=>(!group||row.class_id===group)&&row.name.toLowerCase().includes(search.trim().toLowerCase()))
    const ids=visible.filter(row=>!row.status).map(row=>row.id)
    const groups=[...new Map(data.records.map(row=>[row.class_id,row.class_name]))]
    const inSession=data.session.working_days.includes(new Date(day+'T12:00:00Z').getUTCDay())&&!data.calendar
    const canMark=day<=pkDate()
    const live=day===pkDate()&&inSession
    const counters=[
      {label:'Present',count:visible.filter(row=>row.status==='present').length,icon:UserCheck,color:'green'},
      {label:'Late',count:visible.filter(row=>row.status==='late').length,icon:Clock3,color:'gold'},
      {label:'Absent',count:visible.filter(row=>row.status==='absent').length,icon:CalendarDays,color:'red'},
      {label:'Unmarked',count:ids.length,icon:ClipboardCheck,color:'blue'},
    ]
    return <div className="stack"><PageTitle title="Attendance" subtitle={data.session.session_start+'–'+data.session.session_end+' PKT · '+t('Review absences after {{time}}',{time:data.session.absent_review})}>
      <DayChooser day={day} onChange={setDay}/>
      {ids.length>0&&inSession&&canMark&&<FormDialog title="Mark selected unmarked students present" label="Mark all present" icon={<Users size={18}/>} button="Confirm present"
        save={async()=>{for(let index=0;index<ids.length;index+=8) await api('/owner/attendance','POST',{day,students:ids.slice(index,index+8),status:'present',mode:'bulk',confirmed:true})}}>
        <p>{t('{{count}} unmarked students in the current view will be marked present. No arrival times will be recorded.',{count:ids.length})}</p>
      </FormDialog>}
    </PageTitle>
    {!canMark&&<Alert>{t('Future attendance is read-only.')}</Alert>}
    {!inSession&&<Alert>{data.calendar&&<><bdi>{data.calendar}</bdi> · </>}{t('Outside normal working days. Individual marks record an exception.')}</Alert>}
    <div className="metric-grid attendance-metrics">{counters.map(({label,count,icon:Icon,color})=><Panel className="metric" key={label}>
      <span className={'feature-icon '+color}><Icon size={20}/></span><small>{t(label)}</small><strong>{count}</strong></Panel>)}</div>
    <Panel title="Student roll" icon={<ClipboardCheck size={20}/>}>
      <div className="filter-bar"><input type="search" placeholder={t('Search students')} aria-label={t('Search students')} value={search} onChange={event=>setSearch(event.target.value)}/>
        <select value={group} onChange={event=>setGroup(event.target.value)} aria-label={t('Filter class')}><option value="">{t('All classes')}</option>{groups.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></div>
      {visible.length?<div className="list">{visible.map(row=>{
        const state=feedback[day+':'+row.id]
        const pending=state?.state==='saving'
        return <div className="roll-line" key={row.id} role="group" aria-label={row.name}>
          <div className="roll-identity"><span className="avatar">{initials(row.name)}</span>
            <div className="grow"><strong>{row.name}</strong><small>{row.class_name}{row.arrival_at?' · '+asTime(row.arrival_at):''}{row.checkout_at?' → '+asTime(row.checkout_at):''}</small></div>
            {(!row.status||!canMark)&&<Status value={row.status??'unmarked'}/>}
          </div>
          {canMark&&<div className="roll-controls">
            <div className="attendance-statuses" role="group" aria-label={t('Attendance status')}>
              {statuses.map(status=><button key={status} type="button" className="attendance-mark" data-status={status} aria-pressed={row.status===status}
                disabled={pending} onClick={()=>void mark(row,'manual',status)}>{t(statusNames[status])}</button>)}
            </div>
            <div className="attendance-live button-group">
              {live&&!row.arrival_at&&!row.checkout_at&&<button className="button soft" disabled={pending} onClick={()=>void mark(row,'checkin')}><Check size={17}/>{t('Check in')}</button>}
              {day===pkDate()&&data.session.checkout&&!row.checkout_at&&['present','late'].includes(row.status??'')&&<button className="button outline" disabled={pending} onClick={()=>void mark(row,'checkout')}><LogOut size={17}/>{t('Check out')}</button>}
            </div>
          </div>}
          {state&&<RowFeedback feedback={state}/>}
        </div>
      })}</div>:<Empty>No students match this view.</Empty>}
    </Panel></div>
  }}</Load>
}
