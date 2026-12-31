import type { Block, Coordinate, Pattern, Question } from '../../shared/assessment/schema'
import { mathExclusions } from './exclusions'
import { mathematicsDrafts } from './math-drafts'
import { addedMathCoordinates, mathExerciseQuestions } from './math-exercise-bank'
import { mathPattern } from './patterns'
import { alignment, mathCatalogue, scope2027, syllabus1266, unitRef } from './textbooks'

type Anchor=[topic:string, pages:string, exercise?:string, subtopic?:string]
type UnitAnchors=[Anchor,Anchor,Anchor]
// Each entry is a curriculum link for original work. It is never an attribution to a textbook question.
const anchors:UnitAnchors[]=[
  [['complex-addition','3–6','ex-1-1'],['complex-addition','3–6','ex-1-1'],['complex-multiplication','6–8','ex-1-2']],
  [['factoring-quadratics','23–24','ex-2-1'],['quadratic-discriminant','37–38','ex-2-4'],['completing-the-square','24–26','ex-2-1']],
  [['two-by-two-determinants','65–66','ex-3-5'],['transpose','51–53','ex-3-2'],['invertible-matrices','66–69','ex-3-5']],
  [['function-values','82–84','ex-4-1'],['domain-and-range','82–84','ex-4-1'],['inverse-functions','85–88','ex-4-2']],
  [['reducing-fractions','97–98','ex-5-1'],['reducing-fractions','97–98','ex-5-1'],['adding-fractions','98–100','ex-5-2']],
  [['vector-magnitude','113–115','ex-6-1'],['vector-addition','117–118','ex-6-2'],['vector-operations','113–118','ex-6-2']],
  [['right-triangle-ratios','126–130','ex-7-1'],['right-triangle-ratios','126–130','ex-7-1'],['oblique-triangle-rules','131–134','ex-7-2']],
  [['radius-and-chord','144–148','ex-8-1'],['radius-and-chord','144–148','ex-8-1'],['radius-and-chord','144–148','ex-8-1']],
  [['tangent-radius','156–159','ex-9-1'],['tangent-radius','156–159','ex-9-1'],['equal-tangents','157–159','ex-9-1']],
  [['constructing-circles','169–170','ex-10-1'],['constructing-circles','169–170','ex-10-1'],['constructing-tangents','172–174','ex-10-2']],
  [['arithmetic-mean','187–188'],['ungrouped-median','182–183','ex-11-1'],['ungrouped-variance','189–190','ex-11-2']],
  [['equally-likely-outcomes','197–200','ex-12-1'],['complementary-events','200–204','ex-12-1'],
    ['section-12-2','204–207','ex-12-2','mutually-exclusive-events']],
]
type ExerciseIndex=[number, string[]]
const exercises:ExerciseIndex[]=[
  [1,['1-1','1-2','1-3','1-4']], [2,['2-1','2-2','2-3','2-4','2-5','2-6','2-7']],
  [3,['3-1','3-2','3-3','3-4','3-5','3-6']], [4,['4-1','4-2','4-3']], [5,['5-1','5-2','5-3','5-4','5-5']],
  [6,['6-1','6-2','6-3']], [7,['7-1','7-2','7-3','7-4']], [8,['8-1','8-2']], [9,['9-1','9-2']],
  [10,['10-1','10-2']], [11,['11-1','11-2']], [12,['12-1','12-2','12-3']],
]
function ref(unit:number,anchor:Anchor):Coordinate {
  const [topic,,exercise,subtopic]=anchor
  return {...unitRef(unit),topic,...(exercise?{exercise}:{}),...(subtopic?{subtopic}:{})}
}
const fullBookOnly=ref(2,['section-2-7','43–45','ex-2-7'])
const rootRelations:Anchor=['quadratic-root-relations','41–42','ex-2-6']
const anchored=[...addedMathCoordinates,...anchors.flatMap((types,index)=>types.map(anchor=>ref(index+1,anchor))),ref(2,rootRelations)]
const topicRefs=[...new Map(anchored.map(value=>[JSON.stringify(value),value])).values()]
// Retained textbook topics used to resolve specific items on pages shared with omitted topics.
const reviewedTextbookTopics=[
  {...unitRef(2),topic:'quadratic-standard-form'},
  {...unitRef(2),topic:'quadratic-formula'},
  {...unitRef(2),topic:'changing-the-subject-of-formula'},
  {...unitRef(4),topic:'section-4-2'},
  {...unitRef(4),topic:'section-4-3'},
  {...unitRef(4),topic:'section-4-4'},
]
// Source coordinates appear once. The exercise parent references support exercise-wide selection.
export const mathematicsCatalogue=mathCatalogue([
  ...new Map([...topicRefs,...topicRefs.filter(value=>value.exercise).map(({chapter,topic,subtopic})=>({chapter,topic,...(subtopic?{subtopic}:{})}))]
    .map(value=>[JSON.stringify(value),value])).values(),
  fullBookOnly,...reviewedTextbookTopics,...exercises.flatMap(([unit,ids])=>[
    {...unitRef(unit),section:'worked-examples'},
    ...[...ids.map(id=>'ex-'+id),'review-'+unit].map(exercise=>({...unitRef(unit),exercise})),
  ]),
])
export const mathematicsSyllabus=syllabus1266(mathematicsCatalogue,[...topicRefs,...topicRefs.map(({chapter,topic,subtopic})=>({chapter,topic,subtopic}))],
  mathExclusions.map(({ref,printedPages})=>{
    const [first,last]=printedPages?.split('–').map(Number)??[]
    return {ref,effect:'exclude',...(ref.exercise||ref.section==='worked-examples'?{referenceOnly:true as const}:{}),
      ...(ref.topic&&first?{sourcePages:[first,last??first] as [number,number]}:{})}
  }))
export const mathematicsBoardPattern:Pattern={...mathPattern,kind:'board',title:'Mathematics · PECTAA pairing 1266 · 75 marks',
  official:{source:'pectaa-1266-mathematics-pairing',scope:scope2027(mathematicsCatalogue),revision:'1266'}}

function finished(item:Question,unit:number,anchor:Anchor):Question {
  return {...item,id:'p27-'+item.id,catalogue:mathematicsCatalogue.id,refs:[ref(unit,anchor)],
    alignment:alignment(mathematicsCatalogue,'Printed pp. '+anchor[1]),verification:'reviewed'}
}
type Task={stem:string;answer?:number;equation?:Block}
type TaskFamily=(seed:number)=>[Task,Task,Task]
const families:TaskFamily[]=[
  n=>[{stem:`Find the imaginary coefficient in (${n} + 5i) − (3 + 2i).`,answer:3},
    {stem:`Subtract (5 − ${n}i) from (2 + 7i). Identify both coefficients.`},
    {stem:`Find the product of (${n} + 3i) and (2 − i). Subtract (4 − 3i) from the result and identify the final real and imaginary parts.`}],
  n=>[{stem:`Which is the positive root of x² + 2x − ${n*(n+2)} = 0?`,answer:n},
    {stem:`Find the discriminant and number of distinct real roots of x² − ${2*n}x + ${n*n+1} = 0.`},
    {stem:`Solve x² − ${2*n}x − 5 = 0 by completing the square. Verify one solution by substitution.`}],
  n=>[{stem:`Find the determinant of the matrix shown.`,equation:{format:'math',expression:{kind:'determinant',rows:[[String(n),'4'],['3','5']]}},answer:5*n-12},
    {stem:`For the matrix with rows (${n}, 0, 6) and (2, 9, −3), give its transpose and the dimensions before and after transposition.`},
    {stem:`Find the inverse of the matrix with rows (${n}, 2) and (3, 4), and verify by multiplication.`}],
  n=>[{stem:`Let f(x) = x² − ${n}. Evaluate f(−4).`,answer:16-n},
    {stem:`Give the range of f(x) = 2x + ${n} when the domain is {−2, 1, 4}. Show all inputs and outputs.`},
    {stem:`Find g⁻¹ for g(x) = (x + ${n})/3, for real x. Verify the two inverse compositions and give the inverse's range.`}],
  n=>[{stem:`For t ≠ 0, reduce (${n}t² − 3t)/t. What value does it have at t = 4?`,answer:4*n-3},
    {stem:`Reduce (x² − ${n*n})/(x + ${n}). Give the excluded value and explain why cancellation does not change it.`},
    {stem:`Express 4/(x − ${n}) − 1/(x + ${n}) as a single reduced fraction. Give the restrictions and verify at x = 0.`}],
  n=>[{stem:`Find the magnitude of vector (−${8*n}, ${15*n}).`,answer:17*n},
    {stem:`Given u = (${n}, 1) and v = (−2, 4), find u + v and v − u.`},
    {stem:`Let u = (${n}, −3) and v = (2, 1). Calculate u + 3v and its magnitude, and write a vector in the opposite direction with the same magnitude.`}],
  n=>[{stem:`The opposite and adjacent sides of a right triangle are ${3*n} cm and ${4*n} cm. Write sin θ with denominator 5 and give its numerator.`,answer:3},
    {stem:`The sides of a right triangle are ${5*n}, ${12*n} and ${13*n} cm. Write cos θ and tan θ when θ is opposite the shortest side.`},
    {stem:`An oblique triangle has sides ${2*n}, ${3*n} and ${4*n} cm. Using the cosine rule, find the exact cosine of the largest angle. Find the area from the two adjacent sides and the sine of that angle.`}],
  n=>[{stem:`A chord is ${8*n} cm long. Its midpoint is ${3*n} cm from the centre. Find the radius in cm.`,answer:5*n},
    {stem:`The radius is ${13*n} cm and a chord midpoint is ${5*n} cm from the centre. Find the chord length.`},
    {stem:`A circle of radius ${25*n} cm has a chord of length ${14*n} cm. Draw the centre-to-midpoint segment, justify its angle to the chord and find its length.`}],
  n=>[{stem:`A tangent segment is ${12*n} cm long and meets a radius of ${5*n} cm. How far, in cm, is the outer endpoint from the centre?`,answer:13*n},
    {stem:`The tangent segment from P is ${15*n} cm and P is ${17*n} cm from the centre. Find the radius.`},
    {stem:`A point is ${25*n} cm from a circle's centre. The radius is ${7*n} cm. Draw and label its tangent segments, and find and justify their combined length.`}],
  n=>[{stem:`A circle is to have radius ${3*n} cm. Give the length in cm transferred by a compass to mark two opposite points.`,answer:6*n},
    {stem:`Use a compass to draw a circle of radius ${n+3} cm. Construct a perpendicular to one diameter at its midpoint and mark all four endpoints of the two diameters.`},
    {stem:`Draw a circle of radius ${n+2} cm. From a point twice that distance from the centre, construct both tangents and justify how you found the contact points.`}],
  n=>[{stem:`The mean of four observations is ${n+9}. Three are ${n+4}, ${n+6} and ${n+14}. Find the fourth.`,answer:n+12},
    {stem:`Find the median before and after appending ${n+9} to the values ${n}, ${n+2}, ${n+4}, ${n+8}. Show the ordered positions.`},
    {stem:`Find the population mean and variance of the scores ${n}, ${n+3}, ${n+6}, ${n+9}. If 10 is added to each score, explain how both statistics change.`}],
  n=>[{stem:`A fair spinner has ${n+6} numbered sectors. If four are shaded, how many single-sector outcomes are unshaded?`,answer:n+2},
    {stem:`A single token is drawn uniformly from ${n+5} red and 9 blue tokens. Find the probability of the complement of drawing red.`},
    {stem:`Draw one uniformly chosen tile from tiles numbered 1 to ${5*n}. Find the probabilities of drawing a multiple of five, drawing tile 1, and either event. Explain why their probabilities can be added.`}],
]
const text=(value:string):Block=>({format:'text',lang:'en',text:value})
const types=['mcq','short','long'] as const
function freshQuestions():Question[] {
  return families.flatMap((build,index)=>[6,7,8,9,10].flatMap(seed=>build(seed).map((task,typeIndex)=>{
    const unit=index+1,type=types[typeIndex],anchor=anchors[index][typeIndex]
    const id=`p27-math-u${unit}-${type}-${seed}`
    return {id,catalogue:mathematicsCatalogue.id,revision:1,equivalent:id,type,medium:'en',refs:[ref(unit,anchor)],
      difficulty:([ 'easy','medium','hard'] as const)[typeIndex],marks:[1,2,4][typeIndex],
      verification:'reviewed',provenance:'original',reuse:'original',
      alignment:alignment(mathematicsCatalogue,'Printed pp. '+anchor[1]),
      body:[text(task.stem),...(task.equation?[task.equation]:[])],
      ...(task.answer===undefined?{}:{answer:0,options:[task.answer,task.answer+1,task.answer-2,task.answer+4].map(answer=>[text(String(answer))])}),
    }
  })))
}

export function reviewedMathematics():Question[] {
  const prior=mathematicsDrafts('en').flatMap(item=>{
    const unit=Number(item.refs[0].chapter.slice(5))
    const anchor=anchors[unit-1][types.indexOf(item.type as typeof types[number])]
    const seed=Number(item.equivalent.split('-').at(-1))
    // The old point-of-contact construction resembles deleted Exercise 10.2 Q4 too closely.
    if(unit===10&&item.type==='long') return []
    if(unit===11&&item.type==='short') {
      return [finished({...item,body:[text(`Find the median of ${seed+7}, ${seed+1}, ${seed+5}, ${seed+3}, and ${seed+3}. Show your ordering.`)]},unit,anchor)]
    }
    if(unit===1&&item.type==='long') return [finished({...item,body:[text(
      `Expand (${seed} + i)(2 − 3i). Identify both coefficients and then add the product of (3 + 2i) and (1 − i).`)]},unit,anchor)]
    if(unit===7&&item.type==='long') return [finished({...item,body:[text(
      `Two sides of an oblique triangle are ${seed+3} cm and ${seed+5} cm. Their included angle is 60°. Use the cosine rule to find the third side in exact form and calculate the area.`)]},unit,anchor)]
    if(unit===7&&item.type==='mcq') return [finished({...item,body:[text(
      `In a right triangle, the sides opposite and adjacent to θ are ${5*seed} cm and ${12*seed} cm. If sin θ = m/13, give m.`)],
      options:[5,12,13,8].map(value=>[text(String(value))])},unit,anchor)]
    return [finished(item,unit,anchor)]
  })
  const removedTopic:Question={id:'p27-quadratic-applications-full-book',equivalent:'p27-quadratic-applications-full-book',
    catalogue:mathematicsCatalogue.id,revision:1,medium:'en',refs:[fullBookOnly],type:'long',marks:4,difficulty:'hard',
    alignment:alignment(mathematicsCatalogue,'Printed pp. 43–45'),verification:'reviewed',provenance:'original',reuse:'original',
    body:[text('A rectangular patio has area 180 m². Its length is 3 m more than its width. Write and solve a quadratic equation for the width. Explain which solution is physically meaningful.')] }
  return [...prior,...freshQuestions(),...mathExerciseQuestions(mathematicsCatalogue),removedTopic]
}

export function retainLegacyMathematics(item:Question) {
  if(item.catalogue!=='mathematics-ssc2-practice'||item.medium!=='en') return null
  const strand=Number(item.refs[0].chapter.slice(7))
  const type=types.indexOf(item.type as typeof types[number])
  if(strand===1&&type===0) return finished(item,2,anchors[1][0])
  if((strand===1&&type===1)||(strand===2&&type!==1)) return finished(item,2,rootRelations)
  if(strand===2&&type===1) return finished(item,2,anchors[1][1])
  if(strand===5&&type<2) return finished(item,4,anchors[3][type])
  if(strand===6&&type===0) return finished(item,11,anchors[10][0])
  if(strand===7&&type===1) return finished(item,7,anchors[6][type])
  if(strand===8&&type>=0) return finished(item,8,anchors[7][type])
  return null
}
