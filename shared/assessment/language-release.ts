import { z } from 'zod'
import { question } from './schema'
import type { Question } from './schema'
import { duplicateQuestionIds, questionIdentities, questionSignature } from './question-identity'

const sourceId=z.string().min(1).max(80)
const sha=z.string().regex(/^[0-9a-f]{64}$/iu)
const decision=z.strictObject({id:sourceId,status:z.enum([
  'board-objective','board-subjective','reading','board','held','excluded','reference-only','central-idea','retired',
])})
export const languageReview=z.strictObject({
  inventory:z.array(decision).min(1).max(1203),
  aliases:z.array(z.strictObject({from:sourceId,to:sourceId})).max(1203),
})
export const languageIndex=languageReview.extend({
  subject:z.enum(['english','urdu']),archiveSha256:sha,
  batches:z.array(z.strictObject({file:z.string().regex(/^[^/\\]+\.json$/iu),sha256:sha})).min(1).max(24),
})
export const languageBundle=z.strictObject({index:languageIndex,questions:z.array(question).min(1).max(1203)})
export type LanguageReview=z.infer<typeof languageReview>
export type LanguageBundle=z.infer<typeof languageBundle>
const englishCounts={'board-objective':439,'board-subjective':456,reading:42,held:57,excluded:164,'reference-only':45}
const urduStatuses=new Set(['board','central-idea','excluded','held','retired','reference-only'])
const selectable=new Set<string>(['board-objective','board-subjective','reading','board'])

export function reviewLanguageInventory(subject:'english'|'urdu',review:LanguageReview) {
  const sources=new Map(review.inventory.map(row=>[row.id,row.status]))
  const counts:Record<string,number>={}
  for(const row of review.inventory) counts[row.status]=(counts[row.status]??0)+1
  const valid=subject==='english'?
    sources.size===1203&&Object.entries(englishCounts).every(([status,count])=>counts[status]===count)&&review.aliases.length===11:
    sources.size===580&&counts.board===480&&Object.keys(counts).every(status=>urduStatuses.has(status))
  if(sources.size!==review.inventory.length||!valid) throw new Error('Inventory totals do not match the final release.')
  const aliases=new Map(review.aliases.map(({from,to})=>[from,to]))
  if(aliases.size!==review.aliases.length||review.aliases.some(({from,to})=>
    !sources.has(from)||!selectable.has(sources.get(to)??'')||aliases.has(to))) {
    throw new Error('Duplicate mappings must point directly to a selectable source ID.')
  }
  const expected=new Set([...sources].filter(([id,status])=>selectable.has(status)&&!aliases.has(id)).map(([id])=>id))
  if(subject==='english'&&expected.size!==929) throw new Error('The English final release must prepare 929 source identities after alias filtering.')
  return {counts,sources,aliases,expected}
}

export function checkLanguageQuestions(bundle:LanguageBundle,catalogue:string,medium:'en'|'ur') {
  const inventory=reviewLanguageInventory(bundle.index.subject,bundle.index)
  const seen=new Set<string>(), ids=new Set<string>()
  for(const item of bundle.questions) {
    const id=item.languageSource?.id??''
    const status=inventory.sources.get(id)
    if(item.catalogue!==catalogue||item.medium!==medium||!item.languageSource?.localReview||
      !inventory.expected.has(id)||seen.has(id)||ids.has(item.id)) throw new Error('Prepared questions diverge from the reviewed inventory.')
    if(bundle.index.subject==='english'&&((status==='reading')!==(item.languageSource.kind==='reading')||
      (status!=='board-subjective')!==(item.type==='mcq'))) throw new Error('An English question disagrees with its reviewed pool classification.')
    if(bundle.index.subject==='urdu'&&item.languageSource.kind==='reading') throw new Error('Urdu board records cannot be reading practice.')
    seen.add(id)
    ids.add(item.id)
  }
  if(seen.size!==inventory.expected.size) throw new Error('Prepared questions omit selectable source identities.')
  const identity=questionIdentities(bundle.questions)
  return {...inventory,effective:new Set(bundle.questions.map(identity)).size,duplicates:duplicateQuestionIds(bundle.questions)}
}

export interface LanguageHistoryRow {id:string;revision:number;active:number;body:string}
export function planLanguageReconciliation(bundle:LanguageBundle,history:LanguageHistoryRow[]) {
  const rows=history.map(row=>({...row,question:JSON.parse(row.body) as Question}))
  const active=rows.filter(row=>row.active)
  const known=Map.groupBy(rows,row=>row.question.languageSource?.id)
  const aliases=new Map(bundle.index.aliases.map(row=>[row.from,row.to]))
  const sources=new Map(bundle.index.inventory.map(row=>[row.id,row.status]))
  const wanted=new Set(bundle.questions.map(item=>item.languageSource!.id))
  const conflicts:string[]=[], unchanged:string[]=[]
  const retired=active.filter(row=>!wanted.has(row.question.languageSource!.id)).map(row=>{
    const source=row.question.languageSource!.id
    return {id:row.id,source,reason:aliases.has(source)?'duplicate':sources.get(source)??'retired'}
  })
  const writes=bundle.questions.flatMap(item=>{
    const source=item.languageSource!.id
    const matches=known.get(source)??[]
    const representatives=Array.from(Map.groupBy(matches,row=>row.id).values()).map(revisions=>
      revisions.find(row=>row.active)??revisions.reduce((newest,row)=>row.revision>newest.revision?row:newest))
    const preferred=representatives.find(row=>row.id===item.id&&row.active)??representatives.find(row=>row.active)??
      representatives.find(row=>row.id===item.id)??representatives[0]
    const stableId=preferred?.id??item.id
    const activeRepresentatives=representatives.filter(row=>row.active)
    const compared=activeRepresentatives.length?activeRepresentatives:representatives
    if(compared.length>1) {
      const signatures=new Set(compared.map(({question:item})=>
        JSON.stringify([item.type,item.refs,item.languageSource?.locator,questionSignature(item)])))
      if(signatures.size>1) {conflicts.push(source);return []}
      for(const row of representatives) if(row.active&&row.id!==stableId) {
        retired.push({id:row.id,source,reason:'duplicate identity'})
      }
    }
    if(rows.some(row=>row.id===stableId&&row.question.languageSource?.id!==source)) {
      conflicts.push(source)
      return []
    }
    const old=preferred?.active?preferred:undefined
    const last=matches.filter(row=>row.id===stableId).reduce((best,row)=>Math.max(best,row.revision),0)
    if(last>=10000) {conflicts.push(source);return []}
    const next=question.parse({...item,id:stableId,equivalent:old?.question.equivalent??matches[0]?.question.equivalent??stableId})
    if(old&&JSON.stringify(question.parse(old.question))===JSON.stringify({...next,revision:old.revision})) {
      unchanged.push(source)
      return []
    }
    return [{source,previous:old?.revision,item:{...next,revision:last+1},kind:last?'update':'addition'}]
  })
  return {writes,retired,conflicts,report:{
    additions:writes.filter(row=>row.kind==='addition').map(row=>row.source),
    updates:writes.filter(row=>row.kind==='update').map(row=>row.source),
    unchanged,retired,conflicts,
  }}
}
