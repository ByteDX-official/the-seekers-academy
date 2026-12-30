import type { Question } from '../../shared/assessment/schema'

export function preScreen(question:Question) {
  if(question.catalogue==='mathematics-ssc2-practice'&&question.refs[0].chapter==='strand-1'&&question.type==='long') {
    return {status:'quarantined',reason:'Original rectangle application exercises match the excluded real-world quadratic applications topic (notice 1266, PDF p. 14).'} as const
  }
  if(question.catalogue==='english-ssc2-practice'&&question.refs[0].chapter==='strand-1') {
    return {status:'quarantined',reason:'Free-standing passages cannot supply the prescribed book-based English objective and short-answer items (notice 1266, PDF pp. 2–3).'} as const
  }
  if(question.catalogue==='urdu-ssc2-practice'&&['comprehension','prose','poetry'].includes(question.type)) {
    return {status:'quarantined',reason:'Original passages and poems cannot supply the prescribed Urdu lesson, verse or grammar-book passage items (notice 1266, PDF pp. 8–10).'} as const
  }
  const strand=question.refs[0].chapter
  const mathCandidates:Record<string,number>={'strand-1':2,'strand-2':2,'strand-6':11,'strand-7':7,'strand-8':8}
  const candidateUnit=question.catalogue==='mathematics-ssc2-practice'
    ?strand==='strand-5'&&question.type!=='long'?4:mathCandidates[strand]
    :undefined
  return {status:'pending',reason:'Requires the notified textbook edition and a documented item-level alignment before official use.',
    ...(candidateUnit?{candidateUnit:'unit-'+candidateUnit}:{})} as const
}
