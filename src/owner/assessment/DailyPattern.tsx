import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Catalogue, Coordinate, Pattern, QuestionGroup } from '../../../shared/assessment/schema'
import { Field } from '../../ui'

type Category=readonly [type:string,marks:number,skill?:string]
const categories:Record<string,readonly Category[]>={
  mathematics:[['mcq',1],['short',2],['long',4]],
  english:[['mcq',1],['mcq',1,'verb-form'],['mcq',1,'spelling'],['mcq',1,'meaning'],['mcq',1,'grammar'],
    ['short',2],['translation',8,'english-passage'],['poetry',5,'summary'],['poetry',5,'poetry-context'],
    ['writing',15,'essay'],['writing',15,'paragraph'],['grammar',1,'reported-speech'],['grammar',1,'word-pair'],
    ['translation',8,'urdu-passage'],['writing',8,'ten-sentences']],
  urdu:[['mcq',1],['mcq',1,'double-meaning'],['mcq',1,'pronunciation'],['mcq',1,'simile-metaphor'],['mcq',1,'parts-of-speech'],
    ['poetry',2],['prose',10,'prose-explanation'],['short',2],['prose',5,'summary'],['writing',15,'essay'],['comprehension',10]],
}
function label(subject:string,type:string,skill?:string){
  const named:Record<string,string>={'verb-form':'Verb forms','spelling':'Spelling','meaning':'Vocabulary meanings',
    grammar:'Grammar MCQs','english-passage':'English to Urdu translation or rewrite',summary:'Summary','prose-explanation':'Prose explanation',
    'poetry-context':'Poetry in context',essay:'Essay',paragraph:'Paragraph', 'reported-speech':'Narration',
    'word-pair':'Pairs of words','urdu-passage':'Urdu to English translation','ten-sentences':'Ten-sentence alternative',
    'double-meaning':'Words with two meanings',pronunciation:'Pronunciation','simile-metaphor':'Simile and metaphor',
    'parts-of-speech':'Parts of speech'}
  if(skill&&named[skill]) return named[skill]
  if(subject==='urdu'&&type==='prose') return 'Prose explanation'
  return ({mcq:'Objective (MCQs)',short:'Short answers',long:'Long answers',translation:'Translation',
    poetry:'Poetry explanation',writing:'Composition',grammar:'Grammar',comprehension:'Comprehension'} as Record<string,string>)[type]??type
}
export default function DailyPattern({value,change,subject,chapters,coverage}:{value:Pattern;change:(value:Pattern)=>void;subject:string;
  chapters:Catalogue['chapters'];coverage:Coordinate[]}) {
  const {t}=useTranslation()
  const [add,setAdd]=useState('')
  const [removed,setRemoved]=useState<{title:string;group:QuestionGroup}[]>([])
  if(value.kind!=='custom'||value.sections.some(section=>section.choices?.length||section.groups.some(group=>group.slots))) return null
  const options=categories[subject]??categories.mathematics
  function update(section:number,position:number,group?:QuestionGroup){
    change({...value,sections:value.sections.flatMap((row,i)=>{
      if(section!==i) return [row]
      const groups=row.groups.flatMap((entry,j)=>j!==position?[entry]:group?[group]:[])
      return groups.length?[{...row,groups}]:[]
    })})
  }
  const objectiveIndex=value.sections.findIndex(section=>section.groups.length<10&&
    section.groups.every(group=>group.types.length===1&&group.types[0]==='mcq'))
  const canAdd=(type:string)=>value.sections.length<12||type==='mcq'&&objectiveIndex>=0
  function addGroup(title:string,group:QuestionGroup){
    if(group.types[0]==='mcq'&&objectiveIndex>=0) {
      change({...value,sections:value.sections.map((section,index)=>index===objectiveIndex?
        {...section,groups:[...section.groups,group]}:section)})
      return
    }
    change({...value,sections:[...value.sections,{title,instructions:'',groups:[group]}]})
  }
  const language=subject==='english'||subject==='urdu'
  const scopedChapters=chapters.filter(chapter=>coverage.some(ref=>ref.chapter===chapter.id))
  const groupsTotal=value.sections.reduce((total,section)=>total+section.groups.length,0)
  return <div className="stack">
    {value.sections.flatMap((section,index)=>section.groups.map((group,position)=><div className="assessment-fieldset stack" key={index+':'+position}>
      <div className="assessment-history"><strong>{t(label(subject,group.types[0],group.skills?.[0]))}</strong>
        <button type="button" className="button outline" disabled={groupsTotal<2} onClick={()=>{
          setRemoved([...removed,{title:section.title,group}]);update(index,position)
        }}>{t('Disable category')}</button></div>
      <div className="assessment-fields">
        <Field label={'Given questions'}><input type="number" min={1} max={40} value={group.count} onChange={event=>{
          const count=event.target.valueAsNumber
          if(count>=1&&count<=40) update(index,position,{...group,count,attempt:group.attempt===group.count?count:Math.min(group.attempt,count)})
        }}/></Field>
        <Field label="Attempted questions"><input type="number" min={1} max={group.count} value={group.attempt} onChange={event=>{
          const attempt=event.target.valueAsNumber
          if(attempt>=1&&attempt<=group.count) update(index,position,{...group,attempt})
        }}/></Field>
        <Field label="Marks per question"><input type="number" min={1} max={100} value={group.marks} onChange={event=>{
          const marks=event.target.valueAsNumber
          if(marks>=1&&marks<=100) update(index,position,{...group,marks})
        }}/></Field>
      </div>
      {language&&<Field label="Category chapters">
        <select multiple value={group.chapters} onChange={event=>update(index,position,{...group,
          chapters:Array.from(event.target.selectedOptions,option=>option.value)})}>
          {[...group.chapters.filter(id=>!scopedChapters.some(chapter=>chapter.id===id)).map(id=>
            ({id,name:chapters.find(chapter=>chapter.id===id)?.name??id})),...scopedChapters].map(chapter=>
            <option key={chapter.id} value={chapter.id}>{chapter.name}</option>)}
        </select>
        <small>{t('Clear the category selection to use the coverage selected in Setup.')}</small>
      </Field>}
    </div>))}
    <div className="actions">
      {removed.map(({title,group},index)=><button type="button" className="button outline" disabled={!canAdd(group.types[0])}
        key={index} onClick={()=>{addGroup(title,group);setRemoved(removed.filter((_,i)=>i!==index))}}>
        {t('Enable category')} · {t(label(subject,group.types[0],group.skills?.[0]))}</button>)}
    </div>
    <div className="assessment-fields">
      <Field label="Additional category"><select value={add} onChange={event=>setAdd(event.target.value)}>
        <option value="">{t('Choose…')}</option>
        {options.map(([type,marks,skill])=>{
          const value=[type,marks,skill].filter(Boolean).join(':')
          return <option key={value} value={value}>{t(label(subject,type,skill))}</option>
        })}
      </select></Field>
      <button type="button" className="button outline" disabled={!add||!canAdd(add.split(':')[0])} onClick={()=>{
        const [type,marks,skill]=add.split(':')
        addGroup(t(label(subject,type,skill)),{types:[type],marks:Number(marks),attempt:1,count:1,chapters:[],
          ...(skill?{skills:[skill]}:{})})
        setAdd('')
      }}>{t('Add category')}</button>
    </div>
  </div>
}
