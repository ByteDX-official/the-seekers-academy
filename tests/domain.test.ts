import { createECDH, createDecipheriv, randomBytes, hkdfSync, createPublicKey, verify } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { addDays, anchorDay, cycleFor, daysBetween, overallCoverage, pkDate } from '../shared/domain'
import { b64 } from '../worker/core'
import { makePush, trustedEndpoint } from '../worker/alerts'
import { fileSignature } from '../worker/file-format'
import { examplePdf } from './fixtures'
import type { Env } from '../worker/core'

describe('Karachi billing calendar',()=>{
  it('uses PKT at the UTC day boundary',()=>{
    expect(pkDate(new Date('2027-01-01T18:59:59Z'))).toBe('2027-01-01')
    expect(pkDate(new Date('2027-01-01T19:00:00Z'))).toBe('2027-01-02')
  })
  it('preserves the admission anchor across years and short months',()=>{
    expect(cycleFor('2026-12-18',18,10)).toEqual({start:'2026-12-18',end:'2027-01-17',due:'2026-12-27'})
    expect(anchorDay('2028-02-15',31)).toBe('2028-02-29')
    expect(anchorDay('2027-02-15',30)).toBe('2027-02-28')
    expect(anchorDay('2027-02-15',29,1)).toBe('2027-03-29')
    expect(anchorDay('2027-02-15',31,1)).toBe('2027-03-31')
    expect(cycleFor('2027-02-01',31,31)).toEqual({start:'2027-01-31',end:'2027-02-27',due:'2027-02-27'})
    expect(addDays('2027-12-31',1)).toBe('2028-01-01')
    expect(daysBetween('2028-02-28','2028-03-01')).toBe(2)
  })
})
describe('Academic summaries',()=>{
  it('keeps unknown coverage separate from actual zero',()=>{
    expect(overallCoverage([{percent:100,weight:2},{percent:0,weight:1},{percent:null,weight:4}]))
      .toEqual({percent:66.7,known:2,total:3,knownWeight:3,totalWeight:7})
    expect(overallCoverage([{percent:null,weight:1}]).percent).toBeNull()
  })
})
describe('Attachment signatures',()=>{
  it('rejects unsupported or mislabelled content',()=>{
    const html=new TextEncoder().encode('<script>alert(1)</script>')
    expect(fileSignature(html,'application/pdf')).toBe(false)
    expect(fileSignature(html,'image/svg+xml')).toBe(false)
    expect(fileSignature(new TextEncoder().encode('%PDF-1.7\n%%EOF\n'),'application/pdf')).toBe(false)
    expect(fileSignature(new Uint8Array(examplePdf()),'application/pdf')).toBe(true)
  })
})
describe('RFC 8291 encrypted push and RFC 8292 VAPID',()=>{
  it('allows documented providers and rejects arbitrary destinations',()=>{
    expect(trustedEndpoint('https://fcm.googleapis.com/fcm/send/example')).toBe(true)
    expect(trustedEndpoint('https://web.push.apple.com/example')).toBe(true)
    expect(trustedEndpoint('https://updates.push.services.mozilla.com/wpush/v2/example')).toBe(true)
    for(const url of ['https://fcm.googleapis.com.invalid/a','http://fcm.googleapis.com/a','https://fcm.googleapis.com@127.0.0.1/a','https://[::1]/a','https://fcm.googleapis.com:9999/a']) {
      expect(trustedEndpoint(url)).toBe(false)
    }
  })
  it('independently decrypts a payload and verifies its VAPID signature',async()=>{
    const browser=createECDH('prime256v1'), vapor=createECDH('prime256v1')
    const browserKey=browser.generateKeys()
    const publicKey=vapor.generateKeys()
    const privateKey=Buffer.alloc(32)
    const scalar=vapor.getPrivateKey()
    scalar.copy(privateKey,32-scalar.length)
    const auth=randomBytes(16)
    const env={VAPID_SUBJECT:'mailto:test@example.invalid',VAPID_PUBLIC_KEY:b64(publicKey),VAPID_PRIVATE_KEY:b64(privateKey)} as Env
    const result=await makePush(env,'https://fcm.googleapis.com/fcm/send/example',b64(browserKey),b64(auth))
    expect(result.headers['content-encoding']).toBe('aes128gcm')
    const body=Buffer.from(result.body)
    const salt=body.subarray(0,16)
    const idLength=body[20]
    const serverKey=body.subarray(21,21+idLength)
    const enc=body.subarray(21+idLength)
    const shared=browser.computeSecret(serverKey)
    const material=hkdfSync('sha256',shared,auth,Buffer.concat([Buffer.from('WebPush: info\0'),browserKey,serverKey]),32)
    const contentKey=hkdfSync('sha256',material,salt,Buffer.from('Content-Encoding: aes128gcm\0'),16)
    const nonce=hkdfSync('sha256',material,salt,Buffer.from('Content-Encoding: nonce\0'),12)
    const decipher=createDecipheriv('aes-128-gcm',contentKey,nonce)
    decipher.setAuthTag(enc.subarray(-16))
    const decrypted=Buffer.concat([decipher.update(enc.subarray(0,-16)),decipher.final()])
    const delimiter=decrypted.findLastIndex((byte:number)=>byte!==0)
    expect(decrypted[delimiter]).toBe(2)
    expect(JSON.parse(decrypted.subarray(0,delimiter).toString())).toMatchObject({path:'/portal/updates'})
    const jwt=result.headers.authorization.match(/t=([^,]+)/u)?.[1]??''
    const [header,payload,signature]=jwt.split('.')
    const key=createPublicKey({format:'jwk',key:{kty:'EC',crv:'P-256',x:b64(publicKey.subarray(1,33)),y:b64(publicKey.subarray(33))}})
    expect(verify('sha256',Buffer.from(header+'.'+payload),{key,dsaEncoding:'ieee-p1363'},Buffer.from(signature,'base64url'))).toBe(true)
    expect(JSON.parse(Buffer.from(payload,'base64url').toString()).aud).toBe('https://fcm.googleapis.com')
  })
})
