import { z } from 'zod'
import { math } from './notation'
export { math } from './notation'
import { maximumPaperSections } from './categories'
import { compilePattern } from './pattern-layout'

export const slug=z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/u)
export const subject=z.enum(['mathematics','english','urdu'])
export const medium=z.enum(['en','ur','bilingual'])
export const difficulty=z.enum(['easy','medium','hard'])
const plain=(size:number)=>z.string().trim().min(1).max(size)
const day=z.iso.date()
const position=z.number().min(0).max(100)
const textbookPage=z.number().int().min(3).max(213)
const sourcePages=z.array(textbookPage).min(1).max(8)
const language=z.enum(['en','ur'])
function diagramPng(value:string) {
  if(value.length%4!==0) return false
  const bytes=atob(value)
  let offset=8, data=false
  const metadata=new Set(['PLTE','tRNS','sRGB','pHYs','gAMA','cHRM','sBIT','bKGD'])
  while(offset+12<=bytes.length) {
    const [a,b,c,d]=[0,1,2,3].map(index=>bytes.charCodeAt(offset+index))
    const length=((a*256+b)*256+c)*256+d
    const kind=bytes.slice(offset+4,offset+8)
    const next=offset+12+length
    if(next>bytes.length) return false
    if(offset===8) {
      if(kind!=='IHDR'||length!==13) return false
    } else if(kind==='IEND') return data&&!length&&next===bytes.length
    else if(kind==='IDAT') data ||= length>0
    else if(data||!metadata.has(kind)||length>768) return false
    offset=next
  }
  return false
}
export const block=z.discriminatedUnion('format',[
  z.object({format:z.literal('text'),text:plain(2200),lang:language.default('en')}),
  z.object({format:z.literal('math'),expression:math}),
  z.object({format:z.literal('inline'),lang:language.optional(),runs:z.array(z.discriminatedUnion('format',[
    z.object({format:z.literal('text'),text:z.string().min(1).max(2200),underline:z.literal(true).optional(),bold:z.literal(true).optional()}),
    z.object({format:z.literal('math'),expression:math}),
  ])).min(1).max(48)}),
  z.object({format:z.literal('passage'),text:plain(5000),lang:language,
    questions:z.array(z.object({id:plain(80),text:plain(450)})).length(5)
      .refine(rows=>new Set(rows.map(row=>row.id)).size===rows.length,'Passage questions must have distinct source IDs')}),
  z.object({format:z.literal('table'),rows:z.array(z.array(plain(72)).min(2).max(12)).min(2).max(14)})
    .refine(({rows})=>rows.every(row=>row.length===rows[0].length),'Source table rows require equal columns'),
  z.object({format:z.literal('source-crop'),alt:plain(160),page:textbookPage,role:z.literal('diagram').optional(),
    width:z.number().int().min(2).max(1800),height:z.number().int().min(2).max(1800),
    png:z.string().max(65000).regex(/^iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/u)}).superRefine((value,ctx)=>{
    const head=value.png.slice(0,32)
    const start=value.png.length%4===0&&/^[A-Za-z0-9+/]{32}$/u.test(head)?atob(head):''
    const size=(offset:number)=>[0,1,2,3].reduce((result,index)=>result*256+start.charCodeAt(offset+index),0)
    if(start.slice(12,16)!=='IHDR'||size(16)!==value.width||size(20)!==value.height) {
      ctx.addIssue({code:'custom',message:'Source crop PNG dimensions do not match the reviewed fragment'})
    }
  }),
  z.object({format:z.literal('diagram'),alt:plain(160),
    lines:z.array(z.tuple([position,position,position,position])).max(24).default([]),
    circles:z.array(z.object({x:position,y:position,r:position.positive()}).refine(
      ({x,y,r})=>x-r>=0&&y-r>=0&&x+r<=100&&y+r<=100,'Keep circles within the diagram area',
    )).max(12).optional(),
    labels:z.array(z.object({x:position,y:position,text:plain(16)})).max(16).optional(),
  }).refine(value=>Boolean(value.lines.length||value.circles?.length),'A diagram needs at least one shape'),
])
const blocks=z.array(block).min(1).max(10)
export const coordinate=z.object({
  chapter:slug,section:slug.optional(),topic:slug.optional(),subtopic:slug.optional(),
  exercise:slug.optional(),item:slug.optional(),part:slug.optional(),
})
const session=z.string().regex(/^\d{4}-\d{2}$/u)
const exam=z.number().int().min(2000).max(2100)
const validSession=(value:{session:string;exam:number})=>value.exam===Number(value.session.slice(0,4))+1 && value.session.slice(5)===String(value.exam).slice(2)
const sha256=z.string().regex(/^[a-f0-9]{64}$/u)
export const sourceKind=z.enum(['textbook','syllabus','pairing','model','mock','sample','marking','transition'])
export const source=z.object({
  id:slug,title:plain(180),authority:plain(150),
  url:z.url({protocol:/^https$/u}).refine(value=>{const url=new URL(value);return !url.username&&!url.password},'Source URL cannot contain credentials').optional(),
  published:day.optional(),retrieved:day,revision:plain(100),pages:plain(150),sha256:sha256.optional(),
  verification:z.enum(['reviewed','unverified']),reuse:z.enum(['authorized','metadata-only','unknown']),
  permissionReference:plain(180).optional(),
  academic:z.object({
    kind:sourceKind,jurisdiction:plain(120),grade:z.number().int().min(1).max(13),subject:slug,medium,
    edition:slug,session:session.optional(),exam:exam.optional(),
    deliveredBy:z.enum(['official-download','private-attachment','private-repository']),
  }).refine(value=>value.session===undefined&&value.exam===undefined||Boolean(value.session&&value.exam&&validSession({session:value.session,exam:value.exam})),
    'Publication scope requires a consistent session and exam year').optional(),
}).superRefine((value,ctx)=>{
  if(value.academic?.deliveredBy==='official-download'&&!value.url) ctx.addIssue({code:'custom',message:'Official download requires a source URL'})
  if(value.academic&&value.verification==='reviewed'&&(!value.sha256||(value.reuse==='authorized'&&!value.permissionReference))) {
    ctx.addIssue({code:'custom',message:'Reviewed files require a checksum and documented permission for reuse'})
  }
})
const textbook=z.object({id:slug,medium,source:slug})
export const catalogue=z.object({
  id:slug,subject:slug,grade:z.number().int().min(1).max(13),jurisdiction:plain(120),edition:plain(120),curriculumVersion:slug.optional(),textbooks:z.array(textbook).min(1).max(3).optional(),
  companions:z.array(textbook).max(6).optional(),
  chapters:z.array(z.object({id:slug,number:z.number().int().positive(),name:plain(140),detail:z.array(coordinate).max(120).default([])})).min(1).max(64),
  sources:z.array(source).max(30),status:z.enum(['practice','reviewed']),
}).superRefine((data,ctx)=>{
  const unique=(values:string[])=>values.length===new Set(values).size
  if(!unique(data.chapters.map(item=>item.id)) || !unique(data.sources.map(item=>item.id))) ctx.addIssue({code:'custom',message:'Duplicate chapter or source ID'})
  if(data.status==='reviewed'&&(!data.curriculumVersion||!data.textbooks||
    !unique(data.textbooks.map(item=>item.medium)))) ctx.addIssue({code:'custom',message:'Reviewed catalogues require a curriculum version and separate medium-specific textbook editions'})
  if(!unique([...(data.textbooks??[]),...(data.companions??[])].map(item=>item.id))) ctx.addIssue({code:'custom',message:'Duplicate textbook or companion edition'})
  for(const chapter of data.chapters) if(chapter.detail.some(ref=>ref.chapter!==chapter.id)) ctx.addIssue({code:'custom',message:'Chapter references must stay within their chapter'})
})
export const question=z.object({
  id:slug,catalogue:slug,revision:z.number().int().positive().max(10000),equivalent:slug,
  type:slug,skills:z.array(slug).min(1).max(12).optional(),medium,refs:z.array(coordinate).min(1).max(12), difficulty,marks:z.number().int().min(1).max(100),
  body:blocks,options:z.array(blocks).min(2).max(5).optional(),answer:z.number().int().min(0).max(4).optional(),
  provenance:z.enum(['original','textbook','model','mock','sample','official','private']),
  evidence:z.object({source:slug,page:plain(80),document:source.optional()}).optional(),
  alignment:z.object({curriculumVersion:slug,edition:slug,textbook:slug,pages:plain(120),reviewed:day}).optional(),
  verification:z.enum(['reviewed','unverified']),reuse:z.enum(['original','authorized','private','unknown']),
  languageSource:z.object({id:plain(80),kind:z.enum(['textbook','exercise','adapted','official','reading']),
    localReview:z.literal(true).optional(),
    locator:z.object({number:z.number().int().min(1).max(9999),exercise:slug.optional()}).optional(),
  }).optional(),
  textbookTask:z.object({
    kind:z.enum(['example','exercise','review-subjective','review-mcq','conceptual-mcq']),
    assessment:z.enum(['problem','theory']).optional(),
    placements:z.array(z.object({type:z.enum(['short','long']),marks:z.number().int().min(1).max(20)})).min(1).max(8).optional(),
    sourcePages:sourcePages.optional(),
    localReview:z.object({printedOptions:z.literal(true).optional(),sourcePages:sourcePages.optional()}).optional(),
  }).optional(),
}).superRefine((item,ctx)=>{
  const local=item.textbookTask?.localReview
  const printedOptions=local?.printedOptions===true
  const crops=item.body.filter(block=>block.format==='source-crop')
  const pages=local?.sourcePages
  const licensedPages=item.textbookTask?.sourcePages
  if((pages?printedOptions||crops.some(crop=>crop.role!=='diagram'||!pages.includes(crop.page)):
    local?!crops.length:crops.some(crop=>crop.role!=='diagram'||!licensedPages?.includes(crop.page)||!diagramPng(crop.png)))||
    (licensedPages&&(local||item.provenance!=='textbook'||item.reuse!=='authorized'||!item.evidence?.document))||
    item.options?.some(option=>option.some(block=>block.format==='source-crop'||block.format==='passage'))||
    (local&&(item.catalogue!=='pectaa-mathematics-10-em-ncp23'||item.medium!=='en'||item.provenance!=='textbook'||item.reuse!=='private'))) {
    ctx.addIssue({code:'custom',message:'Textbook images require reviewed source pages and approved diagrams'})
  }
  const languageReview=item.languageSource?.localReview
  if(languageReview&&(item.reuse!=='private'||!item.evidence||item.evidence.document||!['textbook','model','mock'].includes(item.provenance))) {
    ctx.addIssue({code:'custom',message:'Local language review requires private source evidence'})
  }
  if(item.body.some(block=>block.format==='passage')&&(item.type!=='comprehension'||item.body.length!==1||item.marks!==10)) {
    ctx.addIssue({code:'custom',message:'A linked passage must remain one ten-mark comprehension question'})
  }
  if(item.textbookTask) {
    const objective=['review-mcq','conceptual-mcq'].includes(item.textbookTask.kind)
    const placements=item.textbookTask.placements??[]
    if(objective?(item.type!=='mcq'||item.marks!==1||(!printedOptions&&item.options?.length!==4)||placements.length>0):
      (item.type!=='subjective'||!placements.length||new Set(placements.map(p=>p.type+':'+p.marks)).size!==placements.length)) {
      ctx.addIssue({code:'custom',message:'Textbook tasks need four MCQ options or reviewed short/long mark placements'})
    }
  }
  if(item.type==='mcq' ? (item.answer===undefined||(printedOptions?Boolean(item.options)||item.answer>=4:
    !item.options||item.answer>=item.options.length||new Set(item.options.map(option=>JSON.stringify(option))).size!==item.options.length)):
    (item.options||item.answer!==undefined||printedOptions)) {
    ctx.addIssue({code:'custom',message:'Check the MCQ options and correct answer'})
  }
  if(['textbook','model','mock','sample','official'].includes(item.provenance) && (!item.evidence || (!local&&!languageReview&&item.reuse!=='authorized'))) {
    ctx.addIssue({code:'custom',message:'Source questions require permission and a page reference'})
  }
  if(item.provenance==='original' && item.reuse!=='original' || item.provenance==='private' && item.reuse!=='private') {
    ctx.addIssue({code:'custom',message:'Reuse classification must match provenance'})
  }
})
export const applicability=z.object({catalogue:slug,session,exam,medium}).refine(validSession,'Session and exam year disagree')
export const syllabus=z.object({
  id:slug,scope:applicability,revision:plain(80),authoritySource:slug,document:source.optional(),previous:slug.optional(),
  rules:z.array(z.object({ref:coordinate,type:slug.optional(),effect:z.enum(['include','exclude']),
    referenceOnly:z.literal(true).optional(),
    sourcePages:z.tuple([z.number().int().positive(),z.number().int().positive()]).refine(([start,end])=>start<=end).optional(),
  }).refine(rule=>!rule.referenceOnly||(rule.effect==='exclude'&&Boolean(rule.ref.exercise||rule.ref.section==='worked-examples')),
    'Reference-only exclusions must identify a source exercise or worked example')).min(1).max(800),
})
const slot=z.object({
  refs:z.array(coordinate).min(1).max(12).optional(),
  types:z.array(slug).min(1).max(12).optional(),
  skills:z.array(slug).min(1).max(12).optional(),
}).refine(value=>value.refs||value.types||value.skills,'Add a topic, type or skill constraint for the slot')
export const sourceRange=z.object({
  from:z.number().int().min(1).max(9999),to:z.number().int().min(1).max(9999),exercise:slug.optional(),
}).refine(value=>value.from<=value.to,'The source range must run from the lower number to the higher number')

const group=z.object({
  count:z.number().int().min(1).max(40),attempt:z.number().int().min(1).max(40),
  marks:z.number().int().min(1).max(100),types:z.array(slug).min(1).max(12),skills:z.array(slug).min(1).max(12).optional(),chapters:z.array(slug).max(64).default([]),
  chapterOverride:z.literal(true).optional(),sourceRange:sourceRange.optional(),objectiveTopic:slug.optional(),
  slots:z.array(slot.nullable()).min(1).max(40).optional(),
  label:plain(100).optional(),distinctChapters:z.union([z.literal(true),slug]).optional(),
}).superRefine((value,ctx)=>{
  if(value.objectiveTopic&&value.types.some(type=>type!=='mcq')) ctx.addIssue({code:'custom',message:'Objective topics require MCQs'})
  if(value.attempt>value.count) ctx.addIssue({code:'custom',message:'Required attempts cannot exceed displayed questions'})
  if(value.slots&&(value.slots.length!==value.count||value.slots.some(rule=>
    rule?.types?.some(type=>!value.types.includes(type)) ||
    (value.chapters.length>0&&rule?.refs?.some(ref=>!value.chapters.includes(ref.chapter)))))) {
    ctx.addIssue({code:'custom',message:'Slot rules must match the group count and narrow the group constraints'})
  }
})
export type QuestionGroup=z.infer<typeof group>
export interface Choice {
  title:string
  attempt:number
  options:{title:string;groups:QuestionGroup[];choices?:Choice[]}[]
}
function choiceLevel(depth:number):z.ZodType<Choice> {
  const options=z.object({
    title:plain(120),groups:z.array(group).max(10),
    choices:depth>1?z.array(choiceLevel(depth-1)).min(1).max(4).optional():z.never().optional(),
  }).refine(option=>option.groups.length>0||Boolean(option.choices?.length),'Each alternative must contain questions')
  return z.object({title:plain(120),attempt:z.number().int().min(1).max(5),options:z.array(options).min(2).max(6)})
    .refine(choice=>choice.attempt<choice.options.length,'Attempt fewer options than the number offered')
}
export const pattern=z.object({
  title:plain(100),duration:z.number().int().min(5).max(300),catalogue:slug.optional(),
  kind:z.enum(['custom','board','model','mock','sample']),official:z.object({source:slug,scope:applicability,revision:plain(100).optional(),document:source.optional()}).optional(),
  sections:z.array(z.object({title:plain(100),instructions:z.string().max(500),groups:z.array(group).max(10),
    choices:z.array(choiceLevel(3)).min(1).max(4).optional(),
  }).refine(section=>section.groups.length>0||Boolean(section.choices?.length),'Each section must contain questions')).min(1).max(maximumPaperSections),
}).superRefine((value,ctx)=>{
  const compiled=compilePattern(value)
  if(compiled.displayed>100 || compiled.total>2000) ctx.addIssue({code:'custom',message:'Paper exceeds question or mark limit'})
  if(compiled.invalidChoice) ctx.addIssue({code:'custom',message:'Alternatives must have equal attempted marks'})
  if((value.kind==='custom')===Boolean(value.official)) ctx.addIssue({code:'custom',message:'Official patterns require source and applicability'})
})
export const dataset=z.object({
  schemaVersion:z.literal(1),catalogue:catalogue.optional(),questions:z.array(question).max(120).default([]),
  syllabuses:z.array(syllabus).max(8).default([]),patterns:z.array(z.object({id:slug,value:pattern})).max(8).default([]),
})
export const selection=z.object({
  scope:applicability,syllabus:slug.optional(),fullBookPractice:z.literal(true).optional(),coverage:z.array(coordinate).min(1).max(64),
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
