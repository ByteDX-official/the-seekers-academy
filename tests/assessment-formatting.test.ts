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
