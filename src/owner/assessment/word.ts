import { expressionTree } from '../../../shared/assessment/notation'
import type { MathNode } from '../../../shared/assessment/notation'
import { compilePattern } from '../../../shared/assessment/pattern-layout'
import { strToU8, zipSync } from 'fflate'
import { answerKey } from '../../../shared/assessment/engine'
import type { PaperSet } from '../../../shared/assessment/engine'
import type { PaperSnapshot } from '../../../shared/assessment/paper'
import type { Block } from '../../../shared/assessment/schema'
import { boardEnglishOption, keepLongParts, commonSpelling, compactMathChoice, coverage, diagramCanvas, documentLabels, editingText, groupHeading, headerDetails, inlineMath, isWritingTopic, itemSubpart, languageAlternativeAttempt, languageAttempt, languageBlocks, languageHeading, languageMarks, layoutPages, mathAttempt, mathMarks, mathSectionTitle, objectiveSection, optionLetter, pairQuestions, paperFormat, paperSectionTitle, questionBlocks, questionLabel, separateObjective, sherLines, sourceCropSize, textbookMathLayout, urduNumber, useUrdu } from './render'
import type { Layout } from './render'
import { download } from './download'
import { paperFileStem, paperTypography } from './formatting'

const xml=(value:string)=>Array.from(value).filter(character=>{
  const code=character.codePointAt(0)??0
  return code===9||code===10||code===13||(code>=32&&code!==65534&&code!==65535&&!(code>=55296&&code<=57343))
}).join('')
  .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const w='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const m='http://schemas.openxmlformats.org/officeDocument/2006/math'
const relationships='http://schemas.openxmlformats.org/package/2006/relationships'
const office='http://schemas.openxmlformats.org/officeDocument/2006/relationships/'
const header='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const mathRun=(value:string)=>'<m:r><m:t>'+xml(value)+'</m:t></m:r>'
const urduFont='Noto Nastaliq Urdu'
export type WordUrduFont='Noto Nastaliq Urdu'|'Arial'
const runFonts=(font:string)=>'<w:rFonts w:ascii="'+font+'" w:hAnsi="'+font+'" w:eastAsia="'+font+'" w:cs="'+font+'"/>'
function scriptRuns(text:string,rtl:boolean) {
  const runs:{text:string;urdu:boolean}[]=[]
  for(const character of text) {
    const previous=runs.at(-1)
    const urdu=/\p{Script=Arabic}/u.test(character)?true:
      /[\p{L}\p{N}]/u.test(character)?false:previous?.urdu??rtl
    if(previous?.urdu===urdu) previous.text+=character
    else runs.push({text:character,urdu})
  }
  return runs
}
function omml(node:MathNode):string {
  switch(node.kind) {
    case 'token': return mathRun(node.value)
    case 'row': return node.items.map(omml).join('')
    case 'fraction': return '<m:f><m:num>'+omml(node.numerator)+'</m:num><m:den>'+omml(node.denominator)+'</m:den></m:f>'
    case 'root': return '<m:rad>'+(!node.degree?'<m:radPr><m:degHide m:val="1"/></m:radPr>':'')+
      '<m:deg>'+(node.degree?omml(node.degree):'')+'</m:deg><m:e>'+omml(node.value)+'</m:e></m:rad>'
    case 'power':
    case 'subscript': {
      const [tag,part]=node.kind==='power'?['sSup','sup']:['sSub','sub']
      return '<m:'+tag+'><m:e>'+omml(node.base)+'</m:e><m:'+part+'>'+omml(node.index)+'</m:'+part+'></m:'+tag+'>'
    }
    case 'accent': {
      if(node.style==='overline'||node.style==='underline') return '<m:bar><m:barPr><m:pos m:val="'+
        (node.style==='underline'?'bot':'top')+'"/></m:barPr><m:e>'+omml(node.value)+'</m:e></m:bar>'
      const mark={vector:'⃗',line:'⃡',arc:'⏜'}[node.style]
      return '<m:acc><m:accPr><m:chr m:val="'+mark+'"/></m:accPr><m:e>'+omml(node.value)+'</m:e></m:acc>'
    }
    case 'matrix':
    case 'determinant': {
      const [open,close]=node.kind==='determinant'?['|','|']:['[',']']
      return '<m:d><m:dPr><m:begChr m:val="'+open+'"/><m:endChr m:val="'+close+'"/></m:dPr><m:e><m:m>'+
        '<m:mPr><m:rSpRule m:val="4"/><m:cGpRule m:val="4"/><m:rSp m:val="85"/><m:cGp m:val="145"/></m:mPr>'+
        node.rows.map(row=>'<m:mr>'+row.map(value=>'<m:e>'+omml(value)+'</m:e>').join('')+'</m:mr>').join('')+'</m:m></m:e></m:d>'
    }
  }
}
function equation(block:Extract<Block,{format:'math'}>,keep:boolean) {
  return '<w:p>'+(keep?'<w:pPr><w:keepNext/></w:pPr>':'')+'<m:oMath>'+omml(expressionTree(block.expression))+'</m:oMath></w:p>'
}
export async function outputWord(paper:PaperSnapshot,set:PaperSet,layout:Layout,keys=false,font:WordUrduFont=urduFont) {
  const wordText=(value:string,rtl=false,underline=false,bold=false)=>scriptRuns(value,rtl).map(run=>{
    const sizes=run.urdu?'<w:sz w:val="24"/><w:szCs w:val="24"/>':''
    const direction=run.urdu?'<w:rtl/><w:cs/><w:lang w:val="ur-PK" w:bidi="ur-PK"/>':
      rtl?'<w:rtl w:val="0"/><w:lang w:val="en-GB"/>':''
    return '<w:r><w:rPr>'+(run.urdu?runFonts(font):'')+(bold?'<w:b/><w:bCs/>':'')+sizes+
      (underline?'<w:u w:val="single"/>':'')+direction+'</w:rPr>'+
      run.text.split('\n').map(line=>'<w:t xml:space="preserve">'+xml(line)+'</w:t>').join('<w:br/>')+'</w:r>'
  }).join('')
  const para=(value:string,rtl=false,bold=false,center=false,keep=false)=>'<w:p><w:pPr>'+
    (keep?'<w:keepNext/>':'')+(rtl?'<w:bidi/>':'')+(center?'<w:jc w:val="center"/>':'')+
    '</w:pPr>'+wordText(value,rtl,false,bold)+'</w:p>'
  const inlineContent=(block:Extract<Block,{format:'inline'}>)=>block.runs.map(run=>run.format==='text'?
    wordText(run.text,block.lang==='ur',run.underline,run.bold||block.lang==='ur'&&run.underline):
    '<m:oMath>'+omml(expressionTree(run.expression))+'</m:oMath>').join('')
  const two=layout==='two'
  const math=textbookMathLayout(paper)
  const language=['english','urdu'].includes(paper.generated.catalogue.subject)
  const typography=paperTypography(paper)
  if(two) {
    const host=document.createElement('div')
    host.setAttribute('aria-hidden','true')
    host.style.cssText='position:fixed;top:0;left:-10000px;width:794px;pointer-events:none'
    document.body.appendChild(host)
    try {await layoutPages(host,paper,set,layout,keys)}
    finally {host.remove()}
  }
  const rtl=useUrdu(paper),labels=documentLabels(rtl)
  const files:Record<string,Uint8Array>={}
  const add=(name:string,value:string)=>{files[name]=strToU8(header+value)}
  const rels=['<Relationship Id="styles" Type="'+office+'styles" Target="styles.xml"/>',
    '<Relationship Id="footer" Type="'+office+'footer" Target="footer1.xml"/>',
    '<Relationship Id="fonts" Type="'+office+'fontTable" Target="fontTable.xml"/>']
  let pictures=0
  const picture=(image:HTMLCanvasElement|string,alt:string,width:number,height:number,center=false,prefix='',keep=false)=>{
    const index=++pictures
    const base64=typeof image==='string'?image:image.toDataURL('image/png').split(',')[1]
    files['word/media/picture'+index+'.png']=Uint8Array.from(atob(base64),character=>character.charCodeAt(0))
    rels.push('<Relationship Id="pic'+index+'" Type="'+office+'image" Target="media/picture'+index+'.png"/>')
    return '<w:p><w:pPr>'+(keep?'<w:keepNext/>':'')+(center?'<w:jc w:val="center"/>':'')+'</w:pPr>'+
      (prefix?'<w:r><w:t xml:space="preserve">'+xml(prefix+' ')+'</w:t></w:r>':'')+'<w:r><w:drawing><wp:inline><wp:extent cx="'+width+'" cy="'+height+'"/>'+
      '<wp:docPr id="'+index+'" name="Image '+index+'" descr="'+xml(alt)+'"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'+
      '<pic:pic><pic:nvPicPr><pic:cNvPr id="'+index+'" name="Picture"/><pic:cNvPicPr/></pic:nvPicPr>'+
      '<pic:blipFill><a:blip r:embed="pic'+index+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>'+
      '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+width+'" cy="'+height+'"/></a:xfrm>'+
      '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>'
  }
  const render=(block:Block,keep:boolean,prefix='')=>{
    if(block.format==='source-crop') {
      const size=sourceCropSize(block)
      return picture(block.png,block.alt,Math.round(size.width*9525),Math.round(size.height*9525),false,prefix,keep)
    }
    if(block.format==='text') return block.text.split('\n').map((value,index,lines)=>
      para((index===0&&prefix?prefix+' ':'')+value,block.lang==='ur',false,false,keep||index<lines.length-1)).join('')
    if(block.format==='inline') return '<w:p><w:pPr>'+(block.lang==='ur'?'<w:bidi/>':'')+(keep?'<w:keepNext/>':'')+
      '</w:pPr>'+(prefix?wordText(prefix+' ',block.lang==='ur'):'')+inlineContent(block)+'</w:p>'
    if(block.format==='passage') return block.text.split('\n').map((text,index)=>para((index===0&&prefix?prefix+' ':'')+text,block.lang==='ur',false,false,true)).join('')+
      block.questions.map((part,index)=>para('('+(block.lang==='ur'?urduNumber(index+1):index+1)+') '+part.text,block.lang==='ur',false,false,index<4)).join('')
    if(block.format==='table') {
      const borders=['top','left','bottom','right','insideH','insideV'].map(edge=>'<w:'+edge+' w:val="single" w:sz="5"/>').join('')
      return '<w:tbl><w:tblPr><w:tblW w:w="9600" w:type="dxa"/><w:tblBorders>'+borders+'</w:tblBorders></w:tblPr>'+
        block.rows.map(row=>'<w:tr><w:trPr><w:cantSplit/></w:trPr>'+row.map(value=>
          '<w:tc>'+para(value,false,false,true)+'</w:tc>').join('')+'</w:tr>').join('')+'</w:tbl>'
    }
    return block.format==='math'?equation(block,keep):picture(diagramCanvas(block),block.alt,900000,900000,false,'',keep)
  }
  function boldLine(title:string,marks='',bidi=false,rule=false) {
    if(bidi&&marks&&rule) {
      return '<w:tbl><w:tblPr><w:bidiVisual/><w:tblW w:w="10300" w:type="dxa"/><w:tblBorders>'+
        '<w:bottom w:val="single" w:sz="4" w:color="AAAAAA"/></w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr>'+
        '<w:tblGrid><w:gridCol w:w="8500"/><w:gridCol w:w="1800"/></w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>'+
        cell(8500,para(title,true,true,false,true))+cell(1800,para(marks,false,true,false,true))+'</w:tr></w:tbl>'
    }
    return '<w:p><w:pPr><w:keepNext/><w:keepLines/>'+
      (rule?'<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="AAAAAA"/></w:pBdr>':'')+
      (bidi?'<w:bidi/>':'')+(marks?'<w:tabs><w:tab w:val="right" w:pos="10280"/></w:tabs>':'')+
      '</w:pPr>'+wordText(title,bidi,false,true)+
      (marks?'<w:r><w:tab/></w:r>'+wordText(marks,bidi,false,true):'')+'</w:p>'
  }
  function mathContent(blocks:Block[],prefix:string,keep:boolean) {
    let content='',runs=''
    function flush() {
      if(!runs) return
      content+='<w:p>'+(keep?'<w:pPr><w:keepNext/></w:pPr>':'')+runs+'</w:p>'
      runs=''
    }
    if(prefix&&blocks[0]?.format!=='source-crop') runs=wordText(prefix+' ')
    for(const block of blocks) {
      if(block.format==='inline') {
        runs+=inlineContent(block)
        flush()
      }
      else if(block.format==='math'&&inlineMath(block)) runs+=wordText(' ')+'<m:oMath>'+omml(expressionTree(block.expression))+'</m:oMath>'
      else if(block.format==='text') {
        const [first,...lines]=block.text.split('\n')
        runs+=wordText(first)
        for(const line of lines) {flush();runs=wordText(line)}
      } else {
        flush()
        content+=render(block,keep,block===blocks[0]&&block.format==='source-crop'?prefix:'')
      }
    }
    flush()
    return content
  }
  let brand=''
  if(paper.branding.logoUrl){
    const image=new Image()
    image.src=paper.branding.logoUrl
    await image.decode()
    const canvas=document.createElement('canvas')
    canvas.width=160
    canvas.height=Math.round(160*image.naturalHeight/image.naturalWidth)
    canvas.getContext('2d')?.drawImage(image,0,0,canvas.width,canvas.height)
    brand=picture(canvas,paper.branding.name,290000,Math.round(290000*canvas.height/canvas.width))
  }
  const cell=(width:number,content:string)=>'<w:tc><w:tcPr><w:tcW w:w="'+width+'" w:type="dxa"/></w:tcPr>'+content+'</w:tc>'
  let body='<w:tbl><w:tblPr><w:tblW w:w="10300" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr>'+
    '<w:tblGrid><w:gridCol w:w="1850"/><w:gridCol w:w="6600"/><w:gridCol w:w="1850"/></w:tblGrid><w:tr>'+
    cell(1850,brand+para(paper.branding.name,false,true))+
    cell(6600,para(paper.meta.title+(keys?' · '+labels.key:''),rtl,true,true)+(!keys?para(coverage(paper),rtl,false,true):''))+
    cell(1850,math?'<w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:r><w:t>'+xml(keys?'':headerDetails(paper,labels).join(' · '))+'</w:t></w:r></w:p>':
      para(keys?'':headerDetails(paper,labels).join(' · '),rtl))+'</w:tr></w:tbl>'
  if(keys) body+=answerKey(set).map(item=>para(rtl?urduNumber(item.number)+' · '+optionLetter(item.answer.charCodeAt(0)-65,true):
    itemSubpart(item.number-1)+' '+item.answer,rtl)).join('')
  else {
    const details=[paperFormat(paper),paper.meta.showStudentFields?labels.student+' __________________________':''].filter(Boolean)
    if(details.length) body+=para(details.join('    ·    '),rtl)
    if(paper.meta.instructions) body+=para(paper.meta.instructions,rtl)
    const groups=compilePattern(paper.generated.request.pattern).sections
    let groupIndex=0,split=false,firstShort='',objectiveNumber=0
    let topics:string[]=[]
    set.items.forEach((item,index)=>{
      const before=set.items[index-1]
      const section=paper.generated.request.pattern.sections[item.section]
      const {group,headings}=groups[item.section][item.group]
      // Let Word paginate editable equations with its own metrics. Keep the optional objective divider.
      if(!split&&separateObjective(paper)&&set.items[0]?.question.type==='mcq'&&item.question.type!=='mcq') {
        body+='<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr><w:r><w:br w:type="page"/></w:r></w:p>'
        split=true
      }
      const first=before?.section!==item.section
      const objective=objectiveSection(groups[item.section])
      const heading=language?languageHeading(paper,item.section,groups[item.section]):undefined
      const mathFirst=math&&first&&section.groups.length===1&&headings.length===0
      if(first){
        body+=math?boldLine(mathSectionTitle(paperSectionTitle(paper,item.section),item.section+1,mathFirst?group:undefined),mathFirst?mathMarks(group):''):
          boldLine(heading?.title??section.title,heading?.marks??'',rtl,language)
        if(section.instructions) body+=math?boldLine(section.instructions):para(section.instructions,rtl,true,false,true)
      }
      if(first||before.group!==item.group) {
        groupIndex=0
        if(group.label&&(!language||paper.generated.request.pattern.kind!=='custom')) body+=para(group.label,rtl,true,false,true)
        for(const heading of headings) {
          if(math) body+=heading.kind==='option'?boldLine(heading.title,mathMarks(group)):boldLine(groupHeading(heading,false))
          else if(!language) body+=para(groupHeading(heading,rtl,group),rtl,true,false,true)
          else if(heading.kind==='option') {
            if(heading.number>1) body+=para(rtl?'یا':'OR',rtl,true,true,true)
            const title=boardEnglishOption(paper,item.section,heading.title)
            if(title) body+=para(title,rtl,true,false,true)
          } else if(heading.attempt!==1) body+=para(languageAlternativeAttempt(heading.attempt,rtl),rtl,true,false,true)
        }
        if(math&&!mathFirst&&!headings.length&&!objective) body+=boldLine(mathAttempt(group),mathMarks(group))
        if(!math&&!objective&&(!heading||heading.separateMarks)) body+=boldLine(languageAttempt(group,rtl),
          languageMarks(group.attempt,group.marks,rtl),rtl,language)
      }
      const question=item.question
      const edit=editingText(paper,set.label,item.number)
      const options=question.options??[]
      if(language&&groupIndex>0&&group.attempt===1&&question.type!=='mcq'&&!isWritingTopic(question)) {
        body+=para(rtl?'یا':'OR',rtl,true,true,true)
      }
      if(question.type==='mcq') objectiveNumber++
      const numbering=questionLabel(paper,item,groupIndex++,objectiveNumber)
      const original=question.body[0]
      const blocks=edit&&original.format==='text'?[{...original,text:edit}]:languageBlocks(question,questionBlocks(question))
      let content=''
      const sher=rtl&&!edit?sherLines(question):[]
      if(math) content+=mathContent(blocks,numbering,Boolean(options.length)||keepLongParts(paper,item,set.items[index+1]))
      else if(commonSpelling(paper,group,question)) {
        content+=para(numbering,rtl,true,false,true)
      } else if(sher.length&&sher.every(line=>line.length<=58)) {
        content+='<w:tbl><w:tblPr><w:bidiVisual/><w:tblLayout w:type="fixed"/></w:tblPr>'+
          '<w:tblGrid><w:gridCol w:w="5000"/><w:gridCol w:w="5000"/></w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>'+
          cell(5000,para(numbering+' '+sher[0],true))+cell(5000,para(sher[1],true))+'</w:tr></w:tbl>'
      } else if(blocks[0].format==='text'){
        const [first,...remaining]=blocks
        content+=render({...first,text:numbering+' '+first.text},Boolean(remaining.length||options.length))
        content+=remaining.map((block,index)=>render(block,index<remaining.length-1||options.length>0)).join('')
      } else {
        content+=blocks.map((block,index)=>render(block,index<blocks.length-1||Boolean(options.length),index===0?numbering:'')).join('')
      }
      if(options.length&&(math||options.every(blocks=>blocks.length===1&&blocks[0].format==='text'))){
        const columns=options.every(option=>option.length===1&&option.every(block=>
          math?compactMathChoice(block):block.format==='text'&&block.text.length<36))?4:2
        const width=Math.floor(9600/columns)
        const optionCell=(choice:number)=>{
          const values=options[choice]
          const block=values?.[0]
          if(math) return cell(width,values?mathContent(values,'('+String.fromCharCode(65+choice)+')',false):'<w:p/>')
          return cell(width,para(block?.format==='text'?'\u2066'+optionLetter(choice,rtl)+'.\u2069 '+block.text:'',
              block?.format==='text'&&block.lang==='ur',false,false,choice<options.length-columns))
        }
        content+='<w:tbl><w:tblPr>'+(rtl?'<w:bidiVisual/>':'')+'<w:tblW w:w="5000" w:type="pct"/>'+
          '<w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>'+('<w:gridCol w:w="'+width+'"/>').repeat(columns)+'</w:tblGrid>'+
          Array.from({length:Math.ceil(options.length/columns)},(_,row)=>'<w:tr><w:trPr><w:cantSplit/></w:trPr>'+
            Array.from({length:columns},(_,column)=>optionCell(row*columns+column)).join('')+'</w:tr>').join('')+'</w:tbl>'
      } else options.forEach((blocks,choice)=>{
        content+=blocks.map((block,index)=>render(block,choice<options.length-1||index<blocks.length-1,
          index===0?optionLetter(choice,rtl)+'.':'')).join('')
      })
      if(!math&&isWritingTopic(question)) {
        topics.push(content)
        const next=set.items[index+1]
        if(next?.section===item.section&&next.group===item.group) return
        if(topics.length>1&&topics.length<=4) {
          const width=Math.floor(10000/topics.length)
          body+='<w:tbl><w:tblPr>'+(rtl?'<w:bidiVisual/>':'')+'<w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>'+
            ('<w:gridCol w:w="'+width+'"/>').repeat(topics.length)+'</w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>'+
            topics.map(topic=>cell(width,topic)).join('')+'</w:tr></w:tbl>'
        } else body+=topics.join('')
        topics=[]
      } else if(firstShort) {
        body+='<w:tbl><w:tblPr>'+(rtl?'<w:bidiVisual/>':'')+'<w:tblW w:w="10000" w:type="dxa"/>'+
          '<w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid><w:gridCol w:w="5000"/><w:gridCol w:w="5000"/></w:tblGrid>'+
          '<w:tr><w:trPr><w:cantSplit/></w:trPr>'+cell(5000,firstShort)+cell(5000,content)+'</w:tr></w:tbl>'
        firstShort=''
      } else if(pairQuestions(paper,item,set.items[index+1])) firstShort=content
      else body+=content
    })
  }
  if(two) {
    const row=(content:string)=>'<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="7350" w:hRule="atLeast"/></w:trPr>'+
      '<w:tc><w:tcPr><w:tcW w:w="10360" w:type="dxa"/></w:tcPr>'+content+'<w:p/></w:tc></w:tr>'
    const second=body.replace(/<wp:docPr id="(\d+)"/gu,(_,id)=>'<wp:docPr id="'+(Number(id)+pictures)+'"')
    body='<w:tbl><w:tblPr><w:tblW w:w="10360" w:type="dxa"/><w:tblBorders>'+
      '<w:insideH w:val="dashed" w:sz="6" w:color="555555"/></w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr>'+
      '<w:tblGrid><w:gridCol w:w="10360"/></w:tblGrid>'+row(body)+row(second)+'</w:tbl><w:p/>'
  }
  const margin=layout==='standard'?730:630
  add('word/document.xml','<w:document xmlns:w="'+w+'" xmlns:m="'+m+'" xmlns:r="'+office.slice(0,-1)+'" '+
    'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" '+
    'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>'+body+
    '<w:sectPr><w:footerReference w:type="default" r:id="footer"/><w:pgSz w:w="11906" w:h="16838"/>'+
    '<w:pgMar w:top="'+margin+'" w:right="'+margin+'" w:bottom="'+margin+'" w:left="'+margin+'" w:header="300" w:footer="300" w:gutter="0"/></w:sectPr></w:body></w:document>')
  add('word/styles.xml','<w:styles xmlns:w="'+w+'"><w:docDefaults><w:rPrDefault><w:rPr>'+
    '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Arial" w:cs="'+font+'"/><w:sz w:val="'+(math&&layout!=='standard'?20:22)+'"/><w:szCs w:val="24"/>'+
    '</w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="'+(typography.gap*15)+
    '" w:line="'+Math.round(typography.line*(rtl?285:240))+'" w:lineRule="'+(rtl?'atLeast':'auto')+'"/></w:pPr></w:pPrDefault></w:docDefaults></w:styles>')
  add('word/fontTable.xml','<w:fonts xmlns:w="'+w+'"><w:font w:name="Arial"/>'+
    '<w:font w:name="'+urduFont+'"><w:altName w:val="Arial"/></w:font></w:fonts>')
  add('word/footer1.xml','<w:ftr xmlns:w="'+w+'"><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:fldSimple w:instr="PAGE"/></w:p></w:ftr>')
  add('word/_rels/document.xml.rels','<Relationships xmlns="'+relationships+'">'+rels.join('')+'</Relationships>')
  add('_rels/.rels','<Relationships xmlns="'+relationships+'"><Relationship Id="main" Type="'+office+'officeDocument" Target="word/document.xml"/></Relationships>')
  add('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+
    '<Default Extension="png" ContentType="image/png"/>'+
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'+
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'+
    '<Override PartName="/word/fontTable.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.fontTable+xml"/>'+
    '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>')
  download(new Blob([new Uint8Array(zipSync(files))],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}),
    paperFileStem(paper,set,keys,two)+'.docx')
}
