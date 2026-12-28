import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { assetStatements, apkSizeLimit, validAndroidRelease } from '../shared/android.ts'

const [apk,outputDir='./public/downloads',policyPath,previousPath]=process.argv.slice(2)
const sdk=process.env.ANDROID_HOME||process.env.ANDROID_SDK_ROOT
if(!apk||!sdk) throw new Error('Usage: set ANDROID_HOME then run node scripts/android-stage.mjs <signed production APK> [staging folder]')
const dir=join(sdk,'build-tools','36.0.0')
const win=process.platform==='win32'
const run=(name,args)=>execFileSync(join(dir,name+(win?'.exe':'')),args,{encoding:'utf8',windowsHide:true})
const {packageId,host}=JSON.parse(await readFile(new URL('../android/twa-manifest.json',import.meta.url),'utf8'))
const info=run('aapt2',['dump','badging',resolve(apk)])
const identity=/^package: name='([a-zA-Z0-9_.]+)' versionCode='(\d+)' versionName='(\d+\.\d+\.\d+)'/mu.exec(info)
if(identity?.[1]!==packageId||!info.includes("launchable-activity: name='"+packageId+".LauncherActivity'")) {
  throw new Error('Use the signed Academy release package. Pilot packages cannot be published.')
}
const manifest=run('aapt2',['dump','xmltree','--file','AndroidManifest.xml',resolve(apk)])
if(!manifest.includes('https://'+host+'/manifest.webmanifest')||!/android:autoVerify\([^)]*\)=true/u.test(manifest)||!manifest.includes('android.permission.REQUEST_INSTALL_PACKAGES')||!manifest.includes('UpdateJobs')) {
  throw new Error('Expected the direct Academy package with the production manifest, App Links and update services.')
}
const certificateOutput=execFileSync('java',['-jar',join(dir,'lib','apksigner.jar'),'verify','--verbose','--print-certs',resolve(apk)],{encoding:'utf8',windowsHide:true})
if(!/Verified using v[23] scheme[^\n]*: true/u.test(certificateOutput)) throw new Error('A modern APK signature is required')
const digests=[...certificateOutput.matchAll(/^Signer #\d+ certificate SHA-256 digest: ([\da-f]{64})$/gimu)]
if(digests.length!==1) throw new Error('Expected exactly one signer')
const certificate=digests[0][1].toUpperCase().match(/.{2}/gu).join(':')
const bytes=await readFile(apk)
if(bytes.length>apkSizeLimit) throw new Error('APK is larger than the Worker asset limit')
const metadata={packageId:identity[1],version:identity[3],versionCode:Number(identity[2]),
  sha256:createHash('sha256').update(bytes).digest('hex'),certificate,size:bytes.length,
  channel:'direct',available:true,minimumVersionCode:1,policy:'optional',publishedAt:new Date().toISOString().slice(0,10),notes:'',
}
const readJson=async file=>JSON.parse((await readFile(file,'utf8')).replace(/^\uFEFF/u,''))
const reuse=policyPath==='--reuse'
if(policyPath&&!reuse) {
  const {minimumVersionCode,policy,publishedAt,notes}=await readJson(policyPath)
  Object.assign(metadata,{minimumVersionCode,policy,publishedAt,notes})
}
if(reuse) {
  if(!previousPath) throw new Error('Supply the saved release descriptor when reusing the APK')
  const approved=await readJson(previousPath)
  if(!validAndroidRelease(approved)||['version','versionCode','sha256','certificate','size'].some(key=>approved[key]!==metadata[key])) {
    throw new Error('The saved release descriptor differs from the verified signed package')
  }
  const {minimumVersionCode,policy,publishedAt,notes}=approved
  Object.assign(metadata,{minimumVersionCode,policy,publishedAt,notes})
} else if(previousPath) {
  const previous=await readJson(previousPath)
  if(!validAndroidRelease(previous)||previous.certificate!==metadata.certificate) throw new Error('The signing identity differs from the previous official release')
  if(previous.versionCode>=metadata.versionCode) throw new Error('Increase the version code for a new APK release')
} else if(metadata.versionCode!==1||metadata.policy!=='optional') {
  throw new Error('Supply the last verified release descriptor for later APK versions')
}
if(!validAndroidRelease(metadata)) throw new Error('Invalid release policy or signed APK metadata')
await mkdir(outputDir,{recursive:true})
const apkStage=join(outputDir,'academy.apk.next')
const descStage=join(outputDir,'academy-release.json.next')
await writeFile(apkStage,bytes)
await writeFile(descStage,JSON.stringify(metadata,null,2)+'\n')
await rename(apkStage,join(outputDir,'academy.apk'))
await rename(descStage,join(outputDir,'academy-release.json'))
console.log(JSON.stringify({sha256:metadata.sha256,assetLinks:assetStatements(metadata)},null,2))
