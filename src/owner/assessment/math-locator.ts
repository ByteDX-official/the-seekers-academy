import type { Catalogue, Question } from '../../../shared/assessment/schema'
import { itemSubpart } from './render'

export function mathLocationTitle(value:string) {
  if(value==='worked-examples') return 'Example'
  if(value==='conceptual') return 'Conceptual'
  if(value.startsWith('review-')) return 'Review '+value.slice(7)
  return 'Exercise '+value.replace(/^ex-/u,'').replaceAll('-','.')
}

export function mathQuestionLocation(catalogue:Catalogue,question:Question) {
  const ref=question.refs[0]
  const chapter=catalogue.chapters.find(item=>item.id===ref.chapter)
  const number=ref.item?.replace(/^q-/u,'')
  const location=ref.section==='worked-examples'?'Example '+(number??''):
    ref.exercise?mathLocationTitle(ref.exercise):question.textbookTask?.kind==='conceptual-mcq'?'Conceptual':'Archived question'
  return [
    chapter?'Chapter '+chapter.number+' · '+chapter.name:ref.chapter,
    location,
    ref.section!=='worked-examples'&&number?'Question '+number:'',
    ref.part?'Subpart '+mathSubpartTitle(ref.part):'',
  ].filter(Boolean).join(' · ')
}

export function mathSubpartTitle(part:string) {
  const number=Number(part.replace(/^part-/u,''))
  return Number.isSafeInteger(number)&&number>=1&&number<=40?itemSubpart(number-1):part
}
