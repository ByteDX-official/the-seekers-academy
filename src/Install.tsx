import { Download, Smartphone } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { currentBrowser } from './browser-capabilities'
import { readDevicePreference, useInstall, writeDevicePreference } from './device'
import { Alert } from './ui'

const guidance={
  'embedded':'Open the Academy link in Chrome or Safari using the chat menu. You can also copy the link and paste it in the browser.',
  'ios-safari':'In Safari, tap Share, then Add to Home Screen and Add. If that choice is unavailable, keep using the Academy in Safari.',
  'ios-other':'Open this page in Safari, then tap Share and Add to Home Screen if available.',
  'samsung':'In Samsung Internet, open Menu and look for Add page to, then Home screen. If unavailable, you can keep using the Academy here.',
  'android-chrome':'In Chrome on Android, open the three-dot menu and look for Install app or Add to Home screen. If neither appears, keep using the Academy in Chrome.',
  'desktop-chrome':'In Chrome, look for Install in the address bar or browser menu. You can keep using the Academy here if the option is unavailable.',
  'other':'This browser has not offered installation. Keep using the Academy here, or try Chrome on Android or Safari on iPhone.',
} as const
export function InstallAction({compact=false,showHelp=false}:{compact?:boolean;showHelp?:boolean}) {
  const {t}=useTranslation()
  const {state,install}=useInstall()
  const [help,setHelp]=useState(showHelp)
  const [feedback,setFeedback]=useState('')
  const [busy,setBusy]=useState(false)
  const browser=currentBrowser()
  async function start() {
    setBusy(true);setFeedback('')
    const result=await install()
    if(result!=='installed') {
      setHelp(true)
      setFeedback(result==='cancelled'?'Installation cancelled. You can keep using the Academy here.':'The browser did not open an installation prompt.')
    }
    setBusy(false)
  }
  if(state==='installed') return compact?null:<p className="installed-note" role="status"><Smartphone size={18}/>{t('Academy app installed')}</p>
  return <div className={compact?'install-action compact-install':'install-action'}>
    {state==='ready'&&browser!=='embedded'?
      <button type="button" className="button outline" onClick={()=>void start()} disabled={busy}><Download size={18}/>{t('Install Academy App')}</button>:
      <button type="button" className="button outline" aria-expanded={help} onClick={()=>setHelp(value=>!value)}><Smartphone size={18}/>{t('Installation help')}</button>}
    {feedback&&<Alert>{feedback}</Alert>}
    {help&&<div className="install-guide">
      <p>{t(guidance[browser])}</p>
      <small>{t('After opening the installed app, enable notifications separately from your profile if you want them.')}</small>
    </div>}
  </div>
}
export function InstallationSuggestion({activated=false}:{activated?:boolean}) {
  const {t}=useTranslation()
  const {state}=useInstall()
  const [dismissed,setDismissed]=useState(readDevicePreference('academy-install-dismissed')==='1')
  if(dismissed||state==='installed'||!activated) return null
  return <aside className="installation-suggestion" aria-label={t('Install Academy App')}>
    <div className="stack"><strong>{t('Your Academy portal is ready')}</strong><InstallAction/></div>
    <button type="button" className="button outline" onClick={()=>{writeDevicePreference('academy-install-dismissed','1');setDismissed(true)}}>{t('Not now')}</button>
  </aside>
}
