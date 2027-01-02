import type { Question } from '../shared/assessment/schema'
import { mathematicsCatalogue } from '../academic/pectaa-2027/mathematics'
import { pectaaQuestions } from '../worker/assessment/pectaa'

export function mathFormattingFixtures():Question[] {
  // Synthetic, isolated browser/engine fixtures. These are not transcriptions or reusable publisher permissions.
  const book=mathematicsCatalogue.textbooks![0]
  const source=mathematicsCatalogue.sources.find(item=>item.id===book.source)!
  const archived=pectaaQuestions(mathematicsCatalogue.id,'en')
  const permission={...source,reuse:'authorized' as const,permissionReference:'FICTIONAL TEST FIXTURE. Does not grant publisher reuse.'}
  return mathematicsCatalogue.chapters.flatMap(chapter=>{
    const pool=archived.filter(item=>item.refs[0].chapter===chapter.id)
    const review=(item:Question,index:number):Question=>{
      const id='format-review-'+chapter.number+'-'+index
      const {topic,subtopic}=item.refs[0]
      return {...item,id,equivalent:id,difficulty:'easy',
        refs:[{chapter:chapter.id,topic,subtopic,exercise:'review-'+chapter.number,item:'q-1',part:'part-'+(index+1)}],
        evidence:{source:book.source,page:'Fictional formatting fixture',document:permission},reuse:'authorized',provenance:'textbook',
        textbookTask:{kind:'review-mcq',assessment:'problem'}}
    }
    const mcqs=pool.filter(item=>item.type==='mcq').slice(0,5)
    const concepts=mcqs.slice(-1).map(item=>{
      const id='format-conceptual-'+chapter.number
      const {topic,subtopic}=item.refs[0]
      return {...item,id,equivalent:id,refs:[{chapter:chapter.id,topic,subtopic}],textbookTask:{kind:'conceptual-mcq' as const}}
    })
    const shorts=pool.filter(item=>item.type==='short')
    const longs=pool.filter(item=>item.type==='long')
    const subjective=[...shorts.slice(0,5),...longs.slice(-4)].map((item,index):Question=>{
      const id='format-subjective-'+chapter.number+'-'+index
      const {topic,subtopic,exercise}=item.refs[0]
      const kind=exercise?'exercise':'example'
      return {...item,id,equivalent:id,type:'subjective',marks:2,
        refs:[{chapter:chapter.id,topic,subtopic,...(exercise?{exercise}:{section:'worked-examples'}),item:'q-'+(100+index)}],
        evidence:{source:book.source,page:'Fictional formatting fixture',document:permission},reuse:'authorized',provenance:'textbook',
        textbookTask:{kind,assessment:'problem',placements:[{type:'short',marks:2},{type:'long',marks:4},{type:'long',marks:5}]}}
    })
    return [...mcqs.map(review),...concepts,...subjective]
  })
}
