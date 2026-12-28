import { beginWebOperation, markWebFormSaved } from './web-update-safety'
import * as Dialog from '@radix-ui/react-dialog'
import { ArrowDownToLine, CircleAlert, Inbox, X, ChevronRight } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import type { UseQueryResult } from '@tanstack/react-query'
import { ApiError, invalidate, useAccount } from './api'
import { pkDate } from '../shared/calendar'
import type { JoiningPrecision } from '../shared/domain'
import type { TFunction } from 'i18next'

export const poster='/assets/branding/seekers-academy-web.webp'
export const codePoster='/assets/branding/code-minor-web.webp'
export const mark='/assets/branding/academy-mark.webp'
export const initials=(name:string)=>name.split(/\s+/u).slice(0,2).map(word=>word[0]?.toUpperCase()).join('')
export const asMoney=(paisa:number)=>new Intl.NumberFormat('en-PK',{style:'currency',currency:'PKR',currencyDisplay:'code',minimumFractionDigits:paisa%100?2:0}).format(paisa/100)
export const asDate=(date:string|number,language='en',options?:Intl.DateTimeFormatOptions)=>new Intl.DateTimeFormat(language==='ur'?'ur-PK':'en-GB',{
  timeZone:'Asia/Karachi',day:'numeric',month:'short',year:'numeric',...options,
}).format(typeof date==='string'?new Date(date+'T12:00:00Z'):date)
export { displayInstant as asTime } from '../shared/time-display'
export function joiningLabel(history:{joining_precision:JoiningPrecision;joining_value:string|null},t:TFunction,language:string) {
  const value=history.joining_value
  if(!value||history.joining_precision==='unknown') return t('Joining date unknown')
  if(history.joining_precision==='year') return t('Joined in {{year}}',{year:value})
  if(history.joining_precision==='month') {
    const month=asDate(value+'-01',language,{day:undefined,month:'long'})
    return t('Joined around {{month}}',{month})
  }
  return t('Joined {{date}}',{date:asDate(value,language)})
}
export const statusNames:Record<string,string>={present:'Present',late:'Late',absent:'Absent',leave:'Approved leave',holiday:'Holiday',unmarked:'Unmarked',
  pending:'Pending',approved:'Approved',rejected:'Rejected',verified:'Verified',assigned:'Assigned',completed:'Checked',practice:'Further practice',scored:'Scored',active:'Active',inactive:'Inactive',archived:'Archived',published:'Published',draft:'Draft',
  not_submitted:'Not submitted',not_assessed:'Not assessed',coverage:'Coverage',revision:'Revision',exam:'Exam preparation'}
export const statusColor=(value:string)=>({
  present:'green',completed:'green',approved:'green',verified:'green',published:'green',active:'green',late:'amber',pending:'amber',
  practice:'amber',absent:'red',rejected:'red',not_submitted:'red',archived:'muted',unmarked:'muted',leave:'blue',revision:'blue',exam:'purple',
}[value]??'muted')
export function Status({value,label}:{value:string;label?:string}) {
  const {t}=useTranslation()
  return <span className={'status '+statusColor(value)}><span className="status-dot"/>{t(label??statusNames[value]??value)}</span>
}
export function Brand({compact=false}:{compact?:boolean}) {
  const {t}=useTranslation()
  return <Link to="/" className={'brand '+(compact?'compact':'')} aria-label={t('The Seeker’s Academy')}>
    <img src={mark} alt={t("")} width="57" height="35"/><span>{t('The Seeker’s Academy')}</span>
  </Link>
}
export function PageTitle({eyebrow,title,subtitle,children,translateTitle=true}:{eyebrow?:string;title:string;subtitle?:string;children?:ReactNode;translateTitle?:boolean}) {
  const {t}=useTranslation()
  return <header className="page-title"><div>{eyebrow&&<div className="eyebrow">{t(eyebrow)}</div>}<h1>{translateTitle?t(title):title}</h1>{subtitle&&<p>{t(subtitle)}</p>}</div>{children&&<div className="page-actions">{children}</div>}</header>
}
export function Panel({title,icon,action,children,className=''}:{title?:string;icon?:ReactNode;action?:ReactNode;children:ReactNode;className?:string}) {
  const {t}=useTranslation()
  return <section className={'panel '+className}>{title&&<div className="panel-head"><h2>{icon}{t(title)}</h2>{action}</div>}{children}</section>
}
export function Empty({children,icon}:{children?:ReactNode;icon?:ReactNode}) {
  const {t}=useTranslation()
  return <div className="empty">{icon??<Inbox size={26}/>}<p>{typeof children==='string'?t(children):children??t('No entries yet.')}</p></div>
}
export function Alert({children,error=false}:{children:ReactNode;error?:boolean}) {
  const {t}=useTranslation()
  return <div className={'inline-alert '+(error?'error':'')} role={error?'alert':'status'}><CircleAlert size={18}/><div>{typeof children==='string'?t(children):children}</div></div>
}
export function Load<T>({query,children}:{query:UseQueryResult<T>;children:(data:T)=>ReactNode}) {
  const {t}=useTranslation()
  if(query.isPending) return <div className="loading" aria-label={t('Loading…')} role="status"><i/><i/><i/></div>
  if(query.isError) return <Alert error>{query.error instanceof Error?t(query.error.message):t('Unable to load this screen.')} <button className="text-button" onClick={()=>void query.refetch()}>{t('Try again')}</button></Alert>
  return children(query.data)
}
export function Field({label,children,hint}:{label:string;children:ReactNode;hint?:string}) {
  const {t}=useTranslation()
  return <label className="field"><span>{t(label)}</span>{children}{hint&&<small>{t(hint)}</small>}</label>
}
export function Input({label,name,initial='',type='text',required=false,max,min,placeholder}:{label:string;name:string;initial?:string|number;type?:string;required?:boolean;max?:string|number;min?:string|number;placeholder?:string}) {
  const {t}=useTranslation()
  return <Field label={label}><input name={name} type={type} defaultValue={initial} required={required} max={max} min={min} placeholder={placeholder?t(placeholder):undefined} step={type==='number'?'any':undefined}/></Field>
}
export function Textarea({label,name,initial='',required=false}:{label:string;name:string;initial?:string;required?:boolean}) {
  return <Field label={label}><textarea rows={3} name={name} defaultValue={initial} required={required}/></Field>
}
export type Option={id:string;name:string}
export function Select({label,name,items,initial='',optional=false,multiple=false,translateItems=true}:{label:string;name:string;items:Option[];initial?:string|string[];optional?:boolean;multiple?:boolean;translateItems?:boolean}) {
  const {t}=useTranslation()
  return <Field label={label}><select name={name} defaultValue={initial} required={!optional} multiple={multiple} size={multiple?Math.min(5,Math.max(2,items.length)):undefined}>
    {!multiple&&<option value="">{t(optional?'Optional':'Choose…')}</option>}{items.map(item=><option key={item.id} value={item.id}>{translateItems?t(item.name):item.name}</option>)}
  </select></Field>
}
export function Check({name,label,initial=false,value,required=false,translateLabel=true}:{name:string;label:string;initial?:boolean;value?:string;required?:boolean;translateLabel?:boolean}) {
  const {t}=useTranslation()
  return <label className="check"><input name={name} type="checkbox" value={value} defaultChecked={initial} required={required}/><span>{translateLabel?t(label):label}</span></label>
}
export function Checklist({name,items,selected=[],translateItems=false}:{name:string;items:Option[];selected?:string[];translateItems?:boolean}) {
  return <div className="checklist">{items.map(row=><Check key={row.id} name={name} label={row.name} initial={selected.includes(row.id)} value={row.id} translateLabel={translateItems}/>)}</div>
}
export function FileField({label='File',name='file',imagesOnly=false,onChange}:{label?:string;name?:string;imagesOnly?:boolean;onChange?:()=>void}) {
  return <Field label={label} hint={imagesOnly?'JPEG, PNG or WebP photo':'JPEG, PNG, WebP or PDF · up to 1 MiB'}><input type="file" name={name} onChange={onChange} accept={imagesOnly?'.jpeg,.jpg,.png,.webp':'.jpeg,.jpg,.png,.webp,.pdf'}/></Field>
}
export function Attachment({id}:{id?:string|null}) {
  const {t}=useTranslation()
  const profile=useAccount().data?.scope
  return id?<a className="button outline compact-button" href={'/api/files/'+encodeURIComponent(id)+(profile?'?profile='+encodeURIComponent(profile):'')}><ArrowDownToLine size={16}/>{t('Open attachment')}</a>:null
}
export function DialogBox({title,trigger,children}:{title:string;trigger:ReactNode;children:(close:()=>void)=>ReactNode}) {
  const [open,setOpen]=useState(false)
  const {t}=useTranslation()
  return <Dialog.Root open={open} onOpenChange={setOpen}><Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
    <Dialog.Portal><Dialog.Overlay className="dialog-overlay"/><Dialog.Content className="dialog" aria-describedby={undefined}>
      <div className="dialog-head"><Dialog.Title>{t(title)}</Dialog.Title><Dialog.Close className="icon-button" aria-label={t('Close')}><X size={21}/></Dialog.Close></div>
      {children(()=>setOpen(false))}
    </Dialog.Content></Dialog.Portal>
  </Dialog.Root>
}
export function ActionForm({children,save,onSave,button='Save',invalidateData=true,className=''}:{children:ReactNode;save:(data:FormData)=>Promise<unknown>;onSave?:()=>void;button?:string;invalidateData?:boolean;className?:string}) {
  const [state,setState]=useState({pending:false,error:'',saved:false})
  const submitting=useRef(false)
  const {t}=useTranslation()
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if(submitting.current) return
    const element=event.currentTarget
    const form=new FormData(element)
    const finish=beginWebOperation()
    submitting.current=true
    setState({pending:true,error:'',saved:false})
    try {
      await save(form)
      if(invalidateData) await invalidate()
      setState({pending:false,error:'',saved:true})
      markWebFormSaved(element)
      onSave?.()
    } catch(error) {
      setState({pending:false,error:error instanceof Error?error.message:'The request could not be completed',saved:false})
      if(error instanceof ApiError && error.status===401) void invalidate()
    } finally {submitting.current=false;finish()}
  }
  return <form onSubmit={event=>void submit(event)} className={'stack form '+className}>
    {children}{state.error&&<Alert error>{t(state.error)}</Alert>}{state.saved&&<span role="status" className="saved">{t('Saved')}</span>}
    <div className="form-actions"><button className="button primary" disabled={state.pending}>{t(state.pending?'Loading…':button)}</button></div>
  </form>
}
export function FormDialog({title,label=title,icon,children,save,button='Save',outline=false}:{title:string;label?:string;icon?:ReactNode;children:ReactNode;save:(f:FormData)=>Promise<unknown>;button?:string;outline?:boolean}) {
  const {t}=useTranslation()
  return <DialogBox title={title} trigger={<button className={'button '+(outline?'outline':'primary')}>{icon}{t(label)}</button>}>
    {close=><ActionForm save={save} button={button} onSave={close}>{children}</ActionForm>}
  </DialogBox>
}
export const val=(data:FormData,key:string)=>String(data.get(key)??'').trim()
export const nullable=(data:FormData,key:string)=>val(data,key)||null
export const num=(data:FormData,key:string)=>Number(val(data,key))
export const check=(data:FormData,key:string)=>data.has(key)
export const many=(data:FormData,key:string)=>data.getAll(key).map(String).filter(Boolean)
export const toPaisa=(data:FormData,key:string)=>Math.round(num(data,key)*100)
export const file=(data:FormData,key='file')=>{const value=data.get(key);return value instanceof File&&value.size?value:null}
export function DayChooser({day,onChange}:{day:string;onChange:(value:string)=>void}) {
  const {t}=useTranslation()
  const id=useId()
  return <div className="day-picker"><label htmlFor={id}>{t("Date")}</label><input id={id} type="date" value={day} max={pkDate()} onChange={event=>{if(event.target.value) onChange(event.target.value)}}/></div>
}
export function LineLink({to,children}:{to:string;children:ReactNode}) {
  return <Link className="line-link" to={to}>{children}<ChevronRight size={16}/></Link>
}
export function Ring({value,label,size=116}:{value:number|null;label:string;size?:number}) {
  return <div className="progress-ring" style={{width:size,height:size}} role="img" aria-label={label+' '+(value===null?'—':value+'%')}>
    <svg viewBox="0 0 100 100" aria-hidden="true"><circle className="ring-track" cx="50" cy="50" r="43"/><circle className="ring-value" cx="50" cy="50" r="43" pathLength="100" strokeDasharray={(value??0)+' 100'} transform="rotate(-90 50 50)"/></svg>
    <div><strong dir="ltr">{value===null?'—':value+'%'}</strong><small>{label}</small></div>
  </div>
}
