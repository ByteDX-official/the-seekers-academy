import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { splitWallTime, toWallTime } from '../shared/time-display'

export function TimeField({label,name,initial}:{label:string;name:string;initial:string}) {
  const {t,i18n}=useTranslation()
  const [time,setTime]=useState(()=>splitWallTime(initial)??{hour:'12',minute:'00',period:'AM'})
  const update=(key:keyof typeof time,value:string)=>setTime(current=>({...current,[key]:value}))
  return <fieldset className="fieldset time-field">
    <legend>{t(label)}</legend>
    <input type="hidden" name={name} value={toWallTime(time.hour,time.minute?time.minute.padStart(2,'0'):'',time.period)}/>
    <div className="time-parts">
      <label><span>{t('Hour')}</span><select value={time.hour} onChange={event=>update('hour',event.target.value)}>
        {Array.from({length:12},(_,i)=>String(i+1)).map(value=><option key={value}>{value}</option>)}
      </select></label>
      <label><span>{t('Minute')}</span><input value={time.minute} type="text" inputMode="numeric" required maxLength={2} pattern="[0-9]|[0-5][0-9]"
        onChange={event=>update('minute',event.target.value)} onBlur={()=>{if(/^\d$/u.test(time.minute)) update('minute','0'+time.minute)}}/></label>
      <label><span>{t('AM or PM')}</span><select value={time.period} onChange={event=>update('period',event.target.value)}>
        <option value="AM">{i18n.language==='ur'?'قبل دوپہر':'AM'}</option>
        <option value="PM">{i18n.language==='ur'?'بعد دوپہر':'PM'}</option>
      </select></label>
    </div>
  </fieldset>
}
