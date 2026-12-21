import { ReceiptText, RefreshCw, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { pkDate } from '../../shared/calendar'
import { api, invalidate, useApi } from '../api'
import { signWithPasskey } from '../Access'
import { ActionForm, Alert, asDate, asMoney, Attachment, Check, check, Empty, Field, FormDialog, Input, Load, num, PageTitle, Panel, Select, Status, Textarea, toPaisa, val } from '../ui'
type Invoice={id:string;student_id:string;family_id:string;name:string;family:string;cycle_start:string;cycle_end:string;due_on:string;amount:number;paid:number;discount:number}
type Proof={id:string;student_id:string;name:string;reference:string;status:string;attachment_id:string;family_id?:string;guardian?:string;created_at?:number}
type Ledger={invoices:Invoice[];next:string|null;proofs:Proof[];payments:{id:string;receipt:string;received_on:string;family:string;amount:number;reversed:number}[];
  reminders:{invoice_id:string;name:string;cadence:number}[]}
function RecordPayment({invoices,proof}:{invoices:Invoice[];proof?:Proof}) {
  const {t}=useTranslation()
  const open=invoices.filter(row=>row.paid<row.amount)
  const [family,setFamily]=useState(proof?.family_id??'')
  const [idempotency,setIdempotency]=useState<string>(()=>crypto.randomUUID())
  const [oldest,setOldest]=useState(false)
  const families=[...new Map(open.map(row=>[row.family_id,row.family]))]
  return <FormDialog title="Record verified payment" label={proof?'Verify & record':'Record family payment'} icon={<Wallet size={18}/>} save={async f=>{
    const result=await api('/owner/fees/payments','POST',{
      idempotency,familyId:val(f,'family'),amount:toPaisa(f,'amount'),receivedOn:val(f,'receivedOn'),method:val(f,'method'),
      reference:val(f,'reference')||undefined,proofId:proof?.id,confirmed:check(f,'confirmed'),oldestFirst:oldest,
      allocations:oldest?[]:open.filter(row=>row.family_id===family&&num(f,row.id)>0).map(row=>({invoiceId:row.id,amount:toPaisa(f,row.id)})),
    })
    setIdempotency(crypto.randomUUID())
    return result
  }}>
    <Field label="Family"><select name="family" required value={family} onChange={e=>setFamily(e.target.value)}><option value="">{t('Choose…')}</option>
      {families.map(([id,name])=><option value={id} key={id}>{name}</option>)}</select></Field>
    <div className="form-grid"><Input label="Received date" name="receivedOn" type="date" initial={pkDate()} max={pkDate()} required/>
      <Input label="Total received (PKR)" name="amount" type="number" min={0.01} required/>
      <Select label="Method" name="method" initial={proof?'transfer':'cash'} items={[...proof?[]:[{id:'cash',name:'Cash'}],{id:'transfer',name:'Bank transfer / Raast'}]}/>
      <Input label="Verified transfer reference" name="reference" initial={proof?.reference}/>
    </div>
    <label className="check"><input type="checkbox" checked={oldest} onChange={e=>setOldest(e.target.checked)}/> {t('Allocate to the oldest due invoices first')}</label>
    {!oldest&&<fieldset className="fieldset stack"><legend>{t('Allocate the payment (PKR)')}</legend>{open.filter(row=>row.family_id===family).map(row=><Input key={row.id} name={row.id}
      label={row.name+' · '+row.cycle_start+' · '+asMoney(row.amount-row.paid)+' '+t('Outstanding')} type="number" min={0} max={(row.amount-row.paid)/100}/>)}</fieldset>}
    <Check name="confirmed" label="I verified the money received and confirm these allocations"/>
  </FormDialog>
}
function ProofReview({id}:{id:string}) {
  const {t,i18n}=useTranslation()
  const query=useApi<{proof:Proof;invoices:Invoice[]}>('/owner/fees/proofs/'+encodeURIComponent(id))
  return <div className="stack"><PageTitle title="Review payment proof">
    <Link className="button outline" to="/portal/fees?review=pending">{t('Pending payment proofs')}</Link>
  </PageTitle><Load query={query}>{({proof,invoices})=><Panel title="Bank transfer proof"><div className="inner stack">
    <div className="row-between"><h2>{proof.name}</h2><Status value={proof.status}/></div>
    <p><bdi>{proof.guardian}</bdi> · {proof.created_at&&asDate(proof.created_at,i18n.language)}</p>
    <p>{t('Reference')}: <bdi>{proof.reference}</bdi></p>
    {proof.status==='pending'&&<p>{t('Verify the money in your bank account before recording payment.')}</p>}
    <div className="button-group"><Attachment id={proof.attachment_id}/>{proof.status==='pending'&&<>
      {invoices.some(row=>row.student_id===proof.student_id)?<RecordPayment proof={proof} invoices={invoices}/>:<span>{t('No outstanding invoice for this student.')}</span>}
      <FormDialog title="Reject payment proof" label="Reject" outline button="Confirm rejection"
        save={()=>api('/owner/fees/proofs/'+proof.id+'/reject','POST')}><p>{t('Confirm that this transfer could not be verified.')}</p></FormDialog>
    </>}</div>
  </div></Panel>}</Load></div>
}
function ProofList({proofs,pendingOnly=false}:{proofs:Proof[];pendingOnly?:boolean}) {
  const {t}=useTranslation()
  return <Panel title={pendingOnly?undefined:'Bank transfer proofs'}>{proofs.length?<div className="list">{proofs.map(row=><div className="list-row" key={row.id}>
    <div className="grow"><strong>{row.name}</strong><small><bdi>{row.reference}</bdi></small></div><Status value={row.status}/>
    <Link className="button outline" to={'/portal/fees?proof='+row.id}>{t('Review')}</Link>
  </div>)}</div>:<Empty>{pendingOnly?'No pending payment proofs.':'No proofs submitted.'}</Empty>}</Panel>
}
type Learner={id:string;name:string;family_id:string;family:string}
type DueInvoice=Pick<Invoice,'id'|'cycle_start'|'cycle_end'|'amount'|'paid'|'due_on'>
function QuickPayment() {
  const {t}=useTranslation()
  const [search,setSearch]=useState('')
  const [student,setStudent]=useState<Learner|null>(null)
  const [receipt,setReceipt]=useState<{id:string;receipt:string}|null>(null)
  const results=useApi<{students:Learner[]}>('/owner/fees/collect?q='+encodeURIComponent(search),!student)
  return <div className="stack"><PageTitle title="Record payment"><Link className="button outline" to="/portal/fees">{t('Fees & receipts')}</Link></PageTitle>
    {receipt?<Panel title="Payment recorded"><div className="inner stack">
      <Alert>Payment recorded</Alert><Link className="button primary" to={'/portal/receipt/'+receipt.id}>{t('Receipt')} · {receipt.receipt}</Link>
      <button className="button outline" onClick={()=>{setStudent(null);setReceipt(null);setSearch('')}}>{t('Record another payment')}</button>
    </div></Panel>:student?<Panel title="Payment details" action={<button className="text-button" onClick={()=>setStudent(null)}>{t('Choose another student')}</button>}>
      <div className="inner"><strong>{student.name}</strong><p>{student.family}</p></div>
      <PaymentAmounts student={student} onRecorded={setReceipt}/>
    </Panel>:<Panel title="Select a student">
      <div className="filter-bar"><input type="search" aria-label={t('Search students')} placeholder={t('Search students')} value={search} onChange={event=>setSearch(event.target.value)}/></div>
      <Load query={results}>{data=>data.students.length?<div className="list">{data.students.map(row=><button className="button profile-choice list-row" type="button" key={row.id} onClick={()=>setStudent(row)}>
        <strong>{row.name}</strong><small>{row.family}</small>
      </button>)}</div>:<Empty>No students match your search.</Empty>}</Load>
    </Panel>}
  </div>
}
function PaymentAmounts({student,onRecorded}:{student:Learner;onRecorded:(receipt:{id:string;receipt:string})=>void}) {
  const query=useApi<{invoices:DueInvoice[]}>('/owner/fees/collect?student='+encodeURIComponent(student.id))
  return <Load query={query}>{data=>data.invoices.length?<QuickPaymentForm student={student} invoices={data.invoices} onRecorded={onRecorded}/>:
    <ActionForm button="Generate current and next invoice" save={async()=>{
      await api('/owner/fees/reconcile','POST',{studentId:student.id,months:1})
    }}><Empty>No open invoice. Generate invoices to record a payment.</Empty></ActionForm>}</Load>
}
function QuickPaymentForm({student,invoices,onRecorded}:{student:Learner;invoices:DueInvoice[];onRecorded:(receipt:{id:string;receipt:string})=>void}) {
  const {t,i18n}=useTranslation()
  const [invoiceId,setInvoiceId]=useState(invoices[0].id)
  const [method,setMethod]=useState('cash')
  const [key]=useState(()=>crypto.randomUUID())
  const invoice=invoices.find(row=>row.id===invoiceId)??invoices[0]
  return <ActionForm button="Record verified payment" invalidateData={false} save={async f=>{
    const amount=toPaisa(f,'amount')
    const result=await api<{id:string;receipt:string}>('/owner/fees/payments','POST',{
      idempotency:key,familyId:student.family_id,studentId:student.id,amount,receivedOn:val(f,'receivedOn')||pkDate(),
      method,reference:val(f,'reference')||undefined,confirmed:true,allocations:[{invoiceId:invoice.id,amount}],
    })
    onRecorded(result)
    void invalidate()
  }}>
    <Field label="Fee invoice"><select value={invoice.id} onChange={event=>setInvoiceId(event.target.value)}>
      {invoices.map(row=><option key={row.id} value={row.id}>{asDate(row.cycle_start,i18n.language)} · {asMoney(row.amount-row.paid)}</option>)}
    </select></Field>
    <Input key={invoice.id} label="Total received (PKR)" name="amount" type="number" min={0.01} max={(invoice.amount-invoice.paid)/100} initial={(invoice.amount-invoice.paid)/100} required/>
    <fieldset className="fieldset button-group"><legend>{t('Method')}</legend>
      {[{id:'cash',name:'Cash'},{id:'transfer',name:'Bank transfer / Raast'}].map(row=><button className={'button '+(method===row.id?'primary':'outline')} key={row.id} type="button"
        aria-pressed={method===row.id} onClick={()=>setMethod(row.id)}>{t(row.name)}</button>)}
    </fieldset>
    <p>{t(method==='transfer'?'Verify the money in your bank account before recording payment.':'Record the cash you have received.')}</p>
    <details><summary>{t('Payment date and reference')}</summary>
      <Input label="Received date" name="receivedOn" type="date" max={pkDate()} initial={pkDate()}/>
      <Input label="Verified transfer reference" name="reference"/>
    </details>
  </ActionForm>
}
export default function Billing() {
  const [params]=useSearchParams()
  const proof=params.get('proof')
  if(params.get('collect')==='1') return <QuickPayment/>
  if(proof) return <ProofReview key={proof} id={proof}/>
  return <BillingLedger pendingOnly={params.get('review')==='pending'}/>
}
function BillingLedger({pendingOnly}:{pendingOnly:boolean}) {
  const {t,i18n}=useTranslation()
  const [status,setStatus]=useState('all')
  const [before,setBefore]=useState('')
  const query=useApi<Ledger>('/owner/fees?status='+status+'&before='+encodeURIComponent(before),true,pendingOnly?15_000:undefined)
  const open=useApi<Ledger>('/owner/fees?status=open',!pendingOnly)
  if(pendingOnly) return <div className="stack"><PageTitle title="Pending payment proofs"><Link className="button outline" to="/portal/fees">{t('Fees & receipts')}</Link></PageTitle>
    <Load query={query}>{data=><ProofList pendingOnly proofs={data.proofs.filter(row=>row.status==='pending')}/>}</Load></div>
  return <Load query={query}>{data=><div className="stack"><PageTitle title="Fees & receipts" subtitle="Review invoices, verify transfers and allocate payments.">
    <Link className="button primary" to="/portal/fees?collect=1"><Wallet size={18}/>{t('Record payment')}</Link>
    <FormDialog title="Reconcile invoices" icon={<RefreshCw size={17}/>} outline button="Generate invoices" save={async f=>{
      let next:string|null=null
      do {
        const result:{next:string|null}=await api('/owner/fees/reconcile','POST',{months:num(f,'months'),after:next??undefined})
        next=result.next
      } while(next)
    }}>
      <Input name="months" type="number" label="Months to reconcile (including current)" initial={1} min={1} max={12} required/>
    </FormDialog><RecordPayment invoices={open.data?.invoices??[]}/></PageTitle>
    <ProofList proofs={data.proofs}/>
    <Panel title="Fee invoices" icon={<Wallet size={20}/>}>
      <div className="filter-bar"><select aria-label={t('Invoice status')} value={status} onChange={e=>{setBefore('');setStatus(e.target.value)}}>
        <option value="all">{t('All invoices')}</option><option value="open">{t('Outstanding')}</option><option value="paid">{t('Paid')}</option>
      </select></div>
      {data.invoices.length?<div className="list">{data.invoices.map(row=><div key={row.id} className="list-row">
        <div className="grow"><strong>{row.name}</strong><small>{row.family} · {asDate(row.cycle_start,i18n.language)} – {asDate(row.cycle_end,i18n.language)}</small></div>
        <div><strong dir="ltr">{asMoney(row.amount-row.paid)}</strong><small>{t('Due')} {asDate(row.due_on,i18n.language)}</small></div>
        <Status value={row.amount===row.paid?'verified':'pending'} label={row.amount===row.paid?'Paid':'Outstanding'}/></div>)}</div>:<Empty>No invoices in this view.</Empty>}
      {data.next&&<button className="button outline" onClick={()=>setBefore(data.next??'')}>{t("Older invoices")}</button>}{before&&<button className="text-button" onClick={()=>setBefore('')}>{t("Newest invoices")}</button>}
    </Panel>
    <Panel title="Receipts & ledger" icon={<ReceiptText size={20}/>}>{data.payments.length?<div className="list">{data.payments.map(row=><div className="list-row" key={row.id}>
      <div className="grow"><strong>{row.receipt}</strong><small>{row.family} · {asDate(row.received_on,i18n.language)} · {asMoney(row.amount)}</small></div>
      <Link className="button outline" to={'/portal/receipt/'+row.id}>{t("Receipt")}</Link>{row.reversed?<Status value="archived" label="Reversed"/>:
      <FormDialog title="Reverse payment" label="Reverse" outline button="Verify and reverse" save={async f=>{
        await signWithPasskey(true)
        return api('/owner/fees/payments/'+row.id+'/reverse','POST',{reason:val(f,'reason')})
      }}><Textarea label="Reason for reversal" name="reason" required/></FormDialog>}
    </div>)}</div>:<Empty>No payments recorded.</Empty>}</Panel>
    <Panel title="Fee reminders">{data.reminders.length?<div className="list">{data.reminders.map(row=><div key={row.invoice_id+row.cadence} className="list-row">
      <strong className="grow">{row.name}</strong><span>{row.cadence===1000?t('Overdue'):row.cadence===0?t('Cycle start'):row.cadence<0?t('{{count}} days before cycle',{count:Math.abs(row.cadence)}):t('{{count}} days after cycle start',{count:row.cadence})}</span>
    </div>)}</div>:<Empty>No fee reminders recorded.</Empty>}</Panel>
  </div>}</Load>
}
