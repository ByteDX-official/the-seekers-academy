import type { GeneratedPaper } from './engine'
import type { Branding, PaperMeta } from './schema'

export const paperLineSpacings=[1.1,1.3,1.5,1.8] as const
export type PaperLineSpacing=(typeof paperLineSpacings)[number]
export const defaultPaperLineSpacing:PaperLineSpacing=1.3
export interface PaperSnapshot {
  schemaVersion:1
  meta:PaperMeta
  branding:Branding
  className:string
  subjectName:string
  generated:GeneratedPaper
  edits?:Record<string,string>
  privateMathReview?:true
  privateLanguageReview?:true
  lineSpacing?:PaperLineSpacing
}
export interface SavedPaper { id:string; revision:number; state:'draft'|'final'; snapshot:PaperSnapshot }
