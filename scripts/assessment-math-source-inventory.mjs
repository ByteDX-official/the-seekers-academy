import { existsSync, readFileSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { registerHooks } from 'node:module'

registerHooks({resolve(specifier,context,next){
  return next(specifier.startsWith('.')&&!/\.[a-z]+$/u.test(specifier)?specifier+'.ts':specifier,context)
}})
const {mathStarts}=await import('../academic/pectaa-2027/textbooks.ts')
const {mathExclusions,mathUnitTitles}=await import('../academic/pectaa-2027/exclusions.ts')
const {mathematicsCatalogue}=await import('../academic/pectaa-2027/mathematics.ts')
const [pdf,ocr]=process.argv.slice(2)
if(!pdf||!ocr) throw Error('Usage: node scripts/assessment-math-source-inventory.mjs <private-math-en.pdf> <existing-OCR-directory>')

const digest=createHash('sha256').update(readFileSync(pdf)).digest('hex')
const edition=mathematicsCatalogue.textbooks[0]
const source=mathematicsCatalogue.sources.find(row=>row.id===edition.source)
if(digest!==source.sha256) throw Error('PDF does not match the reviewed Mathematics English-medium edition')
const files=new Map(Array.from({length:248},(_,index)=>{
  const number=index+1
  const name=join(ocr,String(number).padStart(3,'0')+'.txt')
  return [number,existsSync(name)?readFileSync(name,'utf8'):null]
}))
const exactExercise=/\bexercise\s*[\])(:# ]*([1-9]\d*)\s*[.\-–]\s*([1-9]\d*)\b/iu
const examples=/^(?:\s|[([“‘'"])*example\b/iu
const review=/\breview\s*(?:exercise)?\b/iu
const choices=/four possible answers|choose the correct (?:answer|option)/iu
const suspicious=/\uFFFD/u
const pages=(start,end)=>Array.from({length:end-start+1},(_,index)=>index+start)
const units=mathUnitTitles.map((name,index)=>{
  const chapter=mathematicsCatalogue.chapters[index]
  const printed=pages(mathStarts[index],mathStarts[index+1]-1)
  const exerciseIds=[...new Set(chapter.detail.flatMap(ref=>ref.exercise?.startsWith('ex-')?[ref.exercise]:[]))]
  const exercises=exerciseIds.map(id=>({id,headerHits:[]}))
  const exampleCandidatePages=[],reviewCandidatePages=[],objectiveCandidatePages=[],weakOcrPages=[]
  for(const print of printed) {
    const text=files.get(print+2)
    if(!text||text.trim().length<80||suspicious.test(text)) weakOcrPages.push(print)
    if(!text) continue
    const lines=text.split(/\r?\n/u)
    const exampleHits=lines.filter(line=>examples.test(line)).length
    if(exampleHits) exampleCandidatePages.push({printedPage:print,ocrHeaderHits:exampleHits})
    if(lines.some(line=>review.test(line))) reviewCandidatePages.push(print)
    if(choices.test(text)) objectiveCandidatePages.push(print)
    for(const line of lines) {
      const match=exactExercise.exec(line)
      const row=match&&exercises.find(entry=>entry.id==='ex-'+match[1]+'-'+match[2])
      if(row&&!row.headerHits.includes(print)) row.headerHits.push(print)
    }
  }
  return {chapter:chapter.number,name,printedPages:[printed[0],printed.at(-1)],pdfPages:[printed[0]+2,printed.at(-1)+2],
    exercises,reviewSection:'review-'+chapter.number,exampleCandidatePages,reviewCandidatePages,objectiveCandidatePages,weakOcrPages,
    noticeExclusionCoordinates:mathExclusions.filter(row=>row.ref.chapter===chapter.id).length}
})
console.log(JSON.stringify({
  source:{filename:'math-en.pdf',edition:source.revision,bytes:statSync(pdf).size,sha256:digest,permissionNoticePdfPage:2},
  coverage:{ocrFilesPresent:[...files.values()].filter(text=>text!==null).length,
    emptyOcrPages:[...files].filter(([,text])=>text!==null&&!text.trim()).map(([number])=>number),
    missingOcrPages:[...files].filter(([,text])=>text===null).map(([number])=>number),
    chapters:units.length,numberedExercises:units.reduce((count,chapter)=>count+chapter.exercises.length,0),
    reviewSections:units.length,noticeExclusionCoordinates:mathExclusions.length,
    exactQuestionsClearedForUse:0},
  limitations:'OCR heading matches are navigation aids only. They are neither item counts nor a verification of statement, diagram, key or subpart. No textbook question text or answer material is exported.',
  units,
},null,2))
