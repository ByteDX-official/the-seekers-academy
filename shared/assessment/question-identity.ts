import { expressionTree } from './notation'
import type { MathNode } from './notation'
import type { Block, Question } from './schema'

const text=(value:string)=>value.normalize('NFC').replace(/\s+/gu,' ').trim()
const mathText=(value:string)=>text(value).replace(/[−－]/gu,'-')
function terms(node:MathNode):unknown[] {
  switch(node.kind) {
    case 'row': return node.items.flatMap(terms)
    case 'token': return mathText(node.value).split(/([=+×÷<>≤≥(),|-]|\[|\])/u)
      .map(part=>part.trim()).filter(Boolean).map(part=>['token',part])
    case 'fraction': return [['fraction',terms(node.numerator),terms(node.denominator)]]
    case 'root': return [['root',terms(node.value),node.degree?terms(node.degree):null]]
    case 'power':
    case 'subscript': return [[node.kind,terms(node.base),terms(node.index)]]
    case 'accent': return [['accent',node.style,terms(node.value)]]
    case 'matrix':
    case 'determinant': return [[node.kind,node.rows.map(row=>row.map(terms))]]
  }
}

function blocksSignature(blocks:Block[]) {
  return blocks.map(block=>{
    switch(block.format) {
      case 'text': return ['text',block.lang,text(block.text)]
      case 'inline': {
        const runs=block.runs.map(run=>run.format==='text'?
          ['text',run.text.normalize('NFC').replace(/\s+/gu,' '),Boolean(run.bold),Boolean(run.underline)]:
          ['math',terms(expressionTree(run.expression))])
        if(block.runs.every(run=>run.format==='text'&&!run.bold&&!run.underline)) {
          return ['text',block.lang??'en',text(block.runs.map(run=>run.format==='text'?run.text:'').join(''))]
        }
        return ['inline',block.lang??'en',runs]
      }
      case 'math': return ['math',terms(expressionTree(block.expression))]
      case 'passage': return ['passage',block.lang,text(block.text),block.questions.map(part=>text(part.text))]
      case 'diagram': return ['diagram',text(block.alt),block.lines,block.circles?.map(({x,y,r})=>[x,y,r])??[],
        block.labels?.map(({x,y,text:value})=>[x,y,text(value)])??[]]
      case 'source-crop': return ['source-crop',block.role,block.png,text(block.alt)]
      case 'table': return ['table',block.rows.map(row=>row.map(text))]
    }
  })
}

export function questionSignature(item:Question) {
  const options=item.options?.map(option=>JSON.stringify(blocksSignature(option)))
  return JSON.stringify([blocksSignature(item.body),options?.slice().sort(),item.answer===undefined?null:options?.[item.answer]])
}

function verifiedSource(item:Question) {
  if(item.verification!=='reviewed'||!item.alignment||!item.evidence&&item.provenance!=='textbook') return undefined
  const edition=item.alignment.edition
  const locator=item.languageSource?.locator
  if(locator) return [edition,item.type,[...item.skills??[]].sort(),item.refs.map(ref=>ref.chapter).sort(),locator.exercise,locator.number]
  if(!item.refs.every(ref=>ref.item)) return undefined
  return [edition,item.refs.map(ref=>JSON.stringify([ref.chapter,ref.exercise,ref.section,ref.item,ref.part])).sort()]
}

// Keep every eligible representation available to slot matching and locks. The map
// groups aliases without choosing a representative before source or slot filtering.
export function questionIdentities(items:Question[],cache?:WeakMap<Question,string>) {
  const parents=new Map<string,string>()
  const keys=new WeakMap<Question,string>()
  function root(key:string) {
    let parent=parents.get(key)
    while(parent&&parent!==key) {
      const grandparent=parents.get(parent)??parent
      parents.set(key,grandparent)
      key=parent
      parent=grandparent
    }
    return key
  }
  for(const item of items) {
    const signature=cache?.get(item)??questionSignature(item)
    cache?.set(item,signature)
    const source=verifiedSource(item)
    const scope=[item.catalogue,item.medium]
    const content=JSON.stringify([...scope,source,signature])
    keys.set(item,content)
    // Numbered source questions have independent identities even when wording is reused.
    if(!source) {
      const equivalent=JSON.stringify([...scope,item.equivalent])
      const alias=root(equivalent)
      const canonical=root(content)
      if(alias!==canonical) parents.set(alias,canonical)
    }
  }
  const ids=new Map<string,string>()
  return (item:Question)=>{
    const key=root(keys.get(item)!)
    const id=ids.get(key)??String(ids.size)
    ids.set(key,id)
    return id
  }
}

export function duplicateQuestionIds(items:Question[]) {
  const identity=questionIdentities(items)
  return Array.from(Map.groupBy(items,identity).values()).flatMap(group=>{
    const ids=[...new Set(group.map(item=>item.id))].sort()
    return ids.length>1?[ids]:[]
  })
}
