import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

const [apk,outputDir='./public/downloads']=process.argv.slice(2)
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
if(!manifest.includes('https://'+host+'/manifest.webmanifest')||!/android:autoVerify\([^)]*\)=true/u.test(manifest)) {
  throw new Error('Expected the Academy production manifest and verified Android App Links.')
}
const certificateOutput=execFileSync('java',['-jar',join(dir,'lib','apksigner.jar'),'verify','--verbose','--print-certs',resolve(apk)],{encoding:'utf8',windowsHide:true})
if(!/Verified using v[23] scheme[^\n]*: true/u.test(certificateOutput)) throw new Error('A modern APK signature is required')
const digests=[...certificateOutput.matchAll(/^Signer #\d+ certificate SHA-256 digest: ([\da-f]{64})$/gimu)]
if(digests.length!==1) throw new Error('Expected exactly one signer')
const certificate=digests[0][1].toUpperCase().match(/.{2}/gu).join(':')
const bytes=await readFile(apk)
if(bytes.length>25*1024*1024) throw new Error('APK is larger than the Worker asset limit')
const metadata={packageId:identity[1],version:identity[3],versionCode:Number(identity[2]),
  sha256:createHash('sha256').update(bytes).digest('hex'),certificate,size:bytes.length}
await mkdir(outputDir,{recursive:true})
await copyFile(apk,join(outputDir,'academy.apk'))
await writeFile(join(outputDir,'academy-release.json'),JSON.stringify(metadata,null,2)+'\n')
const statements=[{relation:['delegate_permission/common.handle_all_urls'],target:{namespace:'android_app',package_name:metadata.packageId,
  sha256_cert_fingerprints:[certificate]}}]
console.log(JSON.stringify({sha256:metadata.sha256,assetLinks:statements},null,2))
