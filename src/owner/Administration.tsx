import { useTranslation } from 'react-i18next'
import { Bell, BookOpen, CalendarDays, Download, ExternalLink, KeyRound, Megaphone, Plus, Settings, Shield, Smartphone, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { pkDate } from '../../shared/calendar'
import { api, upload, useAccount, useApi } from '../api'
import { signWithPasskey } from '../Access'
import { DeviceOptions } from '../Family'
import { ActionForm, Alert, asDate, asMoney, Attachment, Check, check, Checklist, DialogBox, Empty, Field, file, FileField, FormDialog, Input, Load, many, nullable, num, PageTitle, Panel, Select, Status, Textarea, toPaisa, val } from '../ui'
import type { AcademySettings, Catalogue } from './model'

const weekdays=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']
function SettingsForm({settings,onSave}:{settings:AcademySettings;onSave?:()=>void}) {
  const {t}=useTranslation()
  return <ActionForm onSave={onSave} save={async f=>{
    const qr=file(f)
    return api('/owner/settings','PUT',{
      name:val(f,'name'),director:val(f,'director'),introduction:val(f,'introduction'),whatsapp:val(f,'whatsapp'),address:val(f,'address'),
      working_days:many(f,'days').map(Number),session_start:val(f,'sessionStart'),session_end:val(f,'sessionEnd'),
      late_at:val(f,'lateAt'),absent_review:val(f,'absentReview'),checkout:check(f,'checkout'),notify_checkout:check(f,'notifyCheckout'),notify_leave:check(f,'notifyLeave'),payment_details:val(f,'paymentDetails'),
      payment_qr:qr?(await upload(qr)).id:check(f,'removeQr')?null:settings.payment_qr,
      reminder_days:val(f,'reminders').split(',').map(x=>x.trim()).filter(Boolean).map(Number),overdue_reminder:check(f,'overdue'),
    })
  }}>
    <div className="form-grid"><Input label="Academy name" name="name" initial={settings.name} required/><Input label="Managing director" name="director" initial={settings.director} required/>
      <Input label="Official WhatsApp (international format)" name="whatsapp" initial={settings.whatsapp}/><Input label="Address" name="address" initial={settings.address}/></div>
    <Textarea label="Public introduction" name="introduction" initial={settings.introduction}/>
    <fieldset className="fieldset"><legend>{t("Working days")}</legend><Checklist translateItems name="days" items={weekdays.map((name,index)=>({id:String(index),name}))} selected={settings.working_days.map(String)}/></fieldset>
    <div className="form-grid"><Input label="Session start (PKT)" name="sessionStart" type="time" initial={settings.session_start} required/><Input label="Session end (PKT)" name="sessionEnd" type="time" initial={settings.session_end} required/>
      <Input label="Late threshold" name="lateAt" type="time" initial={settings.late_at} required/><Input label="Absence review time" name="absentReview" type="time" initial={settings.absent_review} required/></div>
    <Check name="checkout" label="Enable check-out" initial={settings.checkout}/>
    <Check name="notifyCheckout" label="Send check-out alerts to guardians" initial={settings.notify_checkout}/>
    <Check name="notifyLeave" label="Send leave decision alerts to guardians" initial={settings.notify_leave}/>
    <Textarea label="Verified bank / Raast instructions"  name="paymentDetails" initial={settings.payment_details}/><FileField label="Official bank QR image"/>
    {settings.payment_qr&&<><Attachment id={settings.payment_qr}/><Check name="removeQr" label="Remove current QR"/></>}
    <Input label="Reminder offsets from cycle start (comma separated)" name="reminders" initial={settings.reminder_days.join(', ')}/>
    <Check name="overdue" label="Remind one day after the invoice due date" initial={settings.overdue_reminder}/>
  </ActionForm>
}
const catalogueTypes=[['class','Class'],['batch','Batch'],['subject','Subject'],['version','Curriculum version'],['unit','Curriculum unit'],['exam','Exam date'],['holiday','Holiday'],['plan','Private teaching plan']] as const
function CatalogueEditor({data}:{data:Catalogue}) {
  const {t}=useTranslation()
  const [kind,setKind]=useState('class')
  return <FormDialog title="Add catalogue entry" icon={<Plus size={17}/>} save={f=>api('/owner/catalogue','POST',{
    kind,name:val(f,'name'),classId:val(f,'classId')||undefined,subjectId:val(f,'subjectId')||undefined,
    versionId:val(f,'versionId')||undefined,weight:num(f,'weight')||undefined,day:val(f,'day')||undefined,
    listed:check(f,'listed'),notes:val(f,'notes'),
  })}>
    <Field label="Entry type"><select value={kind} onChange={e=>setKind(e.target.value)}>{catalogueTypes.map(([id,name])=><option key={id} value={id}>{t(name)}</option>)}</select></Field>
    <Input label="Name or title" name="name" required/>
    {['batch','subject','exam','plan'].includes(kind)&&<Select label="Class" name="classId" translateItems={false} items={data.classes}/>}
    {kind==='version'&&<Select label="Subject" name="subjectId" translateItems={false} items={data.subjects.map(row=>({...row,name:row.name+' · '+data.classes.find(c=>c.id===row.class_id)?.name}))}/>}
    {kind==='unit'&&<Select label="Curriculum version" name="versionId" translateItems={false} items={data.versions.map(row=>({...row,name:row.name+' · '+data.subjects.find(s=>s.id===row.subject_id)?.name}))}/>}
    {['subject','unit'].includes(kind)&&<Input label="Weight" name="weight" type="number" min={1} initial={1} required/>}
    {['exam','holiday'].includes(kind)&&<Input label="Date" name="day" type="date" required/>}
    {kind==='class'&&<Check name="listed" label="Show in the public academy profile"/>}
    {kind==='plan'&&<Textarea label="Internal notes" name="notes" required/>}
  </FormDialog>
}
function SetupWizard({data}:{data:Catalogue}) {
  const {t}=useTranslation()
  const [step,setStep]=useState(0)
  const titles=['Academy and session','Class and curriculum catalogue','Students and families']
  return <DialogBox title="Academy setup wizard" trigger={<button className="button primary"><Settings size={18}/>{t("Setup wizard")}</button>}>
    {close=><div className="stack">
      <div className="row-between"><h3>{t(titles[step])}</h3><small>{t('Step {{step}} of {{total}}',{step:step+1,total:titles.length})}</small></div>
      <progress aria-label={t("Academy setup progress")} max={titles.length} value={step+1}/>
      {step===0&&<SettingsForm settings={data.settings} onSave={()=>setStep(1)}/>}
      {step===1&&<>
        <p>{t("Review classes, batches, subjects, curriculum versions, units and exam dates before enrolling students.")}</p>
        <div className="chips">{data.classes.map(row=><span key={row.id}>{row.name}</span>)}</div>
        <CatalogueEditor data={data}/>
        <div className="button-group"><button className="button outline" onClick={()=>setStep(0)}>{t("Back")}</button><button className="button primary" onClick={()=>setStep(2)}>{t("Continue to enrollment")}</button></div>
      </>}
      {step===2&&<>
        <p>{t("Enter each student’s joining information, current coverage, class and fee plan. Link verified guardians before creating invitations.")}</p>
        <div className="button-group"><button className="button outline" onClick={()=>setStep(1)}>{t("Back")}</button><Link className="button primary" to="/portal/students" onClick={close}>{t("Open students")}</Link></div>
      </>}
    </div>}
  </DialogBox>
}
function SettingsPage() {
  const {t,i18n}=useTranslation()
  const query=useApi<Catalogue>('/owner/settings')
  const session=useAccount()
  return <Load query={query}>{data=><div className="stack"><PageTitle title="Academy settings" subtitle="Configure the academy, teaching catalogue and calendar."><SetupWizard data={data}/></PageTitle>
    <div className="two-column"><Panel title="Academy setup" icon={<Settings size={20}/>}><SettingsForm settings={data.settings}/></Panel>
      <Panel title="Class catalogue" icon={<BookOpen size={20}/>} action={<CatalogueEditor data={data}/>}>
        <div className="list">{data.classes.map(row=><div className="list-row" key={row.id}><div className="grow"><strong>{row.name}</strong><small>{row.id} · {t(row.listed?'Listed publicly':'Private')}</small></div>
          <FormDialog title={t('Edit {{name}}',{name:row.name})} label="Edit" outline save={f=>api('/owner/catalogue','POST',{kind:'class',id:row.id,name:val(f,'name'),listed:check(f,'listed')})}>
            <Input label="Class name" name="name" initial={row.name} required/><Check name="listed" label="Show in the public academy profile" initial={Boolean(row.listed)}/>
          </FormDialog></div>)}</div>
      </Panel></div>
    <div className="two-column"><Panel title="Subjects and curriculum" action={<CatalogueEditor data={data}/>}>
      {data.subjects.length?<div className="list">{data.subjects.map(row=><details key={row.id}><summary>{row.name} · {data.classes.find(c=>c.id===row.class_id)?.name}</summary>
        <p>{t("Subject ID")} <code>{row.id}</code>{t("· Weight")} {row.weight}</p>
        {data.versions.filter(version=>version.subject_id===row.id).map(version=><div className="stack" key={version.id}>
          <strong>{version.name}</strong><small>{version.id}</small>
          <ul>{data.units.filter(unit=>unit.version_id===version.id).map(unit=><li key={unit.id}>{unit.title} · {unit.weight}</li>)}</ul>
        </div>)}</details>)}</div>:<Empty/>}
      <h3 className="panel-copy">{t("Batches")}</h3><div className="list">{data.batches.map(batch=><div className="list-row" key={batch.id}><span>{batch.name}</span><small>{data.classes.find(row=>row.id===batch.class_id)?.name}</small></div>)}</div>
    </Panel><Panel title="Calendar and private plans" icon={<CalendarDays size={20}/>} action={<CatalogueEditor data={data}/>}>
      <div className="list">{data.holidays.map(row=><div key={row.day} className="list-row"><strong className="grow">{row.label}</strong><span>{asDate(row.day,i18n.language)}</span></div>)}
        {data.exams.map(row=><div key={row.id} className="list-row"><div className="grow"><strong>{row.title}</strong><small>{data.classes.find(cl=>cl.id===row.class_id)?.name}</small></div><span>{asDate(row.day,i18n.language)}</span></div>)}
        {data.plans.map(row=><div key={row.id} className="list-row"><div className="grow"><strong>{row.title}</strong><small>{row.notes}</small></div><Status value="archived" label="Private"/></div>)}
        {!data.holidays.length&&!data.exams.length&&!data.plans.length&&<Empty/>}</div>
    </Panel></div>
    <div className="setup-strip"><span className="feature-icon blue"><Wallet size={19}/></span><div className="grow"><strong>{t("Student migration and family links")}</strong><small>{t("Enter existing learners and their documented baseline.")}</small></div><Link className="button outline" to="/portal/students">{t("Open students")}</Link></div>
    {session.data?.user&&<DeviceOptions user={session.data.user} contact={data.settings.whatsapp}/>}
  </div>}</Load>
}
type Notice={id:string;title:string;body:string;link:string|null;attachment_id:string|null;pinned:number;promotional:number;status:string;targets:string;reads:number}
type Notices={rows:Notice[];classes:{id:string;name:string}[];jobs:{state:string;total:number}[]}
function NoticeEditor({classes,item}:{classes:Notices['classes'];item?:Notice}) {
  const {t}=useTranslation()
  const [preview,setPreview]=useState<{accounts:number;devices:number}|null>(null)
  const [error,setError]=useState('')
  return <DialogBox title={item?'Edit announcement':'New announcement'} trigger={<button className={'button '+(item?'outline':'primary')}><Megaphone size={17}/>{t(item?'Edit':'New announcement')}</button>}>
    {close=><ActionForm onSave={close} save={async f=>{
      const attachment=file(f)
      return api('/owner/notices','POST',{id:item?.id,title:val(f,'title'),body:val(f,'body'),link:nullable(f,'link'),
        attachmentId:attachment?(await upload(attachment)).id:check(f,'remove')?null:item?.attachment_id??null,
        classes:many(f,'classes'),promotional:check(f,'promotional'),pinned:check(f,'pinned'),status:val(f,'status'),confirmed:check(f,'confirmed')})
    }}>
      <Input label="Title" name="title" initial={item?.title} required/><Textarea label="Announcement or material" name="body" initial={item?.body} required/>
      <Input label="Vetted HTTPS link" name="link" type="url" initial={item?.link??''}/><FileField/>
      {item?.attachment_id&&<Check name="remove" label="Remove current attachment"/>}
      <fieldset className="fieldset"><legend>{t("Push target classes")}</legend><p>{t("Leave all unchecked to target all classes. Published general notices appear in every academy portal.")}</p>
        <Checklist name="classes" items={classes} selected={item?JSON.parse(item.targets) as string[]:[]}/></fieldset>
      <Check name="promotional" label="Promotional alert (opt-in)" initial={Boolean(item?.promotional)}/><Check name="pinned" label="Pin to home" initial={Boolean(item?.pinned)}/>
      <button type="button" className="button outline" onClick={event=>{
        const form=event.currentTarget.form
        if(!form) return
        const data=new FormData(form)
        setError('')
        void api<{accounts:number;devices:number}>('/owner/notices/preview','POST',{classes:many(data,'classes'),promotional:check(data,'promotional')})
          .then(setPreview).catch(error=>setError(error instanceof Error?error.message:'Could not preview recipients'))
      }}>{t("Preview recipients")}</button>
      {preview&&<Alert>{t('Eligible accounts: {{accounts}} · Subscribed devices: {{devices}}',{accounts:preview.accounts,devices:preview.devices??0})}</Alert>}{error&&<Alert error>{error}</Alert>}
      <Select label="Publication status" name="status" initial={item?.status??'draft'} items={[{id:'draft',name:'Draft / unpublished'},{id:'published',name:'Published'},{id:'archived',name:'Archived'}]}/>
      <Check name="confirmed" label="I confirm this contains general academy information and no private student records"/>
    </ActionForm>}
  </DialogBox>
}
function NoticesPage() {
  const {t}=useTranslation()
  const query=useApi<Notices>('/owner/notices')
  return <Load query={query}>{data=><div className="stack"><PageTitle title="Notices & notifications"><NoticeEditor classes={data.classes}/></PageTitle>
    <div className="metric-grid">{['queued','attempting','accepted','failed','read'].map(state=><Panel className="metric" key={state}>
      <span className="feature-icon purple"><Bell size={19}/></span><small>{t(state[0].toUpperCase()+state.slice(1))}</small><strong>{data.jobs.find(row=>row.state===state)?.total??0}</strong></Panel>)}</div>
    <Panel title="Announcements">{data.rows.length?<div className="list">{data.rows.map(row=><div key={row.id} className="list-row">
      <div className="grow"><strong>{row.title}</strong><small>{t('Acknowledgments: {{count}}',{count:row.reads})}{row.pinned?' · '+t('Pinned'):''}</small><p>{row.body}</p></div>
      <Status value={row.status}/><Attachment id={row.attachment_id}/><NoticeEditor item={row} classes={data.classes}/></div>)}</div>:<Empty>No announcements yet.</Empty>}</Panel>
  </div>}</Load>
}
type Course={id:string;title:string;description:string;duration:string;fee:number;start_on:string|null;end_on:string|null;availability:string;published:number}
type Achievement={id:string;title:string;description:string;identifiable:number;consent_on:string|null;published:number;photo_id:string|null;photo_consent:number}
function MarketingEditor({kind,item}:{kind:'course'|'achievement';item?:Course|Achievement}) {
  const course=kind==='course'?item as Course|undefined:undefined
  const story=kind==='achievement'?item as Achievement|undefined:undefined
  return <FormDialog title={kind==='course'?(item?'Edit course':'Add course'):(item?'Edit achievement':'Add achievement')} label={item?'Edit':kind==='course'?'Add course':'Add achievement'} outline={Boolean(item)} save={async f=>{
    const photo=file(f,'photo')
    return api('/owner/marketing','POST',{
      kind,id:item?.id,title:val(f,'title'),description:val(f,'description'),published:check(f,'published'),
      ...(kind==='course'?{duration:val(f,'duration'),fee:toPaisa(f,'fee'),start:nullable(f,'start'),end:nullable(f,'end'),availability:val(f,'availability')}:
        {identifiable:check(f,'identifiable'),consentOn:nullable(f,'consentOn'),photoConsent:check(f,'photoConsent'),
          photoId:photo?(await upload(photo,'achievement_photo')).id:check(f,'removePhoto')?null:story?.photo_id??null}),
    })
  }}>
    <Input label="Title" name="title" initial={item?.title} required/><Textarea label="Description" name="description" initial={item?.description} required/>
    {kind==='course'?<div className="form-grid"><Input label="Duration" name="duration" initial={course?.duration} required/>
      <Input label="Fee (PKR)" name="fee" type="number" min={0} initial={(course?.fee??0)/100} required/>
      <Input label="Start date" name="start" type="date" initial={course?.start_on??''}/><Input label="End date" name="end" type="date" initial={course?.end_on??''}/>
      <Input label="Availability" name="availability" initial={course?.availability} required/></div>:
      <><Check name="identifiable" label="Includes identifiable information" initial={Boolean(story?.identifiable)}/>
      <Input label="Owner and guardian consent recorded on" name="consentOn" type="date" max={pkDate()} initial={story?.consent_on??''}/>
      <FileField label="Public achievement photo" name="photo" imagesOnly/>
      {story?.photo_id&&<><Attachment id={story.photo_id}/><Check label="Remove the current photo" name="removePhoto"/></>}
      <Check label="The owner and guardian explicitly consented to publishing this photo" name="photoConsent" initial={Boolean(story?.photo_consent)}/></>}
    <Check name="published" label="Publish publicly" initial={Boolean(item?.published)}/>
  </FormDialog>
}
type Promotion={id:string;title:string;description:string;link:string|null;published:number}
function PromotionEditor({item}:{item?:Promotion}) {
  return <FormDialog title={item?'Edit promotion':'Add promotion'} label={item?'Edit':'Add promotion'} outline={Boolean(item)} save={f=>api('/owner/marketing','POST',{
    kind:'promotion',id:item?.id,title:val(f,'title'),description:val(f,'description'),link:nullable(f,'link'),
    published:check(f,'published'),confirmed:check(f,'confirmed'),
  })}>
    <Input label="Title" name="title" initial={item?.title} required/>
    <Textarea label="Description" name="description" initial={item?.description} required/>
    <Input label="Vetted HTTPS link" name="link" type="url" initial={item?.link??''}/>
    <Check name="published" label="Publish publicly" initial={Boolean(item?.published)}/>
    <Check name="confirmed" label="I confirm this post contains only public academy information"/>
  </FormDialog>
}
function MarketingPage() {
  const {t}=useTranslation()
  const query=useApi<{achievements:Achievement[];courses:Course[];promotions:Promotion[];inquiries:{id:string;name:string;contact:string;message:string;course:string|null;closed_at:number|null}[]}>('/owner/marketing')
  return <Load query={query}>{data=><div className="stack"><PageTitle title="Public profile & Code Minor">
    <Link className="button outline" to="/academy">{t("Academy profile")} <ExternalLink size={16}/></Link><Link className="button outline" to="/code-minor">{t("Code Minor")} <ExternalLink size={16}/></Link></PageTitle>
    <div className="two-column"><Panel title="Verified achievements" action={<MarketingEditor kind="achievement"/>}>
      {data.achievements.length?<div className="list">{data.achievements.map(row=><div key={row.id} className="list-row"><div className="grow"><strong>{row.title}</strong><p>{row.description}</p></div>
        <Status value={row.published?'published':'pending'} label={row.published?'Published':'Draft'}/><MarketingEditor kind="achievement" item={row}/></div>)}</div>:<Empty/>}
    </Panel><Panel title="Code Minor courses" action={<MarketingEditor kind="course"/>}>
      {data.courses.length?<div className="list">{data.courses.map(row=><div key={row.id} className="list-row"><div className="grow"><strong>{row.title}</strong><small>{row.duration} · {asMoney(row.fee)}</small></div>
        <Status value={row.published?'published':'pending'} label={row.published?'Published':'Draft'}/><MarketingEditor kind="course" item={row}/></div>)}</div>:<Empty/>}
    </Panel></div>
    <Panel title="Public promotions" action={<PromotionEditor/>}>{data.promotions.length?<div className="list">{data.promotions.map(row=><div className="list-row" key={row.id}>
      <div className="grow"><strong>{row.title}</strong><p>{row.description}</p></div>
      <Status value={row.published?'published':'pending'} label={row.published?'Published':'Draft'}/><PromotionEditor item={row}/>
    </div>)}</div>:<Empty/>}</Panel>
    <Panel title="Admissions and course inquiries">{data.inquiries.length?<div className="list">{data.inquiries.map(row=><div className="list-row" key={row.id}>
      <div className="grow"><strong>{row.name}</strong><small>{row.contact} · {row.course??t('Academy admissions')}</small><p>{row.message}</p></div>
      {row.closed_at?<Status value="archived" label="Closed"/>:<FormDialog title="Close inquiry" label="Close" outline save={()=>api('/owner/marketing/inquiries/'+row.id+'/close','POST')}><p>{t("Confirm the inquiry has been handled.")}</p></FormDialog>}
    </div>)}</div>:<Empty/>}</Panel>
  </div>}</Load>
}
type Devices={devices:{id:string;name:string;role:string;label:string;seen_at:number;revoked_at:number|null;installation_id:string|null}[];next:string|null;
  invites:{id:string;name:string;role:string;expires_at:number;consumed_by:string|null;revoked_at:number|null}[]}
function DevicesPage() {
  const {t,i18n}=useTranslation()
  const [before,setBefore]=useState('')
  const query=useApi<Devices>('/owner/devices?before='+encodeURIComponent(before))
  return <Load query={query}>{data=><div className="stack"><PageTitle title="Devices & invitations" subtitle="Revoke a lost device or expire an unused link."><Link className="button primary" to="/portal/students">{t("Create invitation")}</Link></PageTitle>
    <Panel title="Device sessions" icon={<Smartphone size={19}/>}>{data.devices.length?<div className="list">{data.devices.map(row=><div className="list-row" key={row.id}>
      <div className="grow"><strong>{row.name} · {t(row.role==='owner'?'Owner':row.role==='parent'?'Parent':'Student')}</strong><small>{row.label}{row.installation_id?' · '+t('Shared phone'):''}</small><small>{t("Last active")} {asDate(row.seen_at,i18n.language)}</small></div>
      <Status value={row.revoked_at?'archived':'active'} label={row.revoked_at?'Revoked':'Active'}/>
      {!row.revoked_at&&<FormDialog title={t('Revoke device for {{name}}',{name:row.name})} label={row.installation_id?'Revoke profile':'Revoke'} outline button="Verify & revoke" save={async()=>{
        await signWithPasskey(true);return api('/owner/devices/'+row.id+'/revoke','POST')
      }}><p>{t("Confirm ending this device’s session and push subscription.")}</p></FormDialog>}
      {!row.revoked_at&&row.installation_id&&data.devices.find(item=>item.installation_id===row.installation_id&&!item.revoked_at)?.id===row.id&&
        <FormDialog title="Revoke all profiles on this phone" outline button="Verify & revoke" save={async()=>{
          await signWithPasskey(true);return api('/owner/installations/'+row.installation_id+'/revoke','POST')
        }}><p>{t('This removes every approved profile on this phone.')}</p></FormDialog>}

    </div>)}</div>:<Empty/>}{data.next&&<button className="button outline" onClick={()=>setBefore(data.next??'')}>{t("Next page")}</button>}</Panel>
    <Panel title="Activation invitations" icon={<KeyRound size={19}/>}>{data.invites.length?<div className="list">{data.invites.map(row=>{
      const current=!row.consumed_by&&!row.revoked_at&&row.expires_at>Date.now()
      return <div className="list-row" key={row.id}><div className="grow"><strong>{row.name}</strong><small>{t(row.role==='owner'?'Owner':row.role==='parent'?'Parent':'Student')}{t("· Expires")} {asDate(row.expires_at,i18n.language)}</small></div>
        <Status value={current?'active':'archived'} label={row.consumed_by?'Used':row.revoked_at?'Revoked':current?'Active':'Expired'}/>
        {current&&<FormDialog title="Revoke invitation" label="Revoke" outline button="Verify & revoke" save={async()=>{
          await signWithPasskey(true);return api('/owner/invites/'+row.id+'/revoke','POST')
        }}><p>{t("Confirm disabling this unused link.")}</p></FormDialog>}</div>
    })}</div>:<Empty/>}</Panel>
  </div>}</Load>
}
function AuditPage() {
  const {t,i18n}=useTranslation()
  const [before,setBefore]=useState('')
  const query=useApi<{rows:{id:string;action:string;entity:string;entity_id:string;created_at:number;name:string|null}[];next:string|null}>('/owner/audit?before='+encodeURIComponent(before))
  return <div className="stack"><PageTitle title="Audit log"/><Panel title="Account and record changes" icon={<Shield size={20}/>}>
    <Load query={query}>{data=>data.rows.length?<div className="list">{data.rows.map(row=><div className="list-row" key={row.id}>
      <div className="grow"><strong>{t('audit.action.'+row.action,{defaultValue:row.action.replaceAll('_',' ')})} · {t('audit.entity.'+row.entity,{defaultValue:row.entity.replaceAll('_',' ')})}</strong><small>{row.name??t('System')} · {row.entity_id}</small></div><time>{asDate(row.created_at,i18n.language)}</time></div>)}
      {data.next&&<button className="button outline" onClick={()=>setBefore(data.next??'')}>{t("Older records")}</button>}
    </div>:<Empty/>}</Load>
  </Panel></div>
}
function BackupPage() {
  const {t}=useTranslation()
  const [tables,setTables]=useState<string[]>([])
  const [status,setStatus]=useState('')
  return <div className="stack"><PageTitle title="Backup"/><Panel title="Operational data export" icon={<Download size={20}/>}>
    <ActionForm button="Verify your passkey" invalidateData={false} save={async()=>{await signWithPasskey(true);setTables((await api<{tables:string[]}>('/owner/backup-tables')).tables)}}>
      <p>{t("Save operational exports to encrypted offline storage. Use the database backup procedure in the README for a full restore.")}</p>
    </ActionForm>
    {tables.length>0&&<ActionForm button="Download table" invalidateData={false} save={async f=>{
      const table=val(f,'table')
      let cursor:number|null=0
      const rows:unknown[]=[]
      while(cursor!==null) {
        const page:{rows:unknown[];next:number|null}=await api('/owner/backup?table='+table+'&after='+cursor)
        rows.push(...page.rows);cursor=page.next
      }
      const url=URL.createObjectURL(new Blob([JSON.stringify({table,rows},null,2)],{type:'application/json'}))
      const link=document.createElement('a')
      link.href=url;link.download=table+'.json';link.click()
      setTimeout(()=>URL.revokeObjectURL(url),3000)
      setStatus(t('Records exported: {{count}}',{count:rows.length}))
    }}><Select label="Table" name="table" items={tables.map(id=>({id,name:id}))}/>{status&&<Alert>{status}</Alert>}</ActionForm>}
  </Panel></div>
}
export default function Administration({section}:{section:string}) {
  switch(section) {
    case 'settings':return <SettingsPage/>
    case 'notices':return <NoticesPage/>
    case 'marketing':return <MarketingPage/>
    case 'devices':return <DevicesPage/>
    case 'audit':return <AuditPage/>
    case 'backup':return <BackupPage/>
    default:return <Empty/>
  }
}
