import { readFileSync } from 'node:fs'
import { z } from 'zod'

export async function reconcile(reviewPath) {
  const { catalogue, question, slug }=await import('../shared/assessment/schema.ts')
  const { alignedQuestion, licensedQuestion }=await import('../shared/assessment/provenance.ts')
  const { practiceCatalogues,originalQuestions }=await import('../worker/assessment/practice.ts')
  const before=practiceCatalogues.flatMap(cat=>['en','ur','bilingual'].flatMap(medium=>originalQuestions(cat.id,medium)))
  const review=z.object({
    schemaVersion:z.literal(1),
    catalogues:z.array(catalogue).default([]),
    questions:z.array(question).default([]),
    decisions:z.array(z.object({from:slug,status:z.enum(['retained','revised','quarantined']),
      reason:z.string().trim().min(1).max(600),to:slug.optional()})).default([]),
  }).parse(reviewPath?JSON.parse(readFileSync(reviewPath,'utf8')):{schemaVersion:1})
  function keyed(items,key) {
    const map=new Map(items.map(item=>[item[key],item]))
    if(map.size!==items.length) throw new Error('Review contains duplicate '+key+' values')
    return map
  }
  const old=keyed(before,'id'),reviewed=keyed(review.questions,'id'),catalogues=keyed(review.catalogues,'id')
  const decisions=keyed(review.decisions,'from')
  const used=new Set()
  for(const entry of review.decisions) {
    const original=old.get(entry.from)
    if(!original) throw new Error('Unknown practice variant '+entry.from)
    if(entry.status==='quarantined') {
      if(entry.to) throw new Error('Quarantined variants cannot map to an active question')
      continue
    }
    const target=reviewed.get(entry.to)
    const targetCatalogue=catalogues.get(target?.catalogue)
    const subject=practiceCatalogues.find(cat=>cat.id===original.catalogue)?.subject
    if(!target||!targetCatalogue||targetCatalogue.subject!==subject||targetCatalogue.grade!==10||target.medium!==original.medium||
      target.equivalent!==original.equivalent||target.verification!=='reviewed'||target.provenance!=='original'||
      !alignedQuestion(targetCatalogue,target)||!licensedQuestion(targetCatalogue,target)||used.has(target.id)) {
      throw new Error('Missing or invalid reviewed target for '+entry.from)
    }
    if(entry.status==='retained'&&JSON.stringify([original.body,original.options,original.answer])!==JSON.stringify([target.body,target.options,target.answer])) {
      throw new Error('Content edits must be recorded as revised for '+entry.from)
    }
    used.add(target.id)
  }
  const variants=before.map(({id,equivalent,catalogue,medium,type,refs})=>({
    id,equivalent,catalogue,medium,type,strand:refs[0].chapter,status:decisions.get(id)?.status??'pending',
    ...(decisions.has(id)?{reason:decisions.get(id).reason,target:decisions.get(id).to}:{}),
  }))
  const counts=Object.fromEntries(Object.entries(Object.groupBy(variants,row=>row.catalogue+':'+row.medium)).map(([key,items])=>[
    key,{before:items.length,...Object.fromEntries(['pending','retained','revised','quarantined'].map(status=>[status,items.filter(item=>item.status===status).length]))},
  ]))
  return {schemaVersion:1,total:before.length,identities:new Set(before.map(item=>item.equivalent)).size,counts,variants}
}
