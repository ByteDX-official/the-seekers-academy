import type { Catalogue, Question } from '../../../shared/assessment/schema'

export function questionReference(catalogue:Catalogue,question:Question) {
  const coordinates=question.refs.map(ref=>{
    const chapter=catalogue.chapters.find(item=>item.id===ref.chapter)?.name??ref.chapter
    return [chapter,ref.topic?.replaceAll('-',' '),ref.exercise?.replace(/^ex-/u,'Exercise ').replaceAll('-','.'),
      ref.item?.replace(/^q-/u,'Question '),ref.part].filter(Boolean).join(' / ')
  })
  const source=catalogue.sources.find(item=>item.id===(question.evidence?.source??question.alignment?.textbook))
  return [...coordinates,source?.title,question.evidence?.page??question.alignment?.pages].filter(Boolean).join(' · ')
}
