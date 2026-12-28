import { beginWebOperation } from './web-update-safety'
import { LanguagePicker } from './Language'
import { ArrowRight, Fingerprint, KeyRound, Smartphone } from 'lucide-react'
import { startAuthentication, startRegistration } from '@simplewebauthn/browser'
import type { PublicKeyCredentialCreationOptionsJSON, PublicKeyCredentialRequestOptionsJSON } from '@simplewebauthn/browser'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ApiError, api, sessionChanged, useAccount } from './api'
import { Alert, Brand, Field, poster } from './ui'
import { currentBrowser } from './browser-capabilities'
import { InstallAction } from './Install'

class AccessIssue extends Error {
  constructor(readonly diagnostic:string,message:string) {super(message)}
}
function requirePasskeys() {
  if(!window.isSecureContext||typeof window.PublicKeyCredential!=='function'||!navigator.credentials) {
    throw new AccessIssue('AUTH-01','Owner access needs a browser that supports passkeys. Open the Academy in Chrome or Safari.')
  }
}
export async function signWithPasskey(reauth=false) {
  requirePasskeys()
  const {challengeId,options}=await api<{challengeId:string;options:PublicKeyCredentialRequestOptionsJSON}>('/auth/owner/options','POST',{reauth})
  try {
    const credential=await startAuthentication({optionsJSON:options})
    return await api('/auth/owner','POST',{challengeId,credential,reauth})
  } catch(error) {
    if(error instanceof ApiError) throw error
    throw new AccessIssue('AUTH-02','Unlock your device and use the existing Academy passkey. Try again if the passkey prompt was cancelled.')
  }
}
function parseInvitation(value:string) {
  try {
    const link=new URL(value)
    if(link.origin===location.origin && link.pathname==='/activate' && !link.username && !link.password) return link.hash.slice(1)
  } catch { /* Display the same privacy-safe error for invalid input. */ }
  throw new AccessIssue('ACT-06','Use the complete invitation for this Academy address.')
}
function BrowserHelp({token}:{token:string}) {
  const {t}=useTranslation()
  const [showLink,setShowLink]=useState(false)
  const [copied,setCopied]=useState(false)
  const link=token?location.origin+'/activate#'+token:''
  return <details className="access-browser-help"><summary>{t('Open in Chrome or Safari')}</summary>
    <p>{t('Open the chat menu and choose Open in browser. You can also copy the invitation, open Chrome or Safari, and paste it into the address bar.')}</p>
    {link&&<button type="button" className="button outline" onClick={()=>void (async()=>{
      try {await navigator.clipboard.writeText(link);setCopied(true)}
      catch {setShowLink(true)}
    })()}>{t(copied?'Copied':'Copy invitation link')}</button>}
    {showLink&&<Field label="Invitation link to copy"><input readOnly value={link} dir="ltr" onFocus={event=>event.target.select()}/></Field>}
  </details>
}
const nonce=()=>btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/u,'')
const formSchema=z.object({name:z.string().trim().max(120),secret:z.string().trim().max(128),label:z.string().trim().max(120),invite:z.string().trim().max(1500)})
export default function Access({mode}:{mode:'setup'|'access'|'activate'|'recover'}) {
  const {t,i18n}=useTranslation()
  const navigate=useNavigate()
  const session=useAccount()
  const [error,setError]=useState('')
  const [diagnostic,setDiagnostic]=useState('')
  const [invitation,setInvitation]=useState(()=>mode==='activate'?location.hash.slice(1):'')
  const attempt=useRef<{token:string;value:string}|undefined>(undefined)
  const locked=useRef(false)
  const embedded=currentBrowser()==='embedded'
  useEffect(()=>{
    if(mode==='activate'&&location.hash) history.replaceState(history.state,'',location.pathname+location.search)
  },[mode])
  const [recovery,setRecovery]=useState('')
  const [busy,setBusy]=useState(false)
  const {register,handleSubmit,watch}=useForm({resolver:zodResolver(formSchema),defaultValues:{name:'',secret:'',label:'Personal device',invite:''}})
  const heading={setup:'Set up owner access',access:'Welcome to your portal',activate:'Activate your device',recover:'Recover owner access'}[mode]
  async function submit(data:z.infer<typeof formSchema>) {
    if(locked.current) return
    const finish=beginWebOperation()
    locked.current=true
    setError('');setDiagnostic('')
    setBusy(true)
    try {
      if(mode==='activate') {
        if(embedded) throw new AccessIssue('ACT-07','Open this invitation in Chrome or Safari before activating.')
        if(!navigator.cookieEnabled || !window.isSecureContext||!window.crypto?.getRandomValues) {
          throw new AccessIssue('ACT-08','This browser cannot keep your Academy session. Use Chrome or Safari with cookies enabled.')
        }
        const raw=invitation||(data.invite?parseInvitation(data.invite):'')
        if(!/^[A-Za-z0-9_-]{43,100}$/u.test(raw)) throw new AccessIssue('ACT-06','Use the complete invitation for this Academy address.')
        if(attempt.current?.token!==raw) attempt.current={token:raw,value:nonce()}
        const result=await api<{scope:string}>('/auth/activate','POST',{
          token:raw,label:data.label||'Personal device',shared:new URLSearchParams(location.search).has('add'),attempt:attempt.current.value,
        })
        const confirmed=await api<{scope:string|null}>('/auth/session')
        if(confirmed.scope!==result.scope) throw new AccessIssue('ACT-08','This browser cannot keep your Academy session. Use Chrome or Safari with cookies enabled.')
        setInvitation('');attempt.current=undefined
      } else if(mode==='access') {
        await signWithPasskey()
      } else {
        requirePasskeys()
        const route=mode==='setup'?'/auth/bootstrap':'/auth/recovery'
        const payload={name:data.name,secret:data.secret}
        const {challengeId,options}=await api<{challengeId:string;options:PublicKeyCredentialCreationOptionsJSON}>(route+'/options','POST',payload)
        const credential=await startRegistration({optionsJSON:options})
        const result=await api<{recovery:string}>(route,'POST',{...payload,challengeId,credential})
        setRecovery(result.recovery)
      }
      sessionChanged()
      if(mode==='activate'||mode==='access') navigate('/portal',{replace:true,state:mode==='activate'?{justActivated:true}:undefined})
    } catch(error) {
      const issue=error instanceof ApiError||error instanceof AccessIssue?error:null
      const message=issue?.message??(mode==='activate'?'Connection interrupted. Keep this tab open and try again.':'Passkey could not be used. Try again.')
      const code=issue?.diagnostic??(mode==='activate'?(issue instanceof ApiError&&issue.status===429?'ACT-10':'ACT-09'):'AUTH-02')
      setDiagnostic(code)
      setError(i18n.language==='en'||i18n.exists(message)?message:mode==='activate'?'Unable to continue':'Passkey could not be used. Try again.')
    }
    finally { locked.current=false;setBusy(false);finish() }
  }
  const entered=watch('invite')
  let helpToken=invitation
  if(!helpToken&&entered&&embedded) {
    try {helpToken=parseInvitation(entered)} catch { /* Help is still available for incomplete links. */ }
  }

  return <div className="access-layout">
    <div className="access-main"><div className="access-header"><Brand/><LanguagePicker/></div><main className="access-card">
      <span className="feature-icon gold">{mode==='activate'?<Smartphone size={25}/>:<Fingerprint size={25}/>}</span>
      <h1>{t(heading)}</h1>
      {recovery?<div className="stack"><Alert>{t('Save this one-time recovery code securely offline. It replaces access if you lose your owner passkey.')}</Alert>
        <Field label="Recovery code"><input dir="ltr" readOnly value={recovery} onFocus={event=>event.target.select()}/></Field>
        <button className="button primary" onClick={()=>{setRecovery('');navigate('/portal',{replace:true})}}>{t('I saved my recovery code')} <ArrowRight size={18}/></button>
      </div>:<div className="stack">
        {mode==='access'&&<><p>{t('Use an invitation from the academy to open your portal.')}</p>{session.data?.user&&<Link className="button primary" to="/portal">{t('Continue')} <ArrowRight size={18}/></Link>}</>}
        {mode==='activate'&&<><Alert>{t('Anyone who uses this phone can open the profiles you add. Only add a parent profile if that parent agrees.')}</Alert><p>{t('Install the app before activation if you plan to use it on your Home Screen. If the installed app uses separate storage, copy your invitation and paste it here from inside the app.')}</p>
          {(embedded||error)&&<BrowserHelp token={helpToken}/>}
          {!embedded&&<InstallAction compact/>}
        </>}
        {mode==='access'&&<InstallAction compact/>}
        {mode==='setup'&&<p>{t('Use the local setup token and create an owner passkey on this device.')}</p>}
        <form className="stack form" onSubmit={event=>void handleSubmit(submit,()=>setError('Check the information you entered and try again.'))(event)}>
          {mode==='setup'&&<Field label="Owner name"><input {...register('name')} autoComplete="name" required placeholder={t("Sir Hamza")}/></Field>}
          {(mode==='setup'||mode==='recover')&&<Field label={mode==='setup'?'Setup token':'Recovery code'}><input {...register('secret')} required type="password" autoComplete="off"/></Field>}
          {mode==='activate'&&!invitation&&<Field label="Invitation link"><input {...register('invite')} type="url" required autoComplete="off" spellCheck={false}/></Field>}
          {mode==='activate'&&<Field label="Device name"><input {...register('label')} autoComplete="off"/></Field>}
          {error&&<Alert error>{t(error)} {diagnostic&&<small dir="ltr">{diagnostic}</small>}</Alert>}
          <button className="button primary" disabled={busy||(mode==='activate'&&embedded)}>
            {mode==='activate'?<ArrowRight size={18}/>:<KeyRound size={18}/>}
            {t(busy?'Loading…':mode==='activate'?'Activate and continue':mode==='access'?'Sign in with owner passkey':'Create owner passkey')}
          </button>
        </form>
        {mode==='access'&&embedded&&<BrowserHelp token=""/>}{mode==='access'&&<div className="access-links"><Link to="/activate">{t('Enter invitation link')}</Link>{session.data?.needsSetup&&<Link to="/setup">{t('Set up the academy')}</Link>}<Link to="/recover">{t('Recover owner access')}</Link></div>}
      </div>}
    </main><Link to="/academy" className="access-footer">{t('Public profile')} <ArrowRight size={16}/></Link></div>
    <aside className="access-art"><img src={poster} alt={t('Original The Seeker’s Academy admissions poster')}/></aside>
  </div>
}
