import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { basename, join, relative, resolve, isAbsolute } from 'node:path'

const [output,delivery,...files]=process.argv.slice(2)
if(!output||!['official-download','private-attachment','private-repository'].includes(delivery)||!files.length||files.length>20) {
  throw new Error('Usage: node scripts/assessment-intake.mjs PRIVATE_DIRECTORY DELIVERY FILE.pdf [FILE.pdf ...]')
}
const current=spawnSync('git',['rev-parse','--show-toplevel'],{encoding:'utf8'})
const repo=current.status===0?current.stdout.trim():process.cwd()
function privateLocation(path) {
  const fromRepo=relative(repo,path)
  return fromRepo.startsWith('..'+'/')||isAbsolute(fromRepo)||fromRepo==='..'
}
if(!privateLocation(resolve(output))) throw new Error('Keep private source files outside the application checkout')
mkdirSync(output,{recursive:true,mode:0o700})
const directory=realpathSync(output)
if(!privateLocation(directory)||spawnSync('git',['-C',directory,'rev-parse','--is-inside-work-tree']).status===0) {
  throw new Error('Use a private scratch directory outside Git worktrees')
}
if(statSync(directory).mode&0o077) throw new Error('Use a private scratch directory with 0700 permissions')

function utility(command,args){
  const result=spawnSync(command,args,{encoding:'utf8',timeout:60_000,maxBuffer:12*1024*1024,env:{...process.env,LC_ALL:'C'}})
  if(result.status!==0) throw new Error(command+' could not read the supplied PDF')
  return result.stdout
}
const records=[]
for(const file of files) {
  const stat=statSync(file)
  if(!stat.isFile()||stat.size<5||stat.size>80*1024*1024) throw new Error('Use individual PDF files no larger than 80 MiB')
  const pdf=readFileSync(file)
  if(!pdf.subarray(0,5).equals(Buffer.from('%PDF-'))) throw new Error('The supplied file does not start with a PDF signature')
  const sha256=createHash('sha256').update(pdf).digest('hex')
  const original=join(directory,sha256+'.pdf')
  try {writeFileSync(original,pdf,{flag:'wx',mode:0o600})} catch(error) {
    if(error.code!=='EEXIST'||!readFileSync(original).equals(pdf)) throw error
  }
  const info=utility('pdfinfo',[original])
  const pages=Number(/^Pages:\s+(\d+)$/mu.exec(info)?.[1])
  if(!Number.isSafeInteger(pages)||pages<1||pages>1000) throw new Error('PDF page count is unreadable or exceeds 1,000')
  const extraction=utility('pdftotext',['-layout','-enc','UTF-8',original,'-'])
  const extractedPages=extraction.split('\f')
  const textPages=Array.from({length:pages},(_,index)=>{
    const text=extractedPages[index]??''
    return {page:index+1,hasText:/\p{L}|\p{N}/u.test(text),text}
  })
  const record={name:basename(file),delivery,sha256,bytes:stat.size,pages,
    textPages:textPages.filter(page=>page.hasText).map(page=>page.page),
    needsVisualReview:textPages.filter(page=>!page.hasText || page.text.includes('\uFFFD')).map(page=>page.page),
    applicability:'unverified',reuse:'unknown'}
  const save=(extension,value)=>writeFileSync(join(directory,sha256+extension),JSON.stringify(value,null,2)+'\n',{mode:0o600})
  save('.pages.private.json',textPages)
  save('.intake.private.json',record)
  records.push(record)
}
console.log(JSON.stringify({schemaVersion:1,documents:records},null,2))
