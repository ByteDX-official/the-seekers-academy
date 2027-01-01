import type { QuestionGroup } from '../../../shared/assessment/schema'
import { Field } from '../../ui'

type Range=NonNullable<QuestionGroup['sourceRange']>
export default function SourceRangeFields({value,change,exercise=false}:{
  value?:Range;change:(value?:Range)=>void;exercise?:boolean
}) {
  return <div className="assessment-fields">
    {(['from','to'] as const).map(bound=><Field key={bound} label={bound==='from'?'First textbook number':'Last textbook number'}>
      <input type="number" min={1} max={9999} value={value?.[bound]??''} onChange={event=>{
        const number=event.target.valueAsNumber
        change(Number.isInteger(number)?{from:1,to:9999,...value,[bound]:number}:undefined)
      }}/>
    </Field>)}
    {exercise&&<Field label="Exercise ID (optional)">
      <input placeholder="ex-1" value={value?.exercise??''} onChange={event=>change({
        from:1,to:9999,...value,exercise:event.target.value||undefined,
      })}/>
    </Field>}
  </div>
}
