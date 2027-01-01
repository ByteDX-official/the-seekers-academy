import type { Catalogue, Question } from '../../../shared/assessment/schema'

export function questionSourceKind(question:Question) {
  const kind=question.languageSource?.kind
  return kind==='adapted'?'Adapted MCQ':kind==='official'?'Official source':kind==='reading'?'Reading practice':question.provenance
}

export function questionReference(catalogue:Catalogue,question:Question) {
  const coordinates=question.refs.map(ref=>{
    const chapter=catalogue.chapters.find(item=>item.id===ref.chapter)?.name??ref.chapter
    return [chapter,ref.topic?.replaceAll('-',' '),ref.exercise?.replace(/^ex-/u,'Exercise ').replaceAll('-','.'),
      ref.item?.replace(/^q-/u,'Question '),ref.part].filter(Boolean).join(' / ')
  })
  const source=catalogue.sources.find(item=>item.id===(question.evidence?.source??question.alignment?.textbook))
  return [...coordinates,question.languageSource?questionSourceKind(question):undefined,source?.title,question.evidence?.page??question.alignment?.pages]
    .filter(Boolean).join(' · ')
}
