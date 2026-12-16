import { CalendarDays, Check, ClipboardCheck, Clock3, LogOut, UserCheck, Users } from 'lucide-react'
import { useState } from 'react'
import { attendance } from '../../shared/domain'
import { pkDate } from '../../shared/calendar'
import { api, invalidate, useApi } from '../api'
import { Alert, asTime, DayChooser, Empty, FormDialog, initials, Load, PageTitle, Panel, Select, Status } from '../ui'

type Student={id:string;name:string;class_name:string;class_id:string;status:string|null;arrival_at:number|null;checkout_at:number|null}
type Roll={day:string;records:Student[];calendar:string|null;session:{session_start:string;session_end:string;late_at:string;absent_review:string;checkout:boolean;working_days:number[]}}
type Leave={id:string;student:string;guardian:string;reason:string;status:string;from_day:string;to_day:string}
const labels={present:'Present',late:'Late',absent:'Absent',leave:'Approved leave',holiday:'Holiday'}
export default function Attendance({leave=false}:{leave?:boolean}) {
  const [day,setDay]=useState(pkDate())
  const [group,setGroup]=useState('')
  const [search,setSearch]=useState('')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState('')
  const query=useApi<Roll>('/owner/attendance?day='+day,!leave)
  const requests=useApi<{rows:Leave[]}>('/owner/leave',leave)
  async function quick(id:string,mode:'checkin'|'checkout') {
    setBusy(id);setError('')
    try {await api('/owner/attendance','POST',{day,students:[id],mode});await invalidate()}
    catch(error){setError(error instanceof Error?error.message:'Attendance could not be saved')}
    finally{setBusy('')}
  }
  if(leave) return <div className="stack"><PageTitle title="Leave requests"/><Panel title="Guardian requests" icon={<CalendarDays size={20}/>}>
    <Load query={requests}>{data=>data.rows.length?<div className="list">{data.rows.map(row=><div className="list-row" key={row.id}>
      <div className="grow"><strong>{row.student}</strong><small>{row.guardian} · {row.from_day} – {row.to_day}</small>{row.reason&&<p>{row.reason}</p>}</div>
      <Status value={row.status}/>{row.status==='pending'&&<FormDialog title="Review leave request" label="Review" outline button="Confirm decision" save={f=>api('/owner/leave/'+row.id,'POST',{decision:f.get('decision')})}>
        <Select label="Decision" name="decision" items={[{id:'approved',name:'Approve'},{id:'rejected',name:'Reject'}]}/></FormDialog>}
    </div>)}</div>:<Empty>No leave requests yet.</Empty>}</Load>
  </Panel></div>
  return <Load query={query}>{data=>{
    const visible=data.records.filter(row=>(!group||row.class_id===group)&&row.name.toLowerCase().includes(search.toLowerCase()))
    const ids=visible.filter(row=>!row.status).map(row=>row.id)
    const groups=[...new Map(data.records.map(row=>[row.class_id,row.class_name]))]
    const inSession=data.session.working_days.includes(new Date(day+'T12:00:00Z').getUTCDay())&&!data.calendar
    return <div className="stack"><PageTitle title="Attendance" subtitle={data.session.session_start+'–'+data.session.session_end+' PKT · Review absences after '+data.session.absent_review}>
      <DayChooser day={day} onChange={setDay}/>
      {ids.length>0&&inSession&&<FormDialog title="Mark selected unmarked students present" label="Mark all present" icon={<Users size={18}/>} button="Confirm present"
        save={async()=>{for(let index=0;index<ids.length;index+=8) await api('/owner/attendance','POST',{day,students:ids.slice(index,index+8),status:'present',mode:'bulk',confirmed:true})}}>
        <p>{ids.length} unmarked students in the current view will be marked present. No arrival times will be recorded.</p>
      </FormDialog>}
    </PageTitle>
    {error&&<Alert error>{error}</Alert>}{!inSession&&<Alert>{data.calendar??'Outside normal working days'}</Alert>}
    <div className="metric-grid">
      {[['Present',visible.filter(row=>row.status==='present').length,UserCheck,'green'],['Late',visible.filter(row=>row.status==='late').length,Clock3,'gold'],
        ['Absent',visible.filter(row=>row.status==='absent').length,CalendarDays,'red'],['Unmarked',ids.length,ClipboardCheck,'blue']].map(([label,value,Icon,color])=>{
          const CardIcon=Icon as typeof Users
          return <Panel className="metric" key={String(label)}><span className={'feature-icon '+color}><CardIcon size={20}/></span><small>{String(label)}</small><strong>{String(value)}</strong></Panel>
        })}
    </div>
    <Panel title="Student roll" icon={<ClipboardCheck size={20}/>}>
      <div className="filter-bar"><input type="search" placeholder="Search students" aria-label="Search students" value={search} onChange={event=>setSearch(event.target.value)}/>
        <select value={group} onChange={event=>setGroup(event.target.value)} aria-label="Filter class"><option value="">All classes</option>{groups.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></div>
      {visible.length?<div className="list">{visible.map(row=><div className="list-row roll-row" key={row.id}><span className="avatar">{initials(row.name)}</span>
        <div className="grow"><strong>{row.name}</strong><small>{row.class_name}{row.arrival_at?' · '+asTime(row.arrival_at):''}{row.checkout_at?' → '+asTime(row.checkout_at):''}</small></div>
        <Status value={row.status??'unmarked'}/>
        <div className="button-group roll-actions">
          {day===pkDate()&&inSession&&(!row.status||row.status==='absent'||row.status==='leave')&&<button className="button soft" disabled={busy===row.id} onClick={()=>void quick(row.id,'checkin')}><Check size={17}/> Check in</button>}
          {day===pkDate()&&data.session.checkout&&!row.checkout_at&&['present','late'].includes(row.status??'')&&<button className="button outline" disabled={busy===row.id} onClick={()=>void quick(row.id,'checkout')}><LogOut size={17}/> Check out</button>}
          <FormDialog title={'Mark attendance for '+row.name} label="Mark status" outline button="Confirm status" save={f=>api('/owner/attendance','POST',{
            day,students:[row.id],mode:'manual',status:f.get('status'),confirmed:true,
          })}><Select label="Status" name="status" items={attendance.options.map(id=>({id,name:labels[id]}))} initial={row.status??''}/></FormDialog>
        </div></div>)}</div>:<Empty>No students match this view.</Empty>}
    </Panel></div>
  }}</Load>
}
