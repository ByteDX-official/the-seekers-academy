import { catalogue } from '../../shared/assessment/schema'
import type { Block, Catalogue, Question } from '../../shared/assessment/schema'

const text=(value:string,lang:'en'|'ur'='en'):Block=>({format:'text',text:value,lang})
const strands={
  mathematics:['Quadratic equations','Quadratic relationships','Variations','Partial fractions','Sets and functions','Statistics','Trigonometry','Circle geometry'],
  english:['Reading comprehension','Grammar and usage','Vocabulary','Translation','Functional writing','Composition'],
  urdu:['فہمِ عبارت','نثر اور اسلوب','شاعری اور تشریح','قواعد اور املا','رسمی تحریر','تخلیقی تحریر'],
} as const
export const practiceCatalogues:Catalogue[]=Object.entries(strands).map(([subject,chapters])=>catalogue.parse({
  id:subject+'-ssc2-practice',subject,grade:10,jurisdiction:'Punjab, Pakistan (Academy practice)',
  edition:'Original practice strands v1',status:'practice',sources:[],
  chapters:chapters.map((name,index)=>({id:'strand-'+(index+1),number:index+1,name})),
}))

const ltr=(expression:string)=>'\u2066'+expression+'\u2069'

type MathItem={en:string;ur:string;answer:number;expression?:Block;short:[string,string];long:[string,string]}
function mathItem(strand:number,n:number):MathItem {
  const radius=n+2
  switch(strand) {
    case 0:return {en:'Find the positive root.',ur:'مثبت جذر معلوم کریں۔',answer:n,
      expression:{format:'math',expression:{kind:'power',rows:[['x','2']],equals:String(n*n)}},
      short:['Form a monic quadratic with roots '+n+' and '+(-n-2)+'.','ان جذر '+n+' اور '+(-n-2)+' کی ایک یک رکنی ابتدائی ضریب والی دو درجی مساوات بنائیں۔'],
      long:['A rectangle is 3 cm longer than its width. Its area is '+(n*(n+3))+' cm². Find both dimensions by forming an equation and reject any inadmissible root.',
        'مستطیل کی لمبائی چوڑائی سے 3 سینٹی میٹر زیادہ ہے۔ رقبہ '+(n*(n+3))+' مربع سینٹی میٹر ہے۔ مساوات بنا کر دونوں ابعاد معلوم کریں اور ناموزوں جذر رد کریں۔']}
    case 1:return {en:'Find the sum of the roots of x² − '+(2*n+1)+'x + '+n*(n+1)+' = 0.',
      ur:'مساوات '+ltr('x² − '+(2*n+1)+'x + '+n*(n+1)+' = 0')+' کے جذروں کا مجموعہ معلوم کریں۔',answer:2*n+1,
      short:['Find the discriminant of x² + '+n+'x − 1 = 0 and classify its roots.','مساوات '+ltr('x² + '+n+'x − 1 = 0')+' کا ممیز اور جذروں کی نوعیت معلوم کریں۔'],
      long:['The roots of a monic quadratic differ by 4 and their sum is '+(2*n+4)+'. Find the roots and construct the equation.',
        'ایک معیاری دو درجی مساوات کے جذروں کا فرق 4 اور مجموعہ '+(2*n+4)+' ہے۔ جذر اور مساوات معلوم کریں۔']}
    case 2:return {en:'y varies directly with x. If y = '+(3*n)+' when x = 3, find y at x = 7.',
      ur:'y راست طور پر x کے ساتھ تبدیل ہوتا ہے۔ اگر '+ltr('x = 3')+' پر '+ltr('y = '+(3*n))+' ہو تو '+ltr('x = 7')+' پر y معلوم کریں۔',answer:7*n,
      short:['If '+n+' workers complete a job in 8 days, how long would '+(2*n)+' workers take at the same rate?','اگر '+n+' مزدور کام 8 دن میں کریں تو دگنے مزدور اسی رفتار سے کتنے دن میں کریں گے؟'],
      long:['A delivery charge varies directly with distance and inversely with the number of combined orders. A '+n+' km delivery shared by 2 orders costs Rs 300 each. Derive the rule and compare the charge at '+(2*n)+' km for 3 and 4 orders.',
        'ترسیل کا فی آرڈر کرایہ فاصلے کے ساتھ راست اور آرڈروں کی تعداد کے ساتھ معکوس بدلتا ہے۔ '+n+' کلومیٹر اور 2 آرڈروں پر فی آرڈر 300 روپے ہیں۔ قاعدہ بنائیں اور '+(2*n)+' کلومیٹر پر 3 اور 4 آرڈروں کا موازنہ کریں۔']}
    case 3:return {en:'If A/(x + 1) + B/(x − 1) = ('+(2*n)+'x)/(x² − 1), find A.',
      ur:'اگر '+ltr('A/(x + 1) + B/(x − 1) = ('+(2*n)+'x)/(x² − 1)')+' ہو تو A معلوم کریں۔',answer:n,
      short:['Decompose ('+(n+2)+'x + '+(2*n+2)+')/[(x + 1)(x + 2)].','کسر '+ltr('('+(n+2)+'x + '+(2*n+2)+')/[(x + 1)(x + 2)]')+' کو جزوی کسروں میں تقسیم کریں۔'],
      long:['Decompose (x² + '+n+'x + 1)/(x(x + 1)²). Verify by recombination and state the excluded x values.',
        ltr('(x² + '+n+'x + 1)/(x(x + 1)²)')+' کو جزوی کسروں میں تقسیم کریں۔ دوبارہ جمع کر کے جانچیں اور x کی ناموزوں قدریں بتائیں۔']}
    case 4:return {en:'For f(x) = '+n+'x − 2, find f(4).',ur:'اگر '+ltr('f(x) = '+n+'x − 2')+' ہو تو '+ltr('f(4)')+' معلوم کریں۔',answer:4*n-2,
      short:['Find the range of f(x) = x² − '+n+' on the domain {−2, 0, 3}.','دائرہ '+ltr('{−2, 0, 3}')+' پر تفاعل '+ltr('f(x) = x² − '+n)+' کا میدان معلوم کریں۔'],
      long:['For A = {'+n+', '+(n+1)+', '+(n+3)+'} and B = {'+(n+1)+', '+(n+2)+', '+(n+3)+'}, list the union, intersection and both differences. Verify the union cardinality formula.',
        'مجموعے '+ltr('A = {'+n+', '+(n+1)+', '+(n+3)+'}')+' اور '+ltr('B = {'+(n+1)+', '+(n+2)+', '+(n+3)+'}')+' کا اجتماع، اشتراک اور دونوں تفریقیں لکھیں اور اجتماع کے ارکان کا قاعدہ جانچیں۔']}
    case 5:return {en:'Find the mean of '+[n,n+2,n+4,n+6].join(', ')+'.',
      ur:'ان اعداد کا اوسط معلوم کریں: '+[n,n+2,n+4,n+6].join('، ')+'۔',answer:n+3,
      short:['Find the median and range of '+[n+5,n,n+2,n+1,n+2,n+6].join(', ')+'.','ان اعداد کا وسطانیہ اور پھیلاؤ معلوم کریں: '+[n+5,n,n+2,n+1,n+2,n+6].join('، ')+'۔'],
      long:['Quiz scores '+n+', '+(n+2)+' and '+(n+4)+' have frequencies 2, 4 and 2. Compute the mean and median. Explain what happens to each if one score of '+(n+4)+' is added.',
        'نمبروں '+n+'، '+(n+2)+' اور '+(n+4)+' کی تکرار بالترتیب 2، 4 اور 2 ہے۔ اوسط اور وسطانیہ نکالیں اور '+(n+4)+' کا ایک نمبر شامل کرنے کا اثر بیان کریں۔']}
    case 6:return {en:'The sides adjacent and opposite to θ are '+(4*n)+' and '+(3*n)+'. Find the hypotenuse.',
      ur:'زاویہ θ کے متصل اور مقابل اضلاع '+(4*n)+' اور '+(3*n)+' ہیں۔ وتر معلوم کریں۔',answer:5*n,
      short:['A right triangle has legs '+(5*n)+' and '+(12*n)+'. Find the sine of the angle opposite the shorter leg.','قائم الزاویہ مثلث کے اضلاع '+(5*n)+' اور '+(12*n)+' ہیں۔ چھوٹے ضلع کے مقابل زاویے کا سائن معلوم کریں۔'],
      long:['A ladder of length '+(5*n)+' m reaches '+(4*n)+' m up a wall. Draw the triangle, find the distance from the wall, and calculate the sine and tangent of the angle with the ground.',
        'ایک '+(5*n)+' میٹر سیڑھی دیوار پر '+(4*n)+' میٹر اونچائی تک پہنچتی ہے۔ شکل بنائیں، دیوار سے فاصلہ اور زمین کے ساتھ زاویے کا سائن اور ٹینجنٹ نکالیں۔']}
    default:return {en:'Find the diameter of a circle with radius '+radius+'.',ur:'رداس '+radius+' والے دائرے کا قطر معلوم کریں۔',answer:2*radius,
      short:['A circle has radius '+(5*n)+' cm and a chord lies '+(3*n)+' cm from its centre. Find the chord length.','دائرے کا رداس '+(5*n)+' سینٹی میٹر ہے۔ وتر مرکز سے '+(3*n)+' سینٹی میٹر دور ہے۔ وتر کی لمبائی معلوم کریں۔'],
      long:['Two parallel chords of lengths '+(6*n)+' cm and '+(8*n)+' cm lie on opposite sides of the centre of a circle with radius '+(5*n)+' cm. Find their separation and explain the geometry used.',
        'رداس '+(5*n)+' سینٹی میٹر کے دائرے میں '+(6*n)+' اور '+(8*n)+' سینٹی میٹر کے متوازی وتر مرکز کی مخالف سمتوں میں ہیں۔ ان کا فاصلہ معلوم کریں اور استعمال شدہ ہندسی اصول بیان کریں۔']}
  }
}

const themes=[
  ['a neighbourhood library','محلے کی لائبریری'],['a clean-water campaign','صاف پانی کی مہم'],
  ['a school garden','اسکول کا باغ'],['a sports festival','کھیلوں کا میلہ'],['a community science fair','مقامی سائنسی نمائش'],
  ['a book exchange','کتابوں کا تبادلہ'],['a bicycle safety drive','سائیکل کی محفوظ سواری کی مہم'],['a tree nursery','پودوں کی نرسری'],
  ['a school debate','اسکول میں مباحثہ'],['a recycling project','دوبارہ استعمال کا منصوبہ'],['a study circle','مطالعے کا حلقہ'],['a local history exhibition','مقامی تاریخ کی نمائش'],
] as const
const words=[
  ['careful','cautious','careless','quiet','late','محنت','کوشش','آرام','شور','تاخیر'],
  ['frequent','regular','rare','broken','empty','خوشی','مسرت','غم','سفر','سوال'],
  ['honest','truthful','rude','swift','faint','بہادر','دلیر','خوف زدہ','سست','خاموش'],
  ['brief','short','heavy','round','ancient','خاموشی','سکوت','ہنگامہ','گرمی','روشنی'],
  ['assist','help','hide','forget','refuse','ماہر','ہنرمند','ناواقف','پیاسا','مسافر'],
  ['ordinary','usual','costly','secret','brave','آغاز','ابتدا','انجام','کنارا','خواب'],
  ['maintain','preserve','damage','avoid','lose','درست','صحیح','غلط','ملائم','سخت'],
  ['eager','keen','calm','remote','pale','قریب','نزدیک','بعید','گہرا','کھلا'],
  ['fragile','delicate','strong','bright','sharp','سخاوت','فیاضی','کنجوسی','جلدی','غرور'],
  ['select','choose','count','break','hide','روشنی','اجالا','اندھیرا','سردی','بادل'],
  ['observe','notice','ignore','deny','pause','مشکل','دشوار','آسان','تازہ','پرانا'],
  ['repair','mend','spoil','paint','throw','ضرورت','حاجت','آسائش','آس','اطمینان'],
] as const
const verbs=[
  ['writes','write','wrote','writing','جاتی ہے','جاتے ہیں','گیا تھا','جا رہا ہے'],
  ['reads','read','reading','have read','پڑھتی ہے','پڑھتے ہیں','پڑھا تھا','پڑھ رہا ہے'],
  ['visits','visit','visited','visiting','کھیلتی ہے','کھیلتے ہیں','کھیلا تھا','کھیل رہا ہے'],
  ['helps','help','helped','helping','لکھتی ہے','لکھتے ہیں','لکھا تھا','لکھ رہا ہے'],
  ['records','record','recorded','recording','سنتی ہے','سنتے ہیں','سنا تھا','سن رہا ہے'],
  ['plans','plan','planned','planning','دیکھتی ہے','دیکھتے ہیں','دیکھا تھا','دیکھ رہا ہے'],
  ['shares','share','shared','sharing','سمجھتی ہے','سمجھتے ہیں','سمجھا تھا','سمجھ رہا ہے'],
  ['cleans','clean','cleaned','cleaning','بولتی ہے','بولتے ہیں','بولا تھا','بول رہا ہے'],
  ['checks','check','checked','checking','سیکھتی ہے','سیکھتے ہیں','سیکھا تھا','سیکھ رہا ہے'],
  ['collects','collect','collected','collecting','سوچتی ہے','سوچتے ہیں','سوچا تھا','سوچ رہا ہے'],
  ['waters','water','watered','watering','پہنچتی ہے','پہنچتے ہیں','پہنچا تھا','پہنچ رہا ہے'],
  ['attends','attend','attended','attending','چلتی ہے','چلتے ہیں','چلا تھا','چل رہا ہے'],
] as const
const shortTypes=['comprehension','grammar','vocabulary','translation','short','short']
const urduShortTypes=['comprehension','prose','poetry','grammar','short','short']
const longTypes=['comprehension','long','long','translation','letter','essay']
const urduLongTypes=['comprehension','prose','poetry','grammar','application','essay']

function languageContent(strand:number,index:number,lang:'en'|'ur') {
  const [theme,urTheme]=themes[index]
  const [word,...enOptions]=words[index].slice(0,5)
  const [urWord,...urOptions]=words[index].slice(5)
  const verb=verbs[index]
  const enPassage='For '+theme+', Amina’s group invited neighbours to suggest one improvement each. They recorded the suggestions, chose a low-cost first step and agreed to review it after two weeks. The record helped them explain why they chose that step.'
  const urPassage=urTheme+' کے لیے آمنہ کی جماعت نے پڑوسیوں سے ایک ایک تجویز مانگی۔ انہوں نے تجاویز لکھیں، کم خرچ آغاز چنا اور دو ہفتے بعد کام کا جائزہ لینے کا فیصلہ کیا۔ تحریری ریکارڈ نے فیصلے کی وجہ سمجھانے میں مدد دی۔'
  const verse='جو کام آج ہو سکتا ہے، اسے کل پر نہ چھوڑ\nقدم قدم کی محنت سے نیا رستہ بھی کھلتا ہے\n'+urTheme+' کے لیے ہم مل کر قدم بڑھاتے ہیں'
  const english=[
    [enPassage+' How many improvements did each neighbour suggest?','Why was the written record useful?','Read the passage. (a) Explain how the group made its decision. (b) Suggest a fair way to judge the result after two weeks.'],
    ['Choose the verb that agrees with “she” in the simple present.','Rewrite using the negative form: She '+verb[0]+' in the afternoon.','Write three linked sentences about '+theme+' using simple past, present perfect and future tense. Underline each main verb.'],
    ['Choose the closest meaning of “'+word+'”.','Use “'+word+'” in a sentence about '+theme+' so its meaning is clear.','Write a short paragraph about '+theme+' using “'+word+'” and its antonym in clearly different contexts.'],
    ['Choose the closest English translation for “'+urWord+'” in a note about '+theme+'.','Translate into English: جماعت نے '+urTheme+' کے بارے میں ایک مختصر رپورٹ لکھی۔','Translate into Urdu: Our class discussed '+theme+'. Each member shared a different idea. We chose one idea and wrote down the reasons for our decision.'],
    ['Which opening is most suitable for a formal request about '+theme+'?','Write a subject line and one polite request sentence for a letter about '+theme+'.','Write a formal letter to your headteacher asking for permission to arrange '+theme+'. Explain your purpose, timing and responsibilities.'],
    ['Which sentence gives a focused essay topic about '+theme+'?','Write a topic sentence and one supporting point for a paragraph about '+theme+'.','Write 120–160 words on how '+theme+' could benefit students. Include a clear argument, one example and a practical suggestion.'],
  ][strand]
  const urdu=[
    [urPassage+' ہر پڑوسی سے کتنی تجاویز مانگی گئیں؟','تحریری ریکارڈ کیوں مفید رہا؟','عبارت پڑھیں۔ (الف) فیصلہ کرنے کا طریقہ بیان کریں۔ (ب) دو ہفتے بعد نتیجہ جانچنے کی ایک منصفانہ صورت تجویز کریں۔'],
    ['“'+urWord+'” کا قریب ترین مفہوم چنیں۔','ایک جملے میں بتائیں کہ '+urTheme+' سے متعلق عبارت کا مرکزی خیال کیا ہے۔','عبارت کا خلاصہ اپنے الفاظ میں لکھیں۔ کام کو قابلِ عمل بنانے والے دو اقدامات بتائیں۔'],
    ['شعری سطر میں “قدم قدم کی محنت” کس خیال کی طرف اشارہ کرتی ہے؟','شعر میں آج اور کل کا فرق اپنے الفاظ میں سمجھائیں۔','شعر کی تشریح کریں اور '+urTheme+' سے ایک مثال دے کر مرکزی خیال واضح کریں۔'],
    ['سادہ حال میں “وہ لڑکی روزانہ” کے بعد درست فعل منتخب کریں۔','اس جملے کا منفی بنائیں: وہ لڑکی روزانہ '+verb[4]+'۔',''+urTheme+' کے بارے میں ماضی، حال اور مستقبل کے تین مربوط جملے لکھیں اور فعل کی نشان دہی کریں۔'],
    [''+urTheme+' کے لیے رسمی درخواست کا موزوں آغاز کون سا ہے؟',''+urTheme+' کی درخواست کے لیے عنوان اور ایک مؤدبانہ جملہ لکھیں۔','صدر مدرس کو '+urTheme+' منعقد کرنے کی اجازت کے لیے درخواست لکھیں۔ مقصد، دن اور ذمہ داریاں بتائیں۔'],
    [''+urTheme+' پر مضمون کے لیے واضح مرکزی خیال کون سا ہے؟',''+urTheme+' پر پیراگراف کا آغاز اور ایک مددگار نکتہ لکھیں۔',''+urTheme+' کے طلبہ پر اثرات پر 120 سے 160 الفاظ لکھیں۔ دلیل، مثال اور ایک تجویز شامل کریں۔'],
  ][strand]
  const translations=['effort','happiness','brave','silence','expert','beginning','correct','near','generosity','light','difficult','need']
  const alternatives=[['rest','delay','noise'],['sadness','journey','question'],['afraid','slow','quiet'],['uproar','heat','brightness'],
    ['stranger','traveller','thirsty'],['ending','edge','dream'],['wrong','soft','hard'],['far','deep','open'],
    ['stinginess','haste','pride'],['darkness','cold','cloud'],['easy','fresh','old'],['comfort','hope','satisfaction']]
  const enAnswers=[
    ['One','Two','Three','None'],verb.slice(0,4),enOptions,[translations[index],...alternatives[index]],
    ['Dear Headteacher, may we ask permission?','Hey, do this now.','Guess what happened!','See you soon.'],
    [theme+' can help students build practical skills.','Something happened once.','I have no point to make.','This sentence is about nothing.'],
  ][strand]
  const urAnswers=[
    ['ایک','دو','تین','کوئی نہیں'],urOptions,['مسلسل کوشش','بے وجہ تاخیر','شور شرابہ','صرف آرام'],verb.slice(4),
    ['محترم صدر مدرس صاحب، گزارش ہے کہ اجازت عنایت فرمائیں۔','ارے، یہ کام کر دیں۔','پھر ملیں گے۔','کچھ بھی لکھ دیں۔'],
    [urTheme+' طلبہ کو عملی تجربہ دیتا ہے۔','کچھ ہوا اور بس۔','اس میں کوئی موضوع نہیں۔','یہ نامکمل بات ہے۔'],
  ][strand]
  return { prompts:lang==='en'?english:urdu,options:lang==='en'?enAnswers:urAnswers,
    context:strand===0?[lang==='en'?enPassage:urPassage]:lang==='ur'&&strand===2?[verse]:lang==='ur'&&strand===1?[urPassage]:[] }
}

export function originalQuestions(catalogueId:string,variant:Question['medium']):Question[] {
  const catalog=practiceCatalogues.find(item=>item.id===catalogueId)
  if(!catalog) return []
  if(catalog.subject!=='mathematics'&&variant!==(catalog.subject==='english'?'en':'ur')) return []
  return catalog.chapters.flatMap((chapter,strand)=>themes.flatMap((_,index)=>{
    const n=index+3
    const diff=(['easy','medium','hard'] as const)[index%3]
    const language=variant==='ur'?'ur':'en'
    const base:Pick<Question,'catalogue'|'revision'|'medium'|'refs'|'difficulty'|'provenance'|'verification'|'reuse'>={catalogue:catalog.id,revision:1,medium:variant,refs:[{chapter:chapter.id}],difficulty:diff,
      provenance:'original',verification:'reviewed',reuse:'original'}
    const item=mathItem(strand,n)
    const mathPrompt=(which:number,lang:'en'|'ur'):Block[]=>{
      if(which>0) return [text((which===1?item.short:item.long)[lang==='en'?0:1],lang)]
      if(!item.expression) return [text(lang==='en'?item.en:item.ur,lang)]
      return [text(lang==='en'?item.en:item.ur,lang),item.expression]
    }
    const lang=languageContent(strand,index,language)
    return [0,1,2].map(which=>{
      const equivalent=catalog.subject+'-'+(strand+1)+'-'+index+'-'+which
      const mathBody=variant==='bilingual'?[...mathPrompt(which,'en'),...mathPrompt(which,'ur')]:mathPrompt(which,language)
      const body=catalog.subject==='mathematics'?mathBody:[
        ...(which===0&&strand===0?[]:lang.context.map(value=>text(value,language))),text(lang.prompts[which],language),
      ]
      const options=catalog.subject==='mathematics'?[item.answer,item.answer+1,item.answer+2,item.answer+3].map(value=>[text(String(value))]):
        lang.options.map(value=>[text(value,language)])
      const type=which===0?'mcq':catalog.subject==='mathematics'?(which===1?'short':'long'):
        (catalog.subject==='urdu'?(which===1?urduShortTypes:urduLongTypes):(which===1?shortTypes:longTypes))[strand]
      return {...base,id:equivalent+'-'+variant,equivalent,type,marks:[1,2,5][which],body,
        ...(which===0?{options,answer:0}:{})} satisfies Question
    })
  }))
}
