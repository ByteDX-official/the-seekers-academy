import type { GeneratedPaper } from './engine'
import type { Branding, PaperMeta } from './schema'

export interface PaperSnapshot {
  schemaVersion:1
  meta:PaperMeta
  branding:Branding
  className:string
  subjectName:string
  generated:GeneratedPaper
  edits?:Record<string,string>
  privateMathReview?:true
}
export interface SavedPaper { id:string; revision:number; state:'draft'|'final'; snapshot:PaperSnapshot }
