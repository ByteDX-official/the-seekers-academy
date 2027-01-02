import { Bell, ChevronRight, UserPlus, Users, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { api, sessionChanged, useAccount, useApi } from './api'
import { Alert, Brand, Empty, initials, Load, PageTitle, Panel } from './ui'

type DeviceProfile={id:string;name:string;role:'parent'|'student'}
export default function Profiles() {
  const {t}=useTranslation()
  const current=useAccount()
  const profiles=useApi<{profiles:DeviceProfile[];active:string|null}>('/auth/profiles',Boolean(current.data&&current.data.user?.role!=='owner'))
  const lock=useRef(false)
  const [managing,setManaging]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function change(id:string,action:'select'|'remove') {
    if(lock.current) return
    lock.current=true
    setBusy(true);setError('')
    try {
      if(action==='select') {
        await api('/auth/profiles/select','POST',{id})
        sessionChanged()
        location.replace('/portal')
      } else {
        if(!current.data?.sharedDevice) await api('/auth/logout','POST')
        else await api('/auth/profiles/'+id,'DELETE')
        sessionChanged()
        location.replace('/profiles')
      }
    } catch(reason) {setError(reason instanceof Error?reason.message:'The request could not be completed')}
    finally {lock.current=false;setBusy(false)}
  }
  if(current.data?.user?.role==='owner') return <Navigate to="/portal" replace/>
  return <main className="profile-page stack">
    <Brand/>
    <PageTitle title="Profiles on this phone"><Link className="button primary" to="/activate?add=1"><UserPlus size={19}/>{t('Add profile')}</Link></PageTitle>
    {error&&<Alert error>{error}</Alert>}
    <Load query={profiles}>{data=><Panel title="Choose a profile" icon={<Users size={20}/>}>
      <div className="list">
        {data.profiles.map(profile=><div className="list-row profile-row" key={profile.id}>
          <button className="button profile-choice" disabled={busy} onClick={()=>void change(profile.id,'select')}>
            <span className="avatar">{initials(profile.name)}</span><span className="grow"><strong>{profile.name}</strong>
              <small>{t(profile.role==='parent'?'Parent portal':'Student portal')}{data.active===profile.id?' · '+t('Current profile'):''}</small></span><ChevronRight size={19}/>
          </button>
          {managing&&<button className="button outline" disabled={busy} onClick={()=>void change(profile.id,'remove')}><X size={17}/>{t('Remove')} <span className="sr-only">{profile.name}</span></button>}
        </div>)}
      </div>
      {!data.profiles.length&&<Empty>No profiles on this phone yet.</Empty>}
      <div className="inner button-group">
        {data.profiles.length>0&&<button className="button outline" onClick={()=>setManaging(value=>!value)}>{t(managing?'Done':'Manage profiles')}</button>}
        {data.active&&<Link className="button outline" to="/portal/profile">{t('Settings')}</Link>}
      </div>
    </Panel>}</Load>
    <p>{t('Anyone who uses this phone can open the profiles you add. Only add a parent profile if that parent agrees.')}</p>
    <Link className="text-button" to="/access">{t('Owner access')}</Link>
  </main>
}
export function OpenUpdate() {
  const {t}=useTranslation()
  const [params]=useSearchParams()
  const navigate=useNavigate()
  const notice=params.get('notice')
  const [error,setError]=useState(false)
  useEffect(()=>{
    if(!notice) return
    let live=true
    void api<{path:string}>('/notifications/open','POST',{id:notice}).then(({path})=>{
      if(!live) return
      sessionChanged()
      navigate(path,{replace:true})
    }).catch(()=>{if(live) setError(true)})
    return()=>{live=false}
  },[notice,navigate])
  // The OS opens this public shell. No notification content is rendered before server authorization.
  return <main className="profile-page stack"><Brand/><PageTitle title="Open academy update"/>
    {error||!notice?<Alert error>Notification unavailable</Alert>:<p role="status"><Bell size={18}/> {t('Loading…')}</p>}
    <Link className="button outline" to="/portal/updates">{t('Updates')}</Link>
  </main>
}
