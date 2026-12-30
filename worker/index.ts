import { androidResponse } from './android'
import { subjects } from './subjects'
import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { ZodError } from 'zod'
import { ActivationError, auth, loadSession } from './auth'
import { owner } from './owner'
import { staffAttendance, parentLeave } from './attendance'
import { schoolDiary } from './school-diary'
import { academics } from './academics'
import { assessment } from './assessment/routes'
import { fees, parentFees, receipts, runScheduled } from './fees'
import { alerts, push } from './alerts'
import { files } from './files'
import { messages } from './messages'
import { notices, ownerContent, publicApi } from './content'
import { portal } from './portal'
import { audit, db, fail, requireRecent, throttle, ValidationError } from './core'
import type { AppContext, Env } from './core'

const app=new Hono<AppContext>()
const readMethods=new Set(['GET','HEAD','OPTIONS'])
app.use('/api/*',async(c,next)=>{
  try {
    if(!readMethods.has(c.req.method)) {
      if(new URL(c.req.url).origin!==c.env.APP_ORIGIN || c.req.header('Origin')!==c.env.APP_ORIGIN
        || c.req.header('Sec-Fetch-Site')==='cross-site') fail(403,'Request must originate from the academy app')
    }
    if(!c.req.path.startsWith('/api/public/')) await loadSession(c)
    const device=c.get('installation')
    const session=c.get('session')
    const deviceAccess=/^\/api\/(?:auth\/(?:session|profiles(?:\/.*)?|activate|owner(?:\/.*)?|bootstrap(?:\/.*)?|recovery(?:\/.*)?)|notifications\/open)$/u
    if(device && !deviceAccess.test(c.req.path) && !c.req.path.startsWith('/api/public/')) {
      const profile=c.req.header('X-Academy-Profile')??(readMethods.has(c.req.method)&&c.req.path.startsWith('/api/files/')?c.req.query('profile'):undefined)
      if(!session || profile!==session.sessionId) fail(409,'The active profile changed. Open Profiles to continue.')
    }
    if(!readMethods.has(c.req.method) && c.get('session')) await throttle(c,'mutation:'+c.get('session').id,250)
    if(c.req.path.startsWith('/api/owner/') && c.get('session')?.role!=='owner') {
      if(!c.get('session')) fail(401,'Sign in to continue')
      fail(403,'Access denied')
    }
    if(c.req.path.startsWith('/api/parent/') && c.get('session')?.role!=='parent') {
      if(!c.get('session')) fail(401,'Sign in to continue')
      fail(403,'Access denied')
    }
    if(c.req.path.startsWith('/api/student/') && c.get('session')?.role!=='student') {
      if(!c.get('session')) fail(401,'Sign in to continue')
      fail(403,'Access denied')
    }
    await next()
  } finally {
    c.header('Cache-Control','private, no-store')
    c.header('X-Content-Type-Options','nosniff')
    c.header('Referrer-Policy','no-referrer')
    c.header('X-Frame-Options','DENY')
    if(!c.res.headers.has('Content-Security-Policy')) c.header('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'; sandbox")
  }
})
app.route('/api/auth',auth)
app.route('/api/owner',owner)
app.route('/api/owner',subjects)
app.route('/api/owner',staffAttendance)
app.route('/api/owner',academics)
app.route('/api/owner',assessment)
app.route('/api/owner',schoolDiary)
app.route('/api/owner',fees)
app.route('/api/owner',ownerContent)
app.route('/api/owner',messages)
app.route('/api/parent',portal)
app.route('/api/parent',parentFees)
app.route('/api/parent',parentLeave)
app.route('/api/student',portal)
app.route('/api/receipts',receipts)
app.route('/api/announcements',notices)
app.route('/api/notifications',alerts)
app.route('/api/push',push)
app.route('/api/files',files)
app.route('/api/public',publicApi)
const backupTables=['academy_settings','holidays','classes','batches','users','families','guardians','students','guardian_student_links',
  'master_subjects','class_subject_assignments','student_lifecycle_intervals','diary_templates','student_enrollments','subjects','curriculum_versions','curriculum_units','student_subjects','syllabus_progress','progress_units',
  'progress_events','revision_events','revision_reminders','exams','teaching_plans','attendance_sessions','attendance_records','leave_requests','learning_activities',
  'activity_recipients','homework_assignments','homework_recipients','homework_checks','daily_reports','report_files','physical_tests','test_results','assessment_resources','assessment_questions','assessment_papers','assessment_test_links',
  'fee_plans','fee_invoices','payments','payment_allocations','ledger_adjustments','payment_proofs','announcements','announcement_targets',
  'announcement_reads','notifications','notification_recipients','fee_reminders','attachments','school_diary','custom_messages','achievements','public_promotions','course_offerings','inquiries','audit_logs']
app.get('/api/owner/backup',async c=>{
  requireRecent(c)
  const table=c.req.query('table')??'academy_settings'
  if(!backupTables.includes(table)) return fail(404,'Export table unavailable')
  const after=Number(c.req.query('after')??0)
  if(!Number.isSafeInteger(after) || after<0) fail(422,'Invalid export cursor')
  const rows=await db(c).all<{_row:number}>('SELECT rowid _row,* FROM '+table+' WHERE rowid>? ORDER BY rowid LIMIT 101',after)
  if(!after) await audit(c,'export','backup',table).run()
  c.header('Content-Disposition','attachment; filename='+table+'.json')
  return c.json({table,rows:rows.slice(0,100),next:rows.length===101?rows[99]._row:null})
})
app.get('/api/owner/backup-tables',c=>{
  requireRecent(c)
  return c.json({tables:backupTables})
})
app.notFound(c=>c.json({error:{code:404,message:'API route not found'}},404,{'Cache-Control':'private, no-store'}))
app.onError((error,c)=>{
  const status=error instanceof HTTPException?error.status:error instanceof ZodError?422:
    /(?:CONSTRAINT|already reviewed|allocation exceeds)/iu.test(error.message)?409:500
  const message=/satisfied=1/iu.test(error.message)?'Records changed while saving. Refresh and try again.':status===500?'The request could not be completed':error instanceof HTTPException?error.message:
    status===422?'A route parameter is invalid':'The record conflicts with an existing entry or limit'
  if(status===500) console.error('Unexpected API failure',c.req.method,c.req.path.replace(/[a-f0-9-]{24,}/giu,'[id]'))
  const issues=error instanceof ValidationError?error.issues.map(({code,path,message})=>({code,path:path.map(String),message})):undefined
  return c.json({error:{code:status,message,issues,diagnostic:error instanceof ActivationError?error.diagnostic:undefined}},status,{'Cache-Control':'private, no-store'})
})
export default {
  async fetch(request:Request,env:Env,context:ExecutionContext) {
    return await androidResponse(request,env.ASSETS,env.APP_ORIGIN)??app.fetch(request,env,context)
  },
  scheduled(controller:ScheduledController,env:Env,context:ExecutionContext) {
    context.waitUntil(runScheduled(env,controller.scheduledTime))
  },
}
