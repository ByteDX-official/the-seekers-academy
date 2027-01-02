import { describe, expect, it } from 'vitest'
import { eligibility, generate, matchesGroup } from '../shared/assessment/engine'
import { compilePattern } from '../shared/assessment/pattern-layout'
import { dataset, pattern, question } from '../shared/assessment/schema'
import type { Catalogue, Selection, Syllabus } from '../shared/assessment/schema'
import { englishPattern, mathPattern, urduPattern } from '../academic/pectaa-2027/patterns'
import { englishExclusions,mathExclusions,urduExclusions } from '../academic/pectaa-2027/exclusions'
import { draftCatalogue,mathematicsDrafts } from '../academic/pectaa-2027/math-drafts'
import { preScreen } from '../academic/pectaa-2027/pre-screen'
import { originalQuestions, practiceCatalogues } from '../worker/assessment/practice'

const media=['en','ur','bilingual'] as const
function request(medium:Selection['scope']['medium']):Selection {
  return {scope:{catalogue:draftCatalogue.id,session:'2026-27',exam:2027,medium},pattern:mathPattern,
    coverage:draftCatalogue.chapters.map(({id})=>({chapter:id})),difficulty:'mixed',
    seed:'academic-review-fixture',recent:0,sets:1,locked:{},exclude:[]}
}

describe('PECTAA notice 1266 documentary staging',()=>{
  it('retains the exact revised Mathematics quotas, two-part choices and 75 attempted marks',()=>{
    for(const source of [mathPattern,englishPattern,urduPattern]) {
      expect(pattern.safeParse(source).success).toBe(true)
      expect(compilePattern(source).total).toBe(75)
    }
    const layout=compilePattern(mathPattern)
    expect(layout.displayed).toBe(52)
    expect(layout.sections.slice(1,4).map(section=>section[0].group.slots?.map(slot=>slot?.refs?.[0].chapter)))
      .toEqual([[1,1,2,2,2,3,3,4,4],[5,5,6,6,6,7,7,8,8],[9,9,10,10,11,11,11,12,12]]
        .map(group=>group.map(number=>'unit-'+number)))
    expect(layout.sections[5][0].group.slots?.[1]?.refs?.map(ref=>ref.chapter)).toEqual(['unit-8','unit-11'])
    expect(layout.sections[5][1].group.slots?.[1]?.refs?.map(ref=>ref.chapter)).toEqual(['unit-9','unit-12'])
  })

  it('preserves complete-exercise, item and subpart distinctions and separates source subjects',()=>{
    const refs=mathExclusions.map(item=>item.ref)
    expect(refs).toContainEqual({chapter:'unit-2',exercise:'ex-2-5'})
    expect(refs).toContainEqual({chapter:'unit-11',exercise:'ex-11-2',item:'q-13',part:'part-2'})
    expect(refs).not.toContainEqual({chapter:'unit-11',exercise:'ex-11-2',item:'q-13'})
    expect(refs).not.toContainEqual({chapter:'unit-11',exercise:'ex-11-2',item:'q-13',part:'part-1'})
    expect(new Set(refs.map(ref=>ref.chapter)).size).toBe(12)
    expect(englishExclusions.map(row=>row.unit)).toEqual([4,7,10])
    expect(urduExclusions.filter(row=>row.category==='prose')).toHaveLength(4)
    expect(urduExclusions).toHaveLength(6)
  })

  it('fails closed at a documentary exercise boundary in an isolated edition fixture',()=>{
    const chapter='unit-11'
    const exercise='ex-11-2'
    const item='q-13'
    const allowed={chapter,exercise,item,part:'part-1'}
    const excluded={chapter,exercise,item,part:'part-2'}
    const catalogue:Catalogue={...draftCatalogue,id:'fictional-1266-edition',status:'reviewed',curriculumVersion:'test-curriculum',
      textbooks:[{id:'test-edition',medium:'en',source:'test-book'}],
      sources:[{id:'test-book',title:'Fictional test book',authority:'Test fixture',pages:'1–2',retrieved:'2026-01-01',
        revision:'test',verification:'reviewed',reuse:'metadata-only',sha256:'e'.repeat(64),
        academic:{kind:'textbook',edition:'test-edition',jurisdiction:draftCatalogue.jurisdiction,grade:10,
          subject:'mathematics',medium:'en',deliveredBy:'private-attachment'}}],
      chapters:draftCatalogue.chapters.map(entry=>entry.id===chapter?{...entry,detail:[allowed,excluded]}:entry),
    }
    const selection={...request('en'),scope:{...request('en').scope,catalogue:catalogue.id},syllabus:'test-rules'}
    const rules:Syllabus={id:'test-rules',scope:selection.scope,authoritySource:'test-notice',revision:'test',rules:[
      {effect:'include',ref:{chapter}},
      ...mathExclusions.filter(({ref})=>ref.chapter===chapter&&ref.exercise===exercise)
        .map(({ref})=>({effect:'exclude' as const,ref})),
    ]}
    const candidate=question.parse({...mathematicsDrafts('en')[0],catalogue:catalogue.id,verification:'reviewed',
      alignment:{curriculumVersion:'test-curriculum',edition:'test-edition',textbook:'test-book',pages:'1',reviewed:'2026-01-01'}})
    expect(eligibility({...candidate,refs:[allowed]},selection,rules,catalogue)).toBe('eligible')
    expect(eligibility({...candidate,refs:[excluded]},selection,rules,catalogue)).toBe('excluded')
    expect(eligibility({...candidate,refs:[allowed,excluded]},selection,rules,catalogue)).toBe('excluded')
    expect(eligibility({...candidate,refs:[{chapter,exercise,item}]},selection,rules,catalogue)).toBe('unverified')
    const full={...rules,rules:[rules.rules[0],...mathExclusions.map(({ref})=>({effect:'exclude' as const,ref}))]}
    expect(eligibility({...candidate,refs:[allowed]},selection,full,catalogue)).toBe('unverified')
  })

  it('uses separate objective skills without confusing skill categories with MCQ answer types',()=>{
    const [,spelling,meaning]=englishPattern.sections[0].groups
    const q=mathematicsDrafts('en')[0]
    const dictionary={...q,refs:[{chapter:'unit-1'}],skills:['meaning']}
    expect(matchesGroup(dictionary,spelling,0)).toBe(false)
    expect(matchesGroup({...dictionary,skills:['spelling']},spelling,0)).toBe(true)
    expect(matchesGroup(dictionary,meaning,0)).toBe(true)
    expect(matchesGroup(dictionary,meaning,4)).toBe(false)
  })

  it('pre-screens every baseline variant without assigning official eligibility',()=>{
    const baseline=practiceCatalogues.flatMap(cat=>media.flatMap(medium=>originalQuestions(cat.id,medium)))
    expect(baseline).toHaveLength(1296)
    const excluded=baseline.filter(item=>preScreen(item).status==='quarantined')
    expect(excluded).toHaveLength(144)
    expect(new Set(excluded.map(q=>q.equivalent)).size).toBe(120)
    expect(baseline.filter(item=>preScreen(item).status==='pending')).toHaveLength(1152)
  })

  it('keeps all 432 new topic drafts outside generation and checks independent calculations',()=>{
    const expected=(unit:number,n:number)=>[
      n+3,n,3*n-2,5*n+2,3*n+2,Math.hypot(6*n,8*n),
      Math.hypot(5*n,12*n),2*(n+5),90+n,4*n/2,(n+n+3+n+6)/3,n+7,
    ][unit-1]
    const baseline=mathematicsDrafts('en')
    const urdu=mathematicsDrafts('ur')
    for(const medium of media) {
      const batch=mathematicsDrafts(medium)
      expect(batch).toHaveLength(144)
      expect(batch.every(row=>question.safeParse(row).success)).toBe(true)
      expect(batch.map(q=>q.equivalent)).toEqual(baseline.map(q=>q.equivalent))
      if(medium==='bilingual') expect(batch.map(q=>q.body.slice(0,2))).toEqual(
        baseline.map((item,index)=>[item.body[0],urdu[index].body[0]]),
      )
      for(const item of batch.filter(q=>q.type==='mcq')){
        const [, , chapter, , n]=item.equivalent.split('-')
        const value=item.options?.[item.answer??-1]?.[0]
        expect(value).toMatchObject({format:'text',text:String(expected(Number(chapter),Number(n)))})
        if(chapter==='2') expect(item.body.filter(block=>block.format==='text').every(
          block=>block.lang==='en'?block.text.includes('greater root'):block.text.includes('بڑا جذر'),
        )).toBe(true)
      }
      expect(()=>generate(request(medium),draftCatalogue,null,batch)).toThrow(/cannot fill/u)
      const fixture=batch.map(item=>({...item,verification:'reviewed' as const}))
      const sample=generate(request(medium),draftCatalogue,null,fixture)
      expect(sample.total).toBe(75)
      expect(sample.sets[0].items).toHaveLength(52)
      expect(dataset.safeParse({schemaVersion:1,catalogue:draftCatalogue,questions:fixture.slice(0,72)}).success).toBe(true)
    }
  })
})
