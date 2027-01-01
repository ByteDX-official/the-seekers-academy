import type { Pattern, QuestionGroup } from './schema'

export const maximumPaperSections=24

export function canonicalSkill(type:string,skill:string) {
  if(type==='translation'&&skill==='passage') return 'english-passage'
  if(type==='translation'&&skill==='urdu-to-english') return 'urdu-passage'
  if(type==='grammar'&&skill==='indirect-speech') return 'reported-speech'
  if(type==='poetry'&&skill==='stanza') return 'poetry-context'
  if(type==='prose'&&skill==='passage') return 'prose-explanation'
  return skill
}

export function categoryId(group:Pick<QuestionGroup,'types'|'skills'>) {
  const types=[...new Set(group.types)].sort().join('/')
  const skills=(group.skills??[]).map(skill=>canonicalSkill(types,skill))
  if(types==='prose'&&!skills.length) skills.push('prose-explanation')
  return [types,...new Set(skills.sort())].join(':')
}

export function duplicateCategory(pattern:Pattern) {
  if(pattern.kind!=='custom') return undefined
  const seen=new Set<string>()
  for(const {groups} of pattern.sections) for(const group of groups) {
    const key=categoryId(group)
    if(seen.has(key)) return group.label??categoryId(group)
    seen.add(key)
  }
}
