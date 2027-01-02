import type { Catalogue, Question } from './schema'

export function sourceNumber(item:Question) {
  const verified=item.verification==='reviewed'&&(item.alignment||item.evidence)
  if(!verified) return undefined
  if(item.languageSource?.locator?.number) return item.languageSource.locator.number
  const refs=[...new Set(item.refs.map(ref=>ref.item))]
  if(refs.length!==1||!refs[0]) return undefined
  const number=/^(?:(?:q|paragraph|pair|sentence|sher|topic|passage)-)?([1-9][0-9]{0,3})$/u.exec(refs[0])
  return number?Number(number[1]):undefined
}

export function inSourceRange(item:Question,range:{from:number;to:number;exercise?:string}) {
  const number=sourceNumber(item)
  const exercise=(value?:string)=>value?.replace(/^ex-/u,'').replaceAll('.','-')
  const selected=exercise(range.exercise)
  return number!==undefined&&number>=range.from&&number<=range.to&&
    (!selected||exercise(item.languageSource?.locator?.exercise)===selected||
      item.refs.some(ref=>exercise(ref.exercise)===selected||exercise(ref.section)===selected))
}

export function compareSource(catalogue:Catalogue,a:Question,b:Question) {
  const chapter=(item:Question)=>catalogue.chapters.find(row=>row.id===item.refs[0].chapter)?.number??Infinity
  const exercise=(item:Question)=>item.languageSource?.locator?.exercise??item.refs[0].exercise??item.refs[0].section??''
  const page=(item:Question)=>Number(/\d+/u.exec(item.evidence?.page??item.alignment?.pages??'')?.[0]??Infinity)
  const natural=(x:string,y:string)=>x.localeCompare(y,undefined,{numeric:true})
  return chapter(a)-chapter(b)||natural(exercise(a),exercise(b))||
    (sourceNumber(a)??Infinity)-(sourceNumber(b)??Infinity)||page(a)-page(b)||
    natural(a.refs[0].part??'',b.refs[0].part??'')
}
