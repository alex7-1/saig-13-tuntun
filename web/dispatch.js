const period=ttl=>Number(ttl)===10?'10 秒':ttl/60+' 分钟'
const wrap=s=>s?'<div class="kit">'+s+'</div>':''
const isStudent=()=>!!data&&!staff()&&!!space
function reset(){
 endTalk();talkModes.clear();forget();mode='send';page='home';sel=0;prevPage='';filterDesk='';reading=false
}
function bind(info){
 const enterSpace=me!==info.role||space!==info.sid||!account
 if(enterSpace)reset()
 account=info.account;me=info.role;names=info.names;space=info.sid;data=info.view;sig=info.sig
 clockOffset=info.now-Date.now();online=true
 if(enterSpace)mode=account.side|| (desired==='take'?'take':desired==='send'?'send':store.get('mobile.'+space+'.'+me)||(me==='b'?'take':'send'))
 if(enterSpace&&!staff()&&!account.group)readDevice().then(()=>{if((androidLive||noticeEnabled)&&!busy&&!modal&&page==='home'&&mode==='take')render()}).catch(()=>{})
}
async function poll(market){
 if(!isStudent())return false
 const epoch=stamp
 let updated=market?takeMarket(market,true):false
 if(!market&&(Date.now()-lastTouch>13000)){
  lastTouch=Date.now()
  const key=JSON.stringify([team,currentPoint,offers])
  await availability();updated=key!==JSON.stringify([team,currentPoint,offers])
 }
 if(epoch!==stamp)return false
 // 大厅有变动时先显示订单，带饭邀请留到下一轮同步。
 if(updated)return true
 if(busy)return false
 return refreshCircle()
}
async function sync(){
 if(manager()){await loadPanel(account);host.adminPaint();return}
 await host.sync()
}
function render(scroll=false){
 if(!account)return
 if(manager()){host.adminPaint();return}
 if(page==='detail'&&sel){const id=sel;page='home';host.order(id);return}
 if(host.screen()!=='home'&&(page==='draft'||page==='home'&&scroll)&&!staff()){host.go('home');return}
 host.paint(!scroll)
 if(busy)busyState()
}
// 「我的」页分两组用：信用放在“积分与信用”，其余放在“接单设置”。
const creditLink=()=>!isStudent()?'':host.link('我的信用','kit:credit','star','信用 '+(circle?.self.credit??'—'))
const takeLinks=()=>!isStudent()?'':(account.side?'':host.link('带饭与隐私','kit:prefs','shield',circle?.settings.on?'接收邀请':'设置'))+
 host.link('演练接单点','kit:point','pin',currentPoint||'未设置')+
 (account.group?'':host.link('接单定位','kit:locate','pin',geoOn()?'定位中':'未开启')+host.link('锁屏提醒','kit:alerts','bell',androidLive||noticeEnabled?'已开启':'未开启'))
const profileLinks=()=>creditLink()+takeLinks()
function reminders(target){
 if(!isStudent())return ''
 const incoming=newAsks(),own=circle?.own
 const actions=(own?btn('switch:send',ic('bell',17)+(own.targets.some(x=>x.answer==='yes')?'有人愿意带饭':'查看带饭邀请')+chevron,'bannerlink'):'')+
 (incoming?btn('switch:take',ic('bike',17)+incoming+' 个带饭邀请'+chevron,'bannerlink'):'')
 return wrap((target==='orders'?talkButton():'')+(target==='inbox'?inboxBlock()+(own?ownBlock():''):actions)+pendingReviews())
}
function view(){
 queueMicrotask(checkArrivals)
 const badgeCount=offers.length+newAsks()+all().filter(o=>o.b===me&&o.state==='wait').length
 const toggle=account.side||page!=='draft'||!draft||mode!=='send'?'<div class="between switchline hallTitle"><div><small>'+(badgeCount&&mode==='send'&&!account.side?badgeCount+' 条接单机会':'武汉市青年卡 · 校园互助')+'</small><h2>'+(mode==='take'?'接单大厅':'我要派单')+'</h2></div>'+(account.group?'':'<button type="button" data-k="'+(demo?'tour:'+mode:'guide')+'" class="link howTo" '+(record?'disabled':'')+'><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M9 9a3 3 0 1 1 4.5 2.6Q12 12.4 12 14m0 2v2"/></svg>'+(demo?'看图教程':'新手指引')+'</button>')+btn('wallet','<b>'+point(balance().cash)+'</b> 积分'+chevron,'link cash')+'</div>':'<div class="between switchline"><div class="switch">'+['send','take'].map((v,i)=>btn('switch:'+v,ic(i?'bike':'send',17)+(i?'我接单':'我发单')+(i&&badgeCount?'<i class="alert"></i>':''),mode===v?'current':'')).join('')+'</div>'+btn('wallet','<b>'+point(balance().cash)+'</b> 积分'+chevron,'link cash')+'</div>'
 return wrap(toggle+(page==='draft'&&draft&&mode==='send'?drafts():home()))
}
function shortcut(i){
 if(record)stopMic(false)
 closeSheet()
 if(account.side==='take'){switchMode('take');return}
 if(i==='send'||i==='take'){switchMode(i);return}
 if(i==='draft'){newDraft(Hub.fresh());return}
 const d=Hub.fresh()
 d.item=['快递','饭','书','打印材料'][+i]||''
 if(+i===1)d.meal=true
 if(+i===0)d.from='南门驿站'
 if(+i===2)d.from='图书馆'
 if(+i===3)d.from='打印店'
 newDraft(d)
 updatePeers().catch(()=>{})
}
function simple(q){
 if(!peers().includes(q.b))throw Error('请选择可邀请的同伴。')
 if(Hub.guardText(q.title)||q.desc&&Hub.guardText(q.desc))throw Error('请用虚构物品和公共交接点，不要填写个人信息。')
 if(![10,60,300,900,1800,3600,7200,21600].includes(q.ttl))throw Error('请核对接单时间。')
 pop('simple','确认派单','<div class="ticket"><h3>'+esc(q.title)+'</h3><p>'+esc(q.desc||'公共地点当面交接')+'</p><p>'+period(q.ttl)+'后仍未接单将退回</p></div><div class="checks">'+
 ['冻结 '+q.value+' 虚拟积分','同意共享本单交接信息','与'+names[q.b]+'当面交接'].map(s=>'<label><input type="checkbox" name="ok">'+esc(s)+'</label>').join('')+'</div>'+btn('confirmAuth','确认派单','primary wide','id="confirmAuth" disabled'))
 authorization={kind:'new',q,rev:data.rev,epoch:stamp,until:Date.now()+120000}
}
async function loadPanel(identity){
 if(identity?.operator){
  if(!account?.operator)reset()
  account=identity;me='operator'
 }
 if(!staff())return
 await board().catch(()=>{panel=null})
}
function roomVisible(r){
 return adminRoom===-1?!r.group:adminRoom===-2?!!r.group:!adminRoom||r.id===adminRoom
}
function stats(which){
 page=which
 return wrap(report())
}
function dispatch(key){
 if(key==='arrivalHide'||key.startsWith('arrivalView:')){if(!busy&&!modal)readArrival(Number(key.split(':')[1])||0);return}
 if(key==='orderTone'){silenceOrders();return}
 if(key==='buddy')key=record?'mic':'talk'
 // 对话中点豚豚或语音按钮只停朗读（按下时已停）；其他按钮照常生效，不等豚豚说完。
 if(phoneTalk&&['talk','mic','talkSettings','talkFocus'].includes(key))return
 if(key==='talkFocus')return focusTalk()
 if(key==='talkSettings')return openTalk('settings')
 if(key==='talk')return openTalk()
 if(!account||!host.enabled())return
 if(record&&!['mic','micCancel'].includes(key)){stopMic(false);render()}
 // 刷新不占用表单提交锁，否则新版订单已写入内存，页面却会跳过重绘。
 if(key==='refresh'&&!staff()){
  if(!busy&&!voiceBusy&&!modal)sync().catch(()=>notify('刷新失败，请重试。'))
  return
 }
 runJob(async()=>{
  if(key==='take'||key.startsWith('rate:')||key.startsWith('vote:'))sel=host.selected()
  if(key.startsWith('switch:')){switchMode(key.slice(7));return}
  if(key==='close'){closeSheet();host.redraw();return}
  if(key==='prefs'&&!circle)await refreshCircle()
  return act(key)
 })
}
document.addEventListener('click',e=>{
 const b=e.target.closest('.kit button[data-a]')
 if(!b||b.disabled)return
 dispatch(b.dataset.a)
})
document.addEventListener('submit',e=>{
 if(!e.target.closest('.kit'))return
 e.preventDefault();runJob(()=>submit(e.target))
})
function cancelHiddenMic(){if(record){stopMic(false);if(account&&host.screen()==='home')render()}}
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelHiddenMic()})
return {deskFilter:k=>{filterDesk=k;deskMode=''},voiceEntry:()=>wrap(talkButton()),soundUse,bind,reset,view,poll,shortcut,dispatch,profileLinks,creditLink,takeLinks,reminders,simple,stats,loadPanel,guard:Hub.guardText,pick:()=>draft?.from||'',
 result:o=>isStudent()?wrap(outcome(o)):'',
 pending:()=>!!newAsks()||!!circle?.own?.targets.some(x=>x.answer==='yes')||all().some(ratingDue),
 dishes:dishes.map((x,i)=>[x.item,'dish:'+i,'send']),
 setMode:v=>{mode=account?.side||v;page='home'},
 mode:()=>account?.side||mode,
 editing:()=>busy||!!modal||!!record||voiceBusy||!!phoneTalk,
 ready:()=>isStudent(),
 disabled:()=>busy||voiceBusy,
 leave:()=>{endTalk();if(record)stopMic(false);closeSheet()}}

