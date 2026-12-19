function show(h,html){
 sheet.innerHTML='<div class="top"><h2 id="sheetTitle">'+h+'</h2>'+btn(ic('close'),'close','round','aria-label="关闭"')+'</div>'+html;
 if(!sheet.open)sheet.showModal();sheet.scrollTop=0
}
function toast(m,bad=false){
 if(sheet.open&&bad){let box=sheet.querySelector('.error');if(!box){box=document.createElement('div');box.className='error';sheet.append(box)}box.textContent=m;return}
 clearTimeout(toastTimer);$('toast').textContent=m;$('toast').className=bad?'fail':'';toastTimer=setTimeout(()=>$('toast').textContent='',2800)
}
function pictureTour(section){
 const topic=['send','take','orders','admin'].includes(section)?section:
  screen==='orders'?'orders':document.querySelector('.kit .runner')||location.hash==='#take'||hasDispatch()&&delivery.mode()==='take'?'take':'send'; // 从「我的」打开时按刚才在派单还是接单
 show('看图教程 <a class="saveTour" href="/saig/13/learn.pdf" download="豚豚互助看图教程.pdf" target="_blank" rel="noopener">下载教程</a>','<iframe title="豚豚互助操作步骤" referrerpolicy="no-referrer"></iframe>');
 const frame=sheet.querySelector('iframe'),button=sheet.querySelector('button[data-k=close]');
 sheet.classList.add('pictureSheet');
 button.dataset.k='finish';
 function onMessage(e){
  if(e.origin!==location.origin||e.source!==frame.contentWindow||!sheet.open||!frame.isConnected)return;
  if(e.data==='lesson-ready')clearTimeout(timer);
  if(e.data==='lesson-done')button.click()
 }
 function dispose(){
  window.removeEventListener('message',onMessage);clearTimeout(timer);
  if(sheet.querySelector('iframe')===frame||!sheet.querySelector('iframe'))sheet.classList.remove('pictureSheet');
  frame.remove()
 }
 const timer=setTimeout(()=>{
  if(!sheet.open||!sheet.contains(frame))return;
  dispose();tutorial(0,'text')
 },8500);
 sheet.addEventListener('close',dispose,{once:true});
 window.addEventListener('message',onMessage);
 frame.src='/saig/13/learn.html#'+topic
}
function tutorial(i=0,section){
 if(!i&&section!=='text'&&location.protocol!=='file:'&&!demo&&!account?.group&&role!=='m')return pictureTour(section);
 tour=i;
 const steps=[
  [swim(),'先认识豚豚','用虚拟积分请同伴帮忙。登录后有自己的独立账本，也能在体验区试用 20 笔示例。'],
  [avatar('a')+ic('plus',35)+avatar('b'),'先邀请，再发单','在「我的」里点「邀请同伴」。对方登录后输入邀请码。回到首页，点中间的加号选择同伴。'],
  [pic('借还书'),'收到后再放款','请同伴取书，发单时先冻结 12 积分。对方接单并送达后，核对无误再点「确认收到」。没人接单，到期就退回。'],
  ['<span class="logoicon">'+brand()+'</span>','少收到东西怎么办？','先点「申请调解」，写明情况。积分会一直冻结到人工裁定。你可以继续问豚豚，在「调解记录」里补充说明。']
 ];
 if(model&&!demo){
  if(role==='m'){
   steps[0]=[swim(),'欢迎来到调解工作台','只有提交了异议的订单会出现在这里。打开一笔调解单，先看问题和订单流水。'];
   steps[1]=[avatar('a')+ic('chat',32)+avatar('b'),'向双方核实','在「调解记录」里查看沟通过程，直接留言请双方补充。你发的消息会同时送到双方页面。'];
   steps[2]=[pic('借还书'),'核对积分','订单有争议时，积分一直留在担保中。确认是哪一单、多少分，以及实际交付了什么。'];
   steps[3]=[ic('shield',68),'给出处理结果','点「处理争议」，选择放款或退回，写下依据。确认后立即结清，双方都能看到结果。']
  }else if(peers().length){
   const helper=role!=='a',sample=model.orders[7];
   steps[0]=[swim(),helper?'从收到的互助开始':'从发起互助开始',helper?'你已加入同伴的空间。对方派单后，首页「等我处理」会出现邀请，点进去就能接单。':'同伴已加入。点下方加号，选择互助类型和同伴，填写约定和积分，确认后对方就能收到。'];
   steps[1]=[avatar('a')+ic('chat',35)+avatar('b'),'直接联系对方','在详情里点「联系对方」商量交接。若申请调解，这些留言会一起交给调解员。请勿填写真实个人资料。'];
   if(helper)steps[2]=[pic('借还书'),'完成后标记送达','物品交给对方后，在订单详情点「标记送达」。对方确认收到，你就可以在账本里看到积分入账。'];
   if(helper)steps[3][2]='对方提出异议后，首页会提示你。点进「调解记录」直接回复。也可以单独问豚豚，了解这笔积分的状态。';
   if(!helper&&sample?.state==='sent'&&sample.a===role&&sample.title==='帮领两袋社团物料')steps[3][2]='首页有一笔待确认的「'+esc(sample.title)+'」。如果少了一袋，点「申请调解」说明情况，对方就会收到。积分会继续冻结。'
  }
 }
 if(!demo&&role!=='m'&&!account?.group){
  steps[0]=[swim(),'校园互助，随时接单','从「我要派单」或「我要接单」进入，使用虚拟积分。'];
  steps[1]=[avatar('a')+ic('plus',35)+avatar('b'),'发到接单大厅','说出需求或自己填单。核对取送点、时间和积分，确认后才冻结。附近优先，没人接到期自动退回。'];
  steps[2]=[pic('借还书'),'挑一笔合适的单','在接单大厅看路线和积分。确认接单后，订单会出现在「我的配送」。双方可以留言，送达后由用户确认放款。'];
  steps[3]=[ic('shield',68),'有异议先调解','打开已接订单，点「申请调解」。人工核实期间积分继续冻结，可随时问豚豚查账。']
 }
 if(i===0){
  steps[0][0]='<div class="tutorialSky">'+skyline()+'<div class="tourBadge">'+flower(33)+'武汉市青年卡</div></div>';
  steps[0][2]=role==='m'&&model?'从青年卡打开「豚豚调解台」。'+steps[0][2]:model&&!demo&&peers().length?'从青年卡打开「豚豚互助」。'+steps[0][2]:'点青年卡上的「豚豚互助」，就能发单和接单。新邀请和调解留言都在「消息」里。'+(inMiniApp?'积分是虚拟的，不能提现、不能买卖，只在本平台用。':'这里仅用比赛账号和虚拟积分。');
 }
 const [art,h,p]=steps[i];show('新手指引　<small style="display:inline">'+(i+1)+' / 4</small>','<div class="tutorial"><div class="tour">'+art+'</div><h2>'+h+'</h2><div class="dots">'+steps.map((_,j)=>'<i class="'+(j===i?'on':'')+'"></i>').join('')+'</div><p>'+p+'</p><div class="bt spacer">'+btn(i?'上一步':'跳过',i?'tourPrev':'finish','link')+btn(i<3?'下一步':'知道了',i<3?'tourNext':'finish','btn')+'</div></div>')
}
function setPage(k,keep=false){
 if(k!==screen)document.getElementById('voiceChoice')?.close()
 if(screen==='home'&&k!=='home')delivery.leave()
 if(screen==='voice'&&k!=='voice')stopRecording(false);
 if(sheet.open)sheet.close();
 if(k==='orders')filter='全部';
 if(k==='chat'&&screen!=='chat'&&!['detail','thread'].includes(screen)){returnChat='';askId=0}
 screen=k;paint(keep);
 if(k==='thread'||k==='chat')window.scrollTo(0,document.documentElement.scrollHeight);
}
function saveGuest(){
 storage.set('space',JSON.stringify(local));storage.set('role',role);Object.assign(users,demoNames);
 model=subset(local,role);offset=0
}
function guest(){
 delivery.reset()
 demo=true;storage.set('mode','demo');sig='';role=storage.get('role')||'a';
 try{local=JSON.parse(storage.get('space'));valid(local?.version===2&&auditAll(local).ok,'需要刷新')}catch{local=seed(Date.now());role='a'}
 if(!Object.hasOwn(users,role))role='a';
 settleDue(local,Date.now());saveGuest();setPage(entryPage());
 if(!storage.get('guided'))tutorial()
}
function exit(){
 SpeechInput.clear()
 delivery.reset()
 stopRecording(false);draft=null;notes=[];adminData=null;screen='home';
 account=null;model=null;local=null;demo=false;storage.set('mode','');role='a';orderId=0;askId=0;sid=0;sig='';signup=false;Pal.bind();sheet.close();window.scrollTo(0,0);if(liveSlot)selectSlot('');auth()
}
const UUID=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
async function api(op,more={},previousSide){
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),op==='extract'?50000:12000);
 let r;
 try{r=await fetch('/saig/13/api',{method:'POST',headers:{'Content-Type':'application/json','X-TT13':'1',...(op==='who'&&['send','take'].includes(previousSide)?{'X-TT13-Pair':hallSlot[previousSide]}:liveHeaders())},cache:'no-store',credentials:'same-origin',signal:ctl.signal,body:JSON.stringify({op,actor:role,...more})})}
 catch{throw Error('暂时连不上，请确认网络后再试')}finally{clearTimeout(timer)}
 if(r.status===401){if(!demo&&op!=='who'){exit();throw Error('请重新登录')}return {out:true}}
 if(!r.headers.get('Content-Type')?.includes('application/json'))throw Error('暂时连不上，请稍后再试');
 const data=await r.json();if(data.err)throw Error(data.err);return data
}
function applyOnline(r){
 if(r.now)offset=r.now-Date.now();
 netOK=true;
 if(r.same)return;
 role=r.role;model=r.view;sig=r.sig;account=r.account;sid=r.sid;
 Pal.bind()
 for(const k in users)if(/^x\d+$/.test(k))delete users[k];else users[k]=r.names[k]||'';
 for(const k in r.names)if(/^x\d+$/.test(k))users[k]=r.names[k];
 delivery.bind(r)
 storage.set('room',String(sid));storage.set('mode','online')
}
async function enter(id,scan=false){
 if(account?.operator){await getAdmin();Guide.auto();return}
 const room=account.rooms.find(r=>r.id===Number(id))||account.rooms.find(r=>r.id===account.primary)||account.rooms[0];
 const r=await api('sync',{sid:room.id,mobile:!account.group&&!room.liveGroup&&room.role!=='m'});demo=false;applyOnline(r);orderId=askId=0;
 if(role==='m')await delivery.loadPanel(account)
 else await delivery.poll(r.market).catch(()=>{})
 if(!account)return
 setPage(account.side?(location.hash==='#orders'?'orders':'home'):scan&&role!=='m'&&!account.group?'home':scan?'card':unifiedEntry())
 if(location.hash==='#talk'&&hasDispatch()){delivery.dispatch('talkFocus');return}
 const guided='scanned.'+sid+'.'+role;
 if(scan){storage.set(guided,'yes');toast(role==='a'?'已登录 · 派单方':'已登录 · 接单方')}
 // 新手指引改在真实页面上带（guide.js）；旧的文字指引只留给离线练习。
 else if(!Guide.auto()&&account.side&&screen==='home'&&!storage.get('picture-tip')){
  const link=root.querySelector('.hallTitle .howTo');
  if(link){link.classList.add('firstLook');storage.set('picture-tip','yes')}
 }
}
async function scanStart(){
 const pair=location.hash.startsWith('#pair='),ticket=location.hash.slice(6);
 if(pair)selectSlot(liveSlot);else selectSlot('');
 if(sheet.open)sheet.close();
 root.innerHTML='<div class="loading">正在登录青年卡…</div>';
 try{
  const r=await api(pair?'liveLogin':'scanLogin',{ticket});if(pair)selectSlot(r.slot);account=r.account;storage.set('mode','online');storage.set('room',String(r.sid));await enter(r.sid,true)
 }catch(e){
  let resume;
  try{resume=await api('who')}catch{}
  if(resume?.account){
   account=resume.account;
   try{await enter(storage.get('room'));toast(e.message,true);return}catch{}
  }
  exit();const err=root.querySelector('.auth .error');if(err)err.textContent=e.message;else toast(e.message,true)
 }
}
// 先登录（或注册、一键注册体验账号），登录后落到派单页或接单页。本机还留着老的临时身份时，请他设账号密码，订单和积分都保留。
const hallSlot={send:'900000000000001a',take:'900000000000001b'};
let oldTrial=null,pendingSide='';
async function oldSide(side){
 // 只为这一条只读查询选旧会话，不把当前页面变成临时身份。
 try{const r=await api('who',{},side);return r.account?.side===side?r.account:null}catch{return null}
}
async function start(){
 if(location.protocol==='file:'){auth();return}
 if(location.hash.startsWith('#pair=')){history.replaceState(null,'',location.pathname+location.search);signup=false;auth();toast('现场体验也要先登录，没有账号可一键注册',true);return}
 if(location.hash.startsWith('#scan='))return scanStart();
 const side=new URLSearchParams(location.search).get('side');
 oldTrial=null;
 if(['send','take'].includes(side)){
  root.innerHTML='<div class="loading">正在打开'+(side==='send'?'派单页':'接单大厅')+'…</div>';
  oldTrial=await oldSide(side);pendingSide=side;
  const u=new URL(location.href);u.searchParams.delete('side');
  history.replaceState(null,'',u.pathname+u.search+(['#talk','#orders'].includes(u.hash)?u.hash:'#'+side));
 }
 try{const r=await api('who');account=r.account||null;if(!account&&!oldTrial&&!liveSlot)oldTrial=await oldSide('send')||await oldSide('take');if(!account&&oldTrial)return keepTrial();if(location.hash==='#admin'&&!account?.operator){if(account?.mediator)return await getMediatorDesk();return location.replace('/saig/13/admin.html')}if(!account&&liveSlot){selectSlot('');auth();toast('体验已结束，请扫现场新码',true);return}if(account?.operator){await getAdmin();Guide.auto();return}if(account)return await enter((location.hash==='#take'&&!account.group&&new URLSearchParams(location.search).get('inbox'))||storage.get('room'));auth()}
 catch(e){auth();toast(e.message,true)}
}
let repaintDue=false,refreshAgain=false
async function refresh(force=false){
 if(reading&&force){refreshAgain=true;return}
 if(reading||locked||!model||document.hidden||delivery.editing()&&!force)return;
 if(sheet.open&&!force)return;
 if(demo){
  const expired=settleDue(local,Date.now());
  if(expired.length||lastDay!==day(now())){saveGuest();lastDay=day(now());if(!['new','limits','voice'].includes(screen))paint(true);else preview();if(expired.length)toast('无人接单，积分已退回')}
  return
 }
 reading=true;const oldsid=sid,oldrev=model.rev;
 try{
  const r=await api('sync',{sid,sig:force?'':sig,mobile:hasDispatch()&&!account.group,pick:delivery.pick()});
  if(locked||demo||sid!==oldsid||!model||model.rev!==oldrev)return;
  const oldNet=netOK,oldNames=peers().length;
  if(!r.same&&r.role!==role){await start();toast('登录身份有变，已重新载入');return}
  const editing=$('msg')&&document.activeElement===$('msg');
  const selection=editing?[$('msg').selectionStart,$('msg').selectionEnd]:null;
  const before=model;
  applyOnline(r);
  let added=false
  if(hasDispatch())added=await delivery.poll(r.market)
  else if(role==='m'&&screen==='home'&&(force||!r.same))await delivery.loadPanel(account)
  if(demo||sid!==oldsid||!model)return
  if(!r.same||!oldNet||added||force)repaintDue=true
  if(locked||delivery.editing()||sheet.open)return
  if(repaintDue){
   notification(before);
   if(oldNames!==peers().length&&!account.side)toast('同伴已加入');
   if(['feedback','voice'].includes(screen))return;
   if(screen==='home'&&document.activeElement?.matches('input,textarea,select'))return
   if((screen==='new'&&oldNames>0)||screen==='limits'){preview();return}
   const draft=$('msg')?.value;
   const toEnd=(screen==='thread'||screen==='chat')&&window.scrollY+innerHeight>=document.documentElement.scrollHeight-90;
   paint(true);repaintDue=false;if(draft&&$('msg'))$('msg').value=draft;
   if(selection&&$('msg')){$('msg').focus({preventScroll:true});$('msg').setSelectionRange(...selection)}
   if(toEnd)window.scrollTo(0,document.documentElement.scrollHeight);
  }
 }catch{if(model&&netOK&&!demo){netOK=false;toast('正在重新连接',true)}}
 finally{reading=false;if(refreshAgain){refreshAgain=false;refresh(true)}}
}
async function guarded(fn,el){
 if(locked)return;locked=true;
 if(el)el.disabled=true;
 try{await fn()}catch(e){
  const formErr=el?.closest('form')?.querySelector('.error');
  if(formErr&&formErr.isConnected)formErr.textContent=e.message;else toast(e.message,true);
  if(!demo&&model)setTimeout(()=>refresh(true),80)
 }finally{locked=false;if(el)el.disabled=false}
}
async function action(q){
 if(demo){
  const x=JSON.parse(JSON.stringify(local));settleDue(x,Date.now());const k=doAction(x,role,q,Date.now());valid(auditAll(x).ok,'对账未通过');local=x;saveGuest();return k
 }
 const r=await api('action',{sid,rev:model.rev,uuid:UUID(),action:q});applyOnline(r);return r.last
}
function detailPage(id){
 if(['card','inbox','home','orders','ledger'].includes(screen))fromDetail=screen;
 orderId=Number(id);setPage('detail')
}
async function transfer(type,params={}){
 await action({type,id:orderId,...params});
 if(type==='dispute'){setPage('thread');toast('已转交人工，积分继续冻结')}
 else{setPage('detail');toast(({pay:'已确认放款',send:'已标记送达',take:'接单成功',release:'已放款给接单人',refund:'已退回发单人'})[type])}
}
function confirmTransfer(type){
 const o=activeOrder(),h=type==='pay'?'确认放款':'确认送达';
 show(h,'<p>'+esc(o.title)+' · '+fee(o.n)+' 积分</p><div class="box">'+(type==='pay'?'确认已收到全部物品后，积分会立即转给'+esc(users[o.b])+'，此单结清。':'标记后需要发单人核实。确认收到前，积分仍由平台担保。')+'</div>'+btn(h,'confirm:'+type,'btn full')+btn('再看看','close','link full'))
}
function showJump(){
 const o=activeOrder();valid(o&&role===o.a&&o.state==='wait'&&o.due>now(),'状态已变化，请刷新查看');
 const longer=o.due-now()>900000,amount=fee(o.n);
 show('快进15分钟','<p>'+esc(o.title)+' · '+amount+' 积分</p><div class="box gold">'+(longer?'本单接单倒计时将减少 15 分钟。需要马上看退回，可选「快进到期」。':'本单将立即到期。若仍无人接单，系统会自动退回 '+amount+' 积分。')+'</div>'+
 btn('确认快进','advance:'+o.due,'btn full')+(longer?btn('快进到期','expireNow:'+o.due,'soft full'):'')+btn('取消','close','link full'))
}
function dispute(){
 show('申请调解',form('dispute','<p>提交后继续冻结 '+fee(activeOrder().n)+' 积分。双方和调解员都能看到你的说明。</p><label for="reason">遇到了什么问题？</label><textarea name="text" id="reason" required rows="4" maxlength="150" placeholder="写下原来的约定、实际情况和诉求"></textarea><div class="hint">请使用虚构内容，不填个人资料。</div>','提交并转人工'))
}
function resolve(){
 const o=activeOrder();show('处理争议',form('resolve','<p>'+esc(o.reason)+'</p><label for="decision">处理结果</label><select id="decision" name="decision" required><option value="">请选择</option><option value="refund">退给'+esc(users[o.a])+' · '+fee(o.n)+' 积分</option><option value="release">付给'+esc(users[o.b])+' · '+fee(o.n)+' 积分</option></select><label for="reason">处理依据</label><textarea id="reason" name="text" maxlength="150" rows="3" required placeholder="请说明核实情况"></textarea><div class="box gold">确认后将结清订单，无法再次裁定。</div>','确认裁定'))
}
function invite(r){
 if(demo){show('同伴邀请','<p>体验区使用本机的虚拟身份。和另一台设备一起使用，请先登录独立账号。</p>'+btn('回到账号','leaveDemo','btn full'));return}
 if(role!=='a'){show('邀请同伴','<p>请由当前空间创建人邀请同伴。</p>'+btn('切换空间','spaces','btn full'));return}
 const avail=['b','c','d'].find(k=>!users[k]);
 show('邀请同伴','<p>请选择受邀人的身份。加入后只在你的互助空间生效。</p>'+(avail&&!r?menu('同学','code:'+avail,'people','发单、接单'):'')+(demo&&!users.m?menu('调解员','code:m','shield','仅查看争议单'):'')+(!avail?'<div class="box">同伴已齐。</div>':'')+'<p class="hint">'+(demo?'调解员可裁定争议积分的归属，请只邀请信任的人。':'争议由平台任命的调解员处理，不用在空间里邀请。')+'每个账号在同一空间只有一个身份。</p>')
}
function spaces(){
 if(account.side){
  show('我的身份','<div class="box">'+esc(account.nick)+' · '+(account.side==='take'?'接单方':'派单用户')+'</div><p>本机保留登录 7 天。再次打开同一入口可继续处理订单，清除浏览器数据或退出后无法找回临时账号。</p><a class="btn full" href="./live.html">查看两个入口</a>'+btn('我的订单','go:orders','soft full'));
  return
 }
 if(account.group){
  show('现场第 '+account.group+' 组','<p>我的身份　<b>'+esc(users[role])+'</b></p><div class="box">本组可用至北京时间 '+time(account.until)+'。换码后，两部手机都能继续使用。</div><p>退出后不能重扫旧码。请勿填写个人资料。</p><a href="./live.html" target="_blank" rel="noopener" class="btn full">现场配对</a>');return
 }
 show('我的空间',account.rooms.map(r=>menu(r.liveGroup?'现场第 '+r.liveGroup+' 组':esc(r.owner)+'的空间','space:'+r.id,r.id===sid?'check':'people',(r.role==='a'?'创建人':r.role==='m'?'调解员':'同伴')+' · '+r.id)).join('')+btn('加入空间','join','soft full')+btn('进入体验区','demo','link full'))
}
function exportLedger(){
 const lines=[['单号','时间','内容','操作','经手人','转出','转入','转移积分','我的可用','我的冻结','说明'],['','期初','','','','','','','200.00','0.00','虚拟积分']];
 for(const e of model.events){const o=model.orders[e.id];lines.push([sn(o),day(e.t)+' '+time(e.t).slice(6),o.title,e.label,users[e.who]||'系统',e.from==='hold'?'担保':users[e.from]||'',e.to==='hold'?'担保':users[e.to]||'',fee(e.n),fee(e.cash),fee(e.hold),e.note])}
 const enc=x=>{let v=String(x);if(/^[\s]*[=+@-]/.test(v))v="'"+v;return '"'+v.replaceAll('"','""')+'"'};
 const href=URL.createObjectURL(new Blob(['\uFEFF'+lines.map(l=>l.map(enc).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=href;a.download='我的互助流水-'+day(now())+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(href),3000)
}
async function ask(text){await action({type:'ask',id:askId,text});setPage('chat')}

async function clickAction(el){
 const [k,v]=el.dataset.k.split(':');
 if(delivery.disabled())return
 if(hasDispatch()){
  if(account.side==='take'&&(k==='quick'||k==='dish'||k==='go'&&['new','voice','send'].includes(v)))return takeShortcut('take')
  if(account.side==='send'&&k==='go'&&v==='take')return takeShortcut('send')
  if(k==='kit'){if(sheet.open)sheet.close();delivery.dispatch(v);return}
  if(k==='take'){delivery.dispatch('take');return}
  if(k==='quick'){takeShortcut(v);return}
  if(k==='dish'){takeShortcut(1);delivery.dispatch('dish:'+v);return}
  if(k==='go'&&['send','take','new'].includes(v)){takeShortcut(v==='new'?'send':v);return}
  if(k==='go'&&v==='voice'&&!account.group){delivery.dispatch('talk');return}
 }
 switch(k){
 case 'close':sheet.close();break;
 case 'find':findService();break;
 case 'adminLogin':location.assign('/saig/13/admin.html');break;
 case 'mediateDesk':location.assign('/saig/13/mediate.html');break;
 case 'flip':signup=!signup;auth();break;
 case 'trial':{const r=await api('trial');account=r.account;storage.set('mode','online');trialCard(r.login,r.password);break}
 case 'trialGo':await enter(account.primary||account.rooms[0]?.id);break;
 case 'trialOther':oldTrial=null;signup=false;auth();break;
 case 'eye':$(v).type=$(v).type==='password'?'text':'password';break;
 case 'tour':tutorial(0,v);break;
 case 'theme':{const t=window.SaigTheme?.toggle();paint(true);toast(t==='dark'?'已换成暗色':'已换成亮色');break}
 case 'themeMenu':show('深色模式','<div class="card list">'+[['auto','跟随系统','手机或电脑是深色就用深色'],['dark','开','一直用深色'],['light','关','一直用浅色']].map(([k,t,d])=>btn('<span class="grow">'+t+'</span><small>'+d+'</small>'+((window.SaigTheme?.choice()||'auto')===k?ic('check',18):''),'themeSet:'+k,'menu')).join('')+'</div>');break;
 case 'themeSet':window.SaigTheme?.set(v==='auto'?'':v);sheet.close();paint(true);break;
 case 'visit':visit(Number(v));break;
 case 'stamp':{const key=spotKey(Number(v)),done=storage.get(key)==='yes';storage.set(key,done?'':'yes');sheet.close();paint(true);toast(done?'已取消打卡':'已点亮足迹');break}
 case 'install':show('添加到桌面','<h3>苹果手机</h3><p>用系统自带的浏览器打开本页，点分享按钮，选择「添加到主屏幕」，再点「添加」。</p><h3>安卓手机</h3><p>用手机浏览器打开本页，点菜单，选择「添加到主屏幕」或「安装应用」。</p><div class="box">在微信里没看到这些选项？点右上角菜单，选择「在浏览器打开」。登录版需要连接网络。</div><img class="qr" src="./phone.png" alt="扫码打开登录页">'+btn('知道了','close','btn full'));break;
 case 'tourNext':tutorial(tour+1);break;
 case 'tourPrev':tutorial(tour-1,'text');break;
 case 'finish':
  if(demo)storage.set('guided','yes');else if(account&&!account.tutorial){const member=account;sheet.close();await api('tutorial');member.tutorial=true;break}
  sheet.close();break;
 case 'help':if(hasDispatch()&&!account.group){show('互助说明','<p>用户核对后发单，积分暂时冻结。系统先把订单送到附近的接单大厅，再向全校开放。</p><p>先确认接单的人获得订单。双方可以留言，送达后由用户确认放款，无人接单到期自动退回。有异议在订单中申请调解。</p>'+btn('新手指引','tour','btn full'));break}show('使用说明','<p>发起人选择同伴、金额与接单期限。受邀人在「等我处理」接单，完成后标记送达，发起人核对后再放款。</p><div class="box">没收到或数量不对，点「申请调解」。双方在调解记录中留言，调解员独立裁定。智能客服提供订单查询，不会替你做决定。</div><p>虚拟积分只在当前空间里流转。账户可加入不同空间，每个空间独立记账。重新打开网页会同步最新状态。</p>'+btn('新手指引','tour','btn full'));break;
 case 'privacy':show('隐私说明','<p>仅限虚拟互助，请勿使用真实个人资料或真实支付。登录账号只对自己显示，同伴能看到你填写的昵称。</p><div class="box">正式账户的订单、咨询和消息存在本服务。订单双方可见交接说明，发生争议后调解员可查看该单。智能客服按你的订单回答，问答不发给其他人。</div><p>接单位置由本人开启，本站最多保留 15 分钟。本单取件位置在被接或到期后清除。只有选择高德定位时才向高德发送这一次的坐标查询所在区域，不发送姓名、订单或账号。</p><p>单句语音填单（含让豚豚找人的任务卡语音）首次可选腾讯云或仅用本站。选择腾讯云会发送这段录音用于识别，失败时转为本站识别。本站不保存录音。在语音填单旁可切换。</p><p>语音对话默认 AI 对话，在本机记住对话方式。点豚豚或语音对话时才打开麦克风。选 AI 对话时，录音交给腾讯云识别；普通账号和扫码体验会将过滤后的本轮文字、上次追问的项目及必要的当前草稿交给 AI 模型理解。选基础对话时，录音只交给本站识别，按基础规则对话，不发送给大模型。豚豚说的话（语音对话、豚豚圆桌、衣橱试听）都用小Q童声朗读：只把要读的那句文字（含订单、积分、时间和公开地点）交给火山引擎合成，不读电话、宿舍号、取件码；每人每天朗读字数有上限，读不了时只显示文字，不改用设备上的声音。请勿说个人资料或取件码。服务异常时尝试本站识别或基础对话。退出对话或切到后台会关闭麦克风。</p><p>获授权的账号可由 OpenAI 整理派单文字。页面异常只反馈页面与错误类型。体验区只保存在这台设备。退出正式账号不会删除服务器记录。共用设备请在「我的」退出。</p>');break;
 case 'demo':guest();break;
 case 'leaveDemo':if(account)await enter(storage.get('room'));else exit();break;
 case 'go':if(v==='voice')return voiceClick({dataset:{k:'createVoice'}});if(v==='new'){category=0;selected='b'}setPage(v);break;
 case 'quick':category=Number(v);selected='b';setPage('new');break;
 case 'filter':filter=v;paint();break;
 case 'order':detailPage(v);break;
 case 'thread':if(['home','card','inbox'].includes(screen))fromDetail=screen;orderId=Number(v);markRead(orderId);setPage('thread');break;
 case 'ask':askId=Number(v);returnChat=screen;setPage('chat');break;
 case 'qs':await ask(el.textContent.trim());break;
 case 'cat':category=Number(v);document.querySelectorAll('[data-k^="cat:"]').forEach(b=>b.classList.toggle('on',b===el));if(['帮取一件快递','帮带一份午餐','帮取图书馆预约书','帮打印两份材料',''].includes($('task').value))$('task').value=['帮取一件快递','帮带一份午餐','帮取图书馆预约书','帮打印两份材料',''][category];break;
 case 'peer':selected=v;document.querySelectorAll('[data-k^="peer:"]').forEach(b=>b.classList.toggle('on',b===el));break;
 case 'pay':case 'send':confirmTransfer(k);break;
 case 'jump':showJump();break;
 case 'advance':case 'expireNow':{
  sheet.close();
  await action({type:'advance',id:orderId,expectedDue:Number(v),mode:k==='advance'?'15min':'expiry'});
  setPage('detail');const o=activeOrder();toast(o.state==='back'?'无人接单，已退回 '+fee(o.n)+' 积分':'已快进 15 分钟');break
 }
 case 'take':await transfer(k);break;
 case 'confirm':await transfer(v);break;
 case 'chatDispute':orderId=askId;dispute();break;
 case 'dispute':dispute();break;
 case 'resolve':resolve();break;
 case 'roles':if(demo)show('切换体验身份',Object.keys(demoNames).map(u=>btn(avatar(u)+'<span class="grow">'+esc(users[u])+'</span><small>'+(u==='m'?'调解员':'同学')+'</small>'+ic(role===u?'check':'right'),'role:'+u,'menu')).join('')+btn(account?'回到我的账号':'登录或注册','leaveDemo','soft full'));break;
 case 'role':if(demo){role=v;saveGuest();askId=0;setPage(['detail','thread'].includes(screen)&&activeOrder()?screen:'home');toast('正在体验 · '+users[role])}break;
 case 'reset':show('重置体验区','<p>只替换本机体验数据，不影响你的登录账号和同伴。</p>'+btn('恢复 20 笔示例','resetOK','soft full')+btn('空白开局','resetOK:blank','outline full'));break;
 case 'resetOK':if(demo){local=v==='blank'?newDB():seed(Date.now());role='a';saveGuest();askId=0;setPage('home')}break;
 case 'limits':setPage('limits');break;
 case 'defaults':$('cap').value='50.00';$('daily').value='150.00';break;
 case 'invite':invite(v);break;
 case 'code':{
  const r=await api('invite',{sid,role:v});const code=r.code;show('邀请'+(v==='m'?'调解员':'同学'),'<p>请对方登录后，点「我的 → 加入空间」输入邀请码。</p><div class="box center digits" id="code">'+esc(code)+'</div><p>5 分钟内有效，仅限一人使用。生成新码后旧码失效。</p>'+btn('复制邀请码','copy','btn full'));break}
 case 'copy':try{await navigator.clipboard.writeText($('code').textContent);el.textContent='已复制'}catch{el.textContent='请长按复制'}break;
  case 'spaces':if(role==='m'&&!demo)account=(await api('who')).account;spaces();break;
 case 'space':await enter(Number(v));break;
 case 'join':show('加入空间',form('join','<p>加入后，空间内同伴可以看到你的昵称。该空间的积分与个人空间分开。</p>'+field('一次性邀请码','code','placeholder="8 位邀请码" minlength="8" required maxlength="8" autocapitalize="characters" autocomplete="off"'),'确认加入'));break;
 case 'password':show('修改密码',form('password',password('当前密码','password',true)+password('新密码','newPassword')+'<div class="hint">修改后其他设备将退出登录。</div>','确认修改'));break;
 case 'logout':if(account?.side&&!confirm('退出后不能找回临时账号和订单，确定退出？'))break;if(account?.group&&!confirm('退出后无法重扫旧码。确定退出本组？'))break;await api('logout');exit();break;
 case 'csv':exportLedger();break;
 case 'cancelVoice':case 'voiceSettings':case 'record':case 'createVoice':case 'resetVoice':case 'hintVoice':case 'editFact':case 'pickVoice':case 'sendVoice':return voiceClick(el);
 default:return handleDesk(el)
 }
}
async function onSubmit(formEl){
 const q=Object.fromEntries(new FormData(formEl)),k=formEl.dataset.form;
 if(k==='feedback'){const files=fbStore.files.new.map(f=>f.id);if(!String(q.text||'').trim()&&!files.length)throw Error('写几句或加一张截图');const r=await api('feedback',{...q,kind:q.kind||'功能问题',files});fbStore.text='';fbStore.files.new=[];notes=r.tickets;paint();toast('反馈已提交');return}
 if(k==='ticketReply')return updateDesk('ticketReply',{...q,id:Number(q.id)});
 if(k==='createAccount')return updateDesk('addUser',q);
 if(k==='speak')return answerVoice(q.text)
 if(k==='hallUpgrade'){
  liveSlot=hallSlot[oldTrial?.side]||'';let r;
  try{r=await api('hallUpgrade',q)}finally{liveSlot=''}
  oldTrial=null;account=r.account;storage.set('mode','online');await enter(account.rooms[0].id);toast('账号已设好，原来的订单都在');return
 }
 if(k==='login'||k==='register'){
  const r=await api(k,q);account=r.account;await enter(account.primary||account.rooms[0]?.id);return
 }
 if(k==='join'){const r=await api('join',q);account=r.account;await enter(r.sid);toast('已加入同伴空间');return}
 if(k==='password'){await api('password',q);sheet.close();toast('密码已修改');return}
 if(k==='new'){
  if(hasDispatch())return delivery.simple({type:'new',b:selected,cat:topics[category],title:q.task,desc:q.desc,ttl:Number(q.ttl),value:q.value})
  const id=await action({type:'new',b:selected,cat:topics[category],title:q.task,desc:q.desc,ttl:Number(q.ttl),value:q.value});fromDetail='home';orderId=id;setPage('detail');toast('已冻结，等待同伴接单')
 }else if(k==='limits'){await action({type:'limits',...q});setPage('limits');toast('限额已保存')}
 else if(k==='ask'){await ask(q.text)}
 else if(k==='message'){filterInput(q.text);await action({type:'message',id:orderId,text:q.text});markRead(orderId);setPage('thread')}
 else if(k==='dispute'){filterInput(q.text);await transfer('dispute',q)}
 else if(k==='resolve'){await transfer(q.decision,{text:q.text})}
}
document.addEventListener('submit',e=>{
 if(e.target.closest('.kit'))return
 e.preventDefault();const formEl=e.target;const box=formEl.querySelector('.error');if(box)box.textContent='';
 guarded(()=>onSubmit(formEl),e.submitter||formEl.querySelector('button[type=submit]'))
});
document.addEventListener('click',e=>{const el=e.target.closest('button[data-k]');if(el)guarded(()=>clickAction(el),el)});
document.addEventListener('input',e=>{if(e.target.id==='value')preview()});
document.addEventListener('change',e=>{if(e.target.id==='askId'){askId=Number(e.target.value);returnChat='home';setPage('chat')}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!delivery.editing()&&!sheet.open)refresh(true)});
window.addEventListener('pageshow',e=>{if(e.persisted&&!delivery.editing()&&!sheet.open)refresh(true)});
window.addEventListener('hashchange',()=>{
 if(location.protocol==='file:')return
 if(/^#(scan|pair)=/.test(location.hash))return location.reload()
 // 没登录时点了「语音对话」等入口：换成对应的登录标题。
 if(!account&&!demo&&/^#(talk|send|take)$/.test(location.hash)&&document.body.dataset.page==='login'&&!oldTrial){signup=false;auth();return}
 if(location.hash==='#talk'&&hasDispatch()&&!sheet.open){if(screen!=='home')setPage('home');return delivery.dispatch('talkFocus')}
 if(location.hash==='#admin'&&!account?.operator){if(account?.mediator)return getMediatorDesk();return location.replace('/saig/13/admin.html')}
 if(location.hash==='#orders'){
  if(!account){if(document.body.dataset.page==='login'&&!oldTrial){signup=false;auth()}return}
  if(hasDispatch()&&!delivery.editing()&&!sheet.open)setPage('orders')
  return
 }
 // 新网址 #home、#me、#inbox 和其他子线登记的页面。
 const named=Shell.entry()
 if(named&&model&&!sheet.open&&!(hasDispatch()&&delivery.editing())&&(!Shell.pages[named]||Shell.allowed(Shell.pages[named]))){setPage(named);return}
 if(/^#(send|take)$/.test(location.hash)&&hasDispatch()&&!delivery.editing()&&!sheet.open){
  takeShortcut(location.hash.slice(1));refresh(true)
 }
});
function seenKey(id){return 'seen.'+(demo?'local':sid)+'.'+role+'.'+id}
function markRead(id){const o=model.orders[id];if(o)storage.set(seenKey(id),String(o.last))}
function unseen(o){return o.thread&&o.thread.at(-1)?.u!==role&&o.last>Number(storage.get(seenKey(o.id))||0)}
function notification(old){
 if(!old||!model)return;
 const diff=rows(model).find(o=>!old.orders[o.id]||old.orders[o.id].last<o.last);
 if(!diff)return;
 if(screen==='thread'&&orderId===diff.id)markRead(diff.id);
 const label=diff.state==='review'?(old.orders[diff.id]?.state==='review'?'收到调解留言':role==='m'?'收到调解申请':'对方提出异议'):!old.orders[diff.id]?'有一笔新互助':diff.thread?.length> (old.orders[diff.id]?.thread?.length||0)?'收到订单留言':'订单更新 · '+status[diff.state];
 toast(label+'　'+sn(diff))
}
setInterval(tickTime,500);setInterval(()=>refresh(),2000);start();

