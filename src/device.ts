import { useState, useSyncExternalStore } from 'react'

type InstallState='installed'|'ready'|'help'
type InstallResult='accepted'|'cancelled'|'unavailable'
declare global {
  interface Window {
    academyInstall?:{state():InstallState;received():boolean;prompt():Promise<InstallResult>}
  }
}
function subscribe(listener:()=>void) {
  window.addEventListener('academy-install-change',listener)
  return ()=>window.removeEventListener('academy-install-change',listener)
}
export function displayMode() {
  if((navigator as Navigator&{standalone?:boolean}).standalone===true) return 'standalone'
  return ['standalone','minimal-ui','fullscreen','window-controls-overlay'].find(mode=>matchMedia('(display-mode: '+mode+')').matches)??'browser'
}
export function useInstall() {
  const state=useSyncExternalStore(subscribe,()=>window.academyInstall?.state()??'help')
  return {state,install:()=>window.academyInstall?.prompt()??Promise.resolve('unavailable' as const)}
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
