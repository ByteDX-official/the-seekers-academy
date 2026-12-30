import type { Pattern } from './schema'

export const defaultPattern:Pattern={title:'Daily test',duration:45,kind:'custom',sections:[
  {title:'Objective',instructions:'',groups:[{count:5,attempt:5,marks:1,types:['mcq'],chapters:[]}]},
  {title:'Subjective',instructions:'',groups:[
    {count:5,attempt:5,marks:2,types:['short','grammar','vocabulary','translation','poetry','prose','comprehension'],chapters:[]},
    {count:2,attempt:2,marks:5,types:['long','essay','letter','application','translation','poetry','prose','grammar','comprehension'],chapters:[]},
  ]},
]}
