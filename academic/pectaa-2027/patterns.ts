import type { Choice, Coordinate, Pattern, QuestionGroup } from '../../shared/assessment/schema'

const refs=(chapters:number[])=>chapters.map(chapter=>({chapter:'unit-'+chapter}))
const group=(type:string,marks:number,count:number,attempt=count,slots?:QuestionGroup['slots']):QuestionGroup=>
  ({types:[type],marks,count,attempt,chapters:[],...(slots?{slots}:{})})
const section=(title:string,groups:QuestionGroup[],choices?:Choice[],instructions=''):Pattern['sections'][number]=>
  ({title,groups,instructions,...(choices?{choices}:{})})
const choice=(title:string,attempt:number,options:Choice['options']):Choice=>({title,attempt,options})
const option=(title:string,groups:QuestionGroup[])=>({title,groups})

// These patterns record structure from notice 1266. They have no official import scope or active catalogue.
const mathSlots=(chapters:number[])=>chapters.map(chapter=>({refs:refs([chapter])}))
const short=(chapters:number[])=>group('short',2,9,6,mathSlots(chapters))
const long=(a:number[],b:number[])=>[group('long',4,2,2,[{refs:refs(a)},{refs:refs(b)}])]
export const mathPattern:Pattern={
  kind:'custom',title:'1266 structure for Mathematics — pending textbook review',duration:150,
  sections:[
    section('Q1 · Objective',[group('mcq',1,15,15,mathSlots([1,2,3,4,5,6,7,8,9,9,10,11,11,12,12]))],undefined,'20 minutes'),
    section('Q2 · Subjective', [short([1,1,2,2,2,3,3,4,4])],undefined,'130 minutes for all subjective questions'),
    section('Q3',[short([5,5,6,6,6,7,7,8,8])]),
    section('Q4',[short([9,9,10,10,11,11,11,12,12])]),
    section('Part II',[],[choice('Long questions',2,[
      option('Q5 (a, b)',long([1],[2])),
      option('Q6 (a, b)',long([3],[4])),
      option('Q7 (a, b)',long([5],[7])),
    ])]),
    section('Part III',[],[choice('Long questions',1,[
      option('Q8 (a, b)',long([6],[8,11])),
      option('Q9 (a, b)',long([10],[9,12])),
    ])]),
  ],
}

function skill(skill:string,refs?:Coordinate[]):NonNullable<QuestionGroup['slots']>[number] {
  return refs?{skills:[skill],refs}:{skills:[skill]}
}
const repeated=(count:number,slot:NonNullable<QuestionGroup['slots']>[number])=>Array.from({length:count},()=>slot)
const early=[...refs([1,2,3,5]),{chapter:'review-1',topic:'documented-retained-content'}]
const late=[...refs([6,8,9]),{chapter:'review-2',topic:'documented-retained-content'}]
const grammar=[{chapter:'grammar-and-composition'}]
const enSet=(type:string,marks:number,size:number,attempt:number,category:string,refs:Coordinate[])=>
  group(type,marks,size,attempt,repeated(size,skill(category,refs)))
export const englishPattern:Pattern={
  kind:'custom',title:'1266 structure for English — pending textbook review',duration:150,
  sections:[
    section('Q1 · Objective',[group('mcq',1,19,19,[
      ...repeated(5,skill('verb-form',grammar)),
      ...repeated(2,skill('spelling',early)),...repeated(2,skill('spelling',late)),
      ...repeated(2,skill('meaning',early)),...repeated(3,skill('meaning',late)),
      ...repeated(5,skill('grammar',[...refs([1,2,3,5,6,8,9]),...grammar])),
    ])],undefined,'20 minutes'),
    section('Q2 · Subjective',[group('short',2,8,5,[...repeated(4,skill('closed-text-review',early)),...repeated(4,skill('closed-text-review',late))])],
      undefined,'130 minutes for all subjective questions'),
    section('Q3',[group('translation',8,2,1,[skill('passage',early),skill('passage',late)])],undefined,
      'Translate one of the two passages into Urdu or rewrite one in simple English.'),
    section('Q4',[],[choice('Poetry',1,[
      option('Summary',[group('poetry',5,1,1,[skill('summary',[{chapter:'retained-poem-1'}])])]),
      option('Context explanation',[group('poetry',5,1,1,[skill('stanza',[{chapter:'retained-poem-2'}])])]),
    ])]),
    section('Q5',[],[choice('Composition',1,[
      option('Essay · 150–200 words',[enSet('writing',15,3,1,'essay',grammar)]),
      option('Paragraph · 100–150 words',[enSet('writing',15,3,1,'paragraph',grammar)]),
    ])]),
    section('Q6',[enSet('grammar',1,8,5,'indirect-speech',grammar)]),
    section('Q7',[enSet('grammar',1,8,5,'word-pair',grammar)]),
    section('Q8',[],[choice('Translation or eligible alternative',1,[
      option('Translate Urdu into English',[enSet('translation',8,1,1,'urdu-to-english',grammar)]),
      option('Ten sentences on the topic · English-medium candidates only',[enSet('writing',8,1,1,'ten-sentences',grammar)]),
    ])]),
  ],
}

const prose=(chapters:number[])=>chapters.map(index=>({chapter:'prose-retained-'+index}))
const verse=(category:string,size:number)=>Array.from({length:size},(_,index)=>({chapter:category+'-retained-'+(index+1)}))
const urGrammar=[{chapter:'urdu-grammar-and-composition'}]
export const urduPattern:Pattern={
  kind:'custom',title:'ساخت 1266 · کتاب کی تصدیق باقی ہے',duration:150,
  sections:[
    section('سوال ۱ · معروضی',[group('mcq',1,15,15,[
      ...prose([1,2,3,4,5,6]).map(ref=>skill('prose',[ref])),skill('prose',prose([1,2,3,4,5,6])),
      ...repeated(2,skill('nazm',verse('nazm',5))),skill('ghazal',verse('ghazal',3)),
      skill('double-meaning',urGrammar),skill('pronunciation',urGrammar),skill('simile-metaphor',urGrammar),
      ...repeated(2,skill('parts-of-speech',urGrammar)),
    ])],undefined,'۲۰ منٹ'),
    section('سوال ۲ · اشعار کی تشریح',[
      group('poetry',2,4,3,verse('nazm',4).map(ref=>skill('nazm',[ref]))),
      group('poetry',2,3,2,verse('ghazal',3).map(ref=>skill('ghazal',[ref]))),
    ],undefined,'تمام انشائی سوالات کے لیے ۲ گھنٹے ۱۰ منٹ'),
    section('سوال ۳ · نثر کی تشریح',[group('prose',10,2,1,[skill('passage',prose([1,2,3])),skill('passage',prose([4,5,6]))])]),
    section('سوال ۴ · مختصر جواب',[group('short',2,8,5,[
      ...repeated(2,skill('prose',prose([1,2,3]))),...repeated(2,skill('prose',prose([4,5,6]))),
      skill('nazm',verse('nazm',3)),skill('nazm',verse('nazm',5).slice(3)),...repeated(2,skill('ghazal',verse('ghazal',3))),
    ])]),
    section('سوال ۵ · خلاصہ',[group('prose',5,2,1,[skill('summary',prose([1,2,3])),skill('summary',prose([4,5,6]))])]),
    section('سوال ۶ · مضمون',[group('writing',15,3,1,repeated(3,skill('essay',urGrammar)))]),
    section('سوال ۷ · تفہیم',[group('comprehension',10,1,1,[skill('passage-with-five-items',urGrammar)])]),
  ],
}
