import type { PushReadiness } from '../../shared/push-readiness'
import type { JoiningPrecision, StudyMode } from '../../shared/domain'
import type { Option } from '../ui'
export type Class=Option&{listed:number}
export type Batch=Option&{class_id:string}
export type Subject=Batch&{weight:number;assignment:'default'|'optional'|'removed';master_id:string|null}
export type Version=Option&{subject_id:string}
export type Unit={id:string;title:string;version_id:string;weight:number}
export type AcademySettings={name:string;director:string;introduction:string;whatsapp:string;address:string;working_days:number[];
  session_start:string;session_end:string;late_at:string;absent_review:string;checkout:boolean;notify_checkout:boolean;notify_leave:boolean;payment_details:string;payment_qr:string|null;
  reminder_days:number[];overdue_reminder:boolean;configured:number}
export type Catalogue={settings:AcademySettings;classes:Class[];batches:Batch[];subjects:Subject[];versions:Version[];units:Unit[];
  holidays:{day:string;label:string}[];exams:{id:string;class_id:string;title:string;day:string}[];plans:{id:string;class_id:string;title:string;notes:string}[]}
export type Student=Option&{user_id:string;family_id:string;reference:string;effective_since:string;joining_precision:JoiningPrecision;joining_value:string|null;baseline_on:string|null;
  status:string;notification_readiness:PushReadiness;lifecycle_on:string|null;lifecycle_reason:string|null;study_mode:StudyMode;portal_enabled:number;family:string;class_name:string;class_id:string;batch_id:string|null}
export type StudentsData={students:Student[];next:string|null;families:Option[];guardians:{id:string;name:string;status:string;student_id:string|null;family_id:string|null;whatsapp:string|null}[]}
