import { z } from 'zod'

const token=z.object({kind:z.literal('token'),value:z.string().trim().min(1).max(80)})
export type MathNode=z.infer<typeof token>
  | {kind:'row';items:MathNode[]}
  | {kind:'fraction';numerator:MathNode;denominator:MathNode}
  | {kind:'root';value:MathNode;degree?:MathNode}
  | {kind:'power'|'subscript';base:MathNode;index:MathNode}
  | {kind:'accent';style:'overline'|'underline'|'vector'|'line'|'arc';value:MathNode}
  | {kind:'matrix'|'determinant';rows:MathNode[][]}

function node(depth:number):z.ZodType<MathNode> {
  if(depth<=0) return token
  const child=node(depth-1)
  return z.discriminatedUnion('kind',[
    token,z.object({kind:z.literal('row'),items:z.array(child).min(1).max(16)}),
    z.object({kind:z.literal('fraction'),numerator:child,denominator:child}),
    z.object({kind:z.literal('root'),value:child,degree:child.optional()}),
    z.object({kind:z.enum(['power','subscript']),base:child,index:child}),
    z.object({kind:z.literal('accent'),style:z.enum(['overline','underline','vector','line','arc']),value:child}),
    z.object({kind:z.enum(['matrix','determinant']),rows:z.array(z.array(child).min(1).max(5)).min(1).max(5)})
      .refine(({rows,kind})=>rows.every(row=>row.length===(kind==='determinant'?rows.length:rows[0].length)),
        'Matrices require uniform rows and determinants must be square'),
  ])
}
const text=z.string().trim().min(1).max(80)
const legacy=z.object({
  kind:z.enum(['fraction','root','power','matrix','determinant']),rows:z.array(z.array(text).min(1).max(5)).min(1).max(5),equals:text.optional(),
}).refine(({kind,rows})=>kind==='matrix'||kind==='determinant'?
  rows.every(row=>row.length===(kind==='determinant'?rows.length:rows[0].length)):
  rows.length===1&&rows[0].length===(kind==='root'?1:2),'Invalid expression dimensions')
export const math=z.union([legacy,z.object({kind:z.literal('formula'),tree:node(5)})])
export type MathExpression=z.infer<typeof math>

const leaf=(value:string):MathNode=>({kind:'token',value})
export function expressionTree(expression:MathExpression):MathNode {
  if(expression.kind==='formula') return expression.tree
  const {kind,rows,equals}=expression
  const [a,b]=rows[0].map(leaf)
  const body:MathNode=kind==='matrix'||kind==='determinant'?{kind,rows:rows.map(row=>row.map(leaf))}:
    kind==='fraction'?{kind,numerator:a,denominator:b}:kind==='root'?{kind,value:a}:{kind:'power',base:a,index:b}
  return equals?{kind:'row',items:[body,leaf('='),leaf(equals)]}:body
}
