import type { PaperSet } from '../../../shared/assessment/engine'
import { answerKey } from '../../../shared/assessment/engine'
import type { PaperSnapshot } from '../../../shared/assessment/paper'
import type { Block } from '../../../shared/assessment/schema'

function append(parent:Node,...children:Node[]) {
  for(const child of children) parent.appendChild(child)
}

export type Layout='standard'|'compact'|'two'
export type Labels={className:string;subject:string;medium:string;session:string;date:string;duration:string;marks:string;
  student:string;roll:string;coverage:string;set:string;minutes:string;key:string;choice:(attempt:number,count:number,marks:number)=>string}
export const documentLabels=(urdu:boolean):Labels=>urdu?{
  className:'جماعت',subject:'مضمون',medium:'ذریعہ',session:'تعلیمی سال',date:'تاریخ',duration:'دورانیہ',marks:'نمبر',
  student:'نام',roll:'رول نمبر',coverage:'نصاب',set:'سیٹ',minutes:'منٹ',key:'معروضی جواب نامہ',
  choice:(attempt,count,marks)=>'کل '+count+' میں سے '+attempt+' حل کریں۔ فی سوال '+marks+' نمبر۔',
}:{
  className:'Class',subject:'Subject',medium:'Medium',session:'Session',date:'Date',duration:'Duration',marks:'Marks',
  student:'Name',roll:'Roll no.',coverage:'Coverage',set:'Set',minutes:'min',key:'MCQ answer key',
  choice:(attempt,count,marks)=>'Attempt '+attempt+' of '+count+'. '+marks+(marks===1?' mark each.':' marks each.'),
}
export const useUrdu=(paper:PaperSnapshot)=>paper.generated.request.scope.medium==='ur'
export const editingText=(paper:PaperSnapshot,set:string,number:number)=>paper.edits?.[set+'-'+number]
export function headerDetails(paper:PaperSnapshot,set:PaperSet,labels:Labels) {
  const source=paper.generated
  const variant={en:'English',ur:'اردو',bilingual:'English / اردو'}[source.request.scope.medium]
  return [
    labels.className+' '+paper.className.replace(/^Class\s+/iu,''),labels.subject+' '+paper.subjectName,labels.medium+' '+variant,
    labels.session+' \u2066'+source.request.scope.session+'\u2069',paper.meta.date?labels.date+' '+paper.meta.date:'',
    labels.duration+' '+source.request.pattern.duration+' '+labels.minutes,
    labels.marks+' '+source.total,labels.set+' '+set.label,
  ].filter(Boolean)
}
export function coverage(paper:PaperSnapshot) {
  const ids=new Set(paper.generated.request.coverage.map(ref=>ref.chapter))
  return paper.generated.catalogue.chapters.filter(chapter=>ids.has(chapter.id)).map(chapter=>chapter.name).join(' · ')
}
function el<K extends keyof HTMLElementTagNameMap>(tag:K,value?:string,css?:string) {
  const node=document.createElement(tag)
  if(value) node.textContent=value
  if(css) node.style.cssText=css
  return node
}
function mathNode(tag:string,value?:string) {
  const node=document.createElementNS('http://www.w3.org/1998/Math/MathML',tag)
  if(value) node.textContent=value
  return node
}
function expression(block:Extract<Block,{format:'math'}>) {
  const {kind,rows}=block.expression
  const root=mathNode('math')
  root.setAttribute('dir','ltr')
  if(kind==='matrix') {
    const row=mathNode('mrow'),table=mathNode('mtable')
    for(const values of rows) {
      const tr=mathNode('mtr')
      for(const value of values) {
        const td=mathNode('mtd')
        append(td,mathNode('mtext',value))
        append(tr,td)
      }
      append(table,tr)
    }
    append(row,mathNode('mo','['),table,mathNode('mo',']'))
    append(root,row)
  } else {
    const operator=mathNode({fraction:'mfrac',root:'msqrt',power:'msup'}[kind])
    append(operator,...rows[0].map(value=>mathNode('mtext',value)))
    append(root,operator)
  }
  if(block.expression.equals) append(root,mathNode('mo','='),mathNode('mtext',block.expression.equals))
  return root
}
export function diagramCanvas(block:Extract<Block,{format:'diagram'}>) {
  const canvas=document.createElement('canvas')
  canvas.width=400
  canvas.height=400
  canvas.setAttribute('role','img')
  canvas.setAttribute('aria-label',block.alt)
  canvas.style.cssText='width:100px;height:100px;display:block'
  const draw=canvas.getContext('2d')
  if(!draw) throw new Error('Diagram rendering is unavailable.')
  draw.fillStyle='white'
  draw.fillRect(0,0,400,400)
  draw.strokeStyle='#171717'
  draw.lineWidth=6
  for(const [x,y,x2,y2] of block.lines) {
    draw.beginPath()
    draw.moveTo(8+x*3.84,8+y*3.84)
    draw.lineTo(8+x2*3.84,8+y2*3.84)
    draw.stroke()
  }
  return canvas
}

export function renderBlock(block:Block) {
  const node=el('div')
  if(block.format==='text'){
    node.dir=block.lang==='ur'?'rtl':'ltr'
    node.lang=block.lang
    node.style.whiteSpace='pre-line'
    node.textContent=block.text
  } else if(block.format==='math') {
    node.dir='ltr'
    append(node,expression(block))
  } else {
    append(node,diagramCanvas(block))
  }
  return node
}
const paragraph=(value:string)=>el('p',value,'margin:3px 0;color:inherit;')
function header(paper:PaperSnapshot,set:PaperSet,keys:boolean) {
  const labels=documentLabels(useUrdu(paper))
  const header=el('header',undefined,'text-align:center;border-bottom:1px solid;padding-bottom:5px;margin-bottom:6px')
  if(paper.branding.logoUrl) {
    const logo=el('img',undefined,'width:70px;height:42px;object-fit:contain;display:block;margin:0 auto;')
    logo.src=paper.branding.logoUrl
    logo.alt=''
    append(header,logo)
  }
  append(header,el('div',paper.branding.name,'font-weight:bold'),el('h2',paper.meta.title+(keys?' · '+labels.key:''),'font-size:1.35em;margin:3px 0;'))
  append(header,paragraph(headerDetails(paper,set,labels).join('  |  ')))
  if(!keys){
    append(header,paragraph(labels.coverage+' — '+coverage(paper)))
    if(paper.meta.showStudentFields) append(header,paragraph(labels.student+' ______________________    '+labels.roll+' __________'))
    if(paper.meta.instructions) append(header,paragraph(paper.meta.instructions))
  }
  return header
}

function entries(paper:PaperSnapshot,set:PaperSet,keys:boolean) {
  if(keys) return answerKey(set).map(item=>el('div',item.number+'. '+item.answer,'padding:3px 0'))
  const labels=documentLabels(useUrdu(paper))
  return set.items.map((item,index)=>{
    const node=el('div',undefined,'margin:0 0 7px;break-inside:avoid')
    const previous=set.items[index-1]
    const section=paper.generated.request.pattern.sections[item.section]
    const group=section.groups[item.group]
    if(previous?.section!==item.section) {
      append(node,el('h3',section.title,'font-size:1.12em;margin:3px 0;border-bottom:1px solid #aaa;'))
      if(section.instructions) append(node,paragraph(section.instructions))
    }
    if(previous?.section!==item.section || previous.group!==item.group) append(node,paragraph(labels.choice(group.attempt,group.count,group.marks)))
    const line=el('div',undefined,'display:flex;align-items:flex-start;gap:7px')
    const body=el('div',undefined,'flex:1;min-width:0')
    const edit=editingText(paper,set.label,item.number)
    const original=item.question.body[0]
    const blocks=edit&&original.format==='text'?[{...original,text:edit}]:item.question.body
    append(body,...blocks.map(renderBlock))
    if(item.question.options){
      const options=el('div',undefined,'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2px 12px;padding-top:2px')
      item.question.options.forEach((blocks,choice)=>{
        const row=el('div',undefined,'display:flex;gap:5px;align-items:flex-start')
        const value=el('div',undefined,'min-width:0;flex:1;text-align:'+(useUrdu(paper)?'right':'left'))
        append(value,...blocks.map(renderBlock))
        append(row,el('b',String.fromCharCode(65+choice)+'.'),value)
        append(options,row)
      })
      append(body,options)
    }
    append(line,el('b',String(item.number)+'.'),body)
    append(node,line)
    return node
  })
}
export function previewDocument(paper:PaperSnapshot,set:PaperSet,keys=false) {
  const node=el('article',undefined,'background:white;color:#171717;font:15px/1.55 "Noto Sans Arabic",sans-serif;padding:14px;overflow-wrap:anywhere;')
  node.dir=useUrdu(paper)?'rtl':'ltr'
  append(node,header(paper,set,keys),...entries(paper,set,keys))
  return node
}

export async function layoutPages(host:HTMLElement,paper:PaperSnapshot,set:PaperSet,layout:Layout,keys:boolean) {
  const pages:HTMLElement[]=[]
  const make=()=>{
    const page=el('article',undefined,'position:relative;box-sizing:border-box;flex:none;width:794px;height:1123px;background:#fff;color:#171717;'+
      'font-family:"Noto Sans Arabic",Arial,sans-serif;overflow-wrap:anywhere;padding:'+(layout==='standard'?'48px':'30px')+';'+
      'font-size:'+(layout==='standard'?'15px':'14px')+';line-height:1.55;')
    page.className='assessment-sheet'
    page.dir=useUrdu(paper)?'rtl':'ltr'
    const body=el('div',undefined,'text-align:'+(useUrdu(paper)?'right':'left'))
    append(page,body)
    append(host,page)
    pages.push(page)
    return body
  }
  let body=make()
  append(body,header(paper,set,keys))
  const images=Array.from(body.querySelectorAll('img'))
  await Promise.all(images.map(image=>image.decode()))
  await document.fonts.ready
  const blocks=entries(paper,set,keys)
  const budget=layout==='standard'?997:1032
  if(layout==='two'){
    append(body,...blocks)
    if(body.getBoundingClientRect().height>500) throw new Error('This paper exceeds half an A4 sheet at a readable size. Choose compact A4.')
    body.style.height='528px'
    body.style.borderBottom='1px dashed #555'
    const copy=el('div',undefined,'padding-top:10px')
    append(copy,header(paper,set,keys),...entries(paper,set,keys))
    append(pages[0],copy)
  } else {
    for(const node of blocks) {
      append(body,node)
      if(body.getBoundingClientRect().height<=budget) continue
      node.remove()
      body=make()
      append(body,node)
      if(body.getBoundingClientRect().height>budget) throw new Error('A question block exceeds one page. Shorten the block before exporting.')
    }
  }
  pages.forEach((page,index)=>append(page,el('footer',(index+1)+' / '+pages.length,
    'position:absolute;bottom:13px;left:0;right:0;text-align:center;font-size:11px;direction:ltr;')))
  return pages
}
