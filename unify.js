const appBridge={
 tab:t=>{adminTab=t;paintAdmin()},joinRoom:id=>enter(id),
 go:p=>setPage(p),order:id=>detailPage(id),apply:x=>applyOnline(x),exit:()=>exit(),
 link:menu,screen:()=>screen,toast,paint,adminPaint:()=>paintAdmin(true),sync:()=>refresh(true),
 selected:()=>orderId,enabled:()=>!demo&&(!!account?.operator||!!model),
 redraw:()=>account?.operator?paintAdmin(true):paint(true),
 manual:()=>{category=0;selected=peers()[0];setPage('new')},
 invite:()=>invite(),voice:()=>voiceClick({dataset:{k:'createVoice'}}),
 command:k=>clickAction({dataset:{k}})}
function hasDispatch(){return !!model&&!demo&&role!=='m'&&!!account&&!account.operator}
function appNav(){
 const pending=(!demo&&account?.unread)||mine().some(o=>unseen(o)||needs(o))||(hasDispatch()&&delivery.pending())
 return [['card','首页','card'],['home',role==='m'?'调解':'豚豚','people'],['orders','订单','list'],['inbox','消息','bell'],['me','我的','user']].map(([k,l,i])=>btn(ic(i,22)+l+(k==='inbox'&&pending?'<i class="blip"></i>':''),'go:'+k,k===screen||k==='home'&&['voice','new'].includes(screen)?'active':'')).join('')
}
function unifiedPage(){
 if(screen==='home'&&hasDispatch())return head()+delivery.view()
 const content=({voice,feedback,card:cityCard,inbox,home,orders:orderList,new:make,me,detail,ledger,limits,chat,thread})[screen]()
 if(role==='m'&&!demo&&screen==='home')return content+delivery.stats('desk')
 if(hasDispatch()&&['orders','inbox'].includes(screen))return delivery.reminders(screen)+content
 return content
}
function takeShortcut(v){
 if(sheet.open)sheet.close()
 delivery.shortcut(v)
}
function unifiedEntry(){
 if(!hasDispatch())return entryPage()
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

