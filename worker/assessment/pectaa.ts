import { expandedLessons } from '../../academic/pectaa-2027/language-lessons'
import { lessonCheck, reviewedEnglish, reviewedUrdu } from '../../academic/pectaa-2027/languages'
import { englishPracticePaper, textbookVocabulary, urduPracticePaper } from '../../academic/pectaa-2027/language-skills'
import { mathematicsBoardPattern, mathematicsCatalogue, mathematicsSyllabus, retainLegacyMathematics, reviewedMathematics } from '../../academic/pectaa-2027/mathematics'
import { englishCatalogue, englishExcludedUnits, languageSyllabus, scope2027, urduCatalogue, urduExcludedUnits } from '../../academic/pectaa-2027/textbooks'
import { englishPattern, urduPattern } from '../../academic/pectaa-2027/patterns'
import type { Catalogue, Pattern, Question } from '../../shared/assessment/schema'
import { originalQuestions } from './practice'

export const pectaaCatalogues=[mathematicsCatalogue,englishCatalogue,urduCatalogue]
export const pectaaSyllabuses=[mathematicsSyllabus,languageSyllabus(englishCatalogue,englishExcludedUnits),languageSyllabus(urduCatalogue,urduExcludedUnits)]
  .map(value=>({id:value.id,value}))

const mathReview:Pattern={...lessonCheck,title:'Mathematics exercise review · 7 marks',
  sections:lessonCheck.sections.map(section=>({...section,instructions:section.instructions?'Show your working.':'',
    groups:section.groups.map(group=>group.marks===5?{...group,marks:4,types:['long']}:group)})),
}
export const mathematicsDaily:Pattern={kind:'custom',title:'Mathematics daily test · 25 marks',duration:40,sections:[
  {title:'Q1 · Objective',instructions:'',groups:[{types:['mcq'],count:5,attempt:5,marks:1,chapters:[]}]},
  {title:'Q2 · Short answers',instructions:'',groups:[{types:['short'],count:6,attempt:6,marks:2,chapters:[]}]},
  {title:'Q3 · Long answers',instructions:'Show your working.',groups:[{types:['long'],count:2,attempt:2,marks:4,chapters:[]}]},

]}
const urduLessonCheck:Pattern={...lessonCheck,title:'اردو · سبق کی مختصر مشق',
  sections:lessonCheck.sections.map((section,index)=>({...section,title:index?'تحریری سوالات':'معروضی سوالات',
    instructions:index?'اپنے الفاظ میں جواب دیں۔ متعلقہ سبق سے رہنمائی لیں۔':''}))}
const dailyGroup=(type:string,marks:number,count:number)=>({types:[type],marks,count,attempt:count,chapters:[]})
function languageDaily(urdu:boolean):Pattern {
  return {kind:'custom',title:urdu?'اردو · روزانہ مشق':'English · daily practice',duration:45,sections:[
    {title:urdu?'سوال ۱ · معروضی':'Q1 · Objective',instructions:'',groups:[dailyGroup('mcq',1,5)]},
    {title:urdu?'سوال ۲ · مختصر جوابات':'Q2 · Short answers',instructions:'',groups:[dailyGroup('short',2,5)]},
  ]}
}
function board(catalogue:Catalogue,pattern:Pattern,title:string):Pattern {
  return {...pattern,title,kind:'board',official:{scope:scope2027(catalogue),
    source:'pectaa-1266-'+catalogue.subject+'-pairing',revision:'1266'}}
}
export const pectaaPatterns=[
  {id:"pectaa-english-daily",value:languageDaily(false)},
  {id:"pectaa-urdu-daily",value:languageDaily(true)},
  {id:'pectaa-1266-maths-board-em',value:mathematicsBoardPattern},
  {id:'pectaa-1266-english-board',value:board(englishCatalogue,englishPattern,'English · 75-mark board pattern')},
  {id:'pectaa-1266-urdu-board',value:board(urduCatalogue,urduPattern,'اردو · ۷۵ نمبروں کا بورڈ پرچہ')},
  {id:'pectaa-maths-chapter-review',value:mathReview},
  {id:'pectaa-mathematics-daily',value:mathematicsDaily},
  {id:'pectaa-language-chapter-review',value:lessonCheck},
  {id:'pectaa-urdu-chapter-review',value:urduLessonCheck},
  {id:'pectaa-english-original-practice',value:englishPracticePaper},
  {id:'pectaa-urdu-original-practice',value:urduPracticePaper},
]
const build=new Map<string,()=>Question[]>([
  [mathematicsCatalogue.id,()=>[...reviewedMathematics(),...originalQuestions('mathematics-ssc2-practice','en')
    .flatMap(item=>retainLegacyMathematics(item)??[])]],
  [englishCatalogue.id,()=>[...reviewedEnglish(),...expandedLessons(englishCatalogue),...textbookVocabulary()]],
  [urduCatalogue.id,()=>[...reviewedUrdu(),...expandedLessons(urduCatalogue)]],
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
