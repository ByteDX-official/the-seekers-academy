export const destinations={
  updates:'/portal/updates',
  attendance:'/portal/attendance',
  learning:'/portal/learning',
  tests:'/portal/tests',
  fees:'/portal/fees',
} as const
export const audienceRoles=['everyone','parent','student'] as const
export const categories=[
  'Important Announcement','Academy Update','Examination Reminder','Study Motivation','Holiday',
  'General Reminder','Code Minor / Computer Course','Custom Message',
] as const
export const notificationIcon='/icons/192.png'
export const notificationBadge='/icons/notification-badge.png'
export const notificationRoute='/portal/updates'
const pushMessages:Readonly<Record<string,string>>={
  custom:'You have a new academy message.',
  attendance:'An attendance update is available.',
  learning:'A learning update is available.',
  test:'A test update is available.',
  fee:'A fee update is available.',
  payment:'A payment update is available.',
  announcement:'A new academy announcement is available.',
}
export function pushMessage(kind:unknown) {
  return typeof kind==='string'&&Object.hasOwn(pushMessages,kind)?pushMessages[kind]:'You have a new academy update.'
}
export const safeId=(id:unknown):id is string=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,80}$/u.test(id)
export function notificationClickPath(id:unknown) {
  return typeof id==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u.test(id)?'/open-update?notice='+id:notificationRoute
}
export function inboxDestination(path:string,role:'owner'|'parent'|'student',student?:string|null) {
  if(/^\/portal\/(?:fees\?proof=|leave\?request=)[A-Za-z0-9_-]{1,80}$/u.test(path)) return role==='owner'?path:notificationRoute
  if(/^\/portal\/receipt\/[A-Za-z0-9_-]{1,80}$/u.test(path)) return role==='student'?notificationRoute:path
  if(!['/portal','/portal/profile',...Object.values(destinations)].includes(path)) return notificationRoute
  if(role==='student'&&path===destinations.fees) return notificationRoute
  return role!=='owner'&&safeId(student)?path+'?child='+student:path
}
