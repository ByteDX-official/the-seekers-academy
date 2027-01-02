import { objectiveTopics } from '../../../shared/assessment/mcq-topics'
import { Field } from '../../ui'

export default function ObjectiveTopics({subject,skill,value,change,mathTopics=[]}:{
  subject:string;skill?:string;value?:string;change:(value?:string)=>void;mathTopics?:string[]
}) {
  const groups=subject==='mathematics'?[{label:'Textbook topics',options:mathTopics.map(topic=>
    ['topic-'+topic,topic.replaceAll('-',' ')] as const)}]:objectiveTopics(subject,skill)
  const visible=groups.filter(group=>group.options.length)
  if(!visible.length) return null
  return <Field label="MCQ topic"><select value={value??''} onChange={event=>change(event.target.value||undefined)}>
    <option value="">Any topic</option>
    {visible.map(({label,options})=><optgroup key={label} label={label}>
      {options.map(([id,title])=><option key={id} value={id}>{title}</option>)}
    </optgroup>)}
  </select></Field>
}
