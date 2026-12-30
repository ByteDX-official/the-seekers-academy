import type { Block, Catalogue, Pattern, Question } from '../../shared/assessment/schema'
import { alignment, englishCatalogue, englishStart, unitRef, urduCatalogue, urduStart } from './textbooks'
import { companionQuestions, literatureSkills } from './language-skills'

type Lesson=[
  focus:string, wrong1:string, wrong2:string, wrong3:string,
  short:string, explain:string, apply:string,
]
// Original prompts refer to lesson ideas. They contain no reproduced textbook passage or exercise.
const english:Lesson[]=[
  ['Fair treatment of people with limited power','Winning an argument by shouting','Trading across the desert','Inventing a new writing system',
    'Why is protecting vulnerable people a community responsibility in this unit?',
    'How do rights and duties reinforce one another in two reforms discussed in Unit 1?',
    'Propose a fair way for a school to support a pupil without a family advocate. Relate it to one reform studied in Unit 1.'],
  ['Affection for Pakistan and responsibility towards it','Mockery of the landscape','Regret at learning a language','A technical explanation of trade',
    'Name two different ways affection for the homeland is conveyed in the poem.',
    'Describe how the speaker connects pride in the country with responsibility. Refer to two details in your own words.',
    'Write a response from a young citizen explaining how care for a public place can put the poem’s attitude into practice.'],
  ['Digital communication changes language across borders','Writing remains identical across platforms','Computers make geography irrelevant to every learner','Conversation cannot change vocabulary',
    'Explain one way digital communication can spread a new expression and one reason its meaning may change.',
    'Explain how global English can make collaboration easier while still leaving room for local expressions.',
    'Give an original example of a message that works for friends but could confuse an international audience. Rewrite and justify your changes.'],
  ['Taking responsibility for future environmental conditions','Making a city independent of clean water','Replacing evidence with guesses','Separating environmental issues from human decisions',
    'How can a personal choice contribute to a collective environmental result?',
    'Distinguish an immediate response to environmental harm from prevention. Connect both to the unit.',
    'Design a practical school campaign to reduce one source of emissions. Explain how its effect could be measured.'],
  ['Compassion revealed through costly choices','A race for the most valuable jewels','The success of keeping distance from poverty','A lesson on the cost of building statues',
    'How does the elevated position of the statue change what the Prince notices?',
    'How do the Prince and the Swallow influence each other’s decisions? Refer to one decision by each.',
    'Imagine a witness explaining why an act that looks like a loss in the story is actually valuable. Support the view using an event.'],
  ['Prevention and support in response to drug misuse','Promoting secrecy when a friend needs help','Treating one cause as the only explanation','Ignoring effects on families',
    'Explain the difference between addressing a risk factor and helping someone already affected by drug misuse.',
    'How can stigma make it harder to obtain help? Suggest two responses compatible with the unit.',
    'Write advice for a peer who is under pressure to experiment with drugs. Include a way to seek reliable help and one practical refusal.'],
  ['Using limited time deliberately','Learning to pause a clock','Choosing the longest route','Denying that choices affect future opportunities',
    'How does the poem encourage readers to think about a choice they make today?',
    'Explain how the poem’s advice differs from simply doing every task as fast as possible.',
    'Write a short reflection about changing one habit in response to the poem. Explain how you would measure progress.'],
  ['Healthier surroundings through reducing pollution and improving greenery','Assuming green paint improves air quality','Replacing parks with more traffic','Addressing every pollutant with the same action',
    'Explain one way a community can protect planted spaces while improving environmental conditions.',
    'Compare a measure that prevents pollution with a measure that reduces exposure to it. Link both to the unit.',
    'Make a case for one feasible change in the school grounds. Identify the environmental problem it addresses and one limitation.'],
  ['Choosing between alternatives under uncertainty','A map that guarantees the best route','Advice never to walk alone','The scientific classification of trees',
    'What does the speaker know about the two routes when deciding, and what remains uncertain?',
    'Explain the difference between the speaker’s immediate observation and the story the speaker imagines telling later.',
    'Show how two readers could disagree about whether the final reflection expresses satisfaction. Support both readings without quoting.'],
  ['Learning through action in the present','Avoiding help until a reward is promised','Choosing the most expensive gift','Making every decision by prediction',
    'Why is helping someone now different from knowing in advance how everything will turn out?',
    'Explain how an encounter in the story helps the main character understand the relationship between attention and action.',
    'Invent a modern situation in which someone learns through helping rather than through being told an answer. Compare it with an event from the unit.'],
]

const urdu:Lesson[]=[
  ['اللہ تعالیٰ کی حمد اور شکر','سفری واقعات','کھیل کے قوانین','تجارت کی بحث',
    'حمد میں نعمت کا ذکر اور شکر کا اظہار کس طرح جڑتے ہیں؟',
    'نظم میں عقیدت پیدا کرنے کے دو اسلوبی طریقوں پر اپنے لفظوں میں بات کریں۔',
    'طالب علم کی روزمرہ زندگی سے شکر کی دو مثالیں دیں اور انھیں نظم کے خیال سے ملائیں۔'],
  ['رسولِ اکرم ﷺ سے محبت اور عقیدت','قدرتی وسائل کی تقسیم','حساب کا قاعدہ','تاریخی نقشے کی تشریح',
    'نعت اور عمومی تعریف کے مقصد میں کیا فرق ہے؟',
    'نظم کی ایک خاص کیفیت بیان کریں اور بتائیں کہ لفظوں کے چناؤ سے وہ کس طرح ظاہر ہوتی ہے۔',
    'نعت کے مطالعے کی بنیاد پر سمجھائیں کہ عقیدت کا تعلق کردار سے کیوں ہو سکتا ہے۔'],
  ['عمل میں ظاہر ہونے والا حسنِ اخلاق','صرف ظاہری وقار','صرف ذاتی نفع','بے جا سختی',
    'سبق سے واضح کریں کہ ایک اخلاقی عادت اور ایک اتفاقی نیکی میں کیا فرق ہے۔',
    'سبق کے دو واقعات اپنے الفاظ میں بیان کر کے بتائیں کہ وہ رویے کے بارے میں کیا سکھاتے ہیں۔',
    'کسی جماعتی اختلاف میں انصاف اور نرم لہجے کو ساتھ استعمال کرنے کی مثال دیں۔'],
  ['بچپن کی تربیت اور شخصیت','زمین کی پیمائش','موسموں کی پیش گوئی','شاعری کی بحریں',
    'سبق کے مطابق گھر کے ماحول نے سر سید کی تربیت میں کیا کردار ادا کیا؟',
    'سر سید کی ابتدائی زندگی کے دو مشاہدے بیان کر کے شخصیت کی تشکیل سے ان کا تعلق واضح کریں۔',
    'اپنی زندگی سے کوئی مثال پیش کر کے بتائیں کہ تربیت کا ایک تجربہ بعد کے فیصلوں پر کیسے اثر ڈال سکتا ہے۔'],
  ['قوم کے لیے مفید کردار اور خدمت','جنگل میں شکار','اعداد کا حساب','خط کے رسمی آداب',
    'عنوان میں خدمت اور اجتماعی فائدے کے درمیان کیا ربط بنتا ہے؟',
    'سبق کے دو واقعات کی مدد سے اس کے مرکزی کردار کے بارے میں اپنا استدلال لکھیں۔',
    'کسی واقف صورتِ حال سے ایک مثال دیں جہاں خدمت کرنا صرف مشہور ہونے سے مختلف ہو۔'],
  ['مداری لال کی رقابت اور اس کے اخلاقی نتائج','رسمی درخواست لکھنے کا طریقہ','موسم کی پیش گوئی','قافیہ اور ردیف کی گنتی',
    'مداری لال کو سبودھ چندر کی تقرری کی خبر سے خوشی کیوں نہیں ہوئی؟',
    'افسانے کے آغاز میں دونوں کرداروں کے ماضی کو بیان کرنے سے ان کے موجودہ تعلق کی کیا وضاحت ہوتی ہے؟',
    'مداری لال کے کسی ایک فیصلے اور اس کے نتیجے کو افسانہ کفّارہ سے مثال دے کر بیان کریں۔'],
  ['مزاحیہ بیان کے ذریعے روزمرہ رویوں کا مشاہدہ','تمام مکالموں کو ہدایات سمجھنا','تعریفوں کی فہرست بنانا','اعداد سے نتیجہ نکالنا',
    'سبق کے کسی ایک واقعے میں مبالغہ یا غیر متوقع ردِعمل مزاح کیسے پیدا کرتا ہے؟',
    'راوی کا انداز قاری کو ہنسنے کے ساتھ سوچنے پر کس طرح آمادہ کرتا ہے؟',
    'روزمرہ کا کوئی نیا واقعہ مزاحیہ انداز میں لکھیں اور بتائیں کس حربے سے مزاح پیدا کیا۔'],
  ['دوستی کے اثرات اور کرداروں کی آزمائش','دریاؤں کی اقسام','خرید و فروخت کا قانون','جمع اور واحد کی فہرست',
    'کہانی میں دوستی صرف دعوے کے بجائے عمل سے کس طرح واضح ہوتی ہے؟',
    'کرداروں کے کسی فیصلے اور اس کے نتیجے کا ربط دو واقعات سے واضح کریں۔',
    'ایک مختصر نیا مکالمہ لکھیں جو کہانی کے اخلاقی سوال کو کسی جماعتی صورتِ حال میں دکھائے۔'],
  ['گاؤں کی اجتماعی زندگی اور وابستگی','صرف شہری ٹریفک','زبانوں کی درجہ بندی','تجربہ گاہ کی حفاظت',
    'راوی کے لیے گاؤں محض رہنے کی جگہ سے بڑھ کر کیسے ہے؟',
    'گاؤں کی دو سماجی خصوصیات بیان کریں اور سمجھائیں کہ وہ راوی کی وابستگی سے کیسے جڑتی ہیں۔',
    'اپنے علاقے کا ایک منظر بیان کریں اور اس کا سبق میں دکھائے گئے ماحول سے تقابل کریں۔'],
  ['قدیم تہذیب اور اس کے تاریخی نشانات','جدید موبائل کے پرزے','کوئی بے سیاق حساب','فٹ بال کے نتائج',
    'سبق کے عنوان میں مقام اور تاریخ کا تعلق اپنے الفاظ میں بیان کریں۔',
    'کسی تاریخی عمارت کے بارے میں بیان اور ثبوت کے فرق کو سبق کی مدد سے واضح کریں۔',
    'مقامی تاریخی مقام کے بارے میں تین اصل سوال تجویز کریں جو کسی محقق کے کام آ سکیں۔'],
  ['بزرگوں کی تنہائی اور سماجی ذمہ داری','جسمانی ورزش کے قواعد','نئے الفاظ کی ہجے','کھیتی کا جدول',
    'سبق میں تنہائی کا اظہار کس صورت میں ہوتا ہے؟ ایک مثال اپنے الفاظ میں دیں۔',
    'کم از کم دو واقعات سے بتائیں کہ خاندان اور سماج کی ذمہ داریاں یہاں کیسے سامنے آتی ہیں۔',
    'بزرگ پڑوسی کی عملی مدد کا ایسا طریقہ تجویز کریں جو اس کے وقار کا احترام بھی کرے۔'],
  ['ذریعۂ تعلیم کا فہم اور زبان سے تعلق','جملوں میں صرف حروف کی گنتی','موسم کا حال','آواز کی پیمائش',
    'ذریعۂ تعلیم اور بطور مضمون زبان سیکھنے میں کیا فرق ہے؟',
    'سبق کے مطابق زبان سیکھنے اور زبان میں کوئی دوسرا مضمون سمجھنے کے مسائل پر الگ الگ بات کریں۔',
    'دو زبانیں استعمال کرنے والی جماعت کے لیے فہم بہتر کرنے کی دو عملی تجاویز لکھیں۔'],
  ['انسانی رویوں کا تنوع اور ان کا تضاد','ایک تاریخی سال کی پیش گوئی','صرف ایک فرد کی سوانح','سائنس کی اصطلاحوں کی فہرست',
    'شاعر مختلف طرح کے انسانوں کو ایک نظم میں جمع کر کے کیا اثر پیدا کرتا ہے؟',
    'نظم میں دو رویوں کا تضاد بیان کریں اور اس کی معنویت واضح کریں۔',
    'اپنے معاشرے سے ایک اصل مثال دیں جو نظم کے کسی تضاد کو سمجھنے میں مدد دے۔'],
  ['صبح کے ظہور کی تصویری کیفیت','زبانوں کی فہرست سازی','شہر کے نظام کی رپورٹ','گنتی کا سبق',
    'شاعر تبدیلی کا احساس کس طرح پیدا کرتا ہے؟ کسی پیکر کو اپنے لفظوں میں بیان کریں۔',
    'روشنی اور تاریکی کے بدلتے تعلق کو نظم کے ماحول سے جوڑ کر واضح کریں۔',
    'اپنی دیکھی ہوئی صبح کو تین اصل جملوں میں بیان کریں اور اس کے انداز کا نظم سے تقابل کریں۔'],
  ['نوجوانوں میں عمل اور خود شناسی کی تحریک','جلد بازی کی تعریف','تنہائی میں علم سے فرار','صرف ماضی کا کیلنڈر',
    'نوجوانوں سے براہِ راست خطاب نظم میں کیا اثر پیدا کرتا ہے؟',
    'نظم میں عمل اور خود شناسی کے تعلق کو دو خیالات کی مدد سے واضح کریں۔',
    'نوجوان قارئین کے لیے نظم کی دعوت پر ایک مختصر جواب لکھیں جس میں قابلِ عمل قدم شامل ہو۔'],
  ['روزمرہ کے معاملات کو نئے اور مزاحیہ زاویے سے دیکھنا','تاریخی سن ترتیب دینا','کسر کا حساب لگانا','صرف مقامات کی ہجے کرنا',
    'عنوان قاری کی توقع کو کس طرح متاثر کرتا ہے؟',
    'نظم میں مزاح اور مشاہدے کی ایک ایک مثال اپنے الفاظ میں دے کر ان کا فرق بتائیں۔',
    'روزمرہ زندگی کی کوئی نئی بے ترتیبی مزاحیہ پیراگراف میں لکھیں اور اس کی وجہ بتائیں۔'],
  ['تجربات کو علامتی پیکروں سے دیکھنا','واقعات کی سرکاری رپورٹ','صرف ایک قافیہ یاد کرنا','کھیل کے اصول بتانا',
    'غزل کا کوئی ایک پیکر اپنے لفظوں میں بیان کریں اور اس کا تاثر بتائیں۔',
    'غزل میں ظاہری منظر اور باطنی کیفیت کے تعلق کی وضاحت دو اشعار کے مفہوم سے کریں۔',
    'اپنے ماحول کی ایک نئی علامت تجویز کریں جو غزل کی کسی کیفیت کو سمجھا سکے۔'],
  ['جذبات اور بے اثری کا اظہار','سائنسی طریقے کی فہرست','گرامر کی جماعت بندی','بازار کی خبر',
    'غزل میں بے اثری اور توقع کے درمیان کیا فرق محسوس ہوتا ہے؟',
    'ایک شعر کے مفہوم سے بتائیں کہ جذبے کا اظہار لفظی بیان سے زیادہ معنی کیسے دیتا ہے۔',
    'ایک نیا مختصر مکالمہ لکھیں جو توقع پوری نہ ہونے کی کیفیت دکھائے۔ پھر اس کیفیت کو غزل کے مطالعے سے جوڑیں۔'],
  ['مشکل حالات میں تخلیقی عمل جاری رکھنا','محض فتح کا جشن','سمندر کی پیمائش','دریا کا نقشہ',
    'مشقت اور مشقِ سخن کو ساتھ رکھنے سے کیا معنوی اثر پیدا ہوتا ہے؟',
    'غزل کے دو خیالات سے مشکلات اور استقامت کا تعلق واضح کریں۔',
    'اپنی مثال سے بتائیں کہ کسی پابندی میں تخلیقی مشق جاری رکھنا کیسے ممکن ہوتا ہے۔'],
  ['جذبے کے اظہار میں زبان کا کردار','صحرا کی پیمائش','برقی قاعدے کی فہرست','کام کے اوقات کا جدول',
    'غزل میں اظہار اور خاموشی کے بارے میں اپنا تاثر دلیل سے بیان کریں۔',
    'غزل کے دو مختلف اشعار کے مفہوم کا تقابل کریں اور کوئی مشترک احساس واضح کریں۔',
    'جذبے کی بالواسطہ ترجمانی کے لیے ایک نئی روزمرہ تمثیل لکھیں۔'],
]

function reviewedLesson(catalogue:Catalogue,number:number,pages:string,lesson:Lesson):Question[] {
  const lang=catalogue.subject==='urdu'?'ur':'en'
  const isUrdu=lang==='ur'
  const [focus,...details]=lesson
  const [wrong1,wrong2,wrong3,short,explain,apply]=details
  const block=(text:string):Block=>({format:'text',lang,text})
  const create=(slug:string,type:string,marks:number,stem:string,difficulty:Question['difficulty']):Question=>{
    const id=`p27-${catalogue.subject}-u${number}-${slug}`
    return {id,equivalent:id,catalogue:catalogue.id,revision:1,medium:lang,refs:[unitRef(number)],type,marks,difficulty,
      body:[block(stem)],provenance:'original',reuse:'original',verification:'reviewed',alignment:alignment(catalogue,pages)}
  }
  return [
    {...create('theme','mcq',1,isUrdu?'اس سبق یا کلام کے مطالعے کے لیے کون سا موضوع سب سے موزوں ہے؟':
      'Which focus is most suitable when discussing this unit?', 'easy'),
      options:[focus,wrong1,wrong2,wrong3].map(value=>[block(value)]),answer:0},
    create('explain','short',2,short,'medium'),
    create('connection','long',5,explain,'hard'),
    create('application','writing',5,apply,'hard'),
    ...literatureSkills(catalogue,number,short,explain,pages),
  ]
}

export function reviewedEnglish() {
  return [...english.flatMap((lesson,index)=>reviewedLesson(englishCatalogue,index+1,
    'Printed p. '+englishStart(index+1)+' onwards within Unit '+(index+1),lesson)),...companionQuestions(englishCatalogue)]
}
export function reviewedUrdu() {
  return [...urdu.flatMap((lesson,index)=>reviewedLesson(urduCatalogue,index+1,
    'Printed p. '+urduStart(index+1)+' onwards within lesson '+(index+1),lesson)),...companionQuestions(urduCatalogue)]
}

export const lessonCheck:Pattern={title:'Textbook lesson review · 8 marks',duration:25,kind:'custom',sections:[
  {title:'Objective',instructions:'',groups:[{types:['mcq'],count:1,attempt:1,marks:1,chapters:[]}]},
  {title:'Subjective',instructions:'Answer in your own words. Refer to the assigned lessons.',groups:[
    {types:['short'],count:1,attempt:1,marks:2,chapters:[]},
    {types:['long','writing'],count:1,attempt:1,marks:5,chapters:[]},
  ]},
]}
