import { BookOpen, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, invalidate, useApi } from '../api'
import { ActionForm, Alert, Empty, Field, FormDialog, Input, Load, Panel, Select, Status, val } from '../ui'
import type { Catalogue } from './model'

type Master={id:string;name:string;archived:number;assigned_count:number}
type Assignment={class_id:string;subject_id:string;master_id:string;assignment:'default'|'optional'}
type MasterList={masters:Master[];assignments:Assignment[];unresolved:{id:string;name:string;class_id:string;class_name:string}[]}

export function AddMasterSubject({classId,onAdded}:{classId:string;onAdded:(id:string)=>void}) {
  const {t}=useTranslation()
  const [selection,setSelection]=useState('')
  const [name,setName]=useState('')
  const [created,setCreated]=useState<{name:string;id:string}>()
  const [open,setOpen]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const query=useApi<MasterList>('/owner/master-subjects',open)
  const mapped=new Set(query.data?.assignments.filter(row=>row.class_id===classId).map(row=>row.master_id))
  const available=query.data?.masters.filter(row=>!row.archived&&!mapped.has(row.id))??[]
  async function add(create:boolean) {
    if(busy) return
    setBusy(true);setError('')
    try {
      const title=name.trim()
      let master=selection
      if(create) {
        master=created?.name===title?created.id:(await api<{id:string}>('/owner/master-subjects','POST',{name:title})).id
        setCreated({name:title,id:master})
      }
      const result=await api<{id:string}>('/owner/classes/'+classId+'/subjects/'+master,'POST')
      onAdded(result.id)
      setSelection('');setName('');setCreated(undefined)
      await invalidate()
    } catch(error) {setError(error instanceof Error?error.message:'The request could not be completed')}
    finally {setBusy(false)}
  }
  return <details onToggle={event=>setOpen(event.currentTarget.open)}><summary>{t('Add a subject for this student')}</summary>
    <div className="stack">
      <Field label="Existing master subject"><select value={selection} onChange={event=>setSelection(event.target.value)}>
        <option value="">{t('Choose…')}</option>{available.map(row=><option value={row.id} key={row.id}>{row.name}</option>)}
      </select></Field>
      <button type="button" className="button outline" disabled={!selection||busy} onClick={()=>void add(false)}>{t('Add selected subject')}</button>
      <Field label="New master subject"><input value={name} maxLength={120} onChange={event=>setName(event.target.value)}/></Field>
      <button type="button" className="button outline" disabled={!name.trim()||busy} onClick={()=>void add(true)}><Plus size={17}/>{t('Create and add subject')}</button>
      {error&&<Alert error>{error}</Alert>}
    </div>
  </details>
}

function ClassAssignments({classes,data,classId}:{classes:Catalogue['classes'];data:MasterList;classId:string}) {
  const {t}=useTranslation()
  const active=data.masters.filter(row=>!row.archived)
  const assigned=(id:string)=>data.assignments.filter(row=>row.class_id===id&&row.assignment==='default').map(row=>row.master_id)
  const [selected,setSelected]=useState(()=>assigned(classId))
  const [search,setSearch]=useState('')
  const [copy,setCopy]=useState('')
  const visible=active.filter(row=>row.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
  return <ActionForm button="Save class subjects" save={()=>api('/owner/classes/'+classId+'/subjects','PUT',{masters:selected})}>
    <div className="form-grid">
      <Field label="Search subjects"><input type="search" value={search} onChange={event=>setSearch(event.target.value)}/></Field>
      <Field label="Copy subjects from class"><select value={copy} onChange={event=>{
        const source=event.target.value
        setCopy(source)
        if(source) setSelected(assigned(source))
      }}><option value="">{t('Choose…')}</option>{classes.filter(row=>row.id!==classId).map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></Field>
    </div>
    <div className="button-group">
      <button className="button outline" type="button" onClick={()=>setSelected(active.map(row=>row.id))}>{t('Select all')}</button>
      <button className="button outline" type="button" onClick={()=>setSelected([])}>{t('Clear all')}</button>
      <span role="status">{t('Assigned subjects: {{count}}',{count:selected.length})}</span>
    </div>
    {visible.length?<fieldset className="fieldset catalogue-options"><legend>{t('Default subjects')}</legend>
      {visible.map(row=><label className="check" key={row.id}><input type="checkbox" checked={selected.includes(row.id)} onChange={event=>{
        const checked=event.target.checked
        setSelected(current=>checked?[...current,row.id]:current.filter(id=>id!==row.id))
      }}/><bdi>{row.name}</bdi></label>)}
    </fieldset>:<Empty>No subjects match this search.</Empty>}
    <p>{t('Changing class defaults preserves existing enrollments and curriculum.')}</p>
  </ActionForm>
}
export default function SubjectCatalogue({catalogue,curriculumAction}:{catalogue:Catalogue;curriculumAction:React.ReactNode}) {
  const {t}=useTranslation()
  const [classId,setClassId]=useState(catalogue.classes[0]?.id??'')
  const [search,setSearch]=useState('')
  const [archived,setArchived]=useState(false)
  const query=useApi<MasterList>('/owner/master-subjects')
  const curriculum=catalogue.subjects.filter(row=>row.class_id===classId)
  return <Load query={query}>{data=><div className="stack subject-catalogue">
    <Panel title="Master subject catalogue" icon={<BookOpen size={19}/>} action={<FormDialog title="Create master subject" icon={<Plus size={17}/>}
      save={f=>api('/owner/master-subjects','POST',{name:val(f,'name')})}><Input label="Subject name" name="name" required/></FormDialog>}>
      <div className="filter-bar">
        <Field label="Find master subjects"><input type="search" value={search} onChange={event=>setSearch(event.target.value)}/></Field>
        <label className="check"><input type="checkbox" checked={archived} onChange={event=>setArchived(event.target.checked)}/>{t('Show archived subjects')}</label>
      </div>
      <div className="list">{data.masters.filter(row=>(archived||!row.archived)&&row.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())).map(row=>
        <div className="list-row" key={row.id}><div className="grow"><strong><bdi>{row.name}</bdi></strong><small>{t('Assigned classes: {{count}}',{count:row.assigned_count})}</small></div>
          {row.archived===1&&<Status value="archived"/>}
          <FormDialog title={t('Edit {{name}}',{name:row.name})} label="Edit" outline save={f=>api('/owner/master-subjects/'+row.id,'PATCH',{name:val(f,'name')})}>
            <Input label="Subject name" name="name" initial={row.name} required/>
          </FormDialog>
          <FormDialog title={row.archived?'Restore subject':'Archive unused subject'} label={row.archived?'Restore':'Archive'} outline
            save={()=>api('/owner/master-subjects/'+row.id,'PATCH',{archived:!row.archived})}>
            <p>{t('Existing academic records keep their original subject names and history.')}</p>
          </FormDialog>
        </div>
      )}</div>
      {data.unresolved.length>0&&<details className="inner"><summary>{t('Subject mappings to review')} · {data.unresolved.length}</summary>
        {data.unresolved.map(row=><div className="list-row" key={row.id}><div className="grow"><strong>{row.name}</strong><small>{row.class_name}</small></div>
          <FormDialog title="Resolve subject mapping" label="Resolve" outline save={f=>api('/owner/subjects/'+row.id+'/resolve','POST',{master:val(f,'master')})}>
            <p>{t('Select the matching master subject. Create a distinct subject if this record represents different coursework.')}</p>
            <Select label="Master subject" name="master" items={data.masters.filter(master=>!master.archived&&
              !data.assignments.some(link=>link.class_id===row.class_id&&link.master_id===master.id))} translateItems={false}/>
          </FormDialog>
        </div>)}
      </details>}
    </Panel>
    <Panel title="Class subject assignments">
      <div className="inner"><Field label="Assignment class"><select value={classId} onChange={event=>setClassId(event.target.value)}>
        {catalogue.classes.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}
      </select></Field></div>
      {classId&&<ClassAssignments key={classId+':'+data.assignments.filter(row=>row.class_id===classId).map(row=>row.master_id+row.assignment).join(',')}
        classes={catalogue.classes} data={data} classId={classId}/>}
      {data.assignments.some(row=>row.class_id===classId&&row.assignment==='optional')&&
        <details className="inner"><summary>{t('Optional class subjects')}</summary>
          {data.assignments.filter(row=>row.class_id===classId&&row.assignment==='optional').map(row=>
            <div className="list-row" key={row.master_id}><strong className="grow">{data.masters.find(master=>master.id===row.master_id)?.name}</strong>
              <FormDialog title="Remove from class" outline save={()=>api('/owner/classes/'+classId+'/subjects/'+row.master_id,'DELETE')}>
                <p>{t('Changing class defaults preserves existing enrollments and curriculum.')}</p>
              </FormDialog>
            </div>)}
        </details>}
    </Panel>
    <Panel title="Class curriculum" action={curriculumAction}>
      <div className="inner stack">{curriculum.length?curriculum.map(row=><details key={row.id}>
        <summary><bdi>{row.name}</bdi>{row.assignment==='removed'?' · '+t('Historical assignment'):''}</summary>
        <p><code>{row.id}</code> · {t('Weight')} {row.weight}</p>
        {catalogue.versions.filter(version=>version.subject_id===row.id).map(version=><div className="stack" key={version.id}>
          <strong>{version.name}</strong>
          <ul>{catalogue.units.filter(unit=>unit.version_id===version.id).map(unit=><li key={unit.id}>{unit.title} · {unit.weight}</li>)}</ul>
        </div>)}
      </details>):<Empty>No subjects assigned.</Empty>}</div>
    </Panel>
  </div>}</Load>
}
