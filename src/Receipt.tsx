import { Printer } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useApi } from './api'
import { asDate, asMoney, Brand, Load, Panel } from './ui'
type ReceiptData={rows:{receipt:string;received_on:string;method:string;amount:number;cycle_start:string;cycle_end:string;name:string;reversed:number}[];total:number}
export default function Receipt() {
  const {id}=useParams()
  const {t,i18n}=useTranslation()
  const query=useApi<ReceiptData>('/receipts/'+encodeURIComponent(id??''))
  return <Load query={query}>{data=><div className="receipt-page"><Panel><Brand/><h1>{t('Receipt')}</h1><p dir="ltr">{data.rows[0].receipt}</p>
    <p>{asDate(data.rows[0].received_on,i18n.language)} · {t(data.rows[0].method==='cash'?'Cash':'Bank transfer')}{data.rows[0].reversed?' · '+t('Reversed'):''}</p>
    <div className="list">{data.rows.map(row=><div className="list-row" key={row.name+row.cycle_start}><div className="grow"><strong>{row.name}</strong>
      <small>{asDate(row.cycle_start,i18n.language)} – {asDate(row.cycle_end,i18n.language)}</small></div><strong dir="ltr">{asMoney(row.amount)}</strong></div>)}</div>
    <div className="receipt-total"><span>{t('Amount')}</span><strong dir="ltr">{asMoney(data.total)}</strong></div>
    <button className="button primary no-print" onClick={()=>window.print()}><Printer size={18}/>{t('Print or save PDF')}</button>
  </Panel></div>}</Load>
}
