import { createHash } from 'node:crypto'
import { createReadStream, readFileSync, realpathSync, writeSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'

registerHooks({resolve(specifier,context,next){
  return next(specifier.startsWith('.')&&!/\.[a-z]+$/u.test(specifier)?specifier+'.ts':specifier,context)
}})

const {englishCatalogue,urduCatalogue,englishExcludedUnits,urduExcludedUnits,scope2027,languageSyllabus}=await import('../academic/pectaa-2027/textbooks.ts')
const {dataset,question}=await import('../shared/assessment/schema.ts')
const {eligibilityFor}=await import('../shared/assessment/engine.ts')
const {questionIdentities}=await import('../shared/assessment/question-identity.ts')
const {sourceNumber}=await import('../shared/assessment/source-location.ts')
const {canonicalSkill}=await import('../shared/assessment/categories.ts')

const expected={
  english:{'board-objective':468,'board-subjective':456,reading:42,held:28,excluded:164,'reference-only':45},
  urdu:{board:479,'central-idea':5,excluded:94,held:1},
}
const selectable=new Set(['board-objective','board-subjective','reading','board'])
const shaPattern=z.string().regex(/^[0-9a-f]{64}$/iu)
const indexSchema=z.strictObject({
  subject:z.enum(['english','urdu']),
  archiveSha256:shaPattern,
  inventory:z.array(z.strictObject({id:z.string().min(1).max(80),status:z.string().min(1)})),
  aliases:z.array(z.strictObject({from:z.string().min(1),to:z.string().min(1)})),
  batches:z.array(z.strictObject({file:z.string().regex(/^[^/\\]+\.json$/iu),sha256:shaPattern})).min(1).max(24),
})
const checkout=fileURLToPath(new URL('../',import.meta.url))
class PreflightError extends Error {}

function privatePath(path) {
  const actual=realpathSync(path)
  const location=relative(checkout,actual)
  if(location!=='..'&&!location.startsWith('..'+sep)&&!isAbsolute(location)) {
    throw new PreflightError('Use private inputs outside the Git checkout.')
  }
  return actual
}

async function sha256(path) {
  const hash=createHash('sha256')
  for await(const chunk of createReadStream(path)) hash.update(chunk)
  return hash.digest('hex')
}

function validateInventory(index) {
  const sources=new Map(index.inventory.map(row=>[row.id,row.status]))
  if(sources.size!==index.inventory.length) throw new PreflightError('Duplicate inventory source ID.')
  const counts=Object.fromEntries(Object.keys(expected[index.subject]).map(status=>
    [status,index.inventory.filter(row=>row.status===status).length]))
  if(index.inventory.some(row=>!Object.hasOwn(counts,row.status))||
    Object.entries(expected[index.subject]).some(([status,count])=>counts[status]!==count)) {
    throw new PreflightError('Inventory totals do not match the approved subject totals.')
  }
  if(index.subject==='english'&&index.aliases.length!==11) throw new PreflightError('English requires 11 reviewed duplicate mappings.')
  const targets=new Map(index.aliases.map(({from,to})=>[from,to]))
  if(targets.size!==index.aliases.length||index.aliases.some(({from,to})=>!sources.has(from)||!selectable.has(sources.get(to))||targets.has(to))) {
    throw new PreflightError('Duplicate mappings must point directly to a selectable source ID.')
  }
  return {sources,counts,targets}
}

function checkSerials(questions,skill,count) {
  const serials=new Set(questions.filter(item=>item.skills?.some(value=>canonicalSkill(item.type,value)===skill)).map(sourceNumber))
  return Array.from({length:count},(_,i)=>i+1).filter(number=>!serials.has(number))
}

async function main() {
  const [archiveArg,indexArg,databaseArg,...extra]=process.argv.slice(2)
  if(!archiveArg||!indexArg||!databaseArg||extra.length) {
    throw new PreflightError('Supply the private ZIP, reviewed index JSON and existing local D1 SQLite file.')
  }
  const archive=privatePath(archiveArg),indexPath=privatePath(indexArg),dbPath=privatePath(databaseArg)
  const index=indexSchema.parse(JSON.parse(readFileSync(indexPath,'utf8')))
  if(await sha256(archive)!==index.archiveSha256.toLowerCase()) throw new PreflightError('Archive SHA-256 differs from the reviewed index.')
  const {sources,counts,targets}=validateInventory(index)
  const catalogue=index.subject==='english'?englishCatalogue:urduCatalogue
  const scope=scope2027(catalogue)
  const rules=languageSyllabus(catalogue,index.subject==='english'?englishExcludedUnits:urduExcludedUnits)
  const evaluate=eligibilityFor({scope,syllabus:rules.id,coverage:catalogue.chapters.map(({id})=>({chapter:id})),
    pattern:{kind:'custom'}},rules,catalogue)
  const incoming=[]
  for(const {file,sha256:expectedHash} of index.batches) {
    const bytes=readFileSync(privatePath(resolve(dirname(indexPath),file)))
    if(createHash('sha256').update(bytes).digest('hex')!==expectedHash.toLowerCase()) {
      throw new PreflightError('A prepared batch SHA-256 differs from the reviewed index.')
    }
    if(bytes.length>178000) throw new PreflightError('An import batch exceeds 178 KB.')
    const batch=dataset.parse(JSON.parse(bytes.toString('utf8')))
    if(batch.catalogue||batch.patterns.length||batch.syllabuses.length||!batch.questions.length) {
      throw new PreflightError('The final bank preflight accepts question-only batches.')
    }
    incoming.push(...batch.questions)
  }

  const bySource=new Map()
  const ids=new Set()
  for(const item of incoming) {
    const source=item.languageSource?.id,status=sources.get(source)
    if(ids.has(item.id)||bySource.has(source)||!selectable.has(status)||!item.languageSource?.localReview||
      item.catalogue!==scope.catalogue||item.medium!==scope.medium||evaluate(item)!=='eligible') {
      throw new PreflightError('A batch includes a repeated, non-selectable or out-of-scope record.')
    }
    if(index.subject==='english'&&(
      (status==='reading')!==(item.languageSource.kind==='reading')||
      (status!=='board-subjective')!==(item.type==='mcq'))) {
      throw new PreflightError('An English record disagrees with its reviewed pool classification.')
    }
    ids.add(item.id)
    bySource.set(source,item)
  }
  const missing=[...sources].filter(([id,status])=>selectable.has(status)&&!targets.has(id)&&!bySource.has(id))
  const aliasesPresent=incoming.filter(item=>targets.has(item.languageSource.id))
  const identity=questionIdentities(incoming)
  const effective=new Set(incoming.filter(item=>!targets.has(item.languageSource.id)).map(identity)).size

  // Read the existing local state without changing questions, papers or credentials.
  const db=new DatabaseSync(dbPath,{readOnly:true})
  let existing,occupied
  try {
    existing=db.prepare(`SELECT body FROM assessment_questions
      WHERE institution='academy' AND catalogue=? AND medium=? AND active=1
      AND json_extract(body,'$.languageSource.id') IS NOT NULL`).all(scope.catalogue,scope.medium)
      .map(row=>question.parse(JSON.parse(row.body)))
    const findId=db.prepare("SELECT 1 FROM assessment_questions WHERE institution='academy' AND id=? LIMIT 1")
    occupied=new Set(incoming.filter(item=>findId.get(item.id)).map(item=>item.id))
  } finally {db.close()}

  const activeById=new Map(existing.map(item=>[item.id,item]))
  const activeBySource=Map.groupBy(existing,item=>item.languageSource.id)
  const result={additions:0,updates:0,unchanged:0,conflicts:0,activeNonSelectable:0,activeOutsideInventory:0}
  for(const item of incoming) {
    const matching=activeBySource.get(item.languageSource.id)??[]
    const old=activeById.get(item.id)
    if(!old&&occupied.has(item.id)||matching.length>1||matching.some(row=>row.id!==item.id)||old&&old.languageSource.id!==item.languageSource.id) result.conflicts++
    else if(!old) result.additions++
    else if(JSON.stringify(old)===JSON.stringify(item)) result.unchanged++
    else result.updates++
  }
  for(const item of existing) {
    const id=item.languageSource.id
    if(!sources.has(id)) result.activeOutsideInventory++
    else if(!selectable.has(sources.get(id))||targets.has(id)) result.activeNonSelectable++
  }

  const missingSerials=index.subject==='english'?{
    paragraphs:checkSerials(incoming,'urdu-passage',40),
    pairs:checkSerials(incoming,'word-pair',78),
  }:{}
  const ready=missing.length===0&&aliasesPresent.length===0&&Object.values(missingSerials).every(rows=>!rows.length)&&
    !result.updates&&!result.conflicts&&!result.activeNonSelectable&&!result.activeOutsideInventory
  writeSync(1,JSON.stringify({subject:index.subject,inventory:counts,prepared:incoming.length,effective,
    aliases:index.aliases.length,aliasesStillInBatches:aliasesPresent.length,missingSelectable:missing.length,missingSerials,
    ...result,readyForExistingAddOnlyImporter:ready},null,2)+'\n')
  if(!ready) process.exitCode=2
}

try {await main()}
catch(error) {
  // Keep question text, source files and local paths out of shared terminal logs.
  const message=error instanceof PreflightError?error.message:
    'Preflight failed. Check the private input paths, reviewed index, batch schemas and local D1 file.'
  writeSync(2,message+'\n')
  process.exitCode=1
}
