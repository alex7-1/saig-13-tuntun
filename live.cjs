'use strict';
const {randomBytes}=require('node:crypto');
const token=()=>randomBytes(32).toString('base64url');
const codeLife=5*60000,groupLife=4*3600000;
module.exports=function({db,run,get,all,hash,salt,txn,allowRate,valid,newDB,doAction,settleDue,auditAll}){
 db.exec('CREATE TABLE IF NOT EXISTS livepair(id INTEGER PRIMARY KEY AUTOINCREMENT,control TEXT UNIQUE NOT NULL,a TEXT UNIQUE,b TEXT UNIQUE,expires INTEGER NOT NULL,sid INTEGER UNIQUE,untilAt INTEGER,closed INTEGER DEFAULT 0);'+
 'CREATE TABLE IF NOT EXISTS liveguest(uid INTEGER PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE,gid INTEGER NOT NULL);'+
 'CREATE INDEX IF NOT EXISTS liveguestgid ON liveguest(gid);CREATE INDEX IF NOT EXISTS livetime ON livepair(expires)');
 const key=t=>{valid(typeof t==='string'&&/^[A-Za-z0-9_-]{43}$/.test(t),'请重新扫码');return hash(t)};
 const status=r=>r?{id:r.id,a:!r.a,b:!r.b,expires:r.expires,closed:!!r.closed}:null;
 const getPair=c=>get('SELECT * FROM livepair WHERE control=?',key(c));
 const guest=uid=>uid?get('SELECT gid FROM liveguest WHERE uid=?',uid)?.gid:null;
 function manage(q,ip){
  const now=Date.now();
  if(q.op==='liveStatus'){
   allowRate('board'+ip,420);
   valid(Array.isArray(q.controls)&&q.controls.length<=4,'最多显示四组');
   return {now,groups:q.controls.map(c=>status(getPair(c)))}
  }
  allowRate('newPair'+ip,90);allowRate('newPairTotal',480);
  return txn(()=>{
   const old=q.replace?getPair(q.replace):null;
   if(old&&!old.closed){
    if(old.sid&&old.untilAt>now&&(!!old.a!==!!old.b)&&!q.abandon){
     if(old.expires>now&&!q.renew)return {...status(old),now,hold:true};
     const role=old.a?'a':'b',fresh=token(),expires=Math.min(now+codeLife,old.untilAt);
     run('UPDATE livepair SET '+role+'=?,expires=? WHERE id=?',hash(fresh),expires,old.id);
     return {now,id:old.id,control:q.replace,expires,[role]:fresh}
    }
    run('UPDATE livepair SET closed=1,a=NULL,b=NULL,expires=? WHERE id=?',now,old.id)
   }
   valid(get('SELECT count(*) n FROM livepair WHERE expires>? AND closed=0',now).n<1500,'现场人数较多，请稍后再试');
   const a=token(),b=token(),control=token(),expires=now+codeLife;
   const id=Number(run('INSERT INTO livepair(control,a,b,expires) VALUES(?,?,?,?)',hash(control),hash(a),hash(b),expires).lastInsertRowid);
   return {now,id,control,a,b,expires}
  })
 }
 function opening(now){
  const s=newDB();
  for(const [i,[title,cat,value,minutes,end]] of [
   ['帮忙打印班级海报','打印',6,4300,'paid'],['取三本摄影画册','借还书',8,3270,'paid'],['代取一个小包裹','取快递',3,2580,'timeout'],
   ['帮带一份番茄鸡蛋饭','带餐',7.5,2250,'paid'],['取两份报名表','打印',4,1520,'paid'],['帮还一本设计年鉴','借还书',5,1470,'paid'],
   ['帮领两袋社团物料','其他',10,12,'sent'],['帮取图书馆预约书','借还书',12,2,'wait']
  ].entries()){
   const t=now-minutes*60000,id=doAction(s,'a',{type:'new',title,cat,value,b:'b',ttl:end==='wait'?21600:900,desc:(i===6?'请核对是否收齐两袋。':i===7?'一楼公共服务台交接。':'校园互助记录。')+'（虚拟示例）'},t);
   if(end==='timeout')settleDue(s,t+901000);
   else if(end!=='wait'){
    doAction(s,'b',{type:'take',id},t+45000);doAction(s,'b',{type:'send',id},t+230000);
    if(end==='paid')doAction(s,'a',{type:'pay',id},t+300000)
   }
  }
  valid(auditAll(s).ok,'无法建立体验账本');return s
 }
 function create(r,now,ip){
  allowRate('activePair'+ip,180,3600000);
  valid(get('SELECT count(*) n FROM livepair WHERE untilAt>?',now).n<600,'体验组已满，请稍后再试');
  const s=opening(now);r.untilAt=now+groupLife;
  for(const role of ['a','b']){
   const uid=Number(run('INSERT INTO user(login,nick,salt,digest,created,tutorial) VALUES(?,?,?,?,?,1)','!live-'+salt(),role==='a'?'派单方':'接单方',salt(),randomBytes(64).toString('hex'),now).lastInsertRowid);
   if(role==='a')r.sid=Number(run('INSERT INTO space(owner,data,due) VALUES(?,?,?)',uid,JSON.stringify(s),s.orders[8].due).lastInsertRowid);
   run('INSERT INTO member VALUES(?,?,?)',r.sid,uid,role);run('INSERT INTO liveguest VALUES(?,?)',uid,r.id)
  }
  run('UPDATE livepair SET sid=?,untilAt=? WHERE id=?',r.sid,r.untilAt,r.id)
 }
 function redeem(q,ip){
  allowRate('liveEnter'+ip,120);
  const k=key(q.ticket),now=Date.now(),invalid='这个码已使用或过期，请扫现场新码';
  const r=get('SELECT * FROM livepair WHERE (a=? OR b=?) AND closed=0 AND expires>?',k,k,now);
  valid(r,invalid);if(!r.sid)create(r,now,ip);
  const role=r.a===k?'a':'b';
  valid(run('UPDATE livepair SET '+role+'=NULL WHERE id=? AND '+role+'=?',r.id,k).changes===1,invalid);
  const uid=get('SELECT uid FROM member WHERE sid=? AND role=?',r.sid,role).uid;
  return {uid,sid:r.sid,role,slot:String(r.id)+role,life:r.untilAt-now}
 }
 function route(sid){
  if(!get('SELECT 1 FROM livepair WHERE sid=?',sid))return;
  const moderators=all("SELECT m.uid,u.nick FROM member m JOIN primaryroom p ON p.uid=m.uid AND p.sid=m.sid JOIN user u ON u.id=m.uid WHERE m.role='m' AND NOT EXISTS (SELECT 1 FROM blocked WHERE uid=m.uid)");
  if(moderators.length!==1)return;
  const m=moderators[0];run("INSERT OR IGNORE INTO member VALUES(?,?,'m')",sid,m.uid);return m.nick
 }
 function clean(now){
  const expired=all('SELECT id,sid FROM livepair WHERE untilAt<=? LIMIT 50',now);
  if(expired.length)txn(()=>{
   for(const {id,sid} of expired){
    const guests=all('SELECT uid FROM liveguest WHERE gid=?',id);
    if(guests.length!==2||!get('SELECT 1 FROM space s JOIN liveguest g ON g.uid=s.owner WHERE s.id=? AND g.gid=?',sid,id))continue;
    run('DELETE FROM member WHERE sid=?',sid);
    run('DELETE FROM space WHERE id=?',sid);
    for(const {uid} of guests){
     run('DELETE FROM request WHERE uid=?',uid);run('DELETE FROM session WHERE uid=?',uid);
     run('DELETE FROM user WHERE id=? AND NOT EXISTS (SELECT 1 FROM tickets WHERE uid=?)',uid,uid)
    }
    run('DELETE FROM livepair WHERE id=?',id)
   }
  });
  run('DELETE FROM livepair WHERE sid IS NULL AND expires<=?',now-60000)
 }
 return {manage,redeem,guest,route,clean}
}
