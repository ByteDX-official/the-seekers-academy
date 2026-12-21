import { BookOpen } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { diaryNames, pkDate } from '../../shared/domain'
import { api, queryClient, useApi } from '../api'
import { ActionForm, Alert, DayChooser, Empty, Load, nullable, PageTitle, Panel, Select, Textarea, val } from '../ui'
import type { Catalogue } from './model'

type Status=keyof typeof diaryNames
type DiaryRow={id:string;name:string;class_id:string;class_name:string;status:Status|null;version:number|null;remarks:string|null;subject_id:string|null;editable:number}
function Entry({row,day}:{row:DiaryRow;day:string}) {
  const {t}=useTranslation()
  const lock=useRef(false)
  const [state,setState]=useState('')
  const catalogue=useApi<Catalogue>('/owner/settings',Boolean(row.editable))
  async function save(status:Status,optional:{remarks:string;subjectId:string|null}|null=null) {
    if(lock.current)return
    lock.current=true
    setState('Saving…')
    try {
      await api('/owner/school-diary/'+row.id,'PUT',{day,status,expectedVersion:row.version??0,...optional})
      await queryClient.invalidateQueries({queryKey:['/owner/school-diary?day='+day],exact:true})
      setState('Saved')
    } catch(error) {
      setState(error instanceof Error?error.message:'The request could not be completed')
      void queryClient.invalidateQueries({queryKey:['/owner/school-diary?day='+day],exact:true})
      if(optional)throw error
    } finally {lock.current=false}
  }
  return <div className="list-row diary-entry" role="group" aria-label={row.name}>
    <div className="grow"><strong>{row.name}</strong><small>{row.class_name} · {t(row.status?diaryNames[row.status]:'Unmarked')}</small></div>
    {Boolean(row.editable)&&<div className="button-group">
      {(Object.keys(diaryNames) as Status[]).map(status=><button className={'button '+(row.status===status?'primary':'outline')} key={status}
        type="button" aria-pressed={row.status===status} disabled={state==='Saving…'} onClick={()=>void save(status)}>{t(diaryNames[status])}</button>)}
    </div>}
    {row.editable===1&&row.status&&<details><summary>{t('Subject and remarks')}</summary>
      <ActionForm key={row.version} invalidateData={false} save={f=>save(row.status??'none',{remarks:val(f,'remarks'),subjectId:nullable(f,'subjectId')})}>
        <Select label="Subject" name="subjectId" optional items={catalogue.data?.subjects.filter(item=>item.class_id===row.class_id)??[]} initial={row.subject_id??''} translateItems={false}/>
        <Textarea label="Teacher remarks" name="remarks" initial={row.remarks??''}/>
      </ActionForm>
    </details>}
    {state&&<Alert error={state!=='Saved'&&state!=='Saving…'}>{state}</Alert>}
  </div>
}
export default function SchoolDiary() {
  const {t}=useTranslation()
  const [day,setDay]=useState(pkDate)
  const [group,setGroup]=useState('')
  const query=useApi<{rows:DiaryRow[]}>('/owner/school-diary?day='+day)
  return <div className="stack"><PageTitle title="School diary"><DayChooser day={day} onChange={setDay}/></PageTitle>
    <Panel title="Mark school diary" icon={<BookOpen size={20}/>}>
      <Load query={query}>{data=>{
        const groups=[...new Map(data.rows.map(row=>[row.class_id,row.class_name]))]
        const rows=data.rows.filter(row=>!group||row.class_id===group)
        return <><div className="filter-bar"><select aria-label={t('Filter class')} value={group} onChange={event=>setGroup(event.target.value)}>
          <option value="">{t('All classes')}</option>{groups.map(([id,name])=><option value={id} key={id}>{name}</option>)}
        </select></div>{rows.length?<div className="list">{rows.map(row=><Entry row={row} day={day} key={day+row.id}/>)}</div>:<Empty>No students match this view.</Empty>}</>
      }}</Load>
    </Panel>
  </div>
}
