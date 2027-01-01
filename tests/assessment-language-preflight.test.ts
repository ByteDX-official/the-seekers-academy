import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import { zipSync } from 'fflate'
import { expect, it } from 'vitest'
import { companionChapters, urduCatalogue } from '../academic/pectaa-2027/textbooks'

it('reports a changed stable ID and active archival record without writing to the database',()=>{
  const dir=mkdtempSync(join(tmpdir(),'academy-preflight-'))
  try {
    const archive=zipSync({'fixture.json':new Uint8Array([123,125])})
    const archivePath=join(dir,'fixture.zip')
    const indexPath=join(dir,'index.json')
    const dbPath=join(dir,'existing.sqlite')
    writeFileSync(archivePath,archive)
    const inventory=Object.entries({board:479,'central-idea':5,excluded:94,held:1}).flatMap(([status,count])=>
      Array.from({length:count},(_,i)=>({id:status+'-'+i,status})))

    const edition=urduCatalogue.companions![0]
    const chapter=companionChapters.urdu
    const candidate={
      id:'fixture-current',catalogue:urduCatalogue.id,medium:'ur',revision:1,equivalent:'fixture-current',
      type:'writing',skills:['essay'],refs:[{chapter}],difficulty:'medium',marks:15,
      body:[{format:'text',lang:'ur',text:'Fictional reviewed essay topic'}],
      provenance:'textbook',reuse:'private',verification:'reviewed',
      evidence:{source:edition.source,page:'Fixture p. 5'},
      alignment:{edition:edition.id,textbook:edition.source,curriculumVersion:urduCatalogue.curriculumVersion,pages:'5',reviewed:'2026-12-01'},
      languageSource:{id:'board-0',kind:'textbook',localReview:true},
    }
    const batch=JSON.stringify({schemaVersion:1,questions:[candidate]})
    writeFileSync(join(dir,'batch.json'),batch)
    const index={subject:'urdu',archiveSha256:createHash('sha256').update(archive).digest('hex'),inventory,aliases:[],
      batches:[{file:'batch.json',sha256:createHash('sha256').update(batch).digest('hex')}]}
    writeFileSync(indexPath,JSON.stringify(index))
    const db=new DatabaseSync(dbPath)
    db.exec('CREATE TABLE assessment_questions(institution TEXT, catalogue TEXT, medium TEXT, id TEXT, active INTEGER, body TEXT)')
    const put=db.prepare("INSERT INTO assessment_questions VALUES('academy',?,'ur',?,1,?)")
    const old={...candidate,body:[{...candidate.body[0],text:'Previous fictional topic'}]}
    const archival={...candidate,id:'fixture-archive',type:'central-idea',languageSource:{...candidate.languageSource,id:'central-idea-0'}}
    for(const item of [old,archival]) put.run(urduCatalogue.id,item.id,JSON.stringify(item))
    db.close()

    const run=()=>spawnSync(process.execPath,['--disable-warning=ExperimentalWarning','scripts/assessment-language-preflight.mjs',
      archivePath,indexPath,dbPath],{encoding:'utf8'})
    const result=run()
    expect(result.status,result.stderr).toBe(2)
    expect(result.stdout,result.stderr).not.toBe('')
    expect(JSON.parse(result.stdout)).toMatchObject({
      effective:1,updates:1,activeNonSelectable:1,missingSelectable:478,readyForExistingAddOnlyImporter:false,
    })
    const read=new DatabaseSync(dbPath,{readOnly:true})
    expect(read.prepare('SELECT body FROM assessment_questions ORDER BY id').all().map(row=>JSON.parse(String(row.body)))).toEqual([archival,old])
    read.close()
    writeFileSync(indexPath,JSON.stringify({...index,archiveSha256:'0'.repeat(64)}))
    expect(run().stderr).toContain('SHA-256 differs')
  } finally {rmSync(dir,{recursive:true,force:true})}
})
