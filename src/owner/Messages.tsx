import { Bell, Send } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { categories, type audienceRoles } from '../../shared/notifications'
import { api, invalidate, upload, useApi } from '../api'
import { Alert, asDate, Empty, Field, FileField, Input, Load, PageTitle, Panel, Select, val, file } from '../ui'
import type { Option } from '../ui'

const filters=['classes','batches','students','parents','families'] as const
const labels={classes:'Selected classes',batches:'Selected batches',students:'Individual students',parents:'Individual parents',families:'Selected families'}
type Audience={role:typeof audienceRoles[number]|''}&Record<typeof filters[number],string[]>
const defaults:Audience={role:'',classes:[],batches:[],students:[],parents:[],families:[]}
type Catalogue=Record<typeof filters[number],Option[]>&{
  announcements:Option[];history:{id:string;category:string;title:string;body:string;sent_at:number;recipient_count:number;read_count:number}[]
}
const examples=[
  {title:"Tomorrow's Test Reminder",body:'Class 10 students, tomorrow Mathematics ka test hai. Apni preparation complete kar lein.',category:'Examination Reminder'},
  {title:'Academy Update',body:'Aaj Academy band rahegi. Regular classes kal se resume hongi.',category:'Academy Update'},
  {title:'New Computer Course',body:'Code Minor ke computer courses ki registrations open hain. Details application mein dekhein.',category:'Code Minor / Computer Course'},
  {title:'Keep Going!',body:'Kamyabi rozana ki mehnat se milti hai. Keep learning!',category:'Study Motivation'},
] as const
const roles=[{id:'everyone',name:'Everyone'},{id:'parent',name:'All Parents'},{id:'student',name:'All Students'}]
const links=Object.entries({updates:'Updates',attendance:'Attendance',learning:'Learning',tests:'Tests',fees:'Fees'}).map(([id,name])=>({id,name}))

function Composer({data}:{data:Catalogue}) {
  const {t,i18n}=useTranslation()
  const [title,setTitle]=useState('')
  const [body,setBody]=useState('')
  const [category,setCategory]=useState<string>('Custom Message')
  const [audience,setAudience]=useState<Audience>(defaults)
  const [optional,setOptional]=useState(false)
  const [result,setResult]=useState<{key:string;count:number}>()
  const [error,setError]=useState('')
  const [saved,setSaved]=useState(false)
  const [busy,setBusy]=useState(false)
  const lock=useRef(false)
  const identity=useRef<{key:string;fingerprint:string}|null>(null)
  const uploaded=useRef<{file:string;id:string}|null>(null)
  const audienceKey=JSON.stringify({audience,category,optional})
  useEffect(()=>{
    if(!audience.role) return
    const controller=new AbortController()
    const timer=setTimeout(()=>{
      void api<{count:number}>('/owner/messages/preview','POST',JSON.parse(audienceKey),undefined,controller.signal)
        .then(next=>setResult({key:audienceKey,count:next.count})).catch(reason=>{
          if(!controller.signal.aborted) setError(reason instanceof Error?reason.message:'Unable to count recipients')
        })
    },300)
    return()=>{clearTimeout(timer);controller.abort()}
  },[audience.role,audienceKey])
  const count=result?.key===audienceKey?result.count:null
  async function send(form:HTMLFormElement) {
    if(lock.current||!count) return
    lock.current=true
    setBusy(true);setError('');setSaved(false)
    const fields=new FormData(form)
    try {
      const variants=Object.fromEntries(['en','ur','ur-Latn'].flatMap(locale=>{
        const variant={title:val(fields,locale+'-title'),body:val(fields,locale+'-body')}
        if(Boolean(variant.title)!==Boolean(variant.body)) throw new Error('Enter both a title and message for each language variant.')
        return variant.title?[[locale,variant]]:[]
      }))
      const attachment=file(fields)
      let attachmentId:null|string=null
      if(attachment) {
        const fileKey=attachment.name+':'+attachment.size+':'+attachment.lastModified
        if(uploaded.current?.file!==fileKey) uploaded.current={file:fileKey,id:(await upload(attachment)).id}
        attachmentId=uploaded.current.id
      }
      const payload={title,body,category,audience,optional,attachment:attachmentId,variants,
        announcement:val(fields,'announcement')||null,destination:val(fields,'destination')||'updates'}
      const fingerprint=JSON.stringify(payload)
      if(identity.current?.fingerprint!==fingerprint) identity.current={key:crypto.randomUUID(),fingerprint}
      await api('/owner/messages','POST',{id:identity.current.key,...payload})
      setTitle('');setBody('');setAudience(defaults);setOptional(false);setCategory('Custom Message');setSaved(true);form.reset();uploaded.current=null;identity.current=null
      void invalidate()
    } catch(reason) {setError(reason instanceof Error?reason.message:'The request could not be completed')}
    finally {lock.current=false;setBusy(false)}
  }
  const audienceSummary=t(roles.find(row=>row.id===audience.role)?.name??'Choose who receives this')
  const selectedNames=filters.flatMap(key=>data[key].filter(row=>audience[key].includes(row.id)).map(row=>row.name)).join(' · ')
  const preview=<div className="stack inner">
    <small>{t(category)} · {audienceSummary}</small>{selectedNames&&<small>{selectedNames}</small>}
    <strong>{title||t('Notification title')}</strong><p className="pre-wrap">{body||t('Notification message')}</p>
  </div>
  return <div className="two-column">
    <Panel title="Send notification" icon={<Send size={20}/>}>
      <form className="stack form" onSubmit={event=>{event.preventDefault();void send(event.currentTarget)}}>
        <Field label="Use a template"><select defaultValue="" onChange={event=>{
          const preset=examples[Number(event.target.value)]
          if(event.target.value!==''&&preset) {setTitle(preset.title);setBody(preset.body);setCategory(preset.category);setSaved(false)}
        }}><option value="">{t('Optional')}</option>{examples.map((row,index)=><option key={row.title} value={index}>{t(row.title)}</option>)}</select></Field>
        <Field label="Notification title"><input required maxLength={120} value={title} onChange={event=>{setTitle(event.target.value);setSaved(false)}}/></Field>
        <Field label="Notification message"><textarea required maxLength={4000} rows={4} value={body} onChange={event=>{setBody(event.target.value);setSaved(false)}}/></Field>
        <Field label="Target audience"><select required value={audience.role} onChange={event=>{
          const role=event.target.value as Audience['role']
          setAudience(current=>({...current,role,parents:role==='parent'?current.parents:[]}))
        }}><option value="">{t('Choose who receives this')}</option>{roles.map(row=><option key={row.id} value={row.id}>{t(row.name)}</option>)}</select></Field>
        <details><summary>{t('Choose specific recipients')}</summary>
          <div className="stack">{filters.filter(key=>key!=='parents'||audience.role==='parent').map(key=><fieldset className="fieldset" key={key}>
            <legend>{t(labels[key])}</legend>
            {data[key].length?<div className="checklist">{data[key].map(row=><label className="check" key={row.id}>
              <input type="checkbox" checked={audience[key].includes(row.id)} onChange={event=>{
                const checked=event.target.checked
                setAudience(current=>({...current,[key]:checked?[...current[key],row.id]:current[key].filter(id=>id!==row.id)}))
              }}/>{row.name}
            </label>)}</div>:<p>{t('No entries yet.')}</p>}
          </fieldset>)}</div>
        </details>
        <details><summary>{t('Category, links and languages')}</summary><div className="stack">
          <Field label="Notification category"><select value={category} onChange={event=>setCategory(event.target.value)}>
            {categories.map(row=><option key={row} value={row}>{t(row)}</option>)}</select></Field>
          <label className="check"><input type="checkbox" checked={optional} onChange={event=>setOptional(event.target.checked)}/>{t('Only people who opted into optional alerts')}</label>
          <Select key={audience.role} name="destination" label="Open in the app" initial="updates" items={links.filter(row=>row.id!=='fees'||audience.role==='parent')}/>
          <Select name="announcement" label="Published announcement" optional items={data.announcements} translateItems={false}/>
          <FileField label="Attachment for recipients" onChange={()=>{uploaded.current=null}}/>
          {['en','ur','ur-Latn'].map(locale=><fieldset className="fieldset" key={locale}>
            <legend>{t(locale==='en'?'English':locale==='ur'?'Urdu':'Roman Urdu')}</legend>
            <Input name={locale+'-title'} label="Notification title"/><Field label="Notification message"><textarea name={locale+'-body'} rows={2}/></Field>
          </fieldset>)}
        </div></details>
        {audience.role&&<p role="status">{audienceSummary} · {count===null?t('Counting profiles…'):t('Recipients: {{count}}',{count})}</p>}
        <div className="message-inline-preview"><Panel title="Live preview" icon={<Bell size={20}/>}>{preview}</Panel></div>
        {error&&<Alert error>{error}</Alert>}{saved&&<Alert>Notification sent to the app.</Alert>}
        <button className="button primary" disabled={busy||!count}>{t(busy?'Sending…':'Send notification')}</button>
      </form>
    </Panel>
    <div className="stack message-preview">
      <div className="message-desktop-preview"><Panel title="Live preview" icon={<Bell size={20}/>}>{preview}</Panel></div>
      <Panel title="Notification history">
        {data.history.length?<div className="list">{data.history.map(item=><div className="list-row" key={item.id}>
          <div className="grow"><strong>{item.title}</strong><small>{asDate(item.sent_at,i18n.language)} · {t('Recipients: {{count}}',{count:item.recipient_count})} · {t('Read: {{count}}',{count:item.read_count})}</small><p>{item.body}</p></div>
        </div>)}</div>:<Empty/>}
      </Panel>
    </div>
  </div>
}
export default function Messages() {
  const query=useApi<Catalogue>('/owner/messages')
  return <div className="stack"><PageTitle title="Notifications"/>
    <Load query={query}>{data=><Composer data={data}/>}</Load>
  </div>
}
