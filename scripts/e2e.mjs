import { mkdtempSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'

const state=mkdtempSync(resolve(tmpdir(),'academy-e2e-'))
const env={...process.env,ACADEMY_TEST_STATE:state,WRANGLER_SEND_METRICS:'false'}
try {
  for(const command of [
    ['node_modules/wrangler/bin/wrangler.js','d1','migrations','apply','DB','--local','--persist-to',state],
    ['node_modules/@playwright/test/cli.js','test',...process.argv.slice(2)],
  ]) {
    const result=spawnSync(process.execPath,command,{stdio:'inherit',env})
    if(result.error) throw result.error
    if(result.status!==0) {process.exitCode=result.status??1;break}
  }
} finally { rmSync(state,{recursive:true,force:true}) }
