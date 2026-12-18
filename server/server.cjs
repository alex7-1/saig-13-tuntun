'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{promisify}=require('node:util'),{DatabaseSync}=require('node:sqlite');
const compile=(fn)=>fs.readFileSync(path.join(__dirname,'..',['core.js','support.js'].includes(fn)?'core':'web',fn),'utf8');
const core=new Function(compile('core.js')+'\n'+compile('support.js')+'\nreturn {users,valid,newDB,doAction,settleDue,subset,auditAll,words,points,canpay,move,topics,chatReply}')();
const {users,valid,newDB,doAction,settleDue,subset,auditAll}=core;
const salt=()=>crypto.randomBytes(24).toString('hex'),hash=v=>crypto.createHash('sha256').update(v).digest('hex');
const derive=promisify(crypto.scrypt);
const db=new DatabaseSync(process.env.SAIG13_DB||path.join(__dirname,'..','private.db'));
db.exec('PRAGMA journal_mode=WAL;PRAGMA synchronous=FULL;PRAGMA busy_timeout=3000;PRAGMA foreign_keys=ON;');
db.exec('CREATE TABLE IF NOT EXISTS user(id INTEGER PRIMARY KEY, login TEXT NOT NULL UNIQUE, nick TEXT NOT NULL, salt TEXT NOT NULL, digest TEXT NOT NULL, tutorial INTEGER DEFAULT 0, created INTEGER);'+
'CREATE TABLE IF NOT EXISTS session(id TEXT PRIMARY KEY, uid INTEGER, expires INTEGER);'+
'CREATE TABLE IF NOT EXISTS space(id INTEGER PRIMARY KEY, owner INTEGER UNIQUE, data TEXT NOT NULL, due INTEGER NOT NULL DEFAULT 0);'+
'CREATE TABLE IF NOT EXISTS member(sid INTEGER,uid INTEGER,role TEXT,PRIMARY KEY(sid,uid),UNIQUE(sid,role));'+
'CREATE TABLE IF NOT EXISTS invitation(id TEXT PRIMARY KEY,sid INTEGER,role TEXT,expires INTEGER);'+
'CREATE TABLE IF NOT EXISTS request(uid INTEGER,uuid TEXT,at INTEGER,PRIMARY KEY(uid,uuid));CREATE INDEX IF NOT EXISTS idx_mem ON member(uid);CREATE INDEX IF NOT EXISTS idx_due ON space(due);');
const get=(sql,...p)=>db.prepare(sql).get(...p),all=(sql,...p)=>db.prepare(sql).all(...p),run=(sql,...p)=>db.prepare(sql).run(...p);
db.exec('CREATE TABLE IF NOT EXISTS primaryroom(uid INTEGER PRIMARY KEY,sid INTEGER)');
db.exec('CREATE TABLE IF NOT EXISTS scanpass(id TEXT PRIMARY KEY,uid INTEGER UNIQUE NOT NULL REFERENCES user(id) ON DELETE CASCADE,sid INTEGER NOT NULL REFERENCES space(id) ON DELETE CASCADE,role TEXT NOT NULL,expires INTEGER NOT NULL)');
function txn(fn){db.exec('BEGIN IMMEDIATE');try{const value=fn();db.exec('COMMIT');return value}catch(e){db.exec('ROLLBACK');throw e}}
const ttl=7*86400000,prod=process.env.NODE_ENV==='production';
let jobs=0;const calls=new Map();
function allowRate(k,n,ms=60000){
 let o=calls.get(k),now=Date.now();if(!o||o.expires<now){o={expires:now+ms,count:0};calls.set(k,o)}
 if(++o.count>n)throw Error('操作频繁，请稍后再试')
}
const live=require('./live.cjs')({db,run,get,all,hash,salt,txn,allowRate,valid,newDB,doAction,settleDue,auditAll});
function cookieName(slot){
 if(!slot)return 'tt13sid';
 valid(/^[1-9]\d{0,14}[ab]$/.test(slot),'请重新扫码');return 'tt13p'+slot
}
function sessionToken(req){
 const name=cookieName(req.headers['x-tt13-pair']);
 return (req.headers.cookie||'').match(new RegExp('(?:^|;\\s*)'+name+'=([a-f0-9]{48})(?:;|$)'))?.[1]
}
function cookie(res,x,seconds,slot){res.setHeader('Set-Cookie',cookieName(slot)+'='+x+'; HttpOnly; SameSite=Strict; Path=/saig/13/; Max-Age='+Math.floor(seconds)+(prod?'; Secure':''))}
function issue(res,id,life=ttl,slot){
 const token=salt();run('INSERT INTO session VALUES(?,?,?)',hash(token),id,Date.now()+life);cookie(res,token,life/1000,slot)
}
const desk=require('./manager.cjs')({db,run,all,get,txn,hash,salt,derive,valid,allowRate,sessionToken});
db.exec('CREATE TABLE IF NOT EXISTS eventpass(id TEXT PRIMARY KEY,uid INTEGER UNIQUE NOT NULL REFERENCES user(id) ON DELETE CASCADE,sid INTEGER NOT NULL REFERENCES space(id) ON DELETE CASCADE,role TEXT NOT NULL,expires INTEGER NOT NULL);CREATE TRIGGER IF NOT EXISTS invalidate_eventpass AFTER UPDATE OF digest ON user BEGIN DELETE FROM eventpass WHERE uid=NEW.id; END');
function account(id){
 const u=get('SELECT id,nick,login,tutorial FROM user WHERE id=?',id);
 if(desk.operator(id))return {operator:true,nick:u.nick,login:u.login,rooms:[],tutorial:true};
 const rooms=all('SELECT s.id,m.role,u.nick as owner,p.id AS liveGroup FROM space s JOIN member m ON s.id=m.sid JOIN user u ON s.owner=u.id LEFT JOIN livepair p ON p.sid=s.id WHERE m.uid=? ORDER BY (m.role=?) DESC,s.id',id,'a');
 const group=live.guest(id);
 if(group)return {nick:u.nick,rooms,tutorial:true,group,until:get('SELECT untilAt FROM livepair WHERE id=?',group).untilAt,unread:desk.unread(id)};
 const primary=get('SELECT sid FROM primaryroom WHERE uid=?',id)?.sid;
 const side=hallSide(id);
 if(side)return {nick:u.nick,side,tutorial:true,rooms,unread:desk.unread(id)};
 return {nick:u.nick,login:u.login,tutorial:!!u.tutorial,rooms,primary,unread:desk.unread(id)}
}
function persist(id,s){
 valid(auditAll(s).ok,'积分核对失败，操作未生效');
 let due=0;for(const o of Object.values(s.orders))if(o.state==='wait'&&(!due||o.due<due))due=o.due;
 const data=JSON.stringify(s);valid(data.length<1500000,'空间记录已满');run('UPDATE space SET data=?,due=? WHERE id=?',data,due,id)
}
const campus=require('./campus.cjs')({db,get,run,all,desk,persist,allowRate,...core});
// Independent server accounts per entrance. No identity or session data goes in a public QR code.
db.exec("CREATE TABLE IF NOT EXISTS hall_access(uid INTEGER PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE, side TEXT NOT NULL CHECK(side IN ('send','take')))");
const hallSide=id=>get('SELECT side FROM hall_access WHERE uid=?',id)?.side;
const hallSlots={send:'900000000000001a',take:'900000000000001b'};
function hallLogin(req,res,q,ip,uid){
 const side=q.side,slot=req.headers['x-tt13-pair'];
 valid(['send','take'].includes(side)&&slot===hallSlots[side],'请重新打开入口');
 if(uid){
  valid(!desk.blocked(uid)&&hallSide(uid)===side,'该账号暂时不可用');
  return {account:account(uid)};
 }
 allowRate('hall-create'+ip,180,3600000);allowRate('hall-total',900,3600000);
 return txn(()=>{
  const role=side==='send'?'a':'b';
  const id=Number(run('INSERT INTO user(login,nick,salt,digest,created,tutorial) VALUES(?,?,?,?,?,1)','!hall-'+salt(),'',salt(),crypto.randomBytes(64).toString('hex'),Date.now()).lastInsertRowid);
  run('UPDATE user SET nick=? WHERE id=?',(role==='a'?'同学':'跑腿员')+String(id).padStart(3,'0'),id);
  const sid=Number(run('INSERT INTO space(owner,data) VALUES(?,?)',id,JSON.stringify(newDB())).lastInsertRowid);
  run('INSERT INTO member VALUES(?,?,?)',sid,id,role);
  run('INSERT INTO hall_access VALUES(?,?)',id,side);
  issue(res,id,ttl,slot);
  return {account:account(id)}
 })
}
function routeDispute(sid,orderId){
 const source=orderId>1000000?get('SELECT sid FROM campus WHERE id=?',orderId-1000000)?.sid:sid;
 if(!source||get("SELECT 1 FROM member WHERE sid=? AND role='m'",source))return;
 if(orderId<=1000000)return live.route(source);
 const mods=all("SELECT m.uid FROM member m JOIN primaryroom p ON p.uid=m.uid AND p.sid=m.sid WHERE m.role='m' AND NOT EXISTS(SELECT 1 FROM blocked WHERE uid=m.uid) AND NOT EXISTS(SELECT 1 FROM member WHERE sid=? AND uid=m.uid) AND NOT EXISTS(SELECT 1 FROM campus WHERE id=? AND winner=m.uid)",source,orderId-1000000);
 if(mods.length===1)run("INSERT OR IGNORE INTO member VALUES(?,?,'m')",source,mods[0].uid)
}
function room(id,req,op,session){
 const sid=Number(req.sid),now=Date.now();
 valid(Number.isSafeInteger(sid),'请先选择空间');
 return txn(()=>{
 const row=get('SELECT m.role,s.data FROM space s JOIN member m ON m.sid=s.id WHERE s.id=? AND m.uid=?',sid,id);valid(row,'你尚未加入该空间');
 const role=row.role,s=JSON.parse(row.data);
 if(op!=='sync')valid(req.actor===role,'登录身份有变，请刷新核对');
 const names=Object.fromEntries(all('SELECT m.role,u.nick FROM member m JOIN user u ON u.id=m.uid WHERE m.sid=?',sid).map(r=>[r.role,r.nick]));
 for(const k in users)users[k]=names[k]||'待加入';
 let changed=settleDue(s,now).length>0;const extra={};
 const ctx={sid,uid:id,role,s,t:now,session},isolated=!!get('SELECT 1 FROM livepair WHERE sid=?',sid);
 if(isolated)valid(op!=='market'&&!req.mobile,'现场体验只支持同组互助');
 if(op==='market')return campus.market(ctx,req);
 if(op==='invite'){
  const r=req.role;valid(role==='a'&&['b','c','d','m'].includes(r)&&!names[r],'请选择空闲席位');
  const code=Array.from(crypto.randomBytes(8),v=>'23456789ABCDEFGHJKLMNPQRSTUVWXYZ'[v%32]).join('');
  run('DELETE FROM invitation WHERE sid=? AND role=?',sid,r);
  run('INSERT INTO invitation VALUES(?,?,?,?)',hash(code),sid,r,now+300000);extra.code=code;
 }
 if(op==='action'){
  const q=req.action;
  valid(q&&typeof q.type==='string'&&/^[a-f0-9]{32}$/.test(req.uuid||''),'操作信息不完整');
  valid(q.id==null||Number.isSafeInteger(q.id),'订单编号无效');
  valid(!get('SELECT 1 FROM request WHERE uid=? AND uuid=?',id,req.uuid),'操作已处理，请刷新');
  const side=hallSide(id);
  if(side)valid(q.type!=='new'&&!(side==='take'&&q.type==='publish')&&!(side==='send'&&q.type==='grab'),'请使用对应的派单或接单入口');
  if(q.type==='new')valid(names[q.b],'同伴还没有加入');
  if(['new','limits','publish'].includes(q.type))valid(req.rev===s.rev,'账本有更新，请核对后重试');
  if(isolated)valid(!['publish','grab'].includes(q.type)&&!(q.id>1000000),'现场体验只支持同组互助');
  if(q.type==='publish')extra.last=campus.publish(ctx,q);
  else if(q.type==='grab'||q.id>1000000)extra.last=campus.change(ctx,q);
  else extra.last=doAction(s,role,q,now);
  if(q.type==='new'&&!isolated)campus.alerts.queue(ctx,s.orders[extra.last],new Set());
  changed=true;
  if(q.type==='dispute'){
   routeDispute(sid,q.id);
   const mod=get("SELECT u.nick FROM member m JOIN user u ON u.id=m.uid WHERE m.sid=? AND m.role='m'",sid);
   if(mod)names.m=mod.nick
  }
  run('INSERT INTO request VALUES(?,?,?)',id,req.uuid,now);
 }
 if(changed)persist(sid,s);
 const signature=role+'-'+s.rev+'-'+Object.keys(names).length+'-'+Math.floor((now+28800000)/86400000)+'-'+desk.unread(id)+(role==='m'?'-'+get('SELECT count(*) n FROM member WHERE uid=?',id).n:'');
 if(req.mobile&&role!=='m')extra.market=campus.market(ctx,{pick:req.pick});
 if(op==='sync'&&req.sig===signature)return {same:true,now,...extra};
 const view=subset(s,role);
 if(!isolated)campus.project(ctx,view,names);
 return {account:account(id),role,sid,names,view,now,sig:signature,...extra}
 })
}
async function api(req,res,q){
 valid(q&&typeof q.op==='string','请求无效');
 const op=q.op,ip=req.headers['x-real-ip']||req.socket.remoteAddress;
 if(!['sync','liveStatus','liveNew','liveLogin','hallStats'].includes(op))allowRate('common'+ip,450);
 if(op==='hallStats'){
  allowRate('hall-stat'+ip,500);
  return get("SELECT COUNT(*) AS waiting FROM campus c WHERE c.school='school' AND c.winner IS NULL AND c.due>? AND NOT EXISTS(SELECT 1 FROM blocked WHERE uid=c.uid)",Date.now())
 }
 if(op==='modelPoll'||op==='modelResult')return desk.worker(q);
 if(op==='liveNew'||op==='liveStatus')throw Error('入口已升级，请刷新后选择派单或接单');
 if(op==='liveLogin')return txn(()=>{
  const p=live.redeem(q,ip);
  issue(res,p.uid,p.life,p.slot);
  return {account:account(p.uid),sid:p.sid,role:p.role,slot:p.slot}
 });
 const token=sessionToken(req);
 const uid=token?get('SELECT uid FROM session WHERE id=? AND expires>?',hash(token),Date.now())?.uid:null;
 if(op==='hallLogin')return hallLogin(req,res,q,ip,uid);
 if(Object.values(hallSlots).includes(req.headers['x-tt13-pair']))valid(!['login','register','scanLogin','join','invite','password'].includes(op),'请从青年卡首页登录正式账号');
 if(uid&&['join','invite','password','scanLogin','register','login'].includes(op))valid(!hallSide(uid),'请从青年卡首页登录正式账号');
 if(op==='sync')allowRate(uid?'syncUser'+uid:'syncIP'+ip,uid?240:450);
 if(op==='logout'){if(token){campus.geo.forget(hash(token));run('DELETE FROM session WHERE id=?',hash(token))}cookie(res,'',0,req.headers['x-tt13-pair']);return {out:true}}
 if(['join','invite','password','scanLogin'].includes(op))valid(!live.guest(uid),'现场组只供同组两人体验');
 if(op==='scanLogin'){
  allowRate('scan'+ip,30);
  const invalid='二维码已用过或已过期，请用登录卡登录';
  valid(typeof q.ticket==='string'&&/^[A-Za-z0-9_-]{43}$/.test(q.ticket),invalid);
  const key=hash(q.ticket);
  return txn(()=>{
   const pass=get('SELECT p.uid,p.sid,p.role FROM (SELECT * FROM scanpass UNION ALL SELECT * FROM eventpass) p JOIN member m ON p.uid=m.uid AND p.sid=m.sid AND p.role=m.role WHERE p.id=? AND p.expires>?',key,Date.now());
   valid(pass&&['a','b'].includes(pass.role)&&!desk.blocked(pass.uid),invalid);
   valid(!uid||uid===pass.uid,'本机已登录其他账号，请先退出，再扫码');
   valid(run('DELETE FROM scanpass WHERE id=?',key).changes+run('DELETE FROM eventpass WHERE id=?',key).changes===1,invalid);
   if(token)run('DELETE FROM session WHERE id=?',hash(token));
   issue(res,pass.uid);
   return {account:account(pass.uid),sid:pass.sid,role:pass.role}
  })
 }
 if(op==='login'||op==='register'||op==='password'){
  allowRate('auth'+ip,40);valid(jobs<4,'请稍后重试');
  const changing=op==='password';if(changing)valid(uid,'请先登录');
  const login=changing?account(uid).login:String(q.login||'').trim().toLowerCase();
  valid(/^[a-z][a-z0-9_]{3,19}$/.test(login),'账号用 4 至 20 位字母、数字或下划线，字母开头');
  valid(typeof q.password==='string'&&q.password.length>=8&&q.password.length<=96&&q.password.trim().length>=8,'密码需 8 至 96 位，不能只填空格');
  const old=get('SELECT id,digest,salt FROM user WHERE login=?',login);
  const secret=old?.salt||salt();
  const create=op==='register';if(create)allowRate('create'+ip,16,3600000);
  if(!create)allowRate('try'+hash(login),12);
  ++jobs;
  try{
   const buf=await derive(q.password,secret,64,{N:16384,r:8,p:1});
   if(create){
    const nick=String(q.nick||'').trim();valid(/^[\u4e00-\u9fa5a-zA-Z0-9]{1,10}$/.test(nick)&&!/\d{6,}/.test(nick),'昵称用 1 至 10 个汉字或字母，不填真实资料');
    valid(!old&&!get('SELECT 1 FROM user WHERE login=?',login),'账号已注册，请直接登录或换一个');
    valid(!/^\d{8,}$/.test(q.password)&&q.password!==login,'密码请混用字母和数字');
    const id=txn(()=>{
     const id=Number(run('INSERT INTO user(login,nick,salt,digest,created) VALUES(?,?,?,?,?)',login,nick,secret,buf.toString('hex'),Date.now()).lastInsertRowid);
     const sid=Number(run('INSERT INTO space(owner,data) VALUES(?,?)',id,JSON.stringify(newDB())).lastInsertRowid);
     run("INSERT INTO member VALUES(?,?,'a')",sid,id);return id
    });
    issue(res,id);return {account:account(id)}
   }
   valid(!!old&&crypto.timingSafeEqual(buf,Buffer.from(old.digest,'hex')),'账号或密码不正确');
   valid(!desk.blocked(old.id),'账号已停用，请联系管理员');
   if(changing){
    valid(typeof q.newPassword==='string'&&q.newPassword.trim().length>=8&&q.newPassword.length<=96&&q.newPassword!==q.password&&!/^\d+$/.test(q.newPassword),'请换一个至少 8 位的新密码，不要全用数字');
    const ns=salt(),nd=await derive(q.newPassword,ns,64,{N:16384,r:8,p:1});
    valid(!desk.blocked(uid)&&get('SELECT 1 FROM session WHERE id=? AND uid=?',hash(token),uid)&&get('SELECT 1 FROM user WHERE id=? AND digest=?',uid,old.digest),'请重新登录');
    txn(()=>{run('UPDATE user SET digest=?,salt=? WHERE id=?',nd.toString('hex'),ns,uid);run('DELETE FROM session WHERE uid=?',uid);run('DELETE FROM scanpass WHERE uid=?',uid)})
   }else valid(get('SELECT 1 FROM user WHERE id=? AND digest=?',old.id,old.digest),'请重新登录');
   issue(res,old.id);return {account:account(old.id)}
  }finally{--jobs}
 }
 if(!uid||desk.blocked(uid)){res.statusCode=401;return {out:true}}
 if(op==='who')return {account:account(uid)};
 if(op==='landmarks'){
  valid(desk.operator(uid),'仅限管理员');
  allowRate('landmark'+uid,30);
  return campus.geo.marks(uid,q)
 }
 if(op==='locate'||op==='alerts'){
  valid(!live.guest(uid)&&!desk.operator(uid)&&get("SELECT 1 FROM member WHERE sid=? AND uid=? AND role IN ('a','b','c','d')",Number(q.sid),uid),'请使用同学身份');
  if(op==='alerts')return campus.alerts.device(uid,hash(token),q);
  allowRate('location'+uid,30);
  return campus.geo.location(uid,hash(token),q)
 }
 if(['feedback','tickets','readReply','desk','extract','manage','addUser','ticketReply','modelToggle'].includes(op))return desk.process(uid,{...q,fresh:newDB});
 valid(!desk.operator(uid),'请使用普通账号进入互助');
 if(op==='tutorial'){run('UPDATE user SET tutorial=1 WHERE id=?',uid);return {done:true}}
 if(op==='join'){
  allowRate('join'+uid,10);allowRate('joinIP'+ip,60);
  return txn(()=>{
   const id=hash(String(q.code||'').trim().toUpperCase());
   const inv=get('SELECT * FROM invitation WHERE id=? AND expires>?',id,Date.now());
   valid(inv,'邀请码无效或已过期');valid(!get('SELECT 1 FROM member WHERE uid=? AND sid=?',uid,inv.sid),'你已经在这个空间里了');
   valid(get('SELECT COUNT(*) AS n FROM member WHERE uid=?',uid).n<20,'加入的空间数已达上限');
   run('INSERT INTO member VALUES(?,?,?)',inv.sid,uid,inv.role);run('DELETE FROM invitation WHERE id=?',id);
   return {account:account(uid),sid:inv.sid}
  })
 }
 if(op==='invite')allowRate('invite'+uid,12);
 if(op==='action')allowRate('act'+uid,90);
 valid(['invite','sync','action','market'].includes(op),'请求无效');return room(uid,q,op,hash(token))
}
const web=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(!prod&&req.method==='GET'&&['/saig/13/live.html','/saig/13/qr.js','/saig/13/admin.html'].includes(req.url)){
  res.setHeader('Content-Type',req.url.endsWith('.js')?'text/javascript;charset=utf-8':'text/html;charset=utf-8');return res.end(compile(path.basename(req.url)))
 }
 if(!prod&&req.method==='GET'&&req.url==='/saig/13/phone.png'){res.setHeader('Content-Type','image/png');return res.end(fs.readFileSync(path.join(__dirname,'..','web','phone.png')))}
 if(!prod&&req.method==='GET'&&/^\/saig\/13\/step-[1-5]\.png$/.test(req.url)){
  const file=path.basename(req.url);
  for(const f of [path.join(__dirname,'..','web',file),path.join(__dirname,'..','docs',file)])if(fs.existsSync(f)){res.setHeader('Content-Type','image/png');return res.end(fs.readFileSync(f))}
 }
 if(!prod&&req.method==='GET'&&['/saig/13/small.png','/saig/13/app.png','/saig/13/app.webmanifest','/saig/13/guide.pdf','/saig/13/flow.pdf'].includes(req.url)){
  const n=path.basename(req.url),f=path.join(__dirname,'..',n.endsWith('.pdf')?'docs':'web',n);if(fs.existsSync(f)){res.setHeader('Content-Type',f.endsWith('.png')?'image/png':f.endsWith('.pdf')?'application/pdf':'application/manifest+json');return res.end(fs.readFileSync(f))}
 }
 if(!prod&&req.method==='GET'&&['/saig/13/','/saig/13/index.html'].includes(req.url.split('?')[0])){
  res.setHeader('Content-Type','text/html;charset=utf-8');return res.end(compile('index.html'))
 }
 if(req.url==='/health'){res.end('OK');return}
 res.setHeader('Content-Type','application/json;charset=utf-8');
 if(req.url==='/saig/13/mobile/inbox'){
  if(req.method!=='POST'||req.headers['x-tt13']!=='1'||req.headers.origin||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||'')){res.statusCode=403;res.end('{}');return}
  try{
   let data='';req.setEncoding('utf8')
   for await(const part of req){data+=part;valid(Buffer.byteLength(data)<=2048,'请求过长')}
   const out=await campus.alerts.android.receive(JSON.parse(data),req.headers['x-real-ip']||req.socket.remoteAddress,res)
   if(!res.destroyed)res.end(JSON.stringify(out))
  }catch(e){
   if(!res.destroyed){res.statusCode=/操作频繁/.test(e.message)?429:400;res.end(JSON.stringify({err:/^[\u4e00-\u9fa5]/.test(e.message)?e.message:'请求无效'}))}
  }
  return
 }
 if(!['/saig/13/api','/saig/13/voice'].includes(req.url)||req.method!=='POST'||req.headers['x-tt13']!=='1'||(prod&&!['https://js-sfhy.com','https://www.js-sfhy.com'].includes(req.headers.origin))){res.statusCode=403;res.end('{}');return}
 try{
  if(req.url==='/saig/13/voice'){res.end(JSON.stringify(await desk.speech(req,res)));return}
  let body='';req.setEncoding('utf8');for await(const part of req){body+=part;valid(body.length<=4096,'请求过长')}
  res.end(JSON.stringify(await api(req,res,JSON.parse(body))))
 }catch(e){res.statusCode=400;const msg=/^[\u4e00-\u9fa5]/.test(e.message)?e.message:'操作未完成，请稍后重试';res.end(JSON.stringify({err:msg}))}
});
setInterval(()=>{
 const now=Date.now();for(const r of all('SELECT id,data FROM space WHERE due>0 AND due<=? LIMIT 80',now)){
  try{const s=JSON.parse(r.data);if(settleDue(s,now).length)persist(r.id,s)}catch{console.error('Settlement requires review')}
 }
},1000).unref();
setInterval(()=>{const t=Date.now();run('DELETE FROM session WHERE expires<=?',t);run('DELETE FROM invitation WHERE expires<=?',t);run('DELETE FROM scanpass WHERE expires<=?',t);run('DELETE FROM request WHERE at<?',t-86400000);for(const [k,v] of calls)if(v.expires<t)calls.delete(k)},60000).unref();
setInterval(()=>{try{live.clean(Date.now())}catch{console.error('Live cleanup failed')}},60000).unref();
web.listen(Number(process.env.PORT||8833),'127.0.0.1',()=>console.log('Ready'));
module.exports=web;

