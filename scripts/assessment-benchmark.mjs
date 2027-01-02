import { createHash, randomBytes } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { registerHooks } from 'node:module'
import { DatabaseSync } from 'node:sqlite'
import { convertV4MiniflareOptions, Miniflare } from 'miniflare'

const config=JSON.parse(readFileSync('wrangler.jsonc','utf8'))
const worker=resolve(process.argv[2]??'dist/the_seekers_academy/index.js')
const rounds=Number(process.argv[3]??60)
if(!Number.isSafeInteger(rounds)||rounds<1||rounds>94) throw new Error('Use 1–94 warm samples per route.')
const origin='http://localhost:5173'
const schema=new DatabaseSync(':memory:')
for(const file of readdirSync('migrations').filter(file=>file.endsWith('.sql')).sort()) {
  schema.exec(readFileSync('migrations/'+file,'utf8'))
}
const commands=schema.prepare("SELECT sql FROM sqlite_schema WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY rowid").all()
schema.close()

// One local runtime, one fictional owner, no configured production bindings.
const mf=new Miniflare(convertV4MiniflareOptions({modules:[{type:'ESModule',path:resolve('assessment-benchmark-worker.mjs'),contents:readFileSync(worker,'utf8')}],compatibilityDate:config.compatibility_date,
  bindings:{APP_ENV:'development',APP_ORIGIN:origin,PUSH_ENABLED:'false'},
  d1Databases:['DB']}))
const cookie=randomBytes(32).toString('base64url')
const hash=createHash('sha256').update(cookie).digest('base64url')
const path='/api/owner/assessment/'
const localHeaders={'Content-Type':'application/json','Origin':origin,'Cookie':'academy-local='+cookie}
const tickRate=process.platform==='linux'?Number(execFileSync('getconf',['CLK_TCK'],{encoding:'utf8'})):null
function workerdTicks() {
  if(!tickRate) return null
  try {
    const processes=execFileSync('ps',['-eo','pid=,ppid=,comm='],{encoding:'utf8'}).trim().split('\n')
      .map(line=>line.trim().split(/\s+/u))
    const descendants=new Set([String(process.pid)])
    let size=0
    while(size!==descendants.size) {
      size=descendants.size
      for(const [pid,parent] of processes) if(descendants.has(parent)) descendants.add(pid)
    }
    let sum=0
    for(const [pid,,name] of processes) {
      if(!descendants.has(pid)||!name.startsWith('workerd')) continue
      const stat=readFileSync('/proc/'+pid+'/stat','utf8').split(') ').at(-1).split(' ')
      sum+=Number(stat[11])+Number(stat[12])
    }
    return sum||null
  } catch {return null}
}
async function request(endpoint,data,expected,authenticated=true) {
  const start=performance.now()
  const response=await mf.dispatchFetch(origin+endpoint,{method:data?'POST':'GET',
    headers:authenticated?localHeaders:{'Content-Type':'application/json','Origin':origin},
    body:data?JSON.stringify(data):undefined})
  const body=await response.text()
  const elapsed=performance.now()-start
  if(!(Array.isArray(expected)?expected:[expected]).includes(response.status)) throw new Error(endpoint+' '+response.status+' '+body.slice(0,250))
  if(!response.headers.get('cache-control')?.includes('no-store')) throw new Error('Missing assessment privacy header')
  return {elapsed,status:response.status,bytes:Buffer.byteLength(body),body:JSON.parse(body)}
}
const round=value=>Math.round(value*100)/100
function describe(samples,before,after) {
  const sorted=samples.map(row=>row.elapsed).sort((a,b)=>a-b)
  return {count:sorted.length,p50Ms:round(sorted[Math.floor(sorted.length*.5)]),p95Ms:round(sorted[Math.ceil(sorted.length*.95)-1]),
    workerdCpuMeanMs:before===null||after===null?null:round((after-before)*1000/tickRate/sorted.length),
    responseBytes:samples.at(-1).bytes}
}

try {
  const db=await mf.getD1Database('DB')
  for(const {sql} of commands) await db.prepare(sql).run()
  const now=Date.now()
  await db.batch([
    db.prepare("INSERT INTO classes(id,name) VALUES('grade-10','Class 10')"),
    db.prepare("INSERT INTO users(id,role,name,language,created_at) VALUES('benchmark-owner','owner','Fictional Owner','en',0)"),
    db.prepare("INSERT INTO subjects(id,class_id,name) VALUES('benchmark-math','grade-10','Mathematics')"),
    db.prepare("INSERT INTO device_sessions(id,digest,user_id,label,created_at,seen_at,idle_until,expires_at) VALUES('bench-session',?,'benchmark-owner','Local workerd benchmark',?,?,?,?)")
      .bind(hash,now,now,now+604800000,now+2592000000),
  ])
  // Take the request shape from the running Worker so baseline and optimized bundles both work.
  const catalogue=await request(path+'catalogue',undefined,200)
  const board=catalogue.body.patterns.find(row=>row.id==='pectaa-1266-maths-board-em')
  const book=catalogue.body.catalogues.find(row=>row.id===board.value.official.scope.catalogue)
  const scope=board.value.official.scope
  const data={meta:{title:'Fictional benchmark',classId:'grade-10',subjectId:'benchmark-math',showStudentFields:true,instructions:''},
    patternId:board.id,request:{scope,coverage:book.chapters.map(chapter=>({chapter:chapter.id})),pattern:board.value,seed:'local-free-plan'}}
  let first=await request(path+'generate',data,[201,422])
  let corpus='legacy local benchmark bank'
  if(first.status===422) {
    if(!first.body.error?.message?.includes('No approved textbook questions')) throw Error('Unexpected Mathematics generation failure')
    registerHooks({resolve(specifier,context,next){
      return next(specifier.startsWith('.')&&!/\.[a-z]+$/u.test(specifier)?specifier+'.ts':specifier,context)
    }})
    const {mathFormattingFixtures}=await import('../tests/math-textbook-fixtures.ts')
    const fixtures=mathFormattingFixtures()
    for(let start=0;start<fixtures.length;start+=30) {
      await request(path+'import',{apply:true,data:{schemaVersion:1,questions:fixtures.slice(start,start+30)}},200)
    }
    corpus='fictional formatting fixtures in isolated local D1'
    first=await request(path+'generate',data,201)
  }
  if(first.body.snapshot.generated.total!==75) throw new Error('Incorrect board total')
  await request(path+'generate',data,401,false)
  for(let i=0;i<4;i++) await request(path+'generate',data,201)
  const start=workerdTicks()
  const results=[]
  for(let i=0;i<rounds;i++) results.push(await request(path+'generate',{...data,request:{...data.request,seed:'board-'+i}},201))
  const stop=workerdTicks()
  const counts=await db.prepare("SELECT count(*) AS papers FROM assessment_papers").first()
  if(counts.papers!==rounds+5) throw new Error('Authorization or draft persistence regression')
  const authStart=workerdTicks(),auth=[]
  for(let i=0;i<rounds;i++) auth.push(await request('/api/auth/session',undefined,200))
  const authStop=workerdTicks()
  console.log(JSON.stringify({runtime:'Local Miniflare workerd, private in-memory D1',rounds,corpus,
    firstAuthenticatedRequestMs:round(catalogue.elapsed),firstGenerationMs:round(first.elapsed),
    warmBoard:describe(results,start,stop),warmSession:describe(auth,authStart,authStop)},null,2))
} finally {await mf.dispose()}
