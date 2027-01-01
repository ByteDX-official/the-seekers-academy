import { scope2027, urduCatalogue } from '../academic/pectaa-2027/textbooks'
import { pectaaPatterns, pectaaSyllabuses } from '../worker/assessment/pectaa'
import { duplicateQuestionIds } from '../shared/assessment/question-identity'
import { describe, expect, it } from 'vitest'
import { answerKey, attemptedMarks, eligibility, generate } from '../shared/assessment/engine'
import { compilePattern } from '../shared/assessment/pattern-layout'
import { expressionTree } from '../shared/assessment/notation'
import { latestSyllabus, reviewedDocument } from '../shared/assessment/provenance'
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
const book:Source={id:'fictional-textbook',authority:'Local test fixture',title:'Fictional textbook specimen',
  retrieved:'2026-01-01',revision:'fixture',pages:'2–4',reuse:'metadata-only',verification:'reviewed',sha256:'a'.repeat(64),
  academic:{kind:'textbook',jurisdiction:catalogue.jurisdiction,grade:10,subject:'mathematics',medium:'en',edition:'fictional-edition',
    deliveredBy:'private-attachment'}}
const inspected:Source={...book,id:'fictional-syllabus',sha256:'b'.repeat(64),
  academic:{...book.academic!,kind:'syllabus',session:'2026-27',exam:2027}}
const reviewed:Catalogue={...catalogue,status:'reviewed',curriculumVersion:'fictional-curriculum',
  textbooks:[{id:'fictional-edition',medium:'en',source:book.id}],sources:[book],
  chapters:catalogue.chapters.map((chapter,index)=>index===0?{...chapter,detail:['a','b'].map(part=>({
    chapter:chapter.id,exercise:'ex-1',item:'q-2',part,
  }))}:chapter)}
const rules:Syllabus={id:'rule-fixture',scope:selection().scope,authoritySource:inspected.id,document:inspected,revision:'2',rules:[
  {ref:{chapter:'strand-1'},effect:'include'},
  {ref:{chapter:'strand-1',exercise:'ex-1',item:'q-2',part:'b'},effect:'exclude'},
]}
const aligned={curriculumVersion:'fictional-curriculum',edition:'fictional-edition',textbook:book.id,pages:'3',reviewed:'2026-01-01'}
describe('Assessment academic constraints',()=>{
  it('fails closed on unverified, narrower or cross-concept official coverage',()=>{
    const request=selection({syllabus:rules.id})
    const good={...bank[0],alignment:aligned,refs:[{chapter:'strand-1',exercise:'ex-1',item:'q-2',part:'a'}]}
    const excluded={...good,refs:[{...good.refs[0],part:'b'}]}
    expect(eligibility(good,request,rules,reviewed)).toBe('eligible')
    expect(eligibility(excluded,request,rules,reviewed)).toBe('excluded')
    expect(eligibility(excluded,selection(),rules)).toBe('eligible')
    expect(eligibility({...good,refs:[{chapter:'strand-1',exercise:'ex-1',item:'q-2'}]},request,rules,reviewed)).toBe('unverified')
    expect(eligibility({...good,refs:[...good.refs,{chapter:'strand-2'}]},request,rules,reviewed)).toBe('unverified')
    expect(eligibility({...good,verification:'unverified'},request,rules,reviewed)).toBe('unverified')
    expect(eligibility(good,request,{...rules,scope:{...rules.scope,session:'2027-28',exam:2028}},reviewed)).toBe('unverified')
    expect(()=>generate(request,catalogue,rules,[good])).toThrow('No reviewed official syllabus')
    const exact:Pattern={kind:'custom',title:'One question',duration:20,sections:[{title:'A',instructions:'',
      groups:[{count:1,attempt:1,marks:1,types:['mcq'],chapters:[]}]}]}
    const result=generate({...request,pattern:exact},reviewed,rules,[good])
    expect(result.syllabus?.revision).toBe('2')
    expect(()=>generate({...request,pattern:exact},reviewed,rules,[{...good,alignment:undefined}])).toThrow(/cannot fill/u)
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

describe('Source scope, pairing and document notation',()=>{
  it('selects the sole reviewed syllabus chain and rejects a broken chain or scope mismatch',()=>{
    const scope=selection().scope
    const latest={...rules,id:'revised',revision:'3',previous:rules.id,document:{...inspected,sha256:'c'.repeat(64)}}
    expect(latestSyllabus(reviewed,scope,[latest,rules])?.id).toBe('revised')
    expect(latestSyllabus(reviewed,scope,[latest])).toBeNull()
    expect(latestSyllabus(reviewed,scope,[{...latest,previous:undefined},rules])).toBeNull()
    expect(reviewedDocument(reviewed,scope,inspected.id,{...inspected,sha256:undefined},'syllabus')).toBe(false)
    expect(reviewedDocument(reviewed,{...scope,medium:'ur'},inspected.id,inspected,'syllabus')).toBe(false)
    expect(reviewedDocument(reviewed,{...scope,session:'2027-28',exam:2028},inspected.id,inspected,'syllabus')).toBe(false)
    expect(reviewedDocument(reviewed,scope,inspected.id,inspected,'mock')).toBe(false)
  })

  it('pairs exact slots and counts only the attempted branches of a nested choice',()=>{
    const g={count:1,attempt:1,marks:1,types:['mcq'],chapters:[]}
    const typed=pattern.parse({kind:'custom',title:'Nested local fixture',duration:20,sections:[{title:'One',instructions:'',groups:[
      {...g,count:2,attempt:2,slots:[{refs:[{chapter:'strand-1'}]},{refs:[{chapter:'strand-2'}]}]},
    ],choices:[{title:'Either',attempt:1,options:[
      {title:'Direct',groups:[g]},
      {title:'Nested',groups:[],choices:[{title:'One of two',attempt:1,options:[
        {title:'First',groups:[g]},{title:'Second',groups:[g]},
      ]}]},
    ]}]}]})
    const generated=generate(selection({pattern:typed}),catalogue,null,bank)
    expect(generated.total).toBe(3)
    expect(generated.sets[0].items).toHaveLength(5)
    expect(generated.sets[0].items.slice(0,2).map(item=>item.question.refs[0].chapter)).toEqual(['strand-1','strand-2'])
    expect(compilePattern(typed).sections[0][2].headings.map(item=>item.kind)).toEqual(['option','choice','option'])
    expect(pattern.safeParse({...typed,sections:typed.sections.map(section=>({...section,groups:[],choices:[
      {title:'Unequal',attempt:1,options:[{title:'First',groups:[g]},{title:'Second',groups:[{...g,marks:2}]}]},
    ]}))}).success).toBe(false)
  })

  it('validates editable composite equations and checks determinant dimensions',()=>{
    const token=(value:string)=>({kind:'token',value})
    const found=math.parse({kind:'formula',tree:{kind:'fraction',numerator:{
      kind:'determinant',rows:[[token('x'),token('1')],[token('2'),token('3')]],
    },denominator:{kind:'root',value:token('x'),degree:token('3')}}})
    expect(expressionTree(found)).toMatchObject({kind:'fraction',numerator:{kind:'determinant'},denominator:{kind:'root'}})
    expect(math.safeParse({kind:'determinant',rows:[['1','2','3'],['4','5','6']]}).success).toBe(false)
    let tree:unknown=token('x')
    for(let depth=0;depth<8;depth++) tree={kind:'root',value:tree}
    expect(math.safeParse({kind:'formula',tree}).success).toBe(false)
  })
})

describe('question identity',()=>{
  it('preserves diagrams and numbered source parts while normalizing equation wrappers',()=>{
    const fixture=bank.find(item=>item.type==='short')!
    const key={chapter:fixture.refs[0].chapter,exercise:'ex-1-2',item:'q-7',part:'part-1'}
    const first:Question={...fixture,provenance:'textbook',
      alignment:{curriculumVersion:'fixture',edition:'fixture',textbook:'fixture',pages:'1',reviewed:'2026-01-01'},
      refs:[key],body:[{format:'math',expression:{kind:'fraction',rows:[['x+1','2']]}}]}
    const alias:Question={...first,id:'same-source',body:[{format:'math',expression:{kind:'formula',tree:{
      kind:'fraction',numerator:{kind:'row',items:['x','+','1'].map(value=>({kind:'token',value}))},
      denominator:{kind:'token',value:'2'},
    }}}]}
    const part={...alias,id:'another-part',refs:[{...key,part:'part-2'}]}
    const diagram={...alias,id:'diagram-version',body:[...alias.body,{format:'diagram' as const,alt:'A segment',
      lines:[[0,0,2,2]] as [number,number,number,number][]}]}
    expect(duplicateQuestionIds([first,alias,part,diagram])).toEqual([[first.id,alias.id].sort()])
  })

  it('joins language aliases through normalized wording and reordered choices',()=>{
    const original=bank.find(item=>item.type==='mcq')!
    const stem={format:'text' as const,lang:'en' as const,text:'A fictional vocabulary question'}
    const first={...original,body:[stem]}
    const alias={...first,id:'alias',equivalent:'alias',body:[{...stem,text:'A fictional   vocabulary question'}],
      options:first.options!.slice().reverse(),answer:first.options!.length-1-first.answer!}
    const chain={...first,id:'alias-two',equivalent:'alias',body:[{...stem,text:'A second wording'}]}
    expect(duplicateQuestionIds([first,alias,chain])).toEqual([[first.id,alias.id,chain.id].sort()])
    const differentAnswer={...alias,id:'different-answer',equivalent:'different-answer',answer:alias.answer===0?1:0}
    expect(duplicateQuestionIds([first,differentAnswer])).toEqual([])
  })
})

it('excludes restored Grade 10 Urdu central-idea records in both selection modes',()=>{
  const scope=scope2027(urduCatalogue)
  const official=pectaaPatterns.find(row=>row.id==='pectaa-1266-urdu-board')!.value
  const rules=pectaaSyllabuses.find(row=>row.value.scope.catalogue===urduCatalogue.id)!.value
  const chapter={chapter:'unit-3'}
  const candidate:Question={...bank[0],catalogue:urduCatalogue.id,medium:'ur',type:'prose',skills:['central-idea'],refs:[chapter]}
  for(const pattern of [official,defaultPattern]) {
    expect(eligibility(candidate,selection({scope,pattern,coverage:[chapter],syllabus:rules.id}),rules,urduCatalogue)).toBe('excluded')
  }
})
