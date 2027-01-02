import { categoryId } from '../../../shared/assessment/categories'
import { textbookMathematics } from '../../../shared/assessment/mathematics-locations'
import { expressionTree } from '../../../shared/assessment/notation'
import type { MathNode } from '../../../shared/assessment/notation'
import { compilePattern } from '../../../shared/assessment/pattern-layout'
import type { GroupHeading } from '../../../shared/assessment/pattern-layout'
import type { PaperItem, PaperSet } from '../../../shared/assessment/engine'
import { answerKey, contains } from '../../../shared/assessment/engine'
import type { PaperSnapshot } from '../../../shared/assessment/paper'
import type { Block, Question, QuestionGroup } from '../../../shared/assessment/schema'
import { englishDuration, paperTypography } from './formatting'

function append(parent:Node,...children:Node[]) {
  for(const child of children) parent.appendChild(child)
}

export type Layout='standard'|'compact'|'two'
export const urduNumber=(value:number|string)=>String(value).replace(/\d/gu,digit=>'۰۱۲۳۴۵۶۷۸۹'[Number(digit)])
export const optionLetter=(index:number,urdu:boolean)=>urdu?['الف','ب','ج','د','ہ'][index]:String.fromCharCode(65+index)
export type Labels={className:string;subject:string;medium:string;session:string;date:string;duration:string;marks:string;
  student:string;roll:string;coverage:string;set:string;minutes:string;key:string;choice:(attempt:number,count:number,marks:number)=>string}
export const documentLabels=(urdu:boolean):Labels=>urdu?{
  className:'جماعت',subject:'مضمون',medium:'ذریعہ',session:'تعلیمی سال',date:'تاریخ',duration:'دورانیہ',marks:'نمبر',
  student:'نام',roll:'رول نمبر',coverage:'نصاب',set:'سیٹ',minutes:'منٹ',key:'معروضی جواب نامہ',
  choice:(attempt,count,marks)=>'کل '+urduNumber(count)+' میں سے '+urduNumber(attempt)+' حل کریں۔ فی سوال '+urduNumber(marks)+' نمبر۔',
}:{
  className:'Class',subject:'Subject',medium:'Medium',session:'Session',date:'Date',duration:'Duration',marks:'Marks',
  student:'Name',roll:'Roll no.',coverage:'Coverage',set:'Set',minutes:'min',key:'MCQ answer key',
  choice:(attempt,count,marks)=>'Attempt '+attempt+' of '+count+'. '+marks+(marks===1?' mark each.':' marks each.'),
}
export function groupHeading(heading:GroupHeading,urdu:boolean,group?:QuestionGroup) {
  if(heading.kind==='option') {
    const title=(urdu?'متبادل ':'Option ')+heading.number+' · '+heading.title
    return group&&group.attempt===group.count?title+' · '+group.marks+(urdu?' نمبر فی سوال':' marks each'):title
  }
  return heading.title+' · '+(urdu?'کل '+heading.count+' میں سے '+heading.attempt+' مکمل متبادل حل کریں۔':
    'Answer any '+heading.attempt+' of the '+heading.count+' questions. Answer both parts of each question you choose.')
}
export const useUrdu=(paper:PaperSnapshot)=>paper.generated.request.scope.medium==='ur'
export const editingText=(paper:PaperSnapshot,set:string,number:number)=>paper.edits?.[set+'-'+number]
export function questionBlocks(question:Question) {
  const [first]=question.body
  // The official Ex 4.1 Q8 puts the function on a new line below its shared identity.
  if(!/^math-src-4-e1-q8-p[1-4]$/u.test(question.id)||first.format!=='inline'||first.runs.length!==4||
    first.runs[2].format!=='text'||first.runs[2].text!==' ') return question.body
  return [{...first,runs:first.runs.map((run,index)=>index===2?{format:'text' as const,text:'\n'}:run)},...question.body.slice(1)]
}
export function paperFormat(paper:PaperSnapshot) {
  const {request,catalogue}=paper.generated
  const urdu=useUrdu(paper)
  if(request.fullBookPractice) return urdu?'مکمل کتاب · مشقی پرچہ':'Full Book practice'
  if(textbookMathLayout(paper)) return request.pattern.kind==='custom'?'Practice paper':''
  if(request.pattern.kind==='board') return ''
  if(catalogue.status==='practice') return urdu?'اکیڈمی کا مشقی پرچہ':'Original Academy practice'
  const labels={
    custom:['Practice paper','مشقی پرچہ'],
    board:['Official pairing format','سرکاری پیئرنگ کی ترتیب'],
    model:['Official model-paper format','سرکاری نمونہ پرچے کی ترتیب'],
    mock:['Official mock-exam format','سرکاری مشقی امتحان کی ترتیب'],
    sample:['Official sample-assessment format','سرکاری جائزے کے نمونے کی ترتیب'],
  } as const
  return labels[request.pattern.kind][urdu?1:0]
}
export function headerDetails(paper:PaperSnapshot,labels:Labels) {
  const source=paper.generated
  const duration=source.request.pattern.duration
  const hours=Math.floor(duration/60), minutes=duration%60
  const time=useUrdu(paper)?[hours?urduNumber(hours)+(hours===1?' گھنٹہ':' گھنٹے'):'',
    minutes?urduNumber(minutes)+' '+labels.minutes:''].filter(Boolean).join(' '):englishDuration(duration)
  const className=paper.className.replace(/^Class\s+/iu,'')
  return [
    labels.className+' '+(useUrdu(paper)?urduNumber(className):className),
    time,
    (useUrdu(paper)?urduNumber(source.total):source.total)+' '+labels.marks,
  ]
}
export function coverage(paper:PaperSnapshot) {
  const {request,catalogue,syllabus}=paper.generated
  const ids=new Set(request.coverage.map(ref=>ref.chapter))
  const chapters=catalogue.chapters.filter(chapter=>!syllabus||syllabus.rules.some(rule=>rule.effect==='include'&&rule.ref.chapter===chapter.id)&&
    !syllabus.rules.some(rule=>rule.effect==='exclude'&&!rule.type&&Object.keys(rule.ref).length===1&&rule.ref.chapter===chapter.id))
  const required=syllabus?syllabus.rules.filter(rule=>rule.effect==='include'&&chapters.some(chapter=>chapter.id===rule.ref.chapter))
    .map(rule=>rule.ref):chapters.map(chapter=>({chapter:chapter.id}))
  if(required.every(ref=>request.coverage.some(selected=>contains(selected,ref)))) {
    return useUrdu(paper)?'مکمل نصاب':'Full Syllabus'
  }
  return chapters.filter(chapter=>ids.has(chapter.id)).map(chapter=>chapter.name).join(' · ')
}
export function itemSubpart(index:number) {
  const digits=[['c',100],['xc',90],['l',50],['xl',40],['x',10],['ix',9],['v',5],['iv',4],['i',1]] as const
  let result='',remaining=index+1
  for(const [digit,value] of digits) {
    result+=digit.repeat(Math.floor(remaining/value))
    remaining%=value
  }
  return '('+result+')'
}
export function questionLabel(paper:PaperSnapshot,item:PaperItem,index:number,objectiveNumber=item.number) {
  if(useUrdu(paper)) return '('+urduNumber(item.question.type==='mcq'?objectiveNumber:index+1)+')'
  if(item.question.type==='mcq') return itemSubpart(objectiveNumber-1)
  const {catalogue,request}=paper.generated
  return catalogue.subject==='mathematics'&&request.pattern.kind==='board'&&item.question.type==='long'?
    '('+String.fromCharCode(97+index)+')':itemSubpart(index)
}
export function pairQuestions(paper:PaperSnapshot,first:PaperItem,next?:PaperItem) {
  if(!next||first.section!==next.section||first.group!==next.group||first.question.type!==next.question.type) return false
  const type=first.question.type
  const suitable=type==='short'||type==='grammar'||type==='long'&&paper.generated.request.pattern.kind==='board'
  return suitable&&[first,next].every(item=>{
    const [stem,...rest]=item.question.body
    if(stem.format==='inline'&&textbookMathLayout(paper)) {
      return !rest.length&&stem.runs.reduce((width,run)=>width+(run.format==='text'?run.text.length:inlineMath(run)?24:170),0)<115
    }
    return stem.format==='text'&&stem.text.length<(textbookMathLayout(paper)?245:type==='long'?180:155)&&
      (!rest.length||(textbookMathLayout(paper)&&rest.length===1&&inlineMath(rest[0])))
  })
}
export function objectiveSection(groups:{group:QuestionGroup}[]) {
  return groups.length>0&&groups.every(({group})=>group.attempt===group.count&&group.marks===1&&group.types.every(type=>type==='mcq'))
}
export const textbookMathLayout=(paper:PaperSnapshot)=>textbookMathematics(paper.generated.catalogue)&&
  paper.generated.request.scope.medium==='en'
export function mathAttempt(group:QuestionGroup) {
  if(group.types.every(type=>type==='mcq')&&group.attempt===group.count) return 'Choose the correct answer.'
  return group.attempt===group.count?'Attempt all '+group.count+' questions.':'Attempt any '+group.attempt+' of the following.'
}
export const mathMarks=(group:QuestionGroup)=>'('+group.attempt+' × '+group.marks+' = '+group.attempt*group.marks+')'
export function mathSectionTitle(title:string,number:number,group?:QuestionGroup) {
  if(!group) return title
  const name=/^Q([1-9][0-9]*)\b/u.exec(title)
  return 'Q'+(name?.[1]??number)+'. '+mathAttempt(group)
}
export function inlineMath(block:Block) {
  if(block.format!=='math') return false
  function weight(node:MathNode):number {
    switch(node.kind) {
      case 'token': return node.value.length
      case 'row': return node.items.reduce((size,item)=>size+weight(item),0)
      case 'fraction': return 2+Math.max(weight(node.numerator),weight(node.denominator))
      case 'root': return 2+weight(node.value)+(node.degree?weight(node.degree):0)
      case 'accent': return weight(node.value)
      case 'power':
      case 'subscript': return weight(node.base)+weight(node.index)
      case 'matrix':
      case 'determinant': return 3+Math.max(...node.rows.map(row=>row.reduce((size,item)=>size+weight(item)+3,0)))
    }
  }
  return weight(expressionTree(block.expression))<=26
}
export const separateObjective=(paper:PaperSnapshot)=>paper.generated.request.pattern.kind==='board'||paper.generated.total===75&&paper.generated.request.pattern.duration===150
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
function mathExpression(node:MathNode):MathMLElement {
  if(node.kind==='token') return mathNode(/^[+=−×÷<>≤≥|()[\]]$/u.test(node.value)?'mo':'mtext',node.value)
  if(node.kind==='matrix'||node.kind==='determinant') {
    const line=mathNode('mrow')
    const table=mathNode('mtable')
    for(const values of node.rows) {
      const tr=mathNode('mtr')
      for(const value of values) {
        const td=mathNode('mtd')
        td.style.padding='.08em .22em'
        append(td,mathExpression(value))
        append(tr,td)
      }
      append(table,tr)
    }
    const [open,close]=node.kind==='determinant'?['|','|']:['[',']']
    const fence=(text:string)=>{
      const node=mathNode('mo',text)
      node.setAttribute('stretchy','true')
      return node
    }
    append(line,fence(open),table,fence(close))
    return line
  }
  let element:MathMLElement
  switch(node.kind){
    case 'row': element=mathNode('mrow');append(element,...node.items.map(mathExpression));break
    case 'fraction':element=mathNode('mfrac');append(element,mathExpression(node.numerator),mathExpression(node.denominator));break
    case 'root':
      element=mathNode(node.degree?'mroot':'msqrt');append(element,mathExpression(node.value))
      if(node.degree) append(element,mathExpression(node.degree))
      break
    case 'power':
    case 'subscript':element=mathNode(node.kind==='power'?'msup':'msub');append(element,mathExpression(node.base),mathExpression(node.index));break
    case 'accent':
      element=mathNode(node.style==='underline'?'munder':'mover')
      element.setAttribute(node.style==='underline'?'accentunder':'accent','true')
      append(element,mathExpression(node.value),mathNode('mo',({vector:'→',line:'↔',arc:'⏜',underline:'_',overline:'¯'})[node.style]))
      break
  }
  return element
}
export function expression(block:Extract<Block,{format:'math'}>,inline=false) {
  const root=mathNode('math')
  root.setAttribute('dir','ltr')
  root.setAttribute('display',inline?'inline':'block')
  root.style.fontSize='1.12em'
  append(root,mathExpression(expressionTree(block.expression)))
  return root
}

function svgNode(tag:string,attributes:Record<string,string|number>) {
  const node=document.createElementNS('http://www.w3.org/2000/svg',tag)
  for(const [key,value] of Object.entries(attributes)) node.setAttribute(key,String(value))
  return node
}
function vectorDiagram(block:Extract<Block,{format:'diagram'}>) {
  const graph=svgNode('svg',{viewBox:'-4 -8 108 116',width:118,height:128,role:'img','aria-label':block.alt})
  append(graph,...block.lines.map(([x1,y1,x2,y2])=>svgNode('line',{x1,y1,x2,y2,stroke:'#171717'})))
  for(const {x,y,r} of block.circles??[]) append(graph,svgNode('circle',{cx:x,cy:y,r,fill:'none',stroke:'#171717'}))
  for(const label of block.labels??[]) {
    const node=svgNode('text',{x:label.x,y:label.y,'font-size':8,fill:'#171717',direction:'ltr'})
    node.textContent=label.text
    append(graph,node)
  }
  return graph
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
  const axis=(value:number)=>24+value*3.5
  for(const [x,y,x2,y2] of block.lines) {
    draw.beginPath()
    draw.moveTo(axis(x),axis(y))
    draw.lineTo(axis(x2),axis(y2))
    draw.stroke()
  }
  for(const {x,y,r} of block.circles??[]) {
    draw.beginPath()
    draw.arc(axis(x),axis(y),r*3.5,0,2*Math.PI)
    draw.stroke()
  }
  draw.fillStyle='#171717'
  draw.font='25px "Noto Sans Arabic", Arial'
  for(const {x,y,text} of block.labels??[]) draw.fillText(text,axis(x),axis(y))
  return canvas
}

export function renderBlock(block:Block) {
  const node=el('div')
  if(block.format==='text'){
    node.dir=block.lang==='ur'?'rtl':'ltr'
    node.lang=block.lang
    node.style.whiteSpace='pre-line'
    node.textContent=block.text
  } else if(block.format==='inline') {
    if(block.lang) {node.lang=block.lang;node.dir=block.lang==='ur'?'rtl':'ltr'}
    node.style.whiteSpace='pre-wrap'
    for(const run of block.runs) append(node,run.format==='math'?expression(run,true):
      run.underline?el('u',run.text,run.bold||block.lang==='ur'?'font-weight:700;text-decoration-thickness:.09em':''):run.bold?el('strong',run.text):document.createTextNode(run.text))
  } else if(block.format==='passage') {
    node.lang=block.lang
    node.dir=block.lang==='ur'?'rtl':'ltr'
    append(node,el('div',block.text,'white-space:pre-line;margin-bottom:.35em'))
    block.questions.forEach((part,index)=>append(node,el('div',
      '('+(block.lang==='ur'?urduNumber(index+1):index+1)+') '+part.text,'margin-block:.14em')))
  } else if(block.format==='table') {
    const table=el('table',undefined,'border-collapse:collapse;margin:2px 0')
    const body=el('tbody')
    for(const row of block.rows) {
      const line=el('tr')
      for(const value of row) append(line,el('td',value,'border:1px solid #444;text-align:center;padding:1px 5px'))
      append(body,line)
    }
    append(table,body)
    append(node,table)
  } else if(block.format==='math') {
    node.dir='ltr'
    append(node,expression(block))
  } else if(block.format==='source-crop') {
    const size=sourceCropSize(block)
    const img=el('img',undefined,'display:block;max-width:100%;height:auto;aspect-ratio:'+block.width+'/'+block.height+';width:'+size.width+'px')
    img.src='data:image/png;base64,'+block.png
    img.alt=block.alt
    img.width=Math.round(size.width)
    img.height=Math.round(size.height)
    append(node,img)
  } else {
    append(node,vectorDiagram(block))
  }
  if(node.lang==='ur') {
    node.style.fontFamily='"Noto Nastaliq Urdu",Arial,sans-serif'
    node.style.lineHeight='max(2.2em, var(--assessment-urdu-leading, 2.2em))'
  }
  return node
}
export function sourceCropSize(block:Extract<Block,{format:'source-crop'}>) {
  // Use a shared aspect ratio and page-safe width for preview, print and editable Word.
  const scale=Math.min(1/1.65,680/block.width,870/block.height)
  return {width:block.width*scale,height:block.height*scale}
}
const paragraph=(value:string)=>el('p',value,'margin:3px 0;color:inherit;')
function header(paper:PaperSnapshot,keys:boolean) {
  const labels=documentLabels(useUrdu(paper))
  const header=el('header',undefined,'border-bottom:1px solid;padding-bottom:5px;margin-bottom:6px;')
  const top=el('div',undefined,'display:grid;grid-template-columns:max-content minmax(0,1fr) max-content;align-items:center;direction:ltr;gap:5px')
  const brand=el('div',undefined,'display:flex;gap:4px;align-items:center;font:bold 10px/1.2 Arial,sans-serif;white-space:nowrap')
  if(paper.branding.logoUrl) {
    const logo=el('img',undefined,'width:27px;height:27px;object-fit:contain;')
    logo.src=paper.branding.logoUrl
    logo.alt=''
    append(brand,logo)
  }
  append(brand,el('span',paper.branding.name))
  const center=el('div',undefined,'text-align:center;line-height:inherit;min-width:0;')
  center.dir=useUrdu(paper)?'rtl':'ltr'
  append(center,el('h2',paper.meta.title+(keys?' · '+labels.key:''),'font-size:1.25em;margin:1px 0;'))
  if(!keys) append(center,el('div',coverage(paper),'font-size:.83em;'))
  const facts=el('div',keys?'':headerDetails(paper,labels).join(' · '),'font:10px/1.4 Arial,sans-serif;text-align:end;white-space:nowrap;')
  append(top,brand,center,facts);append(header,top)
  if(!keys){
    const row=el('div',undefined,'display:flex;justify-content:space-between;gap:8px;margin-top:3px;font-size:.9em;')
    const kind=paperFormat(paper)
    if(kind) append(row,el('span',kind))
    else row.style.justifyContent='flex-end'
    if(paper.meta.showStudentFields) append(row,el('span',labels.student+' __________________________'))
    if(row.childElementCount) append(header,row)
    if(paper.meta.instructions) append(header,paragraph(paper.meta.instructions))
  }
  return header
}
function mathHeading(text:string,marks='',top=false) {
  const row=el(top?'h3':'p',undefined,'font-weight:700;font-size:1em;line-height:inherit;color:inherit;'+
    (top?'border-bottom:1px solid #aaa;margin:6px 0 4px;padding-bottom:2px;':'margin:2px 0 4px;'))
  if(marks) {
    row.style.cssText+='display:flex;justify-content:space-between;align-items:baseline;gap:9px;'
    const score=el('span',marks,'flex:none;white-space:nowrap;')
    score.dir='ltr'
    append(row,el('span',text),score)
  } else row.textContent=text
  return row
}
function mathBlocks(target:HTMLElement,blocks:Block[]) {
  let paragraph:HTMLElement|undefined
  for(const block of blocks) {
    if(block.format==='text') {
      paragraph=renderBlock(block)
      append(target,paragraph)
    } else if(block.format==='math'&&paragraph&&inlineMath(block)) {
      append(paragraph,document.createTextNode(' '),expression(block,true))
    } else {
      append(target,renderBlock(block))
      paragraph=undefined
    }
  }
}
export function compactMathChoice(block:Block) {
  if(block.format==='text') return block.text.length<36
  if(block.format==='inline') {
    return block.runs.reduce((width,run)=>width+(run.format==='text'?run.text.length:inlineMath(run)?20:36),0)<36
  }
  return inlineMath(block)
}
export function languageMarks(count:number,marks:number,urdu:boolean) {
  const value=count+' × '+marks+' = '+count*marks
  return urdu?urduNumber(value):value
}
export function languageAttempt(group:QuestionGroup,urdu:boolean) {
  if(group.attempt===group.count) return ''
  return urdu?'کل '+urduNumber(group.count)+' میں سے '+urduNumber(group.attempt)+' حل کریں۔':
    'Attempt '+group.attempt+' of '+group.count
}
export function numberedSectionTitle(title:string,index:number,urdu:boolean) {
  const body=title.replace(/^(?:Q\d+|سوال\s+[۰-۹\d]+)\s*[.·:-]?\s*/iu,'')
  return (urdu?'سوال '+urduNumber(index+1):'Q'+(index+1))+'. '+body
}
export function paperSectionTitle(paper:PaperSnapshot,index:number) {
  const urdu=useUrdu(paper)
  const pattern=paper.generated.request.pattern
  const {title,groups}=pattern.sections[index]
  if(pattern.kind!=='custom') return title
  const categories:Record<string,string>={mcq:'معروضی سوالات',short:'مختصر سوالات',poetry:'اشعار کی تشریح',
    'prose:prose-explanation':'اقتباس کی تشریح','prose:summary':'خلاصہ','writing:essay':'مضمون نویسی',
    comprehension:'عبارت فہمی','central-idea':'مرکزی خیال'}
  const id=groups.length===1?categoryId(groups[0]):groups.length&&groups.every(group=>group.types.every(type=>type==='mcq'))?'mcq':''
  return numberedSectionTitle(urdu?categories[id]??categories[id.split(':')[0]]??title:title,index,urdu)
}
export function languageHeading(paper:PaperSnapshot,index:number,groups:{group:QuestionGroup;headings:GroupHeading[]}[]) {
  const urdu=useUrdu(paper)
  const title=paperSectionTitle(paper,index)
  const section=paper.generated.request.pattern.sections[index]
  const plain=groups.every(({headings})=>!headings.length)
  const single=plain&&groups.length===1?groups[0].group:undefined
  const sameMarks=plain&&groups.every(({group})=>group.marks===groups[0].group.marks)
  const choice=section.groups.length===0&&section.choices?.length===1?section.choices[0]:undefined
  const count=sameMarks?groups.reduce((sum,{group})=>sum+group.attempt,0):choice?.attempt
  const points=sameMarks?groups[0].group.marks:choice?compilePattern({sections:[section]}).total/choice.attempt:0
  const attempt=single?languageAttempt(single,urdu):''
  const boardEnglishChoice=choice&&paper.generated.catalogue.subject==='english'&&paper.generated.request.pattern.kind==='board'
  return {title:[title,attempt].filter(Boolean).join(' — '),marks:count===undefined?'':languageMarks(count,points,urdu),
    separateMarks:!single&&!objectiveSection(groups)&&!boardEnglishChoice}
}
export const commonSpelling=(paper:PaperSnapshot,group:QuestionGroup,question:Question)=>
  paper.generated.request.pattern.kind!=='custom'&&Boolean(group.label)&&question.type==='mcq'&&question.skills?.includes('spelling')

export function boardEnglishOption(paper:PaperSnapshot,index:number,title:string) {
  if(paper.generated.catalogue.subject!=='english'||paper.generated.request.pattern.kind!=='board') return title
  if(index===3) return title==='Summary'? '':title==='Context explanation'?'Explain the stanza with reference to the context.':title
  if(index===4) return title.startsWith('Essay')?'Write an essay of 150–200 words on one of the following topics.':
    title.startsWith('Paragraph')?'Write a paragraph of 100–150 words on one of the following topics.':title
  return title
}

export function keepLongParts(paper:PaperSnapshot,item:PaperItem,next?:PaperItem) {
  return textbookMathLayout(paper)&&paper.generated.request.pattern.kind==='board'&&item.question.type==='long'&&
    next?.question.type==='long'&&item.section===next.section&&item.group===next.group
}

export function languageAlternativeAttempt(attempt:number,urdu:boolean) {
  return urdu?'درج ذیل میں سے '+urduNumber(attempt)+' متبادل حل کریں۔':'Answer any '+attempt+' of the following alternatives.'
}
export function sherLines(question:Question) {
  const block=question.body[0]
  if(question.type!=='poetry'||question.body.length!==1||block.format!=='text'||block.lang!=='ur') return []
  const parts=block.text.split(/(?:[\r\n\t]+| {3,})/u).map(part=>part.trim()).filter(Boolean)
  return parts.length===2?parts:[]
}
export const isWritingTopic=(question:Question)=>question.type==='writing'&&
  question.skills?.some(skill=>skill==='essay'||skill==='paragraph')
export function languageBlocks(question:Question,blocks:Block[]) {
  const [first,...rest]=blocks
  return question.languageSource&&question.skills?.includes('summary')&&first.format==='text'&&first.lang==='en'?
    [{...first,text:'Write a summary of '+first.text.replace(/\.$/u,'')+'.'},...rest]:blocks
}

function entries(paper:PaperSnapshot,set:PaperSet,keys:boolean):HTMLElement[] {
  const urdu=useUrdu(paper)
  if(keys) return answerKey(set).map(item=>el('div',urdu?urduNumber(item.number)+' · '+optionLetter(item.answer.charCodeAt(0)-65,true):
    itemSubpart(item.number-1)+' '+item.answer,'padding:3px 0'))
  const math=textbookMathLayout(paper)
  const language=['english','urdu'].includes(paper.generated.catalogue.subject)
  const gap=paperTypography(paper).gap
  const groups=compilePattern(paper.generated.request.pattern).sections
  let groupIndex=0
  let objectiveNumber=0
  const nodes=set.items.map((item,index)=>{
    const node=el('div',undefined,'margin:0 0 '+gap+'px;break-inside:avoid')
    node.dataset.section=String(item.section)
    node.dataset.firstQuestion=String(item.number)
    node.dataset.questionType=item.question.type
    const previous=set.items[index-1]
    const section=paper.generated.request.pattern.sections[item.section]
    const {group,headings}=groups[item.section][item.group]
    const first=previous?.section!==item.section
    const objective=objectiveSection(groups[item.section])
    const heading=language?languageHeading(paper,item.section,groups[item.section]):undefined
    const mathFirst=math&&first&&section.groups.length===1&&headings.length===0
    if(first) {
      if(math) append(node,mathHeading(mathSectionTitle(paperSectionTitle(paper,item.section),item.section+1,mathFirst?group:undefined),mathFirst?mathMarks(group):'',true))
      else append(node,mathHeading(heading?.title??section.title,heading?.marks??'',true))
      if(section.instructions) append(node,mathHeading(section.instructions))
    }
    if(first || previous.group!==item.group) {
      groupIndex=0
      if(group.label&&(!language||paper.generated.request.pattern.kind!=='custom')) append(node,el('p',group.label,'font-weight:700;margin:3px 0'))
      for(const heading of headings) {
        if(math) append(node,heading.kind==='option'?mathHeading(heading.title,mathMarks(group)):mathHeading(groupHeading(heading,false)))
        else if(!language) append(node,mathHeading(groupHeading(heading,urdu,group)))
        else if(heading.kind==='option') {
          if(heading.number>1) append(node,el('p',urdu?'یا':'OR','font-weight:700;color:#000;text-align:center;margin:4px 0'))
          const title=boardEnglishOption(paper,item.section,heading.title)
          if(title) append(node,mathHeading(title))
        } else if(heading.attempt!==1) append(node,mathHeading(languageAlternativeAttempt(heading.attempt,urdu)))
      }
      if(math&&!mathFirst&&!headings.length&&!objective) append(node,mathHeading(mathAttempt(group),mathMarks(group)))
      if(!math&&!objective&&(!heading||heading.separateMarks)) {
        append(node,mathHeading(languageAttempt(group,urdu),languageMarks(group.attempt,group.marks,urdu),language))
      }
    }
    if(language&&groupIndex>0&&group.attempt===1&&item.question.type!=='mcq'&&!isWritingTopic(item.question)) {
      append(node,el('p',urdu?'یا':'OR','font-weight:700;color:#000;text-align:center;margin:4px 0'))
    }
    const line=el('div',undefined,'display:flex;align-items:flex-start;gap:7px')
    const body=el('div',undefined,'flex:1;min-width:0')
    if(math) body.style.cssText+='display:grid;grid-template-columns:minmax(0,1fr);row-gap:'+Math.floor(gap/2)+'px;'
    const edit=editingText(paper,set.label,item.number)
    const original=item.question.body[0]
    const blocks=edit&&original.format==='text'?[{...original,text:edit}]:questionBlocks(item.question)
    const spelling=!math&&commonSpelling(paper,group,item.question)
    const sher=urdu&&!edit?sherLines(item.question):[]
    if(math) mathBlocks(body,blocks)
    else if(sher.length) {
      const columns=sher.some(line=>line.length>58)?'1fr':'repeat(2,minmax(0,1fr))'
      const row=el('div',undefined,'display:grid;grid-template-columns:'+columns+';gap:0 16px;')
      append(row,...sher.map(text=>renderBlock({format:'text',lang:'ur',text})))
      append(body,row)
    } else if(!spelling) append(body,...languageBlocks(item.question,blocks).map(renderBlock))
    if(item.question.options){
      const fitsRow=item.question.options.every(option=>option.length===1&&option.every(block=>
        math?compactMathChoice(block):block.format==='text'&&block.text.length<36))
      const options=el('div',undefined,'display:grid;grid-template-columns:repeat('+(fitsRow?4:2)+',minmax(0,1fr));gap:'+
        (math?Math.floor(gap/2):0)+'px 8px;')
      item.question.options.forEach((blocks,choice)=>{
        const row=el('div',undefined,'display:flex;gap:5px;align-items:flex-start')
        const value=el('div',undefined,'min-width:0;flex:1;text-align:'+(useUrdu(paper)?'right':'left'))
        if(math) mathBlocks(value,blocks)
        else append(value,...blocks.map(renderBlock))
        append(row,el('b',optionLetter(choice,urdu)+'.','flex:none;white-space:nowrap;unicode-bidi:isolate'),value)
        append(options,row)
      })
      if(urdu&&fitsRow&&blocks.length===1&&blocks[0].format==='text'&&blocks[0].text.length<42&&
        item.question.options.every(option=>option[0].format==='text'&&option[0].text.length<12)) {
        body.style.cssText+='display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.4fr);gap:0 12px'
      }
      append(body,options)
    }
    if(item.question.type==='mcq') objectiveNumber++
    const ordinal=el('b',questionLabel(paper,item,groupIndex++,objectiveNumber),'flex:none;white-space:nowrap;unicode-bidi:isolate')
    ordinal.dir='ltr'
    append(line,ordinal,body)
    append(node,line)
    return node
  })
  const grouped:HTMLElement[]=[]
  for(let index=0;index<nodes.length;index++) {
    const node=nodes[index]
    const item=set.items[index]
    if(keepLongParts(paper,item,set.items[index+1])) {
      const pair=el('div',undefined,'break-inside:avoid')
      pair.dataset.questionType='long'
      append(pair,node,nodes[++index])
      grouped.push(pair)
      continue
    }
    if(!math&&isWritingTopic(item.question)&&item.question.body[0].format==='text') {
      const row=el('div',undefined,'display:flex;flex-wrap:wrap;gap:0 20px')
      append(row,node.lastElementChild!)
      while(set.items[index+1]?.section===item.section&&set.items[index+1]?.group===item.group) {
        append(row,nodes[++index].lastElementChild!)
      }
      append(node,row)
    } else if(pairQuestions(paper,item,set.items[index+1])) {
      const next=nodes[++index]
      const row=el('div',undefined,'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px')
      const firstLine=node.lastElementChild
      const secondLine=next.lastElementChild
      if(firstLine&&secondLine) {
        append(row,firstLine,secondLine)
        append(node,row)
      }
    }
    grouped.push(node)
  }
  return grouped
}
export async function layoutPages(host:HTMLElement,paper:PaperSnapshot,set:PaperSet,layout:Layout,keys:boolean) {
  const pages:HTMLElement[]=[]
  const math=textbookMathLayout(paper)
  const make=()=>{
    const leading=Math.max(2.2,paperTypography(paper).line*1.7)
    const page=el('article',undefined,'position:relative;box-sizing:border-box;flex:none;width:794px;height:1123px;background:#fff;color:#171717;'+
      'font-family:'+ (useUrdu(paper)?'"Noto Nastaliq Urdu","Noto Sans Arabic",Arial':'Arial') +',sans-serif;overflow-wrap:anywhere;padding:'+
      (layout==='standard'?'34px':'27px')+';font-size:'+(layout==='standard'?'14px':'13px')+
      ';line-height:'+((useUrdu(paper)?leading:paperTypography(paper).line))+';')
    page.style.setProperty('--assessment-urdu-leading',leading+'em')
    page.className='assessment-sheet'
    page.dir=useUrdu(paper)?'rtl':'ltr'
    if(useUrdu(paper)) {
      page.lang='ur'
      const style=el('style','.assessment-sheet[lang="ur"] :is(h2,h3) { font-family:inherit; letter-spacing:normal; font-weight:800; }')
      append(page,style)
    }
    const body=el('div',undefined,(math?'':'display:flow-root;')+'text-align:'+(useUrdu(paper)?'right':'left'))
    append(page,body)
    append(host,page)
    pages.push(page)
    return body
  }
  let body=make()
  append(body,header(paper,keys))
  const images=Array.from(body.querySelectorAll('img'))
  await Promise.all(images.map(image=>image.decode()))
  const blocks=entries(paper,set,keys)
  append(body,...blocks)
  if(useUrdu(paper)||body.querySelector('[lang="ur"]')) await document.fonts.load('14px "Noto Nastaliq Urdu"','اردو')
  await document.fonts.ready
  blocks.forEach(node=>node.remove())
  const sourceImages=blocks.flatMap(node=>Array.from(node.querySelectorAll('img')))
  await Promise.all(sourceImages.map(image=>image.decode()))
  const budget=layout==='standard'?1025:math?1056:1044
  if(layout==='two'){
    if(separateObjective(paper)&&!keys) throw new Error('Choose an A4 layout with separate objective and subjective pages.')
    append(body,...blocks)
    if(body.getBoundingClientRect().height>500) throw new Error('This paper exceeds half an A4 sheet at a readable size. Choose compact A4.')
    body.style.height='528px'
    body.style.borderBottom='1px dashed #555'
    const copy=el('div',undefined,'padding-top:10px')
    append(copy,header(paper,keys),...entries(paper,set,keys))
    append(pages[0],copy)
    await Promise.all(Array.from(copy.querySelectorAll('img')).map(image=>image.decode()))
  } else {
    const separate=separateObjective(paper)
    let split=false
    for(let index=0;index<blocks.length;index++) {
      const node=blocks[index]
      if(!keys&&!split&&separate&&set.items[0]?.question.type==='mcq'&&node.dataset.questionType!=='mcq') {
        if(body.children.length) body=make()
        split=true
      }
      append(body,node)
      if(math&&node.scrollWidth>node.clientWidth+1) throw new Error('A Mathematics question is too wide for A4 at a readable size.')
      if(body.getBoundingClientRect().height<=budget) continue
      node.remove()
      body=make()
      append(body,node)
      if(body.getBoundingClientRect().height>budget) {
        if(node.dataset.questionType==='long'&&!node.dataset.firstQuestion) {
          blocks.splice(index,1,...Array.from(node.children) as HTMLElement[])
          node.remove()
          index--
        } else throw new Error('A question block exceeds one page. Shorten the block before exporting.')
      }
    }
  }
  pages.forEach((page,index)=>append(page,el('footer',(index+1)+' / '+pages.length,
    'position:absolute;bottom:13px;left:0;right:0;text-align:center;font-size:11px;direction:ltr;')))
  return pages
}
