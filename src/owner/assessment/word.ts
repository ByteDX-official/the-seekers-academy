import { expressionTree } from '../../../shared/assessment/notation'
import type { MathNode } from '../../../shared/assessment/notation'
import { compilePattern } from '../../../shared/assessment/pattern-layout'
import { strToU8, zipSync } from 'fflate'
import { answerKey } from '../../../shared/assessment/engine'
import type { PaperSet } from '../../../shared/assessment/engine'
import type { PaperSnapshot } from '../../../shared/assessment/paper'
import type { Block } from '../../../shared/assessment/schema'
import { coverage, diagramCanvas, documentLabels, editingText, groupHeading, headerDetails, layoutPages, paperFormat, useUrdu } from './render'
import type { Layout } from './render'
import { download } from './download'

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
const para=(value:string,rtl=false,bold=false,center=false,keep=false)=>'<w:p><w:pPr>'+
  (rtl?'<w:bidi/>':'')+(center?'<w:jc w:val="center"/>':'')+(keep?'<w:keepNext/>':'')+
  '</w:pPr><w:r><w:rPr>'+(rtl?'<w:rtl/><w:lang w:bidi="ur-PK"/>':'')+(bold?'<w:b/><w:bCs/>':'')+
  '</w:rPr><w:t xml:space="preserve">'+xml(value)+'</w:t></w:r></w:p>'
const mathRun=(value:string)=>'<m:r><m:t>'+xml(value)+'</m:t></m:r>'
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
    case 'matrix':
    case 'determinant': {
      const [open,close]=node.kind==='determinant'?['|','|']:['[',']']
      return '<m:d><m:dPr><m:begChr m:val="'+open+'"/><m:endChr m:val="'+close+'"/></m:dPr><m:e><m:m>'+
        node.rows.map(row=>'<m:mr>'+row.map(value=>'<m:e>'+omml(value)+'</m:e>').join('')+'</m:mr>').join('')+'</m:m></m:e></m:d>'
    }
  }
}
function equation(block:Extract<Block,{format:'math'}>) {
  return '<w:p><w:pPr><w:keepNext/></w:pPr><m:oMath>'+omml(expressionTree(block.expression))+'</m:oMath></w:p>'
}
export async function outputWord(paper:PaperSnapshot,set:PaperSet,layout:Layout,keys=false) {
  const two=layout==='two'
  if(two) {
    const host=document.createElement('div')
    host.setAttribute('aria-hidden','true')
    host.style.cssText='position:fixed;top:0;left:-10000px;width:794px;pointer-events:none'
    document.body.appendChild(host)
    try {await layoutPages(host,paper,set,layout,keys)} finally {host.remove()}
  }
  const rtl=useUrdu(paper),labels=documentLabels(rtl)
  const files:Record<string,Uint8Array>={}
  const add=(name:string,value:string)=>{files[name]=strToU8(header+value)}
  const rels=['<Relationship Id="styles" Type="'+office+'styles" Target="styles.xml"/>',
    '<Relationship Id="footer" Type="'+office+'footer" Target="footer1.xml"/>']
  let pictures=0
  const picture=(canvas:HTMLCanvasElement,alt:string,width:number,height:number,center=false)=>{
    const index=++pictures
    const base64=canvas.toDataURL('image/png').split(',')[1]
    files['word/media/picture'+index+'.png']=Uint8Array.from(atob(base64),character=>character.charCodeAt(0))
    rels.push('<Relationship Id="pic'+index+'" Type="'+office+'image" Target="media/picture'+index+'.png"/>')
    return '<w:p><w:pPr><w:keepNext/>'+(center?'<w:jc w:val="center"/>':'')+'</w:pPr><w:r><w:drawing><wp:inline><wp:extent cx="'+width+'" cy="'+height+'"/>'+
      '<wp:docPr id="'+index+'" name="Image '+index+'" descr="'+xml(alt)+'"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'+
      '<pic:pic><pic:nvPicPr><pic:cNvPr id="'+index+'" name="Picture"/><pic:cNvPicPr/></pic:nvPicPr>'+
      '<pic:blipFill><a:blip r:embed="pic'+index+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>'+
      '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+width+'" cy="'+height+'"/></a:xfrm>'+
      '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>'
  }
  const render=(block:Block,keep:boolean)=>block.format==='text'?block.text.split('\n').map(value=>para(value,block.lang==='ur',false,false,keep)).join(''):
    block.format==='math'?equation(block):picture(diagramCanvas(block),block.alt,900000,900000)
  let brand=''
  if(paper.branding.logoUrl){
    const image=new Image()
    image.src=paper.branding.logoUrl
    await image.decode()
    const canvas=document.createElement('canvas')
    canvas.width=160
    canvas.height=Math.round(160*image.naturalHeight/image.naturalWidth)
    canvas.getContext('2d')?.drawImage(image,0,0,canvas.width,canvas.height)
    brand=picture(canvas,paper.branding.name,700000,Math.round(700000*canvas.height/canvas.width),true)
  }
  let body=brand+para(paper.branding.name,rtl,true,true)+para(paper.meta.title+(keys?' · '+labels.key:''),rtl,true,true)+
    para(headerDetails(paper,set,labels).join(' | '),rtl,false,true)
  if(keys) body+=answerKey(set).map(item=>para(item.number+'. '+item.answer)).join('')
  else {
    body+=para(paperFormat(paper),rtl,false,true)+para(labels.coverage+' — '+coverage(paper),rtl)
    if(paper.meta.showStudentFields) body+=para(labels.student+' ______________________    '+labels.roll+' __________',rtl)
    if(paper.meta.instructions) body+=para(paper.meta.instructions,rtl)
    const groups=compilePattern(paper.generated.request.pattern).sections
    set.items.forEach((item,index)=>{
      const before=set.items[index-1]
      const section=paper.generated.request.pattern.sections[item.section]
      const {group,headings}=groups[item.section][item.group]
      if(before?.section!==item.section){
        body+=para(section.title,rtl,true,false,true)
        if(section.instructions) body+=para(section.instructions,rtl,false,false,true)
      }
      if(before?.section!==item.section||before.group!==item.group) {
        for(const heading of headings) body+=para(groupHeading(heading,rtl),rtl,true,false,true)
        body+=para(labels.choice(group.attempt,group.count,group.marks),rtl,false,false,true)
      }
      const question=item.question
      const edit=editingText(paper,set.label,item.number)
      const options=question.options??[]
      const original=question.body[0]
      const blocks=edit&&original.format==='text'?[{...original,text:edit}]:question.body
      if(blocks[0].format==='text'){
        const [first,...remaining]=blocks
        body+=render({...first,text:item.number+'. '+first.text},Boolean(remaining.length||options.length))
        body+=remaining.map((block,index)=>render(block,index<remaining.length-1||options.length>0)).join('')
      } else {
        body+=para(item.number+'.',rtl,true,false,true)+blocks.map(block=>render(block,true)).join('')
      }
      if(options.length&&options.every(blocks=>blocks.length===1&&blocks[0].format==='text')){
        const cell=(choice:number)=>{
          const block=options[choice]?.[0]
          return '<w:tc><w:tcPr><w:tcW w:w="4750" w:type="dxa"/></w:tcPr>'+
            para(block?.format==='text'?'\u2066'+String.fromCharCode(65+choice)+'.\u2069 '+block.text:'',
              block?.format==='text'&&block.lang==='ur',false,false,choice<options.length-2)+'</w:tc>'
        }
        body+='<w:tbl><w:tblPr>'+(rtl?'<w:bidiVisual/>':'')+'<w:tblW w:w="5000" w:type="pct"/>'+
          '<w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid><w:gridCol w:w="4750"/><w:gridCol w:w="4750"/></w:tblGrid>'+
          Array.from({length:Math.ceil(options.length/2)},(_,row)=>'<w:tr><w:trPr><w:cantSplit/></w:trPr>'+
            cell(row*2)+cell(row*2+1)+'</w:tr>').join('')+'</w:tbl>'
      } else options.forEach((blocks,choice)=>{
        body+=para(String.fromCharCode(65+choice)+'.',false,true,false,true)
        body+=blocks.map((block,index)=>render(block,choice<options.length-1||index<blocks.length-1)).join('')
      })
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
  const margin=layout==='standard'?900:630
  add('word/document.xml','<w:document xmlns:w="'+w+'" xmlns:m="'+m+'" xmlns:r="'+office.slice(0,-1)+'" '+
    'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" '+
    'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>'+body+
    '<w:sectPr><w:footerReference w:type="default" r:id="footer"/><w:pgSz w:w="11906" w:h="16838"/>'+
    '<w:pgMar w:top="'+margin+'" w:right="'+margin+'" w:bottom="'+margin+'" w:left="'+margin+'" w:header="300" w:footer="300" w:gutter="0"/></w:sectPr></w:body></w:document>')
  add('word/styles.xml','<w:styles xmlns:w="'+w+'"><w:docDefaults><w:rPrDefault><w:rPr>'+
    '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Noto Sans Arabic"/><w:sz w:val="22"/><w:szCs w:val="22"/>'+
    '</w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="42" w:line="270" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults></w:styles>')
  add('word/footer1.xml','<w:ftr xmlns:w="'+w+'"><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:fldSimple w:instr="PAGE"/></w:p></w:ftr>')
  add('word/_rels/document.xml.rels','<Relationships xmlns="'+relationships+'">'+rels.join('')+'</Relationships>')
  add('_rels/.rels','<Relationships xmlns="'+relationships+'"><Relationship Id="main" Type="'+office+'officeDocument" Target="word/document.xml"/></Relationships>')
  add('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+
    '<Default Extension="png" ContentType="image/png"/>'+
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'+
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'+
    '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>')
  download(new Blob([new Uint8Array(zipSync(files))],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}),
    'academy-set-'+set.label+(keys?'-answers':'')+(two?'-two-copies':'')+'.docx')
}
