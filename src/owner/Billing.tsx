import { ReceiptText, RefreshCw, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { pkDate } from '../../shared/calendar'
import { api, useApi } from '../api'
import { signWithPasskey } from '../Access'
import { asDate, asMoney, Attachment, Check, check, Empty, Field, FormDialog, Input, Load, num, PageTitle, Panel, Select, Status, Textarea, toPaisa, val } from '../ui'
type Invoice={id:string;student_id:string;family_id:string;name:string;family:string;cycle_start:string;cycle_end:string;due_on:string;amount:number;paid:number;discount:number}
type Proof={id:string;student_id:string;name:string;reference:string;status:string;attachment_id:string}
type Ledger={invoices:Invoice[];next:string|null;proofs:Proof[];payments:{id:string;receipt:string;received_on:string;family:string;amount:number;reversed:number}[];
  reminders:{invoice_id:string;name:string;cadence:number}[]}
function RecordPayment({invoices,proof}:{invoices:Invoice[];proof?:Proof}) {
  const open=invoices.filter(row=>row.paid<row.amount)
  const [family,setFamily]=useState(proof?open.find(row=>row.student_id===proof.student_id)?.family_id??'':'')
  const [idempotency,setIdempotency]=useState<string>(()=>crypto.randomUUID())
  const [oldest,setOldest]=useState(false)
  const families=[...new Map(open.map(row=>[row.family_id,row.family]))]
  return <FormDialog title="Record verified payment" label={proof?'Verify & record':'Record payment'} icon={<Wallet size={18}/>} save={async f=>{
    const result=await api('/owner/fees/payments','POST',{
      idempotency,familyId:val(f,'family'),amount:toPaisa(f,'amount'),receivedOn:val(f,'receivedOn'),method:val(f,'method'),
      reference:val(f,'reference')||undefined,proofId:proof?.id,confirmed:check(f,'confirmed'),oldestFirst:oldest,
      allocations:oldest?[]:open.filter(row=>row.family_id===family&&num(f,row.id)>0).map(row=>({invoiceId:row.id,amount:toPaisa(f,row.id)})),
    })
    setIdempotency(crypto.randomUUID())
    return result
  }}>
    <Field label="Family"><select name="family" required value={family} onChange={e=>setFamily(e.target.value)}><option value="">Choose…</option>
      {families.map(([id,name])=><option value={id} key={id}>{name}</option>)}</select></Field>
    <div className="form-grid"><Input label="Received date" name="receivedOn" type="date" initial={pkDate()} max={pkDate()} required/>
      <Input label="Total received (PKR)" name="amount" type="number" min={0.01} required/>
      <Select label="Method" name="method" initial={proof?'transfer':'cash'} items={[{id:'cash',name:'Cash'},{id:'transfer',name:'Bank transfer / Raast'}]}/>
      <Input label="Verified transfer reference" name="reference" initial={proof?.reference}/>
    </div>
    <label className="check"><input type="checkbox" checked={oldest} onChange={e=>setOldest(e.target.checked)}/> Allocate to the oldest due invoices first</label>
    {!oldest&&<fieldset className="fieldset stack"><legend>Allocate the payment (PKR)</legend>{open.filter(row=>row.family_id===family).map(row=><Input key={row.id} name={row.id}
      label={row.name+' · '+row.cycle_start+' · '+asMoney(row.amount-row.paid)+' outstanding'} type="number" min={0} max={(row.amount-row.paid)/100}/>)}</fieldset>}
    <Check name="confirmed" label="I verified the money received and confirm these allocations"/>
  </FormDialog>
}
export default function Billing() {
  const [status,setStatus]=useState('all')
  const [before,setBefore]=useState('')
  const query=useApi<Ledger>('/owner/fees?status='+status+'&before='+encodeURIComponent(before))
  const open=useApi<Ledger>('/owner/fees?status=open')
  return <Load query={query}>{data=><div className="stack"><PageTitle title="Fees & receipts" subtitle="Review invoices, verify transfers and allocate payments.">
    <FormDialog title="Reconcile invoices" icon={<RefreshCw size={17}/>} outline button="Generate invoices" save={async f=>{
      let next:string|null=null
      do {
        const result:{next:string|null}=await api('/owner/fees/reconcile','POST',{months:num(f,'months'),after:next??undefined})
        next=result.next
      } while(next)
    }}>
      <Input name="months" type="number" label="Months to reconcile (including current)" initial={1} min={1} max={12} required/>
    </FormDialog><RecordPayment invoices={open.data?.invoices??[]}/></PageTitle>
    <Panel title="Fee invoices" icon={<Wallet size={20}/>}>
      <div className="filter-bar"><select aria-label="Invoice status" value={status} onChange={e=>{setBefore('');setStatus(e.target.value)}}>
        <option value="all">All invoices</option><option value="open">Outstanding</option><option value="paid">Paid</option>
      </select></div>
      {data.invoices.length?<div className="list">{data.invoices.map(row=><div key={row.id} className="list-row">
        <div className="grow"><strong>{row.name}</strong><small>{row.family} · {asDate(row.cycle_start)} – {asDate(row.cycle_end)}</small></div>
        <div><strong dir="ltr">{asMoney(row.amount-row.paid)}</strong><small>Due {asDate(row.due_on)}</small></div>
        <Status value={row.amount===row.paid?'verified':'pending'} label={row.amount===row.paid?'Paid':'Outstanding'}/></div>)}</div>:<Empty>No invoices in this view.</Empty>}
      {data.next&&<button className="button outline" onClick={()=>setBefore(data.next??'')}>Older invoices</button>}{before&&<button className="text-button" onClick={()=>setBefore('')}>Newest invoices</button>}
    </Panel>
    <Panel title="Bank transfer proofs">{data.proofs.length?<div className="list">{data.proofs.map(row=><div className="list-row" key={row.id}>
      <div className="grow"><strong>{row.name}</strong><small>{row.reference}</small></div><Status value={row.status}/><Attachment id={row.attachment_id}/>
      {row.status==='pending'&&<><RecordPayment proof={row} invoices={open.data?.invoices??[]}/><FormDialog title="Reject payment proof" label="Reject" outline button="Confirm rejection"
        save={()=>api('/owner/fees/proofs/'+row.id+'/reject','POST')}><p>Confirm that this transfer could not be verified.</p></FormDialog></>}
    </div>)}</div>:<Empty>No proofs submitted.</Empty>}</Panel>
    <Panel title="Receipts & ledger" icon={<ReceiptText size={20}/>}>{data.payments.length?<div className="list">{data.payments.map(row=><div className="list-row" key={row.id}>
      <div className="grow"><strong>{row.receipt}</strong><small>{row.family} · {asDate(row.received_on)} · {asMoney(row.amount)}</small></div>
      <Link className="button outline" to={'/portal/receipt/'+row.id}>Receipt</Link>{row.reversed?<Status value="archived" label="Reversed"/>:
      <FormDialog title="Reverse payment" label="Reverse" outline button="Verify and reverse" save={async f=>{
        await signWithPasskey(true)
        return api('/owner/fees/payments/'+row.id+'/reverse','POST',{reason:val(f,'reason')})
      }}><Textarea label="Reason for reversal" name="reason" required/></FormDialog>}
    </div>)}</div>:<Empty>No payments recorded.</Empty>}</Panel>
    <Panel title="Fee reminders">{data.reminders.length?<div className="list">{data.reminders.map(row=><div key={row.invoice_id+row.cadence} className="list-row">
      <strong className="grow">{row.name}</strong><span>{row.cadence===1000?'Overdue':row.cadence===0?'Cycle start':row.cadence<0?Math.abs(row.cadence)+' days before cycle':row.cadence+' days after cycle start'}</span>
    </div>)}</div>:<Empty>No fee reminders recorded.</Empty>}</Panel>
  </div>}</Load>
}
