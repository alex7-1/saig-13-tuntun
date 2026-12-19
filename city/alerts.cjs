'use strict'
const push=require('web-push')
const crypto=require('node:crypto')
// Endpoint and keys are capability secrets. Never include them in page responses or logs.
function checkedSubscription(raw,valid){
 const u=URL.parse(typeof raw?.endpoint==='string'?raw.endpoint:'')
 const host=u?.hostname||''
 const known=['web.push.apple.com','fcm.googleapis.com','updates.push.services.mozilla.com'].includes(host)||
  /^(?:[a-z0-9-]+\.)+(?:push\.apple\.com|notify\.windows\.com|push\.services\.mozilla\.com)$/.test(host)
 valid(u&&known&&u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&!u.hash&&u.pathname.length>=5&&raw.endpoint.length<=1800,'请用支持网页通知的手机浏览器')
 const {auth,p256dh}=raw.keys||{}
 valid(typeof auth==='string'&&typeof p256dh==='string'&&/^[\w-]{22}$/.test(auth)&&/^[\w-]{87}$/.test(p256dh),'请重新订阅提醒')
 try{crypto.ECDH.convertKey(Buffer.from(p256dh,'base64url'),'prime256v1')}catch{throw Error('请重新订阅提醒')}
 return {endpoint:u.href,keys:{auth,p256dh}}
}
module.exports=({db,get,all,run,desk,valid,school,allowRate,deliver=push.sendNotification.bind(push)})=>{
 db.exec('CREATE TABLE IF NOT EXISTS notification_key(id INTEGER PRIMARY KEY CHECK(id=1),pub TEXT NOT NULL,priv TEXT NOT NULL);'+
 'CREATE TABLE IF NOT EXISTS notification_device(id INTEGER PRIMARY KEY AUTOINCREMENT,uid INTEGER NOT NULL REFERENCES user(id) ON DELETE CASCADE,sess TEXT NOT NULL UNIQUE REFERENCES session(id) ON DELETE CASCADE,endpoint TEXT UNIQUE NOT NULL,keys TEXT NOT NULL,added INTEGER NOT NULL);'+
 'CREATE TABLE IF NOT EXISTS notification_job(id INTEGER PRIMARY KEY AUTOINCREMENT,device INTEGER NOT NULL REFERENCES notification_device(id) ON DELETE CASCADE,sid INTEGER NOT NULL REFERENCES space(id) ON DELETE CASCADE,oid INTEGER NOT NULL,kind TEXT NOT NULL,start INTEGER NOT NULL,until INTEGER NOT NULL,tries INTEGER NOT NULL DEFAULT 0,UNIQUE(device,sid,oid));'+
 'CREATE INDEX IF NOT EXISTS pending_notification ON notification_job(start);CREATE INDEX IF NOT EXISTS device_owner ON notification_device(uid)')
 if(!get('SELECT id FROM notification_key WHERE id=1')){
  const key=push.generateVAPIDKeys()
  run('INSERT OR IGNORE INTO notification_key VALUES(1,?,?)',key.publicKey,key.privateKey)
 }
 const key=get('SELECT pub,priv FROM notification_key WHERE id=1')
 const vapidDetails={subject:'https://js-sfhy.com/saig/13/mobile/',publicKey:key.pub,privateKey:key.priv}
 const send=(d,message,ttl)=>deliver({endpoint:d.endpoint,keys:JSON.parse(d.keys)},JSON.stringify(message),{vapidDetails,TTL:ttl,urgency:'high',timeout:6000,contentEncoding:'aes128gcm'})
 const invalid=e=>[404,410].includes(e.statusCode)
 const drop=d=>run('DELETE FROM notification_device WHERE id=?',d.id)
 const trace=require('./trace.cjs')({db,get,all,run,desk,valid,allowRate})
 const android=require('./android.cjs')({db,get,run,all,desk,valid,allowRate,allowed,trace})
 async function device(uid,session,q){
  const action=q.command
  allowRate('device'+uid,45)
  if(typeof action==='string'&&action.startsWith('android'))return android.manage(uid,session,q)
  const current=()=>get('SELECT * FROM notification_device WHERE sess=? AND uid=?',session,uid)
  if(action==='enable'){
   valid(q.consent===true,'请确认开启通知')
   const sub=checkedSubscription(q.subscription,valid)
   db.exec('BEGIN IMMEDIATE')
   try{
    run('DELETE FROM notification_device WHERE sess=? OR endpoint=?',session,sub.endpoint)
    valid(get('SELECT count(*) n FROM notification_device WHERE uid=?',uid).n<8,'请先关闭其他设备的提醒')
    run('INSERT INTO notification_device(uid,sess,endpoint,keys,added) VALUES(?,?,?,?,?)',uid,session,sub.endpoint,JSON.stringify(sub.keys),Date.now())
    db.exec('COMMIT')
   }catch(e){db.exec('ROLLBACK');throw e}
  }else if(action==='disable'){
   run('DELETE FROM notification_device WHERE sess=? AND uid=?',session,uid)
  }else if(action==='test'){
   allowRate('notifyTest'+uid,3)
   const d=current()
   valid(d,'请先开启新单提醒')
   try{await send(d,{type:'test'},60)}
   catch(e){if(invalid(e)){drop(d);throw Error('订阅已失效，请重新开启')}throw Error('手机推送通道暂不可用，请稍后重试')}
   return {accepted:true}
  }else valid(action==='status','无效操作')
  const d=current()
  return {publicKey:key.pub,enabled:!!d,binding:d?crypto.createHash('sha256').update(d.endpoint).digest('hex'):''}
 }
 // Called in the same SQLite transaction as creation. No delivery happens before commit.
 function queue({sid,uid,t},o,priority){
  const group=school(uid)
  const devices="(SELECT id,uid,sess,0 native FROM notification_device UNION ALL SELECT id,uid,sess,1 native FROM android_device WHERE active=1)"
  const rows=o.campus?all("SELECT d.id,d.uid,d.native FROM "+devices+" d JOIN session ss ON ss.id=d.sess AND ss.uid=d.uid LEFT JOIN campus_group g ON g.uid=d.uid WHERE d.uid!=? AND ss.expires>? AND coalesce(g.school,'school')=? AND NOT EXISTS(SELECT 1 FROM member WHERE uid=d.uid AND sid=? AND role='m') AND EXISTS(SELECT 1 FROM member WHERE uid=d.uid AND role IN ('a','b','c','d'))",uid,t,group,sid):
    all('SELECT d.id,d.uid,d.native FROM '+devices+' d JOIN member m ON m.uid=d.uid JOIN session ss ON ss.id=d.sess WHERE m.sid=? AND m.role=? AND ss.expires>?',sid,o.b,t)
  for(const d of rows){
   if(d.uid===uid||desk.blocked(d.uid)||desk.operator(d.uid))continue
   const nearby=o.campus&&o.nearUntil>t&&priority.has(d.uid)
   const start=o.campus&&!nearby?Math.max(t,o.nearUntil):t
   const kind=!o.campus?'invite':nearby?'near':'open',until=Math.min(o.due,start+90000)
   const added=run('INSERT OR IGNORE INTO '+(d.native?'android_job':'notification_job')+'(device,sid,oid,kind,start,until) VALUES(?,?,?,?,?,?)',d.id,sid,o.id,kind,start,until)
   if(added.changes)trace.queued(d.native?'android':'web',Number(added.lastInsertRowid),{sid,oid:o.id,uid:d.uid,kind,start,until})
  }
 }
 function allowed(r,now){
  if(r.until<=now||r.expires<=now||desk.blocked(r.uid)||desk.operator(r.uid))return false
  const o=JSON.parse(get('SELECT json_extract(data,?) o FROM space WHERE id=?','$.orders."'+r.oid+'"',r.sid)?.o||'null')
  if(!o||o.state!=='wait'||o.due<=now)return false
  const owner=get('SELECT uid FROM member WHERE sid=? AND role=?',r.sid,o.a)?.uid
  if(!owner||owner===r.uid||desk.blocked(owner))return false
  if(!o.campus)return !!get('SELECT 1 FROM member WHERE uid=? AND sid=? AND role=?',r.uid,r.sid,o.b)
  return !!get('SELECT 1 FROM campus WHERE id=? AND sid=? AND school=? AND winner IS NULL AND due>?',o.id-1000000,r.sid,school(r.uid),now)&&!get("SELECT 1 FROM member WHERE uid=? AND sid=? AND role='m'",r.uid,r.sid)
 }
 const active=new Set()
 async function processJob(j){
  if(active.has(j))return
  active.add(j)
  try{
   const r=get('SELECT d.*,s.expires,q.sid,q.oid,q.kind,q.tries,q.until FROM notification_job q JOIN notification_device d ON d.id=q.device JOIN session s ON s.id=d.sess AND s.uid=d.uid WHERE q.id=?',j)
   const done=()=>run('DELETE FROM notification_job WHERE id=?',j)
   const now=Date.now()
   if(!r){trace.failed('web',j,'这台手机已关闭提醒或已退出登录');return done()}
   if(!allowed(r,now)){trace.failed('web',j,r.until<=now||r.expires<=now?'到期前没发出或登录已过期':'发送前订单已不在大厅（被接走、取消或到期）');return done()}
   const msg={type:r.kind}
   if(r.kind==='invite')msg.room=r.sid
   // 回执码让手机收到和点开时能回报，不含订单内容和身份。
   const code=trace.receiptCode(j)
   if(code)msg.r=code
   try{await send(r,msg,Math.max(1,Math.ceil((r.until-now)/1000)));trace.sent('web',j);done()}
   catch(e){
    if(invalid(e)){trace.failed('web',j,'手机订阅已失效，需要重新开启提醒');drop(r)}
    else if(r.tries>=2||e.statusCode&&e.statusCode<500&&e.statusCode!==429){trace.failed('web',j,'推送服务没接收（已重试 '+(r.tries+1)+' 次）');done()}
    else{trace.retry('web',j);run('UPDATE notification_job SET start=?,tries=tries+1 WHERE id=?',Date.now()+(r.tries?12000:2500),j)}
   }
  }finally{active.delete(j)}
 }
 function tick(){
  android.tick()
  if(active.size>=10)return
  for(const {id} of all('SELECT id FROM notification_job WHERE start<=? ORDER BY start,id LIMIT 20',Date.now())){
   if(active.size>=10)break
   processJob(id).catch(()=>{})
  }
 }
 setInterval(()=>{try{tick()}catch{}},500).unref()
 return {device,queue,android,trace}
}

