'use strict'
// 15 号检查：连发 10 条求助，记每条第几轮有人愿意接、每轮问了几位、是不是近的先问；再测“没人回不自动进大厅，主人点了才进”。
// 20 个虚构同学：17 个模拟同学（程序按各自性格和偏好自动回答，标“模拟同学”）+ 3 个真人账号。
// “有人接”按“有人点了愿意接”算；本检查不派单（派了会占住模拟同学），派单到放款见 pal-flow.cjs。
process.env.PAL_SIM='1'
const assert=require('node:assert/strict'),{randomBytes}=require('node:crypto'),{DatabaseSync}=require('node:sqlite')
const stop=require('./local-server.cjs')
const server=require('../backend/server.cjs')
const base='http://127.0.0.1:'+(process.env.TT13_TEST_PORT||18987)+'/saig/13/'
let checks=0;const ok=(v,m)=>{assert.ok(v,m);checks++}
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const bj=min=>new Date(Date.now()+28800000+min*60000).toISOString().slice(11,16)
function client(){
 let cookie=''
 return async(op,q={})=>{
  const r=await fetch(base+'api',{method:'POST',headers:{'content-type':'application/json','x-tt13':'1',origin:new URL(base).origin,cookie},body:JSON.stringify({op,...q})})
  const c=r.headers.get('set-cookie');if(c)cookie=c.split(';')[0]
  const j=await r.json();if(j.err)throw Error(j.err);return j
 }
}
async function person(nick){const c=client();const a=(await c('register',{login:'m'+randomBytes(5).toString('hex'),password:'Qa'+randomBytes(10).toString('hex'),nick})).account;await c('tutorial');return {c,sid:a.rooms[0].id}}
const P=(more={})=>({take:{cats:['带餐','取快递','借还书','打印','其他'],min:0,radius:0,slots:[],daily:0,block:[],known:false,pause:false,spot:'',...(more.take||{})},send:{only:[],credit:0,same:false,...(more.send||{})},gender:'',persona:'wen'})
const asks=[
 ['带一份热干面','带餐','桂园食堂','3号楼下',40,'5'],['取一个快递','取快递','南门驿站','7号楼下',50,'4'],['还两本书','借还书','5号楼下','图书馆',60,'3'],
 ['打印十页讲义','打印','打印店','教学楼',45,'4'],['带一杯豆浆','带餐','湖畔食堂','10号楼下',35,'5'],['带份牛肉粉','带餐','小麦面馆','1号楼下',50,'8'],
 ['取一个小包裹','取快递','南门驿站','2号楼下',55,'5'],['带一份轻食','带餐','青豆轻食','6号楼下',40,'6'],['送羽毛球拍','其他','体育馆','12号楼下',60,'4'],['带份盖浇饭','带餐','稻香小馆','4号楼下',45,'6']
]
;(async()=>{
 try{
  const people=require('../backend/pal-people.json')
  ok(server.pal.demo(people).length===17,'17 个模拟同学')
  const A=await person('小林'),B=await person('阿宁'),C=await person('小雨')
  await A.c('pal',{do:'prefs',prefs:P()})
  const rounds=[]
  for(const [item,cat,from,to,min,fee] of asks){
   const card={item,cat,from,to,time:bj(min),fee}
   const r=await A.c('pal',{do:'ask',sid:A.sid,actor:'a',card})
   let own=r.own,t0=Date.now(),tap=Date.now(),taps=0
   while(own.state==='asking'&&!own.cands.some(x=>x.answer==='yes')&&Date.now()-t0<90000){
    await sleep(700);own=(await A.c('pal',{do:'me'})).own
    // 有人一直不回（阿宁、小雨是不点的真人账号）：像主人一样，等 10 秒点“再问 3 个”
    if(own.state==='asking'&&Date.now()-tap>10000){tap=Date.now();try{own=(await A.c('pal',{do:'more',task:own.id})).own;taps++}catch{}}
   }
   const yes=own.cands.find(x=>x.answer==='yes')
   const per={};for(const x of own.cands)per[x.round]=(per[x.round]||0)+1
   ok(Object.values(per).every(n=>n<=3),item+' 每轮不超过 3 人 '+JSON.stringify(per))
   ok(own.cands.every(x=>x.why&&/信用/.test(x.why)&&/^离|^位置未知/.test(x.why)),item+' 每人都有理由，距离写在第一个')
   // 近的先问：前一轮里最远的，不比后一轮里最近的远出 100 米以上（100 米内算差不多，再看意愿和信用）
   const far=x=>{const m=/^离.+? (\d+) 米/.exec(x.why);return m?+m[1]:1e9}
   const byRound={};for(const x of own.cands.filter(x=>x.round))(byRound[x.round]=byRound[x.round]||[]).push(far(x))
   const rs=Object.keys(byRound).map(Number).sort((a,b)=>a-b)
   ok(rs.every((r,i)=>i===0||Math.max(...byRound[rs[i-1]])<=Math.min(...byRound[r])+100),item+' 近的先问 '+JSON.stringify(byRound))
   rounds.push(yes?yes.round:99)
   console.log(item,'｜',yes?'第 '+yes.round+' 轮 '+yes.name+' 愿意（'+yes.why+'）':'没人接','｜每轮人数',JSON.stringify(per),'｜主人点再问',taps,'次｜跳过',own.skipped)
   if(own.state==='asking')await A.c('pal',{do:'withdraw',task:own.id})
  }
  const avg=rounds.reduce((a,b)=>a+b,0)/rounds.length
  console.log('10 条平均第',avg.toFixed(2),'轮有人接')
  ok(rounds.every(r=>r<99),'10 条都有人接');ok(avg<=3,'平均 3 轮内')
  // 一直没人回：不倒计时、不自动进大厅；主人点“再问 3 个”问下一批，点“发到大厅”才冻结。
  const db=new DatabaseSync(process.env.SAIG13_DB),uid=n=>db.prepare('SELECT id FROM user WHERE nick=? ORDER BY id DESC').get(n).id
  await A.c('pal',{do:'prefs',prefs:P({send:{only:[uid('阿宁'),uid('小雨')]}})})
  const r=await A.c('pal',{do:'ask',sid:A.sid,actor:'a',card:{item:'带一份炒饭',cat:'带餐',from:'桂园食堂',to:'3号楼下',time:bj(50),fee:'5'}})
  ok(r.own.cands.length===2&&r.own.cands.every(x=>x.round===1),'只问了两位')
  await sleep(70000)
  let own=(await A.c('pal',{do:'me'})).own
  ok(own.state==='asking'&&own.round===1&&!own.oid,'70 秒没人回也不自动进大厅、不换下一轮 '+own.state)
  let v=await A.c('sync',{sid:A.sid,actor:'a'})
  ok(v.view.wallet.a.hold===0,'没进大厅，不冻结积分')
  let more='';try{await A.c('pal',{do:'more',task:own.id})}catch(e){more=e.message}
  ok(/都问过了/.test(more),'能问的都问过了，“再问 3 个”会说明 '+more)
  v=await A.c('sync',{sid:A.sid,actor:'a'})
  const hall=await A.c('action',{sid:A.sid,actor:'a',rev:v.view.rev,uuid:randomBytes(16).toString('hex'),action:{type:'palHall',task:own.id,approve:['fee']}})
  own=(await A.c('pal',{do:'me'})).own
  ok(own.state==='hall'&&own.oid===hall.last,'主人点了发到大厅才进大厅 '+own.state)
  v=await A.c('sync',{sid:A.sid,actor:'a'})
  ok(v.view.orders[own.oid]?.state==='wait'&&v.view.wallet.a.hold===500&&v.view.audit.ok,'大厅单冻结 5 积分、账本核平')
  ok(own.talk.some(m=>/大厅/.test(m.text)),'豚豚告诉主人进了大厅')
  // 主人手动“再问 3 个”：不限人时，第 1 轮没人回，点一下就问第 2 轮最近的 3 位
  await A.c('pal',{do:'prefs',prefs:P({send:{only:[uid('阿宁'),uid('小雨'),...people.slice(0,5).map(p=>uid(p.nick))]}})})
  const r2=await A.c('pal',{do:'ask',sid:A.sid,actor:'a',card:{item:'带一份蛋炒饭',cat:'带餐',from:'桂园食堂',to:'3号楼下',time:bj(50),fee:'5'}})
  ok(r2.own.cands.filter(x=>x.round===1).length<=3,'第 1 轮不超过 3 位')
  const m2=await A.c('pal',{do:'more',task:r2.own.id})
  if(m2.own.state==='asking'){
   ok(m2.own.round>=2&&m2.own.cands.filter(x=>x.round===m2.own.round).length<=3,'点“再问 3 个”问下一批，不超过 3 位')
   await A.c('pal',{do:'withdraw',task:m2.own.id})
  }
  console.log('15 号检查通过',checks,'项')
 }catch(e){console.error('失败',e);process.exitCode=1}
 finally{stop();setTimeout(()=>process.exit(),300)}
})()
