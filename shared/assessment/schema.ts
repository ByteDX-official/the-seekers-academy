import { z } from 'zod'

export const slug=z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/u)
export const subject=z.enum(['mathematics','english','urdu'])
export const medium=z.enum(['en','ur','bilingual'])
export const difficulty=z.enum(['easy','medium','hard'])
const plain=(size:number)=>z.string().trim().min(1).max(size)
const day=z.iso.date()
export const math=z.object({
  kind:z.enum(['fraction','root','power','matrix']),
  rows:z.array(z.array(plain(80)).min(1).max(5)).min(1).max(5),
  equals:plain(80).optional(),
}).refine(value=>value.kind==='matrix' ? value.rows.every(row=>row.length===value.rows[0].length)
  : value.rows.length===1 && value.rows[0].length===(value.kind==='root'?1:2),'Invalid expression dimensions')
export const block=z.discriminatedUnion('format',[
  z.object({format:z.literal('text'),text:plain(2200),lang:z.enum(['en','ur']).default('en')}),
  z.object({format:z.literal('math'),expression:math}),
  z.object({format:z.literal('diagram'),alt:plain(160),lines:z.array(z.tuple([
    z.number().min(0).max(100),z.number().min(0).max(100),z.number().min(0).max(100),z.number().min(0).max(100),
  ])).min(1).max(24)}),
])
const blocks=z.array(block).min(1).max(10)
export const coordinate=z.object({
  chapter:slug,section:slug.optional(),topic:slug.optional(),subtopic:slug.optional(),
  exercise:slug.optional(),item:slug.optional(),part:slug.optional(),
})
export const source=z.object({
  id:slug,title:plain(180),authority:plain(150),url:z.url({protocol:/^https$/u}).refine(value=>{const url=new URL(value);return !url.username&&!url.password},'Source URL cannot contain credentials'),published:day.optional(),
  retrieved:day,revision:plain(100),pages:plain(150),sha256:z.string().regex(/^[a-f0-9]{64}$/u).optional(),
  verification:z.enum(['reviewed','unverified']),reuse:z.enum(['authorized','metadata-only','unknown']),
})
export const catalogue=z.object({
  id:slug,subject:slug,grade:z.number().int().min(1).max(13),jurisdiction:plain(120),edition:plain(120),
  chapters:z.array(z.object({id:slug,number:z.number().int().positive(),name:plain(140),detail:z.array(coordinate).max(120).default([])})).min(1).max(64),
  sources:z.array(source).max(30),status:z.enum(['practice','reviewed']),
}).superRefine((data,ctx)=>{
  const unique=(values:string[])=>values.length===new Set(values).size
  if(!unique(data.chapters.map(item=>item.id)) || !unique(data.sources.map(item=>item.id))) ctx.addIssue({code:'custom',message:'Duplicate chapter or source ID'})
  if(data.status==='reviewed'&&!data.sources.some(item=>item.verification==='reviewed')) ctx.addIssue({code:'custom',message:'Reviewed catalogues require inspected evidence'})
  for(const chapter of data.chapters) if(chapter.detail.some(ref=>ref.chapter!==chapter.id)) ctx.addIssue({code:'custom',message:'Chapter references must stay within their chapter'})
})
export const question=z.object({
  id:slug,catalogue:slug,revision:z.number().int().positive().max(10000),equivalent:slug,
  type:slug,medium,refs:z.array(coordinate).min(1).max(12), difficulty,marks:z.number().int().min(1).max(100),
  body:blocks,options:z.array(blocks).min(2).max(5).optional(),answer:z.number().int().min(0).max(4).optional(),
  provenance:z.enum(['original','textbook','model','mock','official','private']),
  evidence:z.object({source:slug,page:plain(80)}).optional(),
  verification:z.enum(['reviewed','unverified']),reuse:z.enum(['original','authorized','private','unknown']),
}).superRefine((item,ctx)=>{
  if(item.type==='mcq' ? (!item.options || item.answer===undefined || item.answer>=item.options.length ||
    new Set(item.options.map(option=>JSON.stringify(option))).size!==item.options.length) : (item.options || item.answer!==undefined)) {
    ctx.addIssue({code:'custom',message:'Check the MCQ options and correct answer'})
  }
  if(['textbook','model','mock','official'].includes(item.provenance) && (!item.evidence || item.reuse!=='authorized')) {
    ctx.addIssue({code:'custom',message:'Source questions require permission and a page reference'})
  }
  if(item.provenance==='original' && item.reuse!=='original' || item.provenance==='private' && item.reuse!=='private') {
    ctx.addIssue({code:'custom',message:'Reuse classification must match provenance'})
  }
})
export const applicability=z.object({
  catalogue:slug,session:z.string().regex(/^\d{4}-\d{2}$/u),exam:z.number().int().min(2000).max(2100),medium,
}).refine(value=>value.exam===Number(value.session.slice(0,4))+1 && value.session.slice(5)===String(value.exam).slice(2),'Session and exam year disagree')
export const syllabus=z.object({
  id:slug,scope:applicability,revision:plain(80),authoritySource:slug,previous:slug.optional(),
  rules:z.array(z.object({ref:coordinate,type:slug.optional(),effect:z.enum(['include','exclude'])})).min(1).max(800),
})
const group=z.object({
  count:z.number().int().min(1).max(40),attempt:z.number().int().min(1).max(40),
  marks:z.number().int().min(1).max(100),types:z.array(slug).min(1).max(12),chapters:z.array(slug).max(30).default([]),
}).refine(value=>value.attempt<=value.count,'Required attempts cannot exceed displayed questions')
export const pattern=z.object({
  title:plain(100),duration:z.number().int().min(5).max(300),
  kind:z.enum(['custom','board','model','mock']),official:z.object({source:slug,scope:applicability}).optional(),
  sections:z.array(z.object({title:plain(100),instructions:z.string().max(500),groups:z.array(group).min(1).max(10)})).min(1).max(12),
}).superRefine((value,ctx)=>{
  const groups=value.sections.flatMap(item=>item.groups)
  if(groups.reduce((total,item)=>total+item.count,0)>100 || groups.reduce((total,item)=>total+item.attempt*item.marks,0)>2000) {
    ctx.addIssue({code:'custom',message:'Paper exceeds question or mark limit'})
  }
  if((value.kind==='custom')===Boolean(value.official)) ctx.addIssue({code:'custom',message:'Official patterns require source and applicability'})
})
export const dataset=z.object({
  schemaVersion:z.literal(1),catalogue:catalogue.optional(),questions:z.array(question).max(120).default([]),
  syllabuses:z.array(syllabus).max(8).default([]),patterns:z.array(z.object({id:slug,value:pattern})).max(8).default([]),
})
export const selection=z.object({
  scope:applicability,syllabus:slug.optional(),coverage:z.array(coordinate).min(1).max(64),
  pattern, difficulty:z.union([difficulty,z.literal('mixed')]).default('mixed'),
  seed:z.string().min(1).max(80),recent:z.number().int().min(0).max(10).default(0),
  sets:z.number().int().min(1).max(3).default(1),
  locked:z.record(z.string().regex(/^(?:[1-9]|[1-9][0-9]|100)$/u),slug).default({}),
  exclude:z.array(slug).max(100).default([]),
})
export const paperMeta=z.object({
  title:plain(120),classId:plain(80),subjectId:plain(80),date:day.optional(),
  instructions:z.string().max(1000).default(''),showStudentFields:z.boolean().default(true),
})
export type Coordinate=z.infer<typeof coordinate>
export type Source=z.infer<typeof source>
export type Catalogue=z.infer<typeof catalogue>
export type Question=z.infer<typeof question>
export type Pattern=z.infer<typeof pattern>
export type Syllabus=z.infer<typeof syllabus>
export type Selection=z.infer<typeof selection>
export type Block=z.infer<typeof block>
export type PaperMeta=z.infer<typeof paperMeta>

export interface InstitutionContext { readonly institutionId:string }
export interface Branding { name:string; logoUrl?:string }
export interface AssessmentRepository {
  catalogue(context:InstitutionContext,id:string):Promise<Catalogue|null>
  candidates(context:InstitutionContext,request:Selection):Promise<Question[]>
}
