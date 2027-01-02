type Bytes = Uint8Array<ArrayBuffer>

const text = (bytes: Bytes, offset: number, count: number) =>
  String.fromCharCode(...bytes.subarray(offset, offset + count))

function dimensions(width: number, height: number) {
  return width > 0 && height > 0 && width <= 12000 && height <= 12000 && width * height <= 32_000_000
}

function png(bytes: Bytes, view: DataView) {
  if (bytes.length < 57 || view.getUint32(0) !== 0x89504e47 || view.getUint32(4) !== 0x0d0a1a0a
    || view.getUint32(8) !== 13 || text(bytes, 12, 4) !== 'IHDR'
    || !dimensions(view.getUint32(16), view.getUint32(20))) return false
  let imageData = false
  for (let offset = 33; offset + 12 <= bytes.length;) {
    const length = view.getUint32(offset)
    const type = text(bytes, offset + 4, 4)
    offset += length + 12
    if (offset > bytes.length || !/^[a-z]{4}$/iu.test(type) || type === 'IHDR') return false
    if (type === 'IDAT' && length > 0) imageData = true
    if (type === 'IEND') return length === 0 && imageData && offset === bytes.length
  }
  return false
}

function jpeg(bytes: Bytes, view: DataView) {
  if (bytes.length < 24 || view.getUint16(0) !== 0xffd8 || view.getUint16(bytes.length - 2) !== 0xffd9) return false
  let frame = false
  for (let offset = 2; offset + 4 <= bytes.length;) {
    if (bytes[offset++] !== 0xff) return false
    while (bytes[offset] === 0xff) offset++
    if (offset + 3 > bytes.length) return false
    const marker = bytes[offset++]
    const length = view.getUint16(offset)
    if (length < 2 || offset + length > bytes.length - 2) return false
    if ([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)) {
      if (length < 11 || !dimensions(view.getUint16(offset + 5), view.getUint16(offset + 3))) return false
      frame = true
    }
    if (marker === 0xda) {
      const start = offset + length
      // Locate the first real end marker and require it to end the file.
      for (let index=start;index<bytes.length-1;index++) {
        if (bytes[index]===0xff && bytes[index+1]===0xd9) return frame && index>start && index===bytes.length-2
      }
      return false
    }
    offset += length
  }
  return false
}

function webp(bytes: Bytes, view: DataView) {
  if (bytes.length < 25 || text(bytes, 0, 4) !== 'RIFF' || text(bytes, 8, 4) !== 'WEBP' || view.getUint32(4, true) + 8 !== bytes.length) return false
  const first = text(bytes, 12, 4)
  const firstLength = view.getUint32(16, true)
  const size24 = (offset: number) => bytes[offset] + bytes[offset+1] * 256 + bytes[offset+2] * 65536 + 1
  if (first === 'VP8X' && (firstLength !== 10 || bytes.length < 30 || !dimensions(size24(24), size24(27)))) return false
  if (!['VP8X','VP8 ','VP8L'].includes(first)) return false
  let data = false
  let offset=12
  for (;offset+8<=bytes.length;) {
    const type = text(bytes, offset, 4)
    const size = view.getUint32(offset+4,true)
    const start=offset+8
    offset=start+size+(size%2)
    if (offset>bytes.length) return false
    if (type==='VP8 ') {
      if (size<10 || view.getUint16(start+3)!==0x9d01 || bytes[start+5]!==0x2a
        || !dimensions(view.getUint16(start+6,true)&0x3fff,view.getUint16(start+8,true)&0x3fff)) return false
      data=true
    } else if(type==='VP8L') {
      if(size<5||bytes[start]!==0x2f) return false
      const bits=view.getUint32(start+1,true)
      if(!dimensions((bits&0x3fff)+1,((bits>>>14)&0x3fff)+1)) return false
      data=true
    } else if(type==='ANMF' && first==='VP8X' && size>=24) {
      data=true
    }
  }
  return data && offset===bytes.length
}

function pdf(bytes: Bytes) {
  if (bytes.length < 64 || !/^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/u.test(text(bytes,0,10))) return false
  const trailerOffset=Math.max(0,bytes.length-1024)
  const trailer=text(bytes,trailerOffset,1024)
  const end=/startxref[\t \r\n]+(\d+)[\t \r\n]+%%EOF[\t \r\n]*$/u.exec(trailer)
  if (!end) return false
  const offset=Number(end[1])
  if (!Number.isSafeInteger(offset) || offset<9 || offset>=trailerOffset+end.index) return false
  // PDFs can use a traditional cross-reference table or a cross-reference stream.
  const xref=text(bytes,offset,512)
  return /^xref\s+\d+\s+\d+/u.test(xref)
    || /^\d+\s+\d+\s+obj\s*<<[\s\S]*?\/Type\s*\/XRef\b/u.test(xref)
}

export function fileSignature(bytes: Bytes, mime: string) {
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  switch(mime) {
    case 'image/png': return png(bytes,view)
    case 'image/jpeg': return jpeg(bytes,view)
    case 'image/webp': return webp(bytes,view)
    case 'application/pdf': return pdf(bytes)
    default: return false
  }
}

export function publicPhotoFormat(bytes:Bytes) {
  if(!fileSignature(bytes,'image/webp')) return false
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  // Browser re-encoding removes source metadata. This also enforces the clean format on upload.
  const allowed=new Set(['VP8X','VP8 ','VP8L','ALPH'])
  for(let offset=12;offset+8<=bytes.length;) {
    if(!allowed.has(text(bytes,offset,4))) return false
    const size=view.getUint32(offset+4,true)
    offset+=8+size+size%2
  }
  return true
}
