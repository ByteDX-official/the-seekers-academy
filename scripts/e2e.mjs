import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'

const state=mkdtempSync(resolve(tmpdir(),'academy-e2e-'))
const env={...process.env,ACADEMY_TEST_STATE:state,WRANGLER_SEND_METRICS:'false'}
try {
  const config=JSON.parse(readFileSync('wrangler.jsonc','utf8'))
  if(config.vars.APP_ENV!=='development' || config.vars.APP_ORIGIN!=='http://localhost:5173'
    || config.d1_databases.some(binding=>binding.remote || binding.database_id!=='00000000-0000-0000-0000-000000000000')) {
    throw new Error('Browser tests require the checked-in local configuration.')
  }
  config.main=resolve('dist/the_seekers_academy/index.js')
  config.assets.directory=resolve('dist/client')
  config.no_bundle=true
  config.rules=[{type:'ESModule',globs:['**/*.js']}]
  const privateBank=env.ACADEMY_PRIVATE_MATH_BANK
  const languageBanks=env.ACADEMY_LANGUAGE_REVIEW_DIR
  if(privateBank||languageBanks){
    function outsideRepo(path){
      const location=relative(process.cwd(),realpathSync(path))
      return location==='..'||location.startsWith('..'+sep)||isAbsolute(location)
    }
    if(privateBank&&!outsideRepo(privateBank)||languageBanks&&!outsideRepo(languageBanks)||
      !env.ACADEMY_ASSESSMENT_ARTIFACTS||!outsideRepo(env.ACADEMY_ASSESSMENT_ARTIFACTS)||
      env.ACADEMY_PRIVATE_MATH_ARCHIVE&&!outsideRepo(env.ACADEMY_PRIVATE_MATH_ARCHIVE)) {
      throw new Error('Private assessment inputs and outputs must exist outside the repository.')
    }
  }
  writeFileSync(join(state,'wrangler.json'),JSON.stringify(config))
  writeFileSync(join(state,'.dev.vars'),'APP_ENV=development\nAPP_ORIGIN=http://localhost:5173\nPUSH_ENABLED=false\nOWNER_SETUP_TOKEN='+
    randomBytes(32).toString('base64url')+'\n'+(privateBank||languageBanks?'PRIVATE_MATH_REVIEW=true\n':''),{mode:0o600})
  for(const command of [
    ['node_modules/wrangler/bin/wrangler.js','d1','migrations','apply','DB','--local','--persist-to',state],
    ['node_modules/@playwright/test/cli.js','test',...process.argv.slice(2)],
  ]) {
    const result=spawnSync(process.execPath,command,{stdio:'inherit',env})
    if(result.error) throw result.error
    if(result.status!==0) {process.exitCode=result.status??1;break}
  }
} finally { rmSync(state,{recursive:true,force:true}) }
