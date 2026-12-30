import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Block, Catalogue, Question } from '../../../shared/assessment/schema'
import { api, useApi } from '../../api'
import { renderBlock } from './render'
import { Alert, Field, Load } from '../../ui'

type Results={questions:Question[];next:number|null}
function RichBlock({block}:{block:Block}) {
  const ref=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const target=ref.current
    target?.replaceChildren(renderBlock(block))
    return ()=>target?.replaceChildren()
  },[block])
  return <div ref={ref}/>
}
export default function Bank({catalogue,medium,onChoose,eligible,attempted}:{catalogue:Catalogue;medium:Question['medium'];
  onChoose?:(id:string)=>void;eligible?:(item:Question)=>boolean;attempted?:string}) {
  const {t}=useTranslation()
  const [offset,setOffset]=useState(0)
  const [filters,setFilters]=useState({q:'',type:'',chapter:''})
  const [editing,setEditing]=useState<Question|null>(null)
  const [creating,setCreating]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const params=new URLSearchParams({catalogue:catalogue.id,medium,offset:String(offset)})
  for(const [key,value] of Object.entries(filters)) if(value) params.set(key,value)
  const query=useApi<Results>('/owner/assessment/questions?'+params)
  const source=(question:Question)=>catalogue.sources.find(item=>item.id===question.evidence?.source)
  return <div className="stack">
    <form className="assessment-fields" onSubmit={event=>{
      event.preventDefault()
      const data=new FormData(event.currentTarget)
      setFilters({q:String(data.get('q')),type:String(data.get('type')).trim(),chapter:String(data.get('chapter'))})
      setOffset(0)
    }}>
      <Field label="Search questions"><input name="q" maxLength={80}/></Field>
      <Field label="Question type"><input name="type" placeholder="mcq, essay…" pattern="[a-z0-9-]*"/></Field>
      <Field label="Chapter"><select name="chapter"><option value="">{t('All chapters')}</option>{catalogue.chapters.map(chapter=><option key={chapter.id} value={chapter.id}>{chapter.name}</option>)}</select></Field>
      <button className="button outline">{t('Search')}</button>
    </form>
    {!onChoose&&<button className="button outline" onClick={()=>{setEditing(null);setCreating(!creating)}}>{t('Add private question')}</button>}
    {error&&<Alert error>{error}</Alert>}{notice&&<Alert>{notice}</Alert>}
    {(creating||editing)&&<form className="stack" key={editing?.id??'new'} onSubmit={async event=>{
      event.preventDefault();setBusy(true);setError('');setNotice('')
      const data=new FormData(event.currentTarget)
      const type=String(data.get('type'))
      const language=data.get('lang')==='ur'?'ur':'en'
      const options=type==='mcq'?String(data.get('options')).trim().split('\n').map(text=>[{format:'text',lang:language,text}]):undefined
      try {
        await api('/owner/assessment/private-question','POST',{
          previous:editing?.revision,question:{id:editing?.id??'new',equivalent:editing?.id??'new',revision:1,
            catalogue:catalogue.id,medium,refs:[{chapter:String(data.get('chapter'))}],difficulty:String(data.get('difficulty')),
            type,marks:Number(data.get('marks')),body:[{format:'text',lang:language,text:String(data.get('body'))}],
            options,answer:options?Number(data.get('answer'))-1:undefined,provenance:'private',reuse:'private',
            verification:data.get('reviewed')?'reviewed':'unverified'},
        })
        setCreating(false);setEditing(null);setNotice(t('Question saved.'));await query.refetch()
      } catch(error) {setError(error instanceof Error?error.message:t('Unable to save.'))} finally {setBusy(false)}
    }}>
      <div className="assessment-fields">
        <Field label="Chapter"><select name="chapter" defaultValue={editing?.refs[0].chapter}>{catalogue.chapters.map(chapter=><option key={chapter.id} value={chapter.id}>{chapter.name}</option>)}</select></Field>
        <Field label="Question type"><input name="type" defaultValue={editing?.type??'short'} maxLength={80} pattern="[a-z0-9-]+" required/></Field>
        <Field label="Difficulty"><select name="difficulty" defaultValue={editing?.difficulty??'medium'}>{['easy','medium','hard'].map(value=><option key={value}>{value}</option>)}</select></Field>
        <Field label="Marks per question"><input type="number" min={1} max={100} name="marks" defaultValue={editing?.marks??2} required/></Field>
        <Field label="Text language"><select name="lang" defaultValue={editing?.body[0]?.format==='text'?editing.body[0].lang:medium==='ur'?'ur':'en'}><option value="en">English</option><option value="ur">اردو</option></select></Field>
      </div>
      <Field label="Question text"><textarea dir="auto" maxLength={2200} rows={4} name="body" required defaultValue={editing?.body[0]?.format==='text'?editing.body[0].text:''}/></Field>
      <Field label="MCQ options, one per line"><textarea dir="auto" name="options" maxLength={4000} defaultValue={editing?.options?.map(row=>row.map(block=>block.format==='text'?block.text:'').join(' ')).join('\n')}/></Field>
      <Field label="Correct MCQ option number"><input type="number" min={1} max={5} name="answer" defaultValue={(editing?.answer??0)+1}/></Field>
      <label className="check"><input type="checkbox" name="reviewed" defaultChecked={editing?.verification==='reviewed'}/>{t('I reviewed the content and its chapter mapping')}</label>
      <div className="actions"><button className="button primary" disabled={busy}>{t('Save')}</button>
        <button type="button" className="button outline" onClick={()=>{setCreating(false);setEditing(null)}}>{t('Cancel')}</button></div>
    </form>}
    <Load query={query}>{data=><div className="stack">
      {!data.questions.length&&<p>{t('No questions match this search.')}</p>}
      {data.questions.map(item=><article key={item.id} className="assessment-bank-item">
        <div className="assessment-meta"><span>{item.id}</span><span>{item.type} · {item.marks} · {item.difficulty}</span>
          <span>{item.provenance} · {item.verification}</span></div>
        {item.body.map((block,index)=>block.format==='text'?<p key={index} dir={block.lang==='ur'?'rtl':'ltr'}>{block.text}</p>:
          <RichBlock key={index} block={block}/>)}
        <p className="muted">{item.refs.map(ref=>Object.values(ref).join(' / ')).join(' · ')}</p>
        {source(item)&&<p>{source(item)?.title} · {item.evidence?.page}</p>}
        <div className="actions">
          {onChoose&&<button className="button outline" disabled={eligible&&!eligible(item)} onClick={()=>onChoose(item.id)}>
            {t(item.id===attempted?'Selected question':'Choose question')}</button>}
          {!onChoose&&item.provenance==='private'&&<>
            {item.body.length===1&&item.body[0].format==='text'&&<button className="button outline" onClick={()=>{setCreating(false);setEditing(item)}}>{t('Edit')}</button>}
            <button className="button outline" disabled={busy} onClick={async()=>{
              setBusy(true);setError('')
              try { await api('/owner/assessment/private-question/'+item.id+'/archive','POST');await query.refetch() }
              catch(error) {setError(error instanceof Error?error.message:t('Unable to save.'))}
              finally {setBusy(false)}
            }}>{t('Archive')}</button>
          </>}
        </div>
      </article>)}
      <div className="actions">
        {offset>0&&<button className="button outline" onClick={()=>setOffset(Math.max(0,offset-30))}>{t('Previous')}</button>}
        {data.next!==null&&<button className="button outline" onClick={()=>setOffset(data.next!)}>{t('Next')}</button>}
      </div>
    </div>}</Load>
  </div>
}
