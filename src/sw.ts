/// <reference lib="webworker" />
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { notificationBadge, notificationClickPath, notificationIcon, pushMessage } from '../shared/notifications'
declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<string|{url:string;revision:string|null}> }
precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'),{denylist:[/^\/(?:api|icons|\.well-known|downloads)(?:\/|$)/u,/^\/(?:manifest\.webmanifest|pwa-init\.js|sw\.js)$/u]}))
let checking=false
function allowsUpdate(client:WindowClient,manual:boolean) {
  const channel=new MessageChannel()
  return new Promise<boolean>(resolve=>{
    const finish=(allowed:boolean)=>{clearTimeout(timer);channel.port1.close();resolve(allowed)}
    const timer=setTimeout(()=>finish(false),1_500)
    channel.port1.onmessage=event=>finish(event.data===true)
    client.postMessage({type:'ACADEMY_CAN_UPDATE',manual},[channel.port2])
  })
}
self.addEventListener('message',event=>{
  // A previous frontend cannot coordinate across tabs. Let its ordinary worker lifecycle finish.
  if(event.data?.type!=='ACADEMY_REQUEST_UPDATE'||checking) return
  const initiator=event.source
  if(!initiator||!('id' in initiator)) return
  checking=true
  event.waitUntil((async()=>{
    try {
      const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true})
      if(!clients.some(client=>client.id===initiator.id)) return
      const approved=await Promise.all(clients.map(client=>allowsUpdate(client,client.id===initiator.id&&event.data.manual===true)))
      if(!approved.every(Boolean)) return
      for(const client of clients) client.postMessage({type:'ACADEMY_UPDATE_ACCEPTED'})
      await self.skipWaiting()
    } finally {checking=false}
  })())
})
self.addEventListener('push',event=>{
  let notice:unknown
  let body=pushMessage(null)
  try {
    const payload=event.data?.json()
    notice=payload?.notice
    body=pushMessage(payload?.kind)
  } catch { /* old or malformed payloads use the generic message */ }
  const path=notificationClickPath(notice)
  event.waitUntil(self.registration.showNotification('The Seeker’s Academy',{
    body,icon:notificationIcon,badge:notificationBadge,data:{notice},tag:path,
  }))
})
self.addEventListener('notificationclick',event=>{
  event.notification.close()
  event.waitUntil((async()=>{
    const path=notificationClickPath(event.notification.data?.notice)
    const matching=await self.clients.matchAll({type:'window',includeUncontrolled:true})
    const client=matching.find(window=>new URL(window.url).origin===self.location.origin)
    if(client) {await client.navigate(path);await client.focus()}
    else await self.clients.openWindow(path)
  })())
})
