/// <reference lib="webworker" />
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<string|{url:string;revision:string|null}> }
precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'),{denylist:[/^\/api(?:\/|$)/u]}))
self.addEventListener('message',event=>{if(event.data?.type==='SKIP_WAITING') void self.skipWaiting()})
self.addEventListener('push',event=>{
  let path='/portal/updates'
  try { const data=event.data?.json(); if(data?.path==='/portal/updates') path=data.path } catch { /* show neutral default */ }
  event.waitUntil(self.registration.showNotification('The Seeker’s Academy',{
    body:'You have a new academy update.',icon:'/icons/192.png',badge:'/icons/192.png',data:{path},
  }))
})
self.addEventListener('notificationclick',event=>{
  event.notification.close()
  event.waitUntil((async()=>{
    const path='/portal/updates'
    const matching=await self.clients.matchAll({type:'window',includeUncontrolled:true})
    const client=matching.find(window=>new URL(window.url).origin===self.location.origin)
    if(client) { await client.navigate(path);await client.focus() }
    else await self.clients.openWindow(path)
  })())
})
