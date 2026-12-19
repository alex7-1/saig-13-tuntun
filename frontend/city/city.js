'use strict';
glyphs.moon='M20.5 14.3A8.5 8.5 0 0 1 9.7 3.5 8.5 8.5 0 1 0 20.5 14.3Z';
glyphs.sun='M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9ZM12 2v2M12 20v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M2 12h2M20 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4';
// 页头的明暗按钮：亮色时显示月亮，暗色时显示太阳（2026-12-19）。
const themeBtn=()=>{const d=window.SaigTheme?.get()==='dark';return btn(ic(d?'sun':'moon',19),'theme','link','aria-label="'+(d?'换成亮色':'换成暗色')+'" title="'+(d?'换成亮色':'换成暗色')+'"')};
glyphs.card='M4 5H20Q22 5 22 7V17Q22 19 20 19H4Q2 19 2 17V7Q2 5 4 5ZM2 10H22M6 15H10';
glyphs.bell='M4 17H20L18 14V9A6 6 0 0 0 6 9V14ZM10 20Q12 23 14 20';
glyphs.star='M12 2 15 8.5 22 9.5 17 14.5 18 22 12 18 6 22 7 14.5 2 9.5 9 8.5Z';
glyphs.book='M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20';
function flower(size=30){
 return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="13" fill="#176bff"/>'+Array.from({length:5},(_,i)=>'<path transform="rotate('+i*72+' 20 20)" d="M20 20C15 17 11 7 20 5C29 7 25 17 20 20" fill="#ffffff"/>').join('')+'<circle cx="20" cy="20" r="4" fill="#ffae27"/></svg>'
}
function tower(x,y,s=1){
 return '<g transform="translate('+x+' '+y+') scale('+s+')"><path d="M-44 0H44L35-7H-35Z" fill="#17526a"/><path d="M0-145V-118" stroke="#8c4a2e" stroke-width="2"/><path d="M0-144l-3 7h6Z" fill="#d39335"/>'+Array.from({length:5},(_,i)=>{
  const w=30-3*i;
  return '<g transform="translate(0 '+(-6-i*24)+')"><path d="M-'+w+' 0h'+w*2+'v-16h-'+w*2+'Z" fill="#a44525"/><path stroke="#f4b743" stroke-width="2.2" d="M-'+(w+3)+' -2H'+(w+3)+'M-'+w+' -12H'+w+'"/>'+Array.from({length:7},(_,j)=>'<rect fill="#ffdc82" x="'+((j-3)*w*.27-1.6)+'" y="-11" width="3.2" height="7"/>').join('')+'<path d="M-'+(w+14)+' -25Q-'+w+' -14 0 '+(i===4?-31:-23)+'Q'+w+' -14 '+(w+14)+' -25L'+(w+5)+' -14H-'+(w+5)+'Z" fill="#184458" stroke="#ffbe52" stroke-width="2" stroke-linejoin="round"/></g>'
 }).join('')+'</g>'
}
function bridge(x,y,s=1){
 return '<g transform="translate('+x+' '+y+') scale('+s+')"><path d="M0 0H390M0-12H390" fill="none" stroke="#ffe3a9" stroke-width="2.6"/>'+Array.from({length:22},(_,i)=>'<path d="M'+(18*i)+' 0l9-12 9 12" stroke="#fff0c5" stroke-width="1.4" fill="none"/>').join('')+Array.from({length:5},(_,i)=>'<path d="M'+(18+i*90)+' 0h12l-2 25h-8Z" fill="#295769"/><path d="M'+(20+i*90)+' 1v21" stroke="#ffbc67" stroke-width="4"/>').join('')+'</g>'
}
function skyline(){
 return '<svg class="skyline" viewBox="0 0 410 210" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">'+
 '<defs><linearGradient id="sky" x1=".08" y1=".12" x2=".94" y2=".6"><stop stop-color="#0752da"/><stop offset=".54" stop-color="#2387fc"/><stop offset=".82" stop-color="#64c9ff"/><stop offset="1" stop-color="#ffdfac"/></linearGradient></defs>'+
 '<rect width="410" height="210" fill="url(#sky)"/><circle cx="330" cy="95" r="66" fill="#fff2ad" opacity=".4"/><circle cx="330" cy="95" r="57" fill="#fff1b6"/>'+
 '<path d="M218 45q20 0 25-8 8-21 25 0 16 0 19 8ZM355 60q18 0 22-7 8-12 15 0 18-4 22 7Z" fill="#fffbe4" opacity=".75"/>'+
 '<path d="M5 160Q100 118 140 145T260 135Q290 119 318 140T410 112V210H0Z" fill="#61c0fe"/>'+
 '<path d="M160 165V124H174V159H182V110H196V164H206V107L210 104V91H214V104L219 107V162H231V121H241V160H254V135H270V162Z" fill="#3289de"/>'+
 tower(333,141,.82)+'<path d="M238 173q56-38 78-37 58 1 94-23v67Z" fill="#2494cf"/><path d="M290 152q40-34 75-9 30-19 53-11v32Z" fill="#1969ad"/>'+
 '<path d="M0 150Q80 132 210 162T410 149V210H0Z" fill="#3aa9ec"/>'+bridge(124,162,.83)+
 '<path d="M0 160Q88 137 205 175T410 169V211H0Z" fill="#1469cd"/><path d="M0 184Q88 158 204 194T410 182V211H0Z" fill="#0b50b7"/>'+
 '<path d="M235 187q72 15 149-2M335 198l32-3M194 174l32 9" stroke="#72dcd1" stroke-width="2" fill="none"/><path d="M245 67q6-5 11 1 5-8 10-7m-35 18q4-4 8 0 3-6 8-5" fill="none" stroke="#165793" stroke-width="2" stroke-linecap="round"/></svg>'
}
function placeArt(i){
 const sky=['#ffb370','#68c6ff','#8bd9fb'][i];
 return '<svg viewBox="0 0 220 120" class="placeart" aria-hidden="true"><rect width="220" height="120" fill="'+sky+'"/><circle cx="'+(i===0?151:74)+'" cy="46" r="28" fill="#fff4c7"/><path d="M0 80Q70 56 110 71T220 48V120H0Z" fill="#5fae9c"/><rect y="84" width="220" height="36" fill="#4299ac"/>'+
 (i===0?bridge(-19,87,.86)+'<path d="M140 40h10v42h-10Zm0 1V30l5-8 5 8v10ZM178 48h14v34h-14Z" fill="#39687d"/>':i===1?tower(133,97,.64)+'<path d="M0 112q38-29 70-13 63-21 96-6l55-25v53H0Z" fill="#1e756f"/>':'<path d="M117 91l15-37V91ZM136 63l13 28H136Z" fill="#fffbde"/><path d="M112 93h42l-8 6h-26Z" fill="#bd4c30"/><path d="M0 113l100-13L0 74Z" fill="#238977"/><path d="M22 91V52m22 40V59m-11 38V42" stroke="#3f6257" stroke-width="3"/><path d="M15 78l7-37 7 37h-3l8-47 9 47 2-33 9 34Z" fill="#0b6c60"/>')+
 '<path d="M109 107h53m7 0h10m-98 5h26m-65-12h22" stroke="#b3efe7" fill="none" stroke-linecap="round" stroke-width="2"/></svg>'
}
const spots=[
 ['长江大桥','江岸漫步','在江边看桥梁的钢架线条，找一处能同时看到桥和江面的位置。','在步道上看一艘船从桥下经过。'],
 ['黄鹤楼','登高望远','沿着楼檐从下往上数一数，看看每层屋檐有哪些变化。','写下一句你想起的诗。'],
 ['东湖绿道','湖畔骑行','选一段临水的绿道，看看树影和湖面的颜色。','听一听湖边的鸟叫。']
];
const spotKey=i=>'spot.'+(demo?'guest':sid)+'.'+role+'.'+i;
function visit(i){
 const [name,sub,p,t]=spots[i],key=spotKey(i),done=storage.get(key)==='yes';
 show(name,placeArt(i)+'<h3 class="placeTitle">'+sub+'</h3><p>'+p+'</p><div class="box">'+t+'</div>'+btn(done?'取消打卡':'点亮足迹','stamp:'+i,done?'soft full':'btn full')+'<p class="hint">仅在本机记下足迹，不读取位置，不发放权益。</p>')
}
function replyTip(){return !demo&&account?.unread?note('chat','反馈有新回复','查看管理员的处理说明','feedback'):''}
function cityTitle(){return '<div class="logo cityTitle">'+flower()+'武汉市青年卡</div>'}
const inCity=()=>['card','inbox','me'].includes(screen);
function cityNav(){
 const pending=(!demo&&account?.unread)||mine().some(o=>unseen(o)||needs(o));
 return [['card','青年卡','card'],['home',role==='m'?'调解台':'豚豚互助','people'],['inbox','消息','bell'],['me','我的','user']].map(([k,l,i])=>btn(ic(i,23)+l+(k==='inbox'&&pending?'<i class="blip"></i>':''),'go:'+k,k===screen?'active':'')).join('')
}
const needs=o=>role==='m'?o.state==='review':(o.b===role&&['wait','taken'].includes(o.state))||(o.a===role&&o.state==='sent');
function cityCard(){
 const all=mine(),pending=all.filter(needs),alarm=all.find(o=>unseen(o)&&open(o)),review=all.find(o=>o.state==='review'),focus=alarm||review||pending[0];
 const m=role==='m',isChat=focus&&(focus.reason||unseen(focus));
 const notify=focus?note(isChat?'chat':'bell',alarm?(alarm.reason?'有新的争议或留言':'收到订单留言'):review?'有互助正在调解':pending.length+' 笔互助等你处理',esc(focus.title)+' · '+(isChat?(focus.reason?'调解记录':'联系对方'):status[focus.state]),(isChat?'thread:':'order:')+focus.id):'';
 const title=m?'豚豚调解台':'豚豚互助';
 // 青年卡服务格：派单、接单、我的单已在底栏，这里放其他常用服务，不再重复派单入口。
 const shortcuts=m?[['争议单','go:orders','list'],['消息','go:inbox','bell'],['我的','go:me','user']]:hasDispatch()?[['问豚豚','go:chat','chat'],['积分账本','go:ledger','ledger'],['我的信用','kit:credit','star'],['消息','go:inbox','bell']]:[['我要派单','go:new','plus'],['我的单','go:orders','list'],['积分账本','go:ledger','ledger'],['问豚豚','go:chat','chat']];
 const card='<div class="citizen">'+skyline()+'<div class="cardText"><div class="simlabel">'+ic('shield',15)+(demo?'体验区':account?.group?'现场第 '+account.group+' 组':inMiniApp?'校园互助':'比赛沙盒')+'</div><h1>武汉市青年卡</h1><span>江城有你　青春有约</span></div><div class="cardOwner">'+avatar(role)+'<b>'+esc(users[role])+'</b></div></div>';
 const main='<div class="card coop">'+(hasDispatch()?'<div class="kit">'+tunyaGuides()+'</div>':'')+(hasDispatch()?'<div class="talkCoop">'+btn(tunyaMascot(),'kit:talk','coopart','aria-label="和豚豚语音对话"'):'')+btn((hasDispatch()?'':'<span class="coopart">'+tunyaMascot()+'</span>')+'<span class="grow"><strong>'+title+'</strong>'+(hasDispatch()?'<small data-talk-use>'+delivery.soundUse()+'</small>':'<small>'+(m?'核实双方说明 · 处理争议':'校园互助 · 虚拟积分担保')+'</small>')+'</span><span class="enter">'+(m?'去处理':'进入')+ic('right',15)+'</span>','go:home','entry')+(hasDispatch()?'</div>':'')+(hasDispatch()&&account.side==='take'?delivery.voiceEntry():'')+notify+
 '<div class="smallgrid">'+shortcuts.map(([t,k,i])=>btn(ic(i,25)+t,k)).join('')+'</div>'+
 (!m&&account?.side!=='take'?'<div class="fastlane">'+topics.slice(0,4).map((name,i)=>btn(pic(name)+name,'quick:'+i)).join('')+'</div>':'')+'</div>';
 const stampCount=spots.filter((x,i)=>storage.get(spotKey(i))==='yes').length;
 const find=btn('<span>'+ic('pin',17)+'武汉</span><i></i>'+ic('search',18)+'<span class="grow">搜服务、订单、景点</span><b>搜索</b>','find','finder','aria-label="搜索服务、订单和景点"');
 return '<div class="top cityTop">'+cityTitle()+'<div class="row">'+themeBtn()+btn(ic('hint',18)+'新手指引',demo?'tour':'guide','link')+btn(ic('chat',20),'go:inbox','link','aria-label="消息"')+'</div></div>'+find+card+replyTip()+main+
 (hasDispatch()?delivery.reminders('card'):'')+
 section('江城漫游','<small>我的足迹　'+stampCount+' / 3</small>')+'<div class="places">'+spots.map(([n,s],i)=>btn(placeArt(i)+'<strong>'+n+'</strong><small>'+(storage.get(spotKey(i))==='yes'?'已打卡 ✓':s)+'</small>','visit:'+i)).join('')+'</div>'+
 '<div class="sandboxlabel">'+(inMiniApp?'虚拟积分 · 不能提现、不能买卖 · 只在本平台用':'比赛沙盒 · 仅用虚拟积分 · 不连接官方卡账户')+'</div>'
}
function inbox(){
 const all=mine();
 return title('消息' ,'card')+replyTip()+(all.length?'<div class="card list">'+all.map(o=>{
  const last=o.thread?.at(-1),chat=last&&open(o)&&last.t===o.last;
  const subject=chat?(last.issue?'提交了异议':o.reason?'调解留言':'订单留言'):(o.ruling?'调解已结束':o.state==='wait'&&o.b===role?'收到接单邀请':status[o.state]);
  return btn('<span class="inIco">'+ic(chat?'chat':'bell')+'</span><div class="grow"><div class="bt"><b>'+subject+'</b><small>'+Shell.when(o.last,now())+'</small></div><div class="text">'+esc(o.title)+'</div><small>'+(chat?esc(users[last.u])+'　'+esc(last.text):sn(o)+' · '+fee(o.n)+' 积分')+'</small></div>'+ic('right',16),(chat?'thread:':'order:')+o.id,'item msgRow')
 }).join('')+'</div>':empty('还没有消息','订单进度、留言和调解消息会显示在这里。',btn(hasDispatch()?'去派单':'去看看',hasDispatch()?'go:send':'go:home','soft mini')))
}
function cityLaunch(file){
 return '<div class="launchbrand">'+cityTitle()+'<div class="cityScene">'+skyline()+(file?'':'<span class="ttRoam" data-roam="launch">'+tunyaMascot()+'</span>')+'<div class="hello"><span>'+ic('shield',16)+(inMiniApp?'校园互助':'比赛沙盒')+'</span><h1>豚豚互助</h1><small>校园互助 · 虚拟积分担保</small></div></div>'+(file?'':'<div class="deskCode"><img src="./phone.png" alt="手机扫码打开"><div><b>扫码用手机打开</b><small>登录后，从青年卡进入豚豚互助</small></div></div>')+'</div>'
}
glyphs.search='M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5';
function findService(){
 // 搜一搜的服务名和底栏、按钮同名；扫码身份只列它能用的那一边。
 const side=account?.side,tools=[['我的单','go:orders','list'],['消息','go:inbox','bell'],[role==='m'||demo||account?.group?'新手指引':'看图教程','tour','hint']];
 if(hasDispatch()){
  if(side!=='take')tools.unshift(['我要派单','go:send','send'])
  if(side!=='send')tools.splice(side?0:1,0,['我要接单','go:take','bike'])
  tools.push(['我的信用','kit:credit','star'])
  if(!side)tools.push(['帮我带饭','quick:1','people'],['带饭与隐私','kit:prefs','shield'])
 }else if(role!=='m')tools.unshift(['我要派单','go:new','plus'])
 if(role!=='m')tools.push(['积分账本','go:ledger','ledger'],['问豚豚','go:chat','chat'])
 if(role!=='m'&&side!=='take')tools.push([hasDispatch()?'语音对话':'语音派单','go:voice','mic'],...topics.map((t,i)=>[t,'quick:'+i,'send']));
 const places=spots.map(([t],i)=>[t,'visit:'+i,'pin']);
 show('搜一搜','<div class="findBox">'+ic('search')+'<input type="search" id="searchCity" autocomplete="off" maxlength="35" aria-label="搜索内容" placeholder="搜服务、订单、景点"></div><div id="findList" aria-live="polite"></div>');
 const input=$('searchCity'),out=$('findList');
 function update(){
  const query=input.value.trim().toLowerCase(),match=x=>x.toLowerCase().includes(query);
  const links=[...tools,...places].filter(([t])=>match(t)||t==='帮我带饭'&&/带份饭|帮我带一份饭|吃饭|点餐|外卖/.test(query)),orders=mine().filter(o=>match(o.title)||match(o.cat)||match(sn(o))).slice(0,query?20:3);
  if(query&&hasDispatch())links.unshift(...delivery.dishes.filter(([name])=>match(name)))
  out.innerHTML=(links.length?section('服务与景点')+'<div class="findLinks">'+links.map(([label,k,g])=>btn(ic(g,16)+label,k,'soft mini')).join('')+'</div>':'')+(orders.length?section(query?'订单':'最近订单')+list(orders):'')||'<p>暂时没找到，试试其他关键词。</p>'
 }
 input.oninput=update;update();input.focus()
}
function entryPage(){
 return location.hash==='#help'?'home':'card'
}
