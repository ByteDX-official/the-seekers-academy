import { QueryClient, useQuery } from '@tanstack/react-query'
import type { Account } from '../shared/domain'

export class ApiError extends Error {
  constructor(readonly status:number,message:string){super(message)}
}
export async function api<T = {ok:boolean}>(path:string,method='GET',payload?:unknown,headers?:HeadersInit) {
  const response=await fetch('/api'+path,{
    method,credentials:'same-origin',cache:'no-store',
    headers:headers??(payload!==undefined?{'Content-Type':'application/json'}:undefined),
    body:payload instanceof Blob?payload:payload===undefined?undefined:JSON.stringify(payload),
  })
  const data=await response.json().catch(()=>null) as {error?:{message?:string}} | null
  if(!response.ok) throw new ApiError(response.status,data?.error?.message??'The request could not be completed')
  return data as T
}
export const queryClient=new QueryClient({defaultOptions:{queries:{retry:false,staleTime:12_000,refetchOnReconnect:true}}})
export function useApi<T>(path:string,enabled=true) {
  return useQuery({queryKey:[path],queryFn:()=>api<T>(path),enabled})
}
export const useAccount=()=>useApi<{user:Account|null;needsSetup:boolean}>('/auth/session')
export async function invalidate() { await queryClient.invalidateQueries() }
export async function upload(file:File) {
  let body:Blob=file
  if(file.type.startsWith('image/') && file.size>768*1024) {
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
  if(body.size>1024*1024) throw new Error('This file exceeds 1 MiB. Compress it before uploading.')
  return api<{id:string;name:string}>('/files','POST',body,{'Content-Type':body.type,'X-File-Name':encodeURIComponent(file.name)})
}
