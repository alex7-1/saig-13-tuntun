'use strict';
let canteenData=null,canteenSel='',ledgerData=null,ledgerFind='',ledgerDays=7,todayData=null,adminData=null,adminTab='反馈',adminBusy=false,adminStamp=0,notes=[],adminSearch='';
const areas=['青年卡','派单','语音','接单','账本','消息','客服','调解','登录','我的','其他'];
const adminUser=id=>[...adminData.members,...(adminData.viewers||[])].find(x=>x.id===Number(id));
const readOnly=()=>adminData?.role==='viewer';
// 点「待调解」「争议待处理」或某一单的「去处理争议」：打开争议调解并直接进那一单（H1219-16）。'todo' 表示看全部未结的。
let mediateFocus=null;
function openDispute(ref){
 ref=ref||'todo';
 // 只读查看没有调解板块：未结的看「订单」里的调解中，某一单看查单。
 if(readOnly()||typeof Mediate==='undefined'){if(ref==='todo'){delivery.deskFilter('review');adminTab='订单';paintAdmin();return}loadTrace(ref.oid>1000000?{id:ref.oid}:{sid:ref.sid,id:ref.oid}).catch(()=>{});return}
 mediateFocus=ref;adminTab='调解';paintAdmin()
}
// 调解员也进这个平台，但只看“调解”一块（2026-12-18 用户定：特殊身份一个平台）。
const mediatorDesk=()=>adminData?.role==='mediator';
// 旧链接带 ?desk=调解 进来时，先打开对应板块；用完就从地址栏去掉。
function deskStart(def,keys){
 const q=new URLSearchParams(location.search),k=q.get('desk');
 if(k!=null)try{history.replaceState(null,'',location.pathname+location.hash)}catch{}
 return k&&keys.includes(k)?k:def
}
async function getMediatorDesk(){
 model=null;demo=false;screen='admin';document.body.dataset.page='admin';storage.set('mode','online');if(sheet.open)sheet.close()
 adminData={role:'mediator',feedback:[],members:[],viewers:[],audit:[]};todayData=null;adminStamp=Date.now()
 adminTab=deskStart('调解',['调解','我的']);paintAdmin()
}
const condition=t=>'<span class="tag '+(t.status==='待处理'?'wait':t.status==='处理中'?'sent':'paid')+'">'+esc(t.status)+'</span>';
// 页面右边有「问题反馈」，写几句、加截图（最多 9 张）就能提；「我的反馈」里看管理员回复，还能接着补充。只交给本系统管理员。
const fbStore={text:'',area:'其他',files:{new:[],more:[]},more:0,pics:new Map()};
const fbAreaOf=s=>({card:'青年卡',home:'青年卡',inbox:'消息',new:'派单',send:'派单',pal:'派单',palAsk:'派单',voice:'语音',take:'接单',detail:'接单',orders:'接单',chat:'客服',ledger:'账本',thread:'调解',me:'我的'})[s]||'其他';
function fbPics(slot){
 const list=fbStore.files[slot];
 return '<div class="fbPics" data-fbslot="'+slot+'">'+list.map((f,i)=>'<span class="fbPic"><img src="'+f.url+'" alt="截图 '+(i+1)+'">'+btn('×','fbDrop:'+slot+':'+i,'fbDrop','aria-label="移除这张"')+'</span>').join('')+
  (list.length<9?'<label class="fbAdd"><b>+</b><span>'+(list.length?list.length+' / 9':'加截图')+'</span><input type="file" accept="image/*" multiple hidden data-fbfile="'+slot+'"></label>':'')+'</div>'
}
function fbShots(t,mid){
 return (t.files||[]).filter(f=>(f.mid||0)===mid).map(f=>btn('<img data-fbimg="'+f.id+'" alt="截图">','fbView:'+f.id,'fbShot','aria-label="看大图"')).join('')
}
function ticketCard(t,isAdmin,canReply=true){
 const msgs=t.msgs||[],admin=msgs.some(m=>m.who==='admin'),shots=fbShots(t,0);
 const thread=msgs.map(m=>'<div class="fbMsg '+(m.who==='admin'?'admin':'me')+'"><b>'+(m.who==='admin'?'管理员回复':isAdmin?'对方补充':'我补充')+'</b><p>'+esc(m.text)+'</p>'+((t.files||[]).some(f=>f.mid===m.id)?'<div class="fbPics">'+fbShots(t,m.id)+'</div>':'')+'<small>'+time(m.at)+'</small></div>').join('');
 const more=!isAdmin&&fbStore.more===t.id?'<div class="fbMore"><label for="fbMoreText">接着说</label><textarea id="fbMoreText" maxlength="2000" rows="3" placeholder="补充情况，或回答管理员的问题">'+esc(fbStore.moreText||'')+'</textarea>'+fbPics('more')+'<div class="between">'+btn('取消','fbMore:0','link')+btn('发送补充','fbSend:'+t.id,'btn mini')+'</div></div>':'';
 return '<div class="card ticket"><div class="bt"><b>'+(t.unread&&!isAdmin?'新回复 · ':'')+esc(t.area)+' · '+esc(t.kind)+'</b>'+condition(t)+'</div><p>'+esc(t.description)+'</p>'+(shots?'<div class="fbPics">'+shots+'</div>':'')+'<small>'+(isAdmin?esc(t.nick)+' · ':'')+'反馈单 '+t.id+' · '+time(t.at)+'</small>'+
  (t.reply&&!admin?'<div class="box"><b>管理员回复</b><p>'+esc(t.reply)+'</p><small>'+time(t.changed)+'</small></div>':'')+(thread?'<div class="fbThread">'+thread+'</div>':'')+more+
  (isAdmin&&/提醒|通知|没收到|收不到/.test(t.description)?btn('看他的提醒记录','alertsOf:'+t.uid,'link'):'')+
  (isAdmin?(canReply?btn(t.reply?'跟进':'回复','reply:'+t.id,'soft mini'):''):(t.unread?btn('已读','read:'+t.id,'link'):'')+(fbStore.more===t.id||t.kind==='自动报错'?'':btn('接着补充','fbMore:'+t.id,'link')))+'</div>'
}
async function myFeedback(){
 const r=await api('tickets');notes=r.tickets;account.unread=r.unread;setPage('feedback')
}
async function openFeedback(){fbStore.area=fbAreaOf(screen);await myFeedback()}
function feedback(){
 setTimeout(fbLoad,0);
 return title('问题反馈','me')+'<div class="card fbCard">'+form('feedback','<input type="hidden" name="area" value="'+esc(fbStore.area)+'"><div class="between"><label for="desc">问题或需求</label><small id="fbCount">'+fbStore.text.length+' / 2000</small></div><textarea maxlength="2000" id="desc" name="text" rows="4" placeholder="哪里不好用？想怎么改？也可以直接提新功能。">'+esc(fbStore.text)+'</textarea>'+fbPics('new')+'<p class="hint">交给本系统管理员。截图里请遮住手机号、取件码和密码。</p>','提交反馈')+'</div>'+section('我的反馈',btn('刷新','reloadFeedback','link'))+(notes.length?notes.map(t=>ticketCard(t,false)).join(''):empty('暂无反馈','提交后可在这里看管理员回复，也能接着补充。'))
}
// 已提交的截图按需取回，看过的留在本页内存里。
async function fbLoad(){
 for(const img of document.querySelectorAll('img[data-fbimg]:not([src])')){
  const id=Number(img.dataset.fbimg);
  try{
   if(!fbStore.pics.has(id)){const r=await api('ticketFileGet',{id});fbStore.pics.set(id,'data:'+r.mime+';base64,'+r.data)}
   img.src=fbStore.pics.get(id)
  }catch{img.alt='截图暂时打不开'}
 }
}
// 手机照片先在本机缩到 1600 像素以内、存成 JPEG，再一张一张传。
async function fbShrink(file){
 const url=URL.createObjectURL(file);
 try{
  const img=await new Promise((ok,bad)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>bad(Error('这张图片打不开'));i.src=url});
  for(const [edge,quality] of [[1600,.82],[1280,.7],[1000,.6]]){
   const k=Math.min(1,edge/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');
   c.width=Math.max(1,Math.round(img.naturalWidth*k));c.height=Math.max(1,Math.round(img.naturalHeight*k));
   const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);
   const data=c.toDataURL('image/jpeg',quality);
   if(data.length<=700000)return data
  }
  throw Error('图片太大，请截小一点再试')
 }finally{URL.revokeObjectURL(url)}
}
async function fbUpload(data){
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),30000);
 let r;
 try{r=await fetch('/saig/13/api',{method:'POST',headers:{'Content-Type':'application/json','X-TT13':'1','X-TT13-File':'1',...liveHeaders()},cache:'no-store',credentials:'same-origin',signal:ctl.signal,body:JSON.stringify({op:'ticketFile',actor:role,mime:'image/jpeg',data:data.slice(data.indexOf(',')+1)})})}
 catch{throw Error('截图没传上去，请确认网络后再试')}finally{clearTimeout(timer)}
 const j=await r.json().catch(()=>({err:'截图没传上去，请稍后再试'}));if(j.err)throw Error(j.err);return j.file
}
function fbRepaint(slot){const box=document.querySelector('[data-fbslot="'+slot+'"]');if(box)box.outerHTML=fbPics(slot)}
document.addEventListener('change',async e=>{
 const input=e.target.closest?.('input[data-fbfile]');if(!input)return;
 const slot=input.dataset.fbfile,list=fbStore.files[slot],picked=[...input.files];input.value='';
 for(const file of picked){
  if(list.length>=9){toast('最多 9 张截图');break}
  if(!/^image\//.test(file.type)&&!/\.(jpe?g|png|webp|heic|heif|gif)$/i.test(file.name)){toast('只能加图片');continue}
  try{const url=await fbShrink(file),id=await fbUpload(url);list.push({id,url});fbRepaint(slot)}catch(err){toast(err.message)}
 }
});
document.addEventListener('input',e=>{
 if(e.target.id==='desc'&&screen==='feedback'){fbStore.text=e.target.value;const n=$('fbCount');if(n)n.textContent=e.target.value.length+' / 2000'}
 if(e.target.id==='fbMoreText')fbStore.moreText=e.target.value
});
async function fbSend(id){
 const text=(fbStore.moreText||'').trim(),files=fbStore.files.more.map(f=>f.id);
 if(!text&&!files.length){toast('写几句或加一张截图');return}
 const r=await api('feedbackMore',{id,text,files});
 notes=r.tickets;account.unread=r.unread;fbStore.more=0;fbStore.moreText='';fbStore.files.more=[];paint(true);toast('已补充，管理员会再看')
}
// 页面右边的「问题反馈」：普通账号和扫码身份都有；后台、调解员、登录页、离线练习、对话中不显示。本人专用的反馈按钮在时让给它。
// 上下可以拖，位置记在本机；点一下打开问题反馈页。
const FeedbackTab=(()=>{
 let el=null,start=null,moved=false,spot=0;
 const wanted=()=>location.protocol!=='file:'&&!!account&&!demo&&!account.operator&&role!=='m'&&!['feedback','admin'].includes(screen)&&!document.querySelector('private-report');
 const place=()=>{const saved=spot||Number(storage.get('fbTab'))||0;el.style.top=Math.round(saved>0?Math.min(saved,innerHeight-160):innerHeight*.36)+'px'};
 function make(){
  el=document.createElement('button');el.type='button';el.id='ttFeedbackTab';el.className='ttFeedbackTab';el.textContent='问题反馈';el.setAttribute('aria-label','问题反馈（可上下拖动）');
  el.addEventListener('pointerdown',e=>{moved=false;start=[e.clientY,el.getBoundingClientRect().top];try{el.setPointerCapture(e.pointerId)}catch{}});
  el.addEventListener('pointermove',e=>{if(!start)return;const d=e.clientY-start[0];if(!moved&&Math.abs(d)<7)return;moved=true;spot=Math.max(60,Math.min(innerHeight-160,start[1]+d));el.style.top=spot+'px'});
  for(const k of ['pointerup','pointercancel'])el.addEventListener(k,()=>{if(start&&moved)storage.set('fbTab',String(Math.round(spot)));start=null});
  el.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();if(moved){moved=false;return}openFeedback().catch(err=>toast(err.message))});
  document.body.appendChild(el)
 }
 function sync(){if(!wanted()){el?.remove();el=null;return}if(!el||!el.isConnected)make();place()}
 const later=()=>requestAnimationFrame(sync);
 new MutationObserver(later).observe(root,{childList:true});
 new MutationObserver(later).observe(document.body,{childList:true});
 addEventListener('resize',later);
 return {sync}
})();
let nextError=0;
function reportFault(kind){
 if(!model||demo||!account||account.operator||Date.now()<nextError||location.protocol==='file:')return;
 nextError=Date.now()+120000;
 const page=({card:'青年卡',inbox:'消息',new:'派单',voice:'语音',detail:'接单',chat:'客服',ledger:'账本',thread:'调解',me:'我的'})[screen]||'其他';
 api('feedback',{kind:'自动报错',area:page,text:'页面异常 · '+kind+'。请检查该页面的操作。'}).catch(()=>{})
}
window.addEventListener('error',()=>reportFault('显示或操作失败'));
window.addEventListener('unhandledrejection',()=>reportFault('请求未完成'));
async function getAdmin(reload=false){
 if(adminBusy)return;adminBusy=true;
 try{
  const result=await api('desk');
  if(!account?.operator)return;
  await delivery.loadPanel(account)
  if(!account?.operator)return
  if(!reload){model=null;demo=false;screen='admin';document.body.dataset.page='admin';storage.set('mode','online');adminTab=deskStart('今日',result.role==='viewer'?['今日','查单','订单','积分','账号','反馈','食堂','规则','记录','我的']:['今日','查单','订单','积分','调解','调解员','账号','反馈','食堂','规则','记录','模型']);adminSearch='';if(sheet.open)sheet.close()}
  if(adminTab==='今日'||!reload)todayData=await api('today').catch(()=>todayData);
  const old=adminData;adminData=result;adminStamp=Date.now();
  if(reload&&(adminTab==='调解'||adminTab==='调解员'))return; // 调解工作台自己刷新，这里不重画，免得打断正在填的内容
  if(!reload||(!sheet.open&&!document.activeElement?.matches('input,select,textarea')&&(['今日','订单','积分'].includes(adminTab)||JSON.stringify(old)!==JSON.stringify(result))))paintAdmin(reload)
 }finally{adminBusy=false}
}
function paintAdmin(keep=false){
 if(adminTab==='总览')adminTab='今日'; // 旧入口（手机管理页的“总览”）并进今日总览
 traceStyle();const t=adminData,ro=readOnly(),openCount=t.feedback.filter(k=>['待处理','处理中'].includes(k.status)).length;
 const titleTop='<div class="top">'+cityTitle()+btn(ic('logout',17)+'退出','logout','link')+'</div>';
 const med=mediatorDesk(),reports=med?{body:''}:reportTabs()
 // 电脑上左边一列菜单，手机上顶部一行横着滑（2026-12-18 已定）。data-k 的标签名不变，别的线和检查脚本靠它。
 const names={调解员:'任命调解员',食堂:'食堂',今日:'今日总览',查单:'查单',订单:'订单',积分:'积分账本',调解:'争议调解',账号:'用户和权限',反馈:'反馈',规则:'规则设置',记录:'操作日志',模型:'模型和登录',我的:'我的'};
 // 两块：管理（管理员、只读查看）和调解（管理员、调解员）。
 const groups=med?[['调解',['调解','我的']]]:[['管理',['今日','查单','订单','积分','账号','反馈','食堂','规则','记录',ro?'我的':'模型']],...(ro?[]:[['调解',['调解','调解员']]])];
 const badge={今日:todayData?.todo?.length||0,调解:todayData?.dispute||0,反馈:openCount};
 const tabs='<div class="deskNav"><div class="deskWho"><b>'+(ro?'只读查看':med?'调解工作台':'管理和调解')+'</b>'+btn('刷新','adminRefresh','link')+'</div><div class="deskLinks">'+groups.map(([g,keys])=>'<small class="deskGroup">'+g+'</small>'+keys.map(k=>btn('<span>'+names[k]+'</span>'+(badge[k]&&k!==adminTab?'<i>'+badge[k]+'</i>':''),'tab:'+k,k===adminTab?'active':'')).join('')).join('')+'</div></div>';
 let body=reports.body;
 if(adminTab==='今日')body=todayView(ro);
 if(adminTab==='调解'||adminTab==='调解员')body=mediateView();
 if(adminTab==='我的'&&med)body=section('我的')+'<div class="card"><p>你是调解员，这里只处理争议。派单、接单还在原来的青年卡里。</p>'+btn('回到派单接单','deskLeave','soft full')+'</div>'+menu('修改密码','password','lock');
 if(adminTab==='积分')body=ledgerView()+section('各空间对账')+reports.body;
 if(adminTab==='反馈'){setTimeout(fbLoad,0);}if(adminTab==='反馈')body=section('问题反馈','<small>仅限本系统</small>')+(t.feedback.length?[...t.feedback].sort((a,b)=>Number(['待处理','处理中'].includes(b.status))-Number(['待处理','处理中'].includes(a.status))).map(k=>ticketCard(k,true,!ro)).join(''):empty('暂无待办','用户反馈和页面自动报错会出现在这里。'));
 if(adminTab==='账号')body=section('账号管理',ro?'':btn('新增账号','addUser','soft mini'))+'<input id="finduser" value="'+esc(adminSearch)+'" placeholder="搜索虚拟昵称或编号"><div id="userbox">'+membersList()+'</div>'+viewersList(ro);
 if(adminTab==='我的'&&ro)body=section('只读查看')+'<div class="card"><p>你能看总览、订单、积分、查单、反馈、账号和操作记录，也能导出积分账本；不能改任何东西。</p></div>'+menu('修改密码','password','lock');
  // 语音近 24 小时：用了哪种识别、回退和失败次数、耗时。只有数字，没有文字和录音。
  const voiceCard=v=>{
   if(!v)return ''
   const sec=n=>n==null?'—':(n/1000).toFixed(1)+' 秒'
   return '<div class="card" id="voiceStats"><div class="bt"><h3>近 24 小时语音</h3><span class="tag">'+v.n+' 次</span></div>'+
    (v.n?'<div class="box">腾讯云 '+v.tencent+' 次 · 本站 '+v.local+' 次 · 腾讯云失败改本站 '+v.fallback+' 次 · 没识别出 '+v.failed+' 次</div>'+
    '<p>识别耗时：一般 '+sec(v.asr50)+'，慢的 '+sec(v.asr90)+'</p><p>说完到草稿：一般 '+sec(v.total50)+'，慢的 '+sec(v.total90)+'</p>'+
    '<small>一次说全（不用追问）'+v.complete+' / '+v.reported+' 次。“慢的”指最慢一成。只记数字，不记说话内容。</small>':'<p>还没有人用语音。</p>')+'</div>'
  }
  if(adminTab==='模型'){
  const k=t.model;body=section('语音识别')+'<div class="card"><h3>腾讯云 / 本站</h3><p>使用者选择腾讯云后，中文优先用普通话识别。选择仅用本站或云端失败时，改用本站识别。</p><small>说完约 1.3 秒自动识别，发单前由本人确认。</small></div>'+voiceCard(t.voice)+section('文字填单')+'<div class="card"><div class="bt"><h3>AI 模型</h3><span class="tag">'+(!k.on?'已停用':k.online?(k.failed?'刚有失败':'已连接'):'等待连接')+'</span></div><p>派单填写、语音对话、豚豚说话都用它。电脑没连上时，改用本地规则。</p><div class="box">本次启动后完成 '+k.completed+' 次，排队 '+(k.waiting||0)+' 件。此开关管所有模型。</div>'+btn(k.on?'停用模型':'启用模型','modelToggle',k.on?'outline full':'btn full')+'</div>'+section('管理员')+menu('修改密码','password','lock')+menu('修改账号','renameLogin','user','登录用的账号名')+menu('退出所有设备','logoutAll','logout','包括这台')
 }
 if(adminTab==='查单')body=traceView();
 if(adminTab==='规则')body=rulesView(ro);
 if(adminTab==='食堂')body=canteenView(ro);
 if(adminTab==='记录')body=section('操作记录')+(t.audit.length?'<div class="card">'+t.audit.map(k=>'<div class="line"><b>'+esc(k.byNick||'早期记录')+' · '+esc(k.kind)+(k.target?' · '+(k.kind==='处理反馈'?'反馈单 '+k.target:esc(k.targetNick||'')+'（编号 '+k.target+'）'):'')+'</b>'+(k.reason?'<small>原因：'+esc(k.reason)+'</small>':'')+'<small>'+time(k.at)+'</small></div>').join('')+'<p class="hint">记录只能追加，不能修改或删除。</p>'+'</div>':empty('还没有操作','账号调整、反馈处理都会记录。'));
 const pos=scrollY;root.innerHTML='<main class="wrapbox staff deskWide">'+titleTop+'<div class="deskGrid">'+tabs+'<div class="deskMain">'+body+'</div></div><div class="sandboxlabel">13 号 · 独立管理　仅限授权人使用</div></main>';window.scrollTo(0,keep?pos:0);
 if((adminTab==='调解'||adminTab==='调解员')&&$('mediateBox')){const focus=adminTab==='调解'?mediateFocus:null;mediateFocus=null;try{Mediate.mount($('mediateBox'),{call:api,tab:adminTab==='调解员'?'people':'todo',focus,trace:mediatorDesk()?null:x=>loadTrace(x.oid>1000000?{id:x.oid}:{sid:x.sid,id:x.oid}).catch(()=>{})})}catch(e){$('mediateBox').innerHTML=empty('调解工作台打不开',esc(e.message||''))}}
 document.querySelector('.deskLinks .active')?.scrollIntoView?.({block:'nearest',inline:'nearest'})
}
function membersList(){
 const arr=adminData.members.filter(x=>x.nick.includes(adminSearch)||String(x.id).includes(adminSearch));
 return '<div class="card list spacer">'+arr.map(x=>btn('<span class="grow"><b>'+esc(x.nick)+'</b>　<small>编号 '+x.id+' · '+(({a:'派单方',b:'接单方',m:'调解员'})[x.main]||'普通成员')+'</small></span><span class="tag '+(x.stopped?'wait':'paid')+'">'+(x.stopped?'已停用':x.devices+' 台登录')+'</span>'+(readOnly()?'':ic('right',16)),readOnly()?'noop':'member:'+x.id,'menu')).join('')+'</div>'
}
const pt=v=>(v/100).toFixed(2).replace(/\.?0+$/,'');
const ttlName=v=>v<3600?v/60+' 分钟':v/3600+' 小时';
function rulesView(ro){
 traceStyle();const r=adminData.rules,dis=ro?' disabled':'';
 const form='<div class="card rules"><p class="hint">改了只对之后的新单生效，已经发出的单不动。</p><div class="two"><div><label for="ruleCap">单笔上限（积分）</label><input id="ruleCap" inputmode="decimal" value="'+pt(r.cap)+'"'+dis+'></div><div><label for="ruleDaily">每日上限（积分）</label><input id="ruleDaily" inputmode="decimal" value="'+pt(r.daily)+'"'+dis+'></div></div><p class="hint">平台默认单笔 '+pt(r.ceil.cap)+'、每日 '+pt(r.ceil.daily)+'，只能调低。</p>'+
  '<label for="ruleNear">附近优先</label><select id="ruleNear"'+dis+'>'+r.nears.map(v=>'<option value="'+v+'"'+(v===r.near?' selected':'')+'>'+(v?'先给附近的人 '+v+' 秒':'关闭')+'</option>').join('')+'</select>'+
  '<label>全校抢单可选的接单时限</label><div class="ttls">'+r.ttls.map(v=>'<label class="keep"><input type="checkbox" class="ruleTtl" value="'+v+'"'+(r.ttl.includes(v)?' checked':'')+dis+'> '+ttlName(v)+'</label>').join('')+'</div>'+
  '<label class="keep"><input type="checkbox" id="ruleVoice"'+(r.voice?' checked':'')+dis+'> 语音说话派单</label>'+
  (ro?'':'<label for="why">原因</label><textarea id="why" maxlength="80" rows="2" placeholder="必填，会写进操作记录"></textarea>'+btn('保存规则','rulesGo','btn full'))+'</div>';
 const lim=adminData.limits||[];
 const people=section('个人上限','<small>'+lim.length+' 人</small>')+(lim.length?'<div class="card list spacer">'+lim.map(x=>btn('<span class="grow"><b>'+esc(x.nick)+'</b>　<small>编号 '+x.id+'</small></span><span class="tag wait">单笔 '+pt(x.cap)+' · 每日 '+pt(x.daily)+'</span>'+(ro?'':ic('right',16)),ro?'noop':'limitUser:'+x.id,'menu')).join('')+'</div>':'<p class="hint">没有单独调低的人。在「账号」里点一个人，可以给他调低上限。</p>');
 return section('规则设置')+form+people
}
function limitSheet(id){
 const u=adminUser(id),own=(adminData.limits||[]).find(x=>x.id===u.id),r=adminData.rules;
 show('调低上限 · '+esc(u.nick),'<p>现在：'+(own?'单笔 '+pt(own.cap)+' · 每日 '+pt(own.daily):'跟平台一样（单笔 '+pt(r.cap)+' · 每日 '+pt(r.daily)+'）')+'</p><div class="two"><div><label for="limCap">单笔上限</label><input id="limCap" inputmode="decimal" value="'+pt(own?.cap??r.cap)+'"></div><div><label for="limDaily">每日上限</label><input id="limDaily" inputmode="decimal" value="'+pt(own?.daily??r.daily)+'"></div></div><p class="hint">只能调低，不能高过平台默认。平台规则更低时，按更低的算。</p><label for="why">原因</label><textarea id="why" maxlength="80" rows="2" placeholder="必填，会写进操作记录"></textarea>'+btn('保存','limitGo:'+u.id,'btn full')+(own?btn('恢复平台上限','limitClear:'+u.id,'outline full'):'')+btn('取消','close','link full'))
}
function todayView(ro){
 const d=todayData;
 if(!d)return section('今日总览')+empty('正在读取','稍等一下，会自动刷新。')+section('全部空间')+delivery.stats('desk');
 const rate=d.alerts.sent?Math.round(d.alerts.received/d.alerts.sent*100):null;
 const kpi=(h,v,sub,cls='')=>'<div class="kpi '+cls+'"><small>'+h+'</small><strong>'+v+'</strong><em>'+sub+'</em></div>';
 const grid='<div class="kpis">'+kpi('今日单量',d.orders,'今天放款 '+d.paid+' 单')+kpi('待接',d.waiting,'现在还没人接',d.waiting?'warn':'')+kpi('超时退回',d.back,'今天退回 '+d.back+' 单')+(d.dispute?btn('<small>争议待处理</small><strong>'+d.dispute+'</strong><em>'+(ro?'点开看是哪几单':'点开去处理')+'</em>','disputeGo:todo','kpi bad kpiGo'):kpi('争议待处理',0,'没有'))+kpi('提醒送到手机',rate===null?'—':rate+'%','发出 '+d.alerts.sent+' · 收到 '+d.alerts.received+' · 点开 '+d.alerts.opened,rate===null?'':rate<80?'warn':'good')+'</div>';
 const label={争议:ro?'查单':'去处理',提醒:'看是谁',反馈:'去看',待接:'查单'},color={争议:'review',提醒:'wait',反馈:'sent',待接:''};
 const todo=section('现在要处理','<small>'+d.todo.length+' 件</small>')+'<div class="card">'+(d.todo.length?d.todo.map((x,i)=>'<div class="todo"><span class="tag '+color[x.kind]+'">'+x.kind+'</span><span class="grow">'+esc(x.text)+'</span>'+btn(label[x.kind],'todo:'+i,'soft mini')+'</div>').join(''):'<p>现在没有要处理的事。</p>')+'</div>';
 const top=Math.max(1,...d.hours);
 const hours=section('今天每小时单量')+'<div class="card"><div class="hours">'+d.hours.map((v,h)=>'<i style="height:'+(3+Math.round(v/top*60))+'px" title="'+h+' 点 '+v+' 单"></i>').join('')+'</div><div class="bt hint"><span>0 点</span><span>12 点</span><span>23 点</span></div></div>';
 const pts=section('积分')+'<div class="card"><div class="bt line"><span>担保中（冻结）</span><b>'+d.points.hold+'</b></div><div class="bt line"><span>今天放款</span><b>'+d.points.paid+'</b></div><div class="bt line"><span>今天退回</span><b>'+d.points.back+'</b></div></div>';
 return section('今日总览','<small>每 5 秒自动刷新 · '+time(d.at)+'</small>')+grid+todo+hours+pts+section('全部空间')+delivery.stats('desk')
}
function ledgerView(){
 traceStyle();
 const bar='<div class="card"><div class="find"><input id="ledgerFind" autocomplete="off" placeholder="昵称或单号，如 小林、TT1000004" value="'+esc(ledgerFind)+'"><select id="ledgerDays">'+[[1,'今天'],[7,'最近 7 天'],[30,'最近 30 天']].map(([v,l])=>'<option value="'+v+'"'+(v===ledgerDays?' selected':'')+'>'+l+'</option>').join('')+'</select>'+btn('查','ledgerGo','btn')+'</div><div class="bt"><small>'+(ledgerData?'共 '+ledgerData.total+' 条'+(ledgerData.total>ledgerData.rows.length?'，这里显示最近 '+ledgerData.rows.length+' 条':''):'')+'</small>'+btn('导出表格','ledgerCsv','soft mini')+'</div><p class="hint">导出的表格能用 Excel 打开。导出会记进操作日志。</p></div>';
 if(!ledgerData)return '<div class="trace">'+section('积分账本')+bar+empty('正在读取','稍等一下。')+'</div>';
 const cell=(h,v)=>'<td data-h="'+h+'">'+v+'</td>';
 const rows=ledgerData.rows.map((e,i)=>'<tr>'+cell('时间',time(e.t))+cell('单号',btn('TT'+e.id,'ledgerOrder:'+i,'link'))+cell('动作','<b>'+esc(e.what)+'</b>')+cell('谁',esc(e.who))+cell('积分',e.n||'—')+cell('从 → 到',e.from||e.to?esc(e.from||'—')+' → '+esc(e.to||'—'):'—')+cell('空间','空间 '+e.sid)+'</tr>').join('');
 return '<div class="trace">'+section('积分账本')+bar+'<div class="card scroll">'+(rows?'<table class="tstack"><thead><tr><th>时间</th><th>单号</th><th>动作</th><th>谁</th><th>积分</th><th>从 → 到</th><th>空间</th></tr></thead><tbody>'+rows+'</tbody></table>':'<p>这段时间没有积分流水。</p>')+'</div></div>'
}
async function loadLedger(){try{ledgerData=await api('ledger',{find:ledgerFind,days:ledgerDays})}catch(e){ledgerData={rows:[],total:0};toast(e.message,true)}}
// ---------- 食堂：数据和接口是第五线的（city/canteen.cjs，op:'canteenAdmin'），这里只做页面，不另存 ----------
async function loadCanteens(){try{canteenData=await api('canteenAdmin',{do:'all'})}catch(e){canteenData=null;toast(e.message,true)}}
const ctState=c=>c.off?'<span class="tag back">暂停营业</span>':c.status.open?'<span class="tag paid">开着 · '+esc(c.status.meal)+'到 '+esc(c.status.until)+'</span>':'<span class="tag wait">'+esc(c.status.why)+'</span>';
const ctWin=(c,id)=>(c.windows.find(w=>w.id===id)||{}).name||id;
function canteenView(ro){
 traceStyle();
 const d=canteenData;
 if(!d)return section('食堂')+empty('正在读取','稍等一下。');
 const c=d.canteens.find(x=>x.id===canteenSel);
 if(!c)return section('食堂',ro?'':btn('批量导入','ctImport','soft mini')+' '+btn('加食堂','ctAdd','soft mini'))+
  '<div class="card list spacer">'+d.canteens.map(x=>{const out=x.dishes.filter(k=>k.soldOut).length,off=x.dishes.filter(k=>k.off).length;
   return btn('<span class="grow"><b>'+esc(x.site)+'</b><small>'+x.windows.length+' 个窗口 · '+x.dishes.length+' 道菜'+(out?' · 今天售罄 '+out:'')+(off?' · 停用 '+off:'')+'</small></span>'+ctState(x)+ic('right',16),'ctOpen:'+x.id,'menu')}).join('')+'</div>'+
  '<p class="hint">食堂挂在已有的校园地点上。改了马上生效，不用重新发布。今天售罄第二天自动恢复。</p>';
 const hours=c.hours.map(h=>esc(h.meal)+' '+h.start+'–'+h.end).join('　');
 const head='<div class="card"><div class="hd"><div><h3>'+esc(c.site)+'</h3><small>编号 '+esc(c.id)+' · '+hours+'</small></div>'+ctState(c)+'</div><p class="hint">窗口：'+c.windows.map(w=>esc(w.name)).join('、')+'</p>'+
  (ro?'':'<div class="bt">'+btn('改开饭时间和窗口','ctEdit','soft mini')+btn(c.off?'恢复营业':'暂停营业','ctOff:'+(c.off?'0':'1'),c.off?'soft mini':'bad mini')+'</div>')+'</div>';
 const cell=(h,v)=>'<td data-h="'+h+'">'+v+'</td>';
 const rows=c.dishes.map(k=>'<tr'+(k.off?' class="muted"':'')+'>'+cell('菜','<b>'+esc(k.name)+'</b>'+(k.off?' <span class="tag back">停用</span>':''))+cell('窗口',esc(ctWin(c,k.win)))+cell('口味',k.tags.map(esc).join('、')||'—')+
  cell('今日推荐',ro?(k.today?'是':'—'):btn(k.today?'是':'否','ctToday:'+k.id,k.today?'soft mini':'link'))+
  cell('今天',ro?(k.soldOut?'售罄':'有'):btn(k.soldOut?'售罄':'有','ctSold:'+k.id,k.soldOut?'bad mini':'link'))+
  (ro?'':cell('操作',btn('修改','ctDish:'+k.id,'link')+'　'+btn(k.off?'启用':'停用','ctDishOff:'+k.id,'link')))+'</tr>').join('');
 return '<div class="trace">'+section('食堂',btn('全部食堂','ctBack','link'))+head+section('菜 · '+c.dishes.length+' 道',ro?'':btn('加菜','ctDish:new','soft mini'))+
  '<div class="card scroll">'+(rows?'<table class="tstack"><thead><tr><th>菜</th><th>窗口</th><th>口味</th><th>今日推荐</th><th>今天</th>'+(ro?'':'<th>操作</th>')+'</tr></thead><tbody>'+rows+'</tbody></table>':'<p>还没有菜。</p>')+'</div></div>'
}
const ctLinesWin=c=>c.windows.map(w=>w.id+' '+w.name).join('\n'),ctLinesHours=c=>c.hours.map(h=>h.meal+' '+h.start+'-'+h.end).join('\n');
function ctParse(){
 const pad=t=>t.length===4?'0'+t:t;
 const windows=($('ctWins')?.value||'').split('\n').map(x=>x.trim()).filter(Boolean).map(x=>{const m=x.match(/^([a-z0-9]{1,8})\s+(.+)$/);if(!m)throw Error('窗口每行写“编号 名字”，编号用小写字母或数字，如：g1 一号窗');return {id:m[1],name:m[2].trim()}});
 const hours=($('ctHours')?.value||'').split('\n').map(x=>x.trim()).filter(Boolean).map(x=>{const m=x.match(/^(\S+)\s+(\d{1,2}:\d{2})\s*[-~–到至]\s*(\d{1,2}:\d{2})$/);if(!m)throw Error('开饭时间每行写“哪一顿 几点-几点”，如：午餐 10:50-13:30');return {meal:m[1],start:pad(m[2]),end:pad(m[3])}});
 return {windows,hours}
}
async function ctSave(op,q,msg){await api('canteenAdmin',{do:op,...q});sheet.close();await loadCanteens();adminData=await api('desk');paintAdmin(true);toast(msg||'已保存')}
async function canteenAction(k,v){
 const d=canteenData,c=d?.canteens.find(x=>x.id===canteenSel);
 const reasonBox=need=>'<label for="why">原因'+(need?'':'（选填）')+'</label><textarea id="why" maxlength="80" rows="2" placeholder="'+(need?'必填，会写进操作日志':'会写进操作日志')+'"></textarea>';
 switch(k){
 case 'ctOpen':canteenSel=v;paintAdmin();break;
 case 'ctBack':canteenSel='';paintAdmin();break;
 case 'ctAdd':show('加食堂','<label for="ctId">编号</label><input id="ctId" maxlength="16" autocapitalize="off" placeholder="2～16 位小写字母或数字，如 qingdou"><label for="ctSite">地点</label><input id="ctSite" maxlength="20" placeholder="已有的校园地点名，如 青豆轻食"><label for="ctWins">窗口（每行“编号 名字”）</label><textarea id="ctWins" rows="3" placeholder="q1 一号窗"></textarea><label for="ctHours">开饭时间（每行“哪一顿 几点-几点”）</label><textarea id="ctHours" rows="3" placeholder="午餐 10:50-13:30"></textarea><p class="hint">地点要先在校园地点表里有。</p>'+btn('保存','ctAddGo','btn full')+btn('取消','close','link full'));break;
 case 'ctAddGo':{const p=ctParse();const id=$('ctId').value.trim();await ctSave('canteen',{canteen:{id,site:$('ctSite').value.trim(),...p}},'食堂已加好');canteenSel=id;paintAdmin(true);break}
 case 'ctEdit':show('改开饭时间和窗口 · '+esc(c.site),'<label for="ctWins">窗口（每行“编号 名字”）</label><textarea id="ctWins" rows="5">'+esc(ctLinesWin(c))+'</textarea><label for="ctHours">开饭时间（每行“哪一顿 几点-几点”）</label><textarea id="ctHours" rows="4">'+esc(ctLinesHours(c))+'</textarea><p class="hint">要删的窗口里还有菜时，先把菜改到别的窗口。</p>'+btn('保存','ctEditGo','btn full')+btn('取消','close','link full'));break;
 case 'ctEditGo':await ctSave('canteen',{canteen:{id:c.id,...ctParse()}});break;
 case 'ctOff':show((v==='1'?'暂停营业':'恢复营业')+' · '+esc(c.site),'<p>'+(v==='1'?'暂停后同学和豚豚都看不到这家的菜。':'恢复后按开饭时间显示。')+'</p>'+reasonBox(v==='1')+btn('确认','ctOffGo:'+v,'btn full')+btn('取消','close','link full'));break;
 case 'ctOffGo':{const reason=$('why')?.value.trim()||'';if(v==='1'&&!reason){toast('请填写原因',true);break}await ctSave('canteen',{canteen:{id:c.id,off:v==='1'},reason});break}
 case 'ctDish':{const k0=v==='new'?null:c.dishes.find(x=>x.id===Number(v));
  show((k0?'改菜 · ':'加菜 · ')+esc(c.site),'<label for="ctName">菜名</label><input id="ctName" maxlength="20" value="'+esc(k0?.name||'')+'"><label for="ctWin">窗口</label><select id="ctWin">'+c.windows.map(w=>'<option value="'+esc(w.id)+'"'+(k0?.win===w.id?' selected':'')+'>'+esc(w.name)+'</option>').join('')+'</select><label>口味标签（最多 6 个）</label><div class="rules"><div class="ttls">'+d.tags.map(t=>'<label class="keep"><input type="checkbox" class="ctTag" value="'+esc(t)+'"'+(k0?.tags.includes(t)?' checked':'')+'> '+esc(t)+'</label>').join('')+'</div></div><div class="rules"><label class="keep"><input type="checkbox" id="ctToday"'+(k0?.today?' checked':'')+'> 今日推荐</label></div>'+btn('保存','ctDishGo:'+(k0?k0.id:'new'),'btn full')+btn('取消','close','link full'));break}
 case 'ctDishGo':{const dish={name:$('ctName').value.trim(),win:$('ctWin').value,tags:[...document.querySelectorAll('.ctTag:checked')].map(x=>x.value),today:$('ctToday').checked};
  await ctSave('dish',{dish:v==='new'?{...dish,canteen:c.id}:{...dish,id:Number(v)}});break}
 case 'ctDishOff':{const k0=c.dishes.find(x=>x.id===Number(v));show((k0.off?'启用 · ':'停用 · ')+esc(k0.name),'<p>'+(k0.off?'启用后按开饭时间重新显示。':'停用后同学和豚豚都看不到这道菜，菜单里保留。只是今天没有，请用“今天售罄”。')+'</p>'+reasonBox(!k0.off)+btn('确认','ctDishOffGo:'+v,'btn full')+btn('取消','close','link full'));break}
 case 'ctDishOffGo':{const k0=c.dishes.find(x=>x.id===Number(v)),reason=$('why')?.value.trim()||'';if(!k0.off&&!reason){toast('请填写原因',true);break}await ctSave('dish',{dish:{id:k0.id,off:!k0.off},reason});break}
 case 'ctToday':{const k0=c.dishes.find(x=>x.id===Number(v));await ctSave('dish',{dish:{id:k0.id,today:!k0.today}});break}
 case 'ctSold':{const k0=c.dishes.find(x=>x.id===Number(v));await ctSave('soldOut',{id:k0.id,out:!k0.soldOut},k0.soldOut?'已恢复供应':'已标今天售罄');break}
 case 'ctImport':show('批量导入菜单','<p>两种写法任选一种：</p><p class="hint">表格：每行“食堂编号,窗口编号,菜名,口味用/隔开”，第一行可以是表头。可以直接从 Excel 复制。<br>JSON：{"canteens":[…],"dishes":[…]}，格式见食堂接口说明。</p><textarea id="ctTable" rows="8" placeholder="garden,g1,番茄牛肉饭,牛肉/饭/微辣"></textarea><p class="hint">同一家同名的菜会更新，没有就新加。有一行不对就整批不导，并告诉你第几行。</p>'+reasonBox(false)+btn('导入','ctImportGo','btn full')+btn('取消','close','link full'));break;
 case 'ctImportGo':{const text=$('ctTable').value.trim(),reason=$('why')?.value.trim()||'';if(!text){toast('请贴上要导入的内容',true);break}
  let q;if(text.startsWith('{')){try{const j=JSON.parse(text);q={canteens:j.canteens,dishes:j.dishes}}catch{toast('JSON 格式不对',true);break}}else q={table:text};
  const r=await api('canteenAdmin',{do:'import',...q,...(reason?{reason}:{})});sheet.close();await loadCanteens();adminData=await api('desk');paintAdmin(true);toast('已导入：新食堂 '+r.canteens+'，新菜 '+r.dishes+'，更新 '+r.changed);break}
 }
}
function mediateView(){
 if(typeof Mediate==='undefined'||!Mediate.mount)return section('争议调解')+'<div class="card"><p>调解工作台由调解线在做，合并进来以后这里直接打开：看争议单、任命和停用调解员、看超时。</p><p class="hint">现在想看某一单的争议经过，用「查单」。</p>'+btn('去查单','tab:查单','soft mini')+'</div>';
 return '<div id="mediateBox"></div>'
}
function viewersList(ro){
 const v=adminData.viewers||[];
 return section('只读查看',ro?'':btn('新增只读查看','addViewer','soft mini'))+(v.length?'<div class="card list spacer">'+v.map(x=>btn('<span class="grow"><b>'+esc(x.nick)+'</b>　<small>编号 '+x.id+' · 只读查看</small></span><span class="tag '+(x.stopped?'wait':'paid')+'">'+(x.stopped?'已撤销':x.devices+' 台登录')+'</span>'+(ro?'':ic('right',16)),ro?'noop':'member:'+x.id,'menu')).join('')+'</div>':'<p class="hint">只读查看能看后台、导出积分账本，不能改。新管理员只在服务器上开。</p>')
}
function memberSheet(id){
 if(readOnly())return;
 const u=adminUser(id),isViewer=(adminData.viewers||[]).some(x=>x.id===u.id),stop=isViewer?['撤销','恢复']:['停用','启用'];show(esc(u.nick),' <p>账号编号 '+u.id+' · 当前登录设备 '+u.devices+' 台</p>'+(isViewer?'':menu('任命为调解员','appoint:'+id,'shield','只处理争议，不能管别的'))+menu(u.stopped?stop[1]:stop[0],'manage:'+id+':'+(u.stopped?'启用':'停用'),'lock')+(isViewer?'':menu('调低上限','limitUser:'+id,'cap'))+menu('退出设备','manage:'+id+':退出设备','logout')+menu('重置密码','manage:'+id+':重置密码','switch')+'<p class="hint">停用、退出设备或重置密码会使此人的所有登录和扫码凭证失效，保留历史订单。</p>')
}
async function updateDesk(op,q){
 const r=await api(op,q);sheet.close();adminData=r;paintAdmin(true);
 if(r.issued){
  const v=r.issued;delete adminData.issued;
  show('一次性查看','<p>请私下交给本人，登录后立即改密码。</p><label>账号</label><input readonly value="'+esc(v.login)+'"><label>初始密码</label><div class="password"><input readonly type="password" id="freshSecret" value="'+esc(v.password)+'">'+btn(ic('eye'),'eye:freshSecret')+'</div>'+btn('已保存','close','btn full'))
 }else toast('操作已完成')
}
async function handleDesk(el){
 const [k,v,t]=el.dataset.k.split(':');
 switch(k){
 case 'feedback':fbStore.area=fbAreaOf(screen);await myFeedback();break;
 case 'reloadFeedback':await myFeedback();break;
 case 'fbDrop':{const list=fbStore.files[v];if(list){list.splice(Number(t),1);fbRepaint(v)}break}
 case 'fbView':{const src=fbStore.pics.get(Number(v));if(src)show('截图','<img class="fbBig" src="'+src+'" alt="截图">');break}
 case 'fbMore':fbStore.more=Number(v)||0;fbStore.moreText='';fbStore.files.more=[];paint(true);if(fbStore.more)setTimeout(()=>$('fbMoreText')?.focus(),0);break;
 case 'fbSend':await fbSend(Number(v));break;
 case 'read':{const r=await api('readReply',{id:Number(v)});notes=r.tickets;account.unread=r.unread;paint(true);break}
 case 'adminRefresh':if(!mediatorDesk())await getAdmin(true);paintAdmin(true);toast('已刷新');break;
 case 'deskLeave':location.assign('/saig/13/');break;
 case 'appoint':{const r=await api('mediatorSet',{target:Number(v),on:true});sheet.close();toast((r.mediators||[]).some(x=>x.uid===Number(v)&&x.active)?'已任命为调解员':'操作已完成');break}
 case 'tab':adminTab=v;if(v==='今日')todayData=await api('today').catch(()=>todayData);if(v==='积分')await loadLedger();if(v==='食堂')await loadCanteens();paintAdmin();break;
 case 'ledgerGo':ledgerFind=$('ledgerFind')?.value.trim()||'';ledgerDays=Number($('ledgerDays')?.value)||7;await loadLedger();paintAdmin(true);break;
 case 'ledgerOrder':{const e=ledgerData?.rows?.[Number(v)];if(e)await loadTrace(e.campus?{id:e.id}:{sid:e.sid,id:e.id});break}
 case 'ledgerCsv':{
  ledgerFind=$('ledgerFind')?.value.trim()||ledgerFind;ledgerDays=Number($('ledgerDays')?.value)||ledgerDays;
  const r=await api('ledger',{find:ledgerFind,days:ledgerDays,all:true}),day=new Date(Date.now()+28800000).toISOString().slice(0,10);
  const lines=[['时间','空间','单号','动作','谁','积分','从','到','说明'],...r.rows.map(e=>[new Date(e.t+28800000).toISOString().slice(0,19).replace('T',' '),e.sid,'TT'+e.id,e.what,e.who,e.n.toFixed(2),e.from,e.to,e.note])];
  const enc=x=>{let v=String(x??'');if(/^[\s]*[=+@-]/.test(v))v="'"+v;return '"'+v.replaceAll('"','""')+'"'};
  const href=URL.createObjectURL(new Blob(['\uFEFF'+lines.map(l=>l.map(enc).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=href;a.download='积分账本-最近'+r.days+'天-'+day+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(href),3000);
  toast('已导出 '+r.rows.length+' 条');adminData=await api('desk');break}
 case 'alertsOf':{const r=await api('userAlerts',{uid:Number(v)});window.__alertRows=r.rows;show(esc(r.nick)+' 最近的提醒',(r.rows.length?'<div class="card list">'+r.rows.map((a,i)=>btn('<span class="grow"><b>TT'+a.oid+' · '+esc(a.state)+'</b><small>'+esc(a.channel)+' · '+time(a.queued)+(a.why?' · '+esc(a.why):'')+'</small></span>'+ic('right',16),'alertRow:'+i,'menu')).join('')+'</div>':'<p>这个人最近 30 天没有排过提醒：可能没开新单提醒，或派单时不在能接单的范围。</p>')+'<p class="hint">已发出＝交给了推送通道；手机已收到＝手机回报收到；已点开＝本人点了。安卓工具不回报点开。</p>'+btn('关闭','close','link full'));break}
 case 'alertRow':{const a=window.__alertRows?.[Number(v)];if(a){sheet.close();await loadTrace(a.oid>1000000?{id:a.oid}:{sid:a.sid,id:a.oid})}break}
 case 'disputeGo':{if(v==='todo'){openDispute('todo');break}const [a,b]=String(v).split('/').map(Number);openDispute(b?{sid:a,oid:b}:{oid:a});break}
 case 'todo':{const x=todayData?.todo?.[Number(v)];if(!x)break;
  if(x.kind==='反馈'){adminTab='反馈';paintAdmin();break}
  if(x.kind==='提醒'){show('今天提醒没发出去的手机','<div class="card list">'+x.lost.map(r=>'<div class="line"><b>'+esc(r.nick)+'</b><small>'+esc(r.channel)+' · '+r.n+' 条没发出</small></div>').join('')+'</div><p class="hint">常见原因：网页提醒的订阅失效（换了浏览器或清了数据），或安卓接单工具没开、断网。请本人在手机上重新打开新单提醒。</p>'+btn('知道了','close','btn full'));break}
  if(x.kind==='争议'&&!readOnly()&&typeof Mediate!=='undefined'){openDispute({sid:x.ref.sid,oid:x.ref.id});break}
  await loadTrace(x.ref);break}
 case 'traceGo':{const q=parseTrace($('traceId')?.value);if(!q){toast('请填订单号，如 TT1000004',true);break}await loadTrace(q);break}
 case 'traceAgain':if(traceData)await loadTrace(traceData.campus?{id:traceData.id}:{sid:traceData.sid,id:traceData.id});break;
 case 'member':memberSheet(v);break;
 case 'manage':{const must=['停用','启用'].includes(t),isViewer=(adminData.viewers||[]).some(x=>x.id===Number(v)),name=isViewer?({停用:'撤销',启用:'恢复'})[t]||t:t;show('确认'+name,'<p>对「'+esc(adminUser(v).nick)+'」执行'+name+'？</p><div class="box gold">'+(t==='启用'?'恢复账号登录。':'所有登录设备及未使用的扫码凭证将失效。')+'</div><label for="why">原因'+(must?'':'（选填）')+'</label><textarea id="why" maxlength="80" rows="2" placeholder="'+(must?'必填，会写进操作记录':'会写进操作记录')+'"></textarea>'+btn('确认'+name,'apply:'+v+':'+t,'btn full')+btn('取消','close','link full'));break}
 case 'apply':{const reason=$('why')?.value.trim()||'';if(['停用','启用'].includes(t)&&!reason){toast('请填写原因',true);break}await updateDesk('manage',{target:Number(v),kind:t,reason});break}
 case 'addViewer':show('新增只读查看','<label for="viewerNick">虚拟昵称</label><input id="viewerNick" maxlength="10" placeholder="填写昵称"><label for="why">原因</label><textarea id="why" maxlength="80" rows="2" placeholder="必填，会写进操作记录"></textarea><p class="hint">生成一个只能看后台、不能改的账号，账号和初始密码只显示一次。</p>'+btn('创建','addViewerGo','btn full')+btn('取消','close','link full'));break;
 case 'addViewerGo':{const nick=$('viewerNick')?.value.trim(),reason=$('why')?.value.trim();if(!nick){toast('请填写昵称',true);break}if(!reason){toast('请填写原因',true);break}await updateDesk('addViewer',{nick,reason});break}
 case 'noop':break;
 case 'ctOpen':case 'ctBack':case 'ctAdd':case 'ctAddGo':case 'ctEdit':case 'ctEditGo':case 'ctOff':case 'ctOffGo':case 'ctDish':case 'ctDishGo':case 'ctDishOff':case 'ctDishOffGo':case 'ctToday':case 'ctSold':case 'ctImport':case 'ctImportGo':await canteenAction(k,v);break;
 case 'limitUser':limitSheet(v);break;
 case 'limitGo':case 'limitClear':{const reason=$('why')?.value.trim();if(!reason){toast('请填写原因',true);break}await updateDesk('userLimit',k==='limitClear'?{target:Number(v),clear:true,reason}:{target:Number(v),cap:$('limCap').value,daily:$('limDaily').value,reason});break}
 case 'rulesGo':{const reason=$('why')?.value.trim();if(!reason){toast('请填写原因',true);break}await updateDesk('rules',{reason,rules:{cap:$('ruleCap').value,daily:$('ruleDaily').value,near:Number($('ruleNear').value),voice:$('ruleVoice').checked,ttl:[...document.querySelectorAll('.ruleTtl:checked')].map(x=>Number(x.value))}});break}
 case 'addUser':show('新增账号',form('createAccount',field('虚拟昵称','nick','required maxlength="10" placeholder="填写昵称"')+'<p>生成普通账号，登录后可使用邀请码加入空间。</p>','创建账号'));break;
 case 'renameLogin':show('修改账号','<label for="newLogin">新账号名</label><input id="newLogin" maxlength="20" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="字母开头，4 至 20 位"><label for="renamePw">当前密码</label><input id="renamePw" type="password" maxlength="96" autocomplete="current-password" placeholder="确认是你本人"><p class="hint">账号和密码别一样。改完后所有设备要用新账号重新登录。</p>'+btn('确认修改','renameGo','btn full')+btn('取消','close','link full'));break;
 case 'renameGo':{const login=$('newLogin')?.value.trim(),password=$('renamePw')?.value||'';if(!/^[a-zA-Z][a-zA-Z0-9_]{3,19}$/.test(login||'')){toast('账号用 4 至 20 位字母、数字或下划线，字母开头',true);break}if(!password){toast('请填当前密码',true);break}await api('rename',{login,password});$('renamePw').value='';toast('账号已修改，请用新账号重新登录');setTimeout(()=>location.replace('/saig/13/admin.html'),1200);break}
 case 'logoutAll':show('退出所有设备','<p>你这个管理员账号在所有手机和电脑上的登录都会结束，包括这台。之后要重新登录。</p>'+btn('确认退出所有设备','logoutAllGo','btn full')+btn('取消','close','link full'));break;
 case 'logoutAllGo':await api('logoutAll');location.replace('/saig/13/admin.html');break;
 case 'modelToggle':await updateDesk('modelToggle',{on:!adminData.model.on});break;
 case 'reply':{const f=adminData.feedback.find(x=>x.id===Number(v));show('处理反馈',form('ticketReply','<p>'+esc(f.description)+'</p><input type="hidden" name="id" value="'+f.id+'"><label>状态</label><select name="status"><option>已回复</option><option>处理中</option><option>已解决</option></select><label>处理说明</label><textarea name="text" required maxlength="300" rows="3" placeholder="填写回复，用户将在反馈页收到">'+esc(f.reply)+'</textarea>','保存回复'));break}
 }
}
document.addEventListener('input',e=>{if(e.target.id==='finduser'){adminSearch=e.target.value.trim();$('userbox').innerHTML=membersList()}});
sheet.addEventListener('close',()=>{if(!sheet.open&&$('freshSecret'))sheet.innerHTML=''});
setInterval(()=>{if(screen==='admin'&&account?.operator&&!locked&&!sheet.open&&!document.hidden&&Date.now()-adminStamp>5500)getAdmin(true).catch(()=>{})},3000);
// ---------- 查单：按订单号看全链路（派单 → 提醒 → 接单 → 送达 → 放款/退回/争议 → 积分流水） ----------
let traceData=null,traceQuery='',traceError='';
const clock=t=>t?new Date(t+28800000).toISOString().slice(11,19):'—';
const after=(t,base)=>t&&base?'+'+Math.max(0,Math.round((t-base)/1000))+' 秒':'';
function traceStyle(){
 if($('traceStyle'))return;
 const s=document.createElement('style');s.id='traceStyle';
 s.textContent='.staff.deskWide{max-width:1180px}.deskGrid{display:grid;grid-template-columns:200px minmax(0,1fr);gap:22px;align-items:start}.deskMain{min-width:0}'+
 '.deskNav{position:sticky;top:12px;background:#fff;border-radius:16px;padding:10px 8px;box-shadow:0 6px 18px -12px #0b3b7a55}.deskWho{display:flex;justify-content:space-between;align-items:center;padding:2px 10px 8px}.deskWho b{font-size:16px}'+
 '.deskGroup{display:block;font-size:12px;color:#8a99ad;margin:10px 12px 2px;font-weight:600}.deskGroup:first-child{margin-top:2px}'+
 '.deskLinks{display:flex;flex-direction:column;gap:2px}.deskLinks button{justify-content:space-between;width:100%;padding:9px 12px;border-radius:10px;color:#34507a;min-height:40px}.deskLinks button.active{background:var(--green);color:#fff}.deskLinks i{font-style:normal;background:#ff6a1a;color:#fff;border-radius:9px;padding:0 7px;font-size:12px;line-height:18px}'+
 '#mediateBox button.md-item{white-space:normal;display:block;width:100%;text-align:left}#mediateBox .md-item .md-row{flex-wrap:wrap}'+
 '@media(max-width:899px){.deskGroup{white-space:nowrap;align-self:center;margin:0 2px 0 8px}.deskGroup:first-child{margin-left:2px}.deskGrid{display:block}.deskNav{position:sticky;top:0;z-index:5;border-radius:0 0 14px 14px;margin:0 0 12px;padding:6px 8px}.deskWho{padding:2px 6px 4px}.deskLinks{flex-direction:row;overflow-x:auto;gap:6px;scrollbar-width:none;padding-bottom:2px}.deskLinks::-webkit-scrollbar{display:none}.deskLinks button{flex:none;width:auto;border-radius:16px;padding:5px 12px;min-height:34px;background:#eef3fa;gap:6px}}'+
 '.kpis{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}.kpi{background:#fff;border-radius:14px;padding:12px 14px}.kpi strong{display:block;font-size:26px;line-height:1.3}.kpi em{font-style:normal;font-size:12px;color:#5c6f86}.kpi.warn strong{color:#b86200}.kpi.bad strong{color:#b3261e}.kpi.good strong{color:#127a55}button.kpi{display:block;width:100%;text-align:left;font:inherit;color:inherit;border:2px solid #f3c6bf;cursor:pointer;min-height:0;box-shadow:none}button.kpi small{display:block}button.kpi em{color:#b3261e}'+
 '.todo{display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid #e6edf6}.todo:last-child{border:0}.todo .grow{font-size:14px}.hours{display:flex;align-items:flex-end;gap:3px;height:66px}.hours i{flex:1;background:#7fb2f0;border-radius:3px 3px 0 0}'+
 '.rules .keep{display:flex;align-items:center;gap:8px;font-weight:normal;margin:10px 0 0}.rules .keep input{width:20px;height:20px;margin:0;flex:none}.rules .ttls{display:flex;flex-wrap:wrap;gap:0 18px}.rules .ttls .keep{margin-top:4px}.trace .find{display:flex;gap:8px}.trace .find input{flex:1;min-width:0}.trace .find button{width:auto;padding:0 18px}.trace .find select{width:auto;flex:none}'+
 '.trace ol{list-style:none;margin:0;padding:0}.trace ol li{position:relative;padding:0 0 14px 26px;border-left:2px solid #d6e2f2;margin-left:8px}.trace ol li:last-child{border-color:transparent;padding-bottom:0}'+
 '.trace ol li:before{content:"";position:absolute;left:-8px;top:2px;width:14px;height:14px;border-radius:50%;background:#fff;border:3px solid #b9c8dc}.trace ol li.ok:before{border-color:#1a9a6c;background:#1a9a6c}.trace ol li.warn:before{border-color:#e08a1e;background:#e08a1e}'+
 '.trace ol b{display:block}.trace ol small{color:#5c6f86}.trace table{width:100%;border-collapse:collapse;font-size:13px}.trace th,.trace td{text-align:left;padding:7px 6px;border-bottom:1px solid #e6edf6;vertical-align:top}.trace th{color:#5c6f86;font-weight:normal;white-space:nowrap}'+
 '.trace .scroll{overflow-x:auto}.trace .good{color:#127a55;font-weight:bold}.trace .bad{color:#b3261e;font-weight:bold}.trace .muted{color:#8a99ad}.trace .hd{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}.trace .hd h3{margin:0}'+
 '@media(max-width:560px){.trace table.tstack thead{display:none}.trace table.tstack tr{display:block;border-bottom:1px solid #e6edf6;padding:6px 0}.trace table.tstack td{display:inline-block;border:0;padding:2px 8px 2px 0}.trace table.tstack td[data-h]:before{content:attr(data-h)"：";color:#8a99ad}}';
 document.head.appendChild(s)
}
function parseTrace(v){
 const s=String(v||'').trim(),pair=s.match(/^(?:空间\s*)?(\d+)\s*[\/·\s]\s*(?:TT)?(\d+)$/i),one=s.match(/^(?:TT)?(\d+)$/i);
 if(pair)return {sid:Number(pair[1]),id:Number(pair[2])};
 if(one)return {id:Number(one[1])};
 return null
}
async function loadTrace(q){
 traceError='';traceQuery=q.sid?q.sid+'/'+q.id:'TT'+q.id;
 try{traceData=await api('orderTrace',q)}catch(e){traceData=null;traceError=e.message}
 adminTab='查单';paintAdmin()
}
function traceView(){
 traceStyle();
 const searchBox='<div class="card"><label for="traceId">订单号</label><div class="find"><input id="traceId" inputmode="text" autocomplete="off" placeholder="如 TT1000004" value="'+esc(traceQuery)+'">'+btn('查','traceGo','btn')+'</div><p class="hint">全校抢单直接填单号。指定同伴的单填「空间号/单号」，如 3/12。也可以在「订单」里点一笔单。</p></div>';
 if(traceError)return '<div class="trace">'+searchBox+empty('没查到',esc(traceError))+'</div>';
 if(!traceData)return '<div class="trace">'+searchBox+empty('输入订单号','能看到这笔单从派单到放款的每一步、提醒送到了谁的手机、积分流水。')+'</div>';
 const t=traceData,s=t.steps,base=t.at&&s.publish;
 const stateName={wait:'待接单',taken:'进行中',sent:'待确认',review:'调解中',paid:'已放款',back:'已退回'}[t.state]||t.state;
 const head='<div class="card"><div class="hd"><div><h3>TT'+t.id+' · '+esc(t.cat)+' · '+t.n+' 积分</h3><small>'+(t.campus?'全校抢单':'指定同伴')+' · 空间 '+t.sid+'</small></div><span class="tag '+(['paid'].includes(t.state)?'paid':['review','wait'].includes(t.state)?'wait':'sent')+'">'+stateName+'</span></div>'+(t.state==='review'&&!readOnly()&&typeof Mediate!=='undefined'?btn('去处理这件争议','disputeGo:'+(t.campus?t.id:t.sid+'/'+t.id),'soft mini'):'')+
  '<p><b>'+esc(t.sender.nick)+'</b> 派单 → '+(t.runner?'<b>'+esc(t.runner.nick)+'</b> 接单':'<span class="muted">没人接</span>')+'</p>'+(t.pick?'<small>'+esc(t.pick)+' → '+esc(t.dest)+(t.byTime?' · '+esc(t.byTime)+' 前':'')+'</small>':'')+'</div>';
 const sum=t.alertSummary,endLabel=s.end?({pay:'确认放款给 '+(t.runner?.nick||'接单人'),release:'调解员判放款给 '+(t.runner?.nick||'接单人'),refund:'调解员判退回给 '+t.sender.nick,timeout:'到期没人接，退回给 '+t.sender.nick})[s.end.kind]||s.end.label:'';
 const li=(cls,h,p)=>'<li class="'+cls+'"><b>'+h+'</b><small>'+p+'</small></li>';
 const steps=[
  li('ok','派单 '+clock(s.publish),esc(t.sender.nick)+' 发出，冻结 '+t.n+' 积分'+(t.nearUntil?' · 附近优先到 '+clock(t.nearUntil):'')+' · 接单截止 '+clock(t.due)),
  li(sum.queued?(sum.received?'ok':'warn'):'warn','提醒 '+(sum.queued?'排队 '+sum.queued+' 台手机':'没有排队'),sum.queued?'已发出 '+sum.sent+' · 手机已收到 '+sum.received+' · 已点开 '+sum.opened+'（明细见下）':'当时没有开着新单提醒、能接这单的手机'),
  li(s.take?'ok':t.state==='back'&&!t.runner?'warn':'',s.take?'接单 '+clock(s.take):'接单',s.take?esc(t.runner?.nick||'')+' 接下 · 派单后 '+after(s.take,s.publish).slice(1):t.state==='back'?'到期没人接':'还没人接'),
  li(s.send?'ok':'',s.send?'送达 '+clock(s.send):'送达',s.send?esc(t.runner?.nick||'接单人')+' 点了送达':'—'),
  s.dispute?li('warn','争议 '+clock(s.dispute),'理由：'+esc(t.reason||'—')+(t.mediator?' · 调解员 '+esc(t.mediator.nick):' · 还没分到调解员')):'',
  li(s.end?'ok':'',s.end?'结束 '+clock(s.end.t):'结束',s.end?esc(endLabel):'还没结束')
 ].join('');
 const cell=(h,v)=>'<td data-h="'+h+'">'+v+'</td>';
 const alertRows=t.alerts.map(a=>'<tr>'+cell('谁','<b>'+esc(a.who)+'</b>')+cell('方式',esc(a.channel)+'<br><small class="muted">'+esc(a.kind)+'</small>')+cell('排队',clock(a.queued))+cell('发出',a.sent?clock(a.sent):'<span class="muted">—</span>')+cell('收到',a.received?clock(a.received):'<span class="muted">—</span>')+cell('点开',a.opened?clock(a.opened):a.openKnown?'<span class="muted">—</span>':'<span class="muted">不回报</span>')+cell('结果','<b class="'+(a.received?'good':a.state==='没发出'?'bad':'')+'">'+esc(a.state)+'</b>'+(a.why?'<br><small>'+esc(a.why)+'</small>':''))+'</tr>').join('');
 const alerts=section('提醒送达','<small>'+sum.queued+' 台</small>')+'<div class="card scroll">'+(t.alerts.length?'<table class="tstack"><thead><tr><th>谁</th><th>方式</th><th>排队</th><th>发出</th><th>收到</th><th>点开</th><th>结果</th></tr></thead><tbody>'+alertRows+'</tbody></table>':'<p>这单没有排队任何提醒：派单时没有开着新单提醒、又能接这单的手机。</p>')+
  '<p class="hint">已发出＝交给了手机的推送通道；手机已收到＝手机上的提醒程序回报收到；已点开＝本人点了提醒。安卓工具不回报点开。</p></div>';
 const ledgerRows=t.ledger.map(e=>'<tr>'+cell('时间',clock(e.t))+cell('动作','<b>'+esc(e.what)+'</b>')+cell('谁',esc(e.who))+(e.n?cell('积分',e.n):'<td></td>')+(e.from||e.to?cell('从 → 到',esc(e.from||'—')+' → '+esc(e.to||'—')):'<td></td>')+cell('记在','<small>空间 '+e.space+(e.note?' · '+esc(e.note):'')+'</small>')+'</tr>').join('');
 const ledger=section('积分流水','<span class="'+(t.check==='相符'?'good':'bad')+'">'+(t.check==='相符'?'账目相符':'需要复核')+'</span>')+'<div class="card scroll"><table class="tstack"><thead><tr><th>时间</th><th>动作</th><th>谁</th><th>积分</th><th>从 → 到</th><th>记在</th></tr></thead><tbody>'+ledgerRows+'</tbody></table>'+(t.notes.length?'<p class="bad">'+t.notes.map(esc).join('；')+'</p>':'')+'</div>';
 return '<div class="trace">'+searchBox+head+section('经过',btn('刷新','traceAgain','link'))+'<div class="card"><ol>'+steps+'</ol></div>'+alerts+ledger+'</div>'
}
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='traceId'){e.preventDefault();$('traceId').nextElementSibling?.click()}});
// 在「订单」列表点一笔单，直接查它的全链路。
document.addEventListener('click',e=>{
 const row=e.target.closest('.staff .record');if(!row||screen!=='admin'||e.target.closest('button'))return;
 const m=row.querySelector('b')?.textContent.match(/(?:空间|体验)\s*(\d+)\s*·\s*TT(\d+)/);if(!m)return;
 const id=Number(m[2]);loadTrace(id>1000000?{id}:{sid:Number(m[1]),id}).catch(()=>{})
});
