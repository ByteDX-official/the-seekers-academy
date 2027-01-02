import type { Catalogue, Question } from '../../shared/assessment/schema'
import { alignment, unitRef } from './textbooks'

type Items = readonly [objective:string, choices:readonly [string,string,string,string], short:string, long:string, application:string]
type Exercise = readonly [unit:number, exercise:string, topic:string, pages:string, items:Items]

// These are independently authored tasks. The coordinates identify retained concepts in the printed edition.
const exercises:readonly Exercise[]=[
  [1,'ex-1-3','complex-modulus','14–16',[
    'Which of the numbers has modulus 10?', ['6 − 8i','4 + 6i','5 − 5i','9 + 3i'],
    'Find the modulus of −7 + 24i and of 9 + 12i. Which lies farther from the origin?',
    'A complex number has real part −8 and modulus 17. Determine all possible imaginary parts and plot the corresponding points.',
    'The points representing −5 + 12i and −13i lie on a circle about the origin. Determine its radius, then find the modulus of the midpoint of the segment joining the points.',
  ]],
  [1,'ex-1-4','powers-and-components','16–20',[
    'Which expression is the imaginary part of (3 − i)²?', ['−6','6','−1','8'],
    'Expand (2 + 3i)² and state the real and imaginary parts.',
    'Find the real and imaginary parts of (2 − i)³. Verify your answer by multiplying the square by the original factor.',
    'Find the real and imaginary parts of (4 + 2i)/(1 − i). Multiply your result by the original denominator to verify it.',
  ]],
  [2,'ex-2-2','linear-graphing','29–32',[
    'Where does the line 3x + y = 15 meet the y-axis?', ['(0, 15)','(5, 0)','(0, 5)','(15, 0)'],
    'Find the intercepts of 2x + 3y = 12 and use them to sketch the line.',
    'Plot y = 2x − 1 and x + y = 8 on common axes. Read their intersection and verify it against both equations.',
    'Sketch x + 2y = 8 and 2x + 4y = 20. Explain from the plot and the equations why they have no common point.',
  ]],
  [2,'ex-2-3','forming-from-roots','33–36',[
    'Which monic quadratic has roots −2 and 7?', ['x² − 5x − 14 = 0','x² + 5x − 14 = 0','x² − 5x + 14 = 0','x² + 9x − 14 = 0'],
    'Form a monic quadratic equation with roots 1/2 and −3.',
    'The roots of a monic quadratic have sum −4 and product −12. Form the quadratic, factor it and check the sum and product.',
    'The roots are −3/2 and 4/3. Form the corresponding equation with integer coefficients and verify both roots by substitution.',
  ]],
  [3,'ex-3-1','matrix-order-and-entries','47–51',[
    'Which order describes a matrix with 15 entries arranged in three rows?', ['3 × 5','5 × 3','3 × 15','15 × 3'],
    'A matrix has rows (4, −2, 9) and (1, 8, 0). Give its order and the entries in positions (1, 2) and (2, 3).',
    'Make a 3 × 2 matrix of six distinct integers with a 0 in row 2, column 1 and a −4 in row 3, column 2. Read its second row and first column explicitly.',
    'For a matrix storing three classrooms’ counts for two different days, choose a row and column order. Use the data (12, 10), (18, 17) and (9, 16), then identify the entry representing the second day in the third classroom.',
  ]],
  [3,'ex-3-3','matrix-addition','53–57',[
    'Add the first rows (6, −3) and (−2, 9) of two 2 × 2 matrices. What is the resulting first row?', ['(4, 6)','(8, −12)','(4, 12)','(−4, 6)'],
    'Subtract the matrix with rows (2, 0) and (−4, 3) from the matrix with rows (1, 7) and (6, −1).',
    'Find a 2 × 2 matrix X such that X + A = B, where A has rows (1, −2), (0, 3), and B has rows (4, 5), (−1, 7). Verify by adding A.',
    'Explain whether it makes sense to add a 2 × 3 matrix to a 3 × 2 matrix. Give a pair of different 2 × 3 matrices whose sum is the zero matrix.',
  ]],
  [3,'ex-3-4','direct-matrix-products','58–65',[
    'What is the order of AB if A is 4 × 2 and B is 2 × 3?', ['4 × 3','2 × 2','3 × 4','4 × 2'],
    'Multiply the row (2, −1, 4) by the column with entries 3, 5, −2.',
    'Calculate AB and BA for A with rows (1, 2), (0, 3) and B with rows (2, 0), (4, 1). Use an entry to show whether the products agree.',
    'A has rows (2, 0, 3), (−1, 4, 2). B has columns (1, 0, 2) and (3, −1, 0). Calculate AB and explain whether BA is also defined and what order it has.',
  ]],
  [3,'ex-3-6','linear-systems-with-matrices','70–78',[
    'What is the determinant of the coefficient matrix for 2x + 3y = 13 and x − y = 1?', ['−5','5','−1','1'],
    'Write x + 2y = 9 and 3x − y = 6 as a matrix equation AX = B. State the determinant of A.',
    'Use Cramer’s rule to solve 3x + y = 9 and 2x − y = 6. Check both equations.',
    'Find the solution of 2x − y = 7 and x + 3y = 7 by multiplying the constants by the inverse of the coefficient matrix. Verify the result.',
  ]],
  [5,'ex-5-3','rational-products-and-quotients','100–103',[
    'For x ≠ −2 and x ≠ 0, simplify [(x + 2)/x] × [3/(x + 2)].', ['3/x','3/(x + 2)','x/3','3x'],
    'Simplify [(x² − 9)/(x + 3)] × [2/(x − 3)]. State the original restrictions.',
    'Divide (x² − 16)/(x − 1) by (x + 4)/(x − 1). Explain why x = −4 remains excluded after simplification.',
    'Simplify [(t² − 25)/(t² − 4)] × [(t + 2)/(t − 5)]. Give all three original restrictions and check at t = 0.',
  ]],
  [5,'ex-5-4','biquadratics-by-substitution','103–107',[
    'Which quadratic results from setting u = x² in x⁴ − 13x² + 36 = 0?', ['u² − 13u + 36 = 0','u⁴ − 13u² + 36 = 0','u² − 13u² + 36 = 0','u² − 13 + 36u = 0'],
    'Use u = x² to factor the reduced equation for x⁴ − 10x² + 9 = 0. Give the real solutions.',
    'Solve x⁴ + 5x² − 36 = 0 for all real x. Explain why one root of the reduced quadratic cannot yield a real solution.',
    'Solve 2x⁴ − 7x² + 3 = 0 by reducing it to a quadratic. Check the positive solutions in the original equation.',
  ]],
  [9,'ex-9-2','arc-length-and-sector-area','163–165',[
    'What is the arc length in centimetres for a radius of 12 cm and a central angle of π/6 radians?', ['2π','72π','6π','π/2'],
    'Find the area of a sector of radius 8 cm and angle 45°. Give your answer in terms of π.',
    'A sector has radius 9 cm and arc length 6π cm. Determine its central angle in radians and degrees, and find its area.',
    'Two sectors have the same arc length. The first has radius 5 cm and angle 2 radians. The second has radius 8 cm. Find both areas and explain their difference.',
  ]],
  [10,'ex-10-2','external-tangent-construction','172–174',[
    'In the standard construction of tangents from an external point P to a circle with centre O, where is the centre of the auxiliary circle?', ['Midpoint of OP','At P','At O','At one of the points of tangency'],
    'State how to locate the two points of contact when tangents are drawn from an external point to a given circle.',
    'Construct a circle of radius 2.5 cm. Choose P at a distance of 6 cm from its centre, construct the tangents from P and explain how the right angles arise.',
    'From a point 5 cm from the centre of a circle of radius 3 cm, construct both tangents. Compare their measured lengths with the length predicted by the right triangle.',
  ]],
]

export const addedMathCoordinates=exercises.map(([unit,exercise,topic])=>({...unitRef(unit),exercise,topic}))

export function mathExerciseQuestions(catalogue:Catalogue):Question[] {
  return exercises.flatMap(([unit,exercise,topic,pages,[stem,options,short,long,application]])=>{
    const make=(id:string,type:string,marks:number,text:string,difficulty:Question['difficulty']):Question=>{
      const key='p27-exercise-'+exercise+'-'+id
      return {id:key,equivalent:key,catalogue:catalogue.id,revision:1,medium:'en',type,marks,difficulty,
        refs:[{...unitRef(unit),exercise,topic}],body:[{format:'text',lang:'en',text}],verification:'reviewed',
        provenance:'original',reuse:'original',alignment:alignment(catalogue,'Printed pp. '+pages)}
    }
    return [{...make('objective','mcq',1,stem,'easy'),options:options.map(text=>[{format:'text' as const,lang:'en' as const,text}]),answer:0},
      make('short','short',2,short,'medium'),make('reasoning','long',4,long,'hard'),make('application','long',4,application,'hard')]
  })
}
