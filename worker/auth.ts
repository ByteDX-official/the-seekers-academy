import { Hono } from 'hono'
import { getCookie, setCookie, deleteCookie } from 'hono/cookie'
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse } from '@simplewebauthn/server'
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server'
import { z } from 'zod'
import { key, language, name } from '../shared/domain'
import { account, audit, b64, client, dayMs, db, digest, fail, from64, json, now, requireRole, sameSecret, throttle, token, uid } from './core'
import type { AppContext, Ctx, Session } from './core'

export const auth = new Hono<AppContext>()
const tokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43,100}$/)
const cookieName = (c: Ctx) => c.env.APP_ENV === 'production' ? '__Host-academy' : 'academy-local'
const cookieOptions = (c: Ctx) => ({ httpOnly: true, secure: c.env.APP_ENV === 'production', sameSite: 'Strict' as const, path: '/' })
const lifetime = (owner: boolean) => owner ? { idle: 7 * dayMs, absolute: 30 * dayMs } : { idle: 90 * dayMs, absolute: 365 * dayMs }
const origin = (c: Ctx) => new URL(c.env.APP_ORIGIN)
const sessionSelect = `SELECT u.id,u.role,u.name,COALESCE(u.display_language,u.language) language,u.promotional,d.id sessionId,d.reauth_at reauthAt,d.idle_until idleUntil,d.expires_at expiresAt
  FROM device_sessions d JOIN users u ON u.id=d.user_id WHERE d.digest=? AND d.revoked_at IS NULL AND d.idle_until>? AND d.expires_at>? AND u.status='active'
  AND (u.role<>'student' OR EXISTS(SELECT 1 FROM students s WHERE s.user_id=u.id AND s.status='active'))
  AND (u.role<>'parent' OR EXISTS(SELECT 1 FROM guardian_student_links g JOIN students s ON s.id=g.student_id
    WHERE g.guardian_id=u.id AND s.status='active'))`

export async function loadSession(c: Ctx) {
  const raw = getCookie(c, cookieName(c))
  if (!raw || !tokenSchema.safeParse(raw).success) return
  const time = now()
  const session = await db(c).one<Session>(sessionSelect, await digest(raw), time, time)
  if (!session) return
  c.set('session', session)
  const life = lifetime(session.role === 'owner')
  const renewal = Math.min(session.expiresAt, time + life.idle)
  if (session.idleUntil < renewal - dayMs) {
    await db(c).run('UPDATE device_sessions SET seen_at=?,idle_until=? WHERE id=? AND revoked_at IS NULL AND idle_until<?',
      time, renewal, session.sessionId, renewal - dayMs)
  }
}
function writeCookie(c: Ctx, raw: string, owner: boolean) {
  setCookie(c, cookieName(c), raw, { ...cookieOptions(c), maxAge: lifetime(owner).absolute / 1000 })
}
function newSession(c: Ctx, id: string, hashed: string, userId: string, owner: boolean) {
  const time = now()
  const life = lifetime(owner)
  return db(c).stmt('INSERT INTO device_sessions(id,digest,user_id,label,created_at,seen_at,idle_until,expires_at,reauth_at) VALUES(?,?,?,?,?,?,?,?,?)',
    id, hashed, userId, c.req.header('User-Agent')?.slice(0, 160) ?? 'Unknown device', time, time, time + life.idle, time + life.absolute, owner ? time : null)
}
async function challenge(c: Ctx, kind: string, value: string) {
  const id = uid()
  await db(c).run('INSERT INTO auth_challenges VALUES(?,?,?,?)', id, kind, value, now() + 5 * 60_000)
  return id
}
async function consume(c: Ctx, id: string, kind: string) {
  const row = await db(c).one<{ challenge: string }>('DELETE FROM auth_challenges WHERE id=? AND kind=? AND expires_at>? RETURNING challenge', id, kind, now())
  return row?.challenge ?? fail(401, 'This passkey request expired')
}
const ownerUser = (c: Ctx) => db(c).one<{ id: string; name: string }>("SELECT id,name FROM users WHERE role='owner'")
async function checkSetup(c: Ctx, secret: string) {
  if (await ownerUser(c)) fail(409, 'The owner has already been configured')
  if (!c.env.OWNER_SETUP_TOKEN || !await sameSecret(secret, c.env.OWNER_SETUP_TOKEN)) fail(401, 'Setup token is invalid')
}
const setup = z.object({ secret: tokenSchema, name })
const response = z.object({ challengeId: key, credential: z.record(z.string(), z.unknown()) })
async function registration(c: Ctx, kind: string, displayName: string) {
  const options = await generateRegistrationOptions({
    rpName: 'The Seeker’s Academy', rpID: origin(c).hostname, userName: 'academy-owner', userDisplayName: displayName,
    attestationType: 'none', authenticatorSelection: { userVerification: 'required', residentKey: 'required' },
    supportedAlgorithmIDs: [-7],
  })
  return { options, challengeId: await challenge(c, kind, options.challenge) }
}
async function verifyRegistration(c: Ctx, kind: string, data: z.infer<typeof response>) {
  const expectedChallenge = await consume(c, data.challengeId, kind)
  try {
    const verified = await verifyRegistrationResponse({
      response: data.credential as unknown as RegistrationResponseJSON, expectedChallenge,
      expectedOrigin: c.env.APP_ORIGIN, expectedRPID: origin(c).hostname, requireUserVerification: true,
    })
    return verified.registrationInfo?.credential ?? fail(401, 'Passkey verification failed')
  } catch { return fail(401, 'Passkey verification failed') }
}
auth.get('/session', async c => {
  const session = c.get('session')
  return c.json({ user: session ? account(session) : null, needsSetup: !(await ownerUser(c)) })
})
auth.post('/bootstrap/options', async c => {
  await throttle(c, 'setup:'+client(c), 15)
  const data = await json(c, setup)
  await checkSetup(c, data.secret)
  return c.json(await registration(c, 'setup', data.name))
})
auth.post('/bootstrap', async c => {
  await throttle(c, 'setup:'+client(c), 15)
  const data = await json(c, setup.extend(response.shape))
  await checkSetup(c, data.secret)
  const credential = await verifyRegistration(c, 'setup', data)
  const userId = uid()
  const raw = token()
  const recovery = token()
  const sessionId = uid()
  await db(c).batch([
    db(c).stmt("INSERT INTO users(id,role,name,language,created_at) VALUES(?,'owner',?,'en',?)", userId, data.name, now()),
    db(c).stmt('INSERT INTO passkeys(id,user_id,public_key,counter,transports) VALUES(?,?,?,?,?)', credential.id, userId, b64(credential.publicKey), credential.counter, JSON.stringify(credential.transports ?? [])),
    db(c).stmt('INSERT INTO owner_recovery VALUES(?,?)', await digest(recovery), userId),
    newSession(c, sessionId, await digest(raw), userId, true),
    audit(c, 'bootstrap', 'user', userId, userId),
  ])
  writeCookie(c, raw, true)
  return c.json({ recovery }, 201)
})
auth.post('/owner/options', async c => {
  await throttle(c, 'owner-auth:'+client(c), 30)
  const data = await json(c, z.object({ reauth: z.boolean().default(false) }))
  const owner = await ownerUser(c)
  if (!owner) return fail(404, 'Set up the owner first')
  const kind = data.reauth ? 'reauth:'+requireRole(c,'owner').sessionId : 'login'
  const credentials = await db(c).all<{ id: string }>('SELECT id FROM passkeys WHERE user_id=?', owner.id)
  const options = await generateAuthenticationOptions({ rpID: origin(c).hostname, userVerification: 'required', allowCredentials: credentials })
  return c.json({ options, challengeId: await challenge(c, kind, options.challenge) })
})
auth.post('/owner', async c => {
  await throttle(c, 'owner-auth:'+client(c), 30)
  const data = await json(c, response.extend({ reauth: z.boolean().default(false) }))
  const ownerSession = data.reauth ? requireRole(c,'owner') : null
  const expectedChallenge = await consume(c, data.challengeId, ownerSession ? 'reauth:'+ownerSession.sessionId : 'login')
  const saved = await db(c).one<{ id: string; user_id: string; public_key: string; counter: number }>(
    "SELECT p.id,p.user_id,p.public_key,p.counter FROM passkeys p JOIN users u ON u.id=p.user_id WHERE p.id=? AND u.role='owner' AND u.status='active'",
    typeof data.credential.id === 'string' ? data.credential.id : '')
  if (!saved) return fail(401, 'Passkey verification failed')
  let counter: number
  try {
    const verification = await verifyAuthenticationResponse({
      response: data.credential as unknown as AuthenticationResponseJSON, expectedChallenge,
      expectedOrigin: c.env.APP_ORIGIN, expectedRPID: origin(c).hostname, requireUserVerification: true,
      credential: { id: saved.id, counter: saved.counter, publicKey: from64(saved.public_key) },
    })
    if (!verification.verified) return fail(401, 'Passkey verification failed')
    counter = verification.authenticationInfo.newCounter
  } catch { return fail(401, 'Passkey verification failed') }
  const database=db(c), operation=uid(), at=now()
  const authGuard='EXISTS(SELECT 1 FROM passkeys WHERE id=? AND user_id=? AND auth_operation=?)'
  const guard=[saved.id,saved.user_id,operation]
  const writes=[database.stmt(`UPDATE passkeys SET counter=?,auth_operation=? WHERE id=? AND counter=? AND user_id=?
    AND EXISTS(SELECT 1 FROM users WHERE id=? AND status='active')`,counter,operation,saved.id,saved.counter,saved.user_id,saved.user_id)]
  let credentialToken:string|undefined
  if (ownerSession) {
    writes.push(database.stmt(`UPDATE device_sessions SET reauth_at=? WHERE id=? AND user_id=? AND revoked_at IS NULL
      AND idle_until>? AND expires_at>? AND ${authGuard}`,at,ownerSession.sessionId,saved.user_id,at,at,...guard))
  } else {
    credentialToken=token()
    const sessionId=uid()
    const life=lifetime(true)
    writes.push(database.stmt(`INSERT INTO device_sessions(id,digest,user_id,label,created_at,seen_at,idle_until,expires_at,reauth_at)
      SELECT ?,?,?,?,?,?,?,?,? WHERE ${authGuard}`,sessionId,await digest(credentialToken),saved.user_id,
      c.req.header('User-Agent')?.slice(0,160)??'Unknown device',at,at,at+life.idle,at+life.absolute,at,...guard))
    const previous=c.get('session')?.sessionId
    if(previous) {
      writes.push(database.stmt(`UPDATE device_sessions SET revoked_at=? WHERE id=? AND revoked_at IS NULL AND ${authGuard}`,at,previous,...guard),
        database.stmt(`DELETE FROM push_subscriptions WHERE session_id=? AND ${authGuard}`,previous,...guard))
    }
    writes.push(database.stmt(`INSERT INTO audit_logs SELECT ?,?,'login','user',?,? WHERE ${authGuard}`,uid(),saved.user_id,saved.user_id,at,...guard))
  }
  const changes=await database.batch(writes)
  if(!changes[0].meta.changes || !changes[1].meta.changes) fail(409,'Passkey or device changed. Try again.')
  if(credentialToken) writeCookie(c,credentialToken,true)
  return c.json({ ok: true })
})
async function recoveryOwner(c: Ctx, secret: string) {
  const hashed = await digest(secret)
  const owner = await db(c).one<{ id: string; name: string }>("SELECT u.id,u.name FROM users u JOIN owner_recovery r ON r.user_id=u.id WHERE r.digest=? AND u.role='owner' AND u.status='active'", hashed)
  return owner ? { ...owner, hashed } : fail(401, 'Recovery code is invalid')
}
auth.post('/recovery/options', async c => {
  await throttle(c, 'recovery:'+client(c), 10)
  const { secret } = await json(c, z.object({ secret: tokenSchema }))
  const owner = await recoveryOwner(c, secret)
  return c.json(await registration(c, 'recovery:'+owner.hashed, owner.name))
})
auth.post('/recovery', async c => {
  await throttle(c, 'recovery:'+client(c), 10)
  const data = await json(c, response.extend({ secret: tokenSchema }))
  const owner = await recoveryOwner(c, data.secret)
  const credential = await verifyRegistration(c, 'recovery:'+owner.hashed, data)
  const replacement = token()
  const replacementDigest = await digest(replacement)
  const raw = token()
  const rawDigest = await digest(raw)
  const sessionId = uid()
  const guard = 'EXISTS(SELECT 1 FROM owner_recovery WHERE digest=? AND user_id=?)'
  const result = await db(c).batch([
    db(c).stmt('UPDATE owner_recovery SET digest=? WHERE digest=? AND user_id=?', replacementDigest, owner.hashed, owner.id),
    db(c).stmt('DELETE FROM passkeys WHERE user_id=? AND '+guard, owner.id, replacementDigest, owner.id),
    db(c).stmt('INSERT INTO passkeys(id,user_id,public_key,counter,transports) SELECT ?,?,?,?,? WHERE '+guard, credential.id, owner.id, b64(credential.publicKey), credential.counter, JSON.stringify(credential.transports ?? []), replacementDigest, owner.id),
    db(c).stmt('UPDATE device_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL AND '+guard, now(), owner.id, replacementDigest, owner.id),
    db(c).stmt('DELETE FROM push_subscriptions WHERE session_id IN (SELECT id FROM device_sessions WHERE user_id=?) AND '+guard, owner.id, replacementDigest, owner.id),
    db(c).stmt('INSERT INTO device_sessions(id,digest,user_id,label,created_at,seen_at,idle_until,expires_at,reauth_at) SELECT ?,?,?,?,?,?,?,?,? WHERE '+guard,
      sessionId, rawDigest, owner.id, 'Recovered owner device', now(), now(), now()+lifetime(true).idle, now()+lifetime(true).absolute, now(), replacementDigest, owner.id),
  ])
  if (!result[0].meta.changes) fail(409, 'This recovery code has already been used')
  await audit(c,'recover','user',owner.id,owner.id).run()
  writeCookie(c, raw, true)
  return c.json({ recovery: replacement })
})
auth.post('/activate', async c => {
  await throttle(c, 'activate:'+client(c), 20)
  const data = await json(c, z.object({ token: tokenSchema, label: name.default('Personal device') }))
  const hash = await digest(data.token)
  const raw = token()
  const sessionId = uid()
  const time = now()
  const previous = c.get('session')?.sessionId ?? null
  const result = await db(c).batch([
    db(c).stmt(`INSERT INTO device_sessions(id,digest,user_id,label,created_at,seen_at,idle_until,expires_at)
      SELECT ?,?,u.id,?,?,?,?,? FROM activation_invites i JOIN users u ON u.id=i.user_id
      WHERE i.digest=? AND i.role=u.role AND u.status='active' AND i.expires_at>? AND i.revoked_at IS NULL AND i.consumed_by IS NULL
      AND ((u.role='parent' AND EXISTS(SELECT 1 FROM guardian_student_links g JOIN students s ON s.id=g.student_id WHERE g.guardian_id=u.id AND s.status='active'))
      OR (u.role='student' AND EXISTS(SELECT 1 FROM students s WHERE s.user_id=u.id AND s.status='active')))`,
      sessionId, await digest(raw), data.label, time, time, time + lifetime(false).idle, time + lifetime(false).absolute, hash, time),
    db(c).stmt('UPDATE activation_invites SET consumed_by=? WHERE digest=? AND EXISTS(SELECT 1 FROM device_sessions WHERE id=?)', sessionId, hash, sessionId),
    ...previous ? [
      db(c).stmt('UPDATE device_sessions SET revoked_at=? WHERE id=? AND revoked_at IS NULL AND EXISTS(SELECT 1 FROM device_sessions WHERE id=?)', time, previous, sessionId),
      db(c).stmt('DELETE FROM push_subscriptions WHERE session_id=? AND EXISTS(SELECT 1 FROM device_sessions WHERE id=?)', previous, sessionId),
    ] : [],
  ])
  if (!result[0].meta.changes) fail(401, 'Invitation expired, was revoked, or has already been used')
  writeCookie(c, raw, false)
  return c.json({ ok: true })
})
export async function revokeDevice(c: Ctx, id: string, userId?: string) {
  const check = userId ? ' AND user_id=?' : ''
  return db(c).batch([
    db(c).stmt('UPDATE device_sessions SET revoked_at=? WHERE id=?'+check, now(), id, ...(userId ? [userId] : [])),
    db(c).stmt('DELETE FROM push_subscriptions WHERE session_id IN (SELECT id FROM device_sessions WHERE id=?'+check+')', id, ...(userId ? [userId] : [])),
  ])
}
auth.post('/logout', async c => {
  const session = c.get('session')
  if (session) await revokeDevice(c, session.sessionId, session.id)
  deleteCookie(c, cookieName(c), cookieOptions(c))
  return c.json({ ok: true })
})
auth.patch('/preferences', async c => {
  const session = requireRole(c,'owner','parent','student')
  const data = await json(c,z.object({ language, promotional: z.boolean() }))
  await db(c).run('UPDATE users SET display_language=?,promotional=? WHERE id=?',data.language,Number(data.promotional),session.id)
  return c.json({ ok: true })
})
