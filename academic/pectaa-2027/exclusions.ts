import type { Coordinate } from '../../shared/assessment/schema'

// Documentary coordinates only. No textbook edition or active curriculum is inferred.
export interface ExclusionEvidence { ref:Coordinate; annexPage:number; printedPages?:string }
const unit=(number:number)=>'unit-'+number
const entry=(number:number,annexPage:number,printedPages:string,detail:Omit<Coordinate,'chapter'>={})=>
  ({ref:{chapter:unit(number),...detail},annexPage,printedPages})
const topic=(unit:number,page:number,printed:string,...sections:string[])=>
  sections.map(section=>entry(unit,page,printed,{topic:'section-'+section.replaceAll('.','-')}))
const example=(unit:number,page:number,printed:string,...items:number[])=>
  items.map(item=>entry(unit,page,printed,{section:'worked-examples',item:'q-'+item}))
const exercise=(unit:number,page:number,printed:string,id:string,...items:(number|[number,...number[]])[])=>
  items.length?items.flatMap(item=>Array.isArray(item)
    ?item.slice(1).map(part=>entry(unit,page,printed,{exercise:id,item:'q-'+item[0],part:'part-'+part}))
    :[entry(unit,page,printed,{exercise:id,item:'q-'+item})])
  :[entry(unit,page,printed,{exercise:id})]

export const mathUnitTitles=[
  'Complex Numbers','Quadratic Equations and Inequalities','Matrices and Determinants','Functions and Graphs',
  'Algebraic Fractions','Vectors in Plane','Trigonometry','Chords and Arcs of a Circle','Tangent and Angles of a Circle',
  'Practical Geometry of Circles','Information Handling','Probability',
]

export const mathExclusions:ExclusionEvidence[]=[
  ...topic(1,14,'11–13','1.3.3'),...example(1,14,'11–13',11,12,13,14),
  ...topic(1,14,'14–16','1.4.1'),...example(1,14,'14–16',15,16),
  ...exercise(1,14,'16','ex-1-3',2,3,4),...topic(1,14,'19','1.6'),...example(1,14,'19',21),
  ...exercise(1,14,'20','ex-1-4',2),...exercise(1,14,'21','review-1',5,8),
  entry(2,14,'27–28',{topic:'section-2-1-1',subtopic:'part-d'}),...example(2,14,'27–28',5),
  ...exercise(2,14,'29','ex-2-1',5),...topic(2,14,'31','2.2.3'),...example(2,14,'31',8),
  ...exercise(2,14,'32','ex-2-2',3),...example(2,14,'35–36',12,13),...exercise(2,14,'36','ex-2-3',4,8,9),
  ...topic(2,14,'39–41','2.5'),...example(2,14,'39–41',16,17),...exercise(2,14,'41','ex-2-5'),
  ...topic(2,14,'43–45','2.7'),...example(2,14,'43–45',19,20,21),...exercise(2,14,'45','ex-2-7'),
  ...topic(3,14,'62–64','3.4.2','3.4.3'),...exercise(3,14,'65','ex-3-4',[2,2,3,5]),
  entry(3,14,'67',{topic:'inverse-product-challenge'}),...exercise(3,14,'70','ex-3-5',8),
  ...topic(3,14,'75–77','3.7'),...example(3,14,'75–77',12,13),...topic(3,14,'77','3.8'),
  ...exercise(3,14,'78–79','ex-3-6',3,4,5,6,7,8,9),...exercise(3,14,'80','review-3',[3,3,4,5,8],6,7,8),
  ...topic(4,15,'92–93','4.5'),...example(4,15,'92–93',15,16),
  ...topic(4,15,'93','4.6'),...example(4,15,'93',17,18),...exercise(4,15,'94','ex-4-3'),...exercise(4,15,'96','review-4',9,10,11),
  ...[2,3,4].map(part=>entry(5,15,'103–106',{topic:'section-5-3',subtopic:'type-'+part})),
  ...example(5,15,'103–106',11,12,13),...exercise(5,15,'106–107','ex-5-4',[1,4,5,6,7,8,9,10,11,12]),
  ...topic(5,15,'107–108','5.4'),...example(5,15,'107–108',14,15),...exercise(5,15,'108–109','ex-5-5'),
  ...exercise(5,15,'110','review-5',[1,7,8],[4,3,4,5,6,7],5,6,7),
  ...topic(6,15,'119–120','6.6'),...example(6,15,'119–120',9),
  ...topic(6,15,'120–122','6.7'),...example(6,15,'120–122',10,11,12,13),
  ...exercise(6,15,'122–123','ex-6-3'),...exercise(6,15,'124','review-6',[1,7],6,7,8,9,10),
  ...topic(7,15,'134–135','7.3'),...example(7,15,'134–135',8,9),...exercise(7,15,'136–137','ex-7-3',1,2,3,4,5),
  ...topic(7,15,'138–139','7.5'),...example(7,15,'138–139',12,13,14),...exercise(7,15,'139–140','ex-7-4'),
  ...exercise(7,15,'142','review-7',[1,9,10],4,5,6,7),
  ...topic(8,15,'151–152','8.1.6','8.1.7','8.1.8','8.1.9'),...example(8,15,'151–152',8,9,10,11),
  ...exercise(8,15,'153','ex-8-2'),...exercise(8,15,'154','review-8',4,5,6,7,8),
  ...exercise(9,15,'160','ex-9-1',4,5,9,10),...exercise(9,15,'165','ex-9-2',4,5,6,7),
  ...exercise(9,15,'166–167','review-9',4,5,6,7),
  ...topic(10,15,'170–171','10.1.4'),...exercise(10,15,'171','ex-10-1',4,7),
  ...exercise(10,15,'174','ex-10-2',1,2,3,4),...exercise(10,15,'175','review-10',5,6),
  ...topic(11,16,'178','11.1.1','11.1.2'),...example(11,16,'179–181',2,3),...exercise(11,16,'186–187','ex-11-1',1,2,3,5,8,9),
  entry(11,16,'191',{topic:'grouped-variance-and-standard-deviation'}),...example(11,16,'191',11),
  ...exercise(11,16,'193–194','ex-11-2',6,7,10,[13,2,3]),...exercise(11,16,'194–195','review-11',2,4,6,9),
  entry(12,16,'205–207',{topic:'section-12-2',subtopic:'non-mutually-exclusive-events'}),...example(12,16,'205–207',8,10),
  ...exercise(12,16,'207–208','ex-12-2',1,2,7,9,13,14),...topic(12,16,'208–209','12.3'),
  ...example(12,16,'208–209',11,12,13),...exercise(12,16,'210','ex-12-3'),...exercise(12,16,'211','review-12',3,4,5,6),
]

export const englishExclusions=[
  {unit:4,printedPages:'38–47',annexPage:2},
  {unit:7,printedPages:'72–79',annexPage:2},
  {unit:10,printedPages:'103–113',annexPage:2},
]

// Page intervals identify the six omitted works until the book's actual contents are inspected.
export const urduExclusions=[
  {category:'prose',printedPages:'28–33'},
  {category:'prose',printedPages:'74–81'},
  {category:'prose',printedPages:'83–99'},
  {category:'prose',printedPages:'101–106'},
  {category:'nazm',printedPages:'126–129'},
  {category:'ghazal',printedPages:'146–149'},
].map(item=>({...item,annexPage:7}))
