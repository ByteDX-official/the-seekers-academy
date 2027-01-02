import { matchesObjectiveTopic } from '../../shared/assessment/mcq-topics'
import { checkLanguageQuestions, languageBundle, planLanguageReconciliation } from '../../shared/assessment/language-release'
import type { LanguageHistoryRow } from '../../shared/assessment/language-release'
import { duplicateQuestionIds, questionIdentities } from '../../shared/assessment/question-identity'
import { duplicateCategory } from '../../shared/assessment/categories'
import { compareSource, inSourceRange, sourceNumber } from '../../shared/assessment/source-location'
import { refineVocabulary } from './vocabulary'
import { Hono } from 'hono'
import { z } from 'zod'
import { dateOnly, ids, key } from '../../shared/domain'
import { activeStudents, audit, db, digest, fail, json, now, requireRecent, requireRole, uid } from '../core'
import type { AppContext, Ctx } from '../core'
import { mathematicsTextbookId, textbookMathematics } from '../../shared/assessment/mathematics-locations'
import { mathematicsBankHold, mathematicsContentKey, mathematicsMix, mathematicsSelectionItem, questionPlacements } from '../../shared/assessment/textbook-math'
import { compilePattern } from '../../shared/assessment/pattern-layout'
import { alignedQuestion, knownCoordinate, latestSyllabus, licensedQuestion, patternSourceKind, reviewedBook, reviewedCompanion, reviewedDocument } from '../../shared/assessment/provenance'
import { contains, distinctChapter, eligibilityFor, generate, GenerationError, matchesGroup, prohibitedUrduPrompt, sameScope, urduQuestionAllowed } from '../../shared/assessment/engine'
import { dataset, medium, paperMeta, pattern, question, selection, slug, sourceRange } from '../../shared/assessment/schema'
import type { Catalogue, Pattern, Question, Selection, Syllabus } from '../../shared/assessment/schema'
import type { PaperSnapshot, SavedPaper } from '../../shared/assessment/paper'
import { paperLineSpacings } from '../../shared/assessment/paper'
import { originalQuestions, practiceCatalogues } from './practice'
import { englishCatalogue, scope2027, urduCatalogue } from '../../academic/pectaa-2027/textbooks'
import { defaultPattern } from '../../shared/assessment/practice-pattern'
import { englishPattern, urduPattern } from '../../academic/pectaa-2027/patterns'
import { pectaaCatalogues, pectaaPatterns, pectaaQuestions, pectaaSyllabuses } from './pectaa'

function repeatedCustomCategory(value:Pattern) {
  const repeated=duplicateCategory(value)
  if(!repeated) return undefined
  // Built-in reference practices retain their reviewed objective subgroups.
  const sections=JSON.stringify(value.sections)
  return pectaaPatterns.some(entry=>entry.value.kind==='custom'&&
    JSON.stringify(pattern.parse(entry.value).sections)===sections)?undefined:repeated
}

const institution='academy'
function privateReview(c:Ctx) {
  const {APP_ENV,APP_ORIGIN,PRIVATE_MATH_REVIEW}=c.env
  return APP_ENV==='development'&&PRIVATE_MATH_REVIEW==='true'&&
    /^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/u.test(APP_ORIGIN)&&new URL(c.req.url).origin===APP_ORIGIN
}
const publicBank=" AND json_extract(body,'$.textbookTask.localReview') IS NULL AND json_extract(body,'$.languageSource.localReview') IS NULL"
export const assessment=new Hono<AppContext>()
assessment.use('/assessment/*',async(c,next)=>{requireRole(c,'owner');await next()})
type Resource='catalogue'|'syllabus'|'pattern'
const builtInCatalogues=[...pectaaCatalogues,...practiceCatalogues]
const builtInResources={catalogue:pectaaCatalogues.map(value=>({id:value.id,value})),syllabus:pectaaSyllabuses,pattern:pectaaPatterns}
async function resource<T>(c:Ctx,kind:Resource,id:string) {
  const builtIn=builtInResources[kind].find(item=>item.id===id)
  if(builtIn) return builtIn.value as T
  const row=await db(c).one<{body:string}>('SELECT body FROM assessment_resources WHERE institution=? AND kind=? AND id=? AND active=1',institution,kind,id)
  return row?JSON.parse(row.body) as T:null
}
async function resources<T>(c:Ctx,kind:Resource,limit=100) {
  const rows=await db(c).all<{id:string;body:string}>('SELECT id,body FROM assessment_resources WHERE institution=? AND kind=? AND active=1 ORDER BY id LIMIT ?',institution,kind,limit)
  return rows.map(row=>({id:row.id,value:JSON.parse(row.body) as T}))
}
async function loadCatalogue(c:Ctx,id:string) {
  const result=builtInCatalogues.find(item=>item.id===id)??await resource<Catalogue>(c,'catalogue',id)
  if(!result) return fail(404,'Curriculum unavailable')
  return result
}
const practiceCache=new Map<string,Question[]>()
// Built-in entries are stable within the isolate; freshly parsed imports are weakly held.
const generationCache={signatures:new WeakMap<Question,string>(),alignments:new WeakMap<Catalogue,WeakMap<Question,boolean>>()}
function original(catalogue:string,variant:Question['medium']) {
  if(catalogue===mathematicsTextbookId) return []
  if(!practiceCatalogues.some(item=>item.id===catalogue)) return pectaaQuestions(catalogue,variant)
  const cacheKey=catalogue+':'+variant
  const values=practiceCache.get(cacheKey)??originalQuestions(catalogue,variant)
  practiceCache.set(cacheKey,values)
  return values
}
type QuestionRow={body:string}
function like(value:string) {
  return '%'+value.replace(/[\\%_]/gu,character=>'\\'+character)+'%'
}
const bankQuery=z.object({catalogue:slug,medium,type:slug.optional(),chapter:slug.optional(),
  q:z.string().trim().max(80).default(''),offset:z.coerce.number().int().min(0).max(10000).default(0)})
assessment.get('/assessment/catalogue',async c=>{
  const [classes,subjects,catalogues,patterns,syllabuses]=await Promise.all([
    db(c).all('SELECT id,name FROM classes ORDER BY name LIMIT 150'),
    db(c).all('SELECT id,name,class_id FROM subjects ORDER BY name LIMIT 350'),resources<Catalogue>(c,'catalogue'),
    resources<Pattern>(c,'pattern'),resources<Syllabus>(c,'syllabus'),
  ])
  return c.json({classes,subjects,catalogues:[...builtInCatalogues,...catalogues.map(row=>row.value)],
    patterns:[...pectaaPatterns,...patterns],syllabuses:[...pectaaSyllabuses,...syllabuses],
    references:{english:englishPattern,urdu:urduPattern},languageReconciliation:privateReview(c)})
})
assessment.get('/assessment/questions',async c=>{
  const query=bankQuery.parse(c.req.query())
  const catalogue=await loadCatalogue(c,query.catalogue)
  if(catalogue.status==='reviewed'&&!reviewedBook(catalogue,query.medium)) return fail(422,'This edition does not support the selected medium.')
  const bank=original(query.catalogue,query.medium).filter(q=>(!query.type||q.type===query.type)&&
    (!query.chapter||q.refs.some(ref=>ref.chapter===query.chapter))&&(!query.q||q.body.some(block=>
      block.format==='text'&&block.text.toLowerCase().includes(query.q.toLowerCase()))))
  const ownOffset=Math.max(0,query.offset-bank.length)
  const selected=bank.slice(query.offset,query.offset+31)
  if(selected.length<31) {
    const values=[institution,query.catalogue,query.medium]
    let sql='SELECT body FROM assessment_questions WHERE institution=? AND catalogue=? AND medium=? AND active=1'
    if(query.type){sql+=' AND type=?';values.push(query.type)}
    if(textbookMathematics(catalogue)) {
      sql+=" AND json_extract(body,'$.textbookTask.kind') IS NOT NULL"
    }
    if(!privateReview(c)) sql+=publicBank
    if(query.chapter){sql+=' AND chapter=?';values.push(query.chapter)}
    if(query.q){
      const structured=" OR EXISTS(SELECT 1 FROM json_each(part.value,'$.runs') run WHERE json_extract(run.value,'$.text') LIKE ? ESCAPE '\\')"
      sql+=" AND EXISTS(SELECT 1 FROM json_each(body,'$.body') part WHERE json_extract(part.value,'$.text') LIKE ? ESCAPE '\\'"+structured+')'
      values.push(like(query.q))
      values.push(like(query.q))
    }
    const rows=await db(c).all<QuestionRow>(sql+' ORDER BY id LIMIT ? OFFSET ?',...values,31-selected.length,ownOffset)
    selected.push(...rows.map(row=>JSON.parse(row.body) as Question))
  }
  const questions=selected.slice(0,30)
  return c.json({questions:textbookMathematics(catalogue)?questions.filter(item=>mathematicsSelectionItem(catalogue,item,privateReview(c))):questions,
    next:selected.length>30?query.offset+30:null})
})
function requiresCurrentSyllabus(catalogue:Catalogue,scope:Selection['scope']) {
  return catalogue.status==='reviewed'&&catalogue.grade===10&&scope.session==='2026-27'
}
function currentSyllabusQuery(c:Ctx,scope:Selection['scope']) {
  return db(c).stmt(`SELECT body FROM assessment_resources
    WHERE institution=? AND kind='syllabus' AND active=1 AND json_extract(body,'$.scope.catalogue')=?
    AND json_extract(body,'$.scope.session')=? AND json_extract(body,'$.scope.exam')=?
    AND json_extract(body,'$.scope.medium')=? LIMIT 65`,institution,scope.catalogue,scope.session,scope.exam,scope.medium)
}
async function applicableRequest(c:Ctx,request:Selection,catalogue:Catalogue,loaded?:QuestionRow[]) {
  if(catalogue.status==='reviewed'&&!reviewedBook(catalogue,request.scope.medium)) return fail(422,'This edition does not support the selected medium.')
  if(request.pattern.catalogue&&request.pattern.catalogue!==catalogue.id) return fail(422,'The saved pattern belongs to another curriculum.')
  if(request.fullBookPractice) {
    if(catalogue.status!=='reviewed'||request.pattern.kind!=='custom'||request.syllabus) {
      return fail(422,'Full Book practice requires a reviewed edition and a custom pattern without a smart syllabus.')
    }
    return {request,rules:null}
  }
  if(requiresCurrentSyllabus(catalogue,request.scope)) {
    const {scope}=request
    const rows=loaded??(await currentSyllabusQuery(c,scope).all<QuestionRow>()).results
    const entries=[...pectaaSyllabuses.map(row=>row.value).filter(value=>sameScope(value.scope,scope)),
      ...rows.map(row=>JSON.parse(row.body) as Syllabus)]
    const latest=entries.length<=64?latestSyllabus(catalogue,scope,entries):null
    if(!latest) return fail(422,'A single reviewed current syllabus revision is required for Grade 10 in 2026–27')
    if(request.syllabus&&request.syllabus!==latest.id) return fail(422,'Select the latest applicable syllabus revision')
    return {request:{...request,syllabus:latest.id},rules:latest}
  }
  const rules=request.syllabus?await resource<Syllabus>(c,'syllabus',request.syllabus):null
  if(request.syllabus&&(!rules||!sameScope(request.scope,rules.scope)||
    !reviewedDocument(catalogue,request.scope,rules.authoritySource,rules.document,'syllabus'))) {
    return fail(422,'No reviewed official syllabus applies to this selection.')
  }
  return {request,rules}
}
assessment.post('/assessment/eligibility',async c=>{
  const input=await json(c,selection)
  const repeated=repeatedCustomCategory(input.pattern)
  if(repeated) return fail(422,'This custom category appears more than once: '+repeated)
  const catalogue=await loadCatalogue(c,input.scope.catalogue)
  const {request,rules}=await applicableRequest(c,input,catalogue)
  const bank=await candidates(c,request,catalogue)
  const counts={eligible:0,excluded:0,unverified:0,'not-applicable':0}
  const identity=questionIdentities(bank,generationCache.signatures)
  const evaluate=eligibilityFor(request,rules,catalogue)
  const statuses=['eligible','excluded','unverified','not-applicable'] as const
  const byIdentity=new Map<string,number>()
  const pool=bank.filter(item=>{
    const status=evaluate(item)
    const key=identity(item)
    byIdentity.set(key,Math.min(byIdentity.get(key)??statuses.length,statuses.indexOf(status)))
    return status==='eligible'&&(request.difficulty==='mixed'||item.difficulty===request.difficulty)
  })
  for(const status of byIdentity.values()) counts[statuses[status]]++
  const availability=compilePattern(request.pattern).sections.flatMap((section,index)=>section.map(({group})=>{
    const slots=Array.from({length:group.count},(_,position)=>pool.filter(item=>matchesGroup(item,group,position,request.pattern.kind==='custom')))
    const matching=slots.flat()
    const available=new Set(matching.map(identity)).size
    const emptySlots=slots.filter(items=>!items.length).length
    return {category:group.label??request.pattern.sections[index].title,skills:group.skills,types:group.types,marks:group.marks,needed:group.count,available,emptySlots}
  }))
  let issue:string|undefined
  try {
    if(textbookMathematics(catalogue)&&!pool.length) throw new GenerationError(mathematicsBankHold)
    const planned=textbookMathematics(catalogue)?mathematicsMix(request,catalogue,rules,pool,[]):request
    generate(planned,catalogue,rules,pool,[],generationCache)
  }
  catch(error) {
    if(!(error instanceof GenerationError)) throw error
    issue=error.message
  }
  const shortages=availability.filter(row=>row.available<row.needed||row.emptySlots)
  return c.json({counts,availability,shortages,issue,duplicates:duplicateQuestionIds(bank)})
})

async function validateImport(c:Ctx,input:z.infer<typeof dataset>) {
  const catalogues=new Map<string,Catalogue>()
  const get=async(id:string)=>{
    const cached=catalogues.get(id)
    if(cached) return cached
    const value=await loadCatalogue(c,id)
    catalogues.set(id,value)
    return value
  }
  if(input.catalogue) {
    if(builtInCatalogues.some(value=>value.id===input.catalogue?.id)) fail(409,'Built-in catalogue IDs are reserved')
    if(input.catalogue.status==='reviewed'&&(!input.catalogue.textbooks?.every(book=>reviewedBook(input.catalogue!,book.medium))||
      input.catalogue.companions?.some(book=>!reviewedCompanion(input.catalogue!,book.id,book.medium)))) {
      fail(422,'Each reviewed textbook edition requires matching inspected and checksummed evidence')
    }
    catalogues.set(input.catalogue.id,input.catalogue)
  }
  const unique=(values:string[])=>values.length===new Set(values).size
  if(!unique(input.questions.map(q=>q.id)) || !unique(input.syllabuses.map(q=>q.id)) || !unique(input.patterns.map(q=>q.id))) {
    fail(422,'Duplicate IDs in upload')
  }
  if(input.syllabuses.some(entry=>pectaaSyllabuses.some(value=>value.id===entry.id))||
    input.patterns.some(entry=>pectaaPatterns.some(value=>value.id===entry.id))) fail(409,'Built-in syllabus and pattern IDs are reserved')
  const check=(catalogue:Catalogue,refs:Question['refs'])=>{
    if(refs.some(ref=>!knownCoordinate(catalogue,ref))) fail(422,'Reference uses an unknown curriculum coordinate')
  }
  for(const item of input.questions) {
    const cat=await get(item.catalogue)
    check(cat,item.refs)
    if(item.id.startsWith('private-') || item.id.startsWith('p27-') ||
      practiceCatalogues.some(value=>value.subject+'-'===item.id.slice(0,value.subject.length+1))) {
      fail(422,'Question namespace is reserved')
    }
    if(textbookMathematics(cat)&&!mathematicsSelectionItem(cat,item,privateReview(c))) {
      fail(422,'The current Mathematics edition requires a reviewed textbook coordinate and verified publisher reuse evidence, or a reviewed textbook-based conceptual MCQ.')
    }
    if(!urduQuestionAllowed(item,cat)) fail(422,'Grade 10 Urdu admits textbook exercise short questions and excludes central-idea prompts.')
    if(item.languageSource) {
      if(cat.status!=='reviewed'||cat.grade!==10||!['english','urdu'].includes(cat.subject)||!item.evidence||!alignedQuestion(cat,item)) {
        fail(422,'The language bank requires reviewed edition and source evidence.')
      }
      if(item.languageSource.localReview&&(!privateReview(c)||!cat.sources.some(source=>source.id===item.evidence?.source&&source.sha256))) {
        fail(422,'Private language source review is available only in the authorized local Owner workspace.')
      }
      if(!item.languageSource.localReview&&item.reuse!=='authorized') fail(422,'Language sources require documented publisher permission.')
    }
    if(item.evidence&&!licensedQuestion(cat,item)) fail(422,'Question lacks authorized source evidence')
    if(cat.status==='reviewed'&&item.verification==='reviewed'&&!alignedQuestion(cat,item)) {
      fail(422,'Question requires an edition-specific curriculum review and page reference')
    }
  }
  for(const rule of input.syllabuses) {
    const cat=await get(rule.scope.catalogue)
    check(cat,rule.rules.map(item=>item.ref))
    if(!reviewedDocument(cat,rule.scope,rule.authoritySource,rule.document,'syllabus')) {
      fail(422,'Syllabus requires reviewed authority evidence')
    }
    if(rule.previous) {
      const previous=input.syllabuses.find(item=>item.id===rule.previous)??await resource<Syllabus>(c,'syllabus',rule.previous)
      if(!previous||previous.id===rule.id||!sameScope(previous.scope,rule.scope)) fail(422,'Syllabus revision refers to an incompatible predecessor')
      const seen=new Set([rule.id])
      let ancestor=previous
      while(ancestor) {
        if(seen.has(ancestor.id)) fail(422,'Syllabus revisions cannot contain a cycle')
        seen.add(ancestor.id)
        if(!ancestor.previous) break
        const id=ancestor.previous
        ancestor=input.syllabuses.find(item=>item.id===id)??await resource<Syllabus>(c,'syllabus',id)
        if(seen.size>64||!ancestor) fail(422,'Syllabus revision history is incomplete or exceeds the review limit')
      }
    }
  }
  for(const item of input.patterns) {
    if(item.value.official) {
      const evidence=item.value.official
      const cat=await get(evidence.scope.catalogue)
      for(const section of compilePattern(item.value).sections) for(const {group} of section) {
        check(cat,[...group.chapters.map(chapter=>({chapter})),...(group.slots??[]).flatMap(slot=>slot?.refs??[])])
      }
      const kind=item.value.kind
      if(kind==='custom'||!evidence.revision||!reviewedDocument(cat,evidence.scope,evidence.source,evidence.document,patternSourceKind[kind])) {
        fail(422,'Official pattern requires reviewed authority evidence')
      }
    }
  }
}

const reconciliationInput=z.object({bundle:languageBundle,approval:z.string().length(43).optional()})
assessment.post('/assessment/language-reconciliation',async c=>{
  if(!privateReview(c)) return fail(404,'Local language reconciliation is unavailable.')
  const {bundle,approval}=await json(c,reconciliationInput,4_194_304)
  const catalogue=bundle.index.subject==='english'?englishCatalogue:urduCatalogue
  const scope=scope2027(catalogue)
  const medium=scope.medium==='ur'?'ur':'en'
  let reviewed
  try {reviewed=checkLanguageQuestions(bundle,catalogue.id,medium)}
  catch(error) {return fail(422,(error as Error).message)}
  for(let index=0;index<bundle.questions.length;index+=120) {
    await validateImport(c,dataset.parse({schemaVersion:1,questions:bundle.questions.slice(index,index+120)}))
  }
  const {request,rules}=await applicableRequest(c,selection.parse({scope,coverage:catalogue.chapters.map(({id})=>({chapter:id})),
    pattern:defaultPattern,seed:'language-reconciliation'}),catalogue)
  const eligible=eligibilityFor(request,rules,catalogue)
  if(bundle.questions.some(item=>eligible(item)!=='eligible')) return fail(422,'A prepared question is outside current smart-syllabus eligibility.')

  const database=db(c)
  const localScope="catalogue=? AND medium=? AND json_extract(body,'$.languageSource.localReview')=1"
  const params=[institution,catalogue.id,medium]
  const historySql="SELECT id,revision,active,body FROM assessment_questions WHERE institution=? AND "+localScope+" ORDER BY id,revision"
  const stateSql="SELECT json_group_array(json_array(id,revision,active,body)) FROM ("+historySql+")"
  const snapshot=await database.one<{state:string}>('SELECT ('+stateSql+') AS state',...params)
  const state=snapshot?.state??'[]'
  const history=(JSON.parse(state) as [string,number,number,string][]).map(([id,revision,active,body]):LanguageHistoryRow=>({id,revision,active,body}))
  const plan=planLanguageReconciliation(bundle,history)
  const ids=JSON.stringify(plan.writes.map(row=>row.item.id))
  const collisionSql="SELECT id FROM assessment_questions WHERE institution=? AND id IN (SELECT value FROM json_each(?)) AND NOT ("+
    "catalogue=? AND medium=? AND COALESCE(json_extract(body,'$.languageSource.localReview'),0)=1)"
  const collisionArgs=[institution,ids,catalogue.id,medium]
  const collisions=await database.all<{id:string}>(collisionSql,...collisionArgs)
  const report={...plan.report,conflicts:[...plan.conflicts,...new Set(collisions.map(row=>row.id))],
    effective:reviewed.effective,duplicates:reviewed.duplicates,aliases:bundle.index.aliases}
  const session=c.get('session')
  const reviewKey=await digest(JSON.stringify([session.sessionId,await digest(state),bundle]))
  if(!approval) {
    if(!report.conflicts.length) await audit(c,'preview','language-reconciliation',reviewKey).run()
    return c.json({report,approval:report.conflicts.length?null:reviewKey,applied:false})
  }
  requireRecent(c)
  if(report.conflicts.length||approval!==reviewKey||!await database.one(
    "SELECT 1 FROM audit_logs WHERE actor=? AND action='preview' AND entity='language-reconciliation' AND entity_id=? AND created_at>?",
    session.id,approval,now()-15*60_000)) return fail(409,'The bank or bundle changed. Review a new dry run.')
  const disable=JSON.stringify([...plan.retired.map(row=>row.id),...plan.writes.filter(row=>row.previous).map(row=>row.item.id)])
  const mutations:ReturnType<typeof database.stmt>[]=[]
  let chunk:string[]=[]
  let size=0
  function flush() {
    if(!chunk.length) return
    mutations.push(database.stmt(`INSERT INTO assessment_questions(institution,id,revision,catalogue,medium,type,chapter,body,active)
      SELECT ?,json_extract(value,'$.id'),json_extract(value,'$.revision'),?,?,
        json_extract(value,'$.type'),json_extract(value,'$.refs[0].chapter'),value,1 FROM json_each(?)`,
      institution,catalogue.id,medium,'['+chunk.join(',')+']'))
    chunk=[]
    size=0
  }
  for(const {item} of plan.writes) {
    const body=JSON.stringify(item)
    if(size+body.length>48_000) flush()
    chunk.push(body)
    size+=body.length
  }
  flush()
  try {
    await database.batch([
      database.stmt("INSERT INTO audit_logs VALUES(?,?,CASE WHEN ("+stateSql+
        ")=? AND NOT EXISTS ("+collisionSql+") THEN 'reconcile' END,'assessment',?,?)",
        uid(),session.id,...params,state,...collisionArgs,bundle.index.archiveSha256,now()),
      database.stmt("UPDATE assessment_questions SET active=0 WHERE institution=? AND "+localScope+
        " AND active=1 AND id IN (SELECT value FROM json_each(?))",...params,disable),
      ...mutations,
    ])
  } catch {
    return fail(409,'Reconciliation could not be committed. The atomic batch was rolled back. Review a new dry run.')
  }
  return c.json({report,applied:true})
})

assessment.post('/assessment/import',async c=>{
  const {apply,data}=await json(c,z.object({apply:z.boolean(),data:dataset}))
  await validateImport(c,data)
  const database=db(c)
  const records=[
    ...(data.catalogue?[{kind:'catalogue',id:data.catalogue.id,body:JSON.stringify(data.catalogue)}]:[]),
    ...data.syllabuses.map(value=>({kind:'syllabus',id:value.id,body:JSON.stringify(value)})),
    ...data.patterns.map(entry=>({kind:'pattern',id:entry.id,body:JSON.stringify(entry.value)})),
  ]
  const questions=data.questions.map(value=>({id:value.id,revision:value.revision,catalogue:value.catalogue,medium:value.medium,
    type:value.type,chapter:value.refs[0].chapter,body:JSON.stringify(value)}))
  const recordsJson=JSON.stringify(records)
  const questionJson=JSON.stringify(questions)
  const [existingResources,existingQuestions]=await Promise.all([
    database.all<{id:string;identical:number}>(`SELECT a.id,a.body=json_extract(j.value,'$.body') identical
      FROM json_each(?) j JOIN assessment_resources a ON a.institution=? AND a.kind=json_extract(j.value,'$.kind') AND a.id=json_extract(j.value,'$.id')`,recordsJson,institution),
    database.all<{id:string;identical:number}>(`SELECT a.id,a.revision=json_extract(j.value,'$.revision') AND a.body=json_extract(j.value,'$.body') identical
      FROM json_each(?) j JOIN assessment_questions a ON a.institution=? AND a.id=json_extract(j.value,'$.id')`,questionJson,institution),
  ])
  const conflicts=[...existingResources,...existingQuestions].filter(row=>!row.identical).map(row=>row.id)
  if(apply&&conflicts.length) fail(409,'Import conflicts: '+conflicts.slice(0,10).join(', '))
  const scopes=[...new Set(data.questions.map(item=>JSON.stringify([item.catalogue,item.medium])))].map(value=>JSON.parse(value))
  const related=scopes.length?await database.all<QuestionRow>(
    `SELECT a.body FROM assessment_questions a WHERE a.institution=? AND a.active=1
      AND EXISTS (SELECT 1 FROM json_each(?) j WHERE a.catalogue=json_extract(j.value,'$[0]')
        AND a.medium=json_extract(j.value,'$[1]'))
      ${!privateReview(c)?publicBank:''} ORDER BY a.id LIMIT 1501`,institution,JSON.stringify(scopes)):[]
  const incoming=new Set(data.questions.map(item=>item.id))
  const duplicates=duplicateQuestionIds([...data.questions,...related.slice(0,1500).map(row=>JSON.parse(row.body) as Question)])
    .filter(group=>group.some(id=>incoming.has(id)))
  if(apply) {
    // Only exact re-imports are ignored. A concurrent conflict aborts the complete batch.
    await database.batch([
      database.stmt(`INSERT INTO assessment_resources(institution,kind,id,body)
        SELECT ?,json_extract(value,'$.kind'),json_extract(value,'$.id'),json_extract(value,'$.body') FROM json_each(?) WHERE 1
        ON CONFLICT(institution,kind,id) DO UPDATE SET body=CASE WHEN body=excluded.body THEN body ELSE NULL END`,institution,recordsJson),
      database.stmt(`INSERT INTO assessment_questions
        SELECT ?,json_extract(value,'$.id'),json_extract(value,'$.revision'),json_extract(value,'$.catalogue'),
        json_extract(value,'$.medium'),json_extract(value,'$.type'),json_extract(value,'$.chapter'),json_extract(value,'$.body'),1
        FROM json_each(?) WHERE 1 ON CONFLICT(institution,id,revision) DO UPDATE SET body=CASE WHEN body=excluded.body THEN body ELSE NULL END`,institution,questionJson),
      audit(c,'import','assessment',data.catalogue?.id??'dataset'),
    ])
  }
  return c.json({received:records.length+questions.length,identical:existingResources.length+existingQuestions.length-conflicts.length,conflicts,duplicates,duplicateScanLimited:related.length>1500,applied:apply})
})

const privateInput=question.transform(q=>({...q,provenance:'private' as const,reuse:'private' as const}))
assessment.post('/assessment/private-question',async c=>{
  const request=await json(c,z.object({question:privateInput,previous:z.number().int().positive().optional()}))
  const database=db(c)
  const candidate=request.question
  const catalog=await loadCatalogue(c,candidate.catalogue)
  if(textbookMathematics(catalog)) return fail(422,'Use the reviewed textbook import for this Mathematics edition.')
  if(candidate.languageSource||candidate.textbookTask||!urduQuestionAllowed(candidate,catalog)) {
    return fail(422,'Use the reviewed import for source questions. This content is not eligible as a private question.')
  }
  if(candidate.refs.some(ref=>!catalog.chapters.some(ch=>ch.id===ref.chapter))) fail(422,'Reference uses an unknown chapter')
  const id=request.previous?candidate.id:'private-'+uid()
  const row=request.previous?await database.one<QuestionRow>("SELECT body FROM assessment_questions WHERE institution=? AND id=? AND revision=? AND active=1 AND json_extract(body,'$.provenance')='private'",institution,id,request.previous):null
  if(request.previous&&!row) fail(409,'Question changed or was archived')
  const value:Question={...candidate,id,equivalent:id,revision:(request.previous??0)+1,evidence:undefined}
  await database.batch([
    ...(request.previous?[database.stmt('UPDATE assessment_questions SET active=0 WHERE institution=? AND id=? AND revision=? AND active=1',institution,id,request.previous)]:[]),
    database.stmt('INSERT INTO assessment_questions VALUES(?,?,?,?,?,?,?,?,1)',institution,id,value.revision,value.catalogue,value.medium,value.type,value.refs[0].chapter,JSON.stringify(value)),
    audit(c,'save','assessment_question',id),
  ])
  return c.json({question:value},201)
})
assessment.post('/assessment/private-question/:id/archive',async c=>{
  const id=slug.parse(c.req.param('id'))
  if(!await db(c).one("SELECT 1 FROM assessment_questions WHERE institution=? AND id=? AND active=1 AND json_extract(body,'$.provenance')='private'",institution,id)) {
    fail(404,'Private question unavailable')
  }
  const database=db(c)
  await database.batch([database.stmt("UPDATE assessment_questions SET active=0 WHERE institution=? AND id=? AND json_extract(body,'$.provenance')='private'",institution,id),audit(c,'archive','assessment_question',id)])
  return c.json({ok:true})
})
assessment.post('/assessment/pattern',async c=>{
  const data=await json(c,z.object({value:pattern,id:slug.optional(),original:pattern.optional()}))
  if(data.value.kind!=='custom'||(data.id&&!data.id.startsWith('custom-'))) fail(403,'Only custom patterns can be edited')
  const repeated=duplicateCategory(data.value)
  if(repeated) return fail(422,'This custom category appears more than once: '+repeated)
  const id=data.id??'custom-'+uid()
  const database=db(c)
  if(data.id) {
    if(!data.original) return fail(422,'Reload the original pattern before saving')
    const result=await database.run("UPDATE assessment_resources SET body=? WHERE institution=? AND kind='pattern' AND id=? AND body=? AND active=1",
      JSON.stringify(data.value),institution,id,JSON.stringify(data.original))
    if(!result.meta.changes) fail(409,'Pattern changed or was archived')
  } else await database.run("INSERT INTO assessment_resources(institution,kind,id,body) VALUES(?,'pattern',?,?)",institution,id,JSON.stringify(data.value))
  await audit(c,'save','assessment_pattern',id).run()
  return c.json({id},201)
})
assessment.post('/assessment/pattern/:id/archive',async c=>{
  const id=slug.parse(c.req.param('id'))
  if(!id.startsWith('custom-')) fail(403,'Only custom patterns can be archived')
  await db(c).run("UPDATE assessment_resources SET active=0 WHERE institution=? AND kind='pattern' AND id=?",institution,id)
  await audit(c,'archive','assessment_pattern',id).run()
  return c.json({ok:true})
})

function candidateQuery(c:Ctx,request:Selection) {
  const allowedTypes=[...new Set(compilePattern(request.pattern).sections.flatMap(section=>section.flatMap(({group})=>group.types)))]
  const isMath=request.scope.catalogue===mathematicsTextbookId
  if(isMath&&allowedTypes.some(type=>type==='short'||type==='long')) allowedTypes.push('subjective')
  const chapters=[...new Set(request.coverage.map(ref=>ref.chapter))]
  return db(c).stmt(`SELECT body FROM assessment_questions
    WHERE institution=? AND catalogue=? AND medium=? AND active=1
    AND type IN (SELECT value FROM json_each(?)) AND chapter IN (SELECT value FROM json_each(?))
    ${isMath?"AND json_extract(body,'$.textbookTask.kind') IS NOT NULL":''}
    ${!privateReview(c)?publicBank:''} ORDER BY id LIMIT 1001`,
    institution,request.scope.catalogue,request.scope.medium,JSON.stringify(allowedTypes),JSON.stringify(chapters))
}
function candidatePool(c:Ctx,request:Selection,catalogue:Catalogue,rows:QuestionRow[]) {
  if(rows.length>1000) fail(422,'The selected imported pool exceeds 1,000 candidates. Narrow chapter or question type coverage.')
  const imported=rows.map(row=>JSON.parse(row.body) as Question)
  if(!textbookMathematics(catalogue)) {
    if(catalogue.status==='reviewed'&&['english','urdu'].includes(catalogue.subject)) {
      const academic=imported.filter(item=>item.languageSource).map(refineVocabulary)
      if(request.pattern.kind==='board') return academic.filter(item=>item.languageSource?.kind!=='reading').flatMap(item=>
        catalogue.subject==='english'&&item.type==='writing'&&item.marks===15&&item.skills?.includes('ten-sentences')?
          [item,{...item,marks:8}]:[item])
      if(academic.length) return academic
    }
    const bank=original(request.scope.catalogue,request.scope.medium)
    return imported.length?[...bank,...imported]:bank
  }
  const allowPrivate=privateReview(c)
  return imported.filter(item=>mathematicsSelectionItem(catalogue,item,allowPrivate)).flatMap(item=>{
    const task=item.textbookTask!
    const skill=task.kind==='review-mcq'?'math-review':task.kind==='conceptual-mcq'?'math-conceptual':undefined
    return questionPlacements({...item,
      equivalent:task.kind==='conceptual-mcq'?item.equivalent:mathematicsContentKey(item),
      skills:skill?[...new Set([...(item.skills??[]),skill])]:item.skills,
    })
  })
}
async function candidates(c:Ctx,request:Selection,catalogue:Catalogue) {
  return candidatePool(c,request,catalogue,(await candidateQuery(c,request).all<QuestionRow>()).results)
}
const replacementInput=z.object({paper:key,slot:z.number().int().min(1).max(100),
  ref:z.object({chapter:slug,exercise:slug.optional(),section:slug.optional(),item:slug.optional(),part:slug.optional()}).optional(),
  location:slug.optional(),objectiveTopic:slug.optional(),search:z.string().trim().max(120).optional(),sourceRange:sourceRange.optional(),offset:z.number().int().min(0).max(2000).default(0),
})
assessment.post('/assessment/replacements',async c=>{
  const data=await json(c,replacementInput)
  const {snapshot,state}=await loadPaper(c,data.paper)
  if(state!=='draft'||snapshot.generated.sets.length!==1) return fail(422,'Choose replacements in a single-set draft.')
  const items=snapshot.generated.sets[0].items
  const target=items.find(item=>item.number===data.slot)
  if(!target) return fail(404,'Question slot unavailable')
  const original=snapshot.generated.request
  const catalogue=await loadCatalogue(c,original.scope.catalogue)
  const {request,rules}=await applicableRequest(c,original,catalogue)
  const {group}=compilePattern(request.pattern).sections[target.section][target.group]
  const position=items.filter(item=>item.number<target.number&&item.section===target.section&&item.group===target.group).length
  const pool=await candidates(c,request,catalogue)
  const identity=questionIdentities([...pool,...items.map(item=>item.question)])
  const used=new Set(items.map(item=>identity(item.question)))
  const eligible=eligibilityFor(request,rules,catalogue)
  const reviewCount=items.filter(item=>item.number!==target.number&&item.question.textbookTask?.kind==='review-mcq').length
  const restrictMix=textbookMathematics(catalogue)&&request.pattern.kind==='board'&&target.question.type==='mcq'
  const fitsMix=(item:Question)=>{
    const count=reviewCount+Number(item.textbookTask?.kind==='review-mcq')
    return !restrictMix||count===12||count===13
  }
  const peerChapters=new Set(items.filter(item=>item.number!==target.number&&item.section===target.section&&item.group===target.group)
    .flatMap(item=>distinctChapter(group,item.question)??[]))
  const choices=pool.filter(item=>!used.has(identity(item))&&
    (request.difficulty==='mixed'||item.difficulty===request.difficulty)&&
    !peerChapters.has(distinctChapter(group,item)??'')&&
    matchesGroup(item,group,position,request.pattern.kind==='custom')&&eligible(item)==='eligible'&&fitsMix(item))
  const steps=['chapter','exercise','item','part'] as const
  const locationOf=(ref:Question['refs'][number])=>ref.exercise??ref.section??'conceptual'
  function filters(field:typeof steps[number]) {
    const parents=steps.slice(0,steps.indexOf(field))
    const values=choices.flatMap(item=>item.refs).filter(ref=>
      (!data.location||locationOf(ref)===data.location)&&parents.every(parent=>!data.ref?.[parent]||data.ref[parent]===ref[parent]))
    return [...new Set(values.flatMap(ref=>ref[field]?[ref[field]]:[]))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}))
  }
  const search=data.search?.normalize('NFKC').toLowerCase().replace(/[۰-۹٠-٩]/gu,digit=>String(digit.charCodeAt(0)%16))
  const searchText=(item:Question)=>item.body.flatMap(block=>block.format==='text'?[block.text]:
    block.format==='inline'?block.runs.flatMap(run=>run.format==='text'?[run.text]:[]):
    block.format==='passage'?[block.text,...block.questions.map(part=>part.text)]:[]).join(' ').normalize('NFKC').toLowerCase()
  const seen=new Set<string>()
  const selected=choices.filter(item=>
    (!search||(/^\d+$/u.test(search)?sourceNumber(item)===Number(search):searchText(item).includes(search)))&&
    (!data.objectiveTopic||matchesObjectiveTopic(item,data.objectiveTopic))&&
    (!data.sourceRange||inSourceRange(item,data.sourceRange))&&
    item.refs.some(ref=>(!data.location||locationOf(ref)===data.location)&&(!data.ref||contains(data.ref,ref))))
    .sort((a,b)=>compareSource(catalogue,a,b)||a.id.localeCompare(b.id))
    .filter(item=>{
      const key=identity(item)
      if(seen.has(key)) return false
      seen.add(key)
      return true
    })
  return c.json({questions:selected.slice(data.offset,data.offset+12),total:selected.length,next:selected.length>data.offset+12?data.offset+12:null,
    topics:[...new Set(choices.flatMap(q=>q.refs.flatMap(ref=>ref.topic&&(!data.ref?.chapter||ref.chapter===data.ref.chapter)?
      [ref.topic]:[])))].sort(),
    chapters:filters('chapter'),exercises:filters('exercise'),items:filters('item'),parts:filters('part'),
    locations:[...new Set(choices.flatMap(q=>q.refs.filter(ref=>!data.ref?.chapter||ref.chapter===data.ref.chapter).map(ref=>
      locationOf(ref))))]})
})
const paperRow=(row:{id:string;revision:number;state:'draft'|'final';snapshot:string}):SavedPaper=>({...row,snapshot:JSON.parse(row.snapshot) as PaperSnapshot})
async function loadPaper(c:Ctx,id:string) {
  const row=await db(c).one<Parameters<typeof paperRow>[0]>('SELECT id,revision,state,snapshot FROM assessment_papers WHERE institution=? AND id=?',institution,id)
  if(!row) return fail(404,'Assessment paper unavailable')
  const paper=paperRow(row)
  if((paper.snapshot.privateMathReview||paper.snapshot.privateLanguageReview)&&!privateReview(c)) return fail(404,'Assessment paper unavailable')
  return paper
}
assessment.get('/assessment/papers',async c=>{
  const offset=z.coerce.number().int().min(0).max(10000).parse(c.req.query('offset')??0)
  const rows=await db(c).all(`SELECT id,title,state,revision,updated_at FROM assessment_papers
    WHERE institution=? ${privateReview(c)?'':"AND json_extract(snapshot,'$.privateMathReview') IS NULL AND json_extract(snapshot,'$.privateLanguageReview') IS NULL"}
    ORDER BY updated_at DESC,id LIMIT 31 OFFSET ?`,institution,offset)
  return c.json({papers:rows.slice(0,30),next:rows.length>30?offset+30:null})
})
assessment.get('/assessment/papers/:id',async c=>c.json(await loadPaper(c,key.parse(c.req.param('id')))))
const version=z.object({id:key,revision:z.number().int().positive()})
async function savePaper(c:Ctx,snapshot:PaperSnapshot,previous?:z.infer<typeof version>,final=false) {
  const id=previous?.id??uid(),at=now()
  const data=JSON.stringify(snapshot)
  const local=(snapshot.privateMathReview||snapshot.privateLanguageReview)&&privateReview(c)
  if(new TextEncoder().encode(data).byteLength>(local?1750000:425000)) fail(413,'Paper is too large to save. Reduce the number of questions or sets.')
  const database=db(c),state=final?'final':'draft'
  if(previous) {
    const result=await database.run(`UPDATE assessment_papers SET revision=revision+1,state=?,title=?,catalogue=?,medium=?,snapshot=?,updated_at=?
      WHERE institution=? AND id=? AND revision=? AND state='draft'`,state,snapshot.meta.title,snapshot.generated.catalogue.id,
      snapshot.generated.request.scope.medium,data,at,institution,id,previous.revision)
    if(!result.meta.changes) fail(409,'Draft changed or was finalized. Reopen the current copy.')
    await audit(c,final?'finalize':'save','assessment_paper',id).run()
  } else await database.batch([
    database.stmt('INSERT INTO assessment_papers VALUES(?,?,1,?,?,?,?,?,?)',institution,id,state,snapshot.meta.title,
      snapshot.generated.catalogue.id,snapshot.generated.request.scope.medium,data,at),audit(c,'create','assessment_paper',id),
  ])
  const revision=(previous?.revision??0)+1
  return JSON.stringify({id,revision,state}).slice(0,-1)+',"snapshot":'+data+'}'
}
function savedResponse(c:Ctx,body:string,status:200|201=200) {
  return c.body(body,status,{'Content-Type':'application/json; charset=UTF-8'})
}
const generateInput=z.object({meta:paperMeta,request:selection.omit({pattern:true}).extend({pattern:z.unknown().optional()}),
  patternId:slug.optional(),previous:version.optional(),replacementSlot:z.number().int().min(1).max(100).optional()})
assessment.post('/assessment/generate',async c=>{
  const data=await json(c,generateInput)
  const database=db(c)
  const [cat,storedPattern]=await Promise.all([
    loadCatalogue(c,data.request.scope.catalogue),
    data.patternId?resource<Pattern>(c,'pattern',data.patternId):null,
  ])
  if(data.patternId&&!storedPattern) return fail(404,'Saved pattern unavailable')
  const selectedPattern=storedPattern??pattern.parse(data.request.pattern)
  if(!storedPattern&&selectedPattern.kind!=='custom') return fail(422,'Use a reviewed saved official pattern')
  if(cat.subject==='urdu'&&cat.grade===10&&[data.meta.title,data.meta.instructions,JSON.stringify(selectedPattern)].some(prohibitedUrduPrompt)) {
    return fail(422,'Central-idea prompts are outside Grade 10 Urdu assessment.')
  }
  const input={...data.request,pattern:selectedPattern}
  type Association={className:string;subjectName:string}
  const [rows,previous,recent]=await Promise.all([
    database.batch([
      database.stmt(`SELECT cl.name className,s.name subjectName FROM subjects s JOIN classes cl ON cl.id=s.class_id
        WHERE cl.id=? AND s.id=?`,data.meta.classId,data.meta.subjectId),
      candidateQuery(c,input),
      ...(!input.fullBookPractice&&requiresCurrentSyllabus(cat,input.scope)?[currentSyllabusQuery(c,input.scope)]:[]),
    ]),
    data.previous?loadPaper(c,data.previous.id):undefined,
    input.recent?database.all<{items:string}>(`SELECT (
      SELECT json_group_array(DISTINCT json_extract(item.value,'$.question.equivalent')) FROM json_each(snapshot,'$.generated.sets') s
      JOIN json_each(s.value,'$.items') item
    ) items FROM assessment_papers WHERE institution=? AND catalogue=? AND medium=? AND state='final' ORDER BY updated_at DESC LIMIT ?`,institution,cat.id,input.scope.medium,input.recent):[],
  ])
  const repeated=repeatedCustomCategory(selectedPattern)
  if(repeated&&JSON.stringify(previous?.snapshot.generated.request.pattern.sections)!==JSON.stringify(selectedPattern.sections)) {
    return fail(422,'This custom category appears more than once: '+repeated)
  }
  const association=rows[0].results[0] as Association|undefined
  if(!association) return fail(422,'Select a subject assigned to the Academy class')
  const grade=/^(?:grade|class)[ -]?(\d{1,2})$/iu.exec(data.meta.classId)??/^(?:grade|class)\s+(\d{1,2})$/iu.exec(association.className.trim())
  if(grade&&Number(grade[1])!==cat.grade) fail(422,'The curriculum grade does not match this Academy class')
  const subject=association.subjectName.trim().toLowerCase()
  const knownSubject=/^(?:maths?|mathematics|ریاضی)$/u.test(subject)?'mathematics':
    /^(?:english|انگریزی)$/u.test(subject)?'english':/^(?:urdu|اردو)$/u.test(subject)?'urdu':null
  if(knownSubject&&knownSubject!==cat.subject) fail(422,'The curriculum subject does not match this Academy subject')
  const {request,rules:syllabus}=await applicableRequest(c,input,cat,rows[2]?.results as QuestionRow[]|undefined)
  let bank=candidatePool(c,request,cat,rows[1].results as QuestionRow[])
  if(data.replacementSlot!==undefined) {
    const before=previous?.snapshot.generated.sets
    const target=before?.[0]?.items.find(item=>item.number===data.replacementSlot)
    if(previous?.state!=='draft'||before?.length!==1||!target) return fail(422,'Choose a question in a single-set draft.')
    const identity=questionIdentities([...bank,target.question])
    const current=identity(target.question)
    bank=bank.filter(item=>identity(item)!==current)
  }
  try {
    if(textbookMathematics(cat)&&!bank.length) throw new GenerationError(mathematicsBankHold)
    const recentIds=recent.flatMap(row=>JSON.parse(row.items) as string[])
    const planned=textbookMathematics(cat)?mathematicsMix(request,cat,syllabus,bank,recentIds):request
    const generated={...generate(planned,cat,syllabus,bank,recentIds,generationCache),request}
    const edits:Record<string,string>={}
    if(previous) {
      const before=previous.snapshot.generated.sets[0]
      for(const item of generated.sets[0].items) {
        const old=before?.items.find(value=>value.number===item.number&&value.question.id===item.question.id&&value.question.revision===item.question.revision)
        if(old&&request.locked[item.number]===item.question.id) {
          item.question=old.question
          const edit=previous.snapshot.edits?.['A-'+item.number]
          if(edit) edits['A-'+item.number]=edit
        }
      }
    }
    const privateMath=generated.sets.some(set=>set.items.some(item=>item.question.textbookTask?.localReview))
    const privateLanguage=generated.sets.some(set=>set.items.some(item=>item.question.languageSource?.localReview))
    return savedResponse(c,await savePaper(c,{schemaVersion:1,meta:data.meta,...association,
      ...(privateMath?{privateMathReview:true}:{}),...(privateLanguage?{privateLanguageReview:true}:{}),
      lineSpacing:previous?.snapshot.lineSpacing,
      branding:{name:'The Seeker’s Academy',logoUrl:'/assets/branding/academy-mark.webp'},generated,edits},data.previous),201)
  } catch(error) {
    if(error instanceof GenerationError) return fail(422,error.message)
    throw error
  }
})
assessment.post('/assessment/format',async c=>{
  const data=await json(c,version.extend({lineSpacing:z.literal(paperLineSpacings)}))
  const paper=await loadPaper(c,data.id)
  return savedResponse(c,await savePaper(c,{...paper.snapshot,lineSpacing:data.lineSpacing},data))
})
assessment.post('/assessment/edit',async c=>{
  const data=await json(c,version.extend({title:z.string().trim().min(1).max(120),instructions:z.string().max(1000),
    date:dateOnly.optional(),showStudentFields:z.boolean(),edits:z.record(z.string().regex(/^[ABC]-(?:[1-9]|[1-9][0-9]|100)$/u),z.string().trim().min(1).max(2200))}))
  const paper=await loadPaper(c,data.id)
  if(textbookMathematics(paper.snapshot.generated.catalogue)&&Object.keys(data.edits).length) {
    return fail(422,'Replace textbook questions to preserve their reviewed wording and values.')
  }
  const {catalogue}=paper.snapshot.generated
  if(catalogue.subject==='urdu'&&catalogue.grade===10&&[data.title,data.instructions,...Object.values(data.edits)].some(prohibitedUrduPrompt)) {
    return fail(422,'Central-idea prompts are outside Grade 10 Urdu assessment.')
  }
  for(const slot of Object.keys(data.edits)) {
    const [label,number]=slot.split('-')
    const item=paper.snapshot.generated.sets.find(set=>set.label===label)?.items[Number(number)-1]
    if(!item||item.question.languageSource||item.question.type==='mcq'||item.question.body.length!==1||item.question.body[0].format!=='text') {
      fail(422,'Only standalone subjective text can be privately edited. Replace structured questions instead.')
    }
  }
  if(Object.keys(data.edits).length && (paper.snapshot.generated.request.pattern.kind!=='custom'||paper.snapshot.generated.syllabus)) {
    fail(422,'Use a custom full-syllabus practice draft to edit question text')
  }
  return savedResponse(c,await savePaper(c,{...paper.snapshot,meta:{...paper.snapshot.meta,title:data.title,instructions:data.instructions,
    date:data.date,showStudentFields:data.showStudentFields},edits:data.edits},data))
})
assessment.post('/assessment/finalize',async c=>{
  const data=await json(c,version)
  const paper=await loadPaper(c,data.id)
  return savedResponse(c,await savePaper(c,paper.snapshot,data,true))
})
assessment.post('/assessment/duplicate',async c=>{
  const data=await json(c,z.object({id:key}))
  const paper=await loadPaper(c,data.id)
  return savedResponse(c,await savePaper(c,paper.snapshot),201)
})
assessment.get('/assessment/roster',async c=>{
  const subjectId=key.parse(c.req.query('subject')),day=dateOnly.parse(c.req.query('day'))
  return c.json({students:await db(c).all(`SELECT DISTINCT s.id,u.name FROM students s JOIN users u ON u.id=s.user_id
    JOIN student_enrollments e ON e.student_id=s.id JOIN student_subjects ss ON ss.enrollment_id=e.id
    WHERE ss.subject_id=? AND e.started_on<=? AND (e.ended_on IS NULL OR e.ended_on>?)
    AND s.status='active' AND NOT EXISTS(SELECT 1 FROM student_lifecycle_intervals p WHERE p.student_id=s.id
      AND p.starts_on<=? AND (p.ends_on IS NULL OR p.ends_on>?)) ORDER BY u.name LIMIT 100`,subjectId,day,day,day,day)})
})
assessment.post('/assessment/schedule',async c=>{
  const data=await json(c,z.object({id:key,day:dateOnly,students:ids,reminder:z.boolean().default(false)}))
  const paper=await loadPaper(c,data.id)
  if(paper.state!=='final') fail(422,'Finalize the paper before scheduling')
  const {meta,generated}=paper.snapshot
  await activeStudents(c,data.students,meta.subjectId,data.day)
  const database=db(c),testId=uid()
  await database.batch([
    database.stmt('INSERT INTO physical_tests(id,subject_id,topic,day,total,actor,reminder) VALUES(?,?,?,?,?,?,?)',
      testId,meta.subjectId,meta.title,data.day,generated.total,c.get('session').id,Number(data.reminder)),
    database.stmt(`INSERT INTO test_results(test_id,student_id) SELECT ?,value FROM json_each(?)`,testId,JSON.stringify(data.students)),
    database.stmt('INSERT INTO assessment_test_links VALUES(?,?,?,?)',institution,paper.id,testId,generated.request.pattern.duration),
    audit(c,'create','physical_test',testId),
  ])
  return c.json({id:testId},201)
})
