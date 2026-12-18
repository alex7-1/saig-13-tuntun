'use strict'
// Uses an empty disposable database and the actual HTTP endpoints. No live credentials or remote traffic.
const assert=require('node:assert/strict'), crypto=require('node:crypto')
const {once}=require('node:events')
process.env.SAIG13_DB=':memory:'
process.env.PORT='0'
const web=require('../server/server.cjs')
async function test(){
 if(!web.listening)await once(web,'listening')
 const url='http://127.0.0.1:'+web.address().port+'/saig/13/api'
 async function open(side){
  const slot=side==='send'?'900000000000001a':'900000000000001b'
  let cookie='',sid,actor,rev
  async function call(op,params={}){
   const resp=await fetch(url,{method:'POST',headers:{'content-type':'application/json','x-tt13':'1','x-tt13-pair':slot,cookie},body:JSON.stringify({op,sid,actor,...params})})
   if(resp.headers.has('set-cookie'))cookie=resp.headers.get('set-cookie').split(';')[0]
   const r=await resp.json()
   if(r.view){rev=r.view.rev;actor=r.role;assert(r.view.audit.ok)}
   return r
  }
  const r=await call('hallLogin',{side})
  sid=r.account.rooms[0].id
  assert.equal((await call('hallLogin',{side})).account.rooms[0].id,sid)
  const sync=()=>call('sync',{mobile:true})
  const act=action=>call('action',{rev,action,uuid:crypto.randomBytes(16).toString('hex'),mobile:true})
  assert.deepEqual((await sync()).view.orders,{})
  return {sid,sync,act}
 }
 const [a,b,x,y]=await Promise.all(['send','send','take','take'].map(open))
 assert.equal(new Set([a,b,x,y].map(c=>c.sid)).size,4)
 const make=async(c,value,dest)=>{
  const time=new Date(Date.now()+8*3600000+1800000).toISOString().slice(11,16)
  const byTime=(time<=new Date(Date.now()+8*3600000).toISOString().slice(11,16)?'明天 ':'今天 ')+time
  const r=await c.act({type:'publish',consent:true,title:'快递',cat:'取快递',value,ttl:900,time,byTime,pick:'南门驿站',dest})
  assert(r.last>1000000);return r.last
 }
 const i=await make(a,12,'图书馆'),j=await make(b,8,'教学楼')
 const grab=(p,id)=>p.act({type:'grab',id,consent:true})
 assert.deepEqual((await x.sync()).market.offers.map(o=>o.id).sort(),[i,j])
 assert.equal((await a.sync()).market.offers.some(o=>o.id===i),false)
 const results=await Promise.all([grab(x,i),grab(y,i)])
 assert.equal(results.filter(r=>r.last===i).length,1)
 const [win,other]=results[0].last?[x,y]:[y,x]
 assert.equal((await other.sync()).view.orders[i],undefined)
 assert((await other.act({type:'message',id:i,text:'无权留言'})).err)
 assert.equal((await grab(other,j)).last,j)
 assert.equal((await win.act({type:'send',id:i})).last,i)
 assert.equal((await a.act({type:'pay',id:i})).last,i)
 assert((await a.act({type:'pay',id:i})).err)
 assert.equal((await win.sync()).view.wallet.b.cash,21200)
 assert.equal((await a.sync()).view.wallet.a.cash,18800)
 assert.equal((await other.act({type:'dispute',id:j,text:'少一件'})).last,j)
 assert.equal((await b.sync()).view.orders[j].state,'review')
 console.log('Verified independent wallets, broadcast, one winner, privacy, settlement and dispute.')
}
test().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>web.close())

