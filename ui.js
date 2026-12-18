'use strict';
const $=id=>document.getElementById(id),esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;"),sheet=$('sheet'),root=$('root');
const demoNames={...users};
let liveSlot=new URLSearchParams(location.search).get('group')||'';
if(!/^[1-9]\d{0,14}[ab]$/.test(liveSlot))liveSlot='';
const liveHeaders=()=>liveSlot?{'X-TT13-Pair':liveSlot}:{};
function selectSlot(v){
 liveSlot=v;history.replaceState(null,'',location.pathname+(v?'?group='+v:''))
}
const storageKey=k=>'tt13.v2.'+(liveSlot?'group.'+liveSlot+'.':'')+k;
const storage={get(k){try{return localStorage.getItem(storageKey(k))}catch{return null}},set(k,v){try{localStorage.setItem(storageKey(k),v)}catch{}}};
let user=null,account=null,role='a',demo=false,local=null,sid=0,model=null,sig='',offset=0,screen='home',orderId=0,askId=0,filter='全部',category=0,selected='b',signup=false,tour=0,locked=false,reading=false,toastTimer,fromDetail='orders',returnChat='',lastDay='',netOK=true;
const now=()=>Date.now()+offset;
const btn=(label,key,cls='',extra='')=>'<button type="button" data-k="'+key+'" class="'+cls+'" '+extra+'>'+label+'</button>';
const menu=(label,key,icon,desc='')=>btn(ic(icon)+'<span class="grow">'+label+'</span><small>'+esc(desc)+'</small>'+ic('right',17),key,'menu');
const empty=(h,p,link='')=>'<div class="card empty">'+brand()+'<h3>'+h+'</h3><p>'+p+'</p>'+link+'</div>';
const title=(text,back='home',more='')=>'<div class="top title">'+btn(ic('left'),'go:'+back,'round','aria-label="返回"')+'<h1>'+text+'</h1>'+(more||'<span style="width:39px"></span>')+'</div>';
const section=(h,r='')=>'<div class="bt section"><h2>'+h+'</h2>'+r+'</div>';
const logo=()=>'<div class="logo">'+brand()+'豚豚互助</div>';
const activeOrder=()=>model?.orders?.[orderId];
const mine=()=>rows(model),wallet=()=>model.wallet[role];
function tag(o){return '<span class="tag '+o.state+'">'+(o.state==='wait'&&o.b===role?'待我接单':o.state==='sent'&&o.a===role?'待我确认':status[o.state])+'</span>'}
function field(label,k,opts=''){return '<label for="'+k+'">'+label+'</label><input id="'+k+'" name="'+k+'" '+opts+'>'}
function password(l='密码',k='password',login=false){return '<label for="'+k+'">'+l+'</label><div class="password"><input type="password" required minlength="8" maxlength="96" id="'+k+'" name="'+k+'" placeholder="至少 8 位" autocomplete="'+(login?'current':'new')+'-password">'+btn(ic('eye'),'eye:'+k,'','aria-label="显示或隐藏密码"')+'</div>'}
function submit(label,cls='btn full'){return '<button class="'+cls+'" type="submit">'+label+'</button>'}
function form(k,body,txt){return '<form data-form="'+k+'">'+body+'<div class="error" role="alert"></div>'+submit(txt)+'</form>'}
function auth(){
 document.body.dataset.page='login';
 const file=location.protocol==='file:';
 const online=file?'<a class="btn full" href="https://js-sfhy.com/saig/13/">打开在线版</a><div class="box">在线版可注册账号、邀请同伴和跨设备接单。本机可直接体验示例。</div>':
 form(signup?'register':'login',(signup?field('昵称','nick','placeholder="起个虚拟昵称" maxlength="10" required autocomplete="nickname"'):'')+field('账号','login','required maxlength="20" placeholder="字母开头，4 至 20 位" autocorrect="off" autocapitalize="off" autocomplete="username"')+password('密码','password',!signup)+(signup?'<p class="hint">请用虚拟昵称和新密码，勿填真实资料。</p>':'')+(signup?'':'<p class="hint">请用比赛账号，勿填官方青年卡密码。</p>'),signup?'注册并进入':'登录');
 root.innerHTML=`<div class="launch">${cityLaunch(file)}<div class="auth"><div class="bt"><h2>${signup?'创建比赛账号':file?'打开青年卡':'比赛账号登录'}</h2>${file?'':btn((signup?'去登录':'注册账号')+ic('right',16),'flip','link')}</div>${online}${btn('先体验一下','demo','soft full')}<div class="bt" style="margin-top:7px"><a class="link" href="${file?'https://js-sfhy.com/saig/13/live.html':'./live.html'}" style="font-size:14px;text-decoration:none;color:#0965db;font-weight:650">现场配对</a>${btn(ic('hint',17)+'新手指引','tour','link')}${btn('隐私说明','privacy','link')}</div></div><div class="under">参赛作品 · 仅用虚拟积分 · 未接入官方账户</div></div>`

}
function nav(){
 if(inCity())return cityNav();
 const items=role==='m'?[['home','工作台','home'],['orders','调解单','list'],['me','我的','user']]:[['home','互助','home'],['orders','互助单','list'],['new','发互助','plus'],['chat','客服','chat'],['me','我的','user']];
 return items.map(([k,l,i])=>btn((k==='new'?'<span>'+ic(i,25)+'</span>':ic(i,23))+l,'go:'+k,k==='new'?'mid':screen===k?'active':'')).join('')
}
function person(){
 return btn(avatar(role)+esc(users[role])+ic('down',16),demo?'roles':'spaces','smava link')
}
function head(){
 return '<div class="top"><div class="moduleTitle">'+btn(ic('left',16)+'青年卡','go:card','link')+'<b>'+(role==='m'?'调解台':'豚豚互助')+'</b></div><div class="row">'+person()+'</div></div>'
}
function taskRow(o){
 const other=role==='m'?users[o.a]+' / '+users[o.b]:o.a===role?'我委托'+users[o.b]:users[o.a]+'委托我';
 return btn(pic(o.cat)+'<div class="grow"><div class="text">'+esc(o.title)+'</div><small>'+esc(other)+' · '+(day(o.last)===day(now())?time(o.last).slice(6,11):time(o.last).slice(0,5))+'</small></div><div class="end"><b>'+fee(o.n)+' 分</b>'+tag(o)+'</div>','order:'+o.id,'item')
}
function list(arr){return '<div class="card list">'+arr.map(taskRow).join('')+'</div>'}
function note(icon,h,l,k){return btn('<span class="ico">'+ic(icon)+'</span><span class="grow"><b>'+h+'</b><small>'+l+'</small></span>'+ic('right',17),k,'notice')}
function home(){
 const all=mine(),current=all.filter(o=>open(o)),take=current.filter(o=>(o.a===role&&o.state==='sent')||(o.b===role&&['taken','wait'].includes(o.state)));
 const reviews=current.filter(o=>o.state==='review');
 if(role==='m')return head()+'<div class="detailhead"><h1>调解工作台</h1><p>待核实 '+reviews.length+' 单 · 已处理 '+(all.length-reviews.length)+' 单</p></div>'+section('等待处理')+(reviews.length?list(reviews):empty('暂时没有新争议','同学申请调解后，订单会出现在这里。'))+section('近期结案')+list(all.filter(o=>!open(o)).slice(0,5));
 const w=wallet(),cash=fee(w.cash).split('.');
 const hero=`<div class="hero" id="hero"><div class="wallet">${btn('可用积分 '+ic('right',16),'go:ledger')}<div class="sum num">${cash[0]}<span>.${cash[1]}</span></div><div class="chip">${ic('shield',16)}只用虚拟积分</div></div>${swim()}<div class="strip"><div><small>冻结中</small><b>${fee(w.hold)}</b></div><div><small>今日可用额度</small><b>${fee(remain(model,role,now()))}</b></div>${btn('账本'+ic('right',14),'go:ledger')}</div></div>`;
 const quick='<div class="quick">'+topics.slice(0,4).map((c,i)=>btn(pic(c)+['帮我取件','带份饭','借还书','帮我打印'][i],'quick:'+i)).join('')+'</div>';
 const pending=reviews.find(o=>unseen(o))||current.find(o=>unseen(o));
 const tip=pending?note('chat',pending.reason?'有新的争议或留言':'收到对方的留言',esc(pending.title)+' · '+(pending.reason?'查看调解记录':'查看订单留言'),'thread:'+pending.id):
 reviews.length?note('chat',reviews.length+' 笔互助正在调解','查看双方留言，或问豚豚积分去向','thread:'+reviews[0].id):
 !peers().length?note('people','邀请第一位同伴','对方加入后，就能一起发单和接单','invite'):note('hint','第一次用豚豚？','跟着新手指引，试试怎么发单','tour');
 return head()+hero+quick+tip+(peers().length?assistEntry():'')+section('等我处理'+(take.length?' <span class="badge">'+take.length+'</span>':''),btn('全部订单'+ic('right',15),'go:orders','link'))+(take.length?list(take):empty('暂时没有待办','有新的接单邀请或送达消息，会在这里提醒。',btn('发互助','go:new','soft mini')))+(current.length>take.length?section('其他进行中')+list(current.filter(o=>!take.includes(o))):'')+(all.length>current.length?section('最近完成')+list(all.filter(o=>!open(o)).slice(0,3)):'')
}
function orderList(){
 const groups=role==='m'?['全部','调解中','已结清']:['全部','我发的','收到的','调解中','已结清'];
 let a=mine().filter(o=>filter==='全部'||(filter==='我发的'?o.a===role:filter==='收到的'?o.b===role:filter==='调解中'?o.state==='review':!open(o)));
 return title(role==='m'?'调解订单':'我的互助单','home',role==='m'?'':btn(ic('ledger')+'账本','go:ledger','link'))+'<div class="tabs">'+groups.map(g=>btn(g,'filter:'+g,g===filter?'active':'')).join('')+'</div>'+(a.length?list(a):empty('暂时没有订单','换个分类看看，或邀请同伴发起互助。'))
}
function peers(){return people.filter(p=>p!==role&&users[p])}
function make(){
 const ps=peers(),w=wallet();const h=title('发互助','home',btn('限额','go:limits','link'));
 if(!ps.length)return h+empty('先邀请一位同伴','每笔互助都单独发给你选中的人。对方登录后，通过一次性邀请码加入。',btn('邀请同伴','invite','btn'))+note('switch','也可以先逛体验区','用虚构人物体验一笔完整的订单','demo');
 if(!ps.includes(selected))selected=ps[0];
 const defaultTitles=['帮取一件快递','帮带一份午餐','帮取图书馆预约书','帮打印两份材料',''];
 return h+assistEntry()+form('new',`<div class="card orderPanel"><h3>需要什么帮助？</h3>
 <div class="fgrid spacer">${topics.map((n,i)=>btn(pic(n)+n,'cat:'+i,'radio '+(category===i?'on':''))).join('')}</div>
 ${field('互助内容','task','maxlength="34" required placeholder="简单说说需要帮什么" value="'+defaultTitles[category]+'"')}
 <label for="desc">交接说明 <small style="display:inline">选填</small></label><textarea id="desc" name="desc" maxlength="110" rows="2" placeholder="说清数量、时间和公共交接点"></textarea>
 <div class="hint">只填写虚构信息，不留电话、住址或取件码。</div></div>
 <div class="card"><h3>请谁帮忙？</h3><div class="fgrid spacer">${ps.map(p=>btn(avatar(p)+esc(users[p]),'peer:'+p,'radio '+(p===selected?'on':''))).join('')}</div>
 <div class="two">${field('跑腿费 · 积分','value','value="12" required inputmode="decimal" maxlength="8"')}<div><label for="ttl">接单时限</label><select name="ttl" id="ttl"><option value="10">10 秒（演示）</option><option value="60">1 分钟</option><option value="300">5 分钟</option><option value="900" selected>15 分钟</option><option value="1800">30 分钟</option><option value="3600">1 小时</option><option value="7200">2 小时</option><option value="21600">6 小时</option></select></div></div>
 <p class="sub">单笔上限 ${fee(w.cap)} · 今日剩余 ${fee(remain(model,role,now()))}</p><div id="preview" class="box"></div></div>`,'确认冻结并发单')
}
function trace(o){
 const a=model.audit.per[o.id],ev=model.events.filter(e=>e.id===o.id).reverse();
 return '<div class="card"><div class="bt"><h3>订单流水</h3><span class="tag">'+ic('check',14)+(a.ok?'本单核平':'待核实')+'</span></div><p class="sub">已冻 '+fee(a.f)+' ＝ 在保 '+fee(a.h)+' ＋ 放款 '+fee(a.p)+' ＋ 退回 '+fee(a.r)+'</p><div class="steps">'+ev.map(e=>'<div class="step"><i></i><div><div class="bt"><b>'+e.label+'</b><small>'+time(e.t)+'</small></div><p>'+esc(users[e.who]||'系统')+' · '+(e.n?esc(e.from==='hold'?'担保账户':users[e.from])+' → '+esc(e.to==='hold'?'担保账户':users[e.to])+' '+fee(e.n)+' 分':'余额不变')+'</p>'+(e.note?'<small>'+esc(e.note)+'</small>':'')+'</div></div>').join('')+'</div></div>'
}
function detail(){
 const o=activeOrder();if(!o)return title('互助详情')+empty('订单不存在','请返回订单列表');
 const a=role===o.a,b=role===o.b,m=role==='m';
 const hints={wait:'接单剩余 <b id="countdown" data-due="'+o.due+'"></b> ，无人接单将自动退回。',taken:'已接单。请按约定交接，积分仍在担保中。',sent:a?'请核对物品和数量。没收齐可申请调解。':'已标记送达，等待发单人确认。',review:'积分继续冻结，等待调解员核实。双方可补充说明。',paid:'已转入'+esc(users[o.b])+'的可用积分。',back:(o.ruling?'调解员裁定退回。':'接单超时。')+'已退还'+esc(users[o.a])+'。'};
 const acts=[];
 if(b&&o.state==='wait')acts.push(btn('接下互助','take','btn'));
 if(b&&o.state==='taken')acts.push(btn('标记送达','send','btn'));
 if(a&&o.state==='sent')acts.push(btn('确认收到','pay','btn'));
 if(!m&&['sent','taken'].includes(o.state))acts.unshift(btn('申请调解','dispute','outline'));
 if(o.reason)acts.push(btn('调解记录','thread:'+o.id,m?'outline':'btn'));
 if(m&&open(o))acts.push(btn('处理争议','resolve','btn'));
 if(!m)acts.unshift(btn(ic('chat',18)+'问豚豚','ask:'+o.id,'link'));
 if(!open(o)&&!m&&!o.reason)acts.push(btn('查账本','go:ledger','soft'));
 const stepOwner=({wait:o.b,taken:o.b,sent:o.a,review:'m'})[o.state];
 return title('互助详情',fromDetail,person())+`<div class="detailhead ${o.state}"><div class="bt"><h1>${status[o.state]}</h1><b class="lead num">${fee(o.n)} 分</b></div><p>${hints[o.state]}</p></div>
 ${a&&o.state==='wait'?'<div class="jumpBox"><div><b>超时演示</b><small>仅快进本单</small></div>'+btn(ic('clock',17)+'快进15分钟','jump','outline')+'</div>':''}
 ${demo&&stepOwner&&role!==stepOwner?'<div style="margin-bottom:12px">'+note('switch','切换为'+esc(users[stepOwner]),stepOwner==='m'?'用调解员身份查看双方说明':'以这位同学的身份继续体验','role:'+stepOwner)+'</div>':''}
 <div class="card"><div class="row">${pic(o.cat)}<div><h2>${esc(o.title)}</h2><small>${sn(o)}　·　${o.cat}</small></div></div>${o.desc?'<p>'+esc(o.desc)+'</p>':''}
 <div class="meta"><p><small>发起人</small><b>${esc(users[o.a])}</b></p><p><small>接单人</small><b>${esc(users[o.b])}</b></p><p><small>下单时间</small>${time(o.at)}</p><p><small>接单期限</small>${time(o.due)}</p></div></div>
 ${o.reason?'<div class="card"><h3>争议进展</h3><p>'+esc(o.reason)+'</p><div class="box">'+(o.ruling?'裁定依据　'+esc(o.ruling):o.thread.some(e=>e.u==='m')?'调解员已回复，请查看调解记录。':'已转人工，尚未收到调解员回复。')+'</div>'+btn('调解记录 · '+o.thread.length+' 条'+ic('right',15),'thread:'+o.id,'link')+'</div>':''}
 ${!m&&!o.reason&&!(o.campus&&o.state==='wait')&&(open(o)||o.thread)?note('chat',open(o)?'联系对方':'查看留言',o.thread?.length?(unseen(o)?'有新留言 · ':'')+esc(o.thread.at(-1).text):'商量交接时间和物品数量','thread:'+o.id):''}
 ${trace(o)}<div class="foot">${acts.join('')}</div>`
}
function bubble(u,txt,at,own=false){
 return '<div class="talk '+(own?'mine':'')+'">'+(u==='bot'?'<div class="bot">'+brand()+'</div>':avatar(u))+'<div class="body"><small>'+esc(u==='bot'?'豚豚 · 智能客服':(users[u]||'同学')+(u==='m'&&users[u]!=='调解员'?' · 调解员':''))+(at?'　'+time(at).slice(0,11):'')+'</small><div class="bubble '+(own?'mine':'')+'">'+esc(txt)+'</div></div></div>'
}
function composer(k,placeholder){return '<form class="foot chat" data-form="'+k+'"><input id="msg" required maxlength="140" name="text" placeholder="'+placeholder+'" aria-label="'+placeholder+'" autocomplete="off">'+submit('发送','btn')+'</form>'}
function thread(){
 const o=activeOrder();if(!o)return detail();
 if(!o.reason)return title('订单留言','detail',btn(ic('chat',16)+'问豚豚','ask:'+o.id,'link'))+'<div class="card"><div class="bt"><b>'+sn(o)+' · '+fee(o.n)+' 分</b>'+tag(o)+'</div><p>'+esc(o.title)+'</p><p class="sub">双方可见，申请调解后调解员也能看到。请勿发送真实个人信息。</p></div>'+
 ((o.thread||[]).map(e=>bubble(e.u,e.text,e.t,e.u===role)).join('')||'<div class="box">和'+esc(users[role===o.a?o.b:o.a])+'商量一下怎么交接吧。</div>')+(open(o)?composer('message','发给对方'):btn('查看订单','go:detail','soft full'));
 const ready=!!users.m;
 return title('调解记录','detail',role!=='m'?btn(ic('chat',16)+'问豚豚','ask:'+o.id,'link'):'')+'<div class="card"><div class="bt"><b>'+sn(o)+' · '+fee(o.n)+' 分</b>'+tag(o)+'</div><p>'+esc(o.title)+'</p><p class="sub">这里的文字仅双方和调解员可见。请勿发送真实个人信息。</p></div>'+
 (open(o)?(!ready?'<div class="box gold">此空间还没有调解员。'+(role==='a'?'请邀请一位同伴担任调解员。':'请联系空间创建人邀请调解员。')+'</div>'+(role==='a'?btn('邀请调解员','invite:m','btn full'):''):demo&&role!=='m'?note('switch','已进入人工队列','体验区可切换为调解员处理','role:m'):role==='m'?btn('处理争议','resolve','btn full'):'<div class="box">已转人工。你可以补充说明，也能继续向豚豚咨询。</div>'):'<div class="box">处理完毕 · '+esc(o.ruling)+'</div>')+
 o.thread.map(e=>(e.issue?'<div class="divider">'+esc(users[e.u])+' 提交了异议</div>':'')+bubble(e.u,e.text,e.t,e.u===role)).join('')+(open(o)?composer('message','补充文字说明'):btn('查看订单','go:detail','soft full'))
}
function chat(){
 const a=mine();if(askId&&!model.orders[askId])askId=0;
 const o=model.orders[askId],records=model.chats[askId]||[];
 const qs=o?(o.state==='review'?['积分现在在哪？','谁在处理？','怎么补充证据？','多久能退回？']:['这单到哪一步了？','积分在哪里？','如何申请调解？','怎么查流水？']):['我的余额','今日还剩多少额度？','怎么邀请同学？','如何发起争议？'];
 return title('豚豚客服',returnChat||'home',btn('帮助','help','link'))+
 '<div class="card chatorder">'+ic('list')+'<select id="askId" aria-label="咨询的订单"><option value="0">通用咨询 · 选择订单</option>'+a.map(j=>'<option value="'+j.id+'" '+(j.id===askId?'selected':'')+'>'+sn(j)+' '+esc(j.title)+' · '+status[j.state]+'</option>').join('')+'</select></div>'+
 (o?.reason?note('people',open(o)?'已转人工 · 查看调解记录':'已结案 · 查看裁定依据','智能问答仅自己可见，补充材料请进调解记录','thread:'+o.id):o&&['taken','sent'].includes(o.state)?note('people','遇到问题，申请调解','核实期间，积分继续冻结','chatDispute'):'')+
 '<div class="talks">'+bubble('bot',o?'你好，我是豚豚。这笔互助单目前'+status[o.state]+'。你可以问我积分去哪了、接下来怎么办。':'你好，我是豚豚。可以查余额、查进度、解释限额。选一笔互助单，我会按这笔订单回答。')+
 records.map(e=>bubble(role,e.q,e.t,true)+bubble('bot',e.a,e.t)).join('')+'</div><div class="questions">'+qs.map((x,i)=>btn(x,'qs:'+i)).join('')+'</div>'+(o?btn('查看订单'+ic('right',14),'order:'+o.id,'link'):'')+composer('ask','问豚豚，别填个人信息')
}
function limits(){
 const w=wallet();
 return title('限额设置','me')+form('limits','<div class="card"><h2>控制每天的支出</h2><div class="two">'+field('单笔上限','cap','inputmode="decimal" required value="'+fee(w.cap)+'"')+field('每日上限','daily','inputmode="decimal" required value="'+fee(w.daily)+'"')+'</div><div class="box">单笔最高 50 分。今日已占用 '+fee(usage(model,role,now()))+' 分，还可用 '+fee(remain(model,role,now()))+' 分。</div><p class="sub">每天按北京时间零点重算。新单冻结时占用额度，放款不重复计算。退回只释放下单当天的额度。</p>'+btn('填入默认值','defaults','link')+'</div>','保存限额')+
 (model.notes.length?section('最近调整')+'<div class="card">'+model.notes.slice(-4).reverse().map(n=>'<div class="line"><small>'+time(n.t)+'</small>单笔 '+fee(n.cap)+' · 每日 '+fee(n.daily)+'</div>').join('')+'</div>':'')
}
function ledger(){
 const w=wallet();const records=model.events.filter(e=>e.n&&(model.orders[e.id].a===role||e.to===role)).reverse();
 return title('积分账本','me',btn(ic('export',16)+'导出','csv','link'))+
 '<div class="card"><div class="bt"><div><small>可用积分</small><b class="lead num">'+fee(w.cash)+'</b></div><div><small>冻结中</small><b class="lead num">'+fee(w.hold)+'</b></div><span class="tag">'+(model.audit.ok?'逐笔核平':'请核对')+'</span></div><p class="hint">期初 200 分。放款从担保转出，不再扣可用积分。</p></div>'+
 (records.length?'<div class="card list">'+records.map(e=>{
 const o=model.orders[e.id],isPay=e.from==='hold'&&e.to!==role;
 return btn('<div class="grow"><div class="text">'+(e.to===role&&o.a!==role?'帮忙收入':e.label)+' · '+esc(o.title)+'</div><small>'+time(e.t)+' · '+sn(o)+'</small><small>可用 '+fee(e.cash)+'　冻结 '+fee(e.hold)+'</small></div><b class="'+(e.to===role?'ok':'')+'">'+(e.to===role?'+':isPay?'在保 −':'−')+fee(e.n)+'</b>','order:'+e.id,'item')
 }).join('')+'</div>':empty('暂无流水','下单、收款或退回后，余额变动会显示在这里。'))
}
function me(){
 const m=role==='m';
 return title('我的','card',person())+'<div class="card"><div class="row">'+avatar(role)+'<div class="grow"><h2>'+esc(users[role])+'</h2><small>'+(demo?'虚拟同学体验区':account.group?'现场第 '+account.group+' 组':esc(account.rooms.find(x=>x.id===sid)?.owner)+'的空间')+' · '+(m?'调解员':role==='a'?'创建人':'同伴')+'</small></div>'+btn(!demo&&account.group?'组别':'切换',demo?'roles':'spaces','soft mini')+'</div></div>'+
 '<div class="card list">'+(!m?menu('积分账本','go:ledger','ledger',fee(wallet().cash)+' 分')+menu('限额设置','go:limits','cap','单笔 '+fee(wallet().cap)):'')+
 (demo?menu('切换身份','roles','switch')+menu('重置体验','reset','clock'):account.group?menu('现场配对','spaces','people','第 '+account.group+' 组'):((role==='a'?menu('邀请同伴','invite','people'):'')+menu('加入空间','join','plus')+menu('我的空间','spaces','switch')+menu('修改密码','password','lock')))+
 '</div><div class="card list">'+(!demo?menu('问题反馈','feedback','chat',account.unread?'有新回复':''):'')+menu('新手指引','tour','hint')+(!m?menu('智能客服','go:chat','chat'):'')+menu('使用说明','help','list')+menu('隐私说明','privacy','shield')+(!demo?menu('进入体验区','demo','switch'):'')+'</div>'+
 (location.protocol!=='file:'?'<div class="card list">'+menu('添加到桌面','install','plus','手机快捷入口')+'</div>':'')+
 (demo?btn(account?'回到我的账号':'登录或注册','leaveDemo','btn full'):btn('退出登录','logout','outline full'))+
 '<div class="sitefoot">豚豚互助 · 仅用虚拟积分<br>'+(location.protocol==='file:'?'':'<a href="./guide.pdf" target="_blank" rel="noopener">一页说明</a><a href="./flow.pdf" target="_blank" rel="noopener">状态图</a>'+Array.from({length:5},(_,i)=>'<a href="./step-'+(i+1)+'.png" rel="noopener" target="_blank">图'+(i+1)+'</a>').join(''))+'</div>'
}
function paint(keep=false){
 if(!model)return auth();
 const prev=scrollY;
 if(role==='m'&&['new','chat','ledger','limits'].includes(screen))screen='home';
 document.body.dataset.page=screen;
 const content=({voice,feedback,card:cityCard,inbox,home,orders:orderList,new:make,me,detail,ledger,limits,chat,thread})[screen]();
 const qr=location.protocol==='file:'?'':'<div class="scan"><img class="qr" alt="手机扫码打开豚豚互助" src="./phone.png"><b>扫码打开青年卡</b><a href="./live.html" target="_blank" rel="noopener" style="color:#0965db;font-weight:650">双人扫码配对 ↗</a></div>';
 root.innerHTML='<div class="layout"><aside class="rail">'+btn(flower()+'武汉市青年卡','go:card','logo cityTitle')+(!inCity()?'<div class="moduleTag">'+ic('left',14)+'青年卡　/　豚豚互助</div>':'')+nav()+qr+'</aside><main class="wrapbox">'+(!netOK&&!demo?'<div class="box gold">网络暂时不通，正在重新连接</div>':'')+content+(['card','inbox','home','orders','me','new','ledger','limits'].includes(screen)?'<nav class="tabbar">'+nav()+'</nav>':'')+'</main></div>';
 if(screen==='new')preview();tickTime();window.scrollTo(0,keep?prev:0)
}
function preview(){
 if(!$('preview'))return;
 try{const n=points($('value').value);canpay(model,role,n,now());$('preview').className='box';$('preview').textContent='冻结 '+fee(n)+' 分后，可用积分为 '+fee(wallet().cash-n)+'。确认收到后才会放款。'}
 catch(e){$('preview').className='box gold';$('preview').textContent=e.message}
}
function tickTime(){const clock=$('countdown');if(clock){const n=Math.max(0,Math.ceil((Number(clock.dataset.due)-now())/1000));clock.textContent=[Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(k=>String(k).padStart(2,'0')).join(':')}}

