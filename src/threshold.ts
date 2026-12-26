// 41 observations cover a relative change of -20% through +20%.
// A jump across the target does not establish that the target is attainable.
export function findThreshold(series:number[], target:number, evaluate:(delta:number)=>number){
  if(series.length!==41 || Math.max(...series)===Math.min(...series))return null
  const begin=performance.now()
  const hits:number[]=[]
  for(let i=0;i<series.length;i++){
    const left=series[i]-target
    if(left===0){hits.push(i-20);continue}
    if(i===40 || (series[i+1]-target)*left>=0)continue
    let a=i-20,b=a+1
    try{
      for(let j=0;j<36;j++){
        if(performance.now()-begin>450)return null
        const mid=(a+b)/2
        if((evaluate(mid)-target)*left>0)a=mid
        else b=mid
      }
      const cross=(a+b)/2
      const local=Math.abs(series[i+1]-series[i])
      if(Math.abs(evaluate(cross)-target)<=Math.max(1e-10,Math.abs(target)*1e-10,local*1e-9))hits.push(cross)
    }catch{ /* No verified root in this interval. */ }
  }
  return hits.sort((a,b)=>Math.abs(a)-Math.abs(b))[0]??null
}
