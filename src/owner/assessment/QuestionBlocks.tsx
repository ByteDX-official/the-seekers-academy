import { useEffect, useRef } from 'react'
import type { Block, Question } from '../../../shared/assessment/schema'
import { optionLetter, questionBlocks, renderBlock, urduNumber } from './render'

export default function QuestionBlocks({blocks}:{blocks:Block[]}) {
  const ref=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const node=ref.current
    node?.replaceChildren(...blocks.map(renderBlock))
    return ()=>node?.replaceChildren()
  },[blocks])
  return <div className={blocks.some(block=>block.format==='source-crop'||block.format==='math'||block.format==='table')?
    'assessment-rendered-blocks':'assessment-text-blocks'} ref={ref}/>
}

export function QuestionContent({question,number}:{question:Question;number?:number}) {
  const urdu=question.medium==='ur'
  return <div className="assessment-question-content" dir={urdu?'rtl':'ltr'}>
    <div className={number===undefined?undefined:'assessment-question'}>
      {number!==undefined&&<strong>{urdu?urduNumber(number):number}.</strong>}
      <QuestionBlocks blocks={questionBlocks(question)}/>
    </div>
    {question.options&&<ol className="assessment-options" role="list">{question.options.map((option,index)=>
      <li key={index}><span>{optionLetter(index,question.medium==='ur')}.</span><QuestionBlocks blocks={option}/></li>)}</ol>}
  </div>
}
