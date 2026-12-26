/// <reference lib="webworker" />
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { notificationBadge, notificationClickPath, notificationIcon, pushMessage } from '../shared/notifications'
declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<string|{url:string;revision:string|null}> }
precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'),{denylist:[/^\/(?:api|icons|\.well-known|downloads)(?:\/|$)/u,/^\/(?:manifest\.webmanifest|pwa-init\.js|sw\.js)$/u]}))
self.addEventListener('message',event=>{if(event.data?.type==='SKIP_WAITING') void self.skipWaiting()})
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
