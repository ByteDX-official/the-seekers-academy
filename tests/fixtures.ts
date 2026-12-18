// Generate a valid, self-contained PDF for exact-size and download checks.
export function examplePdf(narrativeBytes=48) {
  const chunks:Buffer[]=[]
  const offsets:number[]=[]
  let offset=0
  const push=(text:string)=>{const part=Buffer.from(text,'ascii');chunks.push(part);offset+=part.length}
  push('%PDF-1.4\n')
  function object(id:number,body:string) {
    offsets.push(offset)
    push(id+' 0 obj\n'+body+'\nendobj\n')
  }
  object(1,'<< /Type /Catalog /Pages 2 0 R >>')
  object(2,'<< /Type /Pages /Count 1 /Kids [3 0 R] >>')
  object(3,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R >>')
  const content=' '.repeat(narrativeBytes)+'\n'
  object(4,'<< /Length '+content.length+' >>\nstream\n'+content+'endstream')
  const xref=offset
  push('xref\n0 5\n0000000000 65535 f \n')
  for(const start of offsets) push(String(start).padStart(10,'0')+' 00000 n \n')
  push('trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n')
  return Buffer.concat(chunks)
}

export function maxPdf() {
  const limit=1_048_576
  let bytes=limit-examplePdf(0).length
  let doc=examplePdf(bytes)
  while(doc.length!==limit) {
    bytes+=limit-doc.length
    doc=examplePdf(bytes)
  }
  return doc
}
