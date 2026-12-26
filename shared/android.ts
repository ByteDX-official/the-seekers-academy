export const academyOrigin='https://the-seekers-academy.bytedx-official.workers.dev'
export const academyPackage='pk.bytedx.seekersacademy'
export const apkPath='/downloads/academy.apk'
export const releaseDescriptor='/downloads/academy-release.json'
export const assetLinksPath='/.well-known/assetlinks.json'

export type AndroidRelease={packageId:string;version:string;versionCode:number;sha256:string;certificate:string;size:number}
export function validAndroidRelease(value:unknown):value is AndroidRelease {
  if(!value||typeof value!=='object') return false
  const release=value as AndroidRelease
  return release.packageId===academyPackage&&typeof release.version==='string'&&/^\d+\.\d+\.\d+$/u.test(release.version)&&
    Number.isSafeInteger(release.versionCode)&&release.versionCode>0&&typeof release.sha256==='string'&&/^[a-f\d]{64}$/u.test(release.sha256)&&
    typeof release.certificate==='string'&&/^(?:[\dA-F]{2}:){31}[\dA-F]{2}$/u.test(release.certificate)&&
    Number.isSafeInteger(release.size)&&release.size>0&&release.size<=25*1024*1024
}
export function assetStatements(release:AndroidRelease) {
  return [{relation:['delegate_permission/common.handle_all_urls'],
    target:{namespace:'android_app',package_name:release.packageId,sha256_cert_fingerprints:[release.certificate]}}]
}
