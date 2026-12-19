'use strict'
const {randomBytes}=require('node:crypto')
const stop=require('./local-server.cjs')
const base='http://127.0.0.1:'+(process.env.TT13_TEST_PORT||18987)+'/saig/13/'
let n=0
const test=(v,k)=>{if(!v)throw Error(k);n++}
async function call(u,op,opt={}){
 const r=await fetch(base+'api',{method:'POST',headers:{'X-TT13':'1',Cookie:u.cookie||'','Content-Type':'application/json'},body:JSON.stringify({op,sid:u.sid,actor:u.role,...opt})})
 if(r.headers.get('set-cookie'))u.cookie=r.headers.get('set-cookie').split(';')[0]
 return r.json()
}
const sync=u=>call(u,'sync',{mobile:true})
const act=(u,q,rev)=>call(u,'action',{uuid:randomBytes(16).toString('hex'),action:q,rev})
const grab=(u,id)=>act(u,{type:'grab',id,consent:true})
async function run(){
 const a={},b={},c={},m={},op={}
 for(const [i,p] of [a,b,c,m,op].entries()){
  const x=await call(p,'register',{login:'qaac'+i,nick:'脚本'+i,password:'Q'+randomBytes(16).toString('hex')})
  p.sid=x.account.rooms[0].id;p.role='a'
 }
 // 调解员由管理员任命，不再用空间邀请码加入
 const {DatabaseSync}=require('node:sqlite'),db=new DatabaseSync(process.env.SAIG13_DB)
 db.prepare("INSERT INTO operators SELECT id FROM user WHERE login='qaac4'").run()
 const mid=db.prepare("SELECT id FROM user WHERE login='qaac3'").get().id;db.close()
 test(!!(await call(a,'invite',{role:'m'})).err,'空间里不能邀请调解员')
 test((await call(op,'mediatorSet',{target:mid,on:true})).mediators?.length===1,'管理员任命调解员')
 const judge=(id,q)=>call(m,'caseAct',{sid:a.sid,oid:id,...q})
 for(const [u,role] of [[c,'b']]){
  const x=await call(a,'invite',{role});const r=await call(u,'join',{code:x.code})
  u.role=role;u.sid=r.sid
 }
 async function job(u,ttl=300){
  const t=new Date(Date.now()+28800000).toISOString().slice(11,16)
  const x=await sync(u)
  const r=await act(u,{type:'publish',consent:true,cat:'取快递',value:'6',title:'校验纸箱',pick:'南门驿站',dest:'教学楼',ttl,time:'12:00',byTime:(t<'12:00'?'今天 ':'明天 ')+'12:00'},x.view.rev)
  test(r.view?.orders[r.last].nearUntil===0,'空闲时直接全校可见')
  return r.last
 }
 const id=await job(a,1800)
 test((await sync(b)).market.offers.length===1,'不报位置能抢')
 const due=(await sync(a)).view.orders[id].due
 const fast=await act(a,{type:'advance',mode:'15min',id,expectedDue:due})
 test(fast.view.orders[id].due===due-900000&&(await sync(b)).market.offers[0].due===due-900000,'原页快进同步')
 const expired=await act(a,{type:'advance',mode:'expiry',id,expectedDue:due-900000})
 test(expired.view.orders[id].state==='back'&&expired.view.wallet.a.cash===20000&&!expired.view.wallet.a.hold&&!(await sync(b)).market.offers.length&&!!(await grab(c,id)).err,'到期原路退回并下架')
 for(const [winner,ruling] of [[b,'refund'],[b,'release'],[c,'release']]){
  const id=await job(a)
  test((await grab(winner,id)).last===id,'确认抢单')
  const msg=await act(winner,{id,type:'message',text:'约在教学楼'})
  test(msg.view.orders[id].thread[0].u===winner.role,'留言归属')
  const z=await act(winner,{id,type:'ask',text:'能拿到多少积分'})
  test(z.view.chats[id].length===1&&!(await sync(a)).view.chats[id],'客服隔离')
  test(!!(await judge(id,{kind:'accept'})).err&&!!(await act(a,{id,type:'release',text:'当事人自己放款'})).err,'不能未争议放款')
  test((await act(winner,{id,type:'dispute',text:'交接核对'})).last===id,'接单人申请调解')
  test((await judge(id,{kind:'accept'})).case?.st==='work','受理')
  test((await judge(id,{kind:'rule',result:ruling,text:'核实交接情况'})).case?.st==='done','裁决')
  test(!!(await judge(id,{kind:'rule',result:'release',text:'重复放款尝试'})).err,'不可重复裁决')
  const x=await sync(winner)
  test(x.view.audit.ok&&x.view.wallet[winner.role].cash===(ruling==='refund'?20000:20600),'跨空间或同空间放款')
 }
 const sid=await job(b)
 await grab(a,sid);await act(a,{type:'send',id:sid});await act(b,{type:'pay',id:sid})
 const [xx,yy,zz]=await Promise.all([a,b,c].map(sync))
 test(xx.view.wallet.a.cash===19400&&yy.view.wallet.a.cash===20000&&zz.view.wallet.b.cash===20600,'交换角色后资金守恒')
 test([xx,yy,zz].every(x=>x.view.audit.ok&&!x.view.wallet[x.role].hold),'账目核对')
 const jd=await act(a,{type:'new',b:'b',cat:'带餐',title:'带饭',desc:'堂食',ttl:60,value:'1'},xx.view.rev)
 test(jd.last<1000000&&(await sync(b)).market.offers.length===0,'指定不公开')
 test(!(await act(c,{type:'take',id:jd.last})).err,'指定继续可用')
 console.log('ledger passed',n)
}
run().catch(e=>{console.log(n,e.name,/^[\u4e00-\u9fa5]/.test(e.message)?e.message:'failure');process.exitCode=1}).finally(stop)

