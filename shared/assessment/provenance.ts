import { numberedLocator, textbookMathematics } from './mathematics-locations'
import type { Catalogue, Coordinate, Question, Selection, Source, Syllabus } from './schema'

type Scope=Selection['scope']
type Kind=NonNullable<Source['academic']>['kind']

export function knownCoordinate(catalogue:Catalogue,ref:Coordinate) {
  const chapter=catalogue.chapters.find(item=>item.id===ref.chapter)
  if(!chapter) return false
  const fields=Object.entries(ref).filter(([,value])=>value!==undefined) as [keyof Coordinate,string][]
  const hasDetails=(wanted:typeof fields)=>chapter.detail.some(detail=>wanted.every(([key,value])=>detail[key]===value))
  if(fields.length===1||hasDetails(fields)) return true
  if(!textbookMathematics(catalogue)||!numberedLocator(ref)||(!ref.exercise&&ref.section!=='worked-examples')) return false
  const location=fields.filter(([key])=>key==='chapter'||key==='exercise'||key==='section')
  const topic=fields.filter(([key])=>key==='chapter'||key==='topic'||key==='subtopic')
  return hasDetails(location)&&(topic.length===1||hasDetails(topic))
}

function matchesDocument(catalogue:Catalogue,source:Source,kind:Kind,edition:string,medium:Scope['medium']) {
  const meta=source.academic
  return source.verification==='reviewed'&&Boolean(source.sha256)&&meta?.kind===kind&&
    meta.grade===catalogue.grade&&meta.subject===catalogue.subject&&meta.jurisdiction===catalogue.jurisdiction&&
    meta.medium===medium&&meta.edition===edition&&(!source.url||!['example.com','example.org','example.net'].includes(new URL(source.url).hostname))
}

export function reviewedBook(catalogue:Catalogue,medium:Scope['medium']) {
  if(catalogue.status!=='reviewed'||!catalogue.curriculumVersion) return null
  const edition=catalogue.textbooks?.find(entry=>entry.medium===medium)
  const source=catalogue.sources.find(item=>item.id===edition?.source)
  return edition&&source&&matchesDocument(catalogue,source,'textbook',edition.id,medium)?edition:null
}

export function reviewedCompanion(catalogue:Catalogue,id:string,medium:Scope['medium']) {
  if(!reviewedBook(catalogue,medium)) return null
  const edition=catalogue.companions?.find(entry=>entry.id===id&&entry.medium===medium)
  const source=catalogue.sources.find(item=>item.id===edition?.source)
  return edition&&source&&matchesDocument(catalogue,source,'textbook',edition.id,medium)?edition:null
}

export function reviewedDocument(catalogue:Catalogue,scope:Scope,id:string,document:Source|undefined,kind:Kind) {
  const book=reviewedBook(catalogue,scope.medium)
  const source=document??catalogue.sources.find(item=>item.id===id)
  return Boolean(book&&scope.catalogue===catalogue.id&&source?.id===id&&matchesDocument(catalogue,source,kind,book.id,scope.medium)&&
    source.academic?.session===scope.session&&source.academic?.exam===scope.exam)
}

export function alignedQuestion(catalogue:Catalogue,item:Question,isKnown=(ref:Coordinate)=>knownCoordinate(catalogue,ref)) {
  const edition=item.alignment?.edition&&reviewedCompanion(catalogue,item.alignment.edition,item.medium)||reviewedBook(catalogue,item.medium)
  return Boolean(edition&&item.catalogue===catalogue.id&&item.alignment?.curriculumVersion===catalogue.curriculumVersion&&
    item.alignment?.edition===edition.id&&item.alignment?.textbook===edition.source&&item.refs.every(isKnown))
}

export function licensedQuestion(catalogue:Catalogue,item:Question,scope?:Scope) {
  if(item.reuse==='original'||item.reuse==='private') return true
  if(item.reuse!=='authorized'||!item.evidence) return false
  const source=item.evidence.document??catalogue.sources.find(entry=>entry.id===item.evidence?.source)
  const kind=item.provenance==='official'?'sample':item.provenance
  const book=kind==='textbook'&&item.alignment?.edition?
    reviewedCompanion(catalogue,item.alignment.edition,item.medium)??reviewedBook(catalogue,item.medium):reviewedBook(catalogue,item.medium)
  const registered=catalogue.sources.find(entry=>entry.id===item.evidence?.source)
  return Boolean(book&&source?.id===item.evidence.source&&source.reuse==='authorized'&&source.permissionReference&&
    (!registered||source.sha256===registered.sha256)&&
    (kind!=='textbook'||source.id===book.source)&&
    (kind==='textbook'||kind==='model'||kind==='mock'||kind==='sample')&&matchesDocument(catalogue,source,kind,book.id,item.medium)&&
    (kind==='textbook'||(source.academic?.session&&source.academic.exam&&(!scope||
      (source.academic.session===scope.session&&source.academic.exam===scope.exam)))))
}

export const patternSourceKind={board:'pairing',model:'model',mock:'mock',sample:'sample'} as const

export function latestSyllabus(catalogue:Catalogue,scope:Scope,entries:Syllabus[]) {
  const applicable=entries.filter(rule=>rule.scope.catalogue===scope.catalogue&&
    rule.scope.session===scope.session&&rule.scope.exam===scope.exam&&rule.scope.medium===scope.medium&&
    reviewedDocument(catalogue,scope,rule.authoritySource,rule.document,'syllabus'))
  const superseded=new Set(applicable.flatMap(rule=>rule.previous?[rule.previous]:[]))
  const tips=applicable.filter(rule=>!superseded.has(rule.id))
  if(tips.length!==1) return null
  const visited=new Set<string>()
  let next:typeof tips[number]|undefined=tips[0]
  while(next&&!visited.has(next.id)) {
    visited.add(next.id)
    const previous:string|undefined=next.previous
    if(previous&&!applicable.some(rule=>rule.id===previous)) return null
    next=applicable.find(rule=>rule.id===previous)
  }
  return !next&&visited.size===applicable.length?tips[0]:null
}
