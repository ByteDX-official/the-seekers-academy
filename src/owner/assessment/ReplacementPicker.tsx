import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { textbookMathematics } from '../../../shared/assessment/mathematics-locations'
import type { SavedPaper } from '../../../shared/assessment/paper'
import type { Question, QuestionGroup } from '../../../shared/assessment/schema'
import { api } from '../../api'
import { Field, Load } from '../../ui'
import { questionReference } from './question-reference'
import SourceRangeFields from './SourceRangeFields'
import { QuestionContent } from './QuestionBlocks'
import { mathLocationTitle, mathQuestionLocation, mathSubpartTitle } from './math-locator'

type Options={questions:Question[];total:number;chapters:string[];exercises:string[];locations?:string[];items:string[];parts:string[];next:number|null}
const fields=[
  ['chapter','chapters','Chapter'],['exercise','exercises','Exercise'],['item','items','Question number'],['part','parts','Subpart'],
] as const
const empty={chapter:'',exercise:'',item:'',part:''}
export default function ReplacementPicker({paper,slot,busy,onChoose,onClose}:{
  paper:SavedPaper;slot:number;busy:boolean;onChoose:(id:string)=>void;onClose:()=>void
}) {
  const {t}=useTranslation()
  const [values,setValues]=useState(empty)
  const [offset,setOffset]=useState(0)
  const [search,setSearch]=useState('')
  const [range,setRange]=useState<QuestionGroup['sourceRange']>()
  const sourceRange=range&&range.from<=range.to?range:undefined
  const {catalogue}=paper.snapshot.generated
  const math=textbookMathematics(catalogue)
  const location=math&&values.exercise?values.exercise:undefined
  const ref=values.chapter?Object.fromEntries(Object.entries(values).filter(([field,value])=>value&&(!math||field!=='exercise'))):undefined
  const query=useQuery({enabled:!range||Boolean(sourceRange),queryKey:['assessment-replacements',paper.id,paper.revision,slot,ref,location,offset,search,sourceRange],
    queryFn:({signal})=>api<Options>('/owner/assessment/replacements','POST',{paper:paper.id,slot,ref,location,offset,search,sourceRange},undefined,signal)})
  useEffect(()=>{
    const chapters=query.data?.chapters
    if(!values.chapter&&chapters?.length===1) setValues({...empty,chapter:chapters[0]})
  },[query.data,values.chapter])
  return <section className="stack assessment-fieldset" aria-label={t('Choose manually')}>
    <div className="assessment-history"><strong>{t('Choose manually')} · {slot}</strong>
      <button type="button" className="button outline" onClick={onClose}>{t('Close')}</button></div>
    <Field label="Search question text or textbook number">
      <input type="search" maxLength={120} value={search} onChange={event=>{setSearch(event.target.value);setOffset(0)}}/>
    </Field>
    <details className="assessment-fieldset">
      <summary>{t('Textbook number range')}{range?' · '+range.from+'–'+range.to:''}</summary>
      <SourceRangeFields value={range} change={value=>{setRange(value);setOffset(0)}}/>
      {range&&!sourceRange&&<p role="alert">{t('Enter an increasing textbook number range.')}</p>}
    </details>
    {(!range||sourceRange)&&<Load query={query}>{data=><>
      <div className="assessment-fields">
        {fields.map(([field,list,label],index)=>{
          const options=math&&field==='exercise'?data.locations??[]:data[list]
          return (index===0||options.length>0&&fields.slice(0,index).every(([parent])=>values[parent]))&&
          <Field label={math&&field==='exercise'?'Example, exercise or review':math&&field==='item'&&location==='worked-examples'?'Example number':label} key={field}><select value={values[field]} onChange={event=>{
            setValues({...empty,...Object.fromEntries(fields.slice(0,index).map(([parent])=>[parent,values[parent]])),[field]:event.target.value})
            setOffset(0)
          }}>
            <option value="">{t('Any')}</option>
            {options.map(value=><option key={value} value={value}>{field==='chapter'?
              catalogue.chapters.find(chapter=>chapter.id===value)?.name??value:math&&field==='exercise'?
                mathLocationTitle(value):math&&field==='part'?mathSubpartTitle(value):value.replace(/^(?:ex|q|part)-/u,'').replaceAll('-','.')}</option>)}
          </select></Field>
        })}
      </div>
      <p>{t('Eligible questions')} · {data.total}</p>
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
  </section>
}
