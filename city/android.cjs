'use strict'
const crypto=require('node:crypto')
const digest=v=>crypto.createHash('sha256').update(v).digest('hex')
const alphabet='23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
// A phone receives only a notification capability. It never gets a web session or order data.
module.exports=({db,get,run,all,desk,valid,allowRate,allowed,trace})=>{
 db.exec(
  'CREATE TABLE IF NOT EXISTS android_pair(code TEXT PRIMARY KEY,sess TEXT UNIQUE NOT NULL REFERENCES session(id) ON DELETE CASCADE,uid INTEGER NOT NULL REFERENCES user(id) ON DELETE CASCADE,until INTEGER NOT NULL);'+
  'CREATE TABLE IF NOT EXISTS android_device(id INTEGER PRIMARY KEY AUTOINCREMENT,sess TEXT UNIQUE NOT NULL REFERENCES session(id) ON DELETE CASCADE,uid INTEGER NOT NULL REFERENCES user(id) ON DELETE CASCADE,secret TEXT UNIQUE NOT NULL,seen INTEGER NOT NULL,active INTEGER NOT NULL DEFAULT 0);'+
  'CREATE TABLE IF NOT EXISTS android_job(id INTEGER PRIMARY KEY AUTOINCREMENT,device INTEGER NOT NULL REFERENCES android_device(id) ON DELETE CASCADE,sid INTEGER REFERENCES space(id) ON DELETE CASCADE,oid INTEGER,kind TEXT NOT NULL,start INTEGER NOT NULL,until INTEGER NOT NULL,UNIQUE(device,sid,oid));'+
  'CREATE INDEX IF NOT EXISTS android_due ON android_job(start,device);CREATE INDEX IF NOT EXISTS android_owner ON android_device(uid)')
 const waiters=new Map()
 function txn(fn){
  db.exec('BEGIN IMMEDIATE')
  try{const v=fn();db.exec('COMMIT');return v}catch(e){db.exec('ROLLBACK');throw e}
 }
 const ready=(d,t)=>!!d&&!!d.active&&d.seen>=t-55000
 function test(id,t){
  allowRate('androidTest'+id,4)
  run("INSERT INTO android_job(device,kind,start,until) VALUES(?,'test',?,?)",id,t,t+30000)
 }
 function manage(uid,sess,q){
  const t=Date.now(),read=()=>get('SELECT id,active,seen FROM android_device WHERE sess=? AND uid=?',sess,uid)
  const d=read()
  if(q.command==='androidPair'){
   valid(q.consent===true,'请先确认连接')
   allowRate('androidPair'+uid,6)
   const code=Array.from({length:10},()=>alphabet[crypto.randomInt(alphabet.length)]).join('')
   const until=t+180000
   txn(()=>{
    run('DELETE FROM android_pair WHERE sess=? OR until<=?',sess,t)
    run('INSERT INTO android_pair VALUES(?,?,?,?)',digest(code),sess,uid,until)
   })
   return {code,until}
  }
  if(q.command==='androidDrop'){
   txn(()=>{run('DELETE FROM android_pair WHERE sess=?',sess);run('DELETE FROM android_device WHERE sess=?',sess)})
   if(d)waiters.get(d.id)?.()
  }else if(q.command==='androidTest'){
   valid(ready(d,t),'请先打开安卓工具，开启接单')
   test(d.id,t)
  }else valid(q.command==='androidState','无效操作')
  const phone=read()
  return {paired:!!phone,receiving:ready(phone,t)}
 }
 function exchange(code,ip){
  allowRate('androidExchange'+ip,15)
  valid(typeof code==='string'&&/^[A-Z2-9]{10}$/.test(code),'连接码无效或过期')
  const t=Date.now(),hash=digest(code),secret=crypto.randomBytes(32).toString('base64url')
  return txn(()=>{
   const r=get('SELECT p.uid,p.sess FROM android_pair p JOIN session s ON p.sess=s.id AND p.uid=s.uid WHERE p.code=? AND p.until>? AND s.expires>?',hash,t,t)
   valid(r&&!desk.operator(r.uid)&&!desk.blocked(r.uid)&&!get('SELECT 1 FROM liveguest WHERE uid=?',r.uid),'连接码无效或过期')
   valid(run('DELETE FROM android_pair WHERE code=?',hash).changes===1,'连接码已使用')
   run('DELETE FROM android_device WHERE sess=?',r.sess)
   valid(get('SELECT count(*) n FROM android_device WHERE uid=?',r.uid).n<6,'请先解除旧设备')
   run('INSERT INTO android_device(sess,uid,secret,seen) VALUES(?,?,?,?)',r.sess,r.uid,digest(secret),t)
   return {secret}
  })
 }
 function read(hash){
  const d=get('SELECT d.id,d.uid,d.active,s.expires FROM android_device d JOIN session s ON s.id=d.sess AND s.uid=d.uid WHERE d.secret=? AND s.expires>?',hash,Date.now())
  if(d&&!desk.operator(d.uid)&&!desk.blocked(d.uid))return d
 }
 function check(hash){
  const d=read(hash),t=Date.now()
  if(!d)return {revoked:true}
  if(!d.active)return {paused:true}
  const notices=[]
  for(const row of all('SELECT id,sid,oid,kind,until FROM android_job WHERE device=? AND start<=? ORDER BY id LIMIT 24',d.id,t)){
   if(row.until<=t||(row.kind!=='test'&&!allowed({...row,uid:d.uid,expires:d.expires},t))){
    trace?.failed('android',row.id,row.until<=t?'到期前安卓工具没来取':'安卓工具来取时订单已不在大厅')
    run('DELETE FROM android_job WHERE id=? AND device=?',row.id,d.id);continue
   }
   trace?.sent('android',row.id)
   const item={id:row.id,type:row.kind}
   if(row.kind==='invite')item.room=row.sid
   notices.push(item)
  }
  return notices.length?{notices}:null
 }
 function listen(d,hash,res){
  waiters.get(d.id)?.()
  const initial=check(hash)
  if(initial||res.destroyed)return initial||{}
  return new Promise(resolve=>{
   function finish(){
    if(waiters.get(d.id)!==finish)return
    waiters.delete(d.id);clearTimeout(timer);res.off('close',finish)
    try{resolve(res.destroyed?{}:check(hash)||{notices:[]})}catch{resolve({retry:true})}
   }
   const timer=setTimeout(finish,24000)
   waiters.set(d.id,finish)
   res.once('close',finish)
  })
 }
 function receive(q,ip,res){
  valid(q&&typeof q==='object','请求无效')
  if(q.command==='pair')return exchange(q.code,ip)
  valid(typeof q.secret==='string'&&/^[\w-]{43}$/.test(q.secret),'设备未连接')
  const hash=digest(q.secret),d=read(hash)
  if(!d){allowRate('revokedPhone'+ip,90);return {revoked:true}}
  allowRate('androidRead'+d.id,180)
  const t=Date.now()
  if(q.command==='unlink'||q.command==='pause'){
   if(q.command==='unlink')run('DELETE FROM android_device WHERE id=?',d.id)
   else txn(()=>{
    run('UPDATE android_device SET active=0 WHERE id=?',d.id)
    if(trace)for(const j of all('SELECT id FROM android_job WHERE device=?',d.id))trace.failed('android',j.id,'安卓工具已暂停接单')
    run('DELETE FROM android_job WHERE device=?',d.id)
   })
   waiters.get(d.id)?.()
   return {paused:true}
  }
  if(q.command==='test'){valid(d.active,'请先开启接单');test(d.id,t);return {ok:true}}
  valid(q.command==='listen'||q.command==='start','指令无效')
  if(q.command==='start'){
   run('UPDATE android_device SET active=1,seen=? WHERE id=?',t,d.id)
   return {ok:true}
  }
  if(!d.active)return {paused:true}
  // 安卓工具弹出提醒后，下一次连线把编号带回来：记为“手机已收到”。
  if(Array.isArray(q.ack)&&q.ack.length<=24)for(const id of q.ack)if(Number.isSafeInteger(id)&&run('DELETE FROM android_job WHERE id=? AND device=?',id,d.id).changes)trace?.received('android',id)
  run('UPDATE android_device SET seen=? WHERE id=?',t,d.id)
  return listen(d,hash,res)
 }
 function tick(){
  const t=Date.now()
  if(!waiters.size)return
  for(const row of all('SELECT DISTINCT device FROM android_job WHERE start<=?',t))waiters.get(row.device)?.()
 }
 setInterval(()=>{
  const t=Date.now()
  try{
   run('DELETE FROM android_pair WHERE until<=?',t)
   if(trace)for(const j of all('SELECT id FROM android_job WHERE until<=?',t))trace.failed('android',j.id,'到期前安卓工具没来取（可能没开或断网）')
   run('DELETE FROM android_job WHERE until<=?',t)
   for(const [id,finish] of waiters)if(!get('SELECT 1 FROM android_device d JOIN session s ON d.sess=s.id WHERE d.id=? AND s.expires>? AND d.active=1',id,t))finish()
  }catch{}
 },5000).unref()
 return {manage,receive,tick}
}

