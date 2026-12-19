'use strict'
// 第五线接口检查：主人偏好、15 号排序（每轮最多 3 人）、11 号商量到成单、账本核对、大厅按偏好藏单。
// 只用本机临时库、虚构同学、虚拟积分。端口用 TT13_TEST_PORT（第五线用 19600）。
process.env.PAL_SIM='1'
const assert=require('node:assert/strict'),{randomBytes}=require('node:crypto')
const stop=require('./local-server.cjs')
const server=require('../backend/server.cjs')
const base='http://127.0.0.1:'+(process.env.TT13_TEST_PORT||18987)+'/saig/13/'
let checks=0;const ok=(v,m)=>{assert.ok(v,m);checks++}
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
function client(){
 let cookie=''
 return async(op,q={},path='api')=>{
  const r=await fetch(base+path,{method:'POST',headers:{'content-type':'application/json','x-tt13':'1',origin:new URL(base).origin,cookie},body:JSON.stringify({op,...q})})
  const c=r.headers.get('set-cookie');if(c)cookie=c.split(';')[0]
  const j=await r.json();if(j.err)throw Error(j.err);return j
 }
}
async function person(nick){
 const c=client()
 const a=(await c('register',{login:'p'+randomBytes(5).toString('hex'),password:'Qa'+randomBytes(10).toString('hex'),nick})).account
 await c('tutorial')
 const sid=a.rooms[0].id
 const sync=async()=>c('sync',{sid,actor:'a'})
 return {c,sid,sync,nick}
}
const action=async(p,action)=>{const s=await p.sync();return p.c('action',{sid:p.sid,actor:'a',rev:s.view.rev,uuid:randomBytes(16).toString('hex'),action})}
;(async()=>{
 try{
  const people=require('../backend/pal-people.json')
  const sims=server.pal.demo(people);ok(sims.length===17,'放 17 个模拟同学')
  const a=await person('小林'),b=await person('阿宁'),c=await person('小雨')
  // 偏好：b 只接带餐、最低 6 积分；c 只接带餐、最低 4
  const base1={take:{cats:['带餐'],min:6,radius:0,slots:[],daily:0,block:[],known:false,pause:false,spot:'桂园食堂'},send:{only:[],credit:0,same:false},gender:'f',persona:'meng'}
  await b.c('pal',{do:'prefs',prefs:base1})
  await c.c('pal',{do:'prefs',prefs:{...base1,take:{...base1.take,min:4,spot:'湖畔食堂'},persona:'wen',gender:''}})
  await a.c('pal',{do:'prefs',prefs:{...base1,take:{...base1.take,cats:['带餐','取快递','借还书','打印','其他'],min:0,spot:'3号楼下'},persona:'yuan',gender:'f'}})
  const me=await b.c('pal',{do:'me'});ok(me.prefs.take.min===6&&me.prefs.gender==='f','偏好存住')
  let bad='';try{await c.c('pal',{do:'prefs',prefs:{...base1,send:{only:[],credit:0,same:true},gender:''}})}catch(e){bad=e.message};ok(/性别/.test(bad),'没填性别不能选同性别')
  const card={item:'热干面一份',cat:'带餐',from:'桂园食堂',to:'3号楼下',time:new Date(Date.now()+28800000+50*60000).toISOString().slice(11,16),fee:'5'}
  const r=await a.c('pal',{do:'rank',card});ok(r.list.length<=3&&r.list.length>0,'一轮最多 3 人');ok(r.list.every(x=>x.why.includes('信用')),'有排序理由')
  console.log('排序',r.list.map(x=>x.name+'｜'+x.why).join('\n'),'另有',r.more,'跳过',r.skipped)
  // 只让 b、c 接，便于真人走完
  const bid=+(await b.c('pal',{do:'me'})).people.length // 占位
  const ids={}
  for(const p of [b,c]){const m=await p.c('who');ids[p.nick]=m.account}
  // 找 b、c 的 uid：从排序不可见，改用数据库
  const {DatabaseSync}=require('node:sqlite');const db=new DatabaseSync(process.env.SAIG13_DB)
  const uid=n=>db.prepare('SELECT id FROM user WHERE nick=? ORDER BY id DESC').get(n).id
  await a.c('pal',{do:'prefs',prefs:{...base1,take:{...base1.take,cats:['带餐'],min:0,spot:'3号楼下'},send:{only:[uid('阿宁'),uid('小雨'),uid('阿远')],credit:0,same:false},persona:'yuan',gender:'f'}})
  const r2=await a.c('pal',{do:'rank',card});ok(r2.list.length===3&&r2.list.every(x=>['阿宁','小雨','阿远'].includes(x.name)),'只让谁接生效 '+r2.list.map(x=>x.name))
  const asked=await a.c('pal',{do:'ask',sid:a.sid,actor:'a',card,hall:true})
  ok(asked.own&&asked.own.state==='asking','开始问');ok(asked.own.cands.filter(x=>x.round===1).length<=3,'第一轮不超过 3 人')
  let ib=await b.c('pal',{do:'me'});ok(ib.inbox.length===1,'阿宁收到豚豚来问');const tb=ib.inbox[0]
  ok(tb.me.terms.n===600,'阿宁的豚豚按最低 6 积分还价 '+JSON.stringify(tb.me.terms))
  ok(tb.talk.some(m=>m.type==='task.counter'),'有还价消息')
  let noApprove='';try{await b.c('pal',{do:'answer',task:tb.id,value:'yes'})}catch(e){noApprove=e.message};ok(/确认/.test(noApprove),'没勾确认不能答应')
  await b.c('pal',{do:'answer',task:tb.id,value:'yes',approve:['fee','place','meet']})
  const ic=await c.c('pal',{do:'me'});ok(ic.inbox.length===1,'小雨也收到')
  await c.c('pal',{do:'answer',task:ic.inbox[0].id,value:'no'})
  let own=(await a.c('pal',{do:'me'})).own
  const yes=own.cands.find(x=>x.name==='阿宁');ok(yes.answer==='yes','阿宁同意出现在派单方')
  ok(own.talk.some(m=>m.type==='task.accept'),'派单方看得到同意')
  // 派单主人确认：冻结 6 积分，直接交给阿宁
  const before=(await a.sync()).view.wallet.a
  let wrong='';try{await action(a,{type:'palBook',task:own.id,pick:yes.agent,approve:['fee','place','meet'],points:500,time:yes.terms.time})}catch(e){wrong=e.message};ok(/变化/.test(wrong),'积分对不上不能确认')
  const done=await action(a,{type:'palBook',task:own.id,pick:yes.agent,approve:['fee','place','meet'],points:yes.terms.n,time:yes.terms.time})
  const oid=done.last,o=done.view.orders[oid];ok(o&&o.state==='taken'&&o.n===600,'建单 6 积分并直接交给阿宁 '+JSON.stringify(o&&{s:o.state,n:o.n}))
  ok(done.view.wallet.a.hold===before.hold+600&&done.view.wallet.a.cash===before.cash-600,'派单方冻结 6 积分')
  ok(done.view.audit.ok,'派单方账本核平')
  let bv=await b.sync();ok(bv.view.orders[oid]?.state==='taken','阿宁的我的单里有这单')
  // 送达、放款
  await action(b,{type:'send',id:oid});await action(a,{type:'pay',id:oid})
  const av=await a.sync();bv=await b.sync()
  ok(av.view.orders[oid].state==='paid'&&bv.view.orders[oid].state==='paid','双方都看到已完成')
  ok(bv.view.wallet.a.cash===20000+600,'阿宁收到 6 积分 '+bv.view.wallet.a.cash)
  ok(av.view.audit.ok&&bv.view.audit.ok,'双方账本核平')
  const talk=(await a.c('pal',{do:'me'})).talks[oid];ok(talk&&talk.talk.length>=6,'订单详情能拿到商量记录 '+(talk&&talk.talk.length))
  const d=await a.c('pal',{do:'diary'});ok(d.list[0].lines.some(l=>l.includes('6 积分')),'日记写对积分')
  console.log('日记',d.list[0].lines.join(' / '))
  const db2=await b.c('pal',{do:'diary'});console.log('阿宁日记',db2.list[0].lines.join(' / '))
  // 大厅按派单人的偏好藏单：只让阿宁接的单，小雨看不到
  await a.c('pal',{do:'prefs',prefs:{...base1,take:{...base1.take,min:0},send:{only:[uid('阿宁')],credit:0,same:false},persona:'yuan',gender:'f'}})
  const t2=new Date(Date.now()+28800000+40*60000).toISOString().slice(11,16)
  const pub=await action(a,{type:'publish',consent:true,pick:'桂园食堂',dest:'3号楼下',time:t2,cat:'带餐',ttl:1800,value:'4',title:'一杯豆浆',byTime:(new Date(Date.now()+28800000).getUTCDate()===new Date(Date.now()+28800000+40*60000).getUTCDate()?'今天 ':'明天 ')+t2})
  await sleep(16000)
  const mc=await c.c('market',{sid:c.sid,actor:'a',pick:''}),mb=await b.c('market',{sid:b.sid,actor:'a',pick:''})
  ok(!mc.offers.some(x=>x.id===pub.last),'小雨看不到只让阿宁接的单');ok(mb.offers.some(x=>x.id===pub.last),'阿宁看得到')
  let grab='';try{await action(c,{type:'grab',id:pub.last,consent:true})}catch(e){grab=e.message};ok(/条件/.test(grab),'小雨硬抢也不行')
  await a.c('pal',{do:'prefs',prefs:{...base1,take:{...base1.take,min:0},send:{only:[],credit:0,same:false},persona:'wen',gender:'f'}})
  console.log('通过',checks,'项')
 }catch(e){console.error('失败',e);process.exitCode=1}
 finally{stop();setTimeout(()=>process.exit(),300)}
})()
