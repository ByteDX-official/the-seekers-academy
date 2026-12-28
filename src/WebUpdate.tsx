import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { observeWebEdits, safeToUpdate } from './web-update-safety'

export function WebUpdate() {
  const {t}=useTranslation()
  const [waiting,setWaiting]=useState(false)
  const apply=useRef<()=>void>(()=>{})
  useEffect(()=>{
    if(!import.meta.env.PROD||!('serviceWorker' in navigator)) return
    const sw=navigator.serviceWorker
    const removeEdits=observeWebEdits()
    let alive=true
    let registration:ServiceWorkerRegistration|undefined
    let askedAt=0
    let checkedAt=0
    let accepted:ServiceWorker|undefined
    let noticeAt=0
    const working=new Map<ServiceWorker,()=>void>()
    const check=(force=false)=>{
      if(!registration||!navigator.onLine||document.hidden||(!force&&Date.now()-checkedAt<300_000)) return
      checkedAt=Date.now()
      void registration.update().catch(()=>{})
    }
    const tryApply=(manual=false)=>{
      const worker=registration?.waiting
      if(!worker||!sw.controller||!safeToUpdate(manual)||(!manual&&Date.now()-askedAt<10_000)) return
      askedAt=Date.now()
      worker.postMessage({type:'ACADEMY_REQUEST_UPDATE',manual})
    }
    apply.current=()=>tryApply(true)
    const registeredWorker=(worker:ServiceWorker|null)=>{
      if(!worker||working.has(worker)) return
      const update=()=>{if(worker.state==='installed') tryApply()}
      working.set(worker,update)
      worker.addEventListener('statechange',update)
    }
    const found=()=>registeredWorker(registration?.installing??null)
    const received=(event:MessageEvent)=>{
      if(event.source!==registration?.waiting&&event.source!==registration?.installing&&event.source!==registration?.active) return
      if(event.data?.type==='ACADEMY_CAN_UPDATE') event.ports[0]?.postMessage(safeToUpdate(event.data.manual===true))
      if(event.data?.type==='ACADEMY_UPDATE_ACCEPTED') {
        const target=event.source as ServiceWorker
        accepted=target
        const verify=()=>{if(target.state==='activated'&&!document.hidden&&safeToUpdate(true)) location.reload()}
        if(!working.has(target)) {
          working.set(target,verify)
          target.addEventListener('statechange',verify)
        } else {
          const handler=working.get(target)!
          target.removeEventListener('statechange',handler)
          working.set(target,verify)
          target.addEventListener('statechange',verify)
        }
        verify()
      }
    }
    const tick=()=>{
      if(accepted?.state==='activated'&&safeToUpdate(true)&&!document.hidden) {location.reload();return}
      if(!registration?.waiting||!sw.controller) return
      noticeAt ||= Date.now()+20_000
      if(Date.now()>=noticeAt) setWaiting(true)
      if(!document.hidden) tryApply()
    }
    const resume=()=>{check();tick()}
    sw.addEventListener('message',received)
    document.addEventListener('visibilitychange',resume)
    window.addEventListener('online',resume)
    const timer=window.setInterval(()=>{check();tick()},2_500)
    void sw.register('/sw.js',{scope:'/',updateViaCache:'none'}).then(value=>{
      if(!alive) return
      registration=value
      registration.addEventListener('updatefound',found)
      found()
      check(true)
      tick()
    }).catch(()=>{})
    return ()=>{
      alive=false
      removeEdits()
      clearInterval(timer)
      sw.removeEventListener('message',received)
      document.removeEventListener('visibilitychange',resume)
      window.removeEventListener('online',resume)
      registration?.removeEventListener('updatefound',found)
      for(const [worker,handler] of working) worker.removeEventListener('statechange',handler)
    }
  },[])
  return waiting?<div className="offline" role="status">{t('An app update is ready.')} {t('It will apply after you finish your work.')}
    <button className="text-button" type="button" onClick={()=>apply.current()}>{t('Apply when ready')}</button></div>:null
}
