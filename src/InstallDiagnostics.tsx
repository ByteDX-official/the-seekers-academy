import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { displayMode } from './device'

declare const __ACADEMY_BUILD__:string
type Check={label:string;value:string;code?:string}
const unknown='Unknown'
function deviceInfo() {
  const ua=navigator.userAgent
  const version=(pattern:RegExp)=>pattern.exec(ua)?.[1]?.replaceAll('_','.')
  const browsers=[
    ['Samsung Internet',/SamsungBrowser\/([\d.]+)/u],['Edge',/Edg(?:A|iOS)?\/([\d.]+)/u],
    ['Chrome',/(?:Chrome|CriOS)\/([\d.]+)/u],['Firefox',/(?:Firefox|FxiOS)\/([\d.]+)/u],
    ['Safari',/Version\/([\d.]+).*Safari/u],
  ] as const
  const systems=[
    ['Android',/Android ([\d.]+)/u],['iOS',/(?:iPhone OS|CPU OS) ([\d_]+)/u],
    ['Windows',/Windows NT ([\d.]+)/u],['macOS',/Mac OS X ([\d_]+)/u],
  ] as const
  const describe=(values:readonly (readonly [string,RegExp])[],fallback:string)=>{
    for(const [name,pattern] of values) {
      const found=version(pattern)
      if(found) return name+' '+found
    }
    return fallback
  }
  return {browser:describe(browsers,unknown),os:describe(systems,ua.includes('Linux')?'Linux':unknown)}
}

async function iconOk(path:string,size:number,signal:AbortSignal) {
  const response=await fetch(path,{redirect:'error',cache:'no-store',credentials:'omit',signal})
  if(!response.ok||!response.headers.get('Content-Type')?.includes('image/png')) return false
  const image=await response.blob()
  const bytes=new DataView(await image.slice(0,24).arrayBuffer())
  if(bytes.byteLength!==24||bytes.getUint32(0)!==0x89504e47||bytes.getUint32(4)!==0x0d0a1a0a||
    bytes.getUint32(12)!==0x49484452||bytes.getUint32(16)!==size||bytes.getUint32(20)!==size) return false
  if(typeof createImageBitmap!=='function') return true
  const decoded=await createImageBitmap(image)
  decoded.close()
  return true
}

async function manifestChecks(signal:AbortSignal):Promise<Check[]> {
  const label='Web app manifest'
  try {
    const link=document.querySelector<HTMLLinkElement>('link[rel="manifest"]')
    if(!link||link.href!==location.origin+'/manifest.webmanifest') return [{label,value:'Missing or unexpected manifest link',code:'PWA-02'}]
    const response=await fetch('/manifest.webmanifest',{redirect:'manual',cache:'no-store',credentials:'omit',signal})
    if(!response.ok||!response.headers.get('Content-Type')?.match(/application\/(?:manifest\+json|json)/iu)) {
      return [{label,value:'Unexpected HTTP or MIME response',code:'PWA-03'}]
    }
    const manifest=await response.json() as {id?:unknown;scope?:unknown;start_url?:unknown;display?:unknown;
      icons?:({src?:string;sizes?:string;purpose?:string}|null)[]} | null
    const configOk=manifest?.id==='/'&&manifest.scope==='/'&&manifest.start_url==='/portal'&&manifest.display==='standalone'
    const icons=await Promise.all(([
      ['/icons/192.png',192,'any'],['/icons/512.png',512,'any'],['/icons/maskable.png',512,'maskable'],
    ] as const).map(async ([path,size,purpose])=>Array.isArray(manifest?.icons)&&
      manifest.icons.some(icon=>icon?.src===path&&icon.sizes===size+'x'+size&&
        (icon.purpose??'any').split(/\s+/u).includes(purpose))&&await iconOk(path,size,signal).catch(()=>false)))
    return [{label,value:configOk?'Available with expected settings':'Unexpected manifest settings',code:configOk?undefined:'PWA-04'},
      {label:'Install icons',value:icons.every(Boolean)?'192, 512 and maskable PNG verified':'An install icon failed validation',code:icons.every(Boolean)?undefined:'PWA-05'}]
  } catch { return [{label,value:'Manifest could not be checked',code:'PWA-06'}] }
}
async function serviceWorkerCheck():Promise<Check> {
  const label='Service worker'
  try {
    if(!('serviceWorker' in navigator)) return {label,value:'Unsupported in this context',code:'PWA-07'}
    const registration=await navigator.serviceWorker.getRegistration('/')
    if(!registration) return {label,value:'No root registration found',code:'PWA-08'}
    if(registration.scope!==location.origin+'/') return {label,value:'Unexpected worker scope',code:'PWA-09'}
    if(!registration.active) return {label,value:'Registered, activation pending',code:'PWA-10'}
    if(new URL(registration.active.scriptURL).pathname!=='/sw.js') return {label,value:'Unexpected worker script',code:'PWA-09'}
    return {label,value:navigator.serviceWorker.controller?'Active and controlling this page':'Active, page not yet controlled'}
  } catch { return {label,value:'Worker could not be checked',code:'PWA-11'} }
}
async function gather():Promise<Check[]> {
  const {browser,os}=deviceInfo()
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),6_000)
  const [manifest,worker]=await Promise.all([manifestChecks(controller.signal),serviceWorkerCheck()]).finally(()=>clearTimeout(timer))
  return [{label:'Application build',value:__ACADEMY_BUILD__},{label:'Browser',value:browser},{label:'Operating system',value:os},
    {label:'Secure context',value:isSecureContext?'Yes':'No',code:isSecureContext?undefined:'PWA-01'},
    {label:'Display mode',value:displayMode()},...manifest,worker,
    {label:'Native installation event',value:window.academyInstall?.received()?'Received':'Browser has not offered a prompt',
      code:window.academyInstall?.received()?undefined:'PWA-B01'}]
}
export function InstallDiagnostics() {
  const {t}=useTranslation()
  const [checks,setChecks]=useState<Check[]>([])
  const [busy,setBusy]=useState(false)
  const [copy,setCopy]=useState<'copied'|'manual'|''>('')
  const report=checks.map(({label,value,code})=>t(label)+': '+t(value)+(code?' ['+code+']':'')).join('\n')
  async function refresh() {
    setBusy(true);setCopy('')
    try { setChecks(await gather()) }
    catch { setChecks([{label:'Installation diagnostics',value:'Checks could not be completed',code:'PWA-12'}]) }
    finally {setBusy(false)}
  }
  return <details className="install-diagnostics" onToggle={event=>{
    if(event.currentTarget.open&&!checks.length&&!busy) void refresh()
  }}>
    <summary>{t('Installation diagnostics')}</summary>
    <p>{t('A missing prompt alone does not establish a fault. The browser controls eligibility, engagement, existing installs and private browsing.')}</p>
    {busy&&<p role="status">{t('Checking installation…')}</p>}
    {checks.length>0&&<>
      <dl>{checks.map(({label,value,code})=><div key={label}><dt>{t(label)}</dt><dd>{t(value)} {code&&<code dir="ltr">{code}</code>}</dd></div>)}</dl>
      <div className="button-group"><button className="button outline" type="button" disabled={busy} onClick={()=>void (async()=>{
        try {await navigator.clipboard.writeText(report);setCopy('copied')}
        catch {setCopy('manual')}
      })()}>{t('Copy diagnostics')}</button><button className="button outline" type="button" disabled={busy} onClick={()=>void refresh()}>{t('Check again')}</button></div>
      {copy==='copied'&&<p role="status">{t('Copied')}</p>}
      {copy==='manual'&&<textarea aria-label={t('Diagnostics to copy')} readOnly rows={7} value={report} onFocus={e=>e.currentTarget.select()}/>}
    </>}
  </details>
}
