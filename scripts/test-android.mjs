import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const temp=await mkdtemp(join(tmpdir(),'academy-android-test-'))
try {
  const ext=process.platform==='win32'?'.exe':''
  const tool=name=>process.env.JAVA_HOME?join(process.env.JAVA_HOME,'bin',name+ext):name
  const templates=['UpdatePolicy.java','UpdateTransfer.java']
  for(const file of templates) {
    const source=await readFile(new URL('../android/native/'+file,import.meta.url),'utf8')
    await writeFile(join(temp,file),source.replace('__ACADEMY_PACKAGE__','academy.tests'))
  }
  execFileSync(tool('javac'),['-d',temp,...templates.map(file=>join(temp,file)),'tests/android/UpdatePolicyTest.java'],{stdio:'inherit'})
  execFileSync(tool('java'),['-cp',temp,'academy.tests.UpdatePolicyTest'],{stdio:'inherit'})
} finally { await rm(temp,{recursive:true,force:true}) }
