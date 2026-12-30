import { registerHooks } from 'node:module'
import { z } from 'zod'

// Share the same domain validators and source data used by the Worker.
registerHooks({resolve(specifier,context,next){
  return next(specifier.startsWith('.')&&!/\.[a-z]+$/u.test(specifier)?specifier+'.ts':specifier,context)
}})
const command=process.argv[2]
if(command==='schema') {
  const { dataset }=await import('../shared/assessment/schema.ts')
  console.log(JSON.stringify(z.toJSONSchema(dataset,{io:'input',target:'draft-2020-12',reused:'ref'}),null,2))
} else if(command==='coverage') {
  const { practiceCatalogues,originalQuestions }=await import('../worker/assessment/practice.ts')
  const result=practiceCatalogues.flatMap(catalogue=>['en','ur','bilingual'].flatMap(medium=>{
    const questions=originalQuestions(catalogue.id,medium)
    if(!questions.length) return []
    return [{id:catalogue.id,medium,total:questions.length,chapters:catalogue.chapters.map(chapter=>({
      id:chapter.id,name:chapter.name,types:Object.fromEntries(Object.entries(Object.groupBy(
        questions.filter(question=>question.refs[0].chapter===chapter.id),question=>question.type,
      )).map(([type,entries])=>[type,entries.length])),
    }))}]
  }))
  console.log(JSON.stringify(result,null,2))
} else if(command==='official-2027') {
  const { readFile }=await import('node:fs/promises')
  const intake=JSON.parse(await readFile(new URL('../academic/pectaa-2027/sources.json', import.meta.url),'utf8'))
  const { mathExclusions,englishExclusions,urduExclusions }=await import('../academic/pectaa-2027/exclusions.ts')
  const { mathPattern,englishPattern,urduPattern }=await import('../academic/pectaa-2027/patterns.ts')
  const { practiceCatalogues,originalQuestions }=await import('../worker/assessment/practice.ts')
  const { preScreen }=await import('../academic/pectaa-2027/pre-screen.ts')
  const { mathematicsDrafts }=await import('../academic/pectaa-2027/math-drafts.ts')
  const media=['en','ur','bilingual']
  const reconciliation=practiceCatalogues.flatMap(catalogue=>media.flatMap(medium=>
    originalQuestions(catalogue.id,medium).map(item=>({
      id:item.id,equivalent:item.equivalent,subject:catalogue.subject,medium,chapter:item.refs[0].chapter,type:item.type,...preScreen(item),
    }))))
  const drafts=media.flatMap(mathematicsDrafts)
  const grouped=Object.groupBy(reconciliation,row=>[row.subject,row.medium,row.chapter,row.type].join(':'))
  const coverage=Object.entries(grouped).map(([key,rows])=>({
    key,existing:rows.length,quarantined:rows.filter(row=>row.status==='quarantined').length,
    pending:rows.filter(row=>row.status==='pending').length,verifiedOfficial:0,
  }))
  const draftCoverage=Object.entries(Object.groupBy(drafts,row=>[row.medium,row.refs[0].chapter,row.type].join(':')))
    .map(([key,items])=>({key,originalDrafts:items.length,verifiedOfficial:0}))
  console.log(JSON.stringify({kind:'evidence-review',activation:'blocked-pending-textbooks',intake,
    exclusions:{mathematics:mathExclusions,english:englishExclusions,urdu:urduExclusions},
    pairingDrafts:{mathematics:mathPattern,english:englishPattern,urdu:urduPattern},
    originalMathTopicDrafts:drafts,reconciliation,coverage,draftCoverage},null,2))
} else if(command==='release-2027') {
  const { releaseEvidence }=await import('./assessment-release-evidence.mjs')
  console.log(JSON.stringify(await releaseEvidence(),null,2))
} else if(command==='reconcile') {
  const { reconcile }=await import('./assessment-reconciliation.mjs')
  console.log(JSON.stringify(await reconcile(process.argv[3]),null,2))
} else {
  console.error('Use assessment-data.mjs schema, coverage, official-2027, release-2027 or reconcile [private-review.json]')
  process.exitCode=1
}
