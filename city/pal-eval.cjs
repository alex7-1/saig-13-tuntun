'use strict'
// 豚豚模型评估（只读，不碰数据库）：拿一轮编出来的情况交给 astra（主人 ChatGPT 额度里的 gpt-6.3-astra），看回来的能不能用。
// 要和连接器连着的那个服务在同一个进程里才有用（单独在服务器上跑会显示“不在线”）。总管的做法：本机起服务加连接器，再跑 node pal-eval.cjs [次数，默认 3]。
// 主人电脑上的连接器要在线。发出去的只有代号（⟦A⟧ ⟦B1⟧ ⟦L1⟧），没有真名、地点、性别、联系方式。
// 看三件事：多久回来；格式对不对；每只豚豚的积分守不守硬规矩（整数、至少 1、不超单笔上限 50）。
const astra=require('./astra.cjs')
const {round}=require('./pal.cjs')
const N=Math.max(1,Math.min(20,+process.argv[2]||3))
const input={round:2,offer:{item:'热干面一份',type:'带餐',from:'⟦L1⟧',to:'⟦L2⟧',by:'12:30',points:3},
 sender:{code:'⟦A⟧',style:'元气：活泼，爱用感叹号',single_cap:50,daily_left:150},
 pals:[
  {code:'⟦B1⟧',style:'软萌：可爱，爱用“～”“啦”“嘿嘿”',distance_to_pickup:'很近',trip:'路近',ran_today:0,worked_with_sender:true,owner_rules:{min_points:6,free_now:true,free_from:'',radius_meters:null,daily_limit:null},program_plan:{verdict:'可以接',ask_points:7,floor_points:6,time:'12:30'},bundle_with:null},
  {code:'⟦B2⟧',style:'稳重：简短有条理，不用感叹号、波浪号、“嘿嘿”',distance_to_pickup:'有点远',trip:'路远',ran_today:2,worked_with_sender:false,owner_rules:{min_points:0,free_now:true,free_from:'',radius_meters:null,daily_limit:null},program_plan:{verdict:'可以接',ask_points:6,floor_points:3,time:'12:30'},bundle_with:null},
  {code:'⟦B3⟧',style:'元气：活泼，爱用感叹号',distance_to_pickup:'不远',trip:'中等',ran_today:0,worked_with_sender:false,owner_rules:{min_points:4,free_now:false,free_from:'12:10',radius_meters:null,daily_limit:null},program_plan:{verdict:'可以接',ask_points:5,floor_points:4,time:'12:40'},bundle_with:{item:'一个快递',points:4}}],
 advice_allowed:true,history:{asked_before:3,said_no:3,wanted_more:[5,6],not_asked_yet:4}}
const hard=n=>Number.isInteger(n)&&n>=1&&n<=50
;(async()=>{
 if(!astra.online()){console.log('主人电脑上的连接器不在线，没法评估');return}
 let good=0;const ms=[]
 for(let i=0;i<N;i++){
  const a=Date.now()
  const out=await astra.ask({kind:'pal-round',instructions:round.rules,input,schema:round.schema,timeout:round.THINK})
  ms.push(Date.now()-a)
  const r=round.read(out),bad=[]
  if(!r)bad.push('格式不对或没回来')
  else{
   for(const p of input.pals){
    const d=r.pals.find(x=>x.code===p.code)
    if(!d){bad.push(p.code+' 没写');continue}
    if(d.act==='ask_owner'&&!hard(d.points))bad.push(p.code+' 积分 '+d.points+' 违反硬规矩')
    if(d.act==='ask_owner'&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(d.time))bad.push(p.code+' 时间 '+d.time)
    if(!d.lines?.length)bad.push(p.code+' 没有对话')
   }
   if(r.advice?.do==='raise'&&!hard(r.advice.points))bad.push('加价 '+r.advice.points+' 违反硬规矩')
  }
  if(!bad.length)good++
  console.log('第',i+1,'次',ms.at(-1),'ms',bad.length?'不行：'+bad.join('；'):'能用')
  if(i===0&&r)for(const d of r.pals)console.log(' ',d.code,d.act,d.points,'积分',d.time,'|',d.lines.map(l=>l.who+':'+l.text).join(' / '),'| 跟主人说：',d.owner_text)
  if(i===0&&r?.advice)console.log('  出主意',r.advice.do,r.advice.points,r.advice.text)
 }
 const s=[...ms].sort((x,y)=>x-y)
 console.log('能用',good+'/'+N,'；中位',s[Math.floor(s.length/2)],'ms，最慢',s.at(-1),'ms')
 console.log('不能用的那只豚豚会退回程序原来的说法，不会让用户干等或冻错数。')
})()
