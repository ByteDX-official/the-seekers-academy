import type { Choice, Pattern, QuestionGroup } from './schema'

export type GroupHeading=
  | {kind:'choice';title:string;attempt:number;count:number}
  | {kind:'option';title:string;number:number}

export interface DisplayGroup {
  group:QuestionGroup
  headings:GroupHeading[]
}

export function compilePattern(pattern:Pick<Pattern,'sections'>) {
  let total=0
  let displayed=0
  let invalidChoice=false
  const sections=pattern.sections.map(section=>{
    const groups:DisplayGroup[]=[]
    function leaves(items:QuestionGroup[],headings:GroupHeading[]) {
      let marks=0
      for(const group of items) {
        groups.push({group,headings:headings.splice(0)})
        displayed+=group.count
        marks+=group.attempt*group.marks
      }
      return marks
    }
    function choices(items:Choice[],headings:GroupHeading[]) {
      let marks=0
      for(const choice of items) {
        headings.push({kind:'choice',title:choice.title,attempt:choice.attempt,count:choice.options.length})
        let optionTotal:number|undefined
        choice.options.forEach((option,index)=>{
          headings.push({kind:'option',title:option.title,number:index+1})
          const subtotal=leaves(option.groups,headings)+choices(option.choices??[],headings)
          if(optionTotal!==undefined&&optionTotal!==subtotal) invalidChoice=true
          optionTotal??=subtotal
        })
        marks+=(optionTotal??0)*choice.attempt
      }
      return marks
    }
    total+=leaves(section.groups,[])+choices(section.choices??[],[])
    return groups
  })
  return {sections,total,displayed,invalidChoice}
}
