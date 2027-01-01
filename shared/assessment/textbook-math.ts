import { licensedQuestion, reviewedBook } from './provenance'
import { eligibilityFor, GenerationError, matchesGroup } from './engine'
import type { Catalogue, Coordinate, Question, Selection, Syllabus } from './schema'
import { questionIdentities } from './question-identity'
import { numberedLocator } from './mathematics-locations'

export function mathematicsLocator(ref:Coordinate,kind:NonNullable<Question['textbookTask']>['kind']) {
  if(kind==='conceptual-mcq') {
    return Boolean(ref.topic&&!ref.exercise&&!ref.section&&!ref.item&&!ref.part)
  }
  if(kind==='example') return ref.section==='worked-examples'&&!ref.exercise&&numberedLocator(ref)
  if(kind==='exercise') return /^ex-[1-9][0-9]*-[1-9][0-9]*$/u.test(ref.exercise??'')&&!ref.section&&numberedLocator(ref)
  if(ref.exercise!=='review-'+ref.chapter.slice(5)||ref.section||!numberedLocator(ref)) return false
  // The textbook locates these as Review Q1 with Roman-numeral parts. Notice 1266 uses those same coordinates.
  return kind==='review-mcq'?ref.item==='q-1'&&Boolean(ref.part):ref.item!=='q-1'
}

export function mathematicsSelectionItem(catalogue:Catalogue,item:Question,localReview=false) {
  const task=item.textbookTask
  const book=reviewedBook(catalogue,'en')
  if(!task||item.medium!=='en'||item.verification!=='reviewed'||item.refs.length!==1||!book) return false
  const [ref]=item.refs
  if(!mathematicsLocator(ref,task.kind)) return false
  if(task.localReview) return localReview&&task.assessment==='problem'&&item.reuse==='private'&&
    item.provenance==='textbook'&&item.evidence?.source===book.source&&!item.evidence.document
  if(task.kind==='conceptual-mcq') return item.type==='mcq'&&item.provenance==='original'&&item.reuse==='original'
  if(task.assessment!=='problem') return false
  const publisher=catalogue.sources.find(source=>source.id===book.source)
  const permission=item.evidence?.document
  return item.provenance==='textbook'&&item.reuse==='authorized'&&item.evidence?.source===book.source&&Boolean(publisher?.sha256&&
    permission?.sha256===publisher.sha256&&permission.permissionReference&&licensedQuestion(catalogue,item))
}

export function questionPlacements(item:Question):Question[] {
  const task=item.textbookTask
  if(!task||item.type!=='subjective') return [item]
  return (task.placements??[]).map(({type,marks})=>({...item,type,marks}))
}

export const mathematicsBankHold='No approved textbook questions match this scope. Import publisher-authorized, reviewed Mathematics questions. Archived synthetic questions stay separate.'

export function mathematicsContentKey(item:Question) {
  const [ref]=item.refs
  return [ref.chapter,ref.exercise??ref.section??ref.topic,ref.item,ref.part].filter(Boolean).join('-')
}


export function mathematicsMix(request:Selection,catalogue:Catalogue,rules:Syllabus|null,bank:Question[],recent:string[]) {
  if(request.pattern.kind!=='board') return request
  const first=request.pattern.sections[0]
  const [group]=first.groups
  if(first.groups.length!==1||group?.count!==15||group.types.join()!=='mcq'||!group.slots) return request
  const excluded=new Set([...request.exclude,...recent])
  const eligible=eligibilityFor(request,rules,catalogue)
  const identity=questionIdentities(bank)
  const excludedIdentities=new Set(bank.filter(item=>excluded.has(item.equivalent)).map(identity))
  const choices=bank.filter(q=>q.type==='mcq'&&eligible(q)==='eligible'&&
    (request.difficulty==='mixed'||q.difficulty===request.difficulty)&&
    (!excludedIdentities.has(identity(q))||Object.values(request.locked).includes(q.id)))
  const sections=new Map<string,number[]>()
  for(const [position,slot] of group.slots.entries()){
    const chapter=slot?.refs?.[0]?.chapter
    if(!chapter||slot?.refs?.length!==1) return request
    const list=sections.get(chapter)??[]
    list.push(position)
    sections.set(chapter,list)
  }
  const conceptual=new Set<number>(), flexible:number[]=[]
  for(const [chapter,positions] of sections) {
    const local=choices.filter(item=>item.refs[0].chapter===chapter)
    const free=positions.filter(position=>!request.locked[position+1])
    const fixed=positions.filter(position=>request.locked[position+1]).map(position=>({
      position,item:local.find(q=>q.id===request.locked[position+1]&&matchesGroup(q,group,position)),
    }))
    if(fixed.some(row=>!row.item)) throw new GenerationError('A locked Mathematics MCQ is no longer eligible.')
    for(const row of fixed) if(row.item?.textbookTask?.kind==='conceptual-mcq') conceptual.add(row.position)
    const fixedConcepts=fixed.filter(row=>conceptual.has(row.position)).length
    const budget=(kind:'review-mcq'|'conceptual-mcq',held:number)=>{
      const pool=local.filter(item=>item.textbookTask?.kind===kind)
      return Math.floor(new Set(pool.map(identity)).size/request.sets)-held
    }
    const reviews=budget('review-mcq',fixed.length-fixedConcepts)
    const concepts=budget('conceptual-mcq',fixedConcepts)
    const minimum=Math.max(0,free.length-reviews)
    const maximum=Math.min(free.length,concepts)
    if(reviews<0||concepts<0||minimum>maximum) {
      throw new GenerationError('Not enough approved Mathematics MCQs for '+chapter.replace('unit-','chapter ')+
        ' under the official pairing. Review the eligible review and conceptual items.')
    }
    free.slice(0,minimum).forEach(position=>conceptual.add(position))
    flexible.push(...free.slice(minimum,maximum))
  }
  const target=Math.max(2,conceptual.size)
  if(target>3||conceptual.size+flexible.length<target) {
    throw new GenerationError('The 15-MCQ board paper needs 12–13 approved review MCQs and 2–3 verified textbook-based conceptual MCQs within the chapter pairing.')
  }
  flexible.slice(0,target-conceptual.size).forEach(position=>conceptual.add(position))
  const slots=group.slots.map((slot,index)=>({...slot,skills:[...(slot?.skills??[]),conceptual.has(index)?'math-conceptual':'math-review']}))
  return {...request,pattern:{...request.pattern,sections:[{...first,groups:[{...group,slots}]},...request.pattern.sections.slice(1)]}}
}
