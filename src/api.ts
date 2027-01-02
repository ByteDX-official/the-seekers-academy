import { beginWebOperation } from './web-update-safety'
import { QueryClient, useQuery } from '@tanstack/react-query'
import type { Account } from '../shared/domain'
import i18n from './i18n'

let scope:string|null=null
let epoch=0
export class ApiError extends Error {
  constructor(readonly status:number,message:string,readonly diagnostic?:string){super(message)}
}
export async function api<T = {ok:boolean}>(path:string,method='GET',payload?:unknown,headers?:HeadersInit,signal?:AbortSignal) {
  const finish=method==='GET'||method==='HEAD'?undefined:beginWebOperation()
  try {
    const active=epoch
    const requestHeaders=new Headers(headers??(payload!==undefined?{'Content-Type':'application/json'}:undefined))
    if(scope) requestHeaders.set('X-Academy-Profile',scope)
    const response=await fetch('/api'+path,{
      method,credentials:'same-origin',cache:'no-store',signal,
      headers:requestHeaders,
      body:payload instanceof Blob?payload:payload===undefined?undefined:JSON.stringify(payload),
    })
    const data=await response.json().catch(()=>null) as {error?:{message?:string;diagnostic?:string;issues?:{code:string;path:string[];message:string}[]}} | null
    if(active!==epoch) throw new DOMException('Profile changed','AbortError')
    if(!response.ok) {
      if(response.status===409&&data?.error?.message==='The active profile changed. Open Profiles to continue.') {
        clearProfileState()
        location.replace('/profiles')
        throw new DOMException('Profile changed','AbortError')
      }
      if(response.status===401 && !path.startsWith('/auth/')) void queryClient.invalidateQueries({queryKey:['/auth/session']})
      const error=data?.error
      const messages=error?.issues?.map(issue=>{
        if(i18n.exists(issue.message)) return i18n.t(issue.message)
        if(issue.path.length && i18n.exists('field.'+issue.path.at(-1))) {
          return i18n.t('Check the value for {{field}}.',{field:i18n.t('field.'+issue.path.at(-1))})
        }
        return i18n.t('Check the information you entered and try again.')
      })
      throw new ApiError(response.status,i18n.language!=='en'&&messages?.length?[...new Set(messages)].join(' '):error?.message??'The request could not be completed',error?.diagnostic)
    }
    return data as T
  } finally {finish?.()}
}
export const queryClient=new QueryClient({defaultOptions:{queries:{retry:false,staleTime:12_000,refetchOnReconnect:true}}})
export function useApi<T>(path:string,enabled=true,refetchInterval?:number) {
  return useQuery({queryKey:[path],queryFn:({signal})=>api<T>(path,'GET',undefined,undefined,signal),enabled,refetchInterval})
}
type AccountState={user:Account|null;needsSetup:boolean;scope:string|null;sharedDevice:boolean}
export const useAccount=()=>useQuery({
  queryKey:['/auth/session'],queryFn:async({signal})=>{
    const session=await api<AccountState>('/auth/session','GET',undefined,undefined,signal)
    if(scope&&scope!==session.scope) {
      clearProfileState()
      location.replace(session.user?'/portal':session.sharedDevice?'/profiles':'/access')
      throw new DOMException('Profile changed','AbortError')
    }
    scope=session.scope
    return session
  },refetchInterval:30_000,
})
const sessionChannel=(()=>{
  try { return typeof BroadcastChannel==='function'?new BroadcastChannel('academy-session'):null }
  catch { return null }
})()
export function readSelectedChild() {
  try { return sessionStorage.getItem('academy-child')??'' } catch { return '' }
}
export function rememberSelectedChild(id?:string) {
  try {
    if(id) sessionStorage.setItem('academy-child',id)
    else sessionStorage.removeItem('academy-child')
  } catch { /* Child selection stays in memory for this view. */ }
}
function clearProfileState() {
  epoch++
  scope=null
  rememberSelectedChild()
  queryClient.clear()
}
function refreshProfileTab() {
  clearProfileState()
  if(/^\/portal(?:\/|$)/u.test(location.pathname)) location.replace('/portal')
  else location.reload()
}
sessionChannel?.addEventListener('message',refreshProfileTab)
window.addEventListener('storage',event=>{if(!sessionChannel&&event.key==='academy-profile-changed') refreshProfileTab()})
window.addEventListener('pageshow',event=>{if(event.persisted) refreshProfileTab()})
export function sessionChanged() {
  clearProfileState()
  if(sessionChannel) sessionChannel.postMessage('changed')
  else {
    try { localStorage.setItem('academy-profile-changed',String(performance.timeOrigin+performance.now())) }
    catch { /* The server still checks the active scope on every request. */ }
  }
}
export async function invalidate() { await queryClient.invalidateQueries() }
export async function upload(file:File,purpose:'private'|'achievement_photo'='private') {
  let body:Blob=file
  if(file.size>10*1024*1024) throw new Error('This file is too large for local compression.')
  if(purpose==='achievement_photo' || (['image/png','image/jpeg','image/webp'].includes(file.type) && file.size>768*1024)) {
    const bitmap=await createImageBitmap(file)
    try {
      const canvas=document.createElement('canvas')
      const scale=Math.min(1,1280/Math.max(bitmap.width,bitmap.height))
      canvas.width=Math.max(1,Math.floor(bitmap.width*scale))
      canvas.height=Math.max(1,Math.floor(bitmap.height*scale))
      canvas.getContext('2d')?.drawImage(bitmap,0,0,canvas.width,canvas.height)
      body=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error('Image compression failed')),'image/webp',0.8))
    } finally { bitmap.close() }
  }
  if(purpose==='achievement_photo'&&body.type!=='image/webp') throw new Error('This browser cannot prepare a WebP photo. Use a recent Chrome or Edge browser.')
  if(body.size>1024*1024) throw new Error('This file exceeds 1 MiB. Compress it before uploading.')
  return api<{id:string;name:string}>('/files','POST',body,{'Content-Type':body.type,'X-File-Name':encodeURIComponent(file.name),'X-File-Purpose':purpose})
}
