import { englishPattern } from '../academic/pectaa-2027/patterns'
import { compilePattern } from '../shared/assessment/pattern-layout'
import { languageHeading } from '../src/owner/assessment/render'
import { matchesGroup } from '../shared/assessment/engine'
import { matchesObjectiveTopic } from '../shared/assessment/mcq-topics'
import { inSourceRange, sourceNumber } from '../shared/assessment/source-location'
import type { Question } from '../shared/assessment/schema'
import { refineVocabulary } from '../worker/assessment/vocabulary'
import { describe, expect, it } from 'vitest'
import type { PaperSet } from '../shared/assessment/engine'
import type { PaperSnapshot } from '../shared/assessment/paper'
import { englishDuration, paperFileStem } from '../src/owner/assessment/formatting'

const a:PaperSet={label:'A',items:[]}
const b:PaperSet={label:'B',items:[]}
const paper=(title:string,sets:PaperSet[]=[a])=>({meta:{title},generated:{sets,total:30}} as PaperSnapshot)

describe('assessment output formatting',()=>{
  it.each([
    [40,'40 Minutes'],[60,'1 Hour'],[90,'1½ Hours'],[120,'2 Hours'],[150,'2½ Hours'],[180,'3 Hours'],
    [61,'1 Hour 1 Minute'],[75,'1 Hour 15 Minutes'],[125,'2 Hours 5 Minutes'],
  ] as const)('formats an exact duration of %i minutes',(minutes,formatted)=>{
    expect(englishDuration(minutes)).toBe(formatted)
  })

  it('uses a safe title and adds suffixes only for the selected output',()=>{
    expect(paperFileStem(paper('Maths 1'),a,false,false)).toBe('Maths_1_30_Marks')
    expect(paperFileStem(paper('Maths 1'),a,true,false)).toBe('Maths_1_30_Marks_MCQ_Answer_Key')
    expect(paperFileStem(paper('Maths 1'),a,false,true)).toBe('Maths_1_30_Marks_Two_Copies')
    expect(paperFileStem(paper(' اردو:  پرچہ / ۱? ',[a,b]),b,true,false)).toBe('اردو_پرچہ_۱_30_Marks_Set_B_MCQ_Answer_Key')
    expect(paperFileStem(paper('... <>?'),a,false,false)).toBe('Test_30_Marks')
  })
})

describe('adapted vocabulary edits',()=>{
  it('keeps four distinct options and the same correct index, while preserving authentic questions',()=>{
    const text=(value:string)=>({format:'text' as const,lang:'en' as const,text:value})
    const question={type:'mcq',medium:'en',skills:['meaning'],languageSource:{kind:'adapted',id:'fixture'},
      body:[text('The word elevated means:')],options:[
        [text('lowered to a weaker or inferior position')],
        [text('raised to a higher level or position; important or noble in status')],
        [text('broken into tiny pieces by sudden force')],
        [text('delayed indefinitely without explanation')],
      ],answer:1} as Question
    const result=refineVocabulary(question)
    expect(result.answer).toBe(1)
    expect(result.options?.[result.answer!]).toEqual([text('raised to a higher position')])
    expect(new Set(result.options?.map(option=>JSON.stringify(option))).size).toBe(4)
    const authentic={...question,languageSource:{id:'fixture',kind:'textbook' as const}}
    expect(refineVocabulary(authentic)).toBe(authentic)
  })
})


describe('assessment source and topic filters',()=>{
  const question={type:'mcq',marks:1,verification:'reviewed',provenance:'textbook',refs:[{chapter:'unit-1',topic:'sets',exercise:'ex-1-2',item:'q-7'}],
    evidence:{source:'book',page:'PDF p. 40'},skills:['grammar','noun']} as Question

  it('uses reviewed serials and exercise slugs without treating a PDF page as a serial',()=>{
    expect(inSourceRange(question,{from:7,to:8,exercise:'1.2'})).toBe(true)
    expect(inSourceRange(question,{from:7,to:7,exercise:'1-1'})).toBe(false)
    expect(sourceNumber({...question,refs:[{chapter:'unit-1'}]})).toBeUndefined()
    expect(sourceNumber({...question,verification:'unverified'})).toBeUndefined()
  })

  it('filters by explicit classifications without changing verified board slots',()=>{
    const group={types:['mcq'],count:1,attempt:1,marks:1,chapters:[],objectiveTopic:'noun'}
    expect(matchesGroup(question,group,0,true)).toBe(true)
    expect(matchesGroup({...question,skills:['grammar']},group,0,true)).toBe(false)
    expect(matchesGroup({...question,skills:['grammar']},group,0,false)).toBe(true)
    expect(matchesObjectiveTopic(question,'topic-sets')).toBe(true)
    expect(matchesObjectiveTopic({...question,skills:['simile-metaphor']},'simile')).toBe(false)
  })
})


it('prints one marks calculation for each official English alternative section',()=>{
  const pattern={...englishPattern,kind:'board' as const}
  const official={generated:{catalogue:{subject:'english'},request:{pattern,scope:{medium:'en'}}}} as PaperSnapshot
  const {sections}=compilePattern(pattern)
  expect([3,4,7].map(index=>languageHeading(official,index,sections[index]))).toEqual([
    {title:'Q4',marks:'1 × 5 = 5',separateMarks:false},
    {title:'Q5',marks:'1 × 15 = 15',separateMarks:false},
    {title:'Q8',marks:'1 × 8 = 8',separateMarks:false},
  ])
})
