import { useState, useSyncExternalStore } from 'react'

type InstallPrompt=Event&{prompt():Promise<void>;userChoice:Promise<{outcome:string}>}
const standalone=window.matchMedia('(display-mode: standalone)')
let promptEvent:InstallPrompt|undefined
let installed=false
let prompting=false
const notify=()=>window.dispatchEvent(new Event('academy-install-change'))
window.addEventListener('beforeinstallprompt',event=>{
  const prompt=event as InstallPrompt
  if(typeof prompt.prompt!=='function') return
  event.preventDefault()
  promptEvent=prompt
  notify()
})
window.addEventListener('appinstalled',()=>{installed=true;promptEvent=undefined;notify()})
if(standalone.addEventListener) standalone.addEventListener('change',notify)
else standalone.addListener(notify)

function subscribe(listener:()=>void) {
  window.addEventListener('academy-install-change',listener)
  return ()=>window.removeEventListener('academy-install-change',listener)
}
function snapshot() {
  if(installed||standalone.matches||(navigator as Navigator&{standalone?:boolean}).standalone===true) return 'installed'
  return promptEvent&&!prompting?'ready':'help'
}
async function install() {
  const request=promptEvent
  if(!request||prompting||snapshot()==='installed') return 'unavailable'
  prompting=true
  try {
    await request.prompt()
    const {outcome}=await request.userChoice
    if(outcome==='accepted') installed=true
    return outcome==='accepted'?'installed':'cancelled'
  } catch {return 'unavailable'}
  finally {
    prompting=false
    if(promptEvent===request) promptEvent=undefined
    notify()
  }
}
export function useInstall() {
  return {state:useSyncExternalStore(subscribe,snapshot),install}
}
export function readDevicePreference(key:string) {
  try { return localStorage.getItem(key) } catch { return null }
}
export function writeDevicePreference(key:string,value:string) {
  try { localStorage.setItem(key,value) } catch { /* The current page still works without stored preferences. */ }
}
export function useLite() {
  const [lite,setLite]=useState(readDevicePreference('academy-lite')==='1')
  return {lite,setLite:(value:boolean)=>{setLite(value);writeDevicePreference('academy-lite',value?'1':'0')}}
}
