import { useEffect, useRef } from 'react'
import type { Block } from '../../../shared/assessment/schema'
import { renderBlock } from './render'

export default function QuestionBlocks({blocks}:{blocks:Block[]}) {
  const ref=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const node=ref.current
    node?.replaceChildren(...blocks.map(renderBlock))
    return ()=>node?.replaceChildren()
  },[blocks])
  return <div ref={ref}/>
}
