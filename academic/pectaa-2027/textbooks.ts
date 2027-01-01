import type { Catalogue, Coordinate, Selection, Source, Syllabus } from '../../shared/assessment/schema'
import { englishExclusions, mathExclusions, mathUnitTitles } from './exclusions'

const authority='Punjab Education, Curriculum, Training and Assessment Authority'
const jurisdiction='Punjab, Pakistan — BISE Gujranwala'
export const reviewDay='2026-12-30'
const version='pectaa-punjab-grade10-ncp2023'
const session='2026-27' as const
const exam=2027
type BookKey='mathematics'|'english'|'urdu'

const books={
  mathematics:{id:'pectaa-mathematics-10-em',medium:'en',title:'Mathematics 10 (EM)',edition:'Experimental Edition',pages:'PDF pp. 1–248; printed pp. 1–246',
    drive:'1MKYcHg2WdNDIjqeD2JFKpcs_79oZ_3fq',sha256:'8ca72023ba062f4a5abcc7d465d8f21f86cae2551790a167e003a9670a3d7e2f'},
  english:{id:'pectaa-english-10',medium:'en',title:'English 10',edition:'Experimental Edition; January 2026 printing',pages:'PDF pp. 1–132; contents pp. 2–3, publication p. 4',
    drive:'1DIhnZpXMa_5-GiS4KLq9B0ITTAOnPlr4',sha256:'61c864f306e9de9d0d7f938a0dc80922a5ec46822acf84027b6257b665631a07'},
  urdu:{id:'pectaa-urdu-10',medium:'ur',title:'اردو جماعت دہم',edition:'Experimental Edition; January 2026 printing',pages:'PDF pp. 1–164; bibliographic p. 2, contents pp. 3–4',
    drive:'1rvX2aIfWwwH_N7V4jsGwMmkpwteDlUmB',sha256:'9889e3bbf04e83de3a7cbc1d9fb9e7ca1287fdba45dbd2adac1c2241fe81da16'},
} as const

function bookSource(subject:BookKey):Source {
  const {id,title,drive,sha256,edition,pages,medium}=books[subject]
  return {id,title,authority,url:`https://drive.google.com/file/d/${drive}/view`,
    revision:edition,retrieved:reviewDay,pages,sha256,verification:'reviewed',reuse:'metadata-only',
    academic:{kind:'textbook',jurisdiction,grade:10,subject,medium,edition:id,deliveredBy:'official-download'}}
}

const annexPages={
  mathematics:{syllabus:'14–16',pairing:'17–18',model:'18–20'},
  english:{syllabus:'2',pairing:'2–3',model:'4–6'},
  urdu:{syllabus:'7',pairing:'8–10',model:'11–13'},
}

export function notice1266(subject:BookKey,kind:'syllabus'|'pairing'|'model'):Source {
  const book=books[subject]
  return {id:`pectaa-1266-${subject}-${kind}`,title:`PECTAA Notification 1266 · ${subject} · ${kind}`,authority,
    url:'https://pectaa.edu.pk/wp-content/uploads/2026/11/Revised-ALP-Notification-Grade-10-1257.pdf',
    revision:'1266',published:'2026-11-20',retrieved:reviewDay,pages:`PDF pp. ${annexPages[subject][kind]}`,
    sha256:'a74b42b19413fc1c261a844e9f862a0b0d33cfdf2227af16d129aeebbcec0624',verification:'reviewed',reuse:'metadata-only',
    academic:{kind,jurisdiction,grade:10,subject,medium:book.medium,edition:book.id,session,exam,deliveredBy:'official-download'}}
}

const englishMock:Source={...notice1266('english','model'),id:'grw-english-mock',authority:'BISE Gujranwala',
  title:'BISE Gujranwala English mock examination 2026–27',pages:'PDF pp. 1–3',published:undefined,
  url:'https://www.bisegrw.edu.pk/download/general/2026/English_Paper_bisegrw.pdf',
  sha256:'aabd9255ae7eeb3bdfe818e13ea10ee5a90030c7dbf614de169991c0386c96ee',
  academic:{kind:'mock',jurisdiction,grade:10,subject:'english',medium:'en',edition:books.english.id,session,exam,deliveredBy:'official-download'}}

export const mathStarts=[1,22,47,81,97,111,125,143,155,168,176,196,212] as const
const englishUnits=[
  [1,1,'Hazrat Muhammad’s Social Reforms for the Rights of Women, Orphans and Slaves'],
  [2,16,'My Beloved Pakistan'],[3,26,'Digital Globalisation: Transforming the English Language'],
  [4,38,'The Earth: Act Now for Tomorrow'],[5,48,'The Happy Prince'],[6,63,'Drug Abuse'],
  [7,72,'Time'],[8,80,'Pollution-Free Pakistan with Greenery All Around'],
  [9,91,'The Road Not Taken'],[10,103,'The Three Questions'],
] as const
export const urduWorks=[
  [1,2,'حمد','nazm'],[2,7,'نعت','nazm'],[3,12,'اخلاقِ نبوی','prose'],[4,19,'سر سید کا بچپن','prose'],
  [5,28,'محسنِ ملّہ','prose'],[6,35,'کفّارہ','prose'],[7,48,'سویرے جو کل آنکھ میری کھلی','prose'],
  [8,57,'دوستی کا پھل','prose'],[9,66,'میرا گاؤں','prose'],[10,74,'بابل کے کھنڈر','prose'],
  [11,83,'اولڈ ایج ہوم','prose'],[12,101,'کچھ ذریعۂ تعلیم کے باب میں','prose'],
  [13,108,'آدمی نامہ','nazm'],[14,114,'نمودِ صبح','nazm'],[15,120,'خطاب بہ جوانانِ اسلام','nazm'],
  [16,126,'وغیرہ','nazm'],[17,131,'بازیچۂ اطفال ہے دنیا مرے آگے','ghazal'],
  [18,136,'اثر اس کو ذرا نہیں ہوتا','ghazal'],[19,141,'ہے مشقِ سخن جاری، چکی کی مشقت بھی','ghazal'],
  [20,146,'یوں کہنے کو پیرایۂ اظہار بہت ہے','ghazal'],
] as const

export const englishStart=(chapter:number)=>englishUnits.find(row=>row[0]===chapter)?.[1]
export const urduStart=(chapter:number)=>urduWorks.find(row=>row[0]===chapter)?.[1]
export const urduExcludedUnits=[5,10,11,12,16,20]
export const englishExcludedUnits=englishExclusions.map(row=>row.unit)
export const companionChapters={english:'english-grammar-composition',urdu:'urdu-qawaid-insha'} as const

const companions={
  english:{id:'pctb-english-grammar-9-10-2023-24',title:'English Grammar and Composition 9–10',medium:'en',
    drive:'1SOthleP3bosiOobT5Zwbi0Ceq7J091pc',sha256:'f9d449a6075b17282831c95521f060ac246c422f7169a1bc80cf6568fd185a62',
    pages:'PDF 200 pp.; contents pp. 3–6'},
  urdu:{id:'pctb-urdu-qawaid-insha-9-10-2023-24',title:'اردو قواعد و انشا ۹–۱۰',medium:'ur',
    drive:'18jrYqapYhunZykdWTX4Yl5js8RtCk2Bq',sha256:'75d03c872c2785879b57ac05970783ebe3da294c659342dc08e09a2da754afb3',
    pages:'PDF 160 pp.; contents pp. 3–4'},
} as const

function companionSource(subject:'english'|'urdu'):Source {
  const {id,title,medium,drive,sha256,pages}=companions[subject]
  return {id,title,authority:'Punjab Curriculum and Textbook Board, via PECTAA',revision:'2023–24 catalogue edition',
    url:`https://drive.google.com/file/d/${drive}/view`,retrieved:reviewDay,sha256,pages,verification:'reviewed',reuse:'metadata-only',
    academic:{kind:'textbook',jurisdiction,grade:10,subject,medium,edition:id,deliveredBy:'official-download'}}
}

export function unitRef(number:number):Coordinate { return {chapter:'unit-'+number} }

function cat(subject:BookKey,chapters:Catalogue['chapters']):Catalogue {
  const book=books[subject]
  const companion=subject==='mathematics'?null:companionSource(subject)
  return {id:book.id+'-ncp23',subject,grade:10,jurisdiction,edition:book.edition,curriculumVersion:version,status:'reviewed',
    textbooks:[{id:book.id,medium:book.medium,source:book.id}],
    ...(companion?{companions:[{id:companion.id,source:companion.id,medium:book.medium}]}:{}),
    sources:[bookSource(subject),...(companion?[companion]:[]),...(['syllabus','pairing','model'] as const).map(kind=>notice1266(subject,kind)),
      ...(subject==='english'?[englishMock]:[])],chapters}
}

export function mathCatalogue(topics:Coordinate[]):Catalogue {
  const detail=[...topics,...mathExclusions.map(row=>row.ref)]
  return cat('mathematics',mathUnitTitles.map((name,index)=>{
    const {chapter:id}=unitRef(index+1)
    return {id,number:index+1,name,detail:detail.filter(ref=>ref.chapter===id)}
  }))
}

export const englishCatalogue=cat('english',[
  ...englishUnits.map(([number,,name])=>({id:unitRef(number).chapter,name,number,detail:[]})),
  ...['review-1','review-2'].map((id,index)=>({id,name:index?'Review II':'Review I',number:11+index,
    detail:[{chapter:id,topic:'documented-retained-content'}]})),
  {id:companionChapters.english,name:'English Grammar and Composition 9–10',number:13,detail:[]},
])
export const urduCatalogue=cat('urdu',[
  ...urduWorks.map(([number,,name])=>({id:unitRef(number).chapter,name,number,detail:[]})),
  {id:companionChapters.urdu,name:'اردو قواعد و انشا ۹–۱۰',number:21,detail:[]},
])

export function scope2027(catalogue:Catalogue):Selection['scope'] {
  return {catalogue:catalogue.id,session,exam,medium:catalogue.textbooks![0].medium}
}

export function syllabus1266(catalogue:Catalogue,includes:Coordinate[],exclusions:Syllabus['rules']):Syllabus {
  return {id:catalogue.id+'-1266',scope:scope2027(catalogue),revision:'1266',authoritySource:`pectaa-1266-${catalogue.subject}-syllabus`,
    rules:[...includes.map(ref=>({ref,effect:'include' as const})),...exclusions]}
}

export function languageSyllabus(catalogue:Catalogue,omit:number[]):Syllabus {
  return syllabus1266(catalogue,catalogue.chapters.filter(chapter=>!omit.includes(chapter.number)&&!chapter.id.startsWith('review-'))
    .map(chapter=>({chapter:chapter.id})).concat(catalogue.chapters.filter(chapter=>chapter.id.startsWith('review-'))
      .map(chapter=>({chapter:chapter.id,topic:'documented-retained-content'}))),omit.map(number=>({ref:unitRef(number),effect:'exclude'})))
}

export function alignment(catalogue:Catalogue, pages:string) {
  const book=catalogue.textbooks![0]
  return {curriculumVersion:catalogue.curriculumVersion!,edition:book.id,textbook:book.source,pages,reviewed:reviewDay}
}

export function companionAlignment(catalogue:Catalogue,pages:string) {
  const book=catalogue.companions![0]
  return {curriculumVersion:catalogue.curriculumVersion!,edition:book.id,textbook:book.source,pages,reviewed:reviewDay}
}
