import type { PaperSet } from '../../../shared/assessment/engine'
import type { PaperSnapshot } from '../../../shared/assessment/paper'
import { layoutPages, useUrdu } from './render'
import type { Layout } from './render'
import { download } from './download'
import { paperFileStem } from './formatting'

export async function outputPdf(paper:PaperSnapshot,set:PaperSet,layout:Layout,kind:'pdf'|'print',keys=false) {
  const host=document.createElement('div')
  host.id='assessment-print-host'
  host.style.cssText='position:fixed;top:0;left:-10000px;width:794px;pointer-events:none'
  host.setAttribute('aria-hidden','true')
  document.body.appendChild(host)
  let printing=false
  try {
    const pages=await layoutPages(host,paper,set,layout,keys)
    if(kind==='print') {
      const printStyle=document.createElement('style')
      printStyle.textContent='@media print { @page { size:A4; margin:0 } body>*:not(#assessment-print-host) { display:none!important } html,body { margin:0!important; padding:0!important; background:white!important } #assessment-print-host { position:static!important;width:auto!important; } .assessment-sheet { page-break-after:always; width:210mm!important; height:296.9mm!important; } .assessment-sheet:last-child { page-break-after:auto; } }'
      document.head.appendChild(printStyle)
      const previousTitle=document.title
      document.title=paper.meta.title
      const clean=()=>{
        window.clearTimeout(timer)
        window.removeEventListener('afterprint',clean)
        printStyle.remove()
        host.remove()
        if(document.title===paper.meta.title) document.title=previousTitle
      }
      const timer=window.setTimeout(clean,300_000)
      window.addEventListener('afterprint',clean,{once:true})
      try {window.print();printing=true} catch(error) {clean();throw error}
    } else {
      const [{PDFDocument},{toPng}]=await Promise.all([import('pdf-lib'),import('html-to-image')])
      const pdf=await PDFDocument.create()
      pdf.setTitle(paper.meta.title)
      // Keep font data inside the rasterized page and avoid scanning application stylesheets.
      let fontEmbedCSS=''
      if(useUrdu(paper)||pages.some(page=>page.querySelector('[lang="ur"]'))) {
        const response=await fetch('/assets/fonts/noto-nastaliq-urdu.ttf')
        if(!response.ok) throw new Error('Unable to load the Urdu font for PDF export.')
        const {strFromU8}=await import('fflate')
        const base64=btoa(strFromU8(new Uint8Array(await response.arrayBuffer()),true))
        fontEmbedCSS='@font-face{font-family:"Noto Nastaliq Urdu";src:url(data:font/ttf;base64,'+base64+
          ') format("truetype");font-weight:400;}'
      }
      for(const page of pages) {
        const png=await toPng(page,{pixelRatio:2,backgroundColor:'#ffffff',fontEmbedCSS})
        const image=await pdf.embedPng(png)
        pdf.addPage([595.28,841.89]).drawImage(image,{x:0,y:0,width:595.28,height:841.89})
      }
      const bytes=await pdf.save()
      download(new Blob([new Uint8Array(bytes)],{type:'application/pdf'}),paperFileStem(paper,set,keys,layout==='two')+'.pdf')
    }
  } finally {if(!printing) host.remove()}
}
