import { LanguagePicker } from './Language'
import { ArrowRight, Fingerprint, KeyRound, Smartphone } from 'lucide-react'
import { startAuthentication, startRegistration } from '@simplewebauthn/browser'
import type { PublicKeyCredentialCreationOptionsJSON, PublicKeyCredentialRequestOptionsJSON } from '@simplewebauthn/browser'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, sessionChanged, useAccount } from './api'
import { Alert, Brand, Field, poster } from './ui'
import { useInstall } from './device'

export async function signWithPasskey(reauth=false) {
  const {challengeId,options}=await api<{challengeId:string;options:PublicKeyCredentialRequestOptionsJSON}>('/auth/owner/options','POST',{reauth})
  const credential=await startAuthentication({optionsJSON:options})
  return api('/auth/owner','POST',{challengeId,credential,reauth})
}
let invitation=''
if(location.pathname==='/activate' && location.hash) {
  invitation=location.hash.slice(1)
  history.replaceState(history.state,'',location.pathname+location.search)
}
const formSchema=z.object({name:z.string().trim().max(120),secret:z.string().trim().max(128),label:z.string().trim().max(120),invite:z.string().trim().max(1500)})
export default function Access({mode}:{mode:'setup'|'access'|'activate'|'recover'}) {
  const {t,i18n}=useTranslation()
  const navigate=useNavigate()
  const session=useAccount()
  const install=useInstall()
  const [error,setError]=useState('')
  const [recovery,setRecovery]=useState('')
  const [busy,setBusy]=useState(false)
  const {register,handleSubmit}=useForm({resolver:zodResolver(formSchema),defaultValues:{name:'',secret:'',label:'Personal device',invite:''}})
  const heading={setup:'Set up owner access',access:'Welcome to your portal',activate:'Activate your device',recover:'Recover owner access'}[mode]
  async function submit(data:z.infer<typeof formSchema>) {
    setError('')
    setBusy(true)
    try {
      if(mode==='activate') {
        let raw=invitation
        if(!raw && data.invite) {
          const link=new URL(data.invite)
          if(link.origin!==location.origin || link.pathname!=='/activate') throw new Error('Use an invitation for this academy app.')
          raw=link.hash.slice(1)
        }
        if(!raw) throw new Error('Your invitation is missing. Open the complete link from the academy.')
        await api('/auth/activate','POST',{token:raw,label:data.label||'Personal device',shared:new URLSearchParams(location.search).has('add')})
        invitation=''
      } else if(mode==='access') {
        await signWithPasskey()
      } else {
        const route=mode==='setup'?'/auth/bootstrap':'/auth/recovery'
        const payload={name:data.name,secret:data.secret}
        const {challengeId,options}=await api<{challengeId:string;options:PublicKeyCredentialCreationOptionsJSON}>(route+'/options','POST',payload)
        const credential=await startRegistration({optionsJSON:options})
        const result=await api<{recovery:string}>(route,'POST',{...payload,challengeId,credential})
        setRecovery(result.recovery)
      }
      sessionChanged()
      if(mode==='activate'||mode==='access') navigate('/portal',{replace:true})
    } catch(error) {
      const message=error instanceof Error?error.message:'Unable to continue'
      setError(i18n.language==='en'||i18n.exists(message)?message:mode==='activate'?'Unable to continue':'Passkey could not be used. Try again.')
    }
    finally { setBusy(false) }
  }
  return <div className="access-layout">
    <div className="access-main"><div className="row-between"><Brand/><LanguagePicker/></div><main className="access-card">
      <span className="feature-icon gold">{mode==='activate'?<Smartphone size={25}/>:<Fingerprint size={25}/>}</span>
      <h1>{t(heading)}</h1>
      {recovery?<div className="stack"><Alert>{t('Save this one-time recovery code securely offline. It replaces access if you lose your owner passkey.')}</Alert>
        <Field label="Recovery code"><input dir="ltr" readOnly value={recovery} onFocus={event=>event.target.select()}/></Field>
        <button className="button primary" onClick={()=>{setRecovery('');navigate('/portal',{replace:true})}}>{t('I saved my recovery code')} <ArrowRight size={18}/></button>
      </div>:<div className="stack">
        {mode==='access'&&<><p>{t('Use an invitation from the academy to open your portal.')}</p>{session.data?.user&&<Link className="button primary" to="/portal">{t('Continue')} <ArrowRight size={18}/></Link>}</>}
        {mode==='activate'&&<><Alert>{t('Anyone who uses this phone can open the profiles you add. Only add a parent profile if that parent agrees.')}</Alert><p>{t('Install the app before activation if you plan to use it on your Home Screen. If the installed app uses separate storage, copy your invitation and paste it here from inside the app.')}</p>
          {install.ready&&<button className="button outline" onClick={()=>void install.install()}>{t('Install the app')}</button>}
</>}
        {mode==='setup'&&<p>{t('Use the local setup token and create an owner passkey on this device.')}</p>}
        <form className="stack form" onSubmit={event=>void handleSubmit(submit,()=>setError('Check the information you entered and try again.'))(event)}>
          {mode==='setup'&&<Field label="Owner name"><input {...register('name')} autoComplete="name" required placeholder={t("Sir Hamza")}/></Field>}
          {(mode==='setup'||mode==='recover')&&<Field label={mode==='setup'?'Setup token':'Recovery code'}><input {...register('secret')} required type="password" autoComplete="off"/></Field>}
          {mode==='activate'&&!invitation&&<Field label="Invitation link"><input {...register('invite')} type="url" required autoComplete="off" spellCheck={false}/></Field>}
          {mode==='activate'&&<Field label="Device name"><input {...register('label')} autoComplete="off"/></Field>}
          {error&&<Alert error>{t(error)}</Alert>}
          <button className="button primary" disabled={busy}>
            {mode==='activate'?<ArrowRight size={18}/>:<KeyRound size={18}/>}
            {t(busy?'Loading…':mode==='activate'?'Activate and continue':mode==='access'?'Sign in with owner passkey':'Create owner passkey')}
          </button>
        </form>
        {mode==='access'&&<div className="access-links"><Link to="/activate">{t('Enter invitation link')}</Link>{session.data?.needsSetup&&<Link to="/setup">{t('Set up the academy')}</Link>}<Link to="/recover">{t('Recover owner access')}</Link></div>}
      </div>}
    </main><Link to="/academy" className="access-footer">{t('Public profile')} <ArrowRight size={16}/></Link></div>
    <aside className="access-art"><img src={poster} alt={t('Original The Seeker’s Academy admissions poster')}/></aside>
  </div>
}
