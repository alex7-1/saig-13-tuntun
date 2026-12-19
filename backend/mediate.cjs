'use strict'
// 调解工作台：管理员任命调解员，全站争议进同一个队列。
// 案件内容和订单存在发单空间的账本里（core.js 的 o.case）；这里建索引、只增不改的日志，并做回避和权限检查。
const high=1000000
module.exports=({db,get,all,run,txn,valid,desk,campus,persist,core})=>{
 const {doAction,auditAll,caseTick,caseStates,caseLimit,users}=core
 db.exec(`CREATE TABLE IF NOT EXISTS mediator(uid INTEGER PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE,active INTEGER NOT NULL DEFAULT 1,since INTEGER NOT NULL,changed INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS dispute(id INTEGER PRIMARY KEY AUTOINCREMENT,sid INTEGER NOT NULL,oid INTEGER NOT NULL,opened INTEGER NOT NULL,state TEXT NOT NULL CHECK(state IN ('open','work','wait','done')),owner INTEGER,due INTEGER NOT NULL,askDue INTEGER,last INTEGER NOT NULL,late TEXT,UNIQUE(sid,oid));
 CREATE INDEX IF NOT EXISTS dispute_queue ON dispute(state,due);
 CREATE TABLE IF NOT EXISTS dispute_log(id INTEGER PRIMARY KEY AUTOINCREMENT,cid INTEGER NOT NULL REFERENCES dispute(id),at INTEGER NOT NULL,actor TEXT NOT NULL,uid INTEGER,kind TEXT NOT NULL,note TEXT);
 CREATE INDEX IF NOT EXISTS dispute_log_case ON dispute_log(cid);
 CREATE TRIGGER IF NOT EXISTS dispute_log_no_update BEFORE UPDATE ON dispute_log BEGIN SELECT RAISE(ABORT,'调解日志不能修改'); END;
 CREATE TRIGGER IF NOT EXISTS dispute_log_no_delete BEFORE DELETE ON dispute_log BEGIN SELECT RAISE(ABORT,'调解日志不能删除'); END;
 CREATE TRIGGER IF NOT EXISTS dispute_done_lock BEFORE UPDATE ON dispute WHEN OLD.state='done' BEGIN SELECT RAISE(ABORT,'已裁决的案件不能修改'); END;
 CREATE TRIGGER IF NOT EXISTS dispute_done_keep BEFORE DELETE ON dispute WHEN OLD.state='done' BEGIN SELECT RAISE(ABORT,'已裁决的案件不能删除'); END;`)
 const active=uid=>!!get('SELECT 1 FROM mediator WHERE uid=? AND active=1',uid)&&!desk.blocked(uid)
 const nick=uid=>get('SELECT nick FROM user WHERE id=?',uid)?.nick||'已注销'
 const deskLog=(kind,target)=>run('INSERT INTO desklog(at,kind,target) VALUES(?,?,?)',Date.now(),kind,target)
 const load=sid=>{const r=get('SELECT data FROM space WHERE id=?',sid);return r&&JSON.parse(r.data)}
 // 裁决结果读订单本身：已放款＝付给接单方，已退回＝退回发单方。
 const verdict=o=>o.case?.st==='done'?(o.state==='paid'?'release':'refund'):''
 const claim=o=>o.campus?get('SELECT * FROM campus WHERE id=?',o.id-high):null
 // 每次空间落库后调用：同步案件索引，日志只追加。日志被截短或改动会让整笔写入失败。
 function index(sid,s){
  for(const o of Object.values(s.orders)){
   const c=o.case;if(!c)continue
   let row=get('SELECT * FROM dispute WHERE sid=? AND oid=?',sid,o.id)
   const askDue=c.st==='wait'?c.ask.due:null
   if(!row){
    run('INSERT INTO dispute(sid,oid,opened,state,owner,due,askDue,last,late) VALUES(?,?,?,?,?,?,?,?,?)',sid,o.id,c.at,c.st,c.owner||null,c.due,askDue,c.last,c.late||null)
    row=get('SELECT * FROM dispute WHERE sid=? AND oid=?',sid,o.id)
   }else if(row.state!==c.st||row.last!==c.last||row.due!==c.due||(row.owner||0)!==(c.owner||0)||(row.late||null)!==(c.late||null)||row.askDue!==askDue){
    run('UPDATE dispute SET state=?,owner=?,due=?,askDue=?,last=?,late=? WHERE id=?',c.st,c.owner||null,c.due,askDue,c.last,c.late||null,row.id)
   }
   const kept=all('SELECT at,kind FROM dispute_log WHERE cid=? ORDER BY id',row.id)
   valid(kept.length<=c.log.length&&kept.every((e,i)=>e.at===c.log[i].t&&e.kind===c.log[i].k),'调解日志不一致，操作未生效')
   for(const e of c.log.slice(kept.length))run('INSERT INTO dispute_log(cid,at,actor,uid,kind,note) VALUES(?,?,?,?,?,?)',row.id,e.t,e.by,e.uid||null,e.k,e.note||'')
  }
 }
 // 旧数据里已在“调解中”但没有案件记录的订单，补建为“待受理”。
 function migrate(){
  const t=Date.now()
  for(const r of all(`SELECT id,data FROM space WHERE data LIKE '%"state":"review"%'`)){
   // 某个旧空间对账不平或数据坏了：跳过它、记一行日志，不能让整个服务起不来，也不改它的数据。
   try{txn(()=>{
    const s=JSON.parse(get('SELECT data FROM space WHERE id=?',r.id).data);let n=0
    for(const o of Object.values(s.orders))if(o.state==='review'&&!o.case){
     o.case={st:'open',at:o.last,due:t+caseLimit.accept,log:[{t:o.last,k:'open',by:o.by===o.a?'send':o.by===o.b?'take':'system',note:(o.reason||'')+'（旧争议补建案件）'}],last:o.last};n++
    }
    if(n){s.rev++;persist(r.id,s)}else index(r.id,s)
   })}catch{console.error('Mediation migration skipped space '+r.id)}
  }
 }
 function parties(sid,o){
  if(o.campus){const r=claim(o);return {send:r?.uid,take:r?.winner,spaces:[sid,r?.wsid].filter(Boolean)}}
  const pick=k=>get('SELECT uid FROM member WHERE sid=? AND role=?',sid,k)?.uid
  return {send:pick(o.a),take:pick(o.b),spaces:[sid]}
 }
 // 回避：本单发单方、接单方，或与他们同在一个互助空间的同学。
 function recuse(uid,sid,o){
  const p=parties(sid,o)
  if(uid===p.send||uid===p.take)return true
  return p.spaces.some(x=>get("SELECT 1 FROM member WHERE sid=? AND uid=? AND role IN ('a','b','c','d')",x,uid))
 }
 // 管理员自己处理时只避开本单双方（管理员不是同学，同空间回避只管调解员）。
 function party(uid,sid,o){const p=parties(sid,o);return uid===p.send||uid===p.take}
 function names(sid,o){
  const p=parties(sid,o)
  return {send:p.send?nick(p.send):'发单方',take:p.take?nick(p.take):o.campus?(o.runner||'无人接单'):'接单方'}
 }
 // 改了发单空间以后，让全校抢单的接单人页面也刷新。
 function touch(o){
  const r=claim(o);if(!r?.wsid||r.wsid===r.sid)return
  const w=load(r.wsid);if(!w)return
  w.rev++;persist(r.wsid,w)
 }
 function summary(row,s,uid,admin){
  const o=s?.orders[row.oid]
  if(!o?.case)return null
  const c=o.case,mine=c.owner===uid,blocked=!admin&&recuse(uid,row.sid,o),t=Date.now()
  const late=(c.st==='open'||c.st==='work')&&t>=c.due
  const item={sid:row.sid,oid:o.id,sn:'TT'+String(o.id).padStart(4,'0'),st:c.st,label:caseStates[c.st],at:c.at,due:c.due,askDue:c.st==='wait'?c.ask.due:null,late,mine,recuse:blocked,n:o.n,last:c.last,mod:c.mod||'',result:verdict(o),campus:!!o.campus}
  if(!blocked){item.title=o.title;item.cat=o.cat;item.reason=o.reason}
  if(admin)item.owner=c.owner||0
  return item
 }
 function queue(uid,admin){
  const t=Date.now()
  sweep(t)
  const rows=all(`SELECT * FROM dispute ORDER BY CASE state WHEN 'open' THEN 0 WHEN 'work' THEN 1 WHEN 'wait' THEN 1 ELSE 2 END,(state='done'),CASE WHEN state='done' THEN -last ELSE due END LIMIT 300`)
  const cache=new Map(),list=[]
  for(const row of rows){
   if(!cache.has(row.sid))cache.set(row.sid,load(row.sid))
   const x=summary(row,cache.get(row.sid),uid,admin);if(x)list.push(x)
  }
  const count=k=>list.filter(x=>x.st===k).length
  const out={list,counts:{open:count('open'),work:count('work'),wait:count('wait'),done:count('done'),late:list.filter(x=>x.late).length},limits:{accept:caseLimit.accept,handle:caseLimit.handle,ask:caseLimit.ask},now:t}
  if(admin)out.mediators=all('SELECT m.uid,m.active,m.since,m.changed,u.nick,(b.uid IS NOT NULL) stopped FROM mediator m JOIN user u ON u.id=m.uid LEFT JOIN blocked b ON b.uid=m.uid ORDER BY m.active DESC,m.since').map(m=>({...m,working:list.filter(x=>x.st!=='done'&&x.owner===m.uid).length}))
  return out
 }
 function detail(uid,admin,sid,oid){
  const row=get('SELECT * FROM dispute WHERE sid=? AND oid=?',sid,oid);valid(row,'找不到这个案件')
  const s=load(sid),o=s?.orders[oid];valid(o?.case,'找不到这个案件')
  valid(admin||!recuse(uid,sid,o),'你与这笔订单的当事人有关，需要回避')
  const c=o.case,who=names(sid,o),label=k=>k===o.a?'发单方':k===o.b?'接单方':k==='m'?'调解员':'系统'
  const side=k=>k==='send'?'发单方':k==='take'?'接单方':k==='m'?'调解员':k==='admin'?'管理员':'系统'
  // 管理员自己处理时，署名写“管理员”，不写成调解员（H1219-16）
  const ops=new Set(c.log.filter(e=>e.uid&&desk.operator(e.uid)).map(e=>nick(e.uid)))
  const audit=auditAll(s),per=audit.per[oid]
  const events=s.events.filter(e=>e.id===oid&&e.kind!=='campusIncome').map(e=>({t:e.t,label:e.label,who:label(e.who),n:e.n,from:e.from==='hold'?'担保':label(e.from),to:e.to==='hold'?'担保':label(e.to),note:e.note||''}))
  let income=null
  if(o.campus){
   const r=claim(o),w=r?.wsid?load(r.wsid):null
   const e=w?.events.find(x=>x.kind==='campusIncome'&&x.id===oid)
   if(e){income={t:e.t,n:e.n};events.push({t:e.t,label:'接单人入账',who:'系统',n:e.n,from:'担保',to:'接单方',note:''})}
  }
  const at=k=>s.events.find(e=>e.id===oid&&e.kind===k)?.t||null
  const alerts={pending:Number(get('SELECT count(*) n FROM notification_job WHERE sid=? AND oid=?',sid,oid)?.n||0)+Number(get("SELECT count(*) n FROM sqlite_master WHERE name='android_job'").n?get('SELECT count(*) n FROM android_job WHERE sid=? AND oid=?',sid,oid).n:0),receipts:null}
  const paidOnce=o.state==='paid'?(o.campus?!!income:true):!income
  return {
   sid,oid,sn:'TT'+String(oid).padStart(4,'0'),
   order:{title:o.title,desc:o.desc||'',cat:o.cat,n:o.n,state:o.state,at:o.at,due:o.due,campus:!!o.campus,pick:o.pick||'',dest:o.dest||'',byTime:o.byTime||''},
   people:who,reason:o.reason,opener:o.by===o.a?'发单方':o.by===o.b?'接单方':'',
   thread:(o.thread||[]).map(e=>({t:e.t,who:e.u==='m'&&ops.has(e.name)?'管理员':label(e.u),name:e.u==='m'?(e.name||'调解员'):e.u===o.a?who.send:e.u===o.b?who.take:'',text:e.text,issue:!!e.issue,ask:!!e.ask,verdict:!!e.verdict})),
   delivery:{taken:at('take'),sent:at('send'),paid:at('pay')||at('release'),back:at('refund')||at('timeout')},
   ledger:{events,ok:audit.ok&&!!per?.ok&&paidOnce,frozen:per?.f||0,held:per?.h||0,paid:per?.p||0,back:per?.r||0},
   alerts,
   case:{st:c.st,label:caseStates[c.st],at:c.at,due:c.due,mod:c.mod||'',mine:c.owner===uid,ask:c.ask||null,result:verdict(o),reason:o.ruling||'',ruled:c.ruled||null,late:(c.st==='open'||c.st==='work')&&Date.now()>=c.due},
   log:all('SELECT at,actor,uid,kind,note FROM dispute_log WHERE cid=? ORDER BY id',row.id).map(e=>({at:e.at,kind:e.kind,note:e.note,actor:e.actor==='m'&&e.uid&&desk.operator(e.uid)?'管理员':side(e.actor)})),
   // 管理员也能自己受理、留言、要求补充和裁决（H1219-16），别人手里的案件仍可退回队列。
   can:((own,busy)=>({accept:c.st==='open'&&!(admin&&party(uid,sid,o)),ask:c.st==='work'&&own,note:busy&&own,rule:busy&&own,unassign:busy&&(own||admin)}))(c.owner===uid,c.st==='work'||c.st==='wait'),
   party:admin&&party(uid,sid,o)
  }
 }
 // 在发单空间里以“调解员”身份执行一步，账本核对通过才落库。
 function step(sid,oid,q,mod,t){
  const s=load(sid),o=s?.orders[oid];valid(o?.case,'找不到这个案件')
  caseTick(s,t)
  const query={...q,id:oid,mod}
  if(o.campus&&(q.type==='refund'||q.type==='release')){
   const r=claim(o);valid(r?.winner,'这笔单还没有接单人')
   campus.settle(r,s,s,sid,'m',query,t)
  }else doAction(s,'m',query,t)
  persist(sid,s);if(o.campus)touch(o)
  return o
 }
 function act(uid,admin,q){
  const sid=Number(q.sid),oid=Number(q.oid),t=Date.now()
  valid(Number.isSafeInteger(sid)&&Number.isSafeInteger(oid),'案件编号无效')
  return txn(()=>{
   const row=get('SELECT * FROM dispute WHERE sid=? AND oid=?',sid,oid);valid(row,'找不到这个案件')
   const s0=load(sid),o0=s0?.orders[oid];valid(o0?.case,'找不到这个案件')
   const mod={uid,name:nick(uid)}
   if(admin&&q.kind==='unassign'&&o0.case.owner!==uid){
    step(sid,oid,{type:'unassign',text:q.text||'管理员退回队列，换人处理',admin:true},mod,t)
    deskLog('案件退回队列',oid)
   }else if(admin){
    // 管理员自己处理：和调解员走同一套受理、补充、留言、裁决规则，只是不按同空间回避。
    valid(!party(uid,sid,o0),'你是这笔订单的当事人，不能自己处理')
    const kinds={accept:'accept',ask:'askMore',note:'message',rule:q.result,unassign:'unassign'}
    const type=kinds[q.kind];valid(type&&(q.kind!=='rule'||['release','refund'].includes(q.result)),'请选择操作')
    step(sid,oid,{type,text:q.text,to:q.to,hours:Number(q.hours)},mod,t)
    run('INSERT INTO desklog(at,kind,target,who) VALUES(?,?,?,?)',t,({accept:'受理争议',ask:'争议要求补充',note:'争议留言',rule:'争议裁决',unassign:'争议退回队列'})[q.kind]+' TT'+String(oid).padStart(4,'0'),0,uid)
   }else{
    valid(!recuse(uid,sid,o0),'你与这笔订单的当事人有关，需要回避')
    const kinds={accept:'accept',ask:'askMore',note:'message',rule:q.result,unassign:'unassign'}
    const type=kinds[q.kind];valid(type&&(q.kind!=='rule'||['release','refund'].includes(q.result)),'请选择操作')
    step(sid,oid,{type,text:q.text,to:q.to,hours:Number(q.hours)},mod,t)
   }
   return detail(uid,admin,sid,oid)
  })
 }
 // 到截止时间的补充请求、超时提醒：在队列读取和定时任务里统一推进。
 function sweep(t){
  for(const row of all("SELECT DISTINCT sid FROM dispute WHERE state<>'done' AND ((state='wait' AND askDue<=?) OR (state IN ('open','work') AND due<=? AND IFNULL(late,'')<>state||due)) LIMIT 50",t,t)){
   try{txn(()=>{const s=load(row.sid);const ids=s?caseTick(s,t):[];if(ids.length){persist(row.sid,s);for(const id of ids)if(s.orders[id].campus)touch(s.orders[id])}})}catch{console.error('Mediation sweep requires review')}
  }
 }
 function setMediator(admin,q){
  const target=Number(q.target)
  valid(Number.isSafeInteger(target)&&get('SELECT 1 FROM user WHERE id=?',target),'找不到这个账号')
  valid(!desk.operator(target),'管理员账号不能当调解员')
  valid(!get('SELECT 1 FROM hall_access WHERE uid=?',target),'扫码临时身份不能当调解员，请用正式账号')
  valid(!get('SELECT 1 FROM liveguest WHERE uid=?',target),'现场体验身份不能当调解员')
  const t=Date.now()
  return txn(()=>{
   if(q.on){
    valid(!desk.blocked(target),'账号已停用，请先启用')
    run('INSERT INTO mediator(uid,active,since,changed) VALUES(?,1,?,?) ON CONFLICT(uid) DO UPDATE SET active=1,changed=excluded.changed',target,t,t)
    deskLog('任命调解员',target)
   }else{
    valid(get('SELECT 1 FROM mediator WHERE uid=? AND active=1',target),'这个账号不是在任调解员')
    run('UPDATE mediator SET active=0,changed=? WHERE uid=?',t,target)
    for(const r of all("SELECT sid,oid FROM dispute WHERE owner=? AND state IN ('work','wait')",target))
     step(r.sid,r.oid,{type:'unassign',text:'调解员已停用，案件退回队列',admin:true},{uid:admin,name:nick(admin)},t)
    deskLog('停用调解员',target)
   }
   return queue(admin,true)
  })
 }
 function api(uid,q){
  // 后台“只读查看”能看队列和全案，不能任何改动。
  const admin=desk.operator(uid),looker=!admin&&!!desk.viewer?.(uid),staff=admin||looker
  valid(staff||active(uid),'你还不是调解员，请联系管理员任命')
  if(q.op==='cases')return {me:{nick:nick(uid),admin:staff,viewer:looker,mediator:!staff},...queue(uid,staff)}
  if(q.op==='case'){const d=detail(uid,staff,Number(q.sid),Number(q.oid));if(looker)d.can={};return d}
  valid(!looker,'只读查看只能看，不能修改')
  if(q.op==='caseAct')return act(uid,admin,q)
  if(q.op==='mediatorSet'){valid(admin,'只有管理员能任命或停用调解员');return setMediator(uid,q)}
  valid(false,'请求无效')
 }
 setInterval(()=>sweep(Date.now()),15000).unref()
 return {index,migrate,api,active,sweep,ops:['cases','case','caseAct','mediatorSet']}
}
