import { companionChapters, urduCatalogue } from '../academic/pectaa-2027/textbooks'
import type { LanguageBundle } from '../shared/assessment/language-release'

export function urduReleaseFixture():LanguageBundle {
  const edition=urduCatalogue.companions![0]
  const inventory:LanguageBundle['index']['inventory']=[
    ...Array.from({length:480},(_,i)=>({id:'board-'+i,status:'board' as const})),
    ...Array.from({length:99},(_,i)=>({id:'archive-'+i,status:'excluded' as const})),
    {id:'central','status':'central-idea'},
  ]
  return {index:{subject:'urdu',archiveSha256:'a'.repeat(64),inventory,aliases:[],batches:[{file:'batch.json',sha256:'b'.repeat(64)}]},
    questions:inventory.slice(0,480).map(({id},i)=>({
      id:'fixture-'+id,catalogue:urduCatalogue.id,medium:'ur',revision:1,equivalent:'fixture-'+id,
      type:'writing',skills:['essay'],refs:[{chapter:companionChapters.urdu}],difficulty:'medium',marks:15,
      body:[{format:'text',lang:'ur',text:'Fictional essay topic '+i}],
      provenance:'textbook',reuse:'private',verification:'reviewed',
      evidence:{source:edition.source,page:'Fixture p. 5'},
      alignment:{edition:edition.id,textbook:edition.source,curriculumVersion:urduCatalogue.curriculumVersion!,pages:'5',reviewed:'2027-01-01'},
      languageSource:{id,kind:'textbook',localReview:true},
    })),
  }
}
