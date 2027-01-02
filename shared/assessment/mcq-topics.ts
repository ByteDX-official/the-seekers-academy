import type { Question } from './schema'

const englishGrammar = [
  ['noun', 'Nouns'], ['pronoun', 'Pronouns'], ['adjective', 'Adjectives'], ['adverb', 'Adverbs'],
  ['preposition', 'Prepositions'], ['article', 'Articles'], ['conjunction', 'Conjunctions'],
  ['phrase', 'Phrases'], ['clause', 'Clauses'], ['idiom', 'Idioms'], ['figure-of-speech', 'Figures of speech'],
] as const
const urduGrammar = [
  ['noun', 'اسم'], ['verb', 'فعل'], ['particle', 'حرف'], ['simile', 'تشبیہ'], ['metaphor', 'استعارہ'],
  ['pronunciation', 'تلفظ'], ['double-meaning', 'ذو معنی'], ['parts-of-speech', 'صرف و نحو'],
  ['simile-metaphor', 'تشبیہ و استعارہ'],
] as const

export function objectiveTopics(subject:string, skill?:string): {label:string;options:readonly (readonly [string,string])[]}[] {
  if(subject==='english') {
    const core=[['verb-form','Verbs and tenses'],['spelling','Spelling'],['meaning','Vocabulary'],['grammar','All grammar']] as const
    if(skill&&skill!=='grammar') return []
    return [{label:'Objective',options:skill?[]:core},{label:'Grammar',options:englishGrammar}]
  }
  if(subject==='urdu') {
    if(skill==='parts-of-speech') return [{label:'صرف و نحو',options:urduGrammar.slice(0,3)}]
    if(skill==='simile-metaphor') return [{label:'تشبیہ و استعارہ',options:urduGrammar.slice(3,5)}]
    if(skill) return []
    return [{label:'درسی کتاب',options:[['textbook','درسی کتاب']]},{label:'قواعد',options:urduGrammar}]
  }
  return []
}

export function matchesObjectiveTopic(question:Question, topic:string) {
  if(question.type!=='mcq') return false
  const skills=question.skills??[]
  const tagged=(name:string)=>skills.includes(name)||skills.includes(name+'s')||
    name==='figure-of-speech'&&skills.includes('figures-of-speech')
  if(topic.startsWith('topic-')) return question.refs.some(ref=>ref.topic===topic.slice(6))
  if(topic==='textbook') return question.refs.every(ref=>/^unit-\d+$/u.test(ref.chapter))&&
    (question.languageSource?.kind==='textbook'||question.verification==='reviewed'&&question.provenance==='textbook')
  if(topic==='grammar') return tagged(topic)||englishGrammar.some(([name])=>tagged(name))
  if(topic==='verb-form') return tagged(topic)||skills.includes('tense')||skills.includes('tenses')
  if(topic==='meaning') return tagged(topic)||['vocabulary','synonym','antonym','synonyms','antonyms'].some(name=>skills.includes(name))
  if(topic==='parts-of-speech') return tagged(topic)||['noun','verb','particle'].some(tagged)
  if(topic==='simile-metaphor') return tagged(topic)||['simile','metaphor'].some(tagged)
  return tagged(topic)
}
