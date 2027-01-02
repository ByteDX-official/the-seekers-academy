import { matchesObjectiveTopic } from './mcq-topics'
import { questionIdentities } from './question-identity'
export { questionSignature } from './question-identity'
import { canonicalSkill } from './categories'
import { inSourceRange } from './source-location'
import { alignedQuestion, knownCoordinate, licensedQuestion, patternSourceKind, reviewedDocument } from './provenance'
import { compilePattern } from './pattern-layout'
import type { Catalogue, Coordinate, Pattern, Question, QuestionGroup, Selection, Syllabus } from './schema'

export type Eligibility='eligible'|'excluded'|'unverified'|'not-applicable'
export interface PaperItem { number:number; section:number; group:number; marks:number; question:Question }
export interface PaperSet { label:string; items:PaperItem[] }
export interface GeneratedPaper { sets:PaperSet[]; total:number; request:Selection; catalogue:Catalogue; syllabus:Syllabus|null }

const fields=['chapter','section','topic','subtopic','exercise','item','part'] as const
export const contains=(broad:Coordinate,narrow:Coordinate)=>fields.every(key=>!broad[key]||broad[key]===narrow[key])
const overlaps=(left:Coordinate,right:Coordinate)=>fields.every(key=>!left[key]||!right[key]||left[key]===right[key])
export const sameScope=(a:Selection['scope'],b:Selection['scope'])=>a.catalogue===b.catalogue&&a.session===b.session&&a.exam===b.exam&&a.medium===b.medium
export const prohibitedUrduPrompt=(value:string)=>/مرکزی\s*خیال/u.test(value.normalize('NFKC')
  .replace(/[\p{M}\p{Cf}\u0640]/gu,'').replaceAll('ي','ی').replaceAll('ك','ک'))
export function urduQuestionAllowed(question:Question,catalogue:Catalogue) {
  if(catalogue.subject!=='urdu'||catalogue.grade!==10) return true
  return question.type!=='central-idea'&&!question.skills?.includes('central-idea')&&
    (question.type!=='short'||question.languageSource?.kind==='exercise'&&question.provenance==='textbook')&&
    !prohibitedUrduPrompt(question.body.map(block=>block.format==='text'?block.text:
      block.format==='passage'?[block.text,...block.questions.map(part=>part.text)].join(' '):
      block.format==='inline'?block.runs.flatMap(run=>run.format==='text'?[run.text]:[]).join(''):'').join(' '))
}

export function eligibility(question:Question, request:Selection, rules:Syllabus|null,catalogue?:Catalogue):Eligibility {
  return eligibilityFor(request,rules,catalogue)(question)
}

export function eligibilityFor(request:Selection,rules:Syllabus|null,catalogue?:Catalogue,stableAlignment?:WeakMap<Question,boolean>) {
  const requested=request.syllabus&&rules?.id===request.syllabus&&sameScope(request.scope,rules.scope)?rules:null
  const perChapter=new Map<string,Syllabus['rules']>()
  for(const rule of requested?.rules??[]) {
    const group=perChapter.get(rule.ref.chapter)
    if(group) group.push(rule)
    else perChapter.set(rule.ref.chapter,[rule])
  }
  const cached=new Map<string,Eligibility>()
  const known=new Map<string,boolean>()
  const covered=new Map<string,boolean>()
  const coordinateKeys=new WeakMap<Coordinate,string>()
  function key(ref:Coordinate) {
    const saved=coordinateKeys.get(ref)
    if(saved!==undefined) return saved
    const value=fields.map(field=>ref[field]??'').join('/')
    coordinateKeys.set(ref,value)
    return value
  }
  function isKnown(ref:Coordinate) {
    const coordinate=key(ref)
    const result=known.get(coordinate)??Boolean(catalogue&&knownCoordinate(catalogue,ref))
    known.set(coordinate,result)
    return result
  }
  function inCoverage(ref:Coordinate) {
    const coordinate=key(ref)
    const result=covered.get(coordinate)??request.coverage.some(scope=>contains(scope,ref))
    covered.set(coordinate,result)
    return result
  }
  function ruleStatus(ref:Coordinate,type:string,original:boolean,localPages:number[]):Eligibility {
    const localAnchor=localPages.length>0&&Boolean(ref.item&&(ref.exercise||ref.section==='worked-examples'))
    const token=key(ref)+':'+type+':'+original+':'+localPages.join(',')
    const existing=cached.get(token)
    if(existing) return existing
    const relevant=(perChapter.get(ref.chapter)??[]).filter(rule=>!rule.type||rule.type===type)
    const exactExclude=relevant.some(rule=>rule.effect==='exclude'&&contains(rule.ref,ref))
    const includes=relevant.filter(rule=>rule.effect==='include'&&contains(rule.ref,ref))
    // Source-item omissions do not suppress an independently authored and explicitly retained concept.
    const originalTopic=original&&ref.topic&&!ref.item&&includes.some(rule=>rule.ref.topic===ref.topic)
    function uncertainRule(rule:Syllabus['rules'][number]) {
      if(rule.effect!=='exclude'||!overlaps(rule.ref,ref)||rule.referenceOnly&&originalTopic) return false
      // A numbered example and an exercise question have distinct textbook locators.
      if(localAnchor&&(rule.ref.exercise&&ref.section==='worked-examples'||rule.ref.section==='worked-examples'&&ref.exercise)) return false
      const pages=rule.sourcePages
      // A private item without a topic label is held on any page touched by a topic exclusion.
      return !(localAnchor&&rule.ref.topic&&!ref.topic&&pages&&localPages.every(page=>page<pages[0]||page>pages[1]))
    }
    const uncertain=(!includes.length&&!localAnchor)||relevant.some(uncertainRule)
    const result=exactExclude?'excluded':uncertain?'unverified':'eligible'
    cached.set(token,result)
    return result
  }
  function hasAlignment(question:Question) {
    const cachedAlignment=stableAlignment?.get(question)
    if(cachedAlignment!==undefined) return cachedAlignment
    const aligned=Boolean(catalogue&&alignedQuestion(catalogue,question,isKnown))
    stableAlignment?.set(question,aligned)
    return aligned
  }
  return (question:Question):Eligibility=>{
    if(question.catalogue!==request.scope.catalogue||question.medium!==request.scope.medium||!question.refs.every(inCoverage)) return 'not-applicable'
    if(catalogue&&!urduQuestionAllowed(question,catalogue)) return 'excluded'
    if(question.reuse==='unknown'||question.verification!=='reviewed') return 'unverified'
    if(question.provenance==='private'&&(request.syllabus||request.pattern.kind!=='custom')) return 'unverified'
    if((catalogue?.status==='reviewed'||request.syllabus||request.pattern.kind!=='custom')&&
      (!catalogue||!hasAlignment(question)||!licensedQuestion(catalogue,question,request.scope))) return 'unverified'
    if(!request.syllabus) return 'eligible'
    if(!requested) return 'unverified'
    const local=question.textbookTask?.localReview
    const anchoredPages=local?(local.sourcePages??question.body.flatMap(block=>block.format==='source-crop'?[block.page]:[])):
      question.textbookTask?.sourcePages
    const pages=requested.id==='pectaa-mathematics-10-em-ncp23-1266'?(anchoredPages??[]).map(page=>page-2):[]
    const status=question.refs.map(ref=>ruleStatus(ref,question.type,question.provenance==='original',pages))
    return status.includes('excluded')?'excluded':status.includes('unverified')?'unverified':'eligible'
  }
}

export function matchesGroup(question:Question,group:QuestionGroup,position:number,custom=false) {
  if(!Number.isInteger(position)||position<0||position>=group.count) return false
  const constraint=group.slots?.[position]
  const refs=constraint?.refs
  const hasSkill=(skill:string)=>question.skills?.includes(skill)||
    custom&&(question.skills?.some(actual=>canonicalSkill(question.type,actual)===canonicalSkill(question.type,skill))||
      question.type==='prose'&&skill==='prose-explanation'&&!question.skills?.length)
  const legacyProseExplanation=custom&&question.medium==='ur'&&group.types.join()==='prose'&&!group.skills&&!group.slots
  return group.types.includes(question.type)&&(custom||question.marks===group.marks)&&
    !(legacyProseExplanation&&question.skills?.includes('summary'))&&
    (!group.skills||group.skills.every(hasSkill))&&
    (!constraint?.types||constraint.types.includes(question.type))&&
    (!constraint?.skills||constraint.skills.every(hasSkill))&&
    (!refs||question.refs.every(ref=>refs.some(scope=>contains(scope,ref))))&&
    (!(group.chapterOverride||group.chapters.length)||question.refs.every(ref=>group.chapters.includes(ref.chapter)))&&
    (!group.sourceRange||inSourceRange(question,group.sourceRange))&&
    (!custom||!group.objectiveTopic||matchesObjectiveTopic(question,group.objectiveTopic))
}

export function distinctChapter(group:QuestionGroup,question:Question) {
  return group.distinctChapters&&(group.distinctChapters===true||question.skills?.includes(group.distinctChapters))?
    question.refs[0].chapter:undefined
}

export const attemptedMarks=(pattern:Pattern)=>compilePattern(pattern).total

export class GenerationError extends Error {}

function random(seed:string) {
  let state=2166136261
  for(const character of seed) state=Math.imul(state^character.charCodeAt(0),16777619)
  return ()=>{
    state=(state+0x6d2b79f5)|0
    let value=Math.imul(state^(state>>>15),1|state)
    value=(value+Math.imul(value^(value>>>7),61|value))^value
    return ((value^(value>>>14))>>>0)/4294967296
  }
}

function shuffleOptions(question:Question, next:()=>number):Question {
  if(!question.options||question.textbookTask?.kind==='review-mcq'||question.languageSource) return question
  const options=question.options.map((body,index)=>({body,correct:index===question.answer}))
  for(let index=options.length-1;index>0;index--) {
    const other=Math.floor(next()*(index+1))
    ;[options[index],options[other]]=[options[other],options[index]]
  }
  return {...question,options:options.map(option=>option.body),answer:options.findIndex(option=>option.correct)}
}

export function generate(request:Selection,catalogue:Catalogue,rules:Syllabus|null,bank:Question[],recent:string[]=[],
  cache?:{signatures:WeakMap<Question,string>; alignments:WeakMap<Catalogue,WeakMap<Question,boolean>>}):GeneratedPaper {
  if(request.scope.catalogue!==catalogue.id || request.coverage.some(ref=>!knownCoordinate(catalogue,ref))) {
    throw new GenerationError('Select coverage from the selected curriculum.')
  }
  if(request.syllabus && (!rules||rules.id!==request.syllabus||!sameScope(rules.scope,request.scope)||
    !reviewedDocument(catalogue,request.scope,rules.authoritySource,rules.document,'syllabus'))) {
    throw new GenerationError('No reviewed official syllabus applies to this selection.')
  }
  if(request.pattern.kind!=='custom') {
    const official=request.pattern.official
    if(!official?.revision||!sameScope(request.scope,official.scope)||
      !reviewedDocument(catalogue,request.scope,official.source,official.document,patternSourceKind[request.pattern.kind])) {
      throw new GenerationError('No reviewed official pattern applies to this selection.')
    }
  }
  const compiled=compilePattern(request.pattern)
  if(catalogue.subject==='urdu'&&catalogue.grade===10&&compiled.sections.some(section=>section.some(({group})=>
    [...group.types,...group.skills??[],...group.slots?.flatMap(slot=>[...slot?.types??[],...slot?.skills??[]])??[]].includes('central-idea')))) {
    throw new GenerationError('Central-idea prompts are outside Grade 10 Urdu assessment.')
  }
  if(compiled.invalidChoice || compiled.displayed>100 || compiled.total>2000) throw new GenerationError('The selected paper pattern is invalid.')
  const slots=compiled.sections.flatMap((section,s)=>section.flatMap(({group},g)=>
    Array.from({length:group.count},(_,position)=>({s,g,group,position}))))
  if(Object.keys(request.locked).some(number=>Number(number)>slots.length)) throw new GenerationError('A locked question no longer has a slot.')
  const custom=request.pattern.kind==='custom'
  const bucketKey=(type:string,marks:number)=>custom?type:type+':'+marks
  const needed=new Set(slots.flatMap(({group})=>group.types.map(type=>bucketKey(type,group.marks))))
  const excluded=new Set([...request.exclude,...recent]), locked=new Set(Object.values(request.locked))
  const alignment=cache?.alignments.get(catalogue)??new WeakMap<Question,boolean>()
  cache?.alignments.set(catalogue,alignment)
  const evaluate=eligibilityFor(request,rules,catalogue,alignment)
  const identity=questionIdentities(bank,cache?.signatures)
  const excludedIdentities=new Set(bank.filter(q=>excluded.has(q.equivalent)).map(identity))
  const available=bank.filter(q=>needed.has(bucketKey(q.type,q.marks)) &&
    (request.difficulty==='mixed'||q.difficulty===request.difficulty) &&
    (!excludedIdentities.has(identity(q))||locked.has(q.id)) && evaluate(q)==='eligible')
    .sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)
  let visits=0
  const byTypeAndMarks=Object.groupBy(available,q=>bucketKey(q.type,q.marks))
  const byBucketAndChapter=Object.groupBy(available,q=>bucketKey(q.type,q.marks)+':'+q.refs[0].chapter)
  const matchingSlots=slots.map(({group,position})=>{
    const allowed=group.slots?.[position]?.refs?.map(ref=>ref.chapter)??group.chapters
    const chapters=[...new Set(allowed)]
    return [...new Set(group.types)].flatMap(type=>{
      const key=bucketKey(type,group.marks)
      return chapters.length?chapters.flatMap(chapter=>byBucketAndChapter[key+':'+chapter]??[]):byTypeAndMarks[key]??[]
    }).filter(q=>matchesGroup(q,group,position,custom))
  })
  const chapterShape=new Map(available.map(q=>[q,q.refs.map(ref=>ref.chapter).sort().join()]))
  const next=random(request.seed)
  const sets:PaperSet[]=[]
  const used=new Set<string>()
  for(let setIndex=0;setIndex<request.sets;setIndex++){
    const candidates=matchingSlots.map((items,index)=>{
      const fixed=setIndex===0?request.locked[index+1]:undefined
      const comparable=setIndex>0?sets[0].items[index].question:undefined
      const shape=comparable?.refs.map(ref=>ref.chapter).sort().join()
      const seen=new Set<string>()
      return items.filter(q=>{
        const key=identity(q)
        if(used.has(key)||fixed&&q.id!==fixed||comparable&&(q.type!==comparable.type||
          q.difficulty!==comparable.difficulty||chapterShape.get(q)!==shape)) return false
        const variant=JSON.stringify([key,q.type,q.difficulty,chapterShape.get(q),distinctChapter(slots[index].group,q)])
        if(seen.has(variant)) return false
        seen.add(variant)
        return true
      })
    })
    const order=slots.map((_,index)=>index).sort((a,b)=>candidates[a].length-candidates[b].length)
    const assigned=new Map<number,Question>()
    const owners=new Map<string,number>()
    const loads=new Map<string,number>()
    const rank=available.map(q=>[q.id,next()] as const)
    const randomRank=new Map(rank)
    const rankings=new Map<number,Question[]>()
    function matchWithChapters(depth:number):boolean {
      if(depth===order.length) return true
      const index=order[depth]
      const {s,g,group}=slots[index]
      const sorted=candidates[index].map(item=>({item,rank:score(item)})).sort((a,b)=>a.rank-b.rank)
      for(const {item} of sorted) {
        if(++visits>240000) throw new GenerationError('The selected pattern needs a more selective pool. Reduce overlapping groups or choose fewer questions.')
        const token=identity(item), chapter=distinctChapter(group,item)
        if(owners.has(token)||chapter&&[...assigned].some(([slot,q])=>slots[slot].s===s&&slots[slot].g===g&&distinctChapter(group,q)===chapter)) continue
        owners.set(token,index)
        assigned.set(index,item)
        for(const key of [item.refs[0].chapter,item.difficulty]) loads.set(key,(loads.get(key)??0)+1)
        if(matchWithChapters(depth+1)) return true
        for(const key of [item.refs[0].chapter,item.difficulty]) loads.set(key,(loads.get(key)??0)-1)
        owners.delete(token)
        assigned.delete(index)
      }
      return false
    }
    function match(index:number,visited:Set<string>):boolean {
      const sorted=rankings.get(index)??candidates[index].map(item=>({item,rank:score(item)}))
        .sort((a,b)=>a.rank-b.rank).map(entry=>entry.item)
      rankings.set(index,sorted)
      for(const item of sorted) {
        if(++visits>240000) throw new GenerationError('The selected pattern needs a more selective pool. Reduce overlapping groups or choose fewer questions.')
        const token=identity(item)
        if(visited.has(token)) continue
        visited.add(token)
        const owner=owners.get(token)
        if(owner!==undefined && !match(owner,visited)) continue
        owners.set(token,index)
        assigned.set(index,item)
        return true
      }
      return false
    }
    function score(q:Question) {
      return (loads.get(q.refs[0].chapter)??0)*2+(loads.get(q.difficulty)??0)+(randomRank.get(q.id)??0)
    }
    const exactChapters=slots.some(slot=>slot.group.distinctChapters)
    if(exactChapters&&(!candidates.every(items=>items.length)||!matchWithChapters(0))) {
      throw new GenerationError('The selected coverage cannot fill the board slots with distinct questions and chapters.')
    }
    for(const index of exactChapters?[]:order) {
      rankings.clear()
      if(!match(index,new Set())) {
        const {s,g,group}=slots[index]
        if(custom) {
          const title=group.label??request.pattern.sections[s].title
          const available=new Set(candidates[index].map(identity)).size
          throw new GenerationError(title+' ('+(group.skills??group.types).join(' / ')+'): cannot fill '+group.count+
            ' distinct questions. This slot has '+available+' eligible candidates within the selected coverage and filters.')
        }
        throw new GenerationError('Set '+String.fromCharCode(65+setIndex)+', section '+(s+1)+', group '+(g+1)+
          ' cannot fill '+group.count+' distinct '+group.types.join('/')+' slots at '+group.marks+
          ' marks. Expand eligible coverage, reduce the question count or relax difficulty/reuse limits.')
      }
      loads.clear()
      for(const q of assigned.values()) for(const key of [q.refs[0].chapter,q.difficulty]) loads.set(key,(loads.get(key)??0)+1)
    }
    sets.push({label:String.fromCharCode(65+setIndex),items:slots.map(({s,g,group},index)=>{
      const question=assigned.get(index)!
      used.add(identity(question))
      return {number:index+1,section:s,group:g,marks:group.marks,question:shuffleOptions(question,next)}
    })})
  }
  return {sets,total:compiled.total,request,catalogue,syllabus:rules}
}

export function answerKey(set:PaperSet) {
  return set.items.flatMap(({number,question})=>question.type==='mcq'&&question.answer!==undefined
    ?[{number,answer:String.fromCharCode(65+question.answer)}]:[])
}
