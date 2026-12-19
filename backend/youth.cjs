'use strict'
// 原站管账号、订单和全部资金流水。这个库只存同空间的偏好、邀约和盲评。
// 邀约标识同时用作原站防重号。响应丢失时先核账，绝不换号重下。
const {DatabaseSync}=require('node:sqlite'),{randomBytes}=require('node:crypto')
const fs=require('node:fs'),path=require('node:path')
const policy=fs.readFileSync(path.join(__dirname,'..','frontend','kit','lib','policy.js'),'utf8')
const classify=new Function(policy.split('function blankStore')[0]+'\nreturn classify')()
const {inspect,score}=require('./credit.cjs')
const sites=require('./sites.json')
const id=()=>randomBytes(16).toString('hex')
const valid=(v,m='信息已变化，请刷新再试。')=>{if(!v)throw Object.assign(Error(m),{safe:true,status:400})}
const dayTime=t=>new Date(t+28800000).toISOString().slice(11,16)
const day=t=>new Date(t+28800000).toISOString().slice(0,10)
const tm=x=>/^([01]\d|2[0-3]):[0-5]\d$/.test(x)
const site=name=>sites.find(p=>p.name===name)
const delivery=(v,t)=>{
 const date=day(t)+'T'+v+':00+08:00'
 const stamp=Date.parse(date)
 return stamp<=t?stamp+86400000:stamp
}
const interval=(s,t)=>s.start===s.end|| (s.start<s.end?t>=s.start&&t<s.end:t>=s.start||t<s.end)
const fee=x=>{valid(typeof x==='string'&&/^(?:0|[1-9]\d?)(?:\.\d{1,2})?$/.test(x)&&Number(x)>0&&Number(x)<=50,'请核对跑腿积分。');return Math.round(Number(x)*100)}
const safeText=x=>typeof x==='string'&&/^[\p{Script=Han}a-zA-Z0-9《》·、（） ]{1,18}$/u.test(x)&&!/[0-9零一二三四五六七八九]{5}|微信|电话|联系|号码|课表|寝室|宿舍|验证码|取件码|支付宝|现金|转账|密码|楼下|地址|收款|手机|门禁|隐私|红包|定位|指令|代签|绕过|[元块]钱|[零一二三四五六七八九十\d]元/.test(x)&&classify(x)!=='topic'
const prefs=()=>({on:true,min:0,start:'00:00',end:'00:00',radius:0,block:[],hobby:'',club:''})
const publicInfo=p=>[p.hobby,p.club].filter(Boolean).join(' · ')
const dist=(a,b)=>2*(Math.abs(a.x-b.x)+Math.abs(a.y-b.y))
const isRole=r=>['a','b','c','d'].includes(r)
const taken=o=>['taken','sent','review'].includes(o.state)
const online=new Set()
module.exports=function setup({get,list,has,live}){
 const db=new DatabaseSync(process.env.YOUTH_DB||'/var/lib/saig13-youth/youth.db')
 db.exec(`PRAGMA journal_mode=WAL;PRAGMA busy_timeout=3000;PRAGMA synchronous=FULL;
 CREATE TABLE IF NOT EXISTS prefs(sid INTEGER, uid INTEGER, v TEXT, PRIMARY KEY(sid,uid));
 CREATE TABLE IF NOT EXISTS asks(sid INTEGER, actor TEXT, ref TEXT UNIQUE, since INTEGER, v TEXT,PRIMARY KEY(sid,actor));
 CREATE TABLE IF NOT EXISTS stars(sid INTEGER, oid INTEGER, at INTEGER, actor TEXT, value INTEGER CHECK(value BETWEEN 1 AND 5), rated INTEGER,PRIMARY KEY(sid,oid,at,actor));
 CREATE TABLE IF NOT EXISTS log(sid INTEGER,oid INTEGER,at INTEGER,v TEXT,PRIMARY KEY(sid,oid,at));
 CREATE TABLE IF NOT EXISTS throttle(sid INTEGER,actor TEXT,at INTEGER);`)
 const one=(sql,...args)=>db.prepare(sql).get(...args)
 const many=(sql,...args)=>db.prepare(sql).all(...args)
 const run=(sql,...args)=>db.prepare(sql).run(...args)
 function saveReq(sid,r){
   run('INSERT OR REPLACE INTO asks(sid,actor,ref,since,v) VALUES(?,?,?,?,?)',sid,r.a,r.ref,r.since,JSON.stringify(r))
 }
 function record(sid,r,o){
   const tiny={asked:r.since,count:r.targets.length,yes:r.chosenYes,ok:r.authorized,oid:o.id,at:o.at}
   run('INSERT OR IGNORE INTO log VALUES(?,?,?,?)',sid,o.id,o.at,JSON.stringify(tiny))
   run('DELETE FROM asks WHERE sid=? AND ref=?',sid,r.ref)
 }
 function proof(q){valid(Array.isArray(q.approve)&&['fee','place','meet'].every(k=>q.approve.includes(k)),'请逐项确认积分、地点和见面。')}
 // 现场空间到期后可能复用物理编号。现场组以独立、递增的组号保存附属记录。
 const key=sid=>{
  const g=get('SELECT id,untilAt FROM livepair WHERE sid=?',sid)
  if(g)valid(g.untilAt>Date.now(),'这组体验已结束。')
  return g?-g.id:sid
 }
 setInterval(()=>{
  try{
   for(const table of ['prefs','asks','stars','log','throttle']){
    for(const r of many('SELECT DISTINCT sid FROM '+table+' WHERE sid<0')){
     if(!get('SELECT 1 FROM livepair WHERE id=? AND untilAt>?',-r.sid,Date.now()))run('DELETE FROM '+table+' WHERE sid=?',r.sid)
    }
   }
  }catch{console.error('Pair cleanup deferred')}
 },60000).unref()
 function execute(q,uid,role,room){
  const sid=key(room)
  const t=Date.now()
  valid(isRole(role)&&!has('operators',uid),'请使用同学账号。')
  const roster=Object.fromEntries(list("SELECT role,uid FROM member WHERE sid=? AND role IN ('a','b','c','d')",room).map(x=>[x.role,x.uid]))
  valid(roster[role]===uid)
  const ids=Object.keys(roster)
  const s=JSON.parse(get('SELECT data FROM space WHERE id=?',room).data)
  const orders=Object.values(s.orders)
  const settings=Object.fromEntries(ids.map(k=>[k,JSON.parse(one('SELECT v FROM prefs WHERE sid=? AND uid=?',sid,roster[k])?.v||'null')||prefs()]))
  const blocked=(a,b)=>!roster[a]||!roster[b]||settings[a].block.includes(b)||settings[b].block.includes(a)||has('blocked',roster[b])||has('blocked',roster[a])
  // 校园单只存在发单空间。用原单和抢单索引确定双方，不信任浏览器提交的席位。
  const campus=new Map(list('SELECT id+1000000 AS oid,sid,uid,ar,winner,wsid,wr FROM campus WHERE sid=? OR wsid=?',sid,sid).map(r=>[r.oid,r]))
  const scoped=new Map(orders.map(o=>[o.id,o]))
  for(const r of campus.values()){
   if(r.wsid!==sid||r.sid===sid||roster[r.wr]!==r.winner)continue
   const rec=get('SELECT json_extract(data,?) AS item FROM space WHERE id=?','$.orders."'+r.oid+'"',r.sid)
   if(rec?.item)scoped.set(r.oid,JSON.parse(rec.item))
  }
  const facts=new Map()
  for(const o of scoped.values()){
   if(sid<0&&o.id<=8&&o.desc?.endsWith('（虚拟示例）'))continue
   const r=campus.get(o.id)
   if(o.campus&&(!r||!r.winner||r.ar!==o.a||o.b!=='x'+o.id))continue
   const issuer=o.campus?r.uid:roster[o.a],runner=o.campus?r.winner:roster[o.b]
   if(!issuer||!runner)continue
   const primary=o.campus?r.sid:sid,other=o.campus?r.wsid:sid
   const actor=primary===sid&&issuer===uid?o.a:other===sid&&runner===uid?o.b:null
   const a=primary===sid?o.a:'out'+issuer,b=other===sid?(o.campus?r.wr:o.b):'out'+runner
   const v={}
   if(o.state==='paid')for(const row of many('SELECT actor,value FROM stars WHERE sid=? AND oid=? AND at=?',primary,o.id,o.at))v[row.actor]=row.value
   facts.set(o.id,{primary,actor,v,o,a,b})
  }
  const requests=[]
  for(const row of many('SELECT v FROM asks WHERE sid=?',sid)){
   const r=JSON.parse(row.v)
   if(r.chosen){
    const o=orders.find(o=>o.id>r.base&&o.a===r.a&&o.b===r.chosen&&o.n===r.n&&o.title===r.item&&o.desc===r.desc&&o.at>=r.authorized-1000)
    if(o){record(sid,r,o);continue}
    if(online.has(r.ref)||r.authorized+15000>t){requests.push(r);continue}
    // 不确定上次请求是否被处理，保持原防重号并等待用户手动重新核对。
    delete r.chosen;saveReq(sid,r)
   }
   if(r.expires<=t){run('DELETE FROM asks WHERE sid=? AND ref=?',sid,r.ref);continue}
   for(const x of r.targets)if(x.answer==='yes'&&x.at+120000<=t)x.answer='expired'
   requests.push(r)
  }
  const own=requests.find(r=>r.a===role)
  const rows=()=>inspect([...facts.values()].filter(({o})=>o.state==='paid'||o.state==='back'&&o.reason).map(({o,a,b,v})=>({no:o.id,t:o.last,a,b,ok:o.state==='paid',x:v[o.a],y:v[o.b]})))
  function eligibility(a,b,d){
    const p=settings[b],spot=live(room+'/'+b),start=spot&&site(spot.place)
    const meters=d&&start?dist(start,site(d.from)):null
    let reason=''
    if(blocked(a,b))reason='暂不可邀'
    else if(!p.on)reason='暂停接单'
    else if([...facts.values()].some(x=>x.b===b&&x.o.state==='taken'))reason='正在配送'
    else if(!interval(p,dayTime(t)))reason='暂时没空'
    else if(d&&p.min*100>d.n)reason='积分不合适'
    else if(d&&p.radius>0&&(meters===null||meters>p.radius))reason='不在范围内'
    else if(d){
     const mins=Math.ceil(((meters??0)+dist(site(d.from),site(d.to)))/75)+2
     if(t+mins*60000>d.by||!interval(p,dayTime(t+mins*60000)))reason='时间来不及'
    }
    return {meters:blocked(a,b)?null:meters,reason}
  }
  const current=()=>{const r=requests.find(x=>x.ref===q.ref);valid(r&&!r.chosen&&r.expires>t,'这次邀请已变化或已过期。');return r}
  if(q.op==='settings'){
    const p=q.settings
    valid(p&&typeof p.on==='boolean'&&Number.isInteger(p.min)&&p.min>=0&&p.min<=50&&tm(p.start)&&tm(p.end)&&[0,300,600,1000].includes(p.radius)&&Array.isArray(p.block)&&p.block.length<=3&&p.block.every(k=>k!==role&&ids.includes(k)))
    const hobby=p.hobby||'',club=p.club||''
    valid(['','纸雕','观星','阅读','运动'].includes(hobby)&&['','手作社','读书社','跑步社'].includes(club))
    const value={on:p.on,min:p.min,start:p.start,end:p.end,radius:p.radius,block:[...new Set(p.block)],hobby,club}
    settings[role]=value
    run('INSERT OR REPLACE INTO prefs VALUES(?,?,?)',sid,uid,JSON.stringify(value))
    for(const r of requests)if(!r.chosen){
      for(const x of r.targets)if((r.a===role||x.b===role)&&eligibility(r.a,x.b,r).reason)x.answer='no'
      saveReq(sid,r)
    }
    return {ok:true}
  }
  if(q.op==='search'){
    valid(!own,'你有一份待处理的邀请，请先查看。')
    const d=q.d||{},n=fee(d.fee)
    valid(safeText(d.item)&&d.item.trim()===d.item&&!/账号|口令|密码|姓名|身份证|生日|房间|学号|密码|证件|手机号|手机|座位|邮箱|住址|提示词|系统|(?:[a-zA-Z]|\d){5}|[a-z]{3,}|[零一二三四五六七八九\d ]{5}|^(一份|份|带)?(饭|餐|饭菜|午饭|晚饭|早餐|外卖)$/i.test(d.item),'请先确定餐品，不要填写私人信息。')
    valid(site(d.from)&&site(d.to)&&d.from!==d.to&&tm(d.time)&&[10,60,300,900,1800,3600].includes(d.ttl),'请核对取送地点和时间。')
    const by=delivery(d.time,t)
    valid(day(by)===d.date,'时间发生变化，请重新核对。')
    const w=s.wallet[role]
    valid(n<=w.cash&&n<=w.cap&&n+orders.filter(o=>o.a===role&&o.state!=='back'&&day(o.at)===day(t)).reduce((v,o)=>v+o.n,0)<=w.daily,'超过剩余限额或可用积分。')
    const r={a:role,ref:id(),item:d.item,from:d.from,to:d.to,time:d.time,by,n,ttl:d.ttl,since:t,expires:Math.min(t+300000,by)}
    const credit=rows()
    const only=q.only??''
    valid(only===''||(['a','b','c','d'].includes(only)&&only!==role&&ids.includes(only)),'请重新选择同伴。')
    const options=ids.filter(k=>k!==role&&(!only||k===only)).map(b=>({b,credit:score(credit,b).credit,...eligibility(role,b,r)})).filter(x=>!x.reason)
    options.sort((x,y)=>(x.meters??2000)-(y.meters??2000)||y.credit-x.credit||x.b.localeCompare(y.b))
    r.targets=options.slice(0,3).map(x=>({b:x.b,answer:'wait'}))
    valid(r.targets.length,'暂时没有合适同伴，请核对时间、积分或接单规则。')
    run('DELETE FROM throttle WHERE at<?',t-60000)
    valid(one('SELECT count(*) n FROM throttle WHERE sid=? AND actor=?',sid,role).n<6,'邀请过于频繁，每分钟最多发起六轮。')
    run('INSERT INTO throttle VALUES(?,?,?)',sid,role,t)
    saveReq(sid,r)
    return {ok:true,ref:r.ref}
  }
  if(q.op==='answer'){
    const r=current(),target=r.targets.find(x=>x.b===role)
    valid(target&&['yes','no'].includes(q.answer)&&(target.answer==='wait'||target.answer==='yes'&&q.answer==='no'),'请核对本次邀请。')
    if(q.answer==='yes')valid(!eligibility(r.a,role,r).reason,'请先核对接单规则或送达时间。')
    target.answer=q.answer;target.at=t;saveReq(sid,r)
    return {ok:true}
  }
  if(q.op==='withdraw'){
    const r=current();valid(r.a===role)
    run('DELETE FROM asks WHERE sid=? AND ref=?',sid,r.ref)
    return {ok:true}
  }
  if(q.op==='book'){
    const r=current(),target=r.targets.find(x=>x.b===q.b)
    valid(r.a===role&&target?.answer==='yes'&&!online.has(r.ref),'请等待对方主人同意。')
    valid(q.rev===s.rev&&q.agreed===target.at&&target.at+120000>t,'本次同意已变化或超时，请重新询问。')
    proof(q)
    valid(!eligibility(role,q.b,r).reason,'接单条件已变化，请重新询问。')
    r.chosen=q.b;r.chosenYes=target.at;r.authorized=t;r.base=orders.length
    r.desc=r.from+' → '+r.to+' · '+(day(r.by)===day(t)?'今天 ':'明天 ')+r.time+' 前'
    saveReq(sid,r);online.add(r.ref)
    return {relay:r,scope:sid}
  }
  if(q.op==='rate'){
    const {o,primary,actor}=facts.get(q.oid)||{}
    valid(Number.isSafeInteger(q.oid)&&o?.state==='paid'&&o.at===q.at&&actor,'只有本单双方能在放款后互评。')
    valid(Number.isInteger(q.value)&&q.value>=1&&q.value<=5,'请给出 1 至 5 星。')
    valid(run('INSERT OR IGNORE INTO stars VALUES(?,?,?,?,?,?)',primary,o.id,o.at,actor,q.value,t).changes===1,'本单你已评价。')
    return {ok:true}
  }
  valid(q.op==='youth')
  const credit=rows(),self=score(credit,role)
  const book={},trail={}
  for(const row of many('SELECT * FROM log WHERE sid=?',sid)){
    const o=s.orders[row.oid]
    if(o&&o.at===row.at&&[o.a,o.b].includes(role))trail[o.id]=JSON.parse(row.v)
  }
  for(const {o,actor,v} of facts.values()){
    if(o.state!=='paid'||!actor)continue
    const other=o.a===actor?o.b:o.a,flags=credit.find(x=>x.no===o.id)?.flags||[]
    book[o.id]={mine:v[actor]||0,received:v[actor]?v[other]||0:0,flags}
  }
  const partners={}
  let preview=null
  if(site(q.from)&&site(q.to)&&tm(q.time)&&typeof q.fee==='string'&&/^\d{1,2}(\.\d{1,2})?$/.test(q.fee))preview={from:q.from,to:q.to,n:Math.round(+q.fee*100),by:delivery(q.time,t)}
  for(const k of ids.filter(k=>k!==role)){
   const match=eligibility(role,k,preview)
   partners[k]={...match,unavailable:blocked(role,k),info:blocked(role,k)?'':publicInfo(settings[k]),credit:blocked(role,k)?null:score(credit,k).credit}
  }
  const inbox=requests.filter(r=>r.a!==role&&!r.chosen&&!blocked(role,r.a)).flatMap(r=>{
    const target=r.targets.find(x=>x.b===role)
    if(!target||!['wait','yes'].includes(target.answer))return []
    return [{ref:r.ref,a:r.a,n:r.n,by:r.by,expires:target.answer==='yes'?Math.min(r.expires,target.at+120000):r.expires,answer:target.answer}]
  })
  return {sid:room,role,self,settings:settings[role],partners,inbox,own:own||null,book,trail}
 }
 async function relay(r,q,token,slot,scope){
   const port=Number(process.env.YOUTH_CORE_PORT||8833)
   const action={type:'new',title:r.item,cat:'带餐',desc:r.desc,b:r.chosen,value:String(r.n/100),ttl:r.ttl}
   try{
     const auth=slot?{'x-tt13-pair':slot,cookie:'tt13p'+slot+'='+token}:{cookie:'tt13sid='+token}
     const response=await fetch('http://127.0.0.1:'+port+'/saig/13/api',{method:'POST',redirect:'error',headers:{'content-type':'application/json','x-tt13':'1','origin':'https://js-sfhy.com',...auth},signal:AbortSignal.timeout(5500),body:JSON.stringify({op:'action',sid:q.sid,actor:r.a,rev:q.rev,uuid:r.ref,action})})
     const result=await response.json()
     if(!response.ok){
       if(response.status===400&&!String(result.err).includes('已处理')){delete r.chosen;saveReq(scope,r)}
       valid(false,'账本或邀请有变化，请刷新核对。')
     }
     const o=result.view?.orders?.[result.last]
     valid(o&&o.a===r.a&&o.b===r.chosen&&o.desc===r.desc&&o.n===r.n&&result.sid===q.sid)
     record(scope,r,o)
     return result
   }finally{online.delete(r.ref)}
 }
 function hidden(sid,u,a,v,b){
   sid=key(sid)
   const blocks=k=>JSON.parse(one('SELECT v FROM prefs WHERE sid=? AND uid=?',sid,k)?.v||'null')?.block||[]
   return blocks(u).includes(b)||blocks(v).includes(a)
 }
 return {execute,relay,hidden}
}

