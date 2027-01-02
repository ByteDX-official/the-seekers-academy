import { defaultPaperLineSpacing } from '../../../shared/assessment/paper'
import type { PaperSnapshot } from '../../../shared/assessment/paper'
import type { PaperSet } from '../../../shared/assessment/engine'

export function paperTypography(paper:PaperSnapshot) {
  const line=paper.lineSpacing??defaultPaperLineSpacing
  return {line,gap:Math.round(line*10)-9}
}

export function englishDuration(minutes:number) {
  if(minutes<60) return minutes+(minutes===1?' Minute':' Minutes')
  const hours=Math.floor(minutes/60)
  const remainder=minutes%60
  if(remainder===30) return hours+'½ Hours'
  return hours+(hours===1?' Hour':' Hours')+(remainder?' '+remainder+(remainder===1?' Minute':' Minutes'):'')
}

export function paperFileStem(paper:PaperSnapshot,set:PaperSet,keys:boolean,twoCopies:boolean) {
  const parts=paper.meta.title.normalize('NFC').split(/[\s<>:"/\\|?*\p{Cc}\u202a-\u202e\u2066-\u2069]+/u)
  const clean=parts.join('_').replace(/^[._]+|[._]+$/gu,'')
  const encoder=new TextEncoder()
  let title=''
  let bytes=0
  for(const character of clean) {
    bytes+=encoder.encode(character).length
    if(bytes>180) break
    title+=character
  }
  return (title.replace(/[._]+$/u,'')||'Test')+'_'+paper.generated.total+'_Marks'+
    (paper.generated.sets.length>1?'_Set_'+set.label:'')+(keys?'_MCQ_Answer_Key':'')+(twoCopies?'_Two_Copies':'')
}
