'use strict'
const DAY=86400000
 const reviewed=r=>r.x!=null&&r.y!=null
 function inspect(list){
   const seen=[]
   return [...list].sort((a,b)=>a.t-b.t).map(row=>{
    const {a,b,t}=row,flags=[]
    if(row.ok&&reviewed(row)){
      const week=seen.filter(z=>t-z.t<=7*DAY)
      if(week.filter(z=>z.a===a&&z.b===b||z.a===b&&z.b===a).length>=3)flags.push('重复互评')
      if([a,b].some(u=>week.filter(z=>t-z.t<=600000&&(z.a===u||z.b===u)).length>=2))flags.push('密集互评')
      const recent=week.filter(z=>t-z.t<=DAY&&z.x===5&&z.y===5)
      if(row.x===5&&row.y===5&&recent.some(z=>z.a===b&&z.b!==a&&recent.some(y=>y.a===z.b&&y.b===a)))flags.push('环形满星')
      seen.push(row)
    }
    return {...row,flags}
   })
 }
 function score(rows,i){
   const jobs=rows.filter(r=>(r.a===i||r.b===i)&&!r.flags.length)
   const good=jobs.filter(r=>r.ok)
   const stars=good.filter(reviewed).map(r=>r.a===i?r.y:r.x)
   const sum=stars.reduce((a,b)=>a+b,0),mean=stars.length?sum/stars.length:4
   const rate=jobs.length?good.length/jobs.length:1
   return {count:jobs.length,ok:good.length,n:stars.length,sum,mean,rate,credit:Math.round(70*rate+6*mean)}
 }

module.exports={inspect,score}
