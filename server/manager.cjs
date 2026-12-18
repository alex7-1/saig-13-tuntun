'use strict';
const crypto=require('node:crypto');
module.exports=function({db,run,all,get,txn,hash,salt,derive,valid,allowRate,sessionToken}){
 db.exec("CREATE TABLE IF NOT EXISTS operators(uid INTEGER PRIMARY KEY REFERENCES user(id));CREATE TABLE IF NOT EXISTS blocked(uid INTEGER PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE);CREATE TABLE IF NOT EXISTS desklog(id INTEGER PRIMARY KEY,at INTEGER,kind TEXT,target INTEGER);CREATE TABLE IF NOT EXISTS tickets(id INTEGER PRIMARY KEY,uid INTEGER NOT NULL REFERENCES user(id) ON DELETE CASCADE,kind TEXT,area TEXT,description TEXT,status TEXT,reply TEXT,at INTEGER,changed INTEGER,unread INTEGER);CREATE INDEX IF NOT EXISTS ticket_owner ON tickets(uid);CREATE TABLE IF NOT EXISTS model_auth(id INTEGER PRIMARY KEY,token TEXT,enabled INTEGER DEFAULT 1)");
 const operator=id=>!!get('SELECT 1 FROM operators WHERE uid=?',id),blocked=id=>!!get('SELECT 1 FROM blocked WHERE uid=?',id);
 const unread=id=>Number(get('SELECT count(*) n FROM tickets WHERE uid=? AND unread=1',id).n);
 const clean=(t,max=300)=>{valid(typeof t==='string'&&t.trim()&&t.trim().length<=max,'请填写 1 到 '+max+' 个字');
  valid(!/(?:\d[\s-]*){7,}|@|https?:|身份证号|银行卡|密码[是为]|验证码[是为]|(?:sk|sess)-[a-z0-9_-]{6,}/i.test(t),'请隐藏个人资料、取件码或密码');return t.trim()};
 const session=req=>{
  const token=sessionToken(req);
  return token?get('SELECT uid FROM session WHERE id=? AND expires>?',hash(token),Date.now())?.uid:null
 };
 const audit=(kind,target=0)=>run('INSERT INTO desklog(at,kind,target) VALUES(?,?,?)',Date.now(),kind,target);
 const allowed=(uid,sid)=>get("SELECT role FROM member WHERE sid=? AND uid=? AND role IN ('a','b','c','d')",Number(sid),uid);
 let speechBusy=0;
 async function speech(req,res){
  const uid=session(req);valid(uid&&!blocked(uid)&&allowed(uid,req.headers['x-room']),'请先登录互助空间');
  const size=Number(req.headers['content-length']);
  valid(req.headers['content-type']==='audio/wav'&&(!size||size<=850000),'录音请控制在 25 秒内');
  allowRate('voice'+uid,15);allowRate('vip'+req.headers['x-real-ip'],40);
  valid(speechBusy<3,'正在识别其他录音，请稍等几秒');speechBusy++;
  try{
   const data=[];let n=0;for await(const v of req){n+=v.length;valid(n<=850000,'录音请控制在 25 秒内');data.push(v)}
   const body=Buffer.concat(data);valid(body.length>3000&&body.toString('ascii',0,4)==='RIFF'&&body.toString('ascii',8,12)==='WAVE','请说完整一点');
   const r=await fetch('http://127.0.0.1:8834/speech',{method:'POST',body,headers:{'Content-Type':'audio/wav'},signal:AbortSignal.timeout(26500)}).catch(()=>null);
   valid(r,'语音暂时不可用，可以直接打字');valid(r.ok,'没听清，请再说一次或打字输入');
   const {text}=await r.json();valid(text&&typeof text==='string','没听清，请再说一次');return {text}
  }finally{speechBusy--}
 }
 let heartbeat=0,lastError=0,completed=0;const pending=new Map();
 const config=()=>get('SELECT * FROM model_auth WHERE id=1');
 const modelStatus=()=>({linked:!!config(),on:!!config()?.enabled,online:Date.now()-heartbeat<10000,failed:Date.now()-lastError<60000,completed});
 const worker=q=>{
  const conf=config();
  valid(conf&&typeof q.link==='string'&&hash(q.link)===conf.token,'未获授权');
  if(!conf.enabled)return {paused:true};
  heartbeat=Date.now();
  if(q.op==='modelResult'){
   const job=pending.get(q.id);
   if(job){if(!q.fields)lastError=Date.now();else completed++;job.finish(q.fields)}
   return {ok:true}
  }
  const item=[...pending.values()].find(v=>!v.claimed);
  if(!item)return {idle:true};
  item.claimed=true;return {id:item.id,text:item.text,need:item.need,category:item.category}
 };
 async function process(uid,q){
  const op=q.op;
  if(op==='extract'){
   valid(allowed(uid,q.sid),'请先选择互助空间');
   const txt=clean(q.text,160),conf=modelStatus();
   if(!conf.on||!conf.online||!get('SELECT 1 FROM primaryroom WHERE uid=? AND sid=?',uid,q.sid)||pending.size>=3)return {fields:null};
   allowRate('chat'+uid,16);allowRate('daily'+uid,180,86400000);
   const id=salt(),need=['cat','pick','goods','dest','when','value','title'].includes(q.need)?q.need:'cat',category=['取快递','带餐','借还书','打印','其他'].includes(q.category)?q.category:'';
   return await new Promise(resolve=>{
    const finish=fields=>{clearTimeout(timer);pending.delete(id);resolve({fields:fields&&typeof fields==='object'?fields:null})};
    const timer=setTimeout(()=>finish(null),9600);pending.set(id,{id,need,category,text:txt,finish})
   })
  }
  if(op==='tickets'||op==='feedback'||op==='readReply'){
   if(op==='feedback'){
    const area=['青年卡','派单','消息','登录','接单','账本','客服','语音','调解','我的','其他'].includes(q.area)?q.area:'其他';
    const kind=['建议','自动报错','功能问题'].includes(q.kind)?q.kind:'功能问题',desc=clean(q.text),t=Date.now();
    allowRate('feedback'+uid,10);
    const same=get('SELECT id FROM tickets WHERE uid=? AND description=? AND at>?',uid,desc,t-90000);
    if(!same)run("INSERT INTO tickets(uid,kind,area,description,status,reply,at,changed,unread) VALUES(?,?,?,?,'待处理','',?,?,0)",uid,kind,area,desc,t,t)
   }
   if(op==='readReply')run('UPDATE tickets SET unread=0 WHERE uid=? AND id=?',uid,q.id);
   return {tickets:all('SELECT * FROM tickets WHERE uid=? ORDER BY changed DESC LIMIT 80',uid),unread:unread(uid)}
  }
  valid(operator(uid),'需要管理员权限');
  allowRate('staff'+uid,110);
  let issued;
  if(op==='manage'){
   const target=q.target;
   valid(Number.isSafeInteger(target)&&get('SELECT id FROM user WHERE id=? AND NOT EXISTS (SELECT 1 FROM liveguest WHERE uid=user.id)',target)&&!operator(target),'不能操作此账号');
   valid(['停用','启用','退出设备','重置密码'].includes(q.kind),'请选择操作');
   let pass,ns,buf;
   if(q.kind==='重置密码'){
    allowRate('reset'+uid,8);
    pass=crypto.randomBytes(13).toString('base64url')+'8w';ns=salt();buf=await derive(pass,ns,64,{N:16384,r:8,p:1})
   }
   txn(()=>{
    if(q.kind==='停用')run('INSERT OR IGNORE INTO blocked VALUES(?)',target);
    if(q.kind==='启用')run('DELETE FROM blocked WHERE uid=?',target);
    if(q.kind!=='启用'){run('DELETE FROM session WHERE uid=?',target);run('DELETE FROM scanpass WHERE uid=?',target);run('DELETE FROM eventpass WHERE uid=?',target)}
    if(pass){run('UPDATE user SET salt=?,digest=? WHERE id=?',ns,buf.toString('hex'),target);issued={password:pass,login:get('SELECT login FROM user WHERE id=?',target).login}}
    audit(q.kind,target)
   })
  }else if(op==='addUser'){
   allowRate('createStaff'+uid,15);
   const nick=clean(q.nick,10);valid(/^[\u4e00-\u9fa5a-zA-Z0-9]{1,10}$/.test(nick)&&!/\d{6,}/.test(nick),'请用虚拟昵称');
   const password=crypto.randomBytes(12).toString('base64url')+'3a',login='camp'+crypto.randomBytes(5).toString('hex'),ns=salt(),buf=await derive(password,ns,64,{N:16384,r:8,p:1});
   txn(()=>{
    const id=Number(run('INSERT INTO user(login,nick,salt,digest,created) VALUES(?,?,?,?,?)',login,nick,ns,buf.toString('hex'),Date.now()).lastInsertRowid);
    const sid=Number(run('INSERT INTO space(owner,data) VALUES(?,?)',id,JSON.stringify(q.fresh())).lastInsertRowid);
    run("INSERT INTO member VALUES(?,?,'a')",sid,id);audit('新增账号',id)
   });issued={login,password}
  }else if(op==='ticketReply'){
   const status=q.status;valid(['处理中','已回复','已解决'].includes(status),'请选择处理状态');
   const reply=clean(q.text);valid(Number.isSafeInteger(q.id),'工单无效');
   valid(run('UPDATE tickets SET reply=?,status=?,changed=?,unread=1 WHERE id=?',reply,status,Date.now(),q.id).changes,'反馈不存在');audit('处理反馈',q.id)
  }else if(op==='modelToggle'){
   run('UPDATE model_auth SET enabled=? WHERE id=1',q.on?1:0);audit(q.on?'启用模型':'停用模型')
  }else valid(op==='desk','操作无效');
  const members=all("SELECT u.id,u.nick,u.created,(b.uid IS NOT NULL) AS stopped,(SELECT COUNT(*) FROM session ss WHERE ss.uid=u.id AND ss.expires>?) AS devices,(SELECT group_concat(role) FROM member mm WHERE mm.uid=u.id) AS roles,(SELECT m.role FROM primaryroom pr JOIN member m ON pr.uid=m.uid AND pr.sid=m.sid WHERE pr.uid=u.id) AS main FROM user u LEFT JOIN blocked b ON u.id=b.uid WHERE NOT EXISTS (SELECT 1 FROM operators op WHERE op.uid=u.id) AND NOT EXISTS (SELECT 1 FROM liveguest g WHERE g.uid=u.id) ORDER BY u.id DESC LIMIT 500",Date.now());
  return {members,feedback:all('SELECT t.*,u.nick FROM tickets t JOIN user u ON t.uid=u.id ORDER BY t.changed DESC LIMIT 300'),audit:all('SELECT * FROM desklog ORDER BY id DESC LIMIT 60'),model:modelStatus(),issued}
 }
 return {process,operator,blocked,unread,worker,speech}
}
