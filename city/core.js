'use strict';
const users={a:'小禾',b:'阿远',c:'可可',d:'小川',m:'林老师'};
const people=['a','b','c','d'];
const topics=['取快递','带餐','借还书','打印','其他'];
const status={wait:'待接单',taken:'进行中',sent:'待确认',review:'调解中',paid:'已放款',back:'已退回'};
// 调解案件：待受理 → 处理中 ⇄ 等补充材料 → 已裁决。案件跟订单存在同一份账本里，服务端另建只增不改的索引和日志。
const caseStates={open:'待受理',work:'处理中',wait:'等补充材料',done:'已裁决'};
const caseLimit={accept:43200000,handle:172800000,ask:[2,12,24,48]};
const sideName={send:'发单方',take:'接单方',both:'双方'};
const fee=n=>(n/100).toFixed(2).replace(/\.?0+$/,''),day=t=>new Date(t+28800000).toISOString().slice(0,10);
const time=t=>new Date(t+28800000).toISOString().slice(5,19).replace('T',' ');
const sn=o=>'TT'+String(o.id).padStart(4,'0');
const open=o=>o.state!=='paid'&&o.state!=='back';
const rows=s=>Object.values(s.orders).sort((a,b)=>b.last-a.last||b.id-a.id);
const involved=(o,u)=>o.a===u||o.b===u;
const usage=(s,u,t)=>rows(s).reduce((v,o)=>v+(o.a===u&&day(o.at)===day(t)&&o.state!=='back'?o.n:0),0);
const remain=(s,u,t)=>Math.max(0,s.wallet[u].daily-usage(s,u,t));
const valid=(x,err)=>{if(!x)throw Error(err)};
function points(x){
 const v=String(x??'').trim();valid(/^\d{1,5}(\.\d{1,2})?$/.test(v),'积分要大于零，最多两位小数');
 const [a,b='']=v.split('.'),n=Number(a)*100+Number(b.padEnd(2,'0'));valid(n>0,'积分要大于零');return n;
}
function words(x,len=90){
 valid(typeof x==='string'&&x.trim()&&x.trim().length<=len,'请填写 1 到 '+len+' 个字');
 const v=x.trim();valid(!/(?:\d[\s-]*){7,}|@|https?:\/\/|身份证号|银行卡号|手机号码是|宿舍号是|密码是|\bsk-[a-z0-9]/i.test(v),'请勿填写联系方式、证件或隐私信息');return v
}
const newDB=()=>({version:2,rev:0,orders:{},wallet:Object.fromEntries(people.map(u=>[u,{cash:20000,hold:0,cap:5000,daily:15000}])),events:[],chats:{},notes:[],epoch:0});
function canpay(s,u,n,t){
 const w=s.wallet[u];valid(n<=w.cap,'单笔最多 '+fee(w.cap)+' 积分');valid(n<=remain(s,u,t),'今日只剩 '+fee(remain(s,u,t))+' 积分可用');valid(n<=w.cash,'可用积分不足，剩余 '+fee(w.cash));
}
function move(s,o,kind,who,t,note=''){
 const w=s.wallet[o.a],r=o.campus?{cash:0,hold:0}:s.wallet[o.b],n=o.n;
 const rules={
  create:['wait','下单冻结',o.a,'hold'],take:['taken','接下互助'],send:['sent','标记送达'],
  pay:['paid','确认放款','hold',o.b],timeout:['back','超时退回','hold',o.a],advance:['wait','演示快进'],
  dispute:['review','转交人工'],refund:['back','裁定退回','hold',o.a],release:['paid','裁定放款','hold',o.b]
 };
 const [state,label,from='',to='']=rules[kind];
 if(from==='hold'){valid(w.hold>=n,'冻结账目异常');w.hold-=n;if(!o.campus||to===o.a)s.wallet[to].cash+=n}
 if(to==='hold'){w.cash-=n;w.hold+=n}
 o.state=state;o.last=t;
 const e={id:o.id,seq:s.events.length+1,t,kind,label,who,n:from?n:0,from,to,note,ac:w.cash,ah:w.hold,bc:r.cash,bh:r.hold};
 s.events.push(e);s.rev++;return o.id
}
function sideOf(o,u){return u===o.a?'send':u===o.b?'take':u==='m'?'m':''}
function caseLog(o,t,k,by,note='',uid=0){const c=o.case,e={t,k,by,note};if(uid)e.uid=uid;c.log.push(e);c.last=t;o.last=Math.max(o.last||0,t)}
const asked=c=>c.ask?c.ask.to==='both'?['send','take']:[c.ask.to]:[];
function caseTick(s,t){
 const ids=[];
 for(const o of Object.values(s.orders)){
  const c=o.case;if(!c||c.st==='done')continue;
  if(c.st==='wait'&&t>=c.ask.due){
   c.ask.miss=asked(c).filter(k=>!c.ask.got[k]);c.st='work';
   caseLog(o,c.ask.due,'nores','system',c.ask.miss.map(k=>sideName[k]).join('、')+'未在截止时间前补充，转回调解员按已有记录处理');ids.push(o.id)
  }
  if((c.st==='open'||c.st==='work')&&t>=c.due&&c.late!==c.st+c.due){
   c.late=c.st+c.due;caseLog(o,c.due,'late','system',c.st==='open'?'超过 '+caseLimit.accept/3600000+' 小时无人受理':'受理后超过 '+caseLimit.handle/3600000+' 小时未裁决');ids.push(o.id)
  }
 }
 if(ids.length)s.rev++;return ids
}
function caseInfo(o,u){
 const c=o.case;if(!c)return null;
 const side=sideOf(o,u),mine=c.st==='wait'&&asked(c).includes(side)&&!c.ask.got[side],at=v=>time(v).slice(0,11);
 const text=c.st==='open'?'已进入调解队列，等待调解员受理（'+at(c.due)+' 前）':
  c.st==='work'?(c.mod||'调解员')+' 正在处理，预计 '+at(c.due)+' 前裁决'+(c.ask?.miss?.length?'。'+c.ask.miss.map(k=>sideName[k]).join('、')+'未按时补充':''):
  c.st==='wait'?(mine?'请在 '+at(c.ask.due)+' 前在调解记录里补充：'+c.ask.text:'正在等'+sideName[c.ask.to]+'在 '+at(c.ask.due)+' 前补充'):
  (o.state==='paid'?'裁决：积分付给接单方':'裁决：积分退回发单方')+'。理由：'+o.ruling;
 return {st:c.st,label:caseStates[c.st],text,mine,mod:c.mod||''}
}
function expireWaiting(s,o,t){
 if(o.state!=='wait'||o.due>t)return false;
 move(s,o,'timeout','system',o.due,'到期无人接单，积分原路退回');return true
}
function settleDue(s,t){
 const ids=[];for(const o of rows(s))if(expireWaiting(s,o,t))ids.push(o.id);
 return ids
}
function auditAll(s){
 const w=Object.fromEntries(people.map(u=>[u,{cash:20000,hold:0}]));
 const per={},received=new Set();let ok=true,net=0;
 for(const e of s.events){
  if(e.kind==='campusIncome'){
   const b=w[e.to];
   if(!b||!Number.isSafeInteger(e.n)||e.n<=0||received.has(e.id)||e.id<=1000000){ok=false;continue}
   received.add(e.id);b.cash+=e.n;net+=e.n;
   if(b.cash!==e.bc||b.hold!==e.bh)ok=false;
   continue
  }
  const o=s.orders[e.id],a=w[o.a],b=o.campus?{cash:0,hold:0}:w[o.b],j=per[o.id]??={f:0,p:0,r:0};
  if(e.n){
   if(e.n!==o.n||!Number.isSafeInteger(e.n)||e.n<=0)ok=false;
   if(e.kind==='create'){a.cash-=o.n;a.hold+=o.n;j.f+=o.n;if(e.from!==o.a||e.to!=='hold')ok=false}
   else if(['release','pay'].includes(e.kind)){a.hold-=o.n;if(o.campus)net-=o.n;else b.cash+=o.n;j.p+=o.n;if(e.to!==o.b||e.from!=='hold')ok=false}
   else if(['timeout','refund'].includes(e.kind)){a.hold-=o.n;a.cash+=o.n;j.r+=o.n;if(e.to!==o.a||e.from!=='hold')ok=false}
   else ok=false;
  }
  if(a.cash!==e.ac||a.hold!==e.ah||b.cash!==e.bc||b.hold!==e.bh||a.hold<0||a.cash<0)ok=false
 }
 for(const o of rows(s)){
  const x=per[o.id];if(!x){ok=false;continue}
  x.h=open(o)?o.n:0;x.ok=x.f===o.n&&x.p===(o.state==='paid'?o.n:0)&&x.r===(o.state==='back'?o.n:0)&&x.f===x.p+x.r+x.h;
  if(!x.ok)ok=false
 }
 let sum=0;
 for(const u of people){const b=s.wallet[u];if(w[u].cash!==b.cash||w[u].hold!==b.hold)ok=false;sum+=b.cash+b.hold}
 return {ok:ok&&sum===80000+net,sum,per}
}
function doAction(s,u,q,t){
 valid(Object.hasOwn(users,u)||(s.orders[q.id]?.campus&&u===s.orders[q.id].b),'请先选择身份');const m=q.type,o=s.orders[q.id],w=s.wallet[u];
 if(m==='limits'){
  valid(w,'请切换到同学身份');const cap=points(q.cap),daily=points(q.daily);
  valid(cap<=5000,'单笔上限不能超过 50 积分');s.notes.push({t,u,cap,daily});Object.assign(w,{cap,daily});s.rev++;return
 }
 if(m==='new'){
  valid(w&&people.includes(q.b)&&q.b!==u,'请选择另一位同学');valid(topics.includes(q.cat),'请选择任务类型');
  valid([10,60,300,900,1800,3600,7200,21600].includes(q.ttl),'请选择有效的接单时限');
  valid(Object.keys(s.orders).length<300,'互助记录已满，请新开一个体验空间');
  const n=points(q.value);canpay(s,u,n,t);
  const id=Object.keys(s.orders).length+1;
  const item={id,a:u,b:q.b,n,at:t,due:t+q.ttl*1000,title:words(q.title,34),desc:q.desc?.trim()?words(q.desc,110):'',cat:q.cat};
  s.orders[id]=item;return move(s,item,'create',u,t)
 }
 if(m==='ask'&&!q.id){valid(w,'请切换到同学身份');chatReply(s,u,null,q,t);return 0}
 valid(o&&(involved(o,u)||u==='m'&&o.reason),'找不到这笔互助单');
 if(m==='ask'){valid(w,'请切换到同学身份');chatReply(s,u,o,q,t);return o.id}
 if(m==='message'){
  valid(open(o),'订单已结束');valid(o.state==='review'||involved(o,u),'只有订单双方可以留言');
  const log=o.thread??=[];valid(log.length<(o.reason?100:45),'沟通记录已满');const c=o.case,side=sideOf(o,u),entry={u,t,text:words(q.text,150)};
  if(u==='m'&&q.mod){valid(c&&c.owner===q.mod.uid&&(c.st==='work'||c.st==='wait'),'请先受理这个案件');entry.name=q.mod.name}
  log.push(entry);o.last=t;
  if(c&&u==='m')caseLog(o,t,'note','m',entry.text,q.mod?.uid);
  if(c&&c.st==='wait'&&asked(c).includes(side)&&!c.ask.got[side]){
   c.ask.got[side]=t;caseLog(o,t,'reply',side,entry.text);
   if(asked(c).every(k=>c.ask.got[k])){c.st='work';caseLog(o,t,'resume','system','补充已收齐，回到调解员处理')}
  }
  s.rev++;return o.id
 }
 valid(open(o),'此单已结清，无需重复操作');
 valid(o.state!=='wait'||t<o.due,'已经超过接单时限');
 const isA=o.a===u,isB=o.b===u;
 if(m==='advance'){
  valid(isA&&o.state==='wait','只有发单人能快进待接单的订单');
  valid(q.expectedDue===o.due,'接单时限已变化，请核对后重试');
  valid(q.mode==='15min'||q.mode==='expiry','请选择快进时间');
  const previous=o.due;
  o.originalDue??=previous;
  o.due=q.mode==='expiry'?t:Math.max(t,previous-900000);
  move(s,o,'advance',u,t,(q.mode==='expiry'?'快进至到期':'快进 15 分钟')+' · 原截止 '+time(previous)+'，新截止 '+time(o.due));
  expireWaiting(s,o,t);return o.id
 }
 if(m==='take')valid(isB&&o.state==='wait','请由受邀同学接单');
 else if(m==='send')valid(isB&&o.state==='taken','请由接单人确认送达');
 else if(m==='pay')valid(isA&&o.state==='sent','请由发单人收到后确认');
 else if(m==='dispute'){
  valid((isA||isB)&&['taken','sent'].includes(o.state),'当前无法发起争议');
  o.reason=words(q.text,150);o.by=u;(o.thread??=[]).push({u,t,text:o.reason,issue:true});
  o.case={st:'open',at:t,due:t+caseLimit.accept,log:[]};caseLog(o,t,'open',sideOf(o,u),o.reason);
  return move(s,o,m,u,t,o.reason)
 }else if(m==='accept'||m==='askMore'||m==='unassign'){
  const c=o.case,mod=q.mod||{uid:0,name:users.m};valid(u==='m'&&o.state==='review'&&c&&c.st!=='done','案件已结束');
  if(m==='accept'){
   valid(c.st==='open','案件已被其他调解员受理');
   Object.assign(c,{st:'work',owner:mod.uid,mod:mod.name,took:t,due:t+caseLimit.handle});caseLog(o,t,'accept','m',mod.name+' 受理',mod.uid)
  }else if(m==='askMore'){
   valid(c.st==='work'&&c.owner===mod.uid,'只有受理人能要求补充');
   valid(['send','take','both'].includes(q.to),'请选择向谁提问');valid(caseLimit.ask.includes(q.hours),'请选择截止时间');
   const text=words(q.text,120),log=o.thread??=[];valid(log.length<100,'沟通记录已满');
   c.st='wait';c.ask={to:q.to,text,at:t,due:t+q.hours*3600000,got:{}};
   log.push({u:'m',t,text:'请'+sideName[q.to]+'在 '+time(c.ask.due).slice(0,11)+' 前补充：'+text,name:mod.name,ask:true});
   caseLog(o,t,'ask','m',sideName[q.to]+' · '+q.hours+' 小时内 · '+text,mod.uid)
  }else{
   valid(q.admin||c.owner===mod.uid,'只有受理人能退回队列');
   const why=words(q.text,80);Object.assign(c,{st:'open',owner:0,mod:'',due:t+caseLimit.accept});c.ask=null;
   caseLog(o,t,'unassign',q.admin?'admin':'m',why,mod.uid)
  }
  s.rev++;return o.id
 }else if(m==='refund'||m==='release'){
  valid(u==='m'&&o.state==='review','仅调解员能处理未结争议');
  const c=o.case,mod=q.mod;
  if(c){valid(c.st!=='done','已裁决，不能再改');if(mod)valid((c.st==='work'||c.st==='wait')&&c.owner===mod.uid,'请先受理，只能由受理人裁决')}
  o.ruling=words(q.text,150);
  if(c){
   valid(o.ruling.length>=5,'裁决理由至少写 5 个字');
   // 裁决结果和理由只存在订单本身（state、ruling），案件只记时间和状态。
   Object.assign(c,{st:'done',ruled:t});if(!c.mod)c.mod=mod?.name||users.m;
   caseLog(o,t,'rule','m',(m==='release'?'积分付给接单方':'积分退回发单方')+' · '+o.ruling,mod?.uid);
   (o.thread??=[]).push({u:'m',t,text:'裁决：'+(m==='release'?'积分付给接单方':'积分退回发单方')+'。理由：'+o.ruling,name:c.mod,verdict:true})
  }
  return move(s,o,m,u,t,o.ruling);
 }else throw Error('无效操作');
 return move(s,o,m,u,t)
}
function seed(t){
 const s=newDB();let tick=0;
 function job(a,b,title,cat,value,minutes,path,desc,ttl=1800){
  const at=t-minutes*60000;
  const id=doAction(s,a,{type:'new',title,cat,value,b,ttl,desc},at);
  for(const [i,z] of path.entries()){
   const [type,text]=z.split('|');const u=({take:b,send:b,pay:a,dispute:a,refund:'m',release:'m',message:b})[type];
   if(type==='timeout')settleDue(s,at+ttl*1000);else doAction(s,u,{id,type,text},at+(i+1)*45000)
  }return id
 }
 const past=[
 ['a','b','帮带一杯热豆浆',1,3],['c','a','还两本建筑图册',2,7],['a','d','取校园文创帆布袋',0,8],
 ['b','a','打印社团签到表',3,5],['a','c','南门取快递',0,4],['d','a','帮拿一份早餐',1,6],
 ['a','b','图书馆还书',2,5],['a','d','取实验报告',3,8],['c','a','帮取一份小馄饨',1,6.5],
 ['a','b','取体育馆的羽毛球拍',4,7],['b','a','帮取两件包裹',0,8],['a','c','帮取画展门票',4,3.5],
 ['d','a','借阅设计年鉴',2,8],['a','d','打印期末复习提纲',3,6]
 ];
 past.forEach(([a,b,title,i,v],k)=>job(a,b,title,topics[i],v,1440*(8-Math.floor(k/2))+k,k===4||k===13?['timeout']:k===9?['take','send','dispute|球拍少了一支，麻烦核对。','refund|双方确认未完成，退回发单人。']:['take','send','pay'],''));
 job('a','b','帮带一份热干面','带餐',8,104,['take','send','pay'],'少辣，不要葱，食堂门口见。');
 job('a','d','取一份社团海报','打印',6,62,['timeout'],'彩色印刷两份。',900);
 job('a','c','帮领两袋社团物料','其他',10,39,['take','send','dispute|约好两袋物料，只收到一袋，能帮忙核实吗？','message|我再去领物处核实一下第二袋。'],'活动室门口交接，麻烦核对袋数。');
 job('d','a','帮取南门快递','取快递',5,22,['take'],'小件书箱，送到图书馆服务台。');
 job('a','b','帮取图书馆预约书','借还书',12,13,['take','send'],'一楼自取架的两本设计图册，送到阅览室入口。');
 job('b','a','帮带一份番茄鸡蛋饭','带餐',6,2,[],'食堂二楼窗口，打包带到球场看台。',7200);
 valid(auditAll(s).ok,'示例账本异常');return s
}
function subset(s,u){
 const orders={},ids=new Set();
 for(const o of rows(s))if(involved(o,u)||u==='m'&&o.reason){orders[o.id]=o;ids.add(o.id)}
 const a=auditAll(s),per={};for(const id of ids)per[id]=a.per[id];
 const events=s.events.filter(e=>e.kind!=='campusIncome'&&ids.has(e.id)).map(e=>{
  const o=orders[e.id];return {seq:e.seq,id:e.id,t:e.t,kind:e.kind,label:e.label,who:e.who,n:e.n,from:e.from,to:e.to,note:e.note,cash:u===o.a?e.ac:u===o.b?e.bc:null,hold:u===o.a?e.ah:u===o.b?e.bh:null}
 });
 return {rev:s.rev,epoch:s.epoch,orders,events,wallet:{[u]:s.wallet[u]},audit:{ok:a.ok,sum:a.sum,per},chats:s.chats[u]||{},notes:s.notes.filter(n=>n.u===u)}
}
