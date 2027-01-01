import { maximumPaperSections } from '../../../shared/assessment/categories'
import { useTranslation } from 'react-i18next'
import { Field } from '../../ui'
import type { Pattern } from '../../../shared/assessment/schema'
import { attemptedMarks } from '../../../shared/assessment/engine'

export default function PatternForm({value,change}:{value:Pattern;change:(value:Pattern)=>void}) {
  const {t}=useTranslation()
  const edit=(index:number,section:Pattern['sections'][number])=>change({...value,sections:value.sections.map((item,i)=>i===index?section:item)})
  const group={count:1,attempt:1,marks:2,types:['short'],chapters:[]}
  if(value.kind!=='custom') return <p>{value.title} · {t('Attempted marks')} {attemptedMarks(value)}</p>
  return <div className="stack">
    <div className="assessment-fields">
      <Field label="Pattern name"><input value={value.title} maxLength={100} onChange={event=>change({...value,title:event.target.value})}/></Field>
      <Field label="Duration in minutes"><input type="number" min={5} max={300} value={value.duration} onChange={event=>change({...value,duration:Number(event.target.value)})}/></Field>
      <p>{t('Attempted marks')} <strong>{attemptedMarks(value)}</strong></p>
    </div>
    {value.sections.map((section,index)=><fieldset key={index} className="assessment-fieldset stack">
      <legend>{t('Section')} {index+1}</legend>
      <div className="assessment-fields">
        <Field label="Section title"><input maxLength={100} value={section.title} onChange={event=>edit(index,{...section,title:event.target.value})}/></Field>
        <Field label="Section instructions"><input maxLength={500} value={section.instructions} onChange={event=>edit(index,{...section,instructions:event.target.value})}/></Field>
      </div>
      {section.groups.map((row,i)=>{
        const update=(entry:typeof row)=>edit(index,{...section,groups:section.groups.map((item,position)=>position===i?entry:item)})
        return <div className="assessment-fields assessment-group" key={i}>
          <Field label="Displayed questions"><input type="number" min={1} max={40} value={row.count} onChange={event=>update({...row,count:Number(event.target.value)})}/></Field>
          <Field label="Required attempts"><input type="number" min={1} max={row.count} value={row.attempt} onChange={event=>update({...row,attempt:Number(event.target.value)})}/></Field>
          <Field label="Marks per question"><input type="number" min={1} max={100} value={row.marks} onChange={event=>update({...row,marks:Number(event.target.value)})}/></Field>
          <Field label="Question types (comma separated)"><input value={row.types.join(',')} onChange={event=>update({...row,types:event.target.value.split(',').map(value=>value.trim())})}/></Field>
          <Field label="Chapter IDs (optional)"><input value={row.chapters.join(',')} onChange={event=>update({...row,chapters:event.target.value?event.target.value.split(',').map(value=>value.trim()):[]})}/></Field>
          <button type="button" className="button outline" disabled={section.groups.length<2} onClick={()=>edit(index,{...section,groups:section.groups.filter((_,position)=>position!==i)})}>{t('Remove group')}</button>
        </div>
      })}
      <div className="actions">
        <button type="button" className="button outline" disabled={section.groups.length>=10} onClick={()=>edit(index,{...section,groups:[...section.groups,group]})}>{t('Add question group')}</button>
        <button type="button" className="button outline" disabled={value.sections.length<2} onClick={()=>change({...value,sections:value.sections.filter((_,i)=>i!==index)})}>{t('Remove section')}</button>
      </div>
    </fieldset>)}
    <button type="button" className="button outline" disabled={value.sections.length>=maximumPaperSections}
      onClick={()=>change({...value,sections:[...value.sections,{title:'Section '+(value.sections.length+1),instructions:'',groups:[group]}]})}>{t('Add section')}</button>
  </div>
}
