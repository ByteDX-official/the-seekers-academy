import type { Context } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { z } from 'zod'
import { pkDate } from '../shared/calendar'
import type { Account, Role } from '../shared/domain'

export interface Env {
  DB: D1Database
  ASSETS: Fetcher
  APP_ENV: 'development' | 'production'
  APP_ORIGIN: string
  ACADEMY_TIMEZONE: string
  OWNER_SETUP_TOKEN?: string
  VAPID_SUBJECT?: string
  VAPID_PUBLIC_KEY?: string
  VAPID_PRIVATE_KEY?: string
  PUSH_ENABLED?: string
  PRIVATE_MATH_REVIEW?: 'true'
}
export type Session = Account & { sessionId: string; reauthAt: number | null; idleUntil: number; expiresAt: number }
export type AppContext = { Bindings: Env; Variables: { session: Session; installation: string | undefined } }
export type Ctx = Context<AppContext>
export const uid = () => crypto.randomUUID()
export const now = () => Date.now()
export const dayMs = 86_400_000
export const fail = (status: 400 | 401 | 403 | 404 | 409 | 413 | 415 | 422 | 429, message: string): never => {
  throw new HTTPException(status, { message })
}
export class ValidationError extends HTTPException {
  constructor(public readonly issues:z.ZodError['issues']) {
    super(422,{message:issues.map(issue=>[issue.path.join('.'),issue.message].filter(Boolean).join(' — ')).join('. ')})
  }
}

export function b64(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/u, '')
}
export function from64(value: string) {
  return Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), character => character.charCodeAt(0))
}
export const token = () => b64(crypto.getRandomValues(new Uint8Array(32)))
export const digest = async (value: string) => b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))))
export async function sameSecret(left: string, right: string) {
  const a = await digest(left)
  const b = await digest(right)
  let difference = 0
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return difference === 0
}

export function db(c: Ctx | Env) {
  const binding = 'DB' in c ? c.DB : c.env.DB
  return {
    binding,
    stmt: (sql: string, ...args: unknown[]) => binding.prepare(sql).bind(...args),
    one: <T>(sql: string, ...args: unknown[]) => binding.prepare(sql).bind(...args).first<T>(),
    all: async <T = Record<string, unknown>>(sql: string, ...args: unknown[]) => (await binding.prepare(sql).bind(...args).all<T>()).results,
    run: (sql: string, ...args: unknown[]) => binding.prepare(sql).bind(...args).run(),
    batch: (statements: D1PreparedStatement[]) => binding.batch(statements),
  }
}
export function placeholders(items: readonly unknown[]) {
  return items.map(() => '?').join(',')
}
export function audit(c: Ctx, action: string, entity: string, id: string, actor = c.get('session')?.id ?? null) {
  return db(c).stmt('INSERT INTO audit_logs VALUES(?,?,?,?,?,?)', uid(), actor, action, entity, id, now())
}
export async function json<T extends z.ZodType>(c: Ctx, schema: T, maxBytes=196608): Promise<z.output<T>> {
  if (c.req.header('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') fail(415, 'Expected JSON')
  const reader = c.req.raw.body?.getReader()
  const decoder = new TextDecoder()
  let data = ''
  let size = 0
  if (reader) {
    for (;;) {
      const chunk = await reader.read()
      if (chunk.done) break
      size += chunk.value.byteLength
      if (size > maxBytes) { await reader.cancel(); fail(413, 'Request is too large') }
      data += decoder.decode(chunk.value, { stream: true })
    }
  }
  try {
    return schema.parse(JSON.parse(data + decoder.decode()))
  } catch (error) {
    if (error instanceof z.ZodError) throw new ValidationError(error.issues)
    return fail(400, 'Invalid JSON')
  }
}
export async function throttle(c: Ctx, scope: string, limit: number, windowMs = 600_000) {
  const slot = Math.floor(now() / windowMs)
  const bucket = await digest(scope + ':' + slot)
  const row = await db(c).one<{ hits: number }>(
    'INSERT INTO rate_limits VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET hits=hits+1 RETURNING hits',
    bucket, (slot + 1) * windowMs)
  if ((row?.hits ?? 0) > limit) fail(429, 'Too many requests. Please try again later.')
}
export const client = (c: Ctx) => (c.env.APP_ENV==='production' ? c.req.header('CF-Connecting-IP') : undefined) ?? 'local'
export function account(session: Session): Account {
  return { id: session.id, name: session.name, role: session.role, language: session.language, promotional: Boolean(session.promotional) }
}
export function requireRole(c: Ctx, ...roles: Role[]) {
  const session = c.get('session')
  if (!session) return fail(401, 'Sign in to continue')
  if (!roles.includes(session.role)) fail(403, 'Access denied')
  return session
}
export function requireRecent(c: Ctx) {
  const session = requireRole(c, 'owner')
  if (!session.reauthAt || now() - session.reauthAt > 5 * 60_000) fail(403, 'Verify your passkey again to continue')
  return session
}
export async function canSeeStudent(c: Ctx, id: string) {
  const session = c.get('session')
  if (!session) return false
  const found = await db(c).one(
    `SELECT s.id FROM students s WHERE s.id=? AND (
      ?='owner' OR (s.status='active' AND (s.user_id=? OR EXISTS(
        SELECT 1 FROM guardian_student_links g WHERE g.student_id=s.id AND g.guardian_id=?
      )))
    )`, id, session.role, session.id, session.id)
  return Boolean(found)
}
export async function studentScope(c: Ctx, id: string) {
  if (!await canSeeStudent(c, id)) fail(404, 'Student record unavailable')
}
// Existing accounts retain access during a pause. Operational rosters use these predicates.
export const operationalStudent=(alias='s')=>`${alias}.status='active' AND NOT EXISTS(
  SELECT 1 FROM student_lifecycle_intervals pause WHERE pause.student_id=${alias}.id AND pause.ends_on IS NULL)`
export const operationalOn=(alias:string,day:string)=>`${alias}.status='active' AND NOT EXISTS(
  SELECT 1 FROM student_lifecycle_intervals pause WHERE pause.student_id=${alias}.id
    AND pause.starts_on<=${day} AND (pause.ends_on IS NULL OR pause.ends_on>${day}))`

export async function activeStudents(c: Ctx, selected: string[], subjectId?: string | null, day?:string) {
  const rows = await db(c).all<{ id: string }>(
    `SELECT s.id FROM students s
      WHERE ${operationalOn('s','?1')} AND s.id IN (${placeholders(selected)}) AND (? IS NULL OR s.joined_on<=?) AND (? IS NULL OR EXISTS (
        SELECT 1 FROM student_enrollments e JOIN student_subjects ss ON ss.enrollment_id=e.id
        WHERE e.student_id=s.id AND ss.subject_id=? AND ((? IS NULL AND e.ended_on IS NULL) OR
          (e.started_on<=? AND (e.ended_on IS NULL OR e.ended_on>?)))
      ))`, day??pkDate(), ...selected, day??null, day??null, subjectId??null, subjectId??null, day??null, day??null, day??null)
  if (rows.length !== selected.length) fail(422, 'Check student selections and their assigned subjects')
}
export function cursor(c: Ctx) {
  const value = c.req.query('before') ?? ''
  if (value.length > 120) fail(422, 'Invalid cursor')
  return value
}
export function safeLink(input: string) {
  try {
    const url = new URL(input)
    return url.protocol === 'https:' && !url.username && !url.password && !url.port
      && url.hostname.includes('.') && !/^\d|^\[|\.(?:localhost|local|internal|invalid)$/u.test(url.hostname)
  } catch { return false }
}
