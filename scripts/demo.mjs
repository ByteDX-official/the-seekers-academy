import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readVars } from './config.mjs'
const config=JSON.parse(readFileSync('wrangler.jsonc','utf8'))
const vars=readVars(process.env.ACADEMY_TEST_STATE?join(process.env.ACADEMY_TEST_STATE,'.dev.vars'):'.dev.vars')
if(vars.APP_ENV!=='development'||vars.APP_ORIGIN!=='http://localhost:5173'||config.vars.APP_ENV!=='development') throw new Error('Demo seeding requires the local development configuration')
const persist=process.env.ACADEMY_TEST_STATE??'.wrangler/state'
function wrangler(...args) {
  const result=spawnSync(process.execPath,['node_modules/wrangler/bin/wrangler.js','d1','execute','DB','--local','--persist-to',persist,...args],{
    encoding:'utf8',env:{...process.env,WRANGLER_SEND_METRICS:'false'},
  })
  if(result.status!==0) throw new Error(result.stderr||'Local D1 seed command failed')
  return result.stdout
}
const existing=wrangler('--json','--command',"SELECT (SELECT COUNT(*) FROM users WHERE role='owner') owners,(SELECT COUNT(*) FROM students WHERE id NOT LIKE 'demo-%') existing")
const start=existing.indexOf('[')
const end=existing.lastIndexOf(']')
const result=JSON.parse(existing.slice(start,end+1))[0].results[0]
if(!result.owners) throw new Error('Set up the owner before loading the fictional records')
if(result.existing) throw new Error('Use an empty local database for the fictional demo')
const escape=value=>"'"+String(value).replaceAll("'","''")+"'"
const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Karachi',year:'numeric',month:'2-digit',day:'2-digit'}).format()
const date=offset=>new Date(Date.parse(day)+offset*86_400_000).toISOString().slice(0,10)
const now=Date.now()
const owner="(SELECT id FROM users WHERE role='owner')"
const statements=[
  "UPDATE academy_settings SET configured=1,introduction='Development demo · fictional records for local evaluation.',working_days='[0,1,2,3,4,5,6]' WHERE id=1 AND configured=0",
  "UPDATE classes SET listed=1 WHERE id IN ('grade-8','grade-9','grade-10')",
  "INSERT OR IGNORE INTO families VALUES('demo-family-1','Awan family'),('demo-family-2','Khan family'),('demo-family-3','Malik family')",
  "INSERT OR IGNORE INTO subjects VALUES('demo-math','grade-10','Mathematics',2),('demo-eng','grade-10','English',1),('demo-phys','grade-9','Physics',1),('demo-urdu','grade-8','Urdu',1)",
  "INSERT OR IGNORE INTO curriculum_versions VALUES('demo-math-v1','demo-math','Demo curriculum')",
  "INSERT OR IGNORE INTO curriculum_units VALUES('demo-unit-1','demo-math-v1','Quadratic equations',2),('demo-unit-2','demo-math-v1','Geometry',1)",
  "INSERT OR IGNORE INTO users(id,role,name,language,created_at) VALUES "+[
    "('demo-guardian-1','parent','Hira Awan','ur',"+now+")","('demo-guardian-2','parent','Bilal Awan','ur',"+now+")","('demo-guardian-3','parent','Areeba Khan','ur',"+now+")",
  ].join(','),
  "INSERT OR IGNORE INTO guardians(user_id,verified_at) VALUES "+[1,2,3].map(i=>"('demo-guardian-"+i+"',"+now+")").join(','),
  "INSERT OR IGNORE INTO attendance_sessions VALUES("+escape(day)+",'15:15','19:00','15:30')",
]
const people=[
  ['Amina Awan','grade-10',1,'present'],['Daniyal Awan','grade-8',1,'late'],['Mariam Khan','grade-9',2,'present'],
  ['Zain Khan','grade-10',2,'absent'],['Fatima Malik','grade-9',3,'present'],['Talha Malik','grade-8',3,''],
  ['Noor Khan','grade-8',2,'leave'],['Hassan Awan','grade-10',1,'present'],
]
for(const [index,[name,classId,family,status]] of people.entries()){
  const s='demo-s'+(index+1)
  const u=s+'-user'
  const enrollment=s+'-enrollment'
  const subject=classId==='grade-10'?'demo-math':classId==='grade-9'?'demo-phys':'demo-urdu'
  statements.push(
    "INSERT OR IGNORE INTO users(id,role,name,language,created_at) VALUES("+[escape(u),"'student'",escape(name),"'en'",now].join(',')+")",
    "INSERT OR IGNORE INTO students(id,user_id,family_id,reference,joined_on,baseline_on,status) VALUES("+[escape(s),escape(u),escape('demo-family-'+family),escape('DEMO-'+(index+1)),escape(date(-96-index)),escape(date(-45)),"'active'"].join(',')+")",
    "INSERT OR IGNORE INTO student_enrollments VALUES("+[escape(enrollment),escape(s),escape(classId),'NULL',escape(date(-96-index)),'NULL'].join(',')+")",
    "INSERT OR IGNORE INTO student_subjects VALUES("+[escape(s+'-subject'),escape(enrollment),escape(subject),subject==='demo-math'?"'demo-math-v1'":'NULL',2].join(',')+")",
    "INSERT OR IGNORE INTO syllabus_progress(student_subject_id,mode,percent,phase,baseline_on,updated_at) VALUES("+[escape(s+'-subject'),"'estimated'",index===0?84:62+index,"'coverage'",escape(date(-45)),now].join(',')+")",
    "INSERT OR IGNORE INTO fee_plans VALUES("+[escape(s),day.endsWith('-01')?1:Number(day.slice(-2)),10,600000,family===1?50000:0,escape(date(-30)),'NULL'].join(',')+")",
  )
  if(status) statements.push("INSERT OR IGNORE INTO attendance_records(day,student_id,status,arrival_at,marked_at,actor) VALUES("+
    [escape(day),escape(s),escape(status),['present','late'].includes(status)?now-(index+1)*370000:'NULL',now-(index+1)*370000,owner].join(',')+")")
  if(family===1||family===2) {
    const guardians=family===1?[1,2]:[3]
    for(const guardian of guardians) statements.push("INSERT OR IGNORE INTO guardian_student_links VALUES("+[escape('demo-guardian-'+guardian),escape(s),now].join(',')+")")
  }
  if(index<3) statements.push("INSERT OR IGNORE INTO fee_invoices(id,student_id,cycle_start,cycle_end,due_on,amount,discount) VALUES("+
    [escape('demo-inv-'+index),escape(s),escape(date(-14)),escape(date(15)),escape(date(-5)),550000,50000].join(',')+")")
}
statements.push(
  "INSERT OR IGNORE INTO student_subjects VALUES('demo-s1-eng','demo-s1-enrollment','demo-eng',NULL,1)",
  "INSERT OR IGNORE INTO syllabus_progress(student_subject_id,mode,percent,phase,baseline_on,updated_at) VALUES('demo-s1-eng','estimated',100,'revision',"+escape(date(-45))+","+now+")",
  "INSERT OR IGNORE INTO revision_events VALUES('demo-revision','demo-s1-eng','Practised past-paper comprehension questions.',"+escape(day)+")",
  "INSERT OR IGNORE INTO exams VALUES('demo-exam','grade-10','Mathematics practice examination',"+escape(date(7))+")",
  "INSERT OR IGNORE INTO physical_tests(id,subject_id,topic,day,total,published_at,actor) VALUES('demo-test','demo-math','Quadratic equations',"+escape(date(-2))+",30,"+now+","+owner+")",
  "INSERT OR IGNORE INTO test_results VALUES('demo-test','demo-s1','scored',25,'Show each step in your working.','scored',25,'Show each step in your working.')",
  "INSERT OR IGNORE INTO announcements(id,title,body,pinned,status,published_at) VALUES('demo-notice','Bring your revision notebook','Please bring your revision notebook to the next academy session.',1,'published',"+now+")",
  "INSERT OR IGNORE INTO announcement_targets VALUES('demo-notice','grade-10')",
)
const report=JSON.stringify({activities:[{id:'demo-learning',subject:'Mathematics',types:['Written practice','Revision'],topic:'Quadratic equations',remarks:'Practised three past-paper questions and reviewed factorisation.',attachment_id:null}],homework:[],coverage:null})
statements.push("INSERT OR IGNORE INTO daily_reports(student_id,day,version,digest,payload,published_at) VALUES('demo-s1',"+escape(day)+",1,'demo',"+escape(report)+","+now+")")
const folder=mkdtempSync(join(tmpdir(),'academy-demo-'))
try {
  const path=join(folder,'demo.sql')
  writeFileSync(path,statements.join(';\n')+';\n',{mode:0o600})
  wrangler('--file',path)
  console.log('Fictional demo records loaded into local D1. Create invitations from Students & families to use the example accounts.')
} finally { rmSync(folder,{recursive:true,force:true}) }
