import { readFileSync } from 'node:fs'
import Papa from 'papaparse'
import { registerHooks } from 'node:module'

registerHooks({resolve(specifier,context,next){
  return next(specifier.startsWith('.')&&!/\.[a-z]+$/u.test(specifier)?specifier+'.ts':specifier,context)
}})
const { dataset }=await import('../shared/assessment/schema.ts')

const source=process.argv[2]
if(!source) throw new Error('Pass a UTF-8 questions CSV path')
const input=readFileSync(source,'utf8').replace(/^\uFEFF/u,'')
if(Buffer.byteLength(input)>178000) throw new Error('Split this CSV into smaller batches')
const headings=['id','catalogue','medium','chapter','type','difficulty','marks','language','text','option_a','option_b','option_c','option_d','answer']
const parsed=Papa.parse(input,{header:true,skipEmptyLines:'greedy'})
if(parsed.errors.length||parsed.meta.renamedHeaders&&Object.keys(parsed.meta.renamedHeaders).length||
  parsed.meta.fields?.length!==headings.length||headings.some(name=>!parsed.meta.fields?.includes(name))) {
  throw new Error('Invalid CSV headings, quoting or field count. See IMPORT_GUIDE.md.')
}
const output=dataset.parse({schemaVersion:1,questions:parsed.data.map(row=>{
  const options=[row.option_a,row.option_b,row.option_c,row.option_d].map(value=>value.trim())
  const optionCount=options.filter(Boolean).length
  if(options.slice(0,optionCount).some(value=>!value)) throw new Error('MCQ options must be contiguous from A')
  if(row.type!=='mcq'&&(optionCount||row.answer)) throw new Error('Options require MCQ type')
  return {id:row.id,catalogue:row.catalogue,medium:row.medium,refs:[{chapter:row.chapter}],type:row.type,difficulty:row.difficulty,
    marks:Number(row.marks),body:[{format:'text',text:row.text,lang:row.language}],revision:1,equivalent:row.id,
    provenance:'private',reuse:'private',verification:'unverified',
    options:optionCount?options.slice(0,optionCount).map(text=>[{format:'text',text,lang:row.language}]):undefined,
    answer:row.answer?'ABCD'.indexOf(row.answer.trim().toUpperCase()):undefined}
})})
process.stdout.write(JSON.stringify(output,null,2)+'\n')
