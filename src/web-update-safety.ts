const quietMs=8_000
let operations=0
let interactedAt=Number.NEGATIVE_INFINITY
const edited=new Set<Element>()

export function beginWebOperation() {
  operations++
  return ()=>{
    operations--
    interactedAt=Date.now()
  }
}
export function markWebFormSaved(form:HTMLFormElement) {
  for(const field of edited) if(form.contains(field)) edited.delete(field)
}
export function observeWebEdits() {
  const interact=()=>{interactedAt=Date.now()}
  const edit=(event:Event)=>{
    interact()
    if(event.target instanceof Element&&event.target.matches('input,select,textarea,[contenteditable]')) edited.add(event.target)
  }
  document.addEventListener('input',edit,true)
  document.addEventListener('change',edit,true)
  document.addEventListener('pointerdown',interact,true)
  document.addEventListener('submit',interact,true)
  return ()=>{
    document.removeEventListener('input',edit,true)
    document.removeEventListener('change',edit,true)
    document.removeEventListener('pointerdown',interact,true)
    document.removeEventListener('submit',interact,true)
  }
}
export function safeToUpdate(manual=false) {
  for(const field of edited) if(!field.isConnected) edited.delete(field)
  const editing=document.activeElement?.matches('input,select,textarea,[contenteditable]')
  return navigator.onLine&&!/^\/(?:activate|setup|recover|open-update)\/?$/u.test(location.pathname)&&!operations&&!edited.size&&!editing&&!document.querySelector('[role="dialog"], [data-update-protect]')&&
    (manual||Date.now()-interactedAt>=quietMs)
}
