import { lessonCheck, reviewedEnglish, reviewedUrdu } from '../../academic/pectaa-2027/languages'
import { englishPracticePaper, urduPracticePaper } from '../../academic/pectaa-2027/language-skills'
import { mathematicsBoardPattern, mathematicsCatalogue, mathematicsSyllabus, retainLegacyMathematics, reviewedMathematics } from '../../academic/pectaa-2027/mathematics'
import { englishCatalogue, englishExcludedUnits, languageSyllabus, urduCatalogue, urduExcludedUnits } from '../../academic/pectaa-2027/textbooks'
import type { Pattern, Question } from '../../shared/assessment/schema'
import { originalQuestions } from './practice'

export const pectaaCatalogues=[mathematicsCatalogue,englishCatalogue,urduCatalogue]
export const pectaaSyllabuses=[mathematicsSyllabus,languageSyllabus(englishCatalogue,englishExcludedUnits),languageSyllabus(urduCatalogue,urduExcludedUnits)]
  .map(value=>({id:value.id,value}))

const mathReview:Pattern={...lessonCheck,title:'Mathematics exercise review · 7 marks',
  sections:lessonCheck.sections.map(section=>({...section,instructions:section.instructions?'Show your working.':'',
    groups:section.groups.map(group=>group.marks===5?{...group,marks:4,types:['long']}:group)})),
}
export const pectaaPatterns=[
  {id:'pectaa-1266-maths-board-em',value:mathematicsBoardPattern},
  {id:'pectaa-maths-chapter-review',value:mathReview},
  {id:'pectaa-language-chapter-review',value:lessonCheck},
  {id:'pectaa-english-original-practice',value:englishPracticePaper},
  {id:'pectaa-urdu-original-practice',value:urduPracticePaper},
]
const build=new Map<string,()=>Question[]>([
  [mathematicsCatalogue.id,()=>[...reviewedMathematics(),...originalQuestions('mathematics-ssc2-practice','en')
    .flatMap(item=>retainLegacyMathematics(item)??[])]],
  [englishCatalogue.id,reviewedEnglish],[urduCatalogue.id,reviewedUrdu],
])
const questionCache=new Map<string,Question[]>()

export function pectaaQuestions(catalogue:string,medium:Question['medium']):Question[] {
  const entry=pectaaCatalogues.find(value=>value.id===catalogue&&value.textbooks?.some(book=>book.medium===medium))
  const prepare=build.get(catalogue)
  if(!entry||!prepare) return []
  const saved=questionCache.get(catalogue)
  if(saved) return saved
  const questions=prepare()
  questionCache.set(catalogue,questions)
  return questions
}
