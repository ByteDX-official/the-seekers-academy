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
} else if(command==='reconcile') {
  const { reconcile }=await import('./assessment-reconciliation.mjs')
  console.log(JSON.stringify(await reconcile(process.argv[3]),null,2))
} else {
  console.error('Use assessment-data.mjs schema, coverage or reconcile [private-review.json]')
  process.exitCode=1
}
