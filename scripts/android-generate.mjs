import { createRequire } from 'node:module'
import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'

const [toolsPath, outputPath, channel='release', versionCode='1', versionName='1.0.0']=process.argv.slice(2)
if(!toolsPath||!outputPath||!['release','pilot','play'].includes(channel)||!/^([1-9]\d{0,8})$/u.test(versionCode)||
   !/^\d+\.\d+\.\d+$/u.test(versionName)) {
  throw new Error('Usage: node scripts/android-generate.mjs <Bubblewrap tools folder> <empty build folder> [release|pilot|play] [version code] [version name]')
}
const root=new URL('../',import.meta.url)
const require=createRequire(join(resolve(toolsPath),'package.json'))
const {TwaManifest,TwaGenerator,fetchUtils,ConsoleLog}=require('@bubblewrap/core')
fetchUtils.fetch=async url=>{
  if(typeof url!=='string'||!url.startsWith('data:image/png;base64,')) throw new Error('Use a bundled Academy icon')
  return new Response(Buffer.from(url.slice('data:image/png;base64,'.length),'base64'),{headers:{'Content-Type':'image/png'}})
}
const config=JSON.parse(await readFile(new URL('android/twa-manifest.json',root),'utf8'))
const origin='https://'+config.host
if(channel==='pilot') {
  config.packageId+='.pilot'
  config.launcherName+=' Pilot'
}
async function icon(filename) {
  return 'data:image/png;base64,'+(await readFile(new URL('public/icons/'+filename,root))).toString('base64')
}
const project=new TwaManifest({...config,appVersionCode:Number(versionCode),appVersion:versionName,
  iconUrl:await icon('512.png'),maskableIconUrl:await icon('maskable.png'),monochromeIconUrl:await icon('notification-badge.png'),
})
const out=resolve(outputPath)
await mkdir(out,{recursive:true})
if((await readdir(out)).length) throw new Error('Use an empty build directory')
await new TwaGenerator().createTwaProject(out,project,new ConsoleLog('academy-twa'))
async function patch(filename,transform) {
  const path=join(out,filename)
  const old=await readFile(path,'utf8')
  const next=transform(old)
  if(next===old) throw new Error('Bubblewrap template changed: '+filename)
  await writeFile(path,next)
}
const main='app/src/main/'
await patch(main+'java/'+config.packageId.replaceAll('.','/')+'/LauncherActivity.java',source=>source.replace('return uri;',`
        final Uri home = Uri.parse("${origin}/portal");
        if (uri == null || !"https".equals(uri.getScheme()) || !"${config.host}".equals(uri.getHost())
                || (uri.getPort() != -1 && uri.getPort() != 443) || uri.getEncodedUserInfo() != null) {
            return home;
        }
        final String path = uri.getEncodedPath();
        if (path == null || !(path.equals("/activate") || path.equals("/portal")
                || path.equals("/open-update") || path.startsWith("/portal/"))) {
            return home;
        }
        return uri;`))
await patch(main+'AndroidManifest.xml',source=>source.replace('android:allowBackup="true"','android:allowBackup="false"')
  .replace(/android:host="@string\/hostName"\s*\/>/u,
    'android:host="@string/hostName" android:path="/activate" />\n                <data android:path="/open-update" />\n                <data android:path="/portal" />\n                <data android:pathPrefix="/portal/" />')
  .replace(/\s*<activity android:name="com\.google\.androidbrowserhelper\.trusted\.WebViewFallbackActivity"[^>]*\/>/u,'')
  .replace('<meta-data\n            android:name="asset_statements"',`<meta-data android:name="web_manifest_url" android:value="${origin}/manifest.webmanifest" />\n        <meta-data\n            android:name="asset_statements"`))
await patch('build.gradle',source=>source.replaceAll('jcenter()', 'mavenCentral()'))
await patch('gradle/wrapper/gradle-wrapper.properties',source=>source.replace(
  /^(distributionUrl=[^\r\n]*gradle-8\.11\.1-bin\.zip)$/mu,
  '$1\ndistributionSha256Sum=f397b287023acdba1e9f6fc5ea72d22dd63669d59ed4a289a29b1a76eee151c6'))
if(channel!=='play') {
  const java=main+'java/'+config.packageId.replaceAll('.','/')+'/'
  const original=await readFile(join(out,java+'LauncherActivity.java'),'utf8')
  await writeFile(join(out,java+'TwaActivity.java'),original.replace('public class LauncherActivity','public class TwaActivity')
    .replace('super.onCreate(savedInstanceState);','super.onCreate(savedInstanceState);\n        UpdateMonitor.bind(this);')
    .replace('    @Override\n    protected Uri getLaunchingUrl()',`    @Override
    protected void onResume() {
        super.onResume();
        UpdateJobs.check(this, false);
    }

    @Override
    protected androidx.browser.customtabs.CustomTabsCallback getCustomTabsCallback() {
        return new com.google.androidbrowserhelper.trusted.QualityEnforcer() {
            @Override
            public void onNavigationEvent(int event, android.os.Bundle extras) {
                super.onNavigationEvent(event, extras);
                if (event == TAB_SHOWN) UpdateJobs.check(TwaActivity.this, false);
            }
        };
    }

    @Override
    protected Uri getLaunchingUrl()`))
  const native=new URL('android/native/',root)
  for(const file of await readdir(native)) {
    if(!file.endsWith('.java')) continue
    const source=await readFile(new URL(file,native),'utf8')
    await writeFile(join(out,java+file),source.replaceAll('__ACADEMY_PACKAGE__',config.packageId))
  }
  await writeFile(join(out,java+'BuildIdentity.java'),`package ${config.packageId};
final class BuildIdentity {
    static final String ORIGIN = "${origin}";
    static final String PACKAGE_ID = "${config.packageId}";
    static final String UPDATE_ACTION = "${config.packageId}.APPLICATION_UPDATES";
}`)
  await patch(main+'AndroidManifest.xml',source=>source.replace('<application',`<uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />
    <application`).replace(/(<activity android:name=")LauncherActivity"([\s\S]*?)(<intent-filter>[\s\S]*?)(<\/activity>)/u,
      (_match,open,attributes,filters,close)=>`${open}TwaActivity"${attributes.replace('android:exported="true"','android:exported="false"')}${close}
        <activity android:name="LauncherActivity" android:theme="@android:style/Theme.Material.Light.NoActionBar"
            android:label="@string/launcherName" android:exported="true">
            <meta-data android:name="android.app.shortcuts" android:resource="@xml/shortcuts" />
            ${filters}
        </activity>
        <activity android:name="UpdateActivity" android:theme="@android:style/Theme.Material.Light.NoActionBar"
            android:label="@string/update_title" android:exported="false" />
        <service android:name="UpdateJobs" android:permission="android.permission.BIND_JOB_SERVICE" android:exported="true" />`))
  await patch(main+'res/xml/filepaths.xml',source=>source.replace('</paths>','    <cache-path name="academy_updates" path="academy-updates/" />\n</paths>'))
  await patch(main+'res/xml/shortcuts.xml',()=>`<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
  <shortcut android:shortcutId="academy_updates" android:enabled="true" android:icon="@mipmap/ic_launcher"
      android:shortcutShortLabel="@string/update_title">
    <intent android:action="${config.packageId}.APPLICATION_UPDATES" android:targetPackage="${config.packageId}"
        android:targetClass="${config.packageId}.LauncherActivity" />
  </shortcut>
</shortcuts>\n`)
  const strings=JSON.parse(await readFile(new URL('android/update-strings.json',root),'utf8'))
  for(const [index,directory] of ['values','values-ur','values-b+ur+Latn'].entries()) {
    const path=join(out,main,'res',directory)
    await mkdir(path,{recursive:true})
    const xml=value=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll("'",String.fromCharCode(92)+"'")
    await writeFile(join(path,'academy_updates.xml'),'<resources>\n'+Object.entries(strings).map(([key,values])=>
      '  <string name="'+key+'">'+xml(values[index])+'</string>').join('\n')+'\n</resources>\n')
  }
}
console.log('Generated Android project for '+config.packageId)
