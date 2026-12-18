import { Hono } from 'hono'
import { key } from '../shared/domain'
import { audit, db, fail, now, requireRole, throttle, uid } from './core'
import type { AppContext, Ctx } from './core'
import { fileSignature, publicPhotoFormat } from './file-format'

const maxBytes=1024*1024
const chunkSize=128*1024
const extensions:Record<string,string>={'image/png':'png','image/jpeg':'jpg','image/webp':'webp','application/pdf':'pdf'}
type StoredFile={uploader:string;name:string;mime:string;bytes:number;chunks:number;purpose:string}
export const files=new Hono<AppContext>()
files.post('/',async c=>{
  const session=requireRole(c,'owner')
  await throttle(c,'upload:'+session.id,15)
  const mime=c.req.header('Content-Type')??''
  const purpose=c.req.header('X-File-Purpose')??'private'
  if(purpose!=='private' && (purpose!=='achievement_photo'||session.role!=='owner')) fail(403,'Access denied')
  if(!Object.hasOwn(extensions,mime)) fail(415,'Upload JPEG, PNG, WebP or PDF')
  if(Number(c.req.header('Content-Length')??0)>maxBytes) fail(413,'Attachment exceeds 1 MiB')
  const reader=c.req.raw.body?.getReader()
  const buffer=new Uint8Array(maxBytes)
  let length=0
  if(reader) {
    for(;;) {
      const part=await reader.read()
      if(part.done) break
      if(length+part.value.byteLength>maxBytes) { await reader.cancel();fail(413,'Attachment exceeds 1 MiB') }
      buffer.set(part.value,length)
      length+=part.value.byteLength
    }
  }
  const bytes=buffer.subarray(0,length)
  if(purpose==='achievement_photo' ? mime!=='image/webp'||!publicPhotoFormat(bytes) : !fileSignature(bytes,mime)) {
    fail(415,'The file content does not match its type')
  }
  let filename='attachment'
  try { filename=decodeURIComponent(c.req.header('X-File-Name')??filename) } catch { /* use default */ }
  filename=filename.normalize('NFKC').replace(/[^\p{L}\p{N} _.-]/gu,'_').slice(0,110).replace(/\.[^.]*$/u,'').trim() || 'attachment'
  filename+='.'+extensions[mime]
  const id=uid()
  const database=db(c)
  const count=Math.ceil(length/chunkSize)
  const writes=[database.stmt('INSERT INTO attachments(id,uploader,name,mime,bytes,chunks,created_at,purpose) VALUES(?,?,?,?,?,?,?,?)',id,session.id,filename,mime,length,count,now(),purpose)]
  for(let seq=0;seq<count;seq++) writes.push(database.stmt('INSERT INTO attachment_chunks VALUES(?,?,?)',id,seq,buffer.slice(seq*chunkSize,Math.min(length,(seq+1)*chunkSize)).buffer))
  await database.batch([...writes,audit(c,'upload','attachment',id)])
  return c.json({id,name:filename},201)
})
files.get('/:id',async c=>{
  const session=requireRole(c,'owner','parent','student')
  const id=key.parse(c.req.param('id'))
  const database=db(c)
  const file=await database.one<StoredFile>('SELECT uploader,name,mime,bytes,chunks,purpose FROM attachments WHERE id=?',id)
  if(!file) return fail(404,'Attachment unavailable')
  if(session.role!=='owner') {
    if(file.purpose!=='private') fail(404,'Attachment unavailable')
    const access=await database.one(`SELECT (EXISTS(SELECT 1 FROM announcements WHERE attachment_id=? AND status='published')
       OR EXISTS(SELECT 1 FROM custom_messages m JOIN notifications n ON n.kind='custom' AND n.reference_id=m.id
          JOIN notification_recipients r ON r.notification_id=n.id WHERE m.attachment_id=? AND r.user_id=?)
       OR EXISTS(SELECT 1 FROM report_files rf JOIN students s ON s.id=rf.student_id WHERE rf.attachment_id=? AND s.status='active'
        AND (s.user_id=? OR EXISTS(SELECT 1 FROM guardian_student_links WHERE student_id=s.id AND guardian_id=?)))
       OR (?='parent' AND (
         EXISTS(SELECT 1 FROM academy_settings WHERE payment_qr=? AND EXISTS(SELECT 1 FROM guardian_student_links g JOIN students s ON s.id=g.student_id WHERE g.guardian_id=? AND s.status='active'))
         OR EXISTS(SELECT 1 FROM payment_proofs p JOIN students s ON s.id=p.student_id JOIN guardian_student_links g ON g.student_id=s.id
           WHERE p.attachment_id=? AND p.guardian_id=? AND g.guardian_id=? AND s.status='active')
         OR (?=? AND NOT EXISTS(SELECT 1 FROM payment_proofs p WHERE p.attachment_id=?))
       ))) allowed`,id,id,session.id,id,session.id,session.id,session.role,id,session.id,id,session.id,session.id,session.id,file.uploader,id)
    if(!(access as {allowed?:number}|null)?.allowed) fail(404,'Attachment unavailable')
  }
  return serveAttachment(c,id,file)
})

export async function serveAttachment(c:Ctx,id:string,file:StoredFile,inline=false) {
  const database=db(c)
  const chunks=await database.all<{seq:number;data:ArrayBuffer|number[]}>('SELECT seq,data FROM attachment_chunks WHERE attachment_id=? ORDER BY seq',id)
  const bytes=new Uint8Array(file.bytes)
  let offset=0
  if(chunks.length!==file.chunks || file.chunks!==Math.ceil(file.bytes/chunkSize)) return fail(404,'Attachment unavailable')
  for(const [index,chunk] of chunks.entries()) {
    const data=Array.isArray(chunk.data)?Uint8Array.from(chunk.data):new Uint8Array(chunk.data)
    if(chunk.seq!==index || data.length!==Math.min(chunkSize,file.bytes-offset)) fail(404,'Attachment unavailable')
    bytes.set(data,offset)
    offset+=data.length
  }
  if(offset!==file.bytes) fail(404,'Attachment unavailable')
  return new Response(bytes,{headers:{
    'Content-Type':file.mime,'Content-Length':String(file.bytes),
    'Content-Disposition':(inline?"inline":"attachment")+"; filename=attachment."+extensions[file.mime]+"; filename*=UTF-8''"+encodeURIComponent(file.name).replaceAll("'",'%27'),
    'Content-Security-Policy':"default-src 'none'; sandbox",
  }})
}
