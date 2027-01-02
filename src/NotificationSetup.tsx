import { Bell } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { PushConfig, ReportedPermission } from '../shared/push-readiness'
import { ApiError, api, useApi } from './api'
import { currentBrowser } from './browser-capabilities'
import { displayMode, readDevicePreference, writeDevicePreference } from './device'
import { Alert, Brand } from './ui'

const accepted='Notifications are enabled for this profile.'
const repairMessage='Could not enable notifications. Try again or keep using in-app updates.'

function permissionNow():ReportedPermission {
  const browser=currentBrowser()
  if(!window.isSecureContext||!('Notification' in window)||!('PushManager' in window)||!navigator.serviceWorker||
    browser==='embedded'||(browser.startsWith('ios-')&&displayMode()!=='standalone')) return 'unsupported'
  return Notification.permission
}
function blockedGuide() {
  const browser=currentBrowser()
  if(browser.startsWith('ios-')) return 'Open iPhone Settings, then Notifications, and allow notifications for the installed Academy app.'
  if(/Android/iu.test(navigator.userAgent)) return 'Open Android Settings, then Apps and Notifications. Check the Academy app or your browser, and allow notifications for this site.'
  return 'Open this site’s permissions in your browser and allow notifications.'
}
const decodeKey=(value:string)=>Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/')),char=>char.charCodeAt(0))
async function endpointDigest(endpoint:string) {
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(endpoint)))
  return btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/u,'')
}
async function activeRegistration() {
  const registration=await navigator.serviceWorker.getRegistration('/')
  if(registration?.active) return registration
  let timer:ReturnType<typeof setTimeout>|undefined
  try {
    return await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error('Service worker is not active')),8_000)}),
    ])
  } finally {clearTimeout(timer)}
}
type Setup={config?:PushConfig;permission:ReportedPermission;subscribed:boolean;busy:boolean;message:string;failed:boolean;
  enable():Promise<void>;disable():Promise<void>}
const PushContext=createContext<Setup|null>(null)
export const useNotificationSetup=()=>useContext(PushContext)

export function NotificationProvider({scope,children}:{scope:string;children:ReactNode}) {
  const configuration=useApi<PushConfig>('/push/config')
  const {refetch}=configuration
  const [permission,setPermission]=useState(permissionNow)
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const [failed,setFailed]=useState(false)
  const [subscribed,setSubscribed]=useState(false)
  const live=useRef(false)
  const lock=useRef(false)
  const [visit,setVisit]=useState(0)
  const config=configuration.data
  useEffect(()=>{
    live.current=true
    const refresh=()=>{
      if(document.hidden||!navigator.onLine) return
      setPermission(permissionNow())
      setVisit(value=>value+1)
      void refetch()
    }
    window.addEventListener('focus',refresh)
    window.addEventListener('online',refresh)
    document.addEventListener('visibilitychange',refresh)
    return()=>{
      live.current=false
      window.removeEventListener('focus',refresh)
      window.removeEventListener('online',refresh)
      document.removeEventListener('visibilitychange',refresh)
    }
  },[scope,refetch])

  const report=useCallback(async(value:ReportedPermission)=>{
    if(live.current) await api('/push/readiness','PUT',{permission:value}).catch(()=>{})
  },[])
  const register=useCallback(async(config:PushConfig,manual:boolean)=>{
    if(!config.enabled||!config.publicKey||!live.current) return false
    const registration=await activeRegistration()
    if(!live.current) return false
    const manager=registration.pushManager
    const key=decodeKey(config.publicKey)
    let subscription=await manager.getSubscription()
    const previousKey=subscription?.options.applicationServerKey
    if(previousKey&&(previousKey.byteLength!==key.length||new Uint8Array(previousKey).some((byte,index)=>byte!==key[index]))) {
      // A different key can belong to a shared permission. Do not discard it during automatic repair.
      if(!manual) throw new Error('Different browser push key')
      if(!live.current) return false
      await subscription?.unsubscribe()
      subscription=null
    }
    if(subscription?.expirationTime&&subscription.expirationTime<=Date.now()) {
      if(!live.current) return false
      await subscription.unsubscribe()
      subscription=null
    }
    if(!live.current) return false
    subscription??=await manager.subscribe({userVisibleOnly:true,applicationServerKey:key})
    if(!manual&&config.subscribed&&config.endpointDigest===await endpointDigest(subscription.endpoint)) return true
    if(!live.current) return false
    try {
      await api('/push/subscription','PUT',{...subscription.toJSON(),manual})
    } catch(error) {
      if(!(error instanceof ApiError)||error.diagnostic!=='PUSH-EXPIRED'||!live.current) throw error
      await subscription.unsubscribe()
      if(!live.current) return false
      const replacement=await manager.subscribe({userVisibleOnly:true,applicationServerKey:key})
      if(!live.current) return false
      await api('/push/subscription','PUT',{...replacement.toJSON(),manual})
    }
    return true
  },[])

  // Only an already-granted browser may restore automatically. A newly selected profile on a shared
  // installation gets its own consent, even if the browser permission predates that profile.
  useEffect(()=>{
    if(!config||!navigator.onLine) return
    void report(permission)
    if(lock.current) return
    if(permission!=='granted'||config.optedOut||config.requiresProfileConsent||!config.enabled) return
    lock.current=true
    void register(config,false).then(confirmed=>{
      if(!live.current) return
      setSubscribed(confirmed)
      if(confirmed) {
        setFailed(false)
        setMessage(value=>value===repairMessage?'':value)
      }
    }).catch(()=>{
      if(live.current) {setSubscribed(false);setFailed(true)}
    }).finally(()=>{lock.current=false})
  },[config,permission,visit,report,register])

  async function enable() {
    if(lock.current||!config?.enabled) return
    lock.current=true
    setBusy(true);setMessage('');setFailed(false)
    try {
      let current=permissionNow()
      if(current==='default') current=await Notification.requestPermission()
      if(!live.current) return
      setPermission(current)
      void report(current)
      if(current==='granted') {
        const confirmed=await register(config,true)
        if(!confirmed||!live.current) return
        setSubscribed(true);setMessage(accepted)
        void refetch()
      }
    } catch {
      if(live.current) {setFailed(true);setMessage(repairMessage)}
    } finally {
      lock.current=false
      if(live.current) setBusy(false)
    }
  }
  async function disable() {
    if(lock.current) return
    lock.current=true
    setBusy(true);setMessage('');setFailed(false)
    try {
      await api('/push/subscription','DELETE')
      if(!live.current) return
      setSubscribed(false)
      setMessage('Push disabled for this device.')
      await refetch()
    } catch {
      if(live.current) {setFailed(true);setMessage('The request could not be completed')}
    } finally {
      lock.current=false
      if(live.current) setBusy(false)
    }
  }
  const ready=subscribed&&permission==='granted'&&!config?.optedOut
  return <PushContext.Provider value={{config,permission,subscribed:ready,busy,message,failed,enable,disable}}>{children}</PushContext.Provider>
}

export function NotificationOnboarding({scope,activated=false}:{scope:string;activated?:boolean}) {
  const {t}=useTranslation()
  const setup=useNotificationSetup()
  const key='academy-notification-dismissed-'+scope
  const [dismissed,setDismissed]=useState(()=>Boolean(readDevicePreference(key)))
  if(!setup?.config?.enabled||setup.config.optedOut||dismissed) return null
  const success=setup.message===accepted
  if(setup.subscribed&&!success) return null
  const blocked=setup.permission==='denied'
  const unsupported=setup.permission==='unsupported'
  if(unsupported&&!activated&&displayMode()==='browser') return null
  if(setup.permission==='granted'&&!setup.config.requiresProfileConsent&&!setup.failed&&!success) return null
  return <section className="notification-onboarding" aria-labelledby="notification-onboarding-heading">
    <Brand compact/>
    <h2 id="notification-onboarding-heading">{t('Stay Connected with Your Academy')}</h2>
    <p>{t('Enable notifications to receive important announcements, attendance updates, test results, fee reminders and academic reports.')}</p>
    {setup.message&&<Alert error={setup.failed}>{setup.message}</Alert>}
    {blocked&&<p>{t(blockedGuide())}</p>}
    {unsupported&&<p>{t('Push is unavailable in this browser. On iPhone, open the installed Home Screen app.')} {t('Your in-app updates are still available.')}</p>}
    <div className="button-group">
      {!success&&!blocked&&!unsupported&&<button className="button primary" type="button" disabled={setup.busy} onClick={()=>void setup.enable()}><Bell size={18}/>{t('Enable notifications')}</button>}
      <button className="button outline" type="button" onClick={()=>{writeDevicePreference(key,'1');setDismissed(true)}}>{t(success?'Done':'Not now')}</button>
    </div>
  </section>
}
export function NotificationControls() {
  const {t}=useTranslation()
  const setup=useNotificationSetup()
  if(!setup) return null
  return <>
    {setup.config?.enabled===false&&<p>{t('Push is disabled. Your in-app updates are available.')}</p>}
    {setup.permission==='denied'&&<p>{t(blockedGuide())}</p>}
    {setup.permission==='unsupported'&&<p>{t('Push is unavailable in this browser. On iPhone, open the installed Home Screen app.')}</p>}
    <button className="button outline" disabled={!setup.config?.enabled||setup.busy||setup.permission==='denied'||setup.permission==='unsupported'}
      onClick={()=>void setup.enable()}>{t('Enable notifications')}</button>
    <button className="button outline" disabled={setup.busy} onClick={()=>void setup.disable()}>{t('Disable notifications')}</button>
    {(setup.message||setup.subscribed)&&<Alert error={setup.failed}>{setup.message||accepted}</Alert>}
  </>
}
