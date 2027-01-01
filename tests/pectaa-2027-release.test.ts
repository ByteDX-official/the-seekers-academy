import { describe, expect, it } from 'vitest'
import { mathExclusions } from '../academic/pectaa-2027/exclusions'
import { mathematicsCatalogue, mathematicsSyllabus } from '../academic/pectaa-2027/mathematics'
import { englishCatalogue, englishExcludedUnits, mathStarts, scope2027, unitRef, urduCatalogue, urduExcludedUnits } from '../academic/pectaa-2027/textbooks'
import { alignedQuestion, knownCoordinate, latestSyllabus, reviewedBook } from '../shared/assessment/provenance'
import { answerKey, eligibility, generate } from '../shared/assessment/engine'
import { addedMathCoordinates } from '../academic/pectaa-2027/math-exercise-bank'
import { catalogue, dataset, question } from '../shared/assessment/schema'
import type { Catalogue, Question, Selection, Syllabus } from '../shared/assessment/schema'
import { pectaaCatalogues, pectaaPatterns, pectaaQuestions, pectaaSyllabuses } from '../worker/assessment/pectaa'

function request(book:Catalogue,patternId:string):Selection {
  const scope=scope2027(book)
  return {scope,pattern:pectaaPatterns.find(item=>item.id===patternId)!.value,
    syllabus:latestSyllabus(book,scope,pectaaSyllabuses.map(item=>item.value))?.id,
    coverage:book.chapters.map(({id:chapter})=>({chapter})),sets:1,difficulty:'mixed',recent:0,seed:'edition-acceptance',exclude:[],locked:{}}
}
function rules(book:Catalogue) {
  return pectaaSyllabuses.find(entry=>entry.value.scope.catalogue===book.id)!.value
}
function bank(book:Catalogue) {
  return pectaaQuestions(book.id,scope2027(book).medium)
}

describe('edition-backed PECTAA 2027 catalogue',()=>{
  it('validates built-in resources, textbook scope, rights and every original item',()=>{
    expect(pectaaCatalogues.map(book=>book.chapters.length)).toEqual([12,13,21])
    for(const book of pectaaCatalogues) {
      expect(catalogue.parse(book)).toEqual(book)
      const scope=scope2027(book)
      expect(reviewedBook(book,scope.medium)).not.toBeNull()
      const rows=bank(book)
      expect(new Set(rows.map(item=>item.id)).size).toBe(rows.length)
      for(const item of rows) {
        question.parse(item)
        expect(alignedQuestion(book,item)).toBe(true)
        expect(item).toMatchObject({reuse:'original',provenance:'original',medium:scope.medium})
      }
      dataset.parse({schemaVersion:1,catalogue:book,syllabuses:[rules(book)],patterns:pectaaPatterns.filter(entry=>entry.id.includes(book.subject)||entry.value.official?.scope.catalogue===book.id)})
    }
    expect(pectaaQuestions(mathematicsCatalogue.id,'ur')).toEqual([])
    expect(pectaaQuestions(mathematicsCatalogue.id,'bilingual')).toEqual([])
  })

  it('accounts for all 207 exclusion coordinates within the corresponding edition unit and enforces exact references',()=>{
    expect(mathExclusions).toHaveLength(207)
    const book=mathematicsCatalogue,req=request(book,'pectaa-1266-maths-board-em')
    const item=bank(book)[0]
    const exclusions=rules(book).rules.filter(row=>row.effect==='exclude')
    expect(exclusions.map(row=>row.ref)).toEqual(mathExclusions.map(row=>row.ref))
    for(const {ref,printedPages} of mathExclusions) {
      const position=Number(ref.chapter.slice(5))-1
      const range=printedPages!.split('–').map(Number)
      expect(range[0]).toBeGreaterThanOrEqual(mathStarts[position])
      expect(range.at(-1)!).toBeLessThan(mathStarts[position+1])
      expect(knownCoordinate(book,ref)).toBe(true)
      expect(eligibility({...item,refs:[ref]},req,mathematicsSyllabus,book)).toBe('excluded')
    }
  })

  it('requires explicit retained topic evidence for original exercise siblings',()=>{
    const book=mathematicsCatalogue,req=request(book,'pectaa-1266-maths-board-em')
    const source=bank(book).find(item=>item.refs[0].exercise==='ex-3-5')!
    expect(eligibility(source,req,mathematicsSyllabus,book)).toBe('eligible')
    const vague={...source,refs:[{chapter:'unit-3',exercise:'ex-3-5'}]}
    expect(eligibility(vague,req,mathematicsSyllabus,book)).toBe('unverified')
    const blocked={...source,refs:[{chapter:'unit-3',exercise:'ex-3-5',item:'q-8'}]}
    expect(eligibility(blocked,req,mathematicsSyllabus,book)).toBe('excluded')
    const independent={...source,refs:[source.refs[0],{chapter:'unit-3',topic:'inverse-product-challenge'}]}
    expect(eligibility(independent,req,mathematicsSyllabus,book)).toBe('excluded')
  })

  it('generates equivalent 75-mark English medium board sets with required chapter counts and one MCQ key per set',()=>{
    const book=mathematicsCatalogue,req=request(book,'pectaa-1266-maths-board-em')
    const result=generate({...req,sets:3},book,rules(book),bank(book))
    expect(result.total).toBe(75)
    expect(new Set(result.sets.flatMap(set=>set.items.map(item=>item.question.equivalent))).size).toBe(156)
    for(const set of result.sets) {
      expect(set.items).toHaveLength(52)
      expect(answerKey(set)).toHaveLength(15)
      const chapterCounts=(section:number)=>Object.values(Object.groupBy(set.items.filter(item=>item.section===section),item=>item.question.refs[0].chapter))
        .map(rows=>rows!.length)
      expect(chapterCounts(1)).toEqual([2,3,2,2])
      expect(chapterCounts(2)).toEqual([2,3,2,2])
      expect(chapterCounts(3)).toEqual([2,2,3,2])
      for(const item of set.items) expect(eligibility(item.question,req,rules(book),book)).toBe('eligible')
    }
  })

  it('checks every English-medium Mathematics MCQ independently of the authored answer tables',()=>{
    const questions=bank(mathematicsCatalogue).filter(item=>item.type==='mcq'&&!item.id.startsWith('p27-exercise-'))
    expect(questions).toHaveLength(168)
    const drafts=[(n:number)=>n+3,(n:number)=>n,(n:number)=>3*n-2,(n:number)=>5*n+2,
      (n:number)=>3*n+2,(n:number)=>Math.hypot(6*n,8*n),()=>5,
      (n:number)=>2*(n+5),(n:number)=>90+n,(n:number)=>2*n,(n:number)=>(n+(n+3)+(n+6))/3,(n:number)=>n+7]
    const authored=[()=>5-2,(n:number)=>Math.sqrt(n*(n+2)+1)-1,(n:number)=>5*n-4*3,(n:number)=>(-4)**2-n,
      (n:number)=>(n*16-12)/4,(n:number)=>Math.hypot(8*n,15*n),()=>3,
      (n:number)=>Math.hypot(4*n,3*n),(n:number)=>Math.hypot(5*n,12*n),(n:number)=>3*n*2,
      (n:number)=>4*(n+9)-(n+4)-(n+6)-(n+14),(n:number)=>n+6-4]
    for(const item of questions) {
      const unit=Number(item.refs[0].chapter.slice(5))
      let expected:number
      if(item.id.includes('-topic-draft-')) expected=drafts[unit-1](Number(item.equivalent.split('-').at(-1)))
      else if(item.id.startsWith('p27-math-u')) expected=authored[unit-1](Number(item.id.split('-').at(-1)))
      else {
        const [,strand,index]=item.equivalent.split('-').map(Number)
        const n=index+3
        const legacy:Record<number,number>={1:Math.sqrt(n*n),2:n+(n+1),5:4*n-2,
          6:(n+(n+2)+(n+4)+(n+6))/4,8:2*(n+2)}
        expected=legacy[strand]
      }
      const correct=item.options?.[item.answer!][0]
      expect(correct?.format,item.id).toBe('text')
      expect(correct?.format==='text'?Number(correct.text):NaN,item.id).toBeCloseTo(expected,10)
    }
  })

  it('checks the new exercise answer keys and generates a restricted paper for each additional coordinate',()=>{
    const expected:Record<string,string>={
      'ex-1-3':'6 − 8i','ex-1-4':'−'+String(2*3),'ex-2-2':'(0, 15)',
      'ex-2-3':'x² − 5x − 14 = 0','ex-3-1':`3 × ${15/3}`,'ex-3-3':`(${6-2}, ${-3+9})`,
      'ex-3-4':'4 × 3','ex-3-6':'−'+String(2+3),'ex-5-3':'3/x','ex-5-4':'u² − 13u + 36 = 0',
      'ex-9-2':`${12/6}π`,'ex-10-2':'Midpoint of OP',
    }
    const book=mathematicsCatalogue, req=request(book,'pectaa-maths-chapter-review'), rows=bank(book)
    for(const {chapter,exercise} of addedMathCoordinates) {
      const objective=rows.find(item=>item.id===`p27-exercise-${exercise}-objective`)!
      expect(objective.options?.[objective.answer!][0]).toMatchObject({text:expected[exercise]})
      const result=generate({...req,coverage:[{chapter,exercise}]},book,rules(book),rows)
      expect(result.total).toBe(7)
      expect(result.sets[0].items.every(item=>item.question.refs[0].exercise===exercise)).toBe(true)
    }
    const daily=generate({...request(book,'pectaa-mathematics-daily'),coverage:[unitRef(2),unitRef(3)]},book,rules(book),rows)
    expect(daily.total).toBe(25)
    expect(answerKey(daily.sets[0])).toHaveLength(5)
  })

  it('supports restricted exercise selection and retains excluded concepts for later full-book use',()=>{
    const book=mathematicsCatalogue,scope=scope2027(book)
    const req=request(book,'pectaa-maths-chapter-review')
    const exercise={chapter:'unit-8',exercise:'ex-8-1'}
    const result=generate({...req,coverage:[exercise]},book,rules(book),bank(book))
    expect(result.sets[0].items).toHaveLength(3)
    expect(result.sets[0].items.every(item=>item.question.refs[0].exercise===exercise.exercise)).toBe(true)
    const omitted=bank(book).find(item=>item.id==='p27-quadratic-applications-full-book')!
    expect(eligibility(omitted,req,rules(book),book)).toBe('excluded')
    const fullBook={...req,scope:{...scope,session:'2027-28',exam:2028},syllabus:undefined}
    expect(eligibility(omitted,fullBook,null,book)).toBe('eligible')
  })

  it.each([[englishCatalogue,englishExcludedUnits],[urduCatalogue,urduExcludedUnits]] as const)(
    'blocks deleted chapters and requires textbook Urdu shorts in %s',
    (book,deleted)=>{
      const req=request(book,'pectaa-language-chapter-review')
      const rule:Syllabus=rules(book)
      const questions:Question[]=bank(book)
      for(const number of deleted) {
        const rows=questions.filter(item=>item.refs[0].chapter===unitRef(number).chapter)
        expect(rows.length).toBeGreaterThan(0)
        for(const item of rows) expect(eligibility(item,req,rule,book)).toBe('excluded')
      }
      if(book.subject==='urdu') {
        expect(()=>generate(req,book,rule,questions)).toThrow(/short slots/u)
        return
      }
      for(const chapter of book.chapters.filter(chapter=>!chapter.id.startsWith('review-')&&!deleted.includes(chapter.number))) {
        const generated=generate({...req,coverage:[{chapter:chapter.id}]},book,rule,questions)
        expect(generated.total).toBe(8)
        expect(generated.sets[0].items.every(item=>item.question.refs[0].chapter===chapter.id)).toBe(true)
        const second=generate({...req,seed:'second-chapter-paper',coverage:[{chapter:chapter.id}]},book,rule,questions,
          generated.sets[0].items.map(item=>item.question.equivalent))
        expect(second.total).toBe(8)
        expect(second.sets[0].items.every(item=>generated.sets[0].items.every(first=>first.question.equivalent!==item.question.equivalent))).toBe(true)
      }
    },
  )

  it('generates original 75-mark English practice with companion provenance and section choices',()=>{
    const book=englishCatalogue
      const req=request(book,'pectaa-'+book.subject+'-original-practice')
      const result=generate(req,book,rules(book),bank(book))
      expect(result.total).toBe(75)
      expect(result.request.pattern.kind).toBe('custom')
      const set=result.sets[0]
      expect(answerKey(set)).toHaveLength(19)
      expect(set.items.some(item=>item.question.alignment?.edition===book.companions?.[0].id)).toBe(true)
      expect(set.items.every(item=>eligibility(item.question,req,rules(book),book)==='eligible')).toBe(true)
      const followUp=generate({...req,seed:'another-practice-paper'},book,rules(book),bank(book),set.items.map(item=>item.question.equivalent))
      expect(followUp.total).toBe(75)
      expect(new Set([...set.items,...followUp.sets[0].items].map(item=>item.question.equivalent)).size)
        .toBe(set.items.length+followUp.sets[0].items.length)
  })
})
