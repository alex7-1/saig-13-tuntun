'use strict';
let adminData=null,adminTab='反馈',adminBusy=false,adminStamp=0,notes=[],adminSearch='';
const areas=['青年卡','派单','语音','接单','账本','消息','客服','调解','登录','我的','其他'];
const adminUser=id=>adminData.members.find(x=>x.id===Number(id));
const condition=t=>'<span class="tag '+(t.status==='待处理'?'wait':t.status==='处理中'?'sent':'paid')+'">'+esc(t.status)+'</span>';
function ticketCard(t,isAdmin){
 return '<div class="card ticket"><div class="bt"><b>'+(t.unread&&!isAdmin?'新回复 · ':'')+esc(t.area)+' · '+esc(t.kind)+'</b>'+condition(t)+'</div><p>'+esc(t.description)+'</p><small>'+(isAdmin?esc(t.nick)+' · ':'')+'反馈单 '+t.id+' · '+time(t.at)+'</small>'+(t.reply?'<div class="box"><b>管理员回复</b><p>'+esc(t.reply)+'</p><small>'+time(t.changed)+'</small></div>':'')+(isAdmin?btn(t.reply?'跟进':'回复','reply:'+t.id,'soft mini'):t.unread?btn('已读','read:'+t.id,'link'):'')+'</div>'
}
async function myFeedback(){
 const r=await api('tickets');notes=r.tickets;account.unread=r.unread;setPage('feedback')
}
function feedback(){
 return title('问题反馈','me')+'<div class="card">'+form('feedback','<div class="two"><div><label for="area">遇到问题</label><select name="area" id="area">'+areas.map(a=>'<option>'+a+'</option>').join('')+'</select></div><div><label for="kind">类型</label><select id="kind" name="kind"><option>功能问题</option><option>建议</option></select></div></div><label for="desc">具体情况</label><textarea required maxlength="300" id="desc" name="text" rows="3" placeholder="做了什么？遇到了什么问题？"></textarea><p class="hint">只交给本系统管理员。不要填密码、取件码或个人信息。</p>','提交反馈')+'</div>'+section('我的反馈',btn('刷新','reloadFeedback','link'))+(notes.length?notes.map(t=>ticketCard(t,false)).join(''):empty('暂无反馈','提交后可在这里查看管理员回复。'))
}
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
  if(!reload){model=null;demo=false;screen='admin';document.body.dataset.page='admin';storage.set('mode','online');adminTab='总览';adminSearch='';if(sheet.open)sheet.close()}
  const old=adminData;adminData=result;adminStamp=Date.now();
  if(!reload||(!sheet.open&&!document.activeElement?.matches('input,select,textarea')&&(['总览','订单','积分'].includes(adminTab)||JSON.stringify(old)!==JSON.stringify(result))))paintAdmin(reload)
 }finally{adminBusy=false}
}
function paintAdmin(keep=false){
 const t=adminData,openCount=t.feedback.filter(k=>['待处理','处理中'].includes(k.status)).length;
 const titleTop='<div class="top">'+cityTitle()+btn(ic('logout',17)+'退出','logout','link')+'</div>';
 const summary='<section class="staffHero"><div class="bt"><h1>管理工作台</h1>'+btn('刷新','adminRefresh','lineBtn')+'</div><div class="staffNumbers">'+[['待跟进',openCount],['账号',t.members.length],['已停用',t.members.filter(x=>x.stopped).length]].map(([h,n])=>'<div><small>'+h+'</small><strong>'+n+'</strong></div>').join('')+'</div></section>';
 const reports=reportTabs()
 const tabs='<div class="tabs staffTabs">'+[...reports.list,'反馈','账号','模型','记录'].map(k=>btn(k,'tab:'+k,k===adminTab?'active':'')).join('')+'</div>';
 let body=reports.body;
 if(adminTab==='反馈')body=section('问题反馈','<small>仅限本系统</small>')+(t.feedback.length?[...t.feedback].sort((a,b)=>Number(['待处理','处理中'].includes(b.status))-Number(['待处理','处理中'].includes(a.status))).map(k=>ticketCard(k,true)).join(''):empty('暂无待办','用户反馈和页面自动报错会出现在这里。'));
 if(adminTab==='账号')body=section('账号管理',btn('新增账号','addUser','soft mini'))+'<input id="finduser" value="'+esc(adminSearch)+'" placeholder="搜索虚拟昵称或编号"><div id="userbox">'+membersList()+'</div>';
 if(adminTab==='模型'){
  const k=t.model;body=section('语音派单')+'<div class="card"><div class="bt"><h3>GPT-6 Luna</h3><span class="tag">'+(!k.on?'已停用':k.failed?'本地接替':k.online?'已连接':'等待连接')+'</span></div><p>仅为配对账号提取派单信息。关闭模型或连接中断时，改由本地规则引导。</p><div class="box">本次服务启动后已完成 '+k.completed+' 次提取。每账号每天最多 180 次。语音在服务器本地转成文字。</div>'+btn(k.on?'停用模型':'启用模型','modelToggle',k.on?'outline full':'btn full')+'</div>'+section('管理员')+menu('修改密码','password','lock')
 }
 if(adminTab==='记录')body=section('操作记录')+(t.audit.length?'<div class="card">'+t.audit.map(k=>'<div class="line"><b>'+esc(k.kind)+(k.target?' · '+k.target:'')+'</b><small>'+time(k.at)+'</small></div>').join('')+'</div>':empty('还没有操作','账号调整、反馈处理都会记录。'));
 const pos=scrollY;root.innerHTML='<main class="wrapbox staff">'+titleTop+summary+tabs+body+'<div class="sandboxlabel">13 号 · 独立管理　仅限授权人使用</div></main>';window.scrollTo(0,keep?pos:0)
}
function membersList(){
 const arr=adminData.members.filter(x=>x.nick.includes(adminSearch)||String(x.id).includes(adminSearch));
 return '<div class="card list spacer">'+arr.map(x=>btn('<span class="grow"><b>'+esc(x.nick)+'</b>　<small>编号 '+x.id+' · '+(({a:'派单方',b:'接单方',m:'调解员'})[x.main]||'普通成员')+'</small></span><span class="tag '+(x.stopped?'wait':'paid')+'">'+(x.stopped?'已停用':x.devices+' 台登录')+'</span>'+ic('right',16),'member:'+x.id,'menu')).join('')+'</div>'
}
function memberSheet(id){
 const u=adminUser(id);show(esc(u.nick),' <p>账号编号 '+u.id+' · 当前登录设备 '+u.devices+' 台</p>'+menu(u.stopped?'启用':'停用','manage:'+id+':'+(u.stopped?'启用':'停用'),'lock')+menu('退出设备','manage:'+id+':退出设备','logout')+menu('重置密码','manage:'+id+':重置密码','switch')+'<p class="hint">停用、退出设备或重置密码会使此人的所有登录和扫码凭证失效，保留历史订单。</p>')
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
 case 'feedback':case 'reloadFeedback':await myFeedback();break;
 case 'read':{const r=await api('readReply',{id:Number(v)});notes=r.tickets;account.unread=r.unread;paint(true);break}
 case 'adminRefresh':await getAdmin(true);paintAdmin(true);toast('已刷新');break;
 case 'tab':adminTab=v;paintAdmin();break;
 case 'member':memberSheet(v);break;
 case 'manage':show('确认'+t,'<p>对「'+esc(adminUser(v).nick)+'」执行'+t+'？</p><div class="box gold">'+(t==='启用'?'恢复账号登录。':'所有登录设备及未使用的扫码凭证将失效。')+'</div>'+btn('确认'+t,'apply:'+v+':'+t,'btn full')+btn('取消','close','link full'));break;
 case 'apply':await updateDesk('manage',{target:Number(v),kind:t});break;
 case 'addUser':show('新增账号',form('createAccount',field('虚拟昵称','nick','required maxlength="10" placeholder="填写昵称"')+'<p>生成普通账号，登录后可使用邀请码加入空间。</p>','创建账号'));break;
 case 'modelToggle':await updateDesk('modelToggle',{on:!adminData.model.on});break;
 case 'reply':{const f=adminData.feedback.find(x=>x.id===Number(v));show('处理反馈',form('ticketReply','<p>'+esc(f.description)+'</p><input type="hidden" name="id" value="'+f.id+'"><label>状态</label><select name="status"><option>已回复</option><option>处理中</option><option>已解决</option></select><label>处理说明</label><textarea name="text" required maxlength="300" rows="3" placeholder="填写回复，用户将在反馈页收到">'+esc(f.reply)+'</textarea>','保存回复'));break}
 }
}
document.addEventListener('input',e=>{if(e.target.id==='finduser'){adminSearch=e.target.value.trim();$('userbox').innerHTML=membersList()}});
sheet.addEventListener('close',()=>{if(!sheet.open&&$('freshSecret'))sheet.innerHTML=''});
setInterval(()=>{if(screen==='admin'&&account?.operator&&!locked&&!sheet.open&&!document.hidden&&Date.now()-adminStamp>5500)getAdmin(true).catch(()=>{})},3000);
