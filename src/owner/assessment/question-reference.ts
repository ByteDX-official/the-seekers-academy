import { sourceNumber } from '../../../shared/assessment/source-location'
import type { Catalogue, Question } from '../../../shared/assessment/schema'

export function questionSourceKind(question:Question) {
  const kind=question.languageSource?.kind
  return kind==='adapted'?'Adapted MCQ':kind==='official'?'Official source':kind==='reading'?'Reading practice':question.provenance
}

export function questionReference(catalogue:Catalogue,question:Question) {
  const number=sourceNumber(question)
  const skills=question.skills??[]
  const label=question.type==='translation'?'Paragraph':question.type==='poetry'?'Sher':
    skills.includes('word-pair')?'Pair':skills.some(skill=>skill==='indirect-speech'||skill==='reported-speech')?'Sentence':
      question.type==='writing'?'Topic':['comprehension','prose'].includes(question.type)?'Passage':'Question'
  const coordinates=question.refs.map(ref=>{
    const chapter=catalogue.chapters.find(item=>item.id===ref.chapter)?.name??ref.chapter
    return [chapter,ref.topic?.replaceAll('-',' '),ref.exercise?.replace(/^ex-/u,'Exercise ').replaceAll('-','.'),
      number===undefined?ref.item?.replace(/^q-/u,'Question '):undefined,ref.part].filter(Boolean).join(' / ')
  })
  const exercise=question.languageSource?.locator?.exercise
  return [...new Set(coordinates),exercise&&!question.refs.some(ref=>ref.exercise===exercise)?
    exercise.replace(/^ex-/u,'Exercise ').replaceAll('-','.'):undefined,number===undefined?undefined:label+' '+number,
    question.languageSource?questionSourceKind(question):undefined,question.evidence?.page??question.alignment?.pages]
    .filter(Boolean).join(' · ')
}
