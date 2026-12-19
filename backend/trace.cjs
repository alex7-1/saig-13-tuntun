'use strict'
// 提醒送达记录和订单全链路（后台用）。
// 每条提醒按订单记四步：排队、已发出、手机已收到、已点开。
// 不保存推送地址、推送密钥或安卓连接密钥；网页回执只用一次性随机码的摘要。
const crypto=require('node:crypto')
const digest=v=>crypto.createHash('sha256').update(v).digest('hex')
const high=1000000
const keepDays=30
module.exports=({db,get,all,run,desk,valid,allowRate})=>{
 db.exec('CREATE TABLE IF NOT EXISTS alert_trace(id INTEGER PRIMARY KEY AUTOINCREMENT,channel TEXT NOT NULL CHECK(channel IN (\'web\',\'android\')),job INTEGER NOT NULL,sid INTEGER NOT NULL,oid INTEGER NOT NULL,uid INTEGER NOT NULL,kind TEXT NOT NULL,queued INTEGER NOT NULL,plan INTEGER NOT NULL,until INTEGER NOT NULL,sent INTEGER,received INTEGER,opened INTEGER,tries INTEGER NOT NULL DEFAULT 0,result TEXT,token TEXT UNIQUE,UNIQUE(channel,job));'+
  'CREATE INDEX IF NOT EXISTS alert_trace_order ON alert_trace(sid,oid);CREATE INDEX IF NOT EXISTS alert_trace_time ON alert_trace(queued)')
 const now=()=>Date.now()
 // 和排队写在同一个事务里：排队成功才留记录。
 function queued(channel,job,{sid,oid,uid,kind,start,until}){
  if(!job)return
  run('INSERT OR IGNORE INTO alert_trace(channel,job,sid,oid,uid,kind,queued,plan,until) VALUES(?,?,?,?,?,?,?,?,?)',channel,job,sid,oid,uid,kind,now(),start,until)
 }
 // 网页提醒交给推送服务时生成一次性回执码，随提醒一起加密发给手机。
 function receiptCode(job){
  const code=crypto.randomBytes(16).toString('base64url')
  return run("UPDATE alert_trace SET token=? WHERE channel='web' AND job=?",digest(code),job).changes?code:''
 }
 const sent=(channel,job)=>run('UPDATE alert_trace SET sent=coalesce(sent,?),result=NULL WHERE channel=? AND job=?',now(),channel,job)
 const retry=(channel,job)=>run('UPDATE alert_trace SET tries=tries+1 WHERE channel=? AND job=?',channel,job)
 const failed=(channel,job,why)=>run('UPDATE alert_trace SET result=coalesce(result,?) WHERE channel=? AND job=? AND sent IS NULL',why,channel,job)
 const received=(channel,job)=>run('UPDATE alert_trace SET received=coalesce(received,?) WHERE channel=? AND job=?',now(),channel,job)
 // 手机上的提醒程序回报：got=收到，open=点开。只认回执码，不需要登录。
 function receipt(q,ip){
  allowRate('alertSeen'+ip,120)
  valid(typeof q.r==='string'&&/^[\w-]{22}$/.test(q.r)&&['got','open'].includes(q.step),'回执无效')
  const t=now(),h=digest(q.r)
  const row=get("SELECT id,queued FROM alert_trace WHERE channel='web' AND token=?",h)
  if(!row||row.queued<t-keepDays*86400000)return {ok:false}
  // 手机回执可能比推送服务的答复先到：收到了就一定已发出。
  run('UPDATE alert_trace SET sent=coalesce(sent,?),result=NULL,received=coalesce(received,?),opened=CASE WHEN ? THEN coalesce(opened,?) ELSE opened END WHERE id=?',t,t,q.step==='open'?1:0,t,row.id)
  return {ok:true}
 }
 setInterval(()=>{try{run('DELETE FROM alert_trace WHERE queued<?',now()-keepDays*86400000)}catch{}},3600000).unref()

 // ---------- 订单全链路 ----------
 const nick=uid=>uid?get('SELECT nick FROM user WHERE id=?',uid)?.nick||'已删除账号':''
 const load=sid=>{const r=get('SELECT data FROM space WHERE id=?',sid);return r?JSON.parse(r.data):null}
 const roleUid=(sid,role)=>get('SELECT uid FROM member WHERE sid=? AND role=?',sid,role)?.uid
 function alertRows(sid,oid){
  return all('SELECT t.channel,t.uid,t.kind,t.queued,t.plan,t.until,t.sent,t.received,t.opened,t.tries,t.result,u.nick FROM alert_trace t LEFT JOIN user u ON u.id=t.uid WHERE t.sid=? AND t.oid=? ORDER BY t.plan,t.id',sid,oid).map(describe)
 }
 function describe(r){
   let state
   if(r.opened)state='已点开'
   else if(r.received)state='手机已收到'
   else if(r.sent)state='已发出'
   else if(r.result)state='没发出'
   else if(r.until<=now())state='没发出'
   else state='排队中'
   const why=r.result||(!r.sent&&r.until<=now()?(r.channel==='android'?'到期前安卓工具没来取（可能没开或断网）':'到期前没发出'):'')
   return {channel:r.channel==='web'?'网页提醒':'安卓工具',who:r.nick||'已删除账号',uid:r.uid,kind:{near:'附近优先',open:'全校',invite:'指定接单'}[r.kind]||r.kind,queued:r.queued,plan:r.plan,sent:r.sent,received:r.received,opened:r.opened,tries:r.tries,state,why,
    openKnown:r.channel==='web'}
 }
 function order(q){
  valid(Number.isSafeInteger(q.id)&&q.id>0,'请填写订单号')
  let sid,o,winner=null,wsid=null,wr=null,source
  if(q.id>high){
   const c=get('SELECT * FROM campus WHERE id=?',q.id-high)
   valid(c,'找不到这个订单号')
   sid=c.sid;source=load(sid);o=source?.orders[q.id]
   winner=c.winner;wsid=c.wsid;wr=c.wr
  }else{
   valid(Number.isSafeInteger(q.sid)&&q.sid>0,'指定同伴的单请同时选空间号')
   sid=q.sid;source=load(sid);o=source?.orders[q.id]
  }
  valid(o,'找不到这个订单号')
  const sender=roleUid(sid,o.a)
  const runner=o.campus?winner:roleUid(sid,o.b)
  const mediator=roleUid(sid,'m')
  const label=role=>role==='system'?'系统':role===o.a?nick(sender):role===o.b?(o.campus?(winner?nick(winner):'接单人'):nick(runner)):role==='m'?(mediator?nick(mediator):'调解员'):role
  const point=n=>n/100
  const ledger=source.events.filter(e=>e.id===o.id).map(e=>({t:e.t,what:e.label,who:label(e.who),n:point(e.n),from:e.from==='hold'?'冻结':e.from?label(e.from):'',to:e.to==='hold'?'冻结':e.to?label(e.to):'',note:e.note||'',space:sid,senderCash:point(e.ac),senderHold:point(e.ah)}))
  let income=null
  if(o.campus&&wsid){
   const box=wsid===sid?source:load(wsid)
   const e=box?.events.find(x=>x.kind==='campusIncome'&&x.id===o.id)
   if(e){income={t:e.t,n:point(e.n),to:nick(winner),space:wsid,balance:point(e.bc)};ledger.push({t:e.t,what:'接单人入账',who:'系统',n:point(e.n),from:'冻结',to:nick(winner),note:'',space:wsid,runnerCash:point(e.bc)})}
  }
  ledger.sort((a,b)=>a.t-b.t)
  // 对账：冻结一次；放款则接单人入账一次且金额一致；退回则退给派单人；进行中仍在冻结。
  const freeze=ledger.filter(e=>e.to==='冻结').reduce((v,e)=>v+e.n,0)
  const out=ledger.filter(e=>e.from==='冻结'&&e.what!=='接单人入账').reduce((v,e)=>v+e.n,0)
  let check='相符',notes=[]
  if(freeze!==point(o.n)){check='不符';notes.push('冻结金额和订单积分不一致')}
  if(o.state==='paid'){
   if(out!==point(o.n)){check='不符';notes.push('放款金额不一致')}
   if(o.campus&&(!income||income.n!==point(o.n))){check='不符';notes.push('接单人没有对应入账')}
  }else if(o.state==='back'){
   if(out!==point(o.n)){check='不符';notes.push('退回金额不一致')}
   if(income){check='不符';notes.push('已退回却有入账')}
  }else if(out){check='不符';notes.push('还没结束却已有出账')}
  const ev=k=>ledger.find(e=>e.what===k)
  const took=source.events.find(e=>e.id===o.id&&e.kind==='take')
  const done=source.events.find(e=>e.id===o.id&&['pay','timeout','refund','release'].includes(e.kind))
  const alerts=alertRows(sid,o.id)
  return {
   id:o.id,sid,campus:!!o.campus,cat:o.cat,title:o.title,n:point(o.n),state:o.state,
   pick:o.pick||'',dest:o.dest||'',byTime:o.byTime||'',at:o.at,due:o.due,nearUntil:o.nearUntil||0,
   sender:{uid:sender,nick:nick(sender)},runner:runner?{uid:runner,nick:nick(runner),space:wsid||sid}:null,
   mediator:mediator?{uid:mediator,nick:nick(mediator)}:null,reason:o.reason||'',
   steps:{
    publish:ev('下单冻结')?.t||o.at,
    take:took?.t||null,
    send:source.events.find(e=>e.id===o.id&&e.kind==='send')?.t||null,
    dispute:source.events.find(e=>e.id===o.id&&e.kind==='dispute')?.t||null,
    end:done?{t:done.t,kind:done.kind,label:done.label}:null
   },
   alerts,alertSummary:{queued:alerts.length,sent:alerts.filter(a=>a.sent).length,received:alerts.filter(a=>a.received).length,opened:alerts.filter(a=>a.opened).length},
   ledger,check,notes,at:now()
  }
 }
 // 今日总览：今天（北京时间）的单量、待接、超时退回、争议、提醒送达，和“现在要处理”清单。只读。
 const dayStart=t=>{const d=new Date(t+28800000);d.setUTCHours(0,0,0,0);return d.getTime()-28800000}
 const mins=ms=>Math.max(0,Math.round(ms/60000))
 function today(){
  const t=now(),start=dayStart(t),hours=Array(24).fill(0),seen=new Set(),todo=[]
  const k={orders:0,paid:0,waiting:0,back:0,dispute:0,hold:0,paidPts:0,backPts:0}
  for(const row of all('SELECT id,data FROM space')){
   let s;try{s=JSON.parse(row.data)}catch{continue}
   for(const o of Object.values(s.orders||{})){
    const key=o.campus?'c'+o.id:row.id+'/'+o.id
    if(seen.has(key)||(o.campus&&!s.events?.some(e=>e.id===o.id&&e.kind==='create')))continue
    seen.add(key)
    const num=o.campus?'TT'+o.id:'空间 '+row.id+' · TT'+o.id,ref=o.campus?{id:o.id}:{sid:row.id,id:o.id}
    if(o.at>=start){k.orders++;hours[new Date(o.at+28800000).getUTCHours()]++}
    if(!['paid','back'].includes(o.state))k.hold+=o.n
    if(o.state==='wait'){
     k.waiting++
     if(o.due&&o.due>t&&o.due-t<=10*60000)todo.push({kind:'待接',rank:3,at:o.at,ref,text:num+' 已等 '+mins(t-o.at)+' 分钟，还有 '+mins(o.due-t)+' 分钟到期'})
    }
    if(o.state==='review'){
     k.dispute++
     const since=s.events?.find(e=>e.id===o.id&&e.kind==='dispute')?.t||o.last||o.at
     todo.push({kind:'争议',rank:0,at:since,ref,text:num+' 已等 '+mins(t-since)+' 分钟'+(o.reason?'：'+String(o.reason).slice(0,40):'')})
    }
   }
   for(const e of s.events||[]){
    if(e.t<start)continue
    if(['pay','release'].includes(e.kind)){k.paid++;k.paidPts+=e.n}
    if(['timeout','refund'].includes(e.kind)){k.back++;k.backPts+=e.n}
   }
  }
  const a=get('SELECT count(*) queued,count(sent) sent,count(received) received,count(opened) opened FROM alert_trace WHERE queued>=?',start)
  const lost=all('SELECT t.uid,u.nick,t.channel,count(*) n FROM alert_trace t LEFT JOIN user u ON u.id=t.uid WHERE t.queued>=? AND t.sent IS NULL AND (t.result IS NOT NULL OR t.until<=?) GROUP BY t.uid,t.channel ORDER BY n DESC',start,t)
  if(lost.length)todo.push({kind:'提醒',rank:1,at:0,lost:lost.map(r=>({nick:r.nick||'已删除账号',channel:r.channel==='web'?'网页提醒':'安卓工具',n:r.n})),text:lost.length+' 台手机今天有提醒没发出去（订阅失效或安卓工具没开）'})
  const fb=get("SELECT count(*) n FROM tickets WHERE status IN ('待处理','处理中')")?.n||0
  if(fb)todo.push({kind:'反馈',rank:2,at:0,text:fb+' 条反馈待回复'})
  todo.sort((x,y)=>x.rank-y.rank||x.at-y.at)
  const p=v=>v/100
  return {at:t,start,orders:k.orders,paid:k.paid,waiting:k.waiting,back:k.back,dispute:k.dispute,points:{hold:p(k.hold),paid:p(k.paidPts),back:p(k.backPts)},alerts:a,hours,todo:todo.slice(0,20)}
 }
 // 积分账本：所有空间的积分流水，按天数、昵称或单号筛。只读；导出由 server.cjs 记进操作日志。
 function ledger(q){
  const days=[1,7,30].includes(q.days)?q.days:7,from=dayStart(now())-(days-1)*86400000
  const find=String(q.find||'').trim().slice(0,20),num=find.match(/^(?:TT)?(\d+)$/i)?.[1]
  const max=q.all===true?5000:200,rows=[],names=new Map()
  const party=(sid,role,id)=>{
   if(!role)return ''
   if(role==='hold')return '冻结'
   if(role==='system')return '系统'
   const key=sid+'/'+role+'/'+(String(role).startsWith('x')?id:'')
   if(!names.has(key)){
    const uid=String(role).startsWith('x')?get('SELECT winner FROM campus WHERE id=?',id-high)?.winner:roleUid(sid,role)
    names.set(key,uid?nick(uid):String(role).startsWith('x')?'接单人':role)
   }
   return names.get(key)
  }
  for(const row of all('SELECT id,data FROM space')){
   let s;try{s=JSON.parse(row.data)}catch{continue}
   for(const e of s.events||[]){
    if(!(e.t>=from)||!Number.isSafeInteger(e.id))continue
    if(num&&String(e.id)!==num)continue
    const who=party(row.id,e.who,e.id)||'系统',out=party(row.id,e.from,e.id),into=party(row.id,e.to,e.id)
    if(find&&!num&&![who,out,into].some(v=>v.includes(find)))continue
    rows.push({t:e.t,sid:row.id,id:e.id,campus:e.id>high,what:e.kind==='campusIncome'?'接单人入账':e.label||e.kind,who,n:(e.n||0)/100,from:out,to:into,note:e.note||''})
   }
  }
  rows.sort((a,b)=>b.t-a.t||b.id-a.id)
  return {days,find,total:rows.length,rows:rows.slice(0,max),at:now()}
 }
 // 某个人最近 20 条提醒送达记录（反馈说“没收到提醒”时看）。
 function userAlerts(q){
  valid(Number.isSafeInteger(q.uid)&&q.uid>0,'请选择用户')
  const rows=all('SELECT t.channel,t.uid,t.kind,t.sid,t.oid,t.queued,t.plan,t.until,t.sent,t.received,t.opened,t.tries,t.result,u.nick FROM alert_trace t LEFT JOIN user u ON u.id=t.uid WHERE t.uid=? ORDER BY t.queued DESC LIMIT 20',q.uid)
  return {nick:nick(q.uid),rows:rows.map(r=>({...describe(r),sid:r.sid,oid:r.oid}))}
 }
 return {queued,receiptCode,sent,retry,failed,received,receipt,order,today,ledger,userAlerts}
}
