'use strict'
// 16 号检查（不开浏览器）：三位同学各选一种性格，跑三单真实经过，再从接口取各自的“豚豚日记”。
// 核对：性格存得住；日记按这一单真的发生了什么写（还价、没空换人、没人回发到大厅）；同一种性格口吻前后一致。
// 元气爱用“！”，软萌带“～”，稳重只用句号、不用“！”和“～”。只用本机临时库、虚构同学、虚拟积分。
process.env.PAL_SIM='1'
const assert=require('node:assert/strict'),{randomBytes}=require('node:crypto'),{DatabaseSync}=require('node:sqlite')
const stop=require('./local-server.cjs')
require('../backend/server.cjs')
const base='http://127.0.0.1:'+(process.env.TT13_TEST_PORT||18987)+'/saig/13/'
let checks=0;const ok=(v,m)=>{assert.ok(v,m);checks++}
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const bj=min=>new Date(Date.now()+28800000+min*60000).toISOString().slice(11,16)
const uuid=()=>randomBytes(16).toString('hex')
function client(){
 let cookie=''
 return async(op,q={})=>{
  const r=await fetch(base+'api',{method:'POST',headers:{'content-type':'application/json','x-tt13':'1',origin:new URL(base).origin,cookie},body:JSON.stringify({op,...q})})
  const c=r.headers.get('set-cookie');if(c)cookie=c.split(';')[0]
  const j=await r.json();if(j.err)throw Error(j.err);return j
 }
}
async function person(nick){const c=client();const a=(await c('register',{login:'d'+randomBytes(5).toString('hex'),password:'Qa'+randomBytes(10).toString('hex'),nick})).account;await c('tutorial');return {c,sid:a.rooms[0].id,nick}}
const P=(persona,take={},send={})=>({take:{cats:['带餐','取快递','借还书','打印','其他'],min:0,radius:0,slots:[],daily:0,block:[],known:false,pause:false,spot:'',...take},send:{only:[],credit:0,same:false,...send},gender:'',persona})
const sync=u=>u.c('sync',{sid:u.sid,actor:'a'})
// 派单人发出求助，被问到的人依次回答
async function deal(A,card,answers){
 const r=await A.c('pal',{do:'ask',sid:A.sid,actor:'a',card,hall:true})
 for(const [who,value] of answers){
  let ib;for(let i=0;i<20;i++){ib=await who.c('pal',{do:'me'});if(ib.inbox.length)break;await sleep(500)}
  await who.c('pal',{do:'answer',task:ib.inbox[0].id,value,...(value==='yes'?{approve:['fee','place','meet']}:{})})
 }
 return r.task
}
// 派单人点“确认派单”，接单人送达，派单人放款
async function book(A,B){
 const own=(await A.c('pal',{do:'me'})).own,x=own.cands.find(c=>c.answer==='yes')
 const s=await sync(A)
 const r=await A.c('action',{sid:A.sid,actor:'a',rev:s.view.rev,uuid:uuid(),action:{type:'palBook',task:own.id,pick:x.agent,approve:['fee','place','meet'],points:x.terms.n,time:x.terms.time}})
 const oid=r.last,sb=await sync(B)
 await B.c('action',{sid:B.sid,actor:'a',rev:sb.view.rev,uuid:uuid(),action:{type:'send',id:oid}})
 const after=await A.c('action',{sid:A.sid,actor:'a',rev:r.view.rev,uuid:uuid(),action:{type:'pay',id:oid}})
 return after.view.orders[oid]
}
const text=d=>JSON.stringify(d)
;(async()=>{
 try{
  const Lin=await person('小林'),Ning=await person('阿宁'),Yu=await person('小雨'),Zhe=await person('阿哲')
  const db=new DatabaseSync(process.env.SAIG13_DB),uid=n=>db.prepare('SELECT id FROM user WHERE nick=? ORDER BY id DESC').get(n).id
  for(const [u,persona,name] of [[Lin,'yuan','团子'],[Ning,'meng','糯米'],[Yu,'wen','石头'],[Zhe,'yuan','豆豆']])await u.c('pal',{do:'persona',name,persona})
  await Lin.c('pal',{do:'prefs',prefs:P('yuan',{},{only:[uid('阿宁')]})})
  await Ning.c('pal',{do:'prefs',prefs:P('meng',{min:6,spot:'桂园食堂'},{only:[uid('小雨'),uid('阿哲')]})})
  await Yu.c('pal',{do:'prefs',prefs:P('wen',{spot:'湖畔食堂'},{only:[uid('阿宁'),uid('阿哲')]})})
  await Zhe.c('pal',{do:'prefs',prefs:P('yuan',{spot:'图书馆'})})
  // 一：小林（元气）找人带饭，阿宁按自己的最低积分还价后答应 → 成交 → 送达 → 放款
  await deal(Lin,{item:'带份热干面',cat:'带餐',from:'桂园食堂',to:'3号楼下',time:bj(45),fee:'5'},[[Ning,'yes']])
  const o1=await book(Lin,Ning);ok(o1.state==='paid','第一单放款完成')
  // 二：阿宁（软萌）借书，小雨没空，阿哲答应 → 成交 → 放款
  await deal(Ning,{item:'借一本设计年鉴',cat:'借还书',from:'图书馆',to:'5号楼下',time:bj(50),fee:'4'},[[Yu,'no'],[Zhe,'yes']])
  const o2=await book(Ning,Zhe);ok(o2.state==='paid','第二单放款完成')
  // 三：小雨（稳重）取快递，没人回，小雨自己点“发到大厅”
  const t3=await Yu.c('pal',{do:'ask',sid:Yu.sid,actor:'a',card:{item:'取一个小包裹',cat:'取快递',from:'南门驿站',to:'7号楼下',time:bj(55),fee:'4'}})
  await sleep(8000)
  const sy=await sync(Yu)
  await Yu.c('action',{sid:Yu.sid,actor:'a',rev:sy.view.rev,uuid:uuid(),action:{type:'palHall',task:t3.task,approve:['fee']}})

  const D={}
  for(const [u,tone] of [[Lin,'yuan'],[Ning,'meng'],[Yu,'wen']]){
   const d=await u.c('pal',{do:'diary'})
   ok(d.persona===tone,u.nick+' 的性格存住了：'+tone)
   ok(d.list.length>=1,u.nick+' 有日记')
   D[tone]=d.list[0]
  }
  const yuan=text(D.yuan),meng=text(D.meng),wen=text(D.wen)
  // 按真实经过写
  ok(yuan.includes('热干面')&&yuan.includes('阿宁')&&/6 积分/.test(yuan),'元气日记写了阿宁还价到 6 积分')
  ok(D.yuan.state==='paid'&&/放给|放款/.test(yuan),'元气日记写到确认收到、积分放给对方')
  ok(meng.includes('小雨')&&meng.includes('阿哲'),'软萌日记写了小雨没空、换成阿哲')
  ok(wen.includes('大厅'),'稳重日记写了没人回、发到大厅')
  // 口吻前后一致
  ok(yuan.includes('！'),'元气用“！”')
  ok(meng.includes('～'),'软萌带“～”')
  ok(!wen.includes('！')&&!wen.includes('～')&&wen.includes('。'),'稳重只用句号')
  console.log('16 号 三种性格的日记 · 检查 '+checks+' 项通过')
 }catch(e){console.error('失败',e);process.exitCode=1}
 finally{stop();setTimeout(()=>process.exit(),300)}
})()
