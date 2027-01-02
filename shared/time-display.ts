import { pkTime } from './calendar'

const wallPattern=/^(?:[01]\d|2[0-3]):[0-5]\d$/u

export function splitWallTime(value:string) {
  if(!wallPattern.test(value)) return null
  const [hour,minute]=value.split(':')
  return {hour:String(Number(hour)%12||12),minute,period:Number(hour)>=12?'PM':'AM'}
}

export function toWallTime(hour:string,minute:string,period:string) {
  if(!/^(?:[1-9]|1[0-2])$/u.test(hour)||!/^\d{2}$/u.test(minute)||Number(minute)>59||!['AM','PM'].includes(period)) return ''
  return String(Number(hour)%12+(period==='PM'?12:0)).padStart(2,'0')+':'+minute
}

export function displayWallTime(value:string,language='en') {
  const time=splitWallTime(value)
  if(!time) return ''
  const period=language==='ur'?(time.period==='AM'?'قبل دوپہر':'بعد دوپہر'):time.period
  return time.hour+':'+time.minute+' '+period
}

export const displayInstant=(at:number,language='en')=>displayWallTime(pkTime(at),language)
export const displayTimeRange=(start:string,end:string,language='en')=>displayWallTime(start,language)+' – '+displayWallTime(end,language)
