import { Bell, ExternalLink, Megaphone, Pin, Check } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { inboxDestination } from '../shared/notifications'
import { api, invalidate, useAccount, useApi } from './api'
import { Alert, asDate, Attachment, Empty, Load, PageTitle, Panel, Status } from './ui'

type Notice={id:string;title:string;body:string;link:string|null;attachment_id:string|null;pinned:number;targets:string;acknowledged:number;published_at:number}
type AlertRow={id:string;title:string;body:string;kind:string;path:string;student_id:string|null;created_at:number;read_at:number|null;
  owner_only:number;student_name:string|null;category:string|null;attachment_id:string|null;announcement_id:string|null}
export function useNotices(){return useApi<{rows:Notice[];next:string|null}>('/announcements')}
export function PinnedNotice() {
  const notices=useNotices()
  const {t}=useTranslation()
  const row=notices.data?.rows[0]
  if(!row) return null
  return <aside className="pinned-notice"><span className="feature-icon gold"><Megaphone size={21}/></span><div><small>{t('Academy notice')}</small><strong>{row.title}</strong><p>{row.body}</p></div>
    {row.pinned===1&&<Pin size={18} aria-label={t('Pinned')}/>}</aside>
}
export default function Updates() {
  const {t,i18n}=useTranslation()
  const navigate=useNavigate()
  const role=useAccount().data?.user?.role??'student'
  const [params]=useSearchParams()
  const [error,setError]=useState('')
  const [noticeBefore,setNoticeBefore]=useState('')
  const [alertBefore,setAlertBefore]=useState('')
  const selectedAnnouncement=params.get('announcement')
  const notices=useApi<{rows:Notice[];next:string|null}>('/announcements'+(selectedAnnouncement?'?notice='+encodeURIComponent(selectedAnnouncement):noticeBefore?'?before='+encodeURIComponent(noticeBefore):''))
  const alerts=useApi<{rows:AlertRow[];next:string|null;unread:number}>('/notifications'+(alertBefore?'?before='+encodeURIComponent(alertBefore):''),true,!alertBefore?15_000:undefined)
  async function mark(path:string) {
    setError('')
    try {await api(path,'POST');await invalidate()}
    catch(error){setError(error instanceof Error?error.message:'Unable to mark as read')}
  }
  return <div className="stack"><PageTitle title="Updates"/>{error&&<Alert error>{error}</Alert>}
    <div className="two-column">
    <Panel title="Announcements" icon={<Megaphone size={20}/>}>
      {selectedAnnouncement&&<button className="text-button" onClick={()=>{setNoticeBefore('');navigate('/portal/updates')}}>{t('Newest announcements')}</button>}
      <Load query={notices}>{data=>data.rows.length?<div className="notice-list">{data.rows.map(row=>{
        const targets=JSON.parse(row.targets) as string[]
        return <article className={'notice-item'+(params.get('announcement')===row.id?' focused-notice':'')} key={row.id} id={'notice-'+row.id}>
          <div className="row-between"><small>{targets.length?targets.join(' · '):t('All classes')}</small>{row.pinned===1&&<Pin size={16} aria-label={t('Pinned')}/>}</div>
          <h3>{row.title}</h3><p className="pre-wrap">{row.body}</p>
          <div className="button-group"><Attachment id={row.attachment_id}/>{row.link&&<a className="button outline compact-button" href={row.link} target="_blank" rel="noreferrer"><ExternalLink size={16}/>{t('Open link')}</a>}</div>
          <div className="row-between"><time>{asDate(row.published_at,i18n.language)}</time>
            {row.acknowledged?<Status value="verified" label="Read"/>:<button className="text-button" onClick={()=>void mark('/announcements/'+row.id+'/read')}><Check size={16}/>{t('Mark as read')}</button>}</div>
        </article>
      })}
      {data.next&&<button className="button outline" onClick={()=>setNoticeBefore(data.next??'')}>{t('Older announcements')}</button>}
      {noticeBefore&&<button className="text-button" onClick={()=>setNoticeBefore('')}>{t('Newest announcements')}</button>}</div>:<Empty>{t('No announcements yet.')}</Empty>}</Load>
    </Panel>
    <Panel title="Notifications" icon={<Bell size={20}/>}>
      <Load query={alerts}>{data=>data.rows.length?<div className="notice-list">{data.rows.map(row=>{
        const path=inboxDestination(row.path,role,row.student_id)
        const destination=path!=='/portal/updates'?path:null
        return <article key={row.id} className="notice-item">
        <div className="row-between"><h3>{['announcement','custom'].includes(row.kind)?row.title:t(row.title)}</h3>{row.read_at===null&&<><span className="unread-dot" aria-hidden="true"/><span className="sr-only">{t('Unread')}</span></>}</div>
        {row.student_name&&<p><strong><bdi>{row.student_name}</bdi></strong></p>}
        <p>{row.kind==='owner-proof'?<>{t('Reference')}: <bdi>{row.body}</bdi></>:
          ['announcement','custom'].includes(row.kind)||['Physical test tomorrow','Physical test result published','Revision reminder'].includes(row.title)?row.body:
            row.body.split(' · ').map(part=>/^\d{4}-\d{2}-\d{2}$/u.test(part)?asDate(part,i18n.language):t(part)).join(' · ')}</p>
        {row.category&&<small>{t(row.category)}</small>}
        <div className="button-group"><Attachment id={row.attachment_id}/>
          {row.announcement_id&&<button className="text-button" type="button" onClick={()=>{
            navigate('/portal/updates?announcement='+encodeURIComponent(row.announcement_id??''))
            document.getElementById('content')?.scrollIntoView({block:'start'})
          }}>{t('Open announcement')}</button>}
        </div>
        <div className="row-between"><time>{asDate(row.created_at,i18n.language)}</time>
          {destination&&<button className="text-button" onClick={()=>{
            void mark('/notifications/'+row.id+'/read')
            navigate(destination)
          }}>{t('Open record')}</button>}
          {row.read_at===null?<button className="text-button"  onClick={()=>void mark('/notifications/'+row.id+'/read')}>{t('Mark as read')}</button>:<Status value="verified" label="Read"/>}</div>
      </article>})}{data.next&&<button className="button outline" onClick={()=>setAlertBefore(data.next??'')}>{t('Older notifications')}</button>}
      {alertBefore&&<button className="text-button" onClick={()=>setAlertBefore('')}>{t('Newest notifications')}</button>}</div>:<Empty>{t('You’re all caught up.')}</Empty>}</Load>
    </Panel></div>
  </div>
}
