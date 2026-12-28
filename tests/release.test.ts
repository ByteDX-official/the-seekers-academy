import { describe, expect, it } from 'vitest'
import { academyPackage, publicAndroidRelease, validAndroidRelease } from '../shared/android'
import { displayInstant, displayTimeRange, displayWallTime, splitWallTime, toWallTime } from '../shared/time-display'

describe('Karachi time presentation',()=>{
  it('keeps wall-clock storage stable while showing midnight, noon and afternoon in 12-hour notation',()=>{
    const times=[['00:00','12:00 AM'],['12:00','12:00 PM'],['14:00','2:00 PM'],['15:00','3:00 PM'],
      ['15:15','3:15 PM'],['15:30','3:30 PM'],['17:00','5:00 PM'],['23:59','11:59 PM']]
    for(const [stored,display] of times) {
      expect(displayWallTime(stored)).toBe(display)
      const parts=splitWallTime(stored)!
      expect(toWallTime(parts.hour,parts.minute,parts.period)).toBe(stored)
    }
    expect(displayTimeRange('15:15','17:00','ur-Latn')).toBe('3:15 PM – 5:00 PM')
    expect(displayWallTime('12:00','ur')).toBe('12:00 بعد دوپہر')
    expect(toWallTime('13','05','AM')).toBe('')
    expect(toWallTime('12','60','PM')).toBe('')
    expect(displayWallTime('24:00')).toBe('')
  })
  it('converts instants in Asia/Karachi even when UTC is on another day',()=>{
    expect(displayInstant(Date.parse('2026-12-28T19:00:00Z'))).toBe('12:00 AM')
    expect(displayInstant(Date.parse('2026-12-28T07:00:00Z'))).toBe('12:00 PM')
    expect(displayInstant(Date.parse('2026-12-28T10:15:00Z'))).toBe('3:15 PM')
  })
})

describe('static Android release policy',()=>{
  const first={packageId:academyPackage,version:'1.0.0',versionCode:1,sha256:'0'.repeat(64),size:1024,
    certificate:'AB:'.repeat(31)+'AB',channel:'direct',available:true,minimumVersionCode:1,policy:'optional',
    publishedAt:'2026-12-28',notes:'First official build'}
  it('exposes only validated, published static metadata with a fixed download path',()=>{
    expect(validAndroidRelease(first)).toBe(true)
    if(!validAndroidRelease(first)) throw new Error('Invalid fixture')
    expect(publicAndroidRelease({...first,...{path:'https://elsewhere.invalid',hidden:'unused'}}))
      .toEqual({...first,path:'/downloads/academy.apk',verified:true})
    for(const invalid of [{available:false},{channel:'play'},{publishedAt:'2026-02-31'},{size:26*1024*1024},
      {certificate:'AAAA'},{notes:'x'.repeat(2001)},{versionCode:1.5},{policy:'mandatory'}]) {
      expect(validAndroidRelease({...first,...invalid})).toBe(false)
    }
  })
  it('requires a coherent and explicit minimum version for a mandatory release',()=>{
    const later={...first,versionCode:3,version:'1.2.0'}
    expect(validAndroidRelease({...later,policy:'mandatory',minimumVersionCode:2})).toBe(true)
    expect(validAndroidRelease({...later,policy:'mandatory',minimumVersionCode:4})).toBe(false)
    expect(validAndroidRelease({...later,minimumVersionCode:2})).toBe(false)
  })
})
