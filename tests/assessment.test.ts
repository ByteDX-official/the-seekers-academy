import { describe, expect, it } from 'vitest'
import { answerKey, attemptedMarks, eligibility, generate } from '../shared/assessment/engine'
import type { Catalogue, Pattern, Question, Selection, Source, Syllabus } from '../shared/assessment/schema'
import { dataset, math, pattern, question } from '../shared/assessment/schema'
import { defaultPattern } from '../shared/assessment/practice-pattern'
import { originalQuestions, practiceCatalogues } from '../worker/assessment/practice'

const catalogue=practiceCatalogues[0]
const coverage=catalogue.chapters.map(chapter=>({chapter:chapter.id}))
function selection(overrides:Partial<Selection>={}):Selection {
  return {scope:{catalogue:catalogue.id,session:'2026-27',exam:2027,medium:'en'},coverage,pattern:defaultPattern,
    difficulty:'mixed',seed:'assessment-fixture',recent:0,sets:1,locked:{},exclude:[],...overrides}
}
const bank=originalQuestions(catalogue.id,'en')
const inspected:Source={id:'fictional-board-test',authority:'Local test fixture',title:'Fictional eligibility specimen',
  url:'https://example.com/specimen',retrieved:'2026-01-01',revision:'fixture',pages:'2–4',reuse:'metadata-only',verification:'reviewed'}
const reviewed:Catalogue={...catalogue,status:'reviewed',sources:[inspected]}
const rules:Syllabus={id:'rule-fixture',scope:selection().scope,authoritySource:inspected.id,revision:'2',rules:[
  {ref:{chapter:'strand-1'},effect:'include'},
  {ref:{chapter:'strand-1',exercise:'ex-1',item:'q-2',part:'b'},effect:'exclude'},
]}
describe('Assessment academic constraints',()=>{
  it('fails closed on unverified, narrower or cross-concept official coverage',()=>{
    const request=selection({syllabus:rules.id})
    const good={...bank[0],refs:[{chapter:'strand-1',exercise:'ex-1',item:'q-2',part:'a'}]}
    const excluded={...good,refs:[{...good.refs[0],part:'b'}]}
    expect(eligibility(good,request,rules)).toBe('eligible')
    expect(eligibility(excluded,request,rules)).toBe('excluded')
    expect(eligibility(excluded,selection(),rules)).toBe('eligible')
    expect(eligibility({...good,refs:[{chapter:'strand-1',exercise:'ex-1',item:'q-2'}]},request,rules)).toBe('unverified')
    expect(eligibility({...good,refs:[...good.refs,{chapter:'strand-2'}]},request,rules)).toBe('unverified')
    expect(eligibility({...good,verification:'unverified'},request,rules)).toBe('unverified')
    expect(eligibility(good,request,{...rules,scope:{...rules.scope,session:'2027-28',exam:2028}})).toBe('unverified')
    expect(()=>generate(request,catalogue,rules,[good])).toThrow('No reviewed official syllabus')
    const exact:Pattern={kind:'custom',title:'One question',duration:20,sections:[{title:'A',instructions:'',
      groups:[{count:1,attempt:1,marks:1,types:['mcq'],chapters:[]}]}]}
    const result=generate({...request,pattern:exact},reviewed,rules,[good])
    expect(result.syllabus?.revision).toBe('2')
  })
  it('requires evidence for official labels and refuses invalid choice totals',()=>{
    expect(pattern.safeParse({...defaultPattern,kind:'board'}).success).toBe(false)
    const invalid={...defaultPattern,sections:[{title:'Choice',instructions:'',groups:[{count:3,attempt:4,marks:2,types:['short']}]}]}
    expect(pattern.safeParse(invalid).success).toBe(false)
    expect(attemptedMarks({...defaultPattern,sections:[{title:'Choice',instructions:'',groups:[{count:8,attempt:5,marks:2,types:['short'],chapters:[]}]}]})).toBe(10)
  })
  it('validates bounded structured notation, metadata and authorized source reuse',()=>{
    expect(math.safeParse({kind:'matrix',rows:[['1','2'],['3']]}).success).toBe(false)
    expect(question.safeParse({...bank[0],provenance:'official',reuse:'unknown'}).success).toBe(false)
    expect(question.safeParse({...bank[0],answer:4}).success).toBe(false)
    expect(dataset.safeParse({schemaVersion:2,questions:[]}).success).toBe(false)
  })
})
describe('Assessment generation',()=>{
  it('generates 5 MCQ, 5 short and 2 long, retains shuffled answer keys and balances chapters',()=>{
    const request=selection()
    const result=generate(request,catalogue,null,bank)
    expect(generate(request,catalogue,null,[...bank].reverse())).toEqual(result)
    expect(result.total).toBe(25)
    const items=result.sets[0].items
    expect(items.map(item=>item.question.type)).toEqual([...Array(5).fill('mcq'),...Array(5).fill('short'),'long','long'])
    expect(new Set(items.map(item=>item.question.refs[0].chapter)).size).toBeGreaterThan(2)
    const answers=answerKey(result.sets[0])
    expect(answers).toHaveLength(5)
    for(const item of items.slice(0,5)) {
      const original=bank.find(question=>question.id===item.question.id)!
      expect(item.question.options?.[item.question.answer!]).toEqual(original.options?.[original.answer!])
    }
  })
  it('supports locks, manual slot selection, replacement, recent avoidance and explicit shortages',()=>{
    const result=generate(selection(),catalogue,null,bank)
    const item=result.sets[0].items[0]
    const chosen=bank.find(q=>q.type==='mcq'&&q.id!==item.question.id)!
    const changed=generate(selection({locked:{1:chosen.id},exclude:[item.question.equivalent]}),catalogue,null,bank)
    expect(changed.sets[0].items[0].question.id).toBe(chosen.id)
    expect(changed.sets[0].items.some(q=>q.question.id===item.question.id)).toBe(false)
    expect(()=>generate(selection(),catalogue,null,bank,bank.map(q=>q.equivalent))).toThrow(/cannot fill/u)
    expect(()=>generate(selection({locked:{101:chosen.id}}),catalogue,null,bank)).toThrow(/slot/u)
  })
  it('uses distinct equivalent sets with matching slot type, chapter and difficulty',()=>{
    const sets=generate(selection({sets:3}),catalogue,null,bank).sets
    expect(sets.map(set=>set.label)).toEqual(['A','B','C'])
    const signature=(item:Question)=>[item.type,item.difficulty,item.refs.map(ref=>ref.chapter)]
    expect(sets[1].items.map(item=>signature(item.question))).toEqual(sets[0].items.map(item=>signature(item.question)))
    expect(sets[2].items.map(item=>signature(item.question))).toEqual(sets[0].items.map(item=>signature(item.question)))
    expect(new Set(sets.flatMap(set=>set.items.map(item=>item.question.equivalent))).size).toBe(36)
  })
  it('checks each original mathematics MCQ answer in all authored variants',()=>{
    const formula=[
      (n:number)=>Math.sqrt(n*n),(n:number)=>n+n+1,(n:number)=>(3*n/3)*7,(n:number)=>(2*n)/2,
      (n:number)=>n*4-2,(n:number)=>[n,n+2,n+4,n+6].reduce((a,b)=>a+b,0)/4,
      (n:number)=>Math.hypot(4*n,3*n),(n:number)=>(n+2)*2,
    ]
    for(const variant of ['en','ur','bilingual'] as const) {
      const samples=originalQuestions(catalogue.id,variant).filter(item=>item.type==='mcq')
      expect(samples).toHaveLength(96)
      for(const item of originalQuestions(catalogue.id,variant)) expect(question.safeParse(item).success,item.id).toBe(true)
      for(const item of samples) {
        const [,strand,index]=item.equivalent.split('-')
        expect(item.options?.[item.answer!][0]).toMatchObject({text:String(formula[Number(strand)-1](Number(index)+3))})
      }
    }
  })
  it('has original language items with linked comprehension, differentiated categories and no official claims',()=>{
    for(const [id,medium] of [['english-ssc2-practice','en'],['urdu-ssc2-practice','ur']] as const) {
      const options=originalQuestions(id,medium)
      expect(options).toHaveLength(216)
      for(const item of options) expect(question.safeParse(item).success,item.id).toBe(true)
      expect(options.filter(q=>q.type==='comprehension'&&q.body.length>1)).toHaveLength(24)
      expect(options.every(q=>q.provenance==='original'&&q.evidence===undefined)).toBe(true)
    }
  })
})
