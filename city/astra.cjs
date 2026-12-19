'use strict'
// 13 号要用大模型的地方（豚豚一轮、语音理解、派单拆字段）都交给主人电脑上的 Codex 跑 gpt-6.3-astra（主人 ChatGPT 额度）。
// 两条路，先到先用：
//  1. 本人连接（D-027）：这次请求来自和主人电脑配对过的网页，就交给那台电脑（personal.mjs）。
//     主人电脑上的连接器（platform/astra-link.cjs，凭配对口令、开机自启）来取活，任何登录同学的豚豚都能用，不用每台网页再配对。
// 两条都不在线时马上返回 null，调用方用原来的程序说法，不让同学干等。名字地点换代号由各调用方先做好。
const crypto=require('node:crypto')
const device=require('./personal.mjs')
const ONLINE_MS=15000
let custom=null,seen=0,waiting=0,done=0,failed=0,lastFail=0
const jobs=new Map()
const shared=()=>Date.now()-seen<ONLINE_MS
const online=()=>!!custom||device.ready()||shared()
function count(ok){if(ok)done++;else{failed++;lastFail=Date.now()}}
// 本人连接：一台电脑一次做一件，做完把 JSON 解析出来
async function viaDevice(job,timeout){
 const data={messages:[{role:'system',content:job.instructions+'\n遵守下列 JSON Schema，保留代号和数值。'+JSON.stringify(job.schema)},{role:'user',content:JSON.stringify(job.input)}]}
 let ok=false
 try{
  waiting++
  const result=await device.runTask('dialog',data,Math.max(1000,Math.min(74000,+timeout||60000)))
  if(!result)return null
  const obj=JSON.parse(result.trim().replace(/^.{0,3}json\s*/i,'').replace(/\x60{3}$/,''))
  if(!obj||typeof obj!=='object'||Array.isArray(obj))return null
  if(job.schema.required?.some(k=>!Object.hasOwn(obj,k)))return null
  if(job.schema.additionalProperties===false&&Object.keys(obj).some(k=>!Object.hasOwn(job.schema.properties||{},k)))return null
  ok=true
  return obj
 }catch{return null}finally{waiting--;count(ok)}
}
// 全站共用：放进队列，等连接器取走、写好送回；超时算没回来
function viaShared(job,timeout){
 const id=crypto.randomBytes(9).toString('base64url')
 return new Promise(resolve=>{
  const finish=out=>{
   if(!jobs.has(id))return
   clearTimeout(timer);jobs.delete(id)
   const ok=!!out&&typeof out==='object'&&!Array.isArray(out)&&!job.schema.required?.some(k=>!Object.hasOwn(out,k))
   count(ok);resolve(ok?out:null)
  }
  const timer=setTimeout(()=>finish(null),Math.max(1000,Math.min(180000,+timeout||60000)))
  jobs.set(id,{id,...job,claimed:0,finish})
 })
}
async function ask({kind='job',instructions='',input={},schema,timeout=60000}={}){
 const job={kind:String(kind).slice(0,20),instructions:String(instructions),input,schema}
 if(custom)return Promise.resolve().then(()=>custom(job)).then(o=>o&&typeof o==='object'?o:null,()=>null)
 if(!schema||typeof schema!=='object')return null
 if(device.ready()){const out=await viaDevice(job,timeout);if(out||!shared())return out}
 if(!shared())return null
 return viaShared(job,timeout)
}
// 连接器来取活：有活就给最早没人领的一件；连接器自己控制同时跑几件
function poll(){
 seen=Date.now()
 const j=[...jobs.values()].find(v=>!v.claimed)
 if(!j)return {idle:true}
 j.claimed=Date.now()
 return {id:j.id,kind:j.kind,instructions:j.instructions,input:j.input,schema:j.schema}
}
function result(id,out){
 seen=Date.now()
 const j=typeof id==='string'&&jobs.get(id)
 if(j)j.finish(out&&typeof out==='object'?out:null)
}
const status=()=>({online:online(),shared:shared(),waiting:waiting+jobs.size,done,failed,lastFail})
module.exports={ask,online,poll,result,status,set:f=>{custom=typeof f==='function'?f:null}}
