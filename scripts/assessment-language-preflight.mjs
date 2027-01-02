import { createHash } from 'node:crypto'
import { createReadStream, readFileSync, realpathSync, writeSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

registerHooks({resolve(specifier,context,next){
  return next(specifier.startsWith('.')&&!/\.[a-z]+$/u.test(specifier)?specifier+'.ts':specifier,context)
}})
const {englishCatalogue,urduCatalogue,englishExcludedUnits,urduExcludedUnits,scope2027,languageSyllabus}=await import('../academic/pectaa-2027/textbooks.ts')
const {dataset}=await import('../shared/assessment/schema.ts')
const {eligibilityFor}=await import('../shared/assessment/engine.ts')
const {languageIndex,languageBundle,checkLanguageQuestions,planLanguageReconciliation}=await import('../shared/assessment/language-release.ts')
const {sourceNumber}=await import('../shared/assessment/source-location.ts')
const {canonicalSkill}=await import('../shared/assessment/categories.ts')

const checkout=fileURLToPath(new URL('../',import.meta.url))
class PreflightError extends Error {}
function privatePath(path) {
  const actual=realpathSync(path), location=relative(checkout,actual)
  if(location!=='..'&&!location.startsWith('..'+sep)&&!isAbsolute(location)) {
    throw new PreflightError('Use private inputs outside the Git checkout.')
  }
  return actual
}
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
async function sha256(path) {
  const hash=createHash('sha256')
  for await(const chunk of createReadStream(path)) hash.update(chunk)
  return hash.digest('hex')
}

function missingSerials(questions,skill,count) {
  const serials=new Set(questions.filter(item=>item.skills?.some(value=>canonicalSkill(item.type,value)===skill)).map(sourceNumber))
  return Array.from({length:count},(_,i)=>i+1).filter(number=>!serials.has(number))
}

async function main() {
  const [archiveArg,indexArg,databaseArg,...extra]=process.argv.slice(2)
  if(!archiveArg||!indexArg||!databaseArg||extra.length) {
    throw new PreflightError('Supply the private ZIP, reviewed-index.json and backup D1 SQLite file.')
  }
  const archive=privatePath(archiveArg),indexPath=privatePath(indexArg),dbPath=privatePath(databaseArg)
  const index=languageIndex.parse(JSON.parse(readFileSync(indexPath,'utf8')))
  if(await sha256(archive)!==index.archiveSha256.toLowerCase()) throw new PreflightError('Archive SHA-256 differs from the reviewed index.')
  const catalogue=index.subject==='english'?englishCatalogue:urduCatalogue
  const scope=scope2027(catalogue)
  const rules=languageSyllabus(catalogue,index.subject==='english'?englishExcludedUnits:urduExcludedUnits)
  const evaluate=eligibilityFor({scope,syllabus:rules.id,coverage:catalogue.chapters.map(({id})=>({chapter:id})),
    pattern:{kind:'custom'}},rules,catalogue)
  const questions=index.batches.flatMap(({file,sha256:hash})=>{
    const bytes=readFileSync(privatePath(resolve(dirname(indexPath),file)))
    if(digest(bytes)!==hash.toLowerCase()) throw new PreflightError('A prepared batch SHA-256 differs from the reviewed index.')
    if(bytes.length>178000) throw new PreflightError('An import batch exceeds 178 KB.')
    const batch=dataset.parse(JSON.parse(bytes.toString('utf8')))
    if(batch.catalogue||batch.patterns.length||batch.syllabuses.length||!batch.questions.length) {
      throw new PreflightError('The final bank preflight accepts question-only batches.')
    }
    return batch.questions
  })
  const bundle=languageBundle.parse(JSON.parse(readFileSync(privatePath(resolve(dirname(indexPath),'language-reconciliation.json')),'utf8')))
  if(JSON.stringify(bundle)!==JSON.stringify({index,questions})) throw new PreflightError('Apply bundle differs from the checksum-verified batches.')
  let reviewed
  try {reviewed=checkLanguageQuestions(bundle,scope.catalogue,scope.medium)}
  catch(error) {throw new PreflightError(error.message)}
  if(questions.some(item=>evaluate(item)!=='eligible')) throw new PreflightError('A prepared question is outside smart-syllabus eligibility.')

  const db=new DatabaseSync(dbPath,{readOnly:true})
  let plan,collisions
  try {
    const history=db.prepare(`SELECT id,revision,active,body FROM assessment_questions
      WHERE institution='academy' AND catalogue=? AND medium=?
        AND json_extract(body,'$.languageSource.localReview')=1 ORDER BY id,revision`).all(scope.catalogue,scope.medium)
    plan=planLanguageReconciliation(bundle,history)
    const lookup=db.prepare(`SELECT 1 FROM assessment_questions WHERE institution='academy' AND id=? AND NOT (
      catalogue=? AND medium=? AND COALESCE(json_extract(body,'$.languageSource.localReview'),0)=1)`)
    collisions=plan.writes.filter(({item})=>lookup.get(item.id,scope.catalogue,scope.medium)).map(({source})=>source)
  } finally {db.close()}
  const absent=index.subject==='english'?{paragraphs:missingSerials(questions,'urdu-passage',40),pairs:missingSerials(questions,'word-pair',78)}:{}
  const ready=!plan.conflicts.length&&!collisions.length&&Object.values(absent).every(rows=>!rows.length)
  writeSync(1,JSON.stringify({subject:index.subject,inventory:reviewed.counts,prepared:questions.length,
    effective:reviewed.effective,aliases:index.aliases.length,duplicateGroups:reviewed.duplicates.length,
    missingSerials:absent,additions:plan.report.additions.length,updates:plan.report.updates.length,
    unchanged:plan.report.unchanged.length,retired:plan.report.retired.length,
    conflicts:plan.conflicts.length+collisions.length,readyForOwnerDryRun:ready},null,2)+'\n')
  if(!ready) process.exitCode=2
}
try {await main()}
catch(error) {
  const message=error instanceof PreflightError?error.message:
    'Preflight failed. Check the private paths, prepared files and backup D1 schema.'
  writeSync(2,message+'\n')
  process.exitCode=1
}
