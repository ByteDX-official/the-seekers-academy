const formatDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit',
})
const formatTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Karachi', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

export const pkDate = (at: Date | number = Date.now()) => formatDay.format(at)
export const pkTime = (at: Date | number = Date.now()) => formatTime.format(at)
function utcDate(year: number, month: number, day: number) {
  return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10)
}
export function addDays(day: string, count: number) {
  const [year, month, date] = day.split('-').map(Number)
  return utcDate(year, month - 1, date + count)
}
export function anchorDay(day: string, anchor: number, offset = 0) {
  const [year, month] = day.split('-').map(Number)
  const monthIndex = month - 1 + offset
  const last = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate()
  return utcDate(year, monthIndex, Math.min(anchor, last))
}
export function cycleFor(day: string, anchor: number, window: number, offset = 0) {
  const current = anchorDay(day, anchor)
  const relative = (current > day ? -1 : 0) + offset
  const start = anchorDay(day, anchor, relative)
  const end = addDays(anchorDay(day, anchor, relative + 1), -1)
  const due = addDays(start, window - 1)
  return { start, end, due: due < end ? due : end }
}
export function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)
}
