const appBridge={
 tab:t=>{adminTab=t;paintAdmin()},joinRoom:id=>enter(id),
 go:p=>setPage(p),order:id=>detailPage(id),apply:x=>applyOnline(x),exit:()=>exit(),
 link:menu,screen:()=>screen,toast,paint,adminPaint:()=>paintAdmin(true),sync:()=>refresh(true),
 selected:()=>orderId,enabled:()=>!demo&&(!!account?.operator||!!model),
 redraw:()=>screen==='admin'?paintAdmin(true):paint(true),
 manual:()=>{category=0;selected=peers()[0];setPage('new')},
 invite:()=>invite(),voice:()=>voiceClick({dataset:{k:'createVoice'}}),
 command:k=>clickAction({dataset:{k}}),dispute:ref=>openDispute(ref)}
function hasDispatch(){return !!model&&!demo&&role!=='m'&&!!account&&!account.operator}
// 底栏由 Shell.tabs() 按身份给出；新消息的红点挂在“我的单”（调解员挂在“消息”）。
function appNav(){
 const pending=(!demo&&account?.unread)||mine().some(o=>unseen(o)||needs(o))||(hasDispatch()&&delivery.pending())
 const dot=role==='m'||!hasDispatch()?'inbox':'orders',on=Shell.current()
 return Shell.tabs().map(([k,l,i])=>btn(ic(i,22)+l+(k===dot&&pending?'<i class="blip"></i>':''),'go:'+k,k===on?'active':'','aria-label="'+l+'"'+(k===on?' aria-current="page"':''))).join('')
}
function unifiedPage(){
 if(screen==='home'&&hasDispatch())return head()+Guide.banner()+(delivery.mode()==='send'?Pal.entry():'')+delivery.view()
 const extra=Shell.pages[screen]
 if(extra&&!Shell.allowed(extra)){screen='card';return unifiedPage()}
 const content=extra?extra.render():({voice,feedback,card:cityCard,inbox,home,orders:orderList,new:make,me,detail,ledger,limits,chat,thread})[screen]()
 if(role==='m'&&!demo&&screen==='home')return content+delivery.stats('desk')
 if(hasDispatch()&&['orders','inbox'].includes(screen))return delivery.reminders(screen)+content
 if(hasDispatch()&&screen==='detail')return content+delivery.voiceEntry()
 return content
}
function takeShortcut(v){
 if(sheet.open)sheet.close()
 delivery.shortcut(v)
}
function unifiedEntry(){
 const named=Shell.entry()
 if(named&&(!Shell.pages[named]||Shell.allowed(Shell.pages[named])))return named
 if(!hasDispatch())return entryPage()
 // 旧链接 ?side=take#talk：登录后在接单这边说话
 if(location.hash==='#talk'){if(pendingSide){delivery.setMode(pendingSide);pendingSide=''}return 'home'}
 if(location.hash==='#send'||location.hash==='#take'){delivery.setMode(location.hash.slice(1));return 'home'}
 return entryPage()
}
function filterInput(txt){
 if(!hasDispatch())return
 const warn=delivery.guard(txt)
 if(warn)throw Error(warn)
}
function reportTabs(){
 const tabs=[['总览','desk'],['订单','report'],['积分','finance']]
 const selected=tabs.find(t=>t[0]===adminTab)
 return {list:tabs.map(t=>t[0]),body:selected?delivery.stats(selected[1]):''}
}

// 老的扫码临时身份：设账号密码接着用（events.js 的 start 发现本机还留着老身份时调用）。同一个空间，订单和积分都在。
function keepTrial(){
 document.body.dataset.page='login'
 root.innerHTML='<div class="launch"><div class="auth keepTrial"><div class="bt"><h2>设个账号</h2></div><p class="hint">你之前扫码用的「'+esc(oldTrial?.nick||'')+'」还在，设好账号密码，订单和积分都保留。</p>'+
  form('hallUpgrade',field('账号','login','required maxlength="20" placeholder="字母开头，4 至 20 位" autocorrect="off" autocapitalize="off" autocomplete="username"')+password('密码','password'),'设好并进入')+
  btn('用其他账号登录','trialOther','link')+'</div></div>'
}
// 一键注册体验账号：账号密码只在这里给本人看一次。
function trialCard(login,pw){
 document.body.dataset.page='login'
 root.innerHTML='<div class="launch"><div class="auth trialCard"><div class="bt"><h2>你的体验账号</h2></div><div class="box trialKeys"><div class="between"><span>账号</span><b id="trialLogin">'+esc(login)+'</b></div><div class="between"><span>密码</span><b id="trialPassword">'+esc(pw)+'</b></div></div><p class="hint">请截图记下，换手机登录要用。</p>'+btn('记下了，开始用','trialGo','btn full')+'</div></div>'
}
