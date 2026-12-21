import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createECDH, randomBytes } from 'node:crypto'
export const readVars = (path) => Object.fromEntries(readFileSync(path,'utf8').split(/\r?\n/)
  .filter(line => /^[A-Z_]+=/u.test(line)).map(line => [line.split('=')[0], line.slice(line.indexOf('=')+1)]))
const path = '.dev.vars'
const action = process.argv[2]
if (action === 'setup') {
  const vars = existsSync(path) ? readVars(path) : {}
  const additions = Object.fromEntries(Object.entries(readVars('.dev.vars.example')).filter(([key,value]) => value && !vars[key]))
  if (!existsSync(path) || vars.OWNER_SETUP_TOKEN==='') additions.OWNER_SETUP_TOKEN = randomBytes(32).toString('base64url')
  if (!vars.VAPID_PUBLIC_KEY && !vars.VAPID_PRIVATE_KEY) {
    const ecdh = createECDH('prime256v1')
    ecdh.generateKeys()
    additions.VAPID_PUBLIC_KEY = ecdh.getPublicKey().toString('base64url')
    const privateKey = Buffer.alloc(32)
    const scalar = ecdh.getPrivateKey()
    scalar.copy(privateKey, 32-scalar.length)
    additions.VAPID_PRIVATE_KEY = privateKey.toString('base64url')
  }
  if (Object.keys(additions).length) {
    const existing = existsSync(path) ? readFileSync(path, 'utf8') : ''
    const replaced = existing.split(/\r?\n/).filter(line => !Object.hasOwn(additions,line.split('=')[0])).join('\n').trim()
    writeFileSync(path, [replaced, ...Object.entries(additions).map(([k,v]) => k+'='+v)].filter(Boolean).join('\n')+'\n',{mode:0o600})
  }
  console.log('Local configuration ready. Keep .dev.vars private and open http://localhost:5173/setup after migrating and starting the app.')
}
if (action === 'check' || action === 'setup') {
  const vars = readVars(path)
  if (vars.APP_ENV !== 'development' || vars.APP_ORIGIN !== 'http://localhost:5173' ||
      vars.ACADEMY_TIMEZONE !== 'Asia/Karachi' || !['true','false'].includes(vars.PUSH_ENABLED) ||
      !/^B[A-Za-z0-9_-]{86}$/u.test(vars.VAPID_PUBLIC_KEY ?? '') ||
      !/^[A-Za-z0-9_-]{43}$/u.test(vars.VAPID_PRIVATE_KEY ?? '') ||
      (vars.OWNER_SETUP_TOKEN && !/^[A-Za-z0-9_-]{43,}$/u.test(vars.OWNER_SETUP_TOKEN))) {
    throw new Error('Invalid local configuration. Check the example and preserve your existing keys.')
  }
  const key = createECDH('prime256v1')
  key.setPrivateKey(Buffer.from(vars.VAPID_PRIVATE_KEY,'base64url'))
  if (key.getPublicKey().toString('base64url') !== vars.VAPID_PUBLIC_KEY) throw new Error('Mismatched VAPID keys')
  console.log('Local configuration validated.')
}
if (action === 'production') {
  const config = JSON.parse(readFileSync(process.argv[3]??'wrangler.jsonc','utf8'))
  const origin = new URL(config.vars.APP_ORIGIN)
  const id = config.d1_databases[0].database_id
  if (config.vars.APP_ENV !== 'production' || origin.protocol !== 'https:' ||
      origin.origin !== config.vars.APP_ORIGIN || /localhost|127\.|\.local$|\[|\.invalid$/u.test(origin.hostname) ||
      !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/iu.test(id) || id === '00000000-0000-0000-0000-000000000000' ||
      config.d1_databases[0].remote || config.limits || config.placement?.mode === 'smart' ||
      (config.vars.PUSH_ENABLED === 'true' && (!/^B[A-Za-z0-9_-]{86}$/u.test(config.vars.VAPID_PUBLIC_KEY ?? '') ||
          !/^mailto:[^@\s]+@[^@\s]+\.[^@\s]+$/u.test(config.vars.VAPID_SUBJECT ?? '') ||
          config.vars.VAPID_SUBJECT.endsWith('.invalid')))) {
    throw new Error('Production preflight failed. Configure production origin and D1 UUID after the owner approves.')
  }
  console.log('Production configuration passed static preflight.')
}
