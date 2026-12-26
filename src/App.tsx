import { NotificationOnboarding, NotificationProvider } from './NotificationSetup'
import { InstallationSuggestion } from './Install'
import { writeDevicePreference } from './device'
import { copy } from './i18n'
import { Component, Suspense, lazy, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, CalendarDays, ClipboardList, GraduationCap, Home, LayoutGrid, LogOut, Menu, Settings, Users, Bell, WifiOff } from 'lucide-react'
import { Link, Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, queryClient, sessionChanged, useAccount, useApi } from './api'
import { Alert, Brand, DialogBox, initials, Load } from './ui'
import type { Account } from '../shared/domain'

const Public=lazy(()=>import('./Public'))
const Access=lazy(()=>import('./Access'))
const Owner=lazy(()=>import('./Owner'))
const Family=lazy(()=>import('./Family'))
const Profiles=lazy(()=>import('./Profiles'))
const OpenUpdate=lazy(()=>import('./Profiles').then(module=>({default:module.OpenUpdate})))
const Receipt=lazy(()=>import('./Receipt'))

class Boundary extends Component<{children:ReactNode},{error:boolean}> {
  state={error:false}
  static getDerivedStateFromError(){return {error:true}}
  render() {
    return this.state.error?<div className="page-error"><Alert error>Unable to open this screen. <button className="text-button" onClick={()=>location.reload()}>{copy("Reload")}</button></Alert></div>:this.props.children
  }
}
const ownerNav=[
  {path:'/portal',name:'Dashboard',icon:LayoutGrid,end:true},
  {path:'/portal/students',name:'Students',icon:Users},
  {path:'/portal/attendance',name:'Attendance',icon:CalendarDays},
  {path:'/portal/academics',name:'Academics',icon:BookOpen},
  {path:'/portal/more',name:'More',icon:Menu},
]
const relativeNav=[
  {path:'/portal',name:'Home',icon:Home,end:true},
  {path:'/portal/learning',name:'Learning',icon:BookOpen},
  {path:'/portal/tests',name:'Tests',icon:ClipboardList},
  {path:'/portal/updates',name:'Updates',icon:Bell},
  {path:'/portal/profile',name:'Profile',icon:Settings},
]
function Shell({user,scope}:{user:Account;scope:string}) {
  const {t,i18n}=useTranslation()
  const navigate=useNavigate()
  const location=useLocation()
  const alerts=useApi<{unread:number}>('/notifications/unread',true,user.role==='owner'?15_000:30_000)
  const nav=user.role==='owner'?ownerNav:user.role==='parent'?
    relativeNav.filter(row=>row.name!=='Tests'&&row.name!=='Profile').concat({path:'/portal/fees',name:'Fees',icon:ClipboardList}):relativeNav
  useEffect(()=>{
    if(alerts.data?.unread) void navigator.setAppBadge?.(alerts.data.unread).catch(()=>{})
    else void navigator.clearAppBadge?.().catch(()=>{})
  },[alerts.data?.unread])
  const [signoutError,setSignoutError]=useState('')
  const shellRole=t(user.role==='owner'?'Owner portal':user.role==='parent'?'Parent portal':'Student portal')
  const current=nav.find(row=>row.end?location.pathname===row.path:location.pathname.startsWith(row.path))
  const title=current?.name??(user.role==='owner'?'More':'Home')
  const navLinks=nav.map(({path,name,icon:Icon,end})=><NavLink key={path} to={path} end={end}><Icon size={21}/><span>{t(user.role==='student'&&name==='Learning'?'Study':name)}</span></NavLink>)
  useEffect(()=>{
    if(user.language!==i18n.language) void i18n.changeLanguage(user.language)
  },[user.language,i18n])
  useEffect(()=>{window.scrollTo(0,0)},[location.pathname])
  async function logout() {
    try {
      await api('/auth/logout','POST')
      sessionChanged()
      navigate('/',{replace:true})
    } catch (error) { setSignoutError(error instanceof Error?error.message:'Could not sign out') }
  }
  return <NotificationProvider scope={scope}><div className="app-shell">
    <a href="#content" className="skip-link">{t('Skip to content')}</a>
    <aside className="sidebar">
      <div className="sidebar-brand"><Brand/></div>
      <nav aria-label={t('Academy workspace')}>{navLinks}</nav>
      <div className="sidebar-bottom"><Link to="/academy"><GraduationCap size={21}/>{t('Public profile')}<ArrowRight size={16}/></Link>
      <div className="sidebar-account"><span className="avatar">{initials(user.name)}</span><div><strong>{user.name}</strong><small>{shellRole}</small></div></div></div>
    </aside>
    <div className="workspace">
      <header className="topbar"><div className="crumb"><span>{t('Academy workspace')}</span><span className="crumb-divider">/</span><strong>{t(title)}</strong></div>
        <div className="mobile-brand"><Brand compact/></div>
        <div className="top-actions">
          <Link className="icon-button notification-button" aria-label={t('Notifications')+(alerts.data?.unread?' · '+t('Unread notifications: {{count}}',{count:alerts.data.unread}):'')} to="/portal/updates"><Bell size={21}/>{Boolean(alerts.data?.unread)&&<i aria-hidden="true"/>}</Link>
          {user.role!=='owner'?<Link className="avatar avatar-button" aria-label={t('Profiles on this phone')+' · '+initials(user.name)} to="/profiles">{initials(user.name)}</Link>:
          <DialogBox title={shellRole} trigger={<button className="avatar avatar-button" aria-label={t('Profile')+' · '+initials(user.name)}>{initials(user.name)}</button>}>
            {close=><div className="stack"><div><strong>{user.name}</strong><p className="muted">{shellRole}</p></div>
              <Link className="button outline" to={user.role==='owner'?'/portal/settings':'/portal/profile'} onClick={close}><Settings size={18}/>{t('Settings')}</Link>
              {signoutError&&<Alert error>{signoutError}</Alert>}<button className="button danger" onClick={()=>void logout()}><LogOut size={18}/>{t('Sign out')}</button>
            </div>}
          </DialogBox>}
        </div>
      </header>
      <main id="content" className="content" tabIndex={-1}><NotificationOnboarding scope={scope} activated={Boolean(location.state?.justActivated)}/><InstallationSuggestion activated={Boolean(location.state?.justActivated)}/><Outlet/></main>
    </div>
    <nav className="bottom-nav" aria-label={t('Academy workspace')}>{navLinks}</nav>
  </div></NotificationProvider>
}
function Protected() {
  const session=useAccount()
  return <Load query={session}>{data=>data.user?<Shell key={data.scope} user={data.user} scope={data.scope??data.user.id}/>:<Navigate to={data.sharedDevice?'/profiles':'/access'} replace/>}</Load>
}
function Portal() {
  const session=useAccount()
  return session.data?.user?.role==='owner'?<Owner/>:session.data?.user?<Family user={session.data.user}/>:null
}
export function App() {
  const {t,i18n}=useTranslation()
  const [online,setOnline]=useState(navigator.onLine)
  const [update,setUpdate]=useState<(()=>Promise<void>)|null>(null)
  useEffect(()=>{
    const sync=()=>{
      setOnline(navigator.onLine)
      if(!navigator.onLine) queryClient.removeQueries()
      else void queryClient.invalidateQueries()
    }
    window.addEventListener('online',sync)
    window.addEventListener('offline',sync)
    return()=>{window.removeEventListener('online',sync);window.removeEventListener('offline',sync)}
  },[])
  useEffect(()=>{
    writeDevicePreference('academy-language',i18n.language)
    document.documentElement.lang=i18n.language
    document.documentElement.dir=i18n.language==='ur'?'rtl':'ltr'
  },[i18n,i18n.language])
  useEffect(()=>{
    const updateValidity=(event:Event)=>{
      const field=event.target
      if(!(field instanceof HTMLInputElement||field instanceof HTMLSelectElement||field instanceof HTMLTextAreaElement)) return
      field.setCustomValidity('')
      if(event.type!=='invalid'||i18n.language==='en') return
      const validity=field.validity
      const key=validity.valueMissing?'Complete this field.':validity.rangeUnderflow||validity.rangeOverflow?'Enter a value in the allowed range.':'Check the format of this field.'
      field.setCustomValidity(t(key))
      if(field.closest('details:not([open])')) field.closest('details')?.setAttribute('open','')
    }
    document.addEventListener('invalid',updateValidity,true)
    document.addEventListener('input',updateValidity,true)
    return()=>{
      document.removeEventListener('invalid',updateValidity,true)
      document.removeEventListener('input',updateValidity,true)
      document.querySelectorAll('input,select,textarea').forEach(field=>{
        if(field instanceof HTMLInputElement||field instanceof HTMLSelectElement||field instanceof HTMLTextAreaElement) field.setCustomValidity('')
      })
    }
  },[i18n,t])
  useEffect(()=>{
    if(import.meta.env.PROD && 'serviceWorker' in navigator) {
      let disposed=false
      let registration:ServiceWorkerRegistration|undefined
      let checked=Date.now()
      const checkUpdate=()=>{
        if(document.hidden||!navigator.onLine||!registration||Date.now()-checked<600_000) return
        checked=Date.now()
        void registration.update().catch(()=>{})
      }
      document.addEventListener('visibilitychange',checkUpdate)
      void import('virtual:pwa-register').then(({registerSW})=>{
        if(disposed) return
        const apply=registerSW({immediate:true,onNeedRefresh(){setUpdate(()=>()=>apply(true))},
          onRegisteredSW(_url,current){registration=current}})
      }).catch(()=>{})
      return()=>{disposed=true;document.removeEventListener('visibilitychange',checkUpdate)}
    }
  },[])
  return <Boundary>
    {!online&&<div className="offline"><WifiOff size={17}/>{t('You’re offline. Reconnect to view private records.')}</div>}
    {update&&<div className="offline">{t('An app update is ready.')} <button className="text-button" onClick={()=>void update()}>{t('Reload')}</button></div>}
    <Suspense fallback={<div role="status" className="route-loading branded-loading"><Brand/><span>{t('Loading…')}</span></div>}>
      <Routes>
        <Route path="/" element={<Public/>}/>
        <Route path="/academy" element={<Public profile/>}/>
        <Route path="/code-minor" element={<Public code/>}/>
        <Route path="/access" element={<Access mode="access"/>}/>
        <Route path="/profiles" element={<Profiles/>}/>
        <Route path="/open-update" element={<OpenUpdate/>}/>
        <Route path="/setup" element={<Access mode="setup"/>}/>
        <Route path="/activate" element={<Access mode="activate"/>}/>
        <Route path="/recover" element={<Access mode="recover"/>}/>
        <Route element={online?<Protected/>:<main className="offline-shell"><Brand/><h1>{t('The Seeker’s Academy')}</h1><Link to="/">{t('Home')}</Link></main>}>
          <Route path="/portal/receipt/:id" element={<Receipt/>}/>
          <Route path="/portal/*" element={<Portal/>}/>
        </Route>
        <Route path="*" element={<main className="offline-shell"><Brand/><h1>{t('Page unavailable')}</h1><Link className="button outline" to="/"><ArrowLeft size={18}/>{t('Home')}</Link></main>}/>
      </Routes>
    </Suspense>
  </Boundary>
}
