import type { PaperSet } from '../../../shared/assessment/engine'
import type { PaperSnapshot } from '../../../shared/assessment/paper'
import { layoutPages } from './render'
import type { Layout } from './render'
import { download } from './download'

export async function outputPdf(paper:PaperSnapshot,set:PaperSet,layout:Layout,kind:'pdf'|'print',keys=false) {
  const host=document.createElement('div')
  host.id='assessment-print-host'
  host.style.cssText='position:fixed;top:0;left:-10000px;width:794px;pointer-events:none'
  document.body.appendChild(host)
  try {
    const pages=await layoutPages(host,paper,set,layout,keys)
    if(kind==='print') {
      const printStyle=document.createElement('style')
      printStyle.textContent='@media print { @page { size:A4; margin:0 } body>*:not(#assessment-print-host) { display:none!important } html,body { margin:0!important; padding:0!important; background:white!important } #assessment-print-host { position:static!important;width:auto!important; } .assessment-sheet { page-break-after:always; width:210mm!important; height:296.9mm!important; } .assessment-sheet:last-child { page-break-after:auto; } }'
      document.head.appendChild(printStyle)
      try { window.print() } finally { printStyle.remove() }
    } else {
      const [{PDFDocument},{getFontEmbedCSS,toPng}]=await Promise.all([import('pdf-lib'),import('html-to-image')])
      const pdf=await PDFDocument.create()
      pdf.setTitle(paper.meta.title)
      const fontEmbedCSS=await getFontEmbedCSS(pages[0],{preferredFontFormat:'woff2'})
      for(const page of pages) {
        const png=await toPng(page,{pixelRatio:1.55,backgroundColor:'#ffffff',fontEmbedCSS})
        const image=await pdf.embedPng(png)
        pdf.addPage([595.28,841.89]).drawImage(image,{x:0,y:0,width:595.28,height:841.89})
      }
      const bytes=await pdf.save()
      download(new Blob([new Uint8Array(bytes)],{type:'application/pdf'}),'academy-set-'+set.label+(keys?'-answers':'')+'.pdf')
    }
  } finally {host.remove()}
}
