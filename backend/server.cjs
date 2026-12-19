'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{promisify}=require('node:util'),{DatabaseSync}=require('node:sqlite');
const mapArea=require('./amap.cjs')();
// 页面、页面脚本和图片在 frontend/city/（页面由 npm run build 生成）。
const PAGES=process.env.SAIG13_PAGES||path.join(__dirname,'..','frontend','city');
const compile=(fn)=>fs.readFileSync(path.join(PAGES,fn),'utf8');
const core=new Function(fs.readFileSync(path.join(__dirname,'core.js'),'utf8')+'\n'+fs.readFileSync(path.join(__dirname,'support.js'),'utf8')+'\nreturn {users,valid,newDB,doAction,settleDue,subset,auditAll,words,points,canpay,move,topics,chatReply,usage,fee,caseTick,caseStates,caseLimit}')();
const {users,valid,newDB,doAction,settleDue,subset,auditAll,caseTick}=core;
const salt=()=>crypto.randomBytes(24).toString('hex'),hash=v=>crypto.createHash('sha256').update(v).digest('hex');
const derive=promisify(crypto.scrypt);
const db=new DatabaseSync(process.env.SAIG13_DB||path.join(__dirname,'private.db'));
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
const ttl=7*86400000,adminTtl=30*86400000,prod=process.env.NODE_ENV==='production';
// 免登录只属于本机体验后台（phone-checks/admin-demo.cjs）。体验开关混进正式服务就拒绝启动。
if(prod&&process.env.TT_DEMO)throw Error('TT_DEMO must not be set in production');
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
// 常用就自动续（2026-12-18 用户定）：正式账号每次用，登录有效期重新算满 7 天，半天最多续一次。
// 不缩短更长的登录（管理员“记住我”），不续现场组和扫码临时身份；这次请求已换了凭证（登录、退出）就不动。
function keep(req,res){
 if(res.getHeader('Set-Cookie')||req.headers['x-tt13-pair'])return
 const token=sessionToken(req);if(!token)return
 const now=Date.now(),row=get('SELECT uid,expires FROM session WHERE id=? AND expires>?',hash(token),now)
 if(!row||row.expires>now+ttl-43200000||hallSide(row.uid)||live.guest(row.uid))return
 run('UPDATE session SET expires=? WHERE id=?',now+ttl,hash(token));cookie(res,token,ttl/1000)
}
const desk=require('./manager.cjs')({db,run,all,get,txn,hash,salt,derive,valid,allowRate,sessionToken});
db.exec('CREATE TABLE IF NOT EXISTS eventpass(id TEXT PRIMARY KEY,uid INTEGER UNIQUE NOT NULL REFERENCES user(id) ON DELETE CASCADE,sid INTEGER NOT NULL REFERENCES space(id) ON DELETE CASCADE,role TEXT NOT NULL,expires INTEGER NOT NULL);CREATE TRIGGER IF NOT EXISTS invalidate_eventpass AFTER UPDATE OF digest ON user BEGIN DELETE FROM eventpass WHERE uid=NEW.id; END');
function account(id){
 const u=get('SELECT id,nick,login,tutorial FROM user WHERE id=?',id);
 if(desk.staff(id))return {operator:true,...(desk.operator(id)?{}:{viewer:true}),nick:u.nick,login:u.login,rooms:[],tutorial:true};
 const judge=mediate.active(id)||undefined;
 const rooms=all('SELECT s.id,m.role,u.nick as owner,p.id AS liveGroup FROM space s JOIN member m ON s.id=m.sid JOIN user u ON s.owner=u.id LEFT JOIN livepair p ON p.sid=s.id WHERE m.uid=? ORDER BY (m.role=?) DESC,s.id',id,'a');
 const group=live.guest(id);
 if(group)return {nick:u.nick,rooms,tutorial:true,group,until:get('SELECT untilAt FROM livepair WHERE id=?',group).untilAt,unread:desk.unread(id)};
 const primary=get('SELECT sid FROM primaryroom WHERE uid=?',id)?.sid;
 const side=hallSide(id);
 if(side)return {nick:u.nick,side,tutorial:true,rooms,unread:desk.unread(id)};
 return {nick:u.nick,login:u.login,tutorial:!!u.tutorial,rooms,primary,unread:desk.unread(id),mediator:judge}
}
function persist(id,s){
 valid(auditAll(s).ok,'积分核对失败，操作未生效');
 let due=0;for(const o of Object.values(s.orders))if(o.state==='wait'&&(!due||o.due<due))due=o.due;
 const data=JSON.stringify(s);valid(data.length<1500000,'空间记录已满');run('UPDATE space SET data=?,due=? WHERE id=?',data,due,id);
 mediate.index(id,s)
}
const campus=require('./campus.cjs')({db,get,run,all,desk,persist,allowRate,...core});
// 调解员由管理员任命，争议进全站案件队列，不再把调解员自动加进当事人的空间。
const mediate=require('./mediate.cjs')({db,get,all,run,txn,valid,desk,campus,persist,core});
mediate.migrate();
// 小程序内容安全检测：服务器上没有小程序密钥时不做任何事。
const wxsafe=require('./wxsafe.cjs')({db,get,run,mediateOps:mediate.ops});
// 12 号：主人授权和隐私边界（city/guard.cjs）。别人对我的豚豚说话先过它；第五线可在 pal.cjs 里调用，接口见 docs/统合/授权-接口.md。
const guard=require('./guard.cjs')({db,get,run,all,txn,valid,desk,campus});
// 第五线：主人偏好、找人排序、豚豚商量、豚豚日记（city/pal.cjs）。
// 谁刚在用页面（登录后的任何请求都记一下，只在内存里，重启清空）：豚豚找人先问正在线的同学（D-039）。
const seenAt=new Map();
const pal=require('./pal.cjs')({db,get,run,all,txn,persist,campus,desk,live,valid,canpay:core.canpay,points:core.points,words:core.words,newDB,guard,seen:u=>seenAt.get(u)||0});
const canteen=require('./canteen.cjs')({db,get,run,all,txn,valid,desk,taste:pal.taste,spotOf:pal.spotOf});
// 豚豚“换一样”要看食堂的菜和主人的忌口（D-029）
pal.useCanteen(canteen);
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
 // 老的临时身份只能用 hallUpgrade 设账号密码后接着用（订单和积分都在原来的空间里）。
 valid(false,'请先登录账号；没有账号可以注册')
}
// 老的扫码临时身份设账号密码：同一个用户、同一个空间，只是补上账号和密码、去掉扫码身份标记。
async function hallUpgrade(res,q,ip,uid,token){
 valid(uid&&hallSide(uid),'这个体验身份已经设过账号，请直接登录');
 allowRate('auth'+ip,40);allowRate('create'+ip,16,3600000);valid(jobs<4,'请稍后重试');
 const login=String(q.login||'').trim().toLowerCase();
 valid(/^[a-z][a-z0-9_]{3,19}$/.test(login),'账号用 4 至 20 位字母、数字或下划线，字母开头');
 valid(typeof q.password==='string'&&q.password.length>=8&&q.password.length<=96&&q.password.trim().length>=8,'密码需 8 至 96 位，不能只填空格');
 valid(!/^\d{8,}$/.test(q.password)&&q.password!==login,'密码请混用字母和数字');
 valid(!get('SELECT 1 FROM user WHERE login=?',login),'账号已注册，请换一个');
 const secret=salt();++jobs;
 try{
  const buf=await derive(q.password,secret,64,{N:16384,r:8,p:1});
  txn(()=>{
   valid(!desk.blocked(uid)&&get('SELECT 1 FROM session WHERE id=? AND uid=? AND expires>?',hash(token),uid,Date.now()),'请重新登录');
   valid(hallSide(uid)&&!get('SELECT 1 FROM user WHERE login=?',login),'账号已注册，请换一个');
   run('UPDATE user SET login=?,salt=?,digest=? WHERE id=?',login,secret,buf.toString('hex'),uid);
   run('DELETE FROM hall_access WHERE uid=?',uid);run('DELETE FROM session WHERE uid=?',uid)
  });
  issue(res,uid);return {account:account(uid)}
 }finally{--jobs}
}
// 一键注册体验账号：现场体验也要有账号密码，由服务器起好，页面上给本人看一次。
async function trialAccount(res,ip){
 allowRate('trial'+ip,180,3600000);allowRate('trial-total',900,3600000);valid(jobs<4,'请稍后重试');
 const pick=(n,set)=>Array.from(crypto.randomBytes(n),v=>set[v%set.length]).join('');
 const lower='abcdefghjkmnpqrstuvwxyz',digit='23456789';
 let login;
 for(let i=0;i<5&&(!login||get('SELECT 1 FROM user WHERE login=?',login));i++)login='ty'+pick(6,lower+digit);
 valid(!get('SELECT 1 FROM user WHERE login=?',login),'请稍后重试');
 const password=pick(4,lower)+pick(4,digit),secret=salt();++jobs;
 try{
  const buf=await derive(password,secret,64,{N:16384,r:8,p:1});
  const id=txn(()=>{
   valid(!get('SELECT 1 FROM user WHERE login=?',login),'请稍后重试');
   const id=Number(run('INSERT INTO user(login,nick,salt,digest,created) VALUES(?,?,?,?,?)',login,'',secret,buf.toString('hex'),Date.now()).lastInsertRowid);
   run('UPDATE user SET nick=? WHERE id=?','体验同学'+String(id%1000).padStart(3,'0'),id);
   const sid=Number(run('INSERT INTO space(owner,data) VALUES(?,?)',id,JSON.stringify(newDB())).lastInsertRowid);
   run("INSERT INTO member VALUES(?,?,'a')",sid,id);return id
  });
  issue(res,id);return {account:account(id),login,password}
 }finally{--jobs}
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
 let changed=settleDue(s,now).length+caseTick(s,now).length>0;const extra={};
 const ctx={sid,uid:id,role,s,t:now,session},isolated=!!get('SELECT 1 FROM livepair WHERE sid=?',sid);
 if(isolated)valid(op!=='market'&&!req.mobile,'现场体验只支持同组互助');
 if(op==='market')return campus.market(ctx,req);
 if(op==='invite'){
  const r=req.role;valid(r!=='m','调解员由平台管理员任命，不用在空间里邀请');valid(role==='a'&&['b','c','d'].includes(r)&&!names[r],'请选择空闲席位');
  const code=Array.from(crypto.randomBytes(8),v=>'23456789ABCDEFGHJKLMNPQRSTUVWXYZ'[v%32]).join('');
  run('DELETE FROM invitation WHERE sid=? AND role=?',sid,r);
  run('INSERT INTO invitation VALUES(?,?,?,?)',hash(code),sid,r,now+300000);extra.code=code;
 }
 if(op==='action'){
  const q=req.action;
  valid(q&&typeof q.type==='string'&&/^[a-f0-9]{32}$/.test(req.uuid||''),'操作信息不完整');
  valid(q.id==null||Number.isSafeInteger(q.id),'订单编号无效');
  valid(!get('SELECT 1 FROM request WHERE uid=? AND uuid=?',id,req.uuid),'操作已处理，请刷新');
  valid(role!=='m'&&!['refund','release','accept','askMore','unassign'].includes(q.type),'争议请在调解工作台处理');
  const side=hallSide(id);
  if(side)valid(q.type!=='new'&&!(side==='take'&&['publish','palBook','palHall'].includes(q.type))&&!(side==='send'&&q.type==='grab'),'请使用对应的派单或接单入口');
  if(q.type==='new')valid(names[q.b],'同伴还没有加入');
  if(['new','limits','publish'].includes(q.type))valid(req.rev===s.rev,'账本有更新，请核对后重试');
  // 后台规则：平台上限和个人上限取小的；全校抢单的接单时限只能选后台打开的。
  if(['new','publish','limits'].includes(q.type)&&role!=='m'){
   const L=desk.limit(id),who=L.own?'你的':'平台',fee=core.fee;
   if(q.type==='limits'){valid(core.points(q.cap)<=L.cap,who+'单笔上限是 '+fee(L.cap)+' 积分，不能再调高');valid(core.points(q.daily)<=L.daily,who+'每日上限是 '+fee(L.daily)+' 积分，不能再调高')}
   else{
    const n=core.points(q.value),left=Math.max(0,L.daily-core.usage(s,role,now));
    valid(n<=L.cap,who+'单笔上限是 '+fee(L.cap)+' 积分');valid(n<=left,'今日只剩 '+fee(left)+' 积分可用');
    if(q.type==='publish')valid(L.ttl.includes(q.ttl),'这个接单时限暂时不能选，请换一个');
   }
  }
  if(isolated)valid(!['publish','grab','palBook','palHall'].includes(q.type)&&!(q.id>1000000),'现场体验只支持同组互助');
  // 第五线：豚豚谈好后建单，同样受后台上限约束（在 pal.cjs 里按谈定的积分查）。
  if(q.type==='palBook')extra.last=pal.book({...ctx,limit:desk.limit(id)},q);
  else if(q.type==='palHall')extra.last=pal.hall({...ctx,limit:desk.limit(id)},q);
  else if(q.type==='publish')extra.last=campus.publish(ctx,q);
  else if(q.type==='grab'||q.id>1000000)extra.last=campus.change(ctx,q);
  else extra.last=doAction(s,role,q,now);
  if(q.type==='new'&&!isolated)campus.alerts.queue(ctx,s.orders[extra.last],new Set());
  changed=true;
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
const xiaoqVoice=require('./xiaoq-voice.cjs')
const talkAI=require('./talk-ai.cjs')
// 11–16 题联动的豚豚伙伴形象（现场赛总控 2026-12-19 上线的模块）。本机没有这个文件时只回 denied，页面不显示伙伴。
const ttLooks=(()=>{try{return require('/opt/saig-tuntun/v3/people.cjs')}catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e;return ()=>({denied:true})}})();
async function api(req,res,q){
 valid(q&&typeof q.op==='string','请求无效');
 const op=q.op,ip=req.headers['x-real-ip']||req.socket.remoteAddress;
 if(!['sync','liveStatus','liveNew','liveLogin','hallStats'].includes(op))allowRate('common'+ip,450);
 if(op==='hallStats'){
  allowRate('hall-stat'+ip,500);
  return get("SELECT COUNT(*) AS waiting FROM campus c WHERE c.school='school' AND c.winner IS NULL AND c.due>? AND NOT EXISTS(SELECT 1 FROM blocked WHERE uid=c.uid)",Date.now())
 }
 if(op==='modelPoll'||op==='modelResult')return desk.worker(q);
 if(op==='alertSeen')return campus.alerts.trace.receipt(q,ip);
 if(op==='liveNew'||op==='liveStatus')throw Error('入口已升级，请刷新后选择派单或接单');
 // 现场组配对码登录会建匿名身份，2026-12-18 起停用：现场体验也先登录或一键注册体验账号。还没到期的老组照常用到期。
 if(op==='liveLogin')valid(false,'现场体验也要先登录账号；没有账号可以一键注册体验账号');
 const token=sessionToken(req);
 const uid=token?get('SELECT uid FROM session WHERE id=? AND expires>?',hash(token),Date.now())?.uid:null;
 if(op==='hallLogin')return hallLogin(req,res,q,ip,uid);
 if(Object.values(hallSlots).includes(req.headers['x-tt13-pair']))valid(!['login','register','scanLogin','join','invite','password'].includes(op),'请从青年卡首页登录正式账号');
 if(uid&&['join','invite','password','scanLogin','register','login'].includes(op))valid(!hallSide(uid),'请从青年卡首页登录正式账号');
 if(op==='sync')allowRate(uid?'syncUser'+uid:'syncIP'+ip,uid?240:450);
 if(op==='logout'){if(token){campus.geo.forget(hash(token));run('DELETE FROM session WHERE id=?',hash(token))}cookie(res,'',0,req.headers['x-tt13-pair']);return {out:true}}
 // 老的扫码临时身份：只能查自己是谁、设账号密码，设好以前不能派单、接单。
 if(uid&&hallSide(uid))valid(['who','hallUpgrade'].includes(op),'请先设置账号密码，原来的订单和积分都会保留');
 if(['join','invite','password','scanLogin'].includes(op))valid(!live.guest(uid),'现场组只供同组两人体验');
 if(op==='wxBind'){allowRate('wxbind'+ip,30);return wxsafe.bind(q.code)}
 await wxsafe.check(op,q,req.headers['x-tt13-wx']);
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
 if(op==='hallUpgrade')return hallUpgrade(res,q,ip,uid,token);
 if(op==='trial'){valid(!uid,'本机已登录，请先退出');return trialAccount(res,ip)}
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
   // 管理员在登录页勾了“记住 30 天”才延长；普通同学和调解员一律 7 天。
   issue(res,old.id,q.remember===true&&desk.operator(old.id)?adminTtl:ttl);return {account:account(old.id)}
  }finally{--jobs}
 }
 if(!uid||desk.blocked(uid)){res.statusCode=401;return {out:true}}
 seenAt.set(uid,Date.now());if(seenAt.size>20000)seenAt.clear();
 if(op==='ttlooks'){
   allowRate('ttlooks'+uid,80)
   const sid=Number(q.sid)
   const self=get('SELECT role FROM member WHERE sid=? AND uid=?',sid,uid)
   if(!self||!['a','b','c','d'].includes(self.role))return {denied:true}
   const seats=Object.fromEntries(all("SELECT role,uid FROM member WHERE sid=? AND role IN ('a','b','c','d')",sid).map(x=>[x.role,x.uid]))
   for(const r of all('SELECT id,winner,uid,sid FROM campus WHERE (sid=? AND uid=? AND winner IS NOT NULL) OR (wsid=? AND winner=?)',sid,uid,sid,uid)){
    seats['x'+(campus.ttOffset+r.id)]=r.uid===uid?r.winner:r.uid
   }
   return ttLooks('youth',uid,seats,q.look)
 }

 if(op==='who')return {account:account(uid)};
 if(op==='talkAI'){
  // 2026-12-18 用户撤掉“先同意才交给模型”、每小时 180 次和全站每天 6000 次；留每分钟的防刷。
  valid(!desk.operator(uid)&&!live.guest(uid)&&Number.isSafeInteger(q.sid)&&get("SELECT 1 FROM member WHERE sid=? AND uid=? AND role IN ('a','b','c','d')",q.sid,uid),'请先登录互助空间')
  allowRate('talkAI'+uid,18);allowRate('talkAIip'+ip,60)
  return {turn:await talkAI.understand(q)}
 }
 if(op==='talkVoice'){
  valid(q.voice==='xiaoq-v1'&&q.consent===true,'请先选择小Q童声');
  valid(!desk.operator(uid)&&Number.isSafeInteger(q.sid)&&get("SELECT 1 FROM member WHERE sid=? AND uid=? AND role IN ('a','b','c','d')",q.sid,uid),'请先登录互助空间');
  allowRate('talkVoice'+uid,18);allowRate('talkVoiceIP'+ip,50);
  return xiaoqVoice.read(q.text,uid)
 }
 if(op==='logoutAll'){
  // 管理员：结束自己在所有设备上的登录（含本机）。
  valid(desk.operator(uid),'需要管理员权限');
  run('DELETE FROM session WHERE uid=?',uid);campus.geo.forget(hash(token));
  cookie(res,'',0,req.headers['x-tt13-pair']);return {out:true}
 }
 if(op==='rename'){
  // 管理员改自己的登录账号名：要当前密码；改完所有设备重新登录。操作记录只留前两位加星号。
  valid(desk.operator(uid),'需要管理员权限');
  allowRate('auth'+ip,40);allowRate('rename'+uid,10);valid(jobs<4,'请稍后重试');
  const login=String(q.login||'').trim().toLowerCase();
  valid(/^[a-z][a-z0-9_]{3,19}$/.test(login),'账号用 4 至 20 位字母、数字或下划线，字母开头');
  valid(typeof q.password==='string'&&q.password.length>=1&&q.password.length<=96,'请填当前密码');
  const me=get('SELECT login,salt,digest FROM user WHERE id=?',uid);
  valid(login!==me.login,'新账号和现在的一样');
  ++jobs;let buf;
  try{buf=await derive(q.password,me.salt,64,{N:16384,r:8,p:1})}finally{--jobs}
  valid(crypto.timingSafeEqual(buf,Buffer.from(me.digest,'hex')),'当前密码不正确');
  const mask=v=>v.slice(0,2)+'***';
  txn(()=>{
   valid(get('SELECT digest FROM user WHERE id=?',uid).digest===me.digest,'请重新登录');
   valid(!get('SELECT 1 FROM user WHERE login=? AND id<>?',login,uid),'这个账号名已被使用，换一个');
   run('UPDATE user SET login=? WHERE id=?',login,uid);
   run('DELETE FROM session WHERE uid=?',uid);
   run('INSERT INTO desklog(at,kind,target,who) VALUES(?,?,?,?)',Date.now(),'改了账号名 '+mask(me.login)+' → '+mask(login),uid,uid);
  });
  cookie(res,'',0,req.headers['x-tt13-pair']);return {out:true,renamed:true}
 }
 if(op==='landmarks'){
  valid(desk.operator(uid),'仅限管理员');
  allowRate('landmark'+uid,30);
  return campus.geo.marks(uid,q)
 }
 if(op==='locate'||op==='alerts'||op==='mapPickup'){
  valid(!live.guest(uid)&&!desk.operator(uid)&&get("SELECT 1 FROM member WHERE sid=? AND uid=? AND role IN ('a','b','c','d')",Number(q.sid),uid),'请使用同学身份');
  if(op==='alerts')return campus.alerts.device(uid,hash(token),q);
  allowRate('location'+uid,30);
  const lookup=op==='mapPickup'||(q.command==='start'&&q.amap===true)
  if(lookup){
   valid(q.consent===true&&q.amap===true,'需单独同意高德定位');
   allowRate('mapArea'+uid,5);
   if(op==='mapPickup')return {area:await mapArea(campus.geo.fix(q.fix,Date.now()))}
  }
  return campus.geo.location(uid,hash(token),q,lookup?mapArea:null)
 }
 if(op==='orderTrace'){valid(desk.staff(uid),'需要管理员权限');allowRate('trace'+uid,90);return campus.alerts.trace.order(q)}
 if(op==='ledger'){
  valid(desk.staff(uid),'需要管理员权限');allowRate('ledger'+uid,30);
  const r=campus.alerts.trace.ledger(q);
  // 导出算一次查看全量数据：管理员和只读查看都能导出，记进操作日志（只记筛选条件和条数）。
  if(q.all===true)run('INSERT INTO desklog(at,kind,target,who) VALUES(?,?,?,?)',Date.now(),'导出积分账本：最近 '+r.days+' 天'+(/^[一-龥a-zA-Z0-9]{1,20}$/.test(r.find)?'，筛选“'+r.find+'”':'')+'，'+r.rows.length+' 条',0,uid);
  return r
 }
 if(op==='userAlerts'){valid(desk.staff(uid),'需要管理员权限');allowRate('trace'+uid,90);return campus.alerts.trace.userAlerts(q)}
 if(op==='today'){valid(desk.staff(uid),'需要管理员权限');allowRate('today'+uid,40);return campus.alerts.trace.today()}
 if(op==='canteen'||op==='canteenAdmin'){allowRate('canteen'+uid,240);return canteen.api(uid,q)}
 if(mediate.ops.includes(op)){allowRate('mediate'+uid,240);return mediate.api(uid,q)}
 if(['feedback','feedbackMore','ticketFile','ticketFileGet','tickets','readReply','desk','extract','voiceLog','manage','addUser','ticketReply','modelToggle','addViewer','rules','userLimit'].includes(op))return desk.process(uid,{...q,fresh:newDB});
 valid(!desk.staff(uid),'请使用普通账号进入互助');
 if(op==='palVoice'){
  // 豚豚圆桌一句一句读、衣橱试听：和助手同一个小Q童声（D-031）。只收要读的那句文字，和助手共用每人每天的字数上限。
  allowRate('palVoice'+uid,40);allowRate('palVoiceIP'+ip,80);
  return xiaoqVoice.read(q.text,uid)
 }
 if(op==='pal'){
    allowRate('pal'+uid,240)
    const result=await pal.handle(uid,q)
    if(result&&typeof result==='object'&&(result.people||result.list||result.batch)){
      const seats={}
      const link=a=>{
        const agent=a?.agent
        const part=typeof agent==='string'&&/^(pal|owner):([0-9]{1,14})$/.exec(agent)
        if(part)seats[agent]=Number(part[2])
      }
      const list=items=>Array.isArray(items)?items:[]
      for(const row of list(result.list))link(row)
      for(const task of [...list(result.batch),...list(result.inbox),...Object.values(result.talks||{})]){
        if(!task)continue
        for(const m of list(task.talk)){link(m?.from);link(m?.to)}
        for(const a of list(task.cands))link(a)
      }
      return {...result,ttSeats:ttLooks('youth',uid,seats)}
    }
    return result
   }
 if(op==='guard'){allowRate('guard'+uid,240);return guard.handle(uid,q)}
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
const {personal}=require('./personal.mjs')
const web=http.createServer((req,res)=>personal(req,res,async()=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(!prod&&req.method==='GET'&&['/saig/13/live.html','/saig/13/qr.js','/saig/13/admin.html','/saig/13/mediate.html'].includes(req.url)){
  res.setHeader('Content-Type',req.url.endsWith('.js')?'text/javascript;charset=utf-8':'text/html;charset=utf-8');return res.end(compile(path.basename(req.url)))
 }
 if(!prod&&req.method==='GET'&&req.url==='/saig/13/phone.png'){res.setHeader('Content-Type','image/png');return res.end(fs.readFileSync(path.join(PAGES,'phone.png')))}
 if(!prod&&req.method==='GET'&&/^\/saig\/13\/step-[1-5]\.png$/.test(req.url)){
  const file=path.basename(req.url);
  for(const f of [path.join(PAGES,file)])if(fs.existsSync(f)){res.setHeader('Content-Type','image/png');return res.end(fs.readFileSync(f))}
 }
 if(!prod&&req.method==='GET'&&['/saig/13/small.png','/saig/13/app.png','/saig/13/app.webmanifest','/saig/13/guide.pdf','/saig/13/flow.pdf'].includes(req.url)){
  const f=path.join(PAGES,path.basename(req.url));if(fs.existsSync(f)){res.setHeader('Content-Type',f.endsWith('.png')?'image/png':f.endsWith('.pdf')?'application/pdf':'application/manifest+json');return res.end(fs.readFileSync(f))}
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
 if(!['/saig/13/api','/saig/13/voice'].includes(req.url)||req.method!=='POST'||req.headers['x-tt13']!=='1'||(prod&&!['https://js-sfhy.com','https://www.js-sfhy.com','https://tuntun13.jidingding.cn'].includes(req.headers.origin))){res.statusCode=403;res.end('{}');return}
 try{
  if(req.url==='/saig/13/voice'){res.end(JSON.stringify(await desk.speech(req,res)));return}
  // 问题反馈的截图单独放宽到约 700 KB（带 X-TT13-File 头，只许 ticketFile），其余请求仍是 4096 字。
  const cap=req.headers['x-tt13-file']==='1'?730000:4096
  let body='';req.setEncoding('utf8');for await(const part of req){body+=part;valid(body.length<=cap,'请求过长')}
  const q=JSON.parse(body)
  if(cap>4096)valid(q?.op==='ticketFile','请求无效')
  const result=await api(req,res,q)
  try{keep(req,res)}catch{}
  if(Buffer.isBuffer(result)){
   res.setHeader('Content-Type','audio/mpeg');res.setHeader('Content-Length',result.length)
   return res.end(result)
  }
  res.end(JSON.stringify(result))
 }catch(e){res.statusCode=400;const msg=/^[\u4e00-\u9fa5]/.test(e.message)?e.message:'操作未完成，请稍后重试';res.end(JSON.stringify({err:msg}))}
}));
setInterval(()=>{
 const now=Date.now();for(const r of all('SELECT id,data FROM space WHERE due>0 AND due<=? LIMIT 80',now)){
  try{const s=JSON.parse(r.data);if(settleDue(s,now).length)persist(r.id,s)}catch{console.error('Settlement requires review')}
 }
},1000).unref();
setInterval(()=>{const t=Date.now();run('DELETE FROM session WHERE expires<=?',t);run('DELETE FROM invitation WHERE expires<=?',t);run('DELETE FROM scanpass WHERE expires<=?',t);run('DELETE FROM request WHERE at<?',t-86400000);for(const [k,v] of calls)if(v.expires<t)calls.delete(k)},60000).unref();
setInterval(()=>{try{live.clean(Date.now())}catch{console.error('Live cleanup failed')}},60000).unref();
web.listen(Number(process.env.PORT||8833),'127.0.0.1',()=>console.log('Ready'));
module.exports=web;
module.exports.pal=pal;
module.exports.guard=guard;

