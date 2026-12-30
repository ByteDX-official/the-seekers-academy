import type { Block, Catalogue, Pattern, Question, QuestionGroup } from '../../shared/assessment/schema'
import { alignment, companionAlignment, companionChapters, englishCatalogue, unitRef, urduWorks } from './textbooks'

type MarkedTask={id:string;type:string;marks:number;pages:string;text:string;skills?:string[];options?:string[]}
const englishVerbs=[
  ['Before the doors opened, the volunteers ___ the chairs.', 'had arranged','arrange','have arranged','are arranging'],
  ['By next Thursday, the class ___ its field notes.', 'will have submitted','is submitted','had submit','has submit'],
  ['Listen. The caretaker ___ the late arrivals.', 'is calling','call','called yesterday','has call'],
  ['If the river rises tonight, we ___ the footbridge.', 'will close','had closed yesterday','closes','are close'],
  ['She ___ this route every weekday.', 'takes','take','is took','have taken'],
  ['We ___ here since first light and are still waiting.', 'have been standing','stand yesterday','stood tomorrow','will stands'],
  ['While the guests were arriving, I ___ their names.', 'was checking','am check','have checks','will have checked'],
  ['A station attendant ___ the gate at seven yesterday.', 'locked','locks tomorrow','had lock','is locked by'],
  ['The notices ___ on the board every Monday.', 'are posted','is posting','has post','was posts'],
  ['By the time the bell rings, our team ___ the handout.', 'will have copied','copies yesterday','had copy','is copy'],
  ['Under usual conditions, these batteries ___ for six hours.', 'last','lasts','is lasting','has lasted'],
  ['If our plan works, the team ___ the hall before sunset.', 'will leave','leave yesterday','has leave','leaving'],
  ['The pavement was wet because it ___ before we arrived.', 'had rained','rains tomorrow','is raining now','will have rained tomorrow'],
  ['Choose a past-tense form: We ___ the meeting early yesterday.', 'ended','end','are ending','have end'],
  ['Neither of the boxes ___ enough space for the large map.', 'has','have','are having','were having'],
  ['At this exact time tomorrow, they ___ the new signs.', 'will be installing','have installed last week','installed before yesterday','were install'],
  ['Choose the present perfect: Hira ___ the measurements.', 'has recorded','recorded','had recorded','records'],
  ['Choose the passive form: The key ___ by the guard every morning.', 'is checked','checks','checked','has check'],
  ['Tariq usually walks to class, but this week he ___ the bus because his foot hurts.', 'is taking','took last week','had taken yesterday','will take next year'],
  ['Choose the correct form: If you touch the switch, the light ___ on.', 'comes','come','has come yesterday','coming'],
]
const indirect=[
  'Amna said, “I have put the receipt in my notebook.”',
  'Usman said, “I will return this compass tomorrow.”',
  'The usher told us, “Please leave the right aisle clear.”',
  'My neighbour asked me, “Did you hear the announcement?”',
  'Sara asked Bilal, “Where did you find the missing label?”',
  'The guard said, “We are checking the north gate now.”',
  'Hassan said, “I cannot take both boxes on my bicycle.”',
  'Rabia asked, “How long has the water been running?”',
  'The coach asked Noor, “Can you carry the markers to the far line?”',
  'Adeel said, “I had checked both locks before leaving.”',
  'The librarian told us, “Do not write inside the returned books.”',
  'Hamza said, “These two drawings belong to my sister.”',
  'Rida asked, “Who put the grey folder on the top shelf?”',
  'The organiser said, “We may have to close the road this evening.”',
  'Ali said, “What a relief it is to see the bridge open again!”',
  'The assistant asked, “Why are those chairs facing the window?”',
]
const wordPairs=[
  ['access','excess'],['brake','break'],['draft','draught'],['moral','morale'],
  ['personal','personnel'],['scene','seen'],['weather','whether'],['waist','waste'],
  ['cite','site'],['board','bored'],['coarse','course'],['stationary','stationery'],
  ['council','counsel'],['principal','principle'],['steal','steel'],['pour','pore'],
]
const englishTasks:MarkedTask[]=[
  ...englishVerbs.map(([text,...options],i)=>({id:'verb-'+i,type:'mcq',marks:1,pages:'Printed pp. 9–88 · verb forms and tenses',text:'Choose the correct completion: '+text,options})),
  ...indirect.map((sentence,i)=>({id:'reported-'+i,type:'grammar',marks:1,pages:'Notice 1266, English Q6; companion units on tense and pronouns',
    skills:['reported-speech'],text:'Rewrite in reported speech: '+sentence})),
  ...wordPairs.map(([first,second],i)=>({id:'word-pair-'+i,type:'grammar',marks:1,pages:'Printed p. 128 onward · pairs of words',
    skills:['word-pair'],text:`Use each word in a separate sentence so their meanings are clear: ${first}, ${second}.`})),
  {id:'language-context',type:'short',marks:2,pages:'Printed pp. 100–128 · parts of speech',text:'In “Nadia quietly moved the lamp beside the window”, identify the adverb and the preposition.'},
  {id:'verb-time',type:'short',marks:2,pages:'Printed pp. 46–64 · past tenses',text:'Rewrite “Kamran finishes the model” in the simple past and then the past perfect. Add a time phrase to each.'},
  {id:'comprehending',type:'long',marks:5,pages:'Printed pp. 160–181 · comprehension and composition',text:'Write a short public message asking people to protect a nearby stream. Include the problem, an action and a reason. Then underline one verb in each sentence.'},
  {id:'formal-request',type:'writing',marks:5,pages:'Printed pp. 143–155 · letters and applications',text:'Write a brief formal request to arrange a second library orientation for pupils who were absent. Give the reason, suggest a date and ask for confirmation.'},
  {id:'translate-into-urdu-1',type:'translation',marks:8,pages:'Printed pp. 89–99 · paragraphs; notice 1266 English Q3 form',skills:['english-passage'],
    text:'Translate into Urdu or rewrite in simpler English: The school library began a repair morning. At first, only two families came. When the volunteers wrote the names of the broken items on a board, visitors began to offer specific tools and skills. Within a week, the shelves were open again.'},
  {id:'translate-into-urdu-2',type:'translation',marks:8,pages:'Printed pp. 89–99 · paragraphs; notice 1266 English Q3 form',skills:['english-passage'],
    text:'Translate into Urdu or rewrite in simpler English: During a dry month, the residents measured how much water their street garden used. Instead of watering at midday, they tried watering in the evening. They used a marked bucket so changes in the weather would not hide the difference in their measurements.'},
  {id:'translate-into-urdu-3',type:'translation',marks:8,pages:'Printed pp. 89–99 · paragraphs; notice 1266 English Q3 form',skills:['english-passage'],
    text:'Translate into Urdu or rewrite in simpler English: A pupil noticed that visitors often walked past the school office. She did not put up another crowded notice. She drew a simple map with three landmarks and asked a visitor to follow it. When the visitor took a wrong turn, she moved an arrow on the map rather than blaming the reader.'},
  {id:'translate-into-urdu-4',type:'translation',marks:8,pages:'Printed pp. 89–99 · paragraphs; notice 1266 English Q3 form',skills:['english-passage'],
    text:'Translate into Urdu or rewrite in simpler English: When the cycle stand filled up, some bicycles blocked the entrance. Instead of counting bicycles just once, the committee kept a record for a week. It found that the problem lasted less than an hour each day. A second entrance and staggered arrival times solved most of it.'},
  {id:'translate-into-english-2',type:'translation',marks:8,pages:'Printed pp. 20–88 · tense practice; notice 1266 English Q8 form',skills:['urdu-passage'],
    text:'Translate into English: بارش کے بعد ہمارے راستے پر پانی کھڑا ہو گیا۔ بچوں نے دیکھ لیا کہ نالی میں پتے پھنسے تھے۔ انھوں نے خود پانی میں اترنے کے بجائے ایک بڑے کو خبر دی۔ نالی صاف ہونے کے بعد راستہ دوبارہ استعمال کے قابل ہو گیا۔'},
  {id:'ten-sentences-2',type:'writing',marks:8,pages:'Printed pp. 89–99 · paragraphs; notice 1266 English Q8 alternative',skills:['ten-sentences'],
    text:'Write ten linked sentences on how to show a new classmate where to find help in a busy school.'},
  {id:'translate-into-english',type:'translation',marks:8,pages:'Printed pp. 20–88 · tense practice; notice 1266 English Q8 form',skills:['urdu-passage'],
    text:'Translate into English: ہمارے محلے میں پرانی کتابوں کے تبادلے کے لیے ایک الماری رکھی گئی۔ ہر شخص کتاب لے جانے سے پہلے اس کا نام لکھتا ہے۔ ابتدا میں ہم صرف بچوں کی کہانیاں رکھتے تھے۔ اب پڑوسی سائنس اور تاریخ کی کتابیں بھی لاتے ہیں۔'},
  {id:'ten-sentences',type:'writing',marks:8,pages:'Printed pp. 89–99 · paragraphs; notice 1266 English Q8 alternative',skills:['ten-sentences'],
    text:'Write ten linked sentences on how a school can make an event accessible to visitors with different needs.'},
  ...['The first hour of a community repair day','Learning to disagree respectfully','Why a small public library can matter','A useful habit that takes only a few minutes','How to welcome a pupil who has just moved schools','What a team can learn from a failed project'].map((title,i)=>({
    id:'essay-'+i,type:'writing',marks:15,pages:'Printed pp. 182–194 · essay writing',skills:['essay'],
    text:'Write an essay of 150–200 words on “'+title+'”. Use a clear opening, developed examples and a conclusion.'})),
  ...['Making a school crossing safer','A useful discovery during a wet afternoon','An afternoon without a mobile phone','A bus ride that taught me patience','Keeping one promise on a crowded day','How to share a noisy space fairly'].map((title,i)=>({
    id:'paragraph-'+i,type:'writing',marks:15,pages:'Printed pp. 89–99 · paragraph writing',skills:['paragraph'],
    text:'Write a coherent paragraph of 100–150 words on “'+title+'”.'})),
]
const urduObjective=[
  ['“علی خوشی سے گھر لوٹا۔” میں کیفیت ظاہر کرنے والا لفظ کون سا ہے؟','خوشی','علی','گھر','لوٹا'],
  ['“ہم نے بستہ میز پر رکھا۔” میں حرفِ جار منتخب کریں۔','پر','ہم','بستہ','رکھا'],
  ['درست تشبیہ والا جملہ منتخب کریں۔','اس کی آواز گھنٹی جیسی صاف ہے۔','دروازہ بند ہے۔','ہم بس میں بیٹھے۔','آج چھٹی ہے۔'],
  ['کس جملے میں اداسی کا ذکر استعاراتی انداز میں ہے؟','اس کے دل پر اداسی کے بادل چھا گئے۔','وہ خاموش تھی۔','بارش رک گئی۔','اس نے خط پڑھا۔'],
  ['“انتظار کرنا” میں کون سا لفظ فعل ہے؟','کرنا','انتظار','وقفہ','وقت'],
  ['“مریم اور سارہ پہنچ گئیں۔” میں حرفِ عطف کون سا ہے؟','اور','مریم','پہنچ','گئیں'],
  ['کس جوڑے میں ایک ہی املا کے دو الگ معنی ہوسکتے ہیں؟','کل (گزرا دن یا آنے والا دن)','گھر اور مکان','خوشی اور مسرت','پھول اور کلی'],
  ['“علم” کو جاننے اور سیکھنے کے معنی میں پڑھتے وقت پہلا حرف کس حرکت کے ساتھ ادا ہوگا؟','زیر','زبر','پیش','سکون'],
  ['“ہم جلد گھر پہنچے۔” میں فاعل کون ہے؟','ہم','جلد','گھر','پہنچے'],
  ['کس جملے میں شرط بیان ہوتی ہے؟','اگر بس وقت پر آئی تو ہم ساتھ جائیں گے۔','ہم ساتھ گئے تھے۔','بس اسٹاپ پر کھڑی تھی۔','ہم نے ٹکٹ خریدے۔'],
  ['“پرانی کتاب میز پر ہے” میں صفت کون سا لفظ ہے؟','پرانی','کتاب','میز','ہے'],
  ['درست تشبیہ والے جملے کو منتخب کریں۔','اس کے قدم ہوا کی طرح ہلکے تھے۔','اس کے قدم دروازے پر رکے۔','ہوا شام کو چلنے لگی۔','دو افراد راستے میں ملے۔'],
  ['“اس نے کتاب کھولی تاکہ نقشہ دیکھ سکے۔” میں مقصد ظاہر کرنے والا لفظ کون سا ہے؟','تاکہ','اس','کتاب','کھولی'],
  ['“باغ” اور “مالی” میں معنوی رشتہ کیا ہے؟','جگہ اور اس کی دیکھ بھال کرنے والا','حال اور ماضی کا فرق','دو متضاد صفات','ایک لفظ کے دو تلفظ'],
]
const urduTasks:MarkedTask[]=[
  ...urduObjective.map(([text,...options],i)=>({id:'qawaid-'+i,type:'mcq',marks:1,pages:'مطبوعہ ص ۱–۲۰، ۳۱–۳۳، ۴۷–۴۹، ۶۲–۶۴ · قواعد',
    text,options})),
  {id:'tashbih',type:'short',marks:2,pages:'مطبوعہ ص ۶۲–۶۴ · صنائع',text:'“ہوا سرگوشی کر رہی تھی” میں غیر انسانی شے کو انسانی عمل دینے کا اثر بیان کریں۔'},
  {id:'harf',type:'long',marks:5,pages:'مطبوعہ ص ۱–۲۰ · صرف و نحو',text:'ایک ہی مختصر واقعے پر تین جملے لکھیں۔ ہر جملے میں ایک الگ حرفِ عطف استعمال کریں اور اس کی نشان دہی کریں۔'},
  ...['پڑوس میں کتابوں کے تبادلے کی روایت','مشترکہ راستے کی حفاظت','روزمرہ کے کام میں دیانت','محلے کی مشترکہ جگہوں کی حفاظت','اختلاف میں احترام','ہنر سیکھنے کی اہمیت'].map((topic,i)=>({
    id:'insha-'+i,type:'writing',marks:15,pages:'مطبوعہ ص ۱۰۵–۱۴۵ · مضمون نویسی',
    skills:['essay'],text:`“${topic}” کے عنوان سے مربوط مضمون لکھیے۔ تمہید، دو واضح دلائل اور اختتام شامل ہوں۔`})),
  {id:'original-reading-water',type:'comprehension',marks:10,pages:'مطبوعہ ص ۱۴۷–۱۵۶ · تفہیم کی صنف',
    text:'عبارت پڑھیں۔\nمدرسے کے باغ میں دو قطاروں کو ایک جیسا پانی دیا جاتا تھا، مگر ایک کی مٹی اگلی صبح خشک ملتی تھی۔ باغبان نے پہلے سایے کا فرق دیکھا، پھر دونوں قطاروں کے پاس ایک ایک سادہ پیالہ رکھا۔ چند دنوں کی پیمائش سے معلوم ہوا کہ کھلی جگہ پر پانی جلد کم ہوتا ہے۔ وہاں پودوں کے گرد خشک پتے بچھانے سے مٹی میں نمی زیادہ دیر ٹھہری۔\n(الف) دونوں قطاروں کو ابتدا میں پانی کتنا دیا جاتا تھا؟\n(ب) کس قطار میں مسئلہ تھا؟\n(ج) پیالے رکھنے کا مقصد کیا تھا؟\n(د) خشک پتے بچھانے سے کیا فرق پڑا؟\n(ہ) کوئی ایسا مشاہدہ تجویز کریں جس سے اس نتیجے کی دوبارہ جانچ ہو سکے۔'},
  {id:'original-reading-sign',type:'comprehension',marks:10,pages:'مطبوعہ ص ۱۴۷–۱۵۶ · تفہیم کی صنف',
    text:'عبارت پڑھیں۔\nکتاب میلے میں بعض لوگ رجسٹریشن کی میز کے بجائے واپسی کی میز پر قطار بنا لیتے تھے۔ منتظمین نے دیکھا کہ دونوں تختیاں ایک جیسی اور دور سے مشکل سے پڑھی جاتی تھیں۔ انھوں نے الگ رنگ استعمال کیے، نام بڑے لکھے اور داخلی دروازے پر مختصر نقشہ رکھا۔ دو رضاکاروں نے اگلے گھنٹے میں غلط قطاروں کی تعداد گنی تاکہ معلوم ہو کہ تبدیلی واقعی مددگار تھی۔\n(الف) لوگوں کو کس مشکل کا سامنا تھا؟\n(ب) تختیوں میں کیا مسئلہ تھا؟\n(ج) دو تبدیلیاں لکھیں۔\n(د) رضاکاروں نے کیا گنا؟\n(ہ) پیمائش کو زیادہ قابلِ اعتماد بنانے کی ایک تجویز دیں۔'},
  {id:'qawaid-context',type:'short',marks:2,pages:'مطبوعہ ص ۱–۲۰ · صرف و نحو',
    text:'“دروازہ بند تھا مگر کھڑکی کھلی تھی۔” میں حرفِ عطف کی نشان دہی کریں۔ پھر اسی حرف کو اپنے ایک جملے میں استعمال کریں۔'},
  {id:'qawaid-message',type:'writing',marks:5,pages:'مطبوعہ ص ۷۱–۸۶ · خطوط اور درخواست',
    text:'مدرسے کی لائبریری میں ایک کتاب منگوانے کے لیے مختصر درخواست لکھیں۔ کتاب، ضرورت اور مطلوبہ وقت واضح کریں۔'},
  {id:'reading',type:'comprehension',marks:10,pages:'مطبوعہ ص ۱۴۷–۱۵۶ · تفہیم کی صنف',
    text:'عبارت پڑھیں۔\nکالج کے سامنے ایک چھوٹا سایہ دار چبوترہ تھا۔ شروع میں صفائی کا کام ہر ہفتے کسی ایک طالب علم کے ذمے تھا۔ بعد میں سب نے طے کیا کہ گندگی کہاں سے آتی ہے، پہلے یہ معلوم کیا جائے۔ قریب کی دکانوں اور بس کے انتظار میں کھڑے لوگوں سے بات کرنے کے بعد انھوں نے کوڑا دان کی جگہ بدلی اور استعمال کی نشان دہی کے لیے ایک سادہ تختی لگائی۔ اگلے مہینے صفائی کے لیے کم وقت درکار تھا۔\n(الف) ابتدائی طریقہ کیا تھا؟\n(ب) نئی کوشش کا پہلا قدم کیا تھا؟\n(ج) کن لوگوں سے بات کی گئی؟\n(د) دو عملی تبدیلیاں لکھیں۔\n(ہ) کامیابی کو مزید جانچنے کا ایک طریقہ تجویز کریں۔'},
]

export function companionQuestions(catalogue:Catalogue):Question[] {
  const en=catalogue.subject==='english'
  const lang=en?'en':'ur'
  const chapter=en?companionChapters.english:companionChapters.urdu
  const body=(text:string):Block=>({format:'text',lang,text})
  return (en?englishTasks:urduTasks).map(task=>{
    const id='p27-'+catalogue.subject+'-companion-'+task.id
    const content:Block[]=task.skills?.includes('urdu-passage')
      ?[body('Translate into English:'),{format:'text',lang:'ur',text:task.text.slice('Translate into English: '.length)}]
      :[body(task.text)]
    return {id,equivalent:id,catalogue:catalogue.id,revision:1,medium:lang,type:task.type,marks:task.marks,
      refs:[{chapter}],difficulty:task.type==='mcq'?'easy':task.marks<=2?'medium':'hard',body:content,
      skills:task.skills,verification:'reviewed',alignment:companionAlignment(catalogue,task.pages),provenance:'original',reuse:'original',
      ...(task.options?{options:task.options.map(value=>[body(value)]),answer:0}:{}),
    }
  })
}

const group=(type:string,marks:number,count:number,attempt=count,skill?:string,chapters:string[]=[]):QuestionGroup=>({
  types:[type],marks,count,attempt,chapters,...(skill?{slots:Array.from({length:count},()=>({skills:[skill]}))}:{}),
})
const optional=(title:string,first:QuestionGroup,other:QuestionGroup):Pattern['sections'][number]=>({
  title,instructions:'',groups:[],choices:[{title,attempt:1,options:[{title:first.types[0],groups:[first]},{title:other.types[0],groups:[other]}]}],
})
const section=(title:string,...groups:QuestionGroup[])=>({title,instructions:'',groups})
export const englishPracticePaper:Pattern={title:'English · original 75-mark practice',kind:'custom',duration:150,sections:[
  section('Q1 · Objective',group('mcq',1,19)),section('Q2 · Short response',group('short',2,8,5)),
  section('Q3 · Translate or rewrite',group('translation',8,2,1,'english-passage')),
  section('Q4 · Poetry discussion',group('poetry',5,2,1)),
  optional('Q5 · Composition',group('writing',15,3,1,'essay'),group('writing',15,3,1,'paragraph')),
  section('Q6 · Reported speech',group('grammar',1,8,5,'reported-speech')),
  section('Q7 · Word pairs',group('grammar',1,8,5,'word-pair')),
  optional('Q8 · Translate or write',group('translation',8,1,1,'urdu-passage'),group('writing',8,1,1,'ten-sentences')),
]}
export const urduPracticePaper:Pattern={title:'اردو · ۷۵ نمبروں کی اصل مشق',kind:'custom',duration:150,sections:[
  section('سوال ۱ · معروضی',group('mcq',1,15)),
  section('سوال ۲ · شعری مفہوم',
    group('poetry',2,4,3,undefined,urduWorks.filter(row=>row[3]==='nazm').map(row=>unitRef(row[0]).chapter)),
    group('poetry',2,3,2,undefined,urduWorks.filter(row=>row[3]==='ghazal').map(row=>unitRef(row[0]).chapter))),
  section('سوال ۳ · نثری مطالعہ',group('prose',10,2,1)),
  section('سوال ۴ · مختصر جواب',group('short',2,8,5)),
  section('سوال ۵ · خلاصہ',group('prose',5,2,1)),
  section('سوال ۶ · مضمون',group('writing',15,3,1,'essay')),
  section('سوال ۷ · تفہیم',group('comprehension',10,1)),
]}

export function literatureSkills(catalogue:Catalogue,number:number,short:string,explain:string,pages:string):Question[] {
  const en=catalogue.id===englishCatalogue.id
  const ur=en?null:urduWorks.find(row=>row[0]===number)
  if((en&&![2,9].includes(number))||(!en&&!ur)) return []
  const lang=en?'en':'ur'
  const base=(type:string,marks:number,text:string):Question=>{
    const id=`p27-${catalogue.subject}-u${number}-literature-${marks}`
    return {id,equivalent:id,catalogue:catalogue.id,revision:1,medium:lang,type,marks,difficulty:marks<=2?'medium':'hard',
      body:[{format:'text',lang,text}],refs:[unitRef(number)],provenance:'original',reuse:'original',verification:'reviewed',
      alignment:alignment(catalogue,pages)}
  }
  if(en) return [base('poetry',5,explain)]
  return ur![3]==='prose'
    ?[base('prose',10,explain+' عنوان اور مصنف کا نام بھی لکھیے۔'),base('prose',5,'اسباق میں سے اس تحریر کا مختصر خلاصہ اپنے لفظوں میں لکھیے اور مرکزی خیال واضح کیجیے۔ عنوان: '+ur![2])]
    :[base('poetry',2,short)]
}
