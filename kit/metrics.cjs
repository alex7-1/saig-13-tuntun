'use strict'
// 只读 13 号账本。只保留当前登录会话主动选择的校园公共接单点，不存定位历史。
const fs=require('node:fs'),http=require('node:http'),{createHash}=require('node:crypto'),{DatabaseSync}=require('node:sqlite')
const file=process.env.SAIG13_DB||'/var/lib/saig13/app.db'
const core=process.env.TT_CORE||'/opt/saig13/core.js'
const {auditAll,topics}=new Function(fs.readFileSync(core,'utf8')+'\nreturn {auditAll,topics}')()
const places=require('./sites.json')
const db=new DatabaseSync(file,{readOnly:true})
db.exec('PRAGMA query_only=ON;PRAGMA busy_timeout=1500')
const get=(q,...p)=>db.prepare(q).get(...p)
const list=(q,...p)=>db.prepare(q).all(...p)
const exists=t=>!!get("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?",t)
const has=(t,id)=>exists(t)&&!!get('SELECT 1 FROM '+t+' WHERE uid=?',id)
const rooms=new Map(),limits=new Map()
const now=()=>Date.now()
const live=key=>{const p=rooms.get(key);if(!p||p.expires<now())return null
 if(!get('SELECT 1 FROM session WHERE id=? AND uid=? AND expires>?',p.session,p.uid,now())||has('blocked',p.uid))return null
 return p}
const youth=require('./youth.cjs')({get,list,has,live})
const distance=(a,b)=>2*(Math.abs(a.x-b.x)+Math.abs(a.y-b.y))
const kinds=['wait','taken','sent','review','paid','back']
const cleanSpace=(x,operator)=>{
 const s=JSON.parse(x.data)
 let valid=auditAll(s).ok
 const claims=new Map(list('SELECT id+1000000 AS oid,wsid,wr FROM campus WHERE sid=?',x.id).map(r=>[r.oid,r]))
 const counts=Object.fromEntries(kinds.map(k=>[k,0]))
 let total=0,paid=0,back=0,held=0
 const orders=Object.values(s.orders).map(o=>{
  counts[o.state]++;total+=o.n
  if(o.state==='paid')paid+=o.n
  else if(o.state==='back')back+=o.n
  else held+=o.n
  const row={id:o.id,state:o.state,n:o.n,at:o.at,last:o.last,cat:topics.includes(o.cat)?o.cat:'其他',a:o.a,b:o.b}
  if(o.campus){
   const r=claims.get(o.id)
   if(!r||!!r.wr!==!!o.runner)valid=false
   Object.assign(row,{campus:true,wsid:r?.wsid,wr:r?.wr,pick:o.pick,dest:o.dest})
  }
  return row
 }).sort((a,b)=>b.last-a.last)
 const wallet=list("SELECT role FROM member WHERE sid=? AND role IN ('a','b','c','d') ORDER BY role",x.id).map(({role})=>({role,cash:s.wallet[role].cash,hold:s.wallet[role].hold}))
 const group=operator&&exists('livepair')?get('SELECT id FROM livepair WHERE sid=?',x.id)?.id||0:0
 const summary={id:x.id,group,valid,counts,total,paid,back,held,volume:orders.length,version:s.rev,members:wallet.length}
 if(operator)Object.assign(summary,{orders,wallet,income:s.events.filter(e=>e.kind==='campusIncome').map(e=>({id:e.id,n:e.n,to:e.to}))})
 return summary
}
const denied=code=>{const e=new Error();e.status=code;throw e}
function read(q,session){
 const auth=get('SELECT uid FROM session WHERE id=? AND expires>?',session,now())
 if(!auth||has('blocked',auth.uid))denied(401)
 const uid=auth.uid
 const l=limits.get(uid)||{at:0,n:0}
 if(l.at<now()){l.at=now()+60000;l.n=0}
 limits.set(uid,l)
 if(++l.n>120)denied(429)
 const admin=has('operators',uid)||has('viewers',uid)
 if(q.op==='report'&&admin){
  const batch=[]
  for(const row of db.prepare('SELECT id,data FROM space ORDER BY id DESC').iterate())batch.push(cleanSpace(row,true))
  const paid=new Map()
  for(const room of batch)for(const o of room.orders)if(o.campus&&o.state==='paid')paid.set(o.id,{o,room})
  for(const room of batch){
   for(const e of room.income){
    const pair=paid.get(e.id)
    if(!pair||pair.o.wsid!==room.id||pair.o.wr!==e.to||pair.o.n!==e.n)room.valid=false
    else paid.delete(e.id)
   }
   delete room.income
  }
  for(const {room} of paid.values())room.valid=false
  return {scope:'all',batch,at:now()}
 }
 const sid=q.sid
 if(!Number.isSafeInteger(sid))denied(400)
 const role=get('SELECT role FROM member WHERE sid=? AND uid=?',sid,uid)?.role
 if(!role||admin)denied(403)
 if(q.op==='report'){
  if(role!=='m')denied(403)
  return {scope:'room',batch:[cleanSpace(get('SELECT id,data FROM space WHERE id=?',sid),false)],at:now()}
 }
 if(['youth','settings','search','answer','withdraw','book','rate'].includes(q.op))return youth.execute(q,uid,role,sid)
 if(!['a','b','c','d'].includes(role)||!['status','point'].includes(q.op))denied(403)
 const key=sid+'/'+role
 if(q.op==='point'){
  if(q.place==='')rooms.delete(key)
  else{
   if(!places.some(p=>p.name===q.place))denied(400)
   rooms.set(key,{uid,session,place:q.place,expires:now()+15*60000})
  }
 }
 const own=live(key)
 const target=places.find(p=>p.name===q.pick)
 const team={}
 for(const member of list("SELECT role,uid FROM member WHERE sid=? AND role IN ('a','b','c','d')",sid)){
  if(role===member.role)continue
  if(has('blocked',member.uid)||youth.hidden(sid,uid,role,member.uid,member.role)){team[member.role]={off:true};continue}
  const point=live(sid+'/'+member.role)
  const start=point&&places.find(p=>p.name===point.place)
  team[member.role]={ready:!!start,meters:start&&target?distance(start,target):null}
 }
 return {role,sid,own:own?.place||'',until:own?.expires||0,team,pick:q.pick||''}
}
setInterval(()=>{for(const [k,v] of rooms)if(v.expires<now())rooms.delete(k);for(const [k,v] of limits)if(v.at<now())limits.delete(k)},60000).unref()
const web=http.createServer(async(req,res)=>{
 const end=(code,data={})=>{res.writeHead(code,{'Content-Type':'application/json;charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data))}
 if(req.url==='/health'&&req.method==='GET')return end(200,{ready:exists('space')&&exists('session')})
 const origin=req.headers.origin
 if(req.url!=='/saig/13/mobile/data'||req.method!=='POST'||req.headers['x-tt13']!=='1'||!(origin==='https://js-sfhy.com'||origin==='https://www.js-sfhy.com'||origin==='https://tuntun13.jidingding.cn'||process.env.TEST_ORIGIN&&origin===process.env.TEST_ORIGIN))return end(403)
 try{
  const slot=req.headers['x-tt13-pair']||''
  if(slot&&!/^[1-9]\d{0,14}[ab]$/.test(slot))return end(401)
  const name=slot?'tt13p'+slot:'tt13sid'
  const token=req.headers.cookie?.match(new RegExp('(?:^|;\\s*)'+name+'=([a-f0-9]{48})(?:;|$)'))?.[1]
  if(!token)return end(401)
  const parts=[];let size=0
  for await(const part of req){if((size+=part.length)>1024)return end(413);parts.push(part)}
  const body=JSON.parse(Buffer.concat(parts).toString('utf8'))
  if(!body||typeof body!=='object')return end(400)
  let out
  db.exec('BEGIN')
  try{
   out=read(body,createHash('sha256').update(token).digest('hex'))
   db.exec('COMMIT')
  }catch(e){db.exec('ROLLBACK');throw e}
  if(out?.relay)out=await youth.relay(out.relay,body,token,slot,out.scope)
  return end(200,out)
 }catch(e){return end(e.status||400,e.safe?{err:e.message}:{})}
})
web.listen(Number(process.env.MOBILE_PORT||18813),'127.0.0.1')
module.exports=web

