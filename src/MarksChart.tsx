import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Assessment } from './Family'
export default function MarksChart({tests}:{tests:Assessment[]}) {
  const rows=tests.filter(row=>row.status==='scored').slice(0,8).reverse().map(row=>({...row,score:Math.round((row.marks??0)/row.total*100)}))
  return <div className="marks-chart" aria-hidden="true"><ResponsiveContainer width="100%" height={130}>
    <BarChart data={rows}><XAxis dataKey="day" tickFormatter={(day:string)=>day.slice(5)} tick={{fontSize:11}}/><YAxis domain={[0,100]} width={32} tick={{fontSize:11}}/>
      <Tooltip formatter={(value,name,item)=>[item.payload.marks+' / '+item.payload.total,name??value]}/><Bar name="Marks" dataKey="score" fill="#527aeb" radius={[5,5,0,0]}/>
    </BarChart>
  </ResponsiveContainer></div>
}
