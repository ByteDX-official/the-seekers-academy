import { useEffect, useState } from 'react'

type InstallPrompt=Event & {prompt():Promise<void>;userChoice:Promise<{outcome:string}>}
let installPrompt:InstallPrompt|undefined
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event as InstallPrompt;window.dispatchEvent(new Event('install-ready'))})
window.addEventListener('appinstalled',()=>{installPrompt=undefined;window.dispatchEvent(new Event('install-ready'))})
export function useInstall() {
  const [ready,setReady]=useState(Boolean(installPrompt))
  useEffect(()=>{
    const handle=()=>setReady(Boolean(installPrompt))
    window.addEventListener('install-ready',handle)
    return()=>window.removeEventListener('install-ready',handle)
  },[])
  return {ready,install:async()=>{if(!installPrompt)return;await installPrompt.prompt();await installPrompt.userChoice;installPrompt=undefined;setReady(false)}}
}
export function useLite() {
  const [lite,setLite]=useState(localStorage.getItem('academy-lite')==='1')
  return {lite,setLite:(value:boolean)=>{setLite(value);localStorage.setItem('academy-lite',value?'1':'0')}}
}
