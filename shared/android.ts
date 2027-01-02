export const academyOrigin='https://the-seekers-academy.bytedx-official.workers.dev'
export const academyPackage='pk.bytedx.seekersacademy'
export const apkPath='/downloads/academy.apk'
export const releaseDescriptor='/downloads/academy-release.json'
export const assetLinksPath='/.well-known/assetlinks.json'
export const androidReleasePath='/api/public/android-release'
export const apkSizeLimit=25*1024*1024

export type ReleasePolicy={minimumVersionCode:number;channel:'direct';publishedAt:string;notes:string;policy:'optional'|'mandatory';available:true}
export type AndroidRelease={packageId:string;version:string;versionCode:number;sha256:string;certificate:string;size:number}&ReleasePolicy
export type PublicAndroidRelease=AndroidRelease&{path:typeof apkPath;verified:true}
const versionCode=(value:unknown):value is number=>typeof value==='number'&&Number.isInteger(value)&&value>0&&value<=999_999_999

export function validReleasePolicy(value:unknown,latest:number):value is ReleasePolicy {
  if(!value||typeof value!=='object') return false
  const rules=value as ReleasePolicy
  return rules.channel==='direct'&&rules.available===true&&versionCode(rules.minimumVersionCode)&&rules.minimumVersionCode<=latest&&
    (rules.policy==='optional'?rules.minimumVersionCode===1:rules.policy==='mandatory'&&rules.minimumVersionCode>1)&&
    typeof rules.publishedAt==='string'&&/^\d{4}-\d{2}-\d{2}$/u.test(rules.publishedAt)&&
    Number.isFinite(Date.parse(rules.publishedAt))&&new Date(rules.publishedAt).toISOString().slice(0,10)===rules.publishedAt&&
    typeof rules.notes==='string'&&rules.notes.length<=2000
}

export function validAndroidRelease(value:unknown):value is AndroidRelease {
  if(!value||typeof value!=='object') return false
  const release=value as AndroidRelease
  return release.packageId===academyPackage&&typeof release.version==='string'&&/^\d{1,6}\.\d{1,6}\.\d{1,6}$/u.test(release.version)&&
    versionCode(release.versionCode)&&typeof release.sha256==='string'&&/^[a-f\d]{64}$/u.test(release.sha256)&&
    typeof release.certificate==='string'&&/^(?:[\dA-F]{2}:){31}[\dA-F]{2}$/u.test(release.certificate)&&
    Number.isSafeInteger(release.size)&&release.size>0&&release.size<=apkSizeLimit&&validReleasePolicy(release,release.versionCode)
}

export function publicAndroidRelease(release:AndroidRelease):PublicAndroidRelease {
  const {packageId,version,versionCode,sha256,certificate,size,minimumVersionCode,channel,publishedAt,notes,policy,available}=release
  return {packageId,version,versionCode,sha256,certificate,size,minimumVersionCode,channel,publishedAt,notes,policy,available,path:apkPath,verified:true}
}
export function assetStatements(release:Pick<AndroidRelease,'packageId'|'certificate'>) {
  return [{relation:['delegate_permission/common.handle_all_urls'],
    target:{namespace:'android_app',package_name:release.packageId,sha256_cert_fingerprints:[release.certificate]}}]
}
