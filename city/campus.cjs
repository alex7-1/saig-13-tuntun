'use strict'
// 订单只保存在发单空间。抢单索引、双方账本和防重凭据在同一写事务内提交。
const places=new Map(require('./campus-sites.json').map(p=>[p.name,p]))
const dist=(a,b)=>a&&b?2*(Math.abs(a.x-b.x)+Math.abs(a.y-b.y)):null
const student=r=>['a','b','c','d'].includes(r)
const high=1000000
const hooks={visible:null}
module.exports=({db,run,get,all,desk,valid,move,canpay,words,topics,points,doAction,persist,users,chatReply,auditAll,allowRate})=>{
 db.exec('CREATE TABLE IF NOT EXISTS campus_group(uid INTEGER PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE,school TEXT NOT NULL);'+
 'CREATE TABLE IF NOT EXISTS campus(id INTEGER PRIMARY KEY AUTOINCREMENT,school TEXT NOT NULL,sid INTEGER NOT NULL REFERENCES space(id),uid INTEGER NOT NULL REFERENCES user(id),ar TEXT NOT NULL,pick TEXT NOT NULL,nearUntil INTEGER NOT NULL,due INTEGER NOT NULL,winner INTEGER REFERENCES user(id),wsid INTEGER REFERENCES space(id),wr TEXT);'+
 'CREATE INDEX IF NOT EXISTS campus_wait ON campus(school,due) WHERE winner IS NULL; CREATE INDEX IF NOT EXISTS campus_inbox ON campus(wsid,winner,wr)')
 const school=uid=>get('SELECT school FROM campus_group WHERE uid=?',uid)?.school||'school'
 const geo=require('./geo.cjs')({db,get,run,all,valid,desk,places,school})
 const alerts=require('./alerts.cjs')({db,get,run,all,valid,desk,school,allowRate})
 const nick=uid=>get('SELECT nick FROM user WHERE id=?',uid).nick
 const locations=new Map()
 function active(uid,t){
  const p=locations.get(uid)
  if(!p)return
  if(p.expires<=t||!get('SELECT 1 FROM session WHERE id=? AND uid=? AND expires>?',p.session,uid,t)||desk.blocked(uid)){
   locations.delete(uid);return
  }
  return p
 }
 setInterval(()=>{for(const [k,p] of locations)if(p.expires<=Date.now())locations.delete(k)},30000).unref()
 const close=(p,target)=>p&&dist(p.site,target)<=300
 function market({sid,role,uid,t,session},q){
  valid(student(role),'请先切换到同学身份')
  const group=school(uid)
  if(q.place!==undefined){
   if(q.place==='')locations.delete(uid)
   else{
    valid(places.has(q.place),'请选择校园接单点')
    locations.set(uid,{site:places.get(q.place),expires:t+900000,session,group})
   }
  }
  const team={},target=places.get(q.pick),own=active(uid,t)
  for(const r of all("SELECT uid,role FROM member WHERE sid=? AND role!='m' AND uid!=?",sid,uid)){
   if(desk.blocked(r.uid)){team[r.role]={off:true};continue}
   const p=active(r.uid,t)
   team[r.role]={ready:!!p,meters:dist(p?.site,target)}
  }
  const offers=[]
  for(const r of all("SELECT c.id,c.uid AS sender,c.pick,c.nearUntil,c.due,json_extract(s.data,'$.orders.\"'||(1000000+c.id)||'\"') item FROM campus c JOIN space s ON s.id=c.sid WHERE c.school=? AND c.winner IS NULL AND c.due>? AND c.uid<>? AND NOT EXISTS(SELECT 1 FROM member m WHERE m.uid=? AND m.sid=c.sid AND m.role='m') AND NOT EXISTS(SELECT 1 FROM blocked b WHERE b.uid=c.uid) ORDER BY c.due",group,t,uid,uid)){
   const start=places.get(r.pick)
   const o=JSON.parse(r.item)
   if(!o?.campus||o.state!=='wait')continue
   // 第五线：派单人的“只让谁接、信用、同性别”和双方的屏蔽在大厅也生效，被挡掉的人看不到这单。
   if(hooks.visible&&!hooks.visible(r.sender,uid,o,t))continue
   const meters=o.gps?geo.metric(o,uid,t):dist(own?.site,start)
   if(t<r.nearUntil&&(meters===null||meters>300))continue
   offers.push({id:o.id,cat:o.cat,pick:r.pick,dest:o.dest,byTime:o.byTime,at:o.at,n:o.n,due:r.due,nearUntil:r.nearUntil,gps:!!o.gps,meters:o.gps&&meters!==null?Math.max(50,Math.ceil(meters/50)*50):meters})
  }
  return {role,sid,own:own?.site.name||'',until:own?.expires||0,pick:target?.name||'',team,offers,gps:geo.state(uid,session,t),mapped:!!geo.named(group,q.pick)}
 }
 function publish({sid,role,uid,s,t},q){
  valid(student(role)&&q.consent===true,'请确认公开派单授权')
  valid(places.has(q.pick)&&places.has(q.dest)&&q.pick!==q.dest,'请核对取送点')
  valid(typeof q.time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(q.time),'请核对送达时间')
  valid(topics.includes(q.cat)&&[60,300,900,1800,3600].includes(q.ttl),'请核对类型和时限')
  valid(Object.keys(s.orders).length<300,'互助记录已满，请新开一个体验空间')
  const n=points(q.value),title=words(q.title,34)
  canpay(s,role,n,t)
  const group=school(uid),target=places.get(q.pick)
  const {target:real,near}=q.direct?{target:null,near:new Set()}:geo.plan({uid,sid,t},q,group)
  if(!real&&!q.direct)for(const [id,p] of locations){
   if(uid!==id&&p.group===group&&close(p,target)&&active(id,t)&&!get("SELECT 1 FROM member WHERE uid=? AND sid=? AND role='m'",id,sid))near.add(id)
  }
  const wait=desk.rules().near*1000,nearUntil=near.size&&wait?t+wait:0
  const byTime=(q.time<=new Date(t+28800000).toISOString().slice(11,16)?'明天 ':'今天 ')+q.time
  valid(q.byTime===byTime,'送达日期有更新，请重新确认')
  const due=t+q.ttl*1000
  const id=high+Number(run('INSERT INTO campus(school,sid,uid,ar,pick,nearUntil,due) VALUES(?,?,?,?,?,?,?)',group,sid,uid,role,q.pick,nearUntil,due).lastInsertRowid)
  const o={id,campus:true,a:role,b:'x'+id,title,n,cat:q.cat,at:t,due,pick:q.pick,dest:q.dest,byTime,nearUntil,desc:q.pick+' → '+q.dest+' · '+byTime+' 前'}
  o.gps=!!real
  s.orders[id]=o
  geo.save(id,real,due)
  if(!q.direct)alerts.queue({sid,uid,t},o,near)
  return move(s,o,'create',role,t)
 }
 // 第五线：豚豚商量谈定后，建单并直接交给谈好的那位（建单冻结 + 接单，在同一个写事务里）。
 function assign(ctx,q,w){
  const {s,t,uid}=ctx
  valid(w&&w.uid!==uid&&student(w.role)&&!desk.blocked(w.uid)&&school(w.uid)===school(uid),'对方暂时不能接单')
  const id=publish(ctx,{...q,direct:true})
  const o=s.orders[id]
  valid(run('UPDATE campus SET winner=?,wsid=?,wr=? WHERE id=? AND winner IS NULL',w.uid,w.sid,w.role,id-high).changes===1,'订单有更新，请刷新')
  o.runner=nick(w.uid)
  move(s,o,'take',o.b,t)
  if(w.sid!==ctx.sid){const other=load(w.sid);other.rev++;persist(w.sid,other)}
  return id
 }
 function incoming(o,r){
  const rename=k=>k===o.a?o.b:k===o.b?r.wr:k
  const item={...o,a:o.b,b:r.wr}
  if(o.by)item.by=rename(o.by)
  if(o.thread)item.thread=o.thread.map(e=>({...e,u:rename(e.u)}))
  return {item,rename}
 }
 const load=sid=>JSON.parse(get('SELECT data FROM space WHERE id=?',sid).data)
 function change({sid,uid,role,s,t},q){
  valid(Number.isSafeInteger(q.id)&&q.id>high,'单号无效')
  const r=get('SELECT * FROM campus WHERE id=?',q.id-high)
  valid(r&&r.school===school(uid),'找不到这笔互助单')
  const grab=q.type==='grab',sender=r.uid===uid&&sid===r.sid&&role===r.ar
  const winner=r.winner===uid&&sid===r.wsid&&role===r.wr
  const arbiter=sid===r.sid&&role==='m'
  valid(grab||sender||winner||arbiter,'找不到这笔互助单')
  const source=r.sid===sid?s:load(r.sid),o=source.orders[q.id]
  valid(o?.campus&&o.a===r.ar,'找不到这笔互助单')
  if(grab){
   valid(student(role)&&q.consent===true,'请确认抢单授权')
   valid(uid!==r.uid,'不能抢自己的单')
   valid(!get("SELECT 1 FROM member WHERE uid=? AND sid=? AND role='m'",uid,r.sid),'调解员不能抢本空间的单')
   valid(!desk.blocked(r.uid)&&o.state==='wait'&&t<r.due&&!r.winner,'已被抢走或已过期，请刷新')
   valid(!hooks.visible||hooks.visible(r.uid,uid,o,t),'派单人设了接单条件，这单不能接')
   const meters=o.gps?geo.metric(o,uid,t):dist(active(uid,t)?.site,places.get(r.pick))
   valid(t>=r.nearUntil||(meters!==null&&meters<=300),'附近同学优先，请稍后刷新')
   valid(run('UPDATE campus SET winner=?,wsid=?,wr=? WHERE id=? AND winner IS NULL AND due>?',uid,sid,role,r.id,t).changes===1,'已被抢走，请刷新')
   o.runner=nick(uid)
   move(source,o,'take',o.b,t)
   geo.remove(o.id)
   if(s!==source)s.rev++
  }else{
   if(q.type==='advance'){
    valid(sender&&!r.winner,'订单有更新，请刷新')
    doAction(source,role,q,t)
    if(o.state==='back')geo.remove(o.id)
    valid(run('UPDATE campus SET due=? WHERE id=? AND winner IS NULL',o.due,r.id).changes===1,'订单有更新，请刷新')
    return o.id
   }
   if(q.type==='ask'){
    valid(sender||winner,'请切换到同学身份')
    users[o.b]=winner?nick(r.uid):o.runner||'全校同学'
    try{chatReply(s,role,winner?incoming(o,r).item:o,q,t)}finally{delete users[o.b]}
    return o.id
   }
   valid(['message','send','pay','dispute','refund','release'].includes(q.type)&&r.winner,'请等待同学抢单')
   valid(!arbiter||o.reason,'请等待调解申请')
   settle(r,source,s,sid,winner?o.b:role,q,t)
  }
  if(source!==s)persist(r.sid,source)
  return o.id
 }
 // 在发单空间执行一步，再把放款记入接单人空间；调解工作台裁决也走这里，保证只入账一次。
 function settle(r,source,s,sid,actor,q,t){
  const o=source.orders[r.id+high]
  doAction(source,actor,q,t)
  const receiver=r.wsid===sid?s:r.wsid===r.sid?source:load(r.wsid)
  if(q.type==='pay'||q.type==='release'){
   const w=receiver.wallet[r.wr]
   valid(o.state==='paid'&&w&&!receiver.events.some(e=>e.kind==='campusIncome'&&e.id===o.id),'账本有更新，请刷新')
   w.cash+=o.n
   receiver.events.push({id:o.id,seq:receiver.events.length+1,t,kind:'campusIncome',to:r.wr,n:o.n,bc:w.cash,bh:w.hold})
  }
  if(receiver!==source)receiver.rev++
  if(receiver!==s&&receiver!==source)persist(r.wsid,receiver)
 }
 function project({sid,uid,role,s},view,names){
  for(const o of Object.values(view.orders))if(o.campus)names[o.b]=o.runner||(o.state==='back'?'无人接单':'全校待抢')
  if(!student(role))return
  const cache=new Map(),receipts=new Map(s.events.filter(e=>e.kind==='campusIncome').map(e=>[e.id,e]))
  for(const r of all('SELECT * FROM campus WHERE wsid=? AND winner=? AND wr=?',sid,uid,role)){
   if(!cache.has(r.sid)){
    const data=sid===r.sid?s:load(r.sid)
    cache.set(r.sid,{data,audit:auditAll(data)})
   }
   const {data,audit}=cache.get(r.sid),id=r.id+high,o=data.orders[id]
   valid(o?.campus&&o.a===r.ar,'订单待核对')
   const {item,rename}=incoming(o,r)
   names[o.b]=nick(r.uid)
   view.orders[id]=item
   view.audit.per[id]=audit.per[id]
   const credit=receipts.get(id)
   if(!audit.ok||(o.state==='paid'?credit?.n!==o.n||credit.to!==role:!!credit))view.audit.ok=false
   for(const e of data.events){
    if(e.id!==id||e.kind==='campusIncome')continue
    const income=e.kind==='pay'||e.kind==='release'
    view.events.push({id,t:e.t,kind:e.kind,label:e.label,n:e.n,note:e.note,seq:income?credit?.seq:e.seq,from:rename(e.from),to:rename(e.to),who:rename(e.who),cash:income?credit?.bc:null,hold:income?credit?.bh:null})
   }
  }
  view.events.sort((a,b)=>a.t-b.t||a.seq-b.seq)
 }
 return {ttOffset:high,market,publish,change,project,geo,alerts,settle,assign,hooks,where:(uid,t)=>active(uid,t)?.site.name||''}
}

