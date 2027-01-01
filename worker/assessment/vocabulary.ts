import type { Question } from '../../shared/assessment/schema'

// Concise equivalents for the exact adapted options shown in the owner specimens.
const optionsByWord:Record<string,readonly [string,string][]>={
  elevated:[
    ['raised to a higher level or position; important or noble in status','raised to a higher position'],
    ['lowered to a weaker or inferior position','lowered in rank'],
    ['broken into tiny pieces by sudden force','broken into pieces'],
    ['delayed indefinitely without explanation','delayed indefinitely'],
  ],
  soar:[
    ['fly or rise high in the air','fly high'],
    ['crawl slowly along the damp ground','crawl slowly'],
    ['drop suddenly from a narrow cliff','fall suddenly'],
    ['rest motionless beneath thick branches','rest motionless'],
  ],
  inseparable:[
    ['unable to be separated; always together or closely connected','unable to be separated'],
    ['able to develop in independent sections','able to develop separately'],
    ['frequently forgotten after a brief period','quickly forgotten'],
    ['rarely visible under broad sunlight','rarely visible in sunlight'],
  ],
  prominent:[
    ['important, well-known, or easily noticeable','easily noticeable'],
    ['obscure, unknown, or barely visible','barely visible'],
    ['temporary, fragile, or easily broken','easily broken'],
    ['silent, empty, or lacking any activity','lacking activity'],
  ],
  emancipation:[
    ['the act of being freed from restrictions, especially from slavery','release from restrictions'],
    ['the act of imposing stricter legal restrictions','imposing stricter restrictions'],
    ['a formal ceremony celebrating a harvest','a harvest celebration'],
    ['the process of recording historical dates','recording historical dates'],
  ],
}

export function refineVocabulary(question:Question):Question {
  if(question.medium!=='en'||question.type!=='mcq'||question.languageSource?.kind!=='adapted'||
    !question.skills?.includes('meaning')||question.options?.length!==4||question.answer===undefined) return question
  const stem=question.body[0]
  const prompt=stem.format==='text'?stem.text:stem.format==='inline'?
    stem.runs.flatMap(run=>run.format==='text'?[run.text]:[]).join(''):''
  const word=/^The word ([a-z]+) means:$/iu.exec(prompt.trim())?.[1].toLowerCase()
  const correction=word?optionsByWord[word]:undefined
  if(!correction) return question
  const index=question.options.findIndex(option=>option.length===1&&option[0].format==='text'&&option[0].text===correction[0][0])
  if(index!==question.answer) return question
  const edits=new Map(correction)
  const options=question.options.map(option=>option.length===1&&option[0].format==='text'?
    [{...option[0],text:edits.get(option[0].text)??option[0].text}]:option)
  const labels=options.flatMap(option=>option.length===1&&option[0].format==='text'?[option[0].text.toLowerCase().trim()]:[])
  return new Set(labels).size===4?{...question,options}:question
}
