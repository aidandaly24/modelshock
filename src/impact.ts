import type {createEngine} from './engine.ts'

// Measure against each file's original baseline. Do not infer causation
// from formula references alone or equate a flat result with a broken link.
export function rankImpact(engine: ReturnType<typeof createEngine>, output: string) {
  const base=engine.value(output)
  const inputs=engine.inputs(output)
  const rows:{id:string,change:number,plus:number,minus:number}[]=[]
  const start=performance.now()
  for(const id of inputs.slice(0,80)){
    if(performance.now()-start>350)break
    try{
      const x=engine.value(id)
      if(x===0)continue
      const plus=engine.value(output,{[id]:x+Math.abs(x)*.1})-base
      const minus=engine.value(output,{[id]:x-Math.abs(x)*.1})-base
      const change=Math.max(Math.abs(minus),Math.abs(plus))
      if(Number.isFinite(change))rows.push({id,change,plus,minus})
    }catch{ /* A sensitivity test is unavailable for this input. */ }
  }
  rows.sort((a,b)=>b.change-a.change)
  return {rows,total:inputs.length}
}
