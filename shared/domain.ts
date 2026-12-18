import { z } from 'zod'

export * from './calendar'

export const dateOnly = z.iso.date()
export const key = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/)
export const name = z.string().trim().min(1).max(120)
export const note = z.string().trim().max(4000)
export const ids = z.array(key).min(1).max(40).refine(values => values.length === new Set(values).size, 'Remove duplicate selections')
export const money = z.number().int().min(0).max(100_000_000)
export const role = z.enum(['owner', 'parent', 'student'])
export type Role = z.infer<typeof role>
export const language = z.enum(['en','ur','ur-Latn'])
export type Language = z.infer<typeof language>
export type Account = { id: string; role: Role; name: string; language: Language; promotional: boolean }
export const joiningHistory = z.discriminatedUnion('precision',[
  z.object({precision:z.literal('exact'),value:dateOnly}),
  z.object({precision:z.literal('month'),value:z.string().regex(/^[1-9]\d{3}-(?:0[1-9]|1[0-2])$/u)}),
  z.object({precision:z.literal('year'),value:z.string().regex(/^[1-9]\d{3}$/u)}),
  z.object({precision:z.literal('unknown'),value:z.null()}),
])
export type JoiningPrecision = z.infer<typeof joiningHistory>['precision']
export const studyMode=z.enum(['exam','diary','combined'])
export type StudyMode=z.infer<typeof studyMode>
export const studyNames={exam:'Examination Preparation',diary:'School Diary Support',combined:'Combined Preparation'} as const
export const diaryStatus=z.enum(['completed','partial','none'])
export const diaryNames={completed:'Completed',partial:'Partially Completed',none:'No Diary Assigned'} as const
export const attendance = z.enum(['present', 'late', 'absent', 'leave', 'holiday'])
export const activityTypes = ['Concept explanation','Written practice','Homework checked','Homework assigned','Physical test','Revision','Past-paper practice','Doubt clearing','Custom note'] as const

export function overallCoverage(rows: { percent: number | null; weight: number }[]) {
  let weighted = 0
  let knownWeight = 0
  let totalWeight = 0
  let known = 0
  for (const row of rows) {
    totalWeight += row.weight
    if (row.percent === null) continue
    known++
    knownWeight += row.weight
    weighted += row.weight * row.percent
  }
  return { percent: knownWeight ? Math.round(weighted / knownWeight * 10) / 10 : null, known, total: rows.length, knownWeight, totalWeight }
}
