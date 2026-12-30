import type { Block, Catalogue, Question } from '../../shared/assessment/schema'
import { mathUnitTitles } from './exclusions'

type LanguagePair=readonly [string,string]
type Task={mcq:LanguagePair;short:LanguagePair;long:LanguagePair;answer:number;notation?:Block}
type Builder=(n:number)=>Task
const wrap=(s:string)=>'\u2066'+s+'\u2069'
const builders:Builder[]=[
  n=>({
    mcq:[`Find the real part of (${n} + 2i) + (3 − i).`,`${wrap(`(${n} + 2i) + (3 − i)`)} کا حقیقی حصہ معلوم کریں۔`],
    answer:n+3,
    short:[`Add (${n} + 4i) and (2 − 5i). Identify the imaginary coefficient.`,`${wrap(`${n} + 4i`)} اور ${wrap('2 − 5i')} جمع کریں۔ موہومی ضریب بتائیں۔`],
    long:[`Expand (${n} + i)(2 − 3i). Give its real and imaginary parts, then verify your result by multiplying its conjugate factors.`,
      `${wrap(`(${n} + i)(2 − 3i)`)} کو کھولیں۔ حقیقی اور موہومی حصے لکھیں، پھر اجزائے ضرب کے مرافق لے کر حاصل کی جانچ کریں۔`],
  }),
  n=>({
    mcq:[`What is the greater root of x² − ${n+1}x + ${n} = 0?`,`${wrap(`x² − ${n+1}x + ${n} = 0`)} کا بڑا جذر کیا ہے؟`],
    answer:n,
    short:[`Compute the discriminant of x² − ${n+2}x + 2 = 0 and state the nature of the roots.`,
      `${wrap(`x² − ${n+2}x + 2 = 0`)} کا ممیز نکالیں اور جذروں کی نوعیت بتائیں۔`],
    long:[`Solve 2x² + ${2*n}x − 7 = 0 by completing the square and check the sum of the two roots.`,
      `${wrap(`2x² + ${2*n}x − 7 = 0`)} کو مربع مکمل کر کے حل کریں اور دونوں جذروں کے مجموعے کی جانچ کریں۔`],
  }),
  n=>({
    mcq:['Evaluate the determinant shown.','دیا گیا محدد معلوم کریں۔'],
    answer:3*n-2,
    notation:{format:'math',expression:{kind:'determinant',rows:[[String(n),'1'],['2','3']]}},
    short:[`Write the transpose of the 2 × 2 matrix with rows (${n}, 3) and (2, 4).`,
      `سطریں ${wrap(`(${n}, 3)`)} اور ${wrap('(2, 4)')} رکھنے والے میٹرکس کا معکوسِ ترتیب لکھیں۔`],
    long:[`For the matrix with rows (${n}, 1) and (1, 2), calculate its determinant and find its inverse. Check by multiplying.`,
      `سطریں ${wrap(`(${n}, 1)`)} اور ${wrap('(1, 2)')} رکھنے والے میٹرکس کا محدد اور معکوس معلوم کریں۔ ضرب سے جانچ کریں۔`],
  }),
  n=>({
    mcq:[`If f(x) = ${n}x + 2, what is f(5)?`,`اگر ${wrap(`f(x) = ${n}x + 2`)} ہو تو ${wrap('f(5)')} کیا ہے؟`],
    answer:n*5+2,
    short:[`Give the range of f(x) = x² + ${n} on the domain {−3, 0, 2}.`,
      `تفاعل ${wrap(`f(x) = x² + ${n}`)} کا میدان دائرہ ${wrap('{−3, 0, 2}')} پر معلوم کریں۔`],
    long:[`Find the inverse of f(x) = ${n}x − 5. Show both compositions and state the domain and range of the inverse over the reals.`,
      `تفاعل ${wrap(`f(x) = ${n}x − 5`)} کا معکوس معلوم کریں۔ دونوں مرکب تفاعل دکھائیں اور حقیقی اعداد پر معکوس کا دائرہ اور میدان لکھیں۔`],
  }),
  n=>({
    mcq:[`For z ≠ 0, simplify (${n}z² + 2z)/z and evaluate at z = 3.`,
      `${wrap('z ≠ 0')} کے لیے ${wrap(`(${n}z² + 2z)/z`)} آسان کریں اور ${wrap('z = 3')} پر قیمت نکالیں۔`],
    answer:3*n+2,
    short:[`Reduce (x² − ${n*n})/(x − ${n}) and state the restriction.`,
      `${wrap(`(x² − ${n*n})/(x − ${n})`)} آسان کریں اور ناموزوں قدر بتائیں۔`],
    long:[`Combine 2/(t − ${n}) and 3/(t + ${n}) into one fraction. State both restrictions and verify your result at t = 0.`,
      `${wrap(`2/(t − ${n})`)} اور ${wrap(`3/(t + ${n})`)} کو ایک کسر بنائیں۔ دونوں ناموزوں قدریں لکھیں اور ${wrap('t = 0')} پر جانچ کریں۔`],
  }),
  n=>({
    mcq:[`Find the length of the vector (${6*n}, ${8*n}).`,`سمتیہ ${wrap(`(${6*n}, ${8*n})`)} کی لمبائی معلوم کریں۔`],
    answer:10*n,
    short:[`Add vectors (${n}, −4) and (3, ${n}). Give the components of the result.`,
      `سمتیے ${wrap(`(${n}, −4)`)} اور ${wrap(`(3, ${n})`)} جمع کریں اور حاصل کے اجزا لکھیں۔`],
    long:[`Let u = (${n}, 2) and v = (3, −1). Calculate 2u − v, then find its magnitude and explain why its magnitude is nonnegative.`,
      `فرض کریں ${wrap(`u = (${n}, 2)`)} اور ${wrap('v = (3, −1)')}۔ ${wrap('2u − v')} نکالیں، اس کی مقدار معلوم کریں اور بتائیں مقدار منفی کیوں نہیں ہے۔`],
  }),
  n=>({
    mcq:[`For a right triangle, the legs are ${5*n} and ${12*n} cm. Find its hypotenuse in cm.`,
      `قائم الزاویہ مثلث کے قائم اضلاع ${5*n} اور ${12*n} سینٹی میٹر ہیں۔ وتر سینٹی میٹر میں نکالیں۔`],
    answer:13*n,
    short:[`In a right triangle, the leg opposite θ is ${7*n} cm and the hypotenuse is ${25*n} cm. Find sin θ and cos θ.`,
      `قائم الزاویہ مثلث میں ${wrap('θ')} کا مقابل ضلع ${7*n} اور وتر ${25*n} سینٹی میٹر ہے۔ ${wrap('sin θ')} اور ${wrap('cos θ')} نکالیں۔`],
    long:[`From a point ${n*9} metres away on level ground, the angle of elevation to the top of a pole has tangent 4/3. Draw a diagram, calculate the height and find the corresponding sine.`,
      `ہموار زمین پر کھمبے سے ${n*9} میٹر دور نقطے سے اس کی چوٹی کے زاویۂ ارتفاع کا ٹینجنٹ ${wrap('4/3')} ہے۔ شکل بنائیں، بلندی اور متعلقہ سائن معلوم کریں۔`],
  }),
  n=>({
    mcq:[`A circle's radius is ${n+5} cm. How many centimetres long is its diameter?`,
      `دائرے کا رداس ${n+5} سینٹی میٹر ہے۔ قطر کتنے سینٹی میٹر ہے؟`],
    answer:2*(n+5),
    short:[`A chord is ${8*n} cm long in a circle of radius ${5*n} cm. Calculate its shortest distance from the centre.`,
      `رداس ${5*n} سینٹی میٹر کے دائرے میں وتر ${8*n} سینٹی میٹر ہے۔ مرکز سے وتر تک کم ترین فاصلہ نکالیں۔`],
    long:[`A chord lies ${8*n} cm from the centre of a circle of radius ${17*n} cm. Draw the perpendicular from the centre, find the chord length and explain how the perpendicular is used.`,
      `رداس ${17*n} سینٹی میٹر کے دائرے میں وتر مرکز سے ${8*n} سینٹی میٹر دور ہے۔ مرکز سے عمود کھینچیں، وتر کی لمبائی نکالیں اور عمود کا استعمال بتائیں۔`],
  }),
  n=>({
    mcq:[`A radius meets the tangent at the point of contact. Give their angle in degrees after adding ${n}° to it.`,
      `رداس نقطۂ تماس پر مماس سے ملتا ہے۔ ان کے زاویے میں ${n}° جمع کر کے درجوں میں جواب دیں۔`],
    answer:90+n,
    short:[`A tangent segment from P is ${4*n} cm and the radius is ${3*n} cm. Determine the distance from P to the centre.`,
      `نقطہ P سے مماس کا قطعہ ${4*n} اور رداس ${3*n} سینٹی میٹر ہے۔ نقطہ P سے مرکز کا فاصلہ نکالیں۔`],
    long:[`Point P is ${13*n} cm from the centre of a circle of radius ${5*n} cm. Draw both tangents from P and find the perimeter of the quadrilateral formed by P, both points of contact and the centre.`,
      `نقطہ P دائرے کے مرکز سے ${13*n} سینٹی میٹر دور ہے اور رداس ${5*n} سینٹی میٹر ہے۔ دونوں مماس بنائیں اور P، دونوں نقاطِ تماس اور مرکز سے بننے والے چوکور کا محیط نکالیں۔`],
  }),
  n=>({
    mcq:[`To construct a circle of diameter ${4*n} cm, what should the compass opening be in cm?`,
      `قطر ${4*n} سینٹی میٹر کا دائرہ بنانے کے لیے پرکار کتنے سینٹی میٹر کھولیں گے؟`],
    answer:2*n,
    short:[`Construct a circle of radius ${n} cm. Mark a diameter and its perpendicular bisector.`,
      `رداس ${n} سینٹی میٹر کا دائرہ بنائیں۔ ایک قطر اور اس کا عمودی منصف واضح کریں۔`],
    long:[`Using a ruler and compass, draw a circle of radius ${n} cm and construct a tangent at a marked point. Describe the construction and explain why the line is a tangent.`,
      `خط کش اور پرکار سے رداس ${n} سینٹی میٹر کا دائرہ بنائیں اور نشان زدہ نقطے پر مماس کی تعمیر کریں۔ تعمیر بیان کریں اور مماس ہونے کی وجہ بتائیں۔`],
  }),
  n=>({
    mcq:[`Find the mean of ${n}, ${n+3}, and ${n+6}.`,`اعداد ${n}، ${n+3} اور ${n+6} کا اوسط معلوم کریں۔`],
    answer:n+3,
    short:[`Find the median and range of ${n+7}, ${n+1}, ${n+5}, ${n+3}, ${n+3}.`,
      `اعداد ${n+7}، ${n+1}، ${n+5}، ${n+3} اور ${n+3} کا وسطانیہ اور پھیلاؤ نکالیں۔`],
    long:[`Two groups report ungrouped scores of (${n}, ${n+2}, ${n+4}) and (${n-1}, ${n+2}, ${n+5}). Calculate both means and population variances and compare the spreads.`,
      `دو گروہوں کے غیر گروہی اعداد ${wrap(`(${n}, ${n+2}, ${n+4})`)} اور ${wrap(`(${n-1}, ${n+2}, ${n+5})`)} ہیں۔ دونوں اوسط اور کل آبادی کے تغیرات نکال کر پھیلاؤ کا موازنہ کریں۔`],
  }),
  n=>({
    mcq:[`A bag has ${n} red counters and 7 blue counters. How many equally likely individual outcomes are possible when drawing one counter?`,
      `تھیلے میں ${n} سرخ اور 7 نیلی گوٹیاں ہیں۔ ایک گوٹی نکالنے کے کتنے یکساں امکان والے انفرادی نتائج ہیں؟`],
    answer:n+7,
    short:[`A spinner has ${n+4} equally likely sectors, of which 3 are shaded. Find the probability of not landing on a shaded sector.`,
      `چرخی کے ${n+4} یکساں امکان والے خانے ہیں جن میں 3 رنگین ہیں۔ رنگین خانے پر نہ رکنے کا احتمال نکالیں۔`],
    long:[`A card is drawn uniformly from cards numbered 1 to ${4*n}. Find the probability of a multiple of four, its complement and the probability of drawing either a multiple of four or the card numbered 1. Explain why the last two events used in the addition are mutually exclusive.`,
      `کارڈ 1 سے ${4*n} تک نمبر وار ہیں اور ایک کارڈ برابر امکان سے نکالا جاتا ہے۔ چار کے مضرب، اس کے متمم، اور چار کے مضرب یا کارڈ نمبر 1 نکلنے کے احتمالات نکالیں۔ جمع میں استعمال ہونے والے دونوں واقعات کے باہمی اخراج کی وجہ بتائیں۔`],
  }),
]

export const draftCatalogue:Catalogue={id:'math-1266-topic-drafts',subject:'mathematics',grade:10,
  jurisdiction:'Punjab, Pakistan — BISE Gujranwala',edition:'Notice 1266 topic drafts · textbook review pending',
  status:'practice',sources:[],chapters:mathUnitTitles.map((name,index)=>({id:'unit-'+(index+1),number:index+1,name,detail:[]})),
}

export function mathematicsDrafts(medium:Question['medium']):Question[] {
  const styles=['mcq','short','long'] as const
  const difficulties=['easy','medium','hard'] as const
  return builders.flatMap((build,chapter)=>[2,3,4,5].flatMap(n=>{
    const item=build(n)
    return styles.map((type,index)=>{
      const pair=item[type]
      const body:Block[]=medium==='bilingual'
        ?[{format:'text',lang:'en',text:pair[0]},{format:'text',lang:'ur',text:pair[1]}]
        :[{format:'text',lang:medium,text:pair[medium==='en'?0:1]}]
      if(type==='mcq'&&item.notation) body.push(item.notation)
      const equivalent='topic-draft-'+(chapter+1)+'-'+type+'-'+n
      return {id:equivalent+'-'+medium,equivalent,catalogue:draftCatalogue.id,type,medium,revision:1,
        refs:[{chapter:'unit-'+(chapter+1)}],difficulty:difficulties[index],
        marks:[1,2,4][index],body,provenance:'original',verification:'unverified',reuse:'original',
        ...(type==='mcq'?{answer:0,options:[0,-1,2,3].map(delta=>[{format:'text',lang:'en',text:String(item.answer+delta)}])}:{}),
      } satisfies Question
    })
  }))
}
