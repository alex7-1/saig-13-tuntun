function header(){
 if(!account){$('head').innerHTML='';return}
 const who=staff()?manager()?'管理员':'调解员':esc(account.nick)
 $('head').innerHTML='<div class="between bar">'+btn('profile',flower(31)+'<b>武汉市青年卡</b>','brand')+btn('refresh','<i class="dot'+(online?'':' bad')+'"></i>'+(online?'已同步':'重连')+ic('redo',14),'signal')+'</div>'+
 (staff()?'<div class="between roleline"><b>'+who+' · 数据管理</b>'+btn('profile',manager()?'账号管理':'空间 '+space,'link')+'</div>':
 '<div class="between switchline"><div class="switch">'+['send','take'].map((v,i)=>btn('switch:'+v,ic(i?'bike':'send',18)+(i?'我接单':'我发单')+(i&&(newAsks()||hasOffers()||all().some(o=>o.state==='wait'&&o.b===me))?'<i class="alert"></i>':''),mode===v?'current':'')).join('')+'</div>'+btn('wallet','<b>'+point(balance().cash)+'</b> 积分'+chevron,'link cash')+'</div>')
}
function bottom(){
 if(!account){$('nav').innerHTML='';return}
 const tabs=staff()?manager()?[['desk','stats','总览'],['report','list','订单'],['finance','wallet','积分'],['profile','user','管理']]:[['desk','stats','总览'],['cases','list','调解'],['profile','user','我的']]:
 [['home',mode==='send'?'home':'bike',mode==='send'?'发单':'接单'],['orders','list','订单'],['wallet','wallet','积分'],['profile','user','我的']]
 $('nav').innerHTML=tabs.map(([k,i,n])=>btn(k,ic(i,21)+n,'tab '+(page===k||page==='detail'&&['orders','cases'].includes(k)||page==='draft'&&k==='home'?'on':''))).join('')
}
const head=(n,back='home',side='')=>'<div class="between title"><div class="row">'+btn(back,ic('left',19),'round','aria-label="返回"')+'<h2>'+n+'</h2></div>'+side+'</div>'
const line=(icon,n,v,act)=>btn(act,ic(icon,19)+'<b>'+n+'</b><span class="grow">'+v+'</span>'+chevron,'line')
const top=(s,right='')=>'<div class="between top"><h3>'+s+'</h3>'+right+'</div>'
const empty=(s,h='')=>'<div class="box empty">'+ic('list',28)+'<b>'+s+'</b>'+h+'</div>'
const originalLink=(msg='打开13号')=>'<a class="link jump" href="'+original+'">'+msg+' '+arrow+'</a>'
function login(){
 const labels={take:'我接单',send:'我发单',admin:'后台管理'}
 const active=labels[desired]||'手机互助'
 return '<div class="auth"><div class="banner">'+skyline()+'<div class="bannertext"><div class="row">'+flower(28)+'武汉市青年卡</div><h1>豚豚互助</h1><span>校园互助　·　虚拟积分</span></div></div>'+
 '<div class="box loginbox">'+top(loginCreate?'注册账号':'登录青年卡',tag(active))+
 '<form id="login">'+field('login','13 号账号','','输入原账号','required autocomplete="username" maxlength="20" autocapitalize="none" spellcheck="false"')+
 (loginCreate?field('nick','虚构昵称','','不填真实姓名','required maxlength="10"'):'')+
 field('password','密码','','输入密码','required minlength="8" type="password" autocomplete="'+(loginCreate?'new-password':'current-password')+'" maxlength="96"')+
 '<button class="primary wide">'+(loginCreate?'注册并进入':'登录')+arrow+'</button><div class="error" id="err"></div></form>'+
 '<div class="between">'+btn('signup',loginCreate?'已有账号':'注册新账号','link')+originalLink()+'</div></div>'+
 '<p class="foot">与 13 号共用订单和积分 · 仅限虚构账号</p></div>'
}
function composer(compact=false){
 const field='<textarea id="words" rows="'+(compact?1:2)+'" maxlength="120" placeholder="'+(compact?'继续告诉豚豚…':'豚豚，帮我带份饭…')+'" aria-label="告诉豚豚">'+esc(text)+'</textarea>'
 if(record){
  const live=['正在听','请说话'].includes(record.phase)
  return '<div class="ask micLive" data-voice="'+(live?'listen':record.phase==='准备中'?'ready':'think')+'"><div class="between"><strong role="status">'+ic('mic',18)+(record.phase==='识别中'?'正在想':record.phase)+'</strong>'+btn('micCancel','取消','link')+'</div>'+
    '<div class="levelTrack"><span id="voiceLevel"></span></div><div class="between"><small>'+(live?'说完自动识别':record.phase==='准备中'?'正在打开麦克风':'正在整理草稿')+'</small>'+(live?btn('mic','说好了','quiet'):'')+'</div></div>'
 }
 // 没听清或麦克风打不开：留在框里，给能点的下一步。
 const mic=['denied','nomic','busy','unsupported','insecure'].includes(voiceNote?.code)
 const fail=voiceNote?.kind==='fail'?'<div class="voiceFail" role="alert"><p>'+esc(voiceNote.text)+'</p><div class="between">'+
  (mic?btn('typeInstead',ic('edit',16)+'改用打字','primary small')+btn('mic','再试一次','quiet'):btn('mic',ic('mic',16)+'重说','primary small')+btn('typeInstead','改用打字','quiet'))+'</div></div>':''
 return '<form id="ask" class="ask">'+fail+field+'<div class="between">'+btn('mic',ic('mic',18)+(compact?'语音补充':'语音填单'),'link')+
 (compact?btn('talk','语音对话','link'):btn('blank',ic('edit',16)+'自己填','quiet'))+'<button class="primary small" type="submit" id="sendText">'+(busy?'处理中':'发送')+arrow+'</button></div>'+
 '<div class="voiceOptions">'+btn('micSettings',SpeechInput.label()+chevron,'link')+'<small>说完自动填单</small></div></form>'
}
// 追问下可点的回答。一次只针对一个缺项；积分只给按钮，不预先选中。
function askChips(d,m){
 const list=hints||(m?Speech.choices(Speech.slot(d),d,clockNow()):[])
 return list.length?'<div class="chips askChips" role="group" aria-label="点一下回答">'+list.map(([s,a])=>btn(a,esc(s),'')).join('')+'</div>':''
}
function speechBuddy(roam=false){
 // 在听、在想、填好了（4 秒内）、没听清。
 const mood=record?(record.phase==='识别中'?'thinking':'listening'):voiceNote?.kind==='fail'?'confused':voiceNote?.kind==='done'&&Date.now()-voiceNote.at<4000?'happy':'idle'
 const label=record?'豚伢在听':voiceNote?.kind==='fail'?'没听清，点豚伢重说':'和豚豚语音对话'
 // 派单页顶上那只会在画面里游、能拖（pal-stage.js）；点一下照旧打开语音对话。
 return btn('buddy',tunyaMascot(mood),roam?'mascotTap ttRoam':'mascotTap','aria-label="'+label+'"'+(roam?' data-roam="send"':''))
}
function home(){
 const incoming=all().filter(o=>o.b===me&&o.state==='wait').length+newAsks()
 const tasks=mine().filter(open)
 if(mode==='take')return hall(tasks)
 // 12-19 本人：派单页的「语音对话」条也去掉（D-044）。说话点这里的豚豚或右下角会游的豚豚；对话方式在接单页的条上换，本机记住。
 return ownBlock()+pendingReviews()+'<article class="hero ttHero"><div class="greet"><div><h1>让豚豚帮你跑一趟</h1><p>'+(record?(record.phase==='识别中'?'正在整理你的需求':'说完我就帮你填单'):voiceNote?.kind==='fail'?'没听清，可以重说或打字':'我会听，也会说')+'</p></div>'+speechBuddy(true)+'</div>'+composer()+'</article>'+
 '<div class="box samples">'+examples.map(([cat,n],i)=>btn('example:'+i,pic(cat)+'<b>'+n+'</b>','sample')).join('')+'</div>'+
 (incoming?btn('switch:take',ic('bell',18)+'有 '+incoming+' 条接单邀请'+chevron,'bannerlink'):'')+
 (!account.group&&!account.side?btn('switch:take',ic('bike',18)+'全校抢单'+(hasOffers()?' · '+offers.length+' 单可抢':'')+chevron,'bannerlink'):'')+
 (account.group&&peers().length?'<div class="between kitExtras">'+btn('simple',ic('edit',16)+'简易派单','link')+btn('voicePlan',ic('mic',16)+'语音问答','link')+'</div>':'')+
 top('我发的单',btn('orders','全部订单'+chevron,'quiet'))+
 sentBlock(tasks)+
 '<p class="kitFoot">'+(account.group?'现场第 '+account.group+' 组':'系统派单 · 附近优先')+' · 虚拟积分</p>'
}
// H1219-06：同一台手机用甲派单、换乙接单，回到派单页还登着乙，甲的单就像“没了”。
// 这台手机记下最近一个有进行中派单的账号（只记昵称和空间号，不记登录名），
// 别的账号在派单页没有进行中的单时，写清现在登的是谁、刚才的单在哪个账号。
const senderKey='tt13.v2.lastSender'
function lastSender(tasks){
 if(!account||account.group)return null
 const id=String(account.primary||account.rooms?.[0]?.id||space)
 let saved=null
 try{saved=JSON.parse(localStorage.getItem(senderKey)||'null')}catch{}
 try{
  if(tasks.length&&(saved?.id!==id||saved.nick!==account.nick||now()-saved.at>600000))localStorage.setItem(senderKey,JSON.stringify({id,nick:account.nick||'',at:now()}))
  else if(!tasks.length&&saved?.id===id)localStorage.removeItem(senderKey)
 }catch{}
 return !tasks.length&&saved?.nick&&saved.id!==id&&now()-saved.at<6*3600000?saved:null
}
function sentBlock(tasks){
 const other=lastSender(tasks)
 if(tasks.length)return tasks.slice(0,3).map(card).join('')
 const taken=all().filter(o=>o.b===me&&['taken','sent','review'].includes(o.state)).length
 const note=other?'<p>刚才的单在「'+esc(other.nick)+'」</p>':''
 const links=(other&&!account.side?btn('relogin','换账号','link'):'')+(taken?btn('switch:take','我接的 '+taken+' 单','link'):'')
 if(mine().length)return (note||links?'<div class="box sentHint">'+note+'<div class="buttons">'+links+'</div></div>':'')+card(mine()[0])
 return empty('「'+esc(account.nick||'这个账号')+'」还没发单',note+'<div class="buttons">'+(links||btn('example:0','试试取书','link'))+'</div>')
}
function inviteHint(){
 return '<div class="box invite"><b>还没有同伴</b><div class="buttons">'+btn('profile','切换空间')+(me==='a'?btn('invite','邀请同伴','primary'):btn('join','加入空间','primary'))+'</div></div>'
}
function ownDispatch(){
 if(account.side||account.group)return ''
 const sent=all().filter(o=>o.campus&&o.a===me)
 const pending=sent.filter(o=>o.state==='wait')
 const last=pending[0]||sent[0]
 if(!last||(!pending.length&&(last.state!=='back'||last.ruling||day(last.last)!==day(now()))))return ''
 const note=pending.length?'我发的 '+pending.length+' 单待接 · 不能自接':'我发的单已超时 · 积分已退回'
 return btn(pending.length>1?'orders':'order:'+last.id,ic('list',16)+note+chevron,'bannerlink ownDispatch')
}
function hall(tasks){
 const direct=tasks.filter(o=>o.state==='wait')
 const available=offers.filter(o=>o.due>now())
 const pending=feedFilter==='direct'?direct:feedFilter==='public'?available:[...direct,...available]
 const running=tasks.filter(o=>o.state!=='wait')
 const income=mine().filter(o=>o.state==='paid'&&day(o.last)===day(now())).reduce((n,o)=>n+o.n,0)
 if(sort==='fee')pending.sort((a,b)=>b.n-a.n)
 else if(sort==='due')pending.sort((a,b)=>a.due-b.due)
 else if(sort==='near')pending.sort((a,b)=>(distanceOf(a)??Infinity)-(distanceOf(b)??Infinity))
 else pending.sort((a,b)=>Number(b.nearUntil>now())-Number(a.nearUntil>now())||b.at-a.at)
 return '<div id="orderArrivalMount"></div><div class="runner ttRunner"><div class="between">'+btn('buddy',tunyaMascot(available.length?'happy':'idle'),'mascotTap','aria-label="和豚豚语音对话"')+btn('point',ic('pin',17)+esc(currentPoint||'选择接单点')+chevron,'location')+(account.side?'<span class="hallOnline">● 在线接单</span>':btn('prefs',(!circle?.settings.on?'已暂停':currentPoint&&until>now()?'接单中':'带饭设置')+chevron,'location'))+'</div><div class="numbers">'+[['今日收入',point(income)],['可接订单',direct.length+available.length+newAsks()],['进行中',running.length]].map(([k,v])=>'<div><small>'+k+'</small><strong>'+v+'</strong></div>').join('')+'</div></div>'+
 talkButton()+(account.group?'':phoneRow())+ownDispatch()+inboxBlock()+
 top(account.side?'可接订单 · '+available.length:'接单大厅',btn('refresh',ic('redo',14)+'刷新','quiet'))+
 (account.group||account.side?'':'<div class="dispatch filters">'+[['all','全部'],['public','全校抢单 '+available.length],['direct','指定我 '+direct.length]].map(([k,n])=>btn('feed:'+k,n,feedFilter===k?'active':'')).join('')+'</div>')+
 '<div class="chips">'+[['time','最新'],['near','距离近'],['fee','积分高'],['due','快到期']].map(([k,n])=>btn('sort:'+k,n,sort===k?'chosen':'')).join('')+'</div>'+
 (pending.length?pending.map(o=>o.state?card(o):offerCard(o)).join(''):
  direct.length+available.length?empty('当前分类暂无订单',btn('feed:all','查看全部 '+(direct.length+available.length)+' 单','link')):
  empty('正在等新单','<p>有新单会自动显示</p>'+btn('refresh','刷新订单','link')))+
 (running.length?top('我的配送',btn('orders','查看全部'+chevron,'quiet'))+running.map(card).join(''):'')+pendingReviews()+
 '<p class="kitFoot">'+(account.group?'现场第 '+account.group+' 组 · 仅组内互助':'附近优先 · 先接先得 · 虚拟积分')+'</p>'
}
function offerCard(o){
 const near=o.nearUntil>now()
 return '<article class="box task grab" data-order="'+o.id+'"><div class="between"><div class="row">'+'<span data-priority="'+o.nearUntil+'">'+tag(near?'附近优先':'全校抢单',near?'warm':'')+'</span>'+'<b>'+esc(o.cat)+'</b><small>'+sn(o)+'</small></div><strong class="price">'+point(o.n)+' <small>积分</small></strong></div>'+
 route(o.pick,o.dest)+'<div class="between tail"><div><b>'+esc(o.byTime)+' 前送达</b><p>'+(o.meters===null?'':(o.gps?'直线约 ':'演练约 ')+o.meters+' 米 · ')+'<span data-until="'+o.due+'">'+countdown(o.due)+' 后退回</span></p></div>'+btn('grab:'+o.id,'立即接单','claim')+'</div></article>'
}
function distanceOf(o){
 if(!o.state)return o.meters
 const a=Hub.site(currentPoint),b=Hub.site(routeInfo(o).from)
 return a&&b&&until>now()?Campus.distance(a,b):null
}
function route(a,b){
 return '<div class="route"><div><i>取</i><b>'+esc(a)+'</b></div><div><i>送</i><b>'+esc(b)+'</b></div></div>'
}
function countdown(t){
 const s=Math.max(0,Math.ceil((t-now())/1000))
 return (s>3600?Math.floor(s/3600)+'时':'')+Math.floor(s%3600/60)+'分'+String(s%60).padStart(2,'0')+'秒'
}
function card(o){
 const byPal=o.viaPal===true||o.campus&&typeof Pal!=='undefined'&&Pal.state?.data?.talks?.[o.id]?.state==='booked'
 const r=routeInfo(o),dist=o.b===me?distanceOf(o):null,accept=o.state==='wait'&&o.b===me
 return btn('order:'+o.id,'<div class="between"><div class="row">'+tag(status[o.state],o.state==='review'?'redtag':o.state==='wait'?'warm':'')+'<small>'+sn(o)+' · '+esc(o.cat)+'</small></div><strong class="price">'+point(o.n)+' <small>积分</small></strong></div><h3>'+esc(o.title)+'</h3>'+(typeof Shell==='object'?Shell.slot('item',o):'')+
 (r.from&&r.to?route(r.from,r.to):o.desc?'<p class="desc">'+esc(o.desc)+'</p>':'')+
 '<div class="between tail"><div><small>'+esc(o.b===me?'来自 '+names[o.a]:(byPal?'豚豚派单 · ':o.campus?'全校抢单 · ':'邀请 ')+names[o.b])+'<tt-companion hidden data-seat="'+(o.b===me?o.a:o.b)+'"></tt-companion>' +(dist===null?'':' · 距取件点 '+dist+' 米')+'</small>'+
 (o.state==='wait'?'<p class="deadline" data-until="'+o.due+'">'+countdown(o.due)+' 后退回</p>':r.time?'<p>'+esc(r.time)+'前送达</p>':'')+'</div><span class="view '+(accept?'accent':'')+'">'+(accept?'去接单':o.state==='sent'&&o.a===me?'核对收货':'查看')+chevron+'</span></div>','box task')
}
function drafts(){
 const d=draft,m=missing(d),choices=members(),pick=choices.includes(peer)?peer:choices[0]
 const prompt=m||(d.auto?'核对取送点和积分后，我来帮你派单。':meal(d)?'先问问谁能带饭。':pick?team[pick]?.ready&&badge(pick)!=='距离未知'?'已按到取件点的距离排序。':'同伴没报接单点，可以直接邀请。':'')
 const ways='<div class="choices">'+[['to','送到馆里'],['from','从馆里取'],['offer','我顺路带']].map(([k,s])=>btn('dir:'+k,s,'soft')).join('')+'</div>'
 const fields='<form id="details" class="box formbox">'+
 field('item',meal(d)?'餐品':'物品',d.item,meal(d)?'想吃什么':'填物品或书名','maxlength="18"')+
 '<div class="split">'+select('from','从哪里取',[['','请选择'],...sites],d.from)+select('to','送到哪里',[['','请选择'],...sites],d.to)+'</div>'+
 '<div class="split">'+field('time','送达时间',d.time,'','type="time"')+field('fee','跑腿积分',d.fee,'最多 50','type="number" inputmode="decimal" min="0.01" max="50" step="0.01"')+'</div>'+
 '<div class="between metadata"><small id="when">'+(d.time?esc(when(d))+' 前':'按北京时间')+'</small>'+btn('plus30','半小时内','link')+'</div>'+
 select('ttl','无人接单退回',[...(d.auto||typeof inMiniApp!=='undefined'&&inMiniApp?[]:[[10,'10 秒（演示）']]),[60,'1 分钟'],[300,'5 分钟'],[900,'15 分钟'],[1800,'30 分钟'],[3600,'1 小时']],d.ttl||300)+'</form>'
 const peersBlock='<article class="box pick">'+top('派单方式',tag(d.auto?'系统派单':account.group?'现场第 '+account.group+' 组':'空间 '+space))+
 (account.side||!choices.length&&!account.group?'':account.group?'<p>现场第 '+account.group+' 组 · 仅组内互助</p>':'<div class="dispatch">'+btn('dispatch:auto',ic('bike',17)+'豚豚自动派单',d.auto?'active':'')+btn('dispatch:direct',ic('people',17)+(meal(d)?'询问同伴':'指定同伴'),!d.auto?'active':'')+'</div>')+
 (d.auto?pickupBlock(d):meal(d)?'':choices.length?
 choices.map(k=>btn('select:'+k,avatar(k)+'<div><b>'+esc(names[k])+'<tt-companion hidden data-seat="'+k+'"></tt-companion></b><p>'+badge(k)+'</p></div><i>'+(pick===k?ic('check',15):'')+'</i>','person '+(pick===k?'picked':''))).join(''):inviteHint())+'</article>'
 return head('豚豚派单','discard',btn('redo','重新填','quiet'))+
 (question?'<div class="bubble">'+esc(question)+'</div>':'')+
 '<div class="reply ttReply">'+speechBuddy()+'<div><b>豚豚</b><p id="prompt">'+esc(response||prompt)+'</p></div></div>'+
 askChips(d,m)+
 (meal(d)||m?'<div class="followup">'+composer(true)+'</div>':'')+
 (d.direction?ways:menuBlock(d)+peersBlock+fields+(meal(d)&&!d.auto?matches():'')+'<button id="approve" data-a="approve" class="primary wide" '+(m?'disabled':'')+'>'+(meal(d)&&!d.auto?'问问同伴':'核对派单')+arrow+'</button>')+
 (meal(d)||m?'':'<div class="next">'+composer(true)+'</div>')
}
function orders(){
 const entries=mine().filter(o=>filter==='all'||(filter==='active'?open(o):filter==='done'?!open(o):o.state===filter))
 return (mode==='send'?ownBlock():inboxBlock())+pendingReviews()+top(mode==='send'?'我发的单':'我接的单',tag(mine().length+' 单'))+
 '<div class="chips">'+[['all','全部'],['wait','待接单'],['active','进行中'],['review','调解中'],['done','已结束']].map(([k,s])=>btn('filter:'+k,s,filter===k?'chosen':'')).join('')+'</div>'+
 (entries.length?entries.map(card).join(''):empty('没有符合条件的订单'))
}
function events(id){
 const rows=data.events.filter(e=>(id?e.id===id:!!e.n&&(e.to===me||data.orders[e.id]?.a===me))).reverse()
 return rows.length?rows.map(e=>'<div class="event"><i></i><div><b>'+esc(e.label)+'</b><p>'+esc(fmt(e.t))+' · '+sn(e)+' · '+esc(names[e.who]||'系统')+'</p>'+(e.note?'<p>'+esc(e.note)+'</p>':'')+'</div>'+(e.n?'<strong>'+(e.to===me?'+':e.from===me?'−':'')+point(e.n)+'</strong>':'')+'</div>').join(''):'<p>暂无积分记录</p>'
}
function wallet(){
 const w=balance()
 return head('我的积分','home',tag(data.audit.ok?'核对相符':'需要核对'))+
 '<div class="runner wallet"><small>可用积分</small><h1>'+point(w.cash)+'</h1><div class="between"><span>冻结 '+point(w.hold)+'</span><span>今日可用额度 '+point(remaining())+'</span></div></div><div class="box links">'+line('cap','调整限额','单笔 '+point(w.cap)+' · 每日 '+point(w.daily),'limits')+'</div>'+top('积分流水',tag('空间 '+space))+'<div class="box">'+events()+'</div>'
}
function detail(){
 const o=data.orders[sel]
 if(!o)return empty('这笔单已不可见',btn('home','返回'))
 const a=me===o.a,b=me===o.b,m=me==='m',s=o.state,r=routeInfo(o)
 const hints={wait:b?'对方已冻结积分，核对后可以接单。':'等待同伴接单，超时自动退回。',taken:b?'请先交给对方，再标记送达。':'对方已接单，积分仍在担保中。',sent:a?'请核对物品，确认收到后才放款。':'等发单人核对后放款。',review:'等待调解员处理，积分仍在冻结中。',paid:'积分已转给接单人。',back:'积分已退回发单人。'}
 const btns=[]
 if(o.campus&&s==='wait')hints.wait=o.nearUntil>now()?'豚豚已优先推给附近同学。':'全校可抢，超时自动退回。'
 if(b&&s==='wait')btns.push(btn('take','我要接单','primary'))
 if((a||b)&&['taken','sent'].includes(s))btns.push(btn('dispute','申请调解','soft'))
 if(b&&s==='taken')btns.push(btn('send','标记送达','primary'))
 if(a&&s==='sent')btns.push(btn('pay','确认收到','primary'))
 return head('订单详情',m?'cases':prevPage||'orders',tag(sn(o)))+'<div class="box summary"><div class="between"><h2>'+status[s]+'</h2><strong class="price">'+point(o.n)+' 积分</strong></div><p'+(s==='wait'&&o.campus?' data-expand="'+o.nearUntil+'"':'')+'>'+hints[s]+'</p>'+
 (s==='wait'?'<p class="deadline" data-until="'+o.due+'">'+countdown(o.due)+' 后退回</p>':'')+
 '<div class="row item">'+pic(o.cat)+'<div><h3>'+esc(o.title)+'</h3><p>'+(o.campus?'全校抢单 · ':'')+esc(names[o.a])+' 发单 · '+esc(names[o.b])+(o.campus&&!o.runner?'':' 接单')+'</p></div></div>'+
 (r.from&&r.to?route(r.from,r.to)+'<p>'+esc(r.time)+' 前送达</p>':'')+
 (o.desc&&(!r.from||!o.desc.startsWith(r.from+' → '))?'<p>'+esc(o.desc)+'</p>':'')+
 (o.reason?'<p class="issue">异议 · '+esc(o.reason)+'</p>':'')+(o.case?((c)=>'<p class="caseLine"><b>'+esc(c.label)+(c.mine?' · 等你补充':'')+'</b> · '+esc(c.text)+'</p>')(caseInfo(o,me)):o.ruling?'<p>调解结果 · '+esc(o.ruling)+'</p>':'')+
 (btns.length?'<div class="buttons">'+btns.join('')+'</div>':'')+'</div>'+
 outcome(o)+
 (!(o.campus&&s==='wait')&&(open(o)||o.thread?.length)?'<div class="box thread">'+top('订单留言')+(o.thread||[]).map(e=>'<p><b>'+esc(e.u==='m'?(e.name||'调解员'):names[e.u])+'</b>　'+esc(e.text)+'</p>').join('')+(open(o)?btn('message',ic('chat',16)+'写留言','soft wide'):'')+'</div>':'')+
 top('订单流水')+'<div class="box">'+events(o.id)+'</div>'
}
function profile(){
 return head(staff()?'后台管理':'我的',staff()?'desk':'home')+
 '<div class="box profile">'+avatar(staff()?'m':me)+'<div><h2>'+esc(account.nick)+'</h2><p>'+(manager()?'平台管理员':(me==='m'?'调解员':'互助成员')+' · 空间 '+space)+'</p></div></div><div class="box links">'+
 (!staff()?line('stats','我的信用',(circle?.self.credit??'—')+' 分','credit')+line('edit','带饭与隐私',circle?.settings.on?'接收邀请':'已暂停','prefs')+line('switch','切换视角',mode==='send'?'去接单':'去发单','switch:'+(mode==='send'?'take':'send'))+line('pin','接单地点',esc(currentPoint||'未设置'),'point')+line('wallet','积分余额',point(balance().cash),'wallet'):'')+
 (!manager()?line('people','我的空间',String(account.rooms.length)+' 个','rooms')+line('plus','加入空间','','join')+(me==='a'?line('send','邀请同伴','','invite'):''):'')+
 (manager()?line('stats','订单明细','','report')+line('ledger','核对积分','','finance'):'')+
 '<a class="line" href="'+original+'">'+ic('card',19)+'<b>'+(manager()?'成员与反馈管理':'打开13号原版')+'</b><span class="grow"></span>'+chevron+'</a></div>'+
 '<div class="box links">'+line('logout','退出账号','','logout')+'</div><p class="foot">只用虚构昵称和虚拟积分</p>'
}
function cases(){
 const rows=all().sort((x,y)=>Number(y.state==='review')-Number(x.state==='review'))
 return head('争议调解','desk')+(rows.length?rows.map(card).join(''):empty('暂无争议订单'))
}
function report(){
 function reportTimeLabel(o){
  const at=t=>new Date(t+28800000).toISOString().slice(5,19).replace('T',' ')
  const returned=o.campus&&o.state==='back'&&!o.wr
  return '发单 '+at(o.at)+(returned?'<br>超时退回 '+at(o.last):'')
 }
 if(!panel)return head('管理概览','profile')+empty('暂时无法同步',btn('refresh','重新加载','link'))+(!manager()?btn('cases','争议调解','primary wide'):originalLink('打开管理台'))
 const rooms=panel.batch.filter(roomVisible)
 const sum=k=>rooms.reduce((t,r)=>t+r[k],0)
 const count=k=>rooms.reduce((t,r)=>t+r.counts[k],0)
 const picker=manager()?select('adminRoom','互助空间',[[-1,'普通空间'],[-2,'现场体验'],[0,'全部空间'],...panel.batch.map(r=>[r.id,(r.group?'现场第 '+r.group+' 组':'空间 '+r.id)+' · '+r.volume+' 单'])],adminRoom):tag('空间 '+space)
 const above='<div class="between adminhead">'+picker+btn('refresh','刷新'+ic('redo',15),'link')+'</div>'
 const ok=rooms.every(r=>r.valid&&r.held+r.paid+r.back===r.total)
 const labelGood=tag(ok?'账目相符':'需要复核',ok?'':'redtag')
 if(page==='report'&&manager()){
  const list=rooms.flatMap(r=>r.orders.map(o=>({...o,sid:r.id,trial:!!r.group}))).filter(onBoard).sort((x,y)=>y.last-x.last)
  return above+'<div class="dispatch filters">'+[['','全部方式'],['public','全校抢单'],['direct','指定同伴']].map(([k,v])=>btn('deskMode:'+k,v,deskMode===k?'active':'')).join('')+'</div><div class="chips">'+[['','全部'],['run','执行中'],...Object.entries(status)].map(([k,v])=>btn('deskFilter:'+k,v,filterDesk===k?'chosen':'')).join('')+'</div>'+top('订单明细',btn('export','导出明细','link'))+
  (list.length?list.map(o=>'<div class="box record"><div class="between"><b>'+(o.trial?'体验 ':'空间 ')+o.sid+' · '+sn(o)+'</b>'+tag(status[o.state])+'</div><p>'+(o.campus?'全校抢单':'指定同伴')+' · '+esc(o.cat)+'</p><small>'+reportTimeLabel(o)+'</small>'+(o.campus?'<p>'+esc(o.pick)+' → '+esc(o.dest)+'</p>':'')+'<div class="between"><small>席位 '+esc(o.a.toUpperCase())+' → '+esc(recipient(o))+'</small><b>'+point(o.n)+' 积分</b></div></div>').join(''):empty('暂无订单'))
 }
 if(page==='finance'&&manager()){
  return above+top('积分核对',labelGood)+rooms.map(r=>'<div class="box bank">'+top('空间 '+r.id,tag(r.valid?'核对相符':'异常'))+
   '<div class="rowgrid"><b>成员</b><b>可用</b><b>冻结</b></div>'+r.wallet.map(w=>'<div class="rowgrid"><span>席位 '+esc(w.role.toUpperCase())+'</span><b>'+point(w.cash)+'</b><b>'+point(w.hold)+'</b></div>').join('')+'<p>已放款 '+point(r.paid)+' · 退回 '+point(r.back)+'</p></div>').join('')
 }
 const total=sum('volume')
 return above+'<div class="runner"><div class="between"><span>我的单</span>'+labelGood+'</div><h1>'+total+' <small>单</small></h1><div class="numbers">'+[['待接单',count('wait'),'wait'],['执行中',count('taken')+count('sent'),'run'],['待调解',count('review'),'review']].map(([k,n,f])=>btn('deskJump:'+f,'<small>'+k+'</small><strong>'+n+'</strong>','tile','aria-label="'+k+' '+n+' 单，点开看"')).join('')+'</div></div>'+
 top('虚拟积分',tag('累计 '+point(sum('total'))))+
 '<div class="box breakdown">'+[['担保中','held'],['已放款','paid'],['已退回','back']].map(([n,k])=>'<div class="between"><span>'+n+'</span><b>'+point(sum(k))+'</b></div>').join('')+'</div>'+
 top('订单分布')+'<div class="box bars">'+Object.entries(status).map(([k,n])=>'<div><span>'+n+'</span><progress max="'+(total||1)+'" value="'+count(k)+'"></progress><b>'+count(k)+'</b></div>').join('')+'</div>'+
 (manager()?'<div class="box links">'+line('list','订单明细',total+' 单','report')+line('wallet','积分明细',rooms.length+' 个空间','finance')+line('pin','公共取件点','','sites')+'</div>':btn('cases','处理争议 '+count('review')+arrow,'primary wide'))+
 '<p class="foot">数据更新于 '+fmt(panel.at)+' · 北京时间</p>'
}
function render(scroll=false){
 header();bottom()
 const fn={login,home,draft:drafts,orders,wallet,profile,detail,desk:report,cases,finance:report,report,retry:()=>empty('连接未成功',btn('retry','重新连接','primary'))}
 $('app').innerHTML=fn[page]?fn[page]():'<p class="loader">正在同步…</p>'
 if(busy)busyState()
 if(scroll)window.scrollTo(0,0)
}

