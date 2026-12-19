'use strict';
// 统合骨架：全站共用的叫法、状态、积分和时间写法、身份、底栏、网址和页面登记。
// 规范见 docs/统合/统合-设计.md 第 4 节，接法见 docs/统合/统合-接入说明.md。其他子线只调用，不另写一套。
glyphs.bike='M5.5 14a3.5 3.5 0 1 0 .01 0ZM18.5 14a3.5 3.5 0 1 0 .01 0ZM5.5 17.5 9 9.5h6.5l3 8M9 9.5 7.6 6H5M15.5 9.5 13.8 5H17';
const Shell=(()=>{
 // 同学看得见的叫法。键名是给代码用的，不显示。
 const words={home:'首页',send:'派单',take:'接单',orders:'我的单',me:'我的',inbox:'消息',order:'订单',detail:'订单详情',
  hall:'接单大厅',sendNow:'我要派单',takeNow:'我要接单',mine:'查我的单',points:'积分',ledger:'积分账本',credit:'我的信用',
  learn:'看图教程',admin:'管理后台',mediate:'调解台',cases:'争议单',dispute:'申请调解',feedback:'问题反馈',demo:'离线练习'}
 // 订单状态全站只这 6 个。
 const states={wait:'待接单',taken:'进行中',sent:'待确认',review:'调解中',paid:'已完成',back:'已退回'}
 // 积分以“分”的百分之一存储：1250 显示为 12.5 积分。
 // 积分数字只有一个写法：city/core.js 的 fee()（服务器和页面共用）。这里只是换个好记的名字。
 const num=cents=>fee(Math.round(Number(cents)||0))
 const points=cents=>num(cents)+' 积分'
 const bj=t=>new Date(Number(t)+28800000)
 const clock=t=>bj(t).toISOString().slice(11,16)
 const dayOf=t=>bj(t).toISOString().slice(0,10)
 function when(t,ref=Date.now()){
  if(!t)return ''
  if(dayOf(t)===dayOf(ref))return '今天 '+clock(t)
  if(dayOf(t)===dayOf(ref-86400000))return '昨天 '+clock(t)
  const d=bj(t);return (d.getUTCMonth()+1)+'月'+d.getUTCDate()+'日 '+clock(t)
 }
 function left(ms){
  const n=Math.max(0,Math.ceil(ms/1000)),h=Math.floor(n/3600),p=v=>String(v).padStart(2,'0')
  return '还剩 '+(h?h+':':'')+p(Math.floor(n/60)%60)+':'+p(n%60)
 }
 function span(sec){
  sec=Number(sec)
  if(sec<60)return sec+' 秒'+(sec===10&&!(typeof inMiniApp!=='undefined'&&inMiniApp)?'（演示）':'')
  if(sec<3600)return Math.round(sec/60)+' 分钟'
  return +(sec/3600).toFixed(1)+' 小时'
 }
 // 现在是谁：普通账号、扫码临时身份、现场组、调解员、管理员、离线练习、未登录。
 function identity(){
  if(demo)return {kind:'demo',label:words.demo}
  if(!account)return {kind:'guest',label:''}
  if(account.operator)return {kind:'admin',label:'管理员'}
  if(role==='m')return {kind:'mediator',label:'调解员'}
  if(account.side)return {kind:'scan',side:account.side,label:'扫码体验 · '+(account.side==='send'?'派单':'接单')}
  if(account.group)return {kind:'group',label:'现场第 '+account.group+' 组'}
  return {kind:'account',label:''}
 }
 // 底栏：按身份去掉不能用的栏。每项为 [键, 名字, 图标]，键就是 go: 后面的页面名。
 function tabs(){
  const id=identity()
  if(id.kind==='mediator')return [['home',words.mediate,'people'],['orders',words.cases,'list'],['inbox',words.inbox,'bell'],['me',words.me,'user']]
  if(!hasDispatch())return [['card',words.home,'card'],['home','互助','people'],['orders',words.orders,'list'],['inbox',words.inbox,'bell'],['me',words.me,'user']]
  const all=[['card',words.home,'card'],['send',words.send,'send'],['take',words.take,'bike'],['orders',words.orders,'list'],['me',words.me,'user']]
  return id.kind==='scan'?all.filter(t=>t[0]!==(id.side==='send'?'take':'send')):all
 }
 // 现在亮哪一栏。详情、留言算在“我的单”，积分、限额、反馈算在“我的”。
 function current(){
  if(screen==='home'&&hasDispatch())return delivery.mode()
  const def=pages[screen]
  if(def?.tab)return def.tab
  return ({detail:'orders',thread:'orders',ledger:'me',limits:'me',feedback:'me',new:'send',voice:'send'})[screen]||screen
 }
 // 网址：栏目切换时改地址栏的 #，不新增历史记录。旧网址照常能用。
 const routes={card:'#home',orders:'#orders',me:'#me',inbox:'#inbox'}
 const entries={'#home':'card','#card':'card','#orders':'orders','#me':'me','#inbox':'inbox'}
 function hashFor(){
  if(screen==='home')return hasDispatch()?'#'+delivery.mode():''
  return routes[screen]||pages[screen]?.hash||''
 }
 function syncHash(){
  if(location.protocol==='file:'||demo||!account||account.operator||role==='m')return
  if(/^#(scan|pair)=/.test(location.hash))return
  // 只改骨架自己管的网址；别人的 #（如 Codex 的对话 #talk、#help）不碰。
  if(location.hash&&!entries[location.hash]&&!['#send','#take'].includes(location.hash)&&!Object.values(pages).some(d=>d.hash===location.hash))return
  const h=hashFor()
  if(h&&location.hash!==h)history.replaceState(history.state,'',location.pathname+location.search+h)
 }
 function entry(hash=location.hash){
  if(entries[hash])return entries[hash]
  for(const [k,def] of Object.entries(pages))if(def.hash&&def.hash===hash)return k
  return ''
 }
 // 页面登记：其他子线把自己的页面挂进来。def={title, render():html, tab:'me'|'orders'|..., hash:'#xxx', bar:true 显示底栏, who:['account','scan','mediator',...]}
 const pages={}
 function page(name,def){
  if(!/^[a-z][a-zA-Z0-9]*$/.test(name))throw Error('页面名只能用英文字母和数字')
  pages[name]=def
 }
 function allowed(def){return !def.who||def.who.includes(identity().kind)}
 // 「我的」分组登记：其他子线往某个分组加一行。item={label, key, icon, desc:()=>'', who:[...]}
 const groups=['积分与信用','接单设置','我的豚豚','同伴与账号','帮助']
 // 预留插口，给 11 豚豚商量、15 找人、16 日记的后续子线用。没人登记时什么都不显示，原流程不变。
 //  candidates(草稿) → Promise<[{b, name, why}]>：派单候选，按合适程度排好，一轮最多 rounds.size 人
 //  talk(订单) → html：订单详情里豚豚之间的商量消息
 //  item(订单) → html：订单卡片、订单详情标题下的一行补充（豚豚换了一样时写“已换成 X”，D-029）。不改订单原记录
 //  「我的豚豚」分组：性格设置、日记入口用 Shell.menu('我的豚豚', …) 加
 const slotNames=['candidates','talk','item']
 const providers={}
 // 不倒计时，也不自动发到大厅；有人一直不回时，主人自己点“再问 3 个”或“发到大厅”。
 const rounds={size:3,next:'allDeclined',hall:'owner'}
 function provide(name,fn){
  if(!slotNames.includes(name))throw Error('没有这个插口：'+name)
  providers[name]=fn
 }
 function slot(name,...args){
  const fn=providers[name]
  if(!fn)return ''
  try{return fn(...args)??''}catch(e){console.warn('插口出错',name,e);return ''}
 }
 const extra={}
 function addMenu(group,item){
  if(!groups.includes(group))throw Error('没有这个分组：'+group)
  ;(extra[group]||=[]).push(item)
 }
 function menuItems(group){return (extra[group]||[]).filter(allowed).map(x=>menu(x.label,x.key,x.icon||'right',typeof x.desc==='function'?x.desc():x.desc||''))}
 // 扫码身份等的小标记，放在页头。
 function badge(){
  const id=identity()
  return ['scan','group','demo'].includes(id.kind)?'<span class="idBadge">'+esc(id.label)+'</span>':''
 }
 return {words,states,num,points,when,left,span,identity,tabs,current,syncHash,entry,page,pages,allowed,menu:addMenu,menuItems,groups,badge,provide,slot,has:n=>!!providers[n],rounds}
})();
// 两边旧代码各有一份状态表，统一成同一套名字。
Object.assign(status,Shell.states);
