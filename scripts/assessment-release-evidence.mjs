export async function releaseEvidence() {
  const { pectaaCatalogues, pectaaPatterns, pectaaQuestions, pectaaSyllabuses }=await import('../worker/assessment/pectaa.ts')
  const { originalQuestions, practiceCatalogues }=await import('../worker/assessment/practice.ts')
  const { mathExclusions }=await import('../academic/pectaa-2027/exclusions.ts')
  const { scope2027, mathStarts }=await import('../academic/pectaa-2027/textbooks.ts')
  const { mathematicsDrafts }=await import('../academic/pectaa-2027/math-drafts.ts')
  const { preScreen }=await import('../academic/pectaa-2027/pre-screen.ts')
  const { eligibilityFor }=await import('../shared/assessment/engine.ts')
  const media=['en','ur','bilingual']
  const published=pectaaCatalogues.flatMap(book=>pectaaQuestions(book.id,scope2027(book).medium))
  const indexed=new Set(published.map(item=>item.id))
  const old=practiceCatalogues.flatMap(book=>media.flatMap(medium=>originalQuestions(book.id,medium).map(item=>{
    const target='p27-'+item.id
    const status=indexed.has(target)?'retained':medium!=='en'&&book.subject==='mathematics'?'deferred-medium':
      'practice-only'
    const strand=item.refs[0].chapter
    const precheck=preScreen(item)
    const reason=status==='retained'?'Current-edition concept crosswalk, original text retained':
      status==='deferred-medium'?'English-medium Phase 1; legacy translation practice remains separate':
      precheck.status==='quarantined'?precheck.reason:book.subject==='mathematics'?
        ({'strand-3':'Legacy variation topic lacks a current edition alignment',
          'strand-4':'Partial fraction decomposition does not align to the current algebraic fractions unit',
          'strand-5':'Standalone set operation item has no current edition match',
          'strand-6':'Combined measures need separate topic review or replacement',
          'strand-7':'Retained ratio questions replace bare Pythagorean or real-world angle-of-elevation tasks',
        }[strand]??'No supported textbook coordinate for this legacy item'):
        'General language practice without a verified textbook coordinate'
    return {id:item.id,identity:item.equivalent,subject:book.subject,medium,strand,type:item.type,status,reason,
      ...(status==='retained'?{target}:{})}
  })))
  const drafts=media.flatMap(medium=>mathematicsDrafts(medium).map(item=>{
    const target='p27-'+item.id
    const revision={
      'unit-1:long':'Removed the extension on excluded conjugate properties and verified the retained multiplication topic',
      'unit-7:mcq':'Replaced bare right-triangle arithmetic with a retained trigonometric ratio question',
      'unit-7:long':'Replaced angle-of-elevation questions with retained cosine-rule and triangle area tasks',
      'unit-11:short':'Restricted to median to match the reviewed box-plot topic',
    }[item.refs[0].chapter+':'+item.type]
    const status=medium!=='en'?'deferred-medium':!indexed.has(target)?'practice-only':revision?'revised':'retained'
    return {id:item.id,identity:item.equivalent,medium,chapter:item.refs[0].chapter,type:item.type,status,
      reason:status==='retained'?'Assigned to reviewed English-medium topic':status==='revised'?revision:
        status==='practice-only'?'Original tangent-at-contact construction overlaps the omitted Exercise 10.2 item family':
          'Separate Urdu-medium and bilingual draft production are outside this phase',
      ...(indexed.has(target)?{target}:{})}
  }))
  const statusByGroup=rows=>Object.fromEntries(Object.entries(Object.groupBy(rows,item=>[item.subject??'mathematics',item.medium].join(':'))).map(
    ([key,items])=>[key,Object.fromEntries(Object.entries(Object.groupBy(items,item=>item.status)).map(([state,entries])=>[state,entries.length]))]))
  const chapterCoverage=pectaaCatalogues.map(book=>{
    const scope=scope2027(book)
    const syllabus=pectaaSyllabuses.find(row=>row.value.scope.catalogue===book.id).value
    const pattern=pectaaPatterns.find(row=>row.value.kind==='custom').value
    const request={scope,syllabus:syllabus.id,coverage:book.chapters.map(({id:chapter})=>({chapter})),pattern}
    const evaluate=eligibilityFor(request,syllabus,book)
    function byType(items) {
      return Object.fromEntries(Object.entries(Object.groupBy(items,item=>item.type)).map(([type,entries])=>[type,
        Object.fromEntries(Object.entries(Object.groupBy(entries,evaluate)).map(([status,matched])=>[status,matched.length]))]))
    }
    const counts=book.chapters.map(chapter=>{
      const items=published.filter(item=>item.catalogue===book.id&&item.refs.some(ref=>ref.chapter===chapter.id))
      const exercises=[...new Set(chapter.detail.flatMap(ref=>ref.exercise?[ref.exercise]:[]))].sort()
        .map(exercise=>({exercise,types:byType(items.filter(item=>item.refs.some(ref=>ref.chapter===chapter.id&&ref.exercise===exercise)))}))
      return {chapter:chapter.id,title:chapter.name,items:items.length,types:byType(items),...(exercises.length?{exercises}:{})}
    })
    return {subject:book.subject,medium:scope.medium,total:counts.reduce((sum,row)=>sum+row.items,0),chapters:counts}
  })
  const exclusionLocators=mathExclusions.map(row=>{
    const printed=row.printedPages.split('–').map(Number)
    const unit=Number(row.ref.chapter.slice(5))
    if(printed[0]<mathStarts[unit-1]||printed.at(-1)>=mathStarts[unit]) throw new Error('Exclusion is outside the verified edition unit')
    return {...row,textbookPdfPages:printed.map(page=>page+2)}
  })
  return {schemaVersion:1,scope:{grade:10,session:'2026-27',exam:2027},syllabus:'PECTAA 1266',
    chapterCoverage,legacy:{counts:statusByGroup(old),items:old},drafts:{counts:statusByGroup(drafts),items:drafts},
    exclusionLocators,exportPolicy:{mathematics:'board-pattern-original-en',english:'reviewed-original-lesson-practice',
      urdu:'reviewed-original-lesson-practice',bilingualMathematics:'deferred-translation-review',textbookExcerptsRedistributed:0}}
}
