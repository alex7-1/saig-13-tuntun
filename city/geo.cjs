'use strict'
const R=6371008.8,rad=Math.PI/180
function metres(a,b){
 const x=Math.sin((b.lat-a.lat)*rad/2),y=Math.sin((b.lng-a.lng)*rad/2)
 const h=x*x+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*y*y
 return 2*R*Math.asin(Math.sqrt(Math.min(1,h)))
}
// Personal fixes and one-order pickup positions are memory-only. Registered public places persist.
module.exports=({db,get,run,all,valid,desk,places,school})=>{
 db.exec('CREATE TABLE IF NOT EXISTS campus_landmark(school TEXT,name TEXT,lat REAL NOT NULL,lng REAL NOT NULL,updated INTEGER NOT NULL,PRIMARY KEY(school,name))')
 const live=new Map(),orders=new Map()
 function fix(input,t){
  const {lat,lng,accuracy,age}=input||{}
  valid([lat,lng,accuracy,age].every(Number.isFinite)&&Math.abs(lat)<=90&&Math.abs(lng)<=180&&age>=0&&age<=60000,'定位已失效，请重新获取')
  valid(accuracy>=0&&accuracy<=100,'定位误差超过 100 米，请到开阔处重试')
  return {lat,lng,at:t-age,accuracy}
 }
 function current(uid,t){
  const p=live.get(uid)
  if(!p)return
  if(p.end<=t||p.at+900000<=t||desk.blocked(uid)||!get('SELECT 1 FROM session WHERE id=? AND uid=? AND expires>?',p.sess,uid,t)){
   live.delete(uid);return
  }
  return p
 }
 function state(uid,sess,t){
  const p=current(uid,t)
  return p&&p.sess===sess?{until:Math.min(p.end,p.at+900000),accuracy:Math.ceil(p.accuracy),...(p.amap?{area:p.area||'',amap:true}:{})}:{until:0}
 }
 function location(uid,sess,q,lookup){
  const t=Date.now(),p=current(uid,t)
  if(q.command==='stop'){
   if(p?.sess===sess)live.delete(uid)
  }else{
   const update=q.command==='refresh'
   valid(update?p?.sess===sess:q.command==='start'&&q.consent===true,'请重新开启定位')
   const pos=fix(q.fix,t)
   if(!update||pos.at>=p.at){
    const point={...pos,sess,end:update?p.end:t+900000}
    if(update&&p.amap&&p.origin&&metres(p.origin,pos)<180){
     point.amap=true;point.area=p.area;point.origin=p.origin
    }
    live.set(uid,point)
    if(!update&&lookup){
     return lookup(pos).then(area=>{
      if(live.get(uid)===point){
       point.amap=true;point.area=area;point.origin=pos
      }
      return state(uid,sess,Date.now())
     })
    }
   }
  }
  return state(uid,sess,t)
 }
 function marks(uid,q){
  const group=school(uid),name=q.name
  if(q.command!=='list'){
   valid(places.has(name)&&q.confirmed===true,'请确认公共取件点')
   if(q.command==='remove')run('DELETE FROM campus_landmark WHERE school=? AND name=?',group,name)
   else{
    valid(q.command==='save','无效操作')
    const p=fix(q.fix,Date.now())
    valid(p.accuracy<=60,'取件点定位偏差较大，请重试')
    run('INSERT OR REPLACE INTO campus_landmark VALUES(?,?,?,?,?)',group,name,p.lat,p.lng,Date.now())
   }
  }
  return {points:all('SELECT name,updated FROM campus_landmark WHERE school=? ORDER BY name',group)}
 }
 const named=(group,name)=>places.has(name)?get('SELECT lat,lng FROM campus_landmark WHERE school=? AND name=?',group,name):null
 function plan(ctx,q,group){
  const {uid,sid,t}=ctx
  const target=q.here===true?fix(q.fix,t):named(group,q.pick)
  const near=new Set()
  if(target){
   for(const id of live.keys()){
    if(id===uid||school(id)!==group)continue
    const p=current(id,t)
    if(p&&metres(p,target)<=300&&!get("SELECT 1 FROM member WHERE uid=? AND sid=? AND role='m'",id,sid))near.add(id)
   }
  }
  return {target,near}
 }
 function save(id,target,due){
  if(target)orders.set(id,{lat:target.lat,lng:target.lng,due})
 }
 function metric(o,uid,t){
  const p=current(uid,t),target=orders.get(o.id)
  if(!p||!target||target.due<=t)return null
  return metres(p,target)
 }
 function forget(sess){
  for(const [uid,p] of live)if(p.sess===sess)live.delete(uid)
 }
 setInterval(()=>{
  const t=Date.now()
  for(const [uid,p] of live)if(p.end<=t||p.at+900000<=t)live.delete(uid)
  for(const [id,p] of orders)if(p.due<=t)orders.delete(id)
 },5000).unref()
 return {fix,location,state,marks,named,plan,save,metric,forget,remove:id=>orders.delete(id)}
}

