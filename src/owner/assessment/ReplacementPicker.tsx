import { useEffect, useRef, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { textbookMathematics } from '../../../shared/assessment/mathematics-locations'
import type { SavedPaper } from '../../../shared/assessment/paper'
import type { Question, QuestionGroup } from '../../../shared/assessment/schema'
import { api } from '../../api'
import { Field, Load } from '../../ui'
import { questionReference } from './question-reference'
import SourceRangeFields, { numberFilter } from './SourceRangeFields'
import ObjectiveTopics from './ObjectiveTopics'
import { compilePattern } from '../../../shared/assessment/pattern-layout'
import { QuestionContent } from './QuestionBlocks'
import { mathLocationTitle, mathQuestionLocation, mathSubpartTitle } from './math-locator'

type Options={questions:Question[];total:number;chapters:string[];exercises:string[];topics?:string[];locations?:string[];items:string[];parts:string[];next:number|null}
const fields=[
  ['chapter','chapters','Chapter'],['exercise','exercises','Exercise'],['item','items','Question number'],['part','parts','Subpart'],
] as const
const empty={chapter:'',exercise:'',item:'',part:''}
export default function ReplacementPicker({paper,slot,busy,error,onChoose,onClose}:{
  paper:SavedPaper;slot:number;busy:boolean;error?:string;onChoose:(id:string)=>void;onClose:()=>void
}) {
  const {t}=useTranslation()
  const dialog=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const node=dialog.current!
    const trigger=document.activeElement
    node.showModal()
    return ()=>{
      node.close()
      if(trigger instanceof HTMLElement) requestAnimationFrame(()=>trigger.focus({preventScroll:true}))
    }
  },[])
  const [values,setValues]=useState(empty)
  const [offset,setOffset]=useState(0)
  const [search,setSearch]=useState('')
  const [range,setRange]=useState<QuestionGroup['sourceRange']>()
  const sourceRange=range&&range.from<=range.to?range:undefined
  const [topic,setTopic]=useState<string>()
  const {catalogue,request,sets}=paper.snapshot.generated
  const item=sets[0].items.find(item=>item.number===slot)!
  const {group}=compilePattern(request.pattern).sections[item.section][item.group]
  const filter=numberFilter(group,catalogue.subject)
  const math=textbookMathematics(catalogue)
  const location=math&&values.exercise?values.exercise:undefined
  const ref=values.chapter?Object.fromEntries(Object.entries(values).filter(([field,value])=>value&&(!math||field!=='exercise'))):undefined
  const query=useQuery({placeholderData:keepPreviousData,enabled:!range||Boolean(sourceRange),queryKey:['assessment-replacements',paper.id,paper.revision,slot,ref,location,offset,search,sourceRange,topic],
    queryFn:({signal})=>api<Options>('/owner/assessment/replacements','POST',{paper:paper.id,slot,ref,location,offset,search,sourceRange,objectiveTopic:topic},undefined,signal)})
  const filterData=query.data
  return <dialog ref={dialog} className="assessment-picker" aria-labelledby="assessment-picker-heading"
    onCancel={event=>{event.preventDefault();if(!busy) onClose()}}>
    <div className="assessment-picker-header assessment-history">
      <h3 id="assessment-picker-heading">{t('Choose manually')} · {slot}</h3>
      <button type="button" autoFocus className="button outline" disabled={busy} onClick={onClose}>{t('Close')}</button>
    </div>
    <div className="assessment-picker-filters stack">
      <Field label={t('Search question text or exact number')+' · '+t(filter.label)}>
        <input type="search" maxLength={120} value={search} onChange={event=>{setSearch(event.target.value);setOffset(0)}}/>
      </Field>
      <details open={math} className="assessment-fieldset">
        <summary>{t('Source filters')}{range?' · '+range.from+'–'+range.to:''}</summary>
      <div className="assessment-fields">
        {fields.map(([field,list,label],index)=>{
          const options=math&&field==='exercise'?filterData?.locations??[]:filterData?.[list]??[]
          return (index===0||options.length>0&&fields.slice(0,index).every(([parent])=>values[parent]))&&
          <Field label={math&&field==='exercise'?'Example, exercise or review':math&&field==='item'&&location==='worked-examples'?'Example number':label} key={field}><select value={values[field]} onChange={event=>{
            setValues({...empty,...Object.fromEntries(fields.slice(0,index).map(([parent])=>[parent,values[parent]])),[field]:event.target.value})
            if(field==='chapter'&&math) setTopic(undefined)
            setOffset(0)
          }}>
            <option value="">{t('Any')}</option>
            {options.map(value=><option key={value} value={value}>{field==='chapter'?
              catalogue.chapters.find(chapter=>chapter.id===value)?.name??value:math&&field==='exercise'?
                mathLocationTitle(value):math&&field==='part'?mathSubpartTitle(value):value.replace(/^(?:ex|q|part)-/u,'').replaceAll('-','.')}</option>)}
          </select></Field>
        })}
      </div>
        <SourceRangeFields value={range} filter={filter} exercise={filter.exercise&&!math}
          change={value=>{setRange(value);setOffset(0)}}/>
        {item.question.type==='mcq'&&<ObjectiveTopics subject={catalogue.subject} skill={group.skills?.[0]}
          mathTopics={filterData?.topics} value={topic} change={value=>{setTopic(value);setOffset(0)}}/>}
      </details>
      <div className="assessment-history">
        <span role="status">{query.data&&!query.isFetching?t('Eligible questions')+' · '+query.data.total:sourceRange||!range?t('Checking eligibility…'):''}</span>
        <button type="button" className="button outline" onClick={()=>{
          setValues(empty);setOffset(0);setSearch('');setRange(undefined);setTopic(undefined)
        }}>{t('Reset filters')}</button>
      </div>
      {group.sourceRange&&<small>{t('Paper range')} · {group.sourceRange.from}–{group.sourceRange.to}</small>}
      {error&&<p role="alert">{error}</p>}
    </div>
    <div className="assessment-picker-results">
    {(!range||sourceRange)&&!query.isPlaceholderData&&<Load query={query}>{data=><>
      {!data.questions.length&&<p>{t('No eligible replacement fits this slot. Change the source filters or keep the current question.')}</p>}
      <div className="assessment-question-list">
        {data.questions.map(item=><article className="assessment-bank-item stack" key={item.id}>
          <QuestionContent question={item}/>
          <small>{math?mathQuestionLocation(catalogue,item):questionReference(catalogue,item)}</small>
          <div className="actions"><button type="button" className="button outline" disabled={busy}
            onClick={()=>onChoose(item.id)}>{t('Choose question')}</button></div>
        </article>)}
      </div>
      <div className="actions">
        {offset>0&&<button type="button" className="button outline" onClick={()=>setOffset(offset-12)}>{t('Previous')}</button>}
        {data.next!==null&&<button type="button" className="button outline" onClick={()=>setOffset(data.next!)}>{t('Next')}</button>}
      </div>
    </>}</Load>}
    </div>
  </dialog>
}
