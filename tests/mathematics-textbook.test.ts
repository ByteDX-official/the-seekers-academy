import { describe, expect, it } from 'vitest'
import { mathematicsCatalogue, mathematicsSyllabus, mathematicsBoardPattern } from '../academic/pectaa-2027/mathematics'
import { eligibility, generate } from '../shared/assessment/engine'
import { licensedQuestion } from '../shared/assessment/provenance'
import { mathematicsMix, mathematicsSelectionItem, questionPlacements } from '../shared/assessment/textbook-math'
import { question } from '../shared/assessment/schema'
import type { Question, Selection } from '../shared/assessment/schema'
import { mathExclusions } from '../academic/pectaa-2027/exclusions'
import { mathFormattingFixtures } from './math-textbook-fixtures'

const catalogue=mathematicsCatalogue
const rules=mathematicsSyllabus
const fixtures=mathFormattingFixtures()
const board:Selection={
  scope:rules.scope,syllabus:rules.id,coverage:catalogue.chapters.map(({id:chapter})=>({chapter})),
  pattern:mathematicsBoardPattern,difficulty:'mixed',seed:'formatting-proof',recent:0,sets:1,locked:{},exclude:[],
}

function pool(questions:Question[]) {
  return questions.flatMap(q=>questionPlacements({...q,skills:[q.textbookTask?.kind==='review-mcq'?'math-review':'math-conceptual']}))
}

describe('Mathematics English-medium textbook intake and selection',()=>{
  it('keeps facsimiles private and holds unlabelled fragments on omitted topic pages',()=>{
    const row=fixtures.find(item=>item.refs[0].chapter==='unit-1'&&item.textbookTask?.kind==='exercise')!
    const crop={format:'source-crop' as const,alt:'Fictional test fragment',page:11,width:2,height:2,
      png:'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAAAAABX3VL4AAAADklEQVR4nGP8z8DEwAAABQ0BA7hKXG8AAAAASUVORK5CYII='}
    const source=question.parse({...row,body:[crop],reuse:'private',evidence:{source:row.evidence!.source,page:'Fictional crop'},
      refs:[{chapter:'unit-1',exercise:'ex-1-2',item:'q-1'}],textbookTask:{...row.textbookTask!,localReview:{}}})
    expect(mathematicsSelectionItem(catalogue,source)).toBe(false)
    expect(mathematicsSelectionItem(catalogue,source,true)).toBe(true)
    expect(eligibility(source,board,rules,catalogue)).toBe('eligible')
    expect(eligibility({...source,body:[{...crop,page:13}]},board,rules,catalogue)).toBe('unverified')
    expect(eligibility({...source,refs:[{chapter:'unit-1',exercise:'ex-1-3',item:'q-2'}]},board,rules,catalogue)).toBe('excluded')
    expect(question.safeParse({...source,body:[{...crop,width:3}]}).success).toBe(false)
  })

  it('retains every recorded Notice 1266 exclusion',()=>{
    expect(mathExclusions).toHaveLength(207)
    expect(rules.rules.filter(rule=>rule.effect==='exclude').map(rule=>rule.ref)).toEqual(mathExclusions.map(row=>row.ref))
  })
  it('requires real source pages for a private structured item and still applies topical and numbered exclusions',()=>{
    const row=fixtures.find(item=>item.refs[0].chapter==='unit-1'&&item.textbookTask?.kind==='exercise')!
    const source=question.parse({...row,reuse:'private',evidence:{source:row.evidence!.source,page:'Fictional page'},
      refs:[{chapter:'unit-1',exercise:'ex-1-2',item:'q-1'}],body:[{format:'inline',runs:[
        {format:'text',text:'Editable example '},
        {format:'math',expression:{kind:'formula',tree:{kind:'accent',style:'vector',value:{kind:'token',value:'AB'}}}},
      ]}],textbookTask:{...row.textbookTask!,localReview:{sourcePages:[11]}}})
    expect(mathematicsSelectionItem(catalogue,source)).toBe(false)
    expect(mathematicsSelectionItem(catalogue,source,true)).toBe(true)
    expect(eligibility(source,board,rules,catalogue)).toBe('eligible')
    const moved={...source,textbookTask:{...source.textbookTask!,localReview:{sourcePages:[13]}}}
    expect(eligibility(moved,board,rules,catalogue)).toBe('unverified')
    expect(question.safeParse({...moved,textbookTask:{...moved.textbookTask,localReview:{sourcePages:[]}}}).success).toBe(false)
    expect(eligibility({...source,refs:[{chapter:'unit-1',exercise:'ex-1-3',item:'q-2'}]},board,rules,catalogue)).toBe('excluded')
    const example={...source,refs:[{chapter:'unit-9',section:'worked-examples',item:'q-4'}],
      textbookTask:{...source.textbookTask!,kind:'example' as const,localReview:{sourcePages:[161]}}}
    expect(eligibility(example,board,rules,catalogue)).toBe('eligible')
    const review={...source,refs:[{chapter:'unit-1',exercise:'review-1',item:'q-21'}],
      textbookTask:{...source.textbookTask!,kind:'review-subjective' as const,localReview:{sourcePages:[22]}}}
    expect(eligibility(review,board,rules,catalogue)).toBe('eligible')
    expect(eligibility({...review,refs:[{chapter:'unit-1',section:'worked-examples',item:'q-21'}]},board,rules,catalogue)).toBe('excluded')
  })

  it('accepts exact edition-scoped rights evidence and rejects unapproved, wrong-file, theory and synthetic records',()=>{
    const q=fixtures.find(item=>item.textbookTask?.kind==='exercise')!
    expect(mathematicsSelectionItem(catalogue,q)).toBe(true)
    expect(mathematicsSelectionItem(catalogue,{...q,reuse:'original'})).toBe(false)
    expect(licensedQuestion(catalogue,{...q,evidence:{...q.evidence!,document:undefined}})).toBe(false)
    expect(mathematicsSelectionItem(catalogue,{...q,evidence:{...q.evidence!,document:{...q.evidence!.document!,sha256:'0'.repeat(64)}}})).toBe(false)
    expect(mathematicsSelectionItem(catalogue,{...q,textbookTask:{...q.textbookTask!,assessment:'theory'}})).toBe(false)
    expect(mathematicsSelectionItem(catalogue,{...q,textbookTask:undefined})).toBe(false)
    expect(mathematicsSelectionItem(catalogue,{...q,refs:[{...q.refs[0],item:'q-001'}]})).toBe(false)
  })

  it('accepts licensed structured blocks and anchored diagrams through the regular contract',()=>{
    const q=fixtures.find(item=>item.textbookTask?.kind==='exercise')!
    const crop={format:'source-crop' as const,alt:'Fictional approved diagram',page:11,width:2,height:2,role:'diagram' as const,
      png:'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAAAAABX3VL4AAAADklEQVR4nGP8z8DEwAAABQ0BA7hKXG8AAAAASUVORK5CYII='}
    const row=question.parse({...q,textbookTask:{...q.textbookTask!,sourcePages:[11]},body:[
      {format:'inline',runs:[{format:'text',text:'Fictional editable stem'}]},
      {format:'table',rows:[['x','y'],['2','3']]},crop,
    ]})
    expect(mathematicsSelectionItem(catalogue,row)).toBe(true)
    expect(question.safeParse({...row,body:[{...crop,page:12}]}).success).toBe(false)
    expect(question.safeParse({...row,body:[{...crop,png:Buffer.concat([Buffer.from(crop.png,'base64'),Buffer.from('trailing')]).toString('base64')}]}).success).toBe(false)
    expect(question.safeParse({...row,reuse:'private'}).success).toBe(false)
    expect(mathematicsSelectionItem(catalogue,{...row,evidence:{...row.evidence!,document:undefined}})).toBe(false)
  })

  it('keeps review MCQ part numbers and excludes deleted review, exercise, example and topic coordinates',()=>{
    const review=fixtures.find(q=>q.refs[0].chapter==='unit-5'&&q.textbookTask?.kind==='review-mcq')!
    expect(eligibility(review,board,rules,catalogue)).toBe('eligible')
    expect(eligibility({...review,refs:[{...review.refs[0],part:'part-7'}]},board,rules,catalogue)).toBe('excluded')
    const subjective=fixtures.find(q=>q.refs[0].chapter==='unit-3'&&q.type==='subjective')!
    for(const ref of [
      {chapter:'unit-3',exercise:'ex-3-4',item:'q-2',part:'part-2'},
      {chapter:'unit-3',section:'worked-examples',item:'q-12'},
      {chapter:'unit-3',topic:'section-3-7'},
      {chapter:'unit-3',exercise:'review-3',item:'q-3',part:'part-4'},
    ]) {
      expect(eligibility({...subjective,refs:[ref]},board,rules,catalogue)).toBe('excluded')
    }
    const narrowed={...board,coverage:[{chapter:'unit-2'}]}
    expect(eligibility(review,narrowed,rules,catalogue)).toBe('not-applicable')
  })

  it('shares one identity across short and long placements and preserves the official 15-MCQ review mix',()=>{
    const candidate=fixtures.find(q=>q.type==='subjective')!
    const placements=questionPlacements(candidate)
    expect(placements.map(row=>[row.type,row.marks])).toEqual([['short',2],['long',4],['long',5]])
    expect(new Set(placements.map(item=>item.equivalent)).size).toBe(1)
    const available=pool(fixtures)
    const result=generate(mathematicsMix(board,catalogue,rules,available,[]),catalogue,rules,available)
    const selected=result.sets[0].items
    expect(result.total).toBe(75)
    expect(selected.filter(item=>item.question.textbookTask?.kind==='review-mcq')).toHaveLength(13)
    expect(selected.filter(item=>item.question.textbookTask?.kind==='conceptual-mcq')).toHaveLength(2)
    expect(new Set(selected.map(item=>item.question.equivalent)).size).toBe(52)
    const review=selected.find(item=>item.question.textbookTask?.kind==='review-mcq')!
    expect(review.question.options).toEqual(fixtures.find(row=>row.id===review.question.id)?.options)
    expect(review.question.answer).toBe(fixtures.find(row=>row.id===review.question.id)?.answer)
    expect(()=>mathematicsMix(board,catalogue,rules,available.filter(q=>q.textbookTask?.kind!=='conceptual-mcq'),[]))
      .toThrow(/12–13 approved review MCQs/u)
  })
})
