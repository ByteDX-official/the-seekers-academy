import { academyOrigin, apkPath, assetLinksPath, assetStatements, publicAndroidRelease, releaseDescriptor, validAndroidRelease } from '../shared/android'

const publicHeaders={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}
function json(data:unknown,status=200) {
  return Response.json(data,{status,headers:publicHeaders})
}
export async function androidResponse(request:Request,assets:Fetcher|undefined,origin:string) {
  const {pathname}=new URL(request.url)
  if(!['/api/public/android-release',assetLinksPath,apkPath,releaseDescriptor].includes(pathname)) return null
  if(request.method!=='GET'&&request.method!=='HEAD') return json({error:'Method not allowed'},405)
  const missing=()=>pathname==='/api/public/android-release'?json({release:null}):json({error:'Android release unavailable'},404)
  if(!assets||pathname===releaseDescriptor||origin!==academyOrigin) return missing()
  const get=(path:string,method='GET')=>assets.fetch(new Request(new URL(path,request.url),{method}))
  const descriptor=await get(releaseDescriptor)
  if(descriptor.status!==200||!descriptor.headers.get('Content-Type')?.includes('application/json')) return missing()
  const release:unknown=await descriptor.text().then(body=>JSON.parse(body.replace(/^\uFEFF/u,''))).catch(()=>null)
  if(!validAndroidRelease(release)) return missing()
  const apk=await get(apkPath,pathname===apkPath?request.method:'HEAD')
  const size=apk.headers.get('Content-Length')
  if(apk.status!==200||!(/^(application\/(?:vnd\.android\.package-archive|octet-stream))(?:;|$)/u.test(apk.headers.get('Content-Type')??'')) ||
    (size!==null&&Number(size)!==release.size)) {
    await apk.body?.cancel()
    return missing()
  }
  if(pathname===assetLinksPath) return json(assetStatements(release))
  if(pathname===apkPath) return new Response(apk.body,{headers:{...publicHeaders,'Content-Type':'application/vnd.android.package-archive',
    'Content-Length':String(release.size),'Content-Disposition':'attachment; filename="seekers-academy.apk"'}})
  return json({release:publicAndroidRelease(release)})
}
