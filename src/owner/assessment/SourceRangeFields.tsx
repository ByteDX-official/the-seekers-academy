import { useTranslation } from 'react-i18next'
import { categoryId } from '../../../shared/assessment/categories'
import type { QuestionGroup } from '../../../shared/assessment/schema'
import { Field } from '../../ui'

type Range=NonNullable<QuestionGroup['sourceRange']>
export function numberFilter(group:QuestionGroup,subject:string) {
  switch(categoryId(group)) {
    case 'translation:urdu-passage': return {label:'Original paragraph number',max:40}
    case 'grammar:word-pair': return {label:'Original pair number',max:78}
    case 'translation:english-passage': return {label:'Paragraph number or verified source sequence',max:9999}
    default: return {label:'Question number',max:9999,exercise:subject==='mathematics'||categoryId(group)==='grammar:reported-speech'}
  }
}
export default function SourceRangeFields({value,change,filter,exercise=filter.exercise}:{
  value?:Range;change:(value?:Range)=>void;filter:ReturnType<typeof numberFilter>;exercise?:boolean
}) {
  const {t}=useTranslation()
  return <div className="assessment-fields">
    {(['from','to'] as const).map(bound=><Field key={bound} label={filter.label+' — '+(bound==='from'?'from':'to')}>
      <input type="number" min={1} max={filter.max} value={value?.[bound]??''} onChange={event=>{
        const number=event.target.valueAsNumber
        if(Number.isInteger(number)&&number>=1&&number<=filter.max)
          change({from:1,to:filter.max,...value,[bound]:number})
        else if(!event.target.value&&value) change({...value,[bound]:bound==='from'?1:filter.max})
      }}/>
    </Field>)}
    {exercise&&<Field label="Exercise (optional)">
      <input placeholder="Exercise number or source ID" value={value?.exercise??''} onChange={event=>change({
        from:1,to:filter.max,...value,exercise:event.target.value.toLowerCase().replaceAll('.','-').replace(/[^a-z0-9-]/gu,'')||undefined,
      })}/>
    </Field>}
    <button type="button" className="button outline" disabled={!value} onClick={()=>change(undefined)}>{t('Clear range')}</button>
    {value&&value.from>value.to&&<p role="alert">{t('The first number must be at or below the last number.')}</p>}
  </div>
}
