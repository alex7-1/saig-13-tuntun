function navigate(p){
 closeSheet();stopMic(false)
 if(manager()&&['report','finance','desk'].includes(p))return host.tab(({report:'订单',finance:'积分',desk:'总览'})[p])
 if(p==='detail')return host.order(sel)
 if(['wallet','profile','orders','cases'].includes(p))return host.go(({wallet:'ledger',profile:'me',orders:'orders',cases:'orders'})[p])
 if(p==='home'&&draft&&mode==='send')p='draft'
 prevPage=page;page=p;filter='all';render(true)
}
function switchMode(v){
 if(staff())throw Error('请用同学账号发单或接单。')
 mode=account.side||(v==='take'?'take':'send')
 store.put('mobile.'+space+'.'+me,mode)
 navigate('home')
}
function pointPanel(){
 pop('point','演练接单点','<p>没登记真实坐标时，按演练路线估算。选一个校园公共地点，15 分钟内优先收到附近订单。同伴能看到估算距离。可随时关闭。</p><form id="pointForm">'+select('place','选择公共地点',[['','不报位置'],...sites],currentPoint)+'<button class="primary wide">确认设置</button></form>')
}
function publicPanel(id){
 if(account.group)throw Error('现场组仅限同组互助。')
 const d=draft,create=!id,o=offers.find(x=>x.id===id)
 if(create&&missing(d))throw Error(missing(d))
 if(!create&&(!o||o.due<=now()))throw Error('订单已过期，请刷新')
 const q=create?{type:'publish',consent:true,title:d.item,cat:meal(d)?'带餐':Hub.group(d.item),value:d.fee,ttl:Number(d.ttl||300),time:d.time,byTime:when(d),pick:d.from,dest:d.to}:{type:'grab',id,consent:true}
 if(create&&pin?.name===d.from){asFix(pin);q.here=true}
 const title=create?'确认派单':'确认抢单',job=create?q:o
 const checks=[(create?'冻结 '+q.value:'同意报酬 '+point(o.n))+' 虚拟积分',create?'同意全校查看类别、取送点和时间':'已核对取送点和时间','同意当面交接']
 pop(q.type,title,'<div class="ticket">'+top(esc(create?q.title:o.cat),tag('全校抢单'))+route(job.pick,job.dest)+'<p>'+esc(job.byTime)+' 前送达</p>'+(create?'<p class="acceptWindow">接单时限 <b>'+period(q.ttl)+'</b></p>':'')+'</div><div class="checks">'+checks.map(z=>'<label><input type="checkbox" name="ok">'+esc(z)+'</label>').join('')+'</div><p>'+(create?((q.here||mapped&&loadedFor===q.pick)?'按取件定位派单。':'系统派送到接单大厅。')+'超时无人接单，积分原路退回。':'先确认先得，用户确认后积分到账。')+'</p>'+btn('confirmAuth',title,'primary wide','id="confirmAuth" disabled'))
 authorization={kind:q.type,q,rev:data.rev,epoch:stamp,until:Date.now()+120000}
}
function authPanel(kind){
 if(kind==='new'&&draft?.auto)return publicPanel()
 if(kind==='new'&&meal(draft))return askPeers()
 const create=kind==='new',o=create?null:data.orders[sel],b=create?(peers().includes(peer)?peer:members()[0]):o.a
 if(create&&missing(draft))throw Error(missing(draft))
 if(!b||!names[b])throw Error('同伴还没有加入。')
 const item=create?draft.item:o.title,value=create?draft.fee:point(o.n),desc=create?routeText(draft):o.desc||'请先和对方商量交接。'
 const q=create?{type:'new',b,cat:Hub.group(item),title:item,desc,value,ttl:Number(draft.ttl||300)}:{type:'take',id:o.id}
 pop(kind,create?'确认派单':'确认接单','<div class="ticket"><h3>'+esc(item)+'</h3><p>'+esc(desc)+'</p><p>'+(create?'邀请 ':'来自 ')+esc(names[b])+(create?' · '+badge(b):'')+'</p></div><div class="checks">'+
 [(create?'冻结 ':'同意报酬 ')+value+' 虚拟积分','同意本单共享取送点','同意与'+names[b]+'当面交接'].map(s=>'<label><input type="checkbox" name="ok">'+esc(s)+'</label>').join('')+'</div>'+
 (create?'<p>无人接单，'+period(q.ttl)+'后自动退回。</p>':'')+
 btn('confirmAuth',create?'确认派单':'确认接单','primary wide','id="confirmAuth" disabled'))
 authorization={kind,q,rev:data.rev,epoch:stamp,until:Date.now()+120000}
}
function detailsForm(){
 if(!$('details'))return
 const f=Object.fromEntries(new FormData($('details')))
 Object.assign(draft,f);response='';hints=null
 $('prompt').textContent=missing(draft)||(draft.auto?'核对取送点和积分后，我来帮你派单。':meal(draft)?'先问问谁能带饭。':'核对取送点和积分，再选一位同伴。')
 $('when').textContent=draft.time?when(draft)+' 前':'按北京时间'
 $('approve').disabled=!!missing(draft)
 $('approve').innerHTML=(meal(draft)&&!draft.auto?'问问同伴':'核对派单')+arrow
}
async function updatePeers(){
 if(!draft||draft.direction)return
 await availability()
 await refreshCircle().catch(()=>{})
 if($('details')&&!modal&&!busy&&!document.activeElement?.matches('input,textarea'))render()
}
// 语音状态：追问时可点的选项、上一次语音的结果（填好了 / 没听清）。
let hints=null,voiceNote=null
function clockNow(){const t=fmt(now()).slice(-5);return Number(t.slice(0,2))*60+Number(t.slice(3,5))}
const slotName={item:'物品',from:'取件点',to:'送达点',time:'送达时间',fee:'积分'}
// 改口、短回答和点选项都走这里：只改这几格，不发单、不冻结积分。
function fillDraft(patch,said='好，'){
 if(!draft)return
 Object.assign(draft,patch);hints=null;draft.direction=false
 if(patch.from){pin=null;peer='';team={};loadedFor=''}
 const done=Object.entries(patch).map(([k,v])=>slotName[k]+' '+(k==='time'?v+' 前':k==='fee'?v+' 积分':v)).join('，')
 const next=missing(draft)
 response=said+done+'。'+(next||'齐了，请核对后点「核对派单」。')
 render();updatePeers().catch(()=>{})
}
function newDraft(d,q='',msg='',chips=null){
 pin=null;hints=chips
 d.auto=account.side?true:/指定同伴|指定给/.test(q)?false:/自动派单|全校抢单|公开抢单|全校派单/.test(q)?true:(draft?.auto??true)
 if(account?.group)d.auto=false
 draft=d;question=q;text='';response=msg;peer='';draft.ttl=draft.ttl||300
 mode='send';page='draft';render(true)
}
async function speak(raw,example=false,fromVoice=false){
 if(record||voiceBusy){notify('请先结束语音输入。');return}
 if(!fromVoice)voiceNote=null
 // 先把口语整理成标准说法：中文数字、十二块、今晚七点、同音地名。
 const said=raw.trim(),tidy=Speech.tidy(said.replace(/级分/g,'积分'))
 let v=tidy.text
 if(!v){notify('告诉我想办什么。');return}
 const warn=Hub.guardText(v)
 if(warn){text='';if($('words'))$('words').value='';throw Error(warn)}
 detailsForm()
 const clean=v.replace(/[\s。，！!?？]/g,'')
 if(draft&&/^(请|麻烦|帮我|直接|改成|换成|就|给我|豚豚|让)*(自动派单|全校抢单|公开抢单|全校派单|指定同伴)$/.test(clean)){
  if(account.group&&!clean.endsWith('指定同伴'))throw Error('现场组仅限同组互助。')
  draft.auto=!!account.side||!clean.endsWith('指定同伴');text='';response='';render()
  document.querySelector('.pick')?.scrollIntoView({block:'center'});return
 }
 if(draft&&!missing(draft)&&/^(请|麻烦|帮我|直接|确认|现在|就|给我|替我|豚豚)*(下单|派单|发单|帮我下单|帮我派单)$/.test(clean)){
  text='';if($('words'))$('words').value='';return authPanel('new')
 }
 if(draft&&/^(换一位|换个人|换人|帮我换人|换一个|换个同学)$/.test(clean)){
  if(peers().length<2)throw Error('当前只有一位同伴，可先邀请其他同学。')
  const list=members();peer=list[(Math.max(0,list.indexOf(peer))+1)%list.length];text='';response='已换成'+names[peer]+'，请重新确认。';render();return
 }
 if(draft&&/最近/.test(clean)&&clean.length<10){peer='';await availability();text='';response='';render();document.querySelector('.pick')?.scrollIntoView({block:'center'});return}
 // 改口（“不对，是南门”）和追问时的短回答（“十二”“七点前”），只改那一格。
 if(draft&&!example){
  const fix=Speech.fix(v,draft,clockNow())
  if(fix?.patch||fix?.ask){
   text='';if($('words'))$('words').value=''
   if(fix.patch)return fillDraft(fix.patch,fix.revised?'改好了：':'好，')
   response=fix.ask.text;hints=fix.ask.chips;render();return
  }
  if(fix?.text)v=fix.text
 }
 if(!example&&$('sendText'))$('sendText').textContent='正在整理'
 let f=null
 if(!example&&!meal(draft)&&!meal({item:v})&&!account.group&&!account.side&&(account.primary||account.rooms?.[0]?.id)===space&&!/查账|谁接|查单|取消|余额/.test(v)){
  try{f=(await request('extract',{sid:space,text:v,need:'cat',category:draft&&Hub.group(draft.item)||''})).fields}catch(e){if(!account)throw e}
 }
 const result=Hub.understand(v,{item:f?.title||f?.goods||'',from:f?.pick||'',to:f?.dest||''},draft)
 if(result.warn){render();throw Error(result.warn)}
 text=''
 if(result.action){
  if(fromVoice&&result.action==='cancel'){text=v;render();notify('请手动确认取消操作。');return}
  if(result.action==='wallet')navigate('wallet')
  else if(result.action==='offer')switchMode('take')
  else if(result.action==='auth')navigate('profile')
  else if(result.action==='cancel'&&circle?.own)return withdraw(circle.own.ref)
  else if(result.action==='cancel'&&draft)popConfirm('discard','放弃草稿？','<p>尚未派单，不会扣积分。</p>','clear','放弃草稿')
  else {navigate('orders');if(result.action==='cancel')notify('已发的邀请在无人接单到期后自动退回。')}
  return
 }
 const d=result.draft
 if(circle?.own&&meal(d)){navigate('home');throw Error('先处理当前的带饭邀请。')}
 if(meal(draft)&&genericMeal(draft.item)&&!dishes.some(x=>v.includes(x.item))&&(!d.item||genericMeal(d.item)||d.item===draft.item)){
   const dish=Hub.freeDish(v)||clean.replace(/^(我想吃|想吃|我想要|我要|给我|来|就吃|吃)(一?份|一?碗)?/,'')
   if(/^[\p{Script=Han}]{2,12}$/u.test(dish)&&!/(分钟|小时|送|取|带|积分|食堂|楼|改|前|后|点|馆|门|时候|什么|怎么|派单|下单|同学|帮忙)/.test(dish))d.item=dish
 }
 if(meal(d))d.meal=true
 if(fromVoice&&/(?:积分|级分)/.test(v)&&!/[零一二两三四五六七八九十百0-9]\s*(?:个)?(?:虚拟)?积分/.test(v))d.fee=''
 if(d.item==='书'&&/《.+》/.test(v))d.item=v.match(/《.+?》/)[0]
 // 补算时间；地图上没有的地点不乱填，给最像的几个已有地点；“十二块”提示是虚拟积分。
 const {msg,chips}=Speech.settle(d,v,clockNow(),tidy.virtual)
 const anyFrom=d.anyFrom&&!msg;delete d.anyFrom
 newDraft(d,said,msg,chips)
 // 说了“随便从哪带”：告诉他先填了哪家，接着问下一项，不再问从哪里取。
 if(anyFrom){response='好，先从'+draft.from+'带，想换可以改。'+(missing(draft)||'');render()}
 // 对话可立即继续，附近同伴和信用在后台更新。
 updatePeers().catch(()=>{})
}
async function commit(q){
 const acting=me,room=space
 const id=await action(q)
 pin=null
 if(acting!==me||space!==room)return
 closeSheet()
 if(q.type==='new'||q.type==='publish'){
  draft=null;question='';response='';text='';peer='';sel=id;prevPage='home';page='detail'
  notify('已派单，积分已冻结。')
 }else if(q.type==='grab'){
  sel=id;prevPage='home';page='detail';notify('抢单成功，请按约定交接。')
 }else if(q.type==='take'){
  sel=q.id;page='detail';notify('已接单。')
 }else if(q.type==='limits')notify('限额已保存。')
 else notify('已同步。')
 if(staff())await board().catch(()=>{online=false})
 else await refreshCircle().catch(()=>{online=false})
 render(true)
}
const recipient=o=>o.campus?(o.wr?'空间 '+o.wsid+' · '+o.wr.toUpperCase():o.state==='wait'?'待抢单':'无人接单'):o.b.toUpperCase()
function exportList(){
 if(!manager()||!panel)return
 const csv=[['空间','单号','发单席位','接单席位','派单方式','类型','虚拟积分','状态','发单时间','最后更新'].join(',')]
 for(const r of panel.batch){
  if(!roomVisible(r))continue
  for(const o of r.orders)if(onBoard(o))csv.push([r.id,sn(o),o.a,recipient(o),o.campus?'全校抢单':'指定同伴',o.cat,point(o.n),status[o.state],fmt(o.at),fmt(o.last)].join(','))
 }
 const url=URL.createObjectURL(new Blob(['\ufeff'+csv.join('\r\n')],{type:'text/csv;charset=utf-8'}))
 const link=document.createElement('a');link.download='互助单核对-'+day(now())+'.csv';link.href=url;link.click()
 setTimeout(()=>URL.revokeObjectURL(url),1500)
}
function actionDialog(k){
 const o=data.orders[sel],n=point(o.n)
 const options={send:['标记送达','已交给发单人？对方确认后才能收到积分。','已送达'],pay:['确认收到','已收到“'+o.title+'”？确认后将向'+names[o.b]+'放款 '+n+' 积分。','收到并放款'],dispute:['申请调解','积分将继续冻结，等待人工处理。','提交调解'],refund:['调解退回','退回 '+n+' 积分给发单人。','确认退回'],release:['调解放款','将 '+n+' 积分付给接单人。','确认放款'],message:['订单留言','只交流这单的事，别发个人信息和取件码。','发送留言']}
 const [title,hint,submit]=options[k]
 const need=['message','dispute','refund','release'].includes(k)
 pop(k,title,'<p>'+esc(hint)+'</p><form id="perform">'+(need?field('text',k==='message'?'内容':k==='dispute'?'问题说明':'调解依据','','请填写','required maxlength="90"'):'')+'<button class="primary wide">'+submit+'</button></form>')
}
async function act(x){
 const device=x.split(':');if(['gps','locate','alerts','android','androidPair','androidCopy','androidTest','androidDrop','androidRemove','webAlerts','pushOn','pushOff','pushTest','sites','markSite','eraseSite','siteSave','siteErase','pinHere','fixHere','fixMap','unpin'].includes(device[0])&&!account?.group)return phoneAction(...device)
 const [k,a]=x.split(':')
 switch(k){
 case 'close':closeSheet();render();return
 case 'retry':return start()
 case 'refresh':return sync(true)
 case 'invite':return host.invite()
 case 'join':case 'spaces':return host.command(k)
 // 派单页“换账号”：退出后回到派单页重新登录，登好直接看「我发的单」（H1219-06）。
 case 'relogin':
  await request('logout');stopMic(false)
  history.replaceState(null,'',location.pathname+location.search+'#send');location.reload();return
 case 'simple':return host.manual()
 case 'voicePlan':return host.voice()
 case 'signup':loginCreate=!loginCreate;render();return
 case 'switch':switchMode(a);return
 case 'home':case 'profile':case 'orders':case 'wallet':case 'desk':case 'report':case 'cases':case 'finance':navigate(k);return
 case 'order':sel=+a;navigate('detail');return
 case 'blank':case 'redo':newDraft(Hub.fresh());return
 case 'clear':pin=null;draft=null;text='';question='';response='';navigate('home');return
 case 'discard':if(!draft?.item){return act('clear')}popConfirm('discard','放弃这份草稿？','<p>还没有派单，积分没有冻结。</p>','clear','放弃草稿');return
 case 'guide':{
  if(a==='2')return navigate('orders')
  const target=a==='1'?'take':'send'
  if(account.side&&account.side!==target){location.assign(original+'?side='+target);return}
  if(mode!==target||host.screen()!=='home')switchMode(target)
  if(target==='send'){
   const field=$('words')
   if(field){field.focus({preventScroll:true});field.scrollIntoView({block:'center'})}
  }else host.sync().catch(()=>notify('刷新失败，请重试。'))
  return
 }
 case 'mic':if(record)return stopMic(true);return startMic()
 case 'micCancel':stopMic(false);render();return
 case 'micSettings':return SpeechInput.choose(()=>render(),true)
 case 'example':{
  const d=Hub.fresh()
  const cat=examples[+a]?.[0];
  if(cat==='借还书'){d.item='书';d.from='图书馆'}
  else if(cat==='取快递'){d.item='快递';d.from='南门驿站'}
  else if(cat==='打印'){d.item='打印材料';d.from='打印店'}
  else if(cat==='带餐'){d.item='饭';d.meal=true}
  else return speak(examples[+a][2],true)
  newDraft(d);updatePeers().catch(()=>{});return
 }
 case 'dir':
  if(a==='offer'){draft=null;switchMode('take');return}
  draft[a]='图书馆';draft.direction=false;response='';await availability();render();return
 case 'fill':{
  // 点追问下的选项：fill:格子:值。值里可能有冒号（时间）。
  const [slot,...rest]=x.slice(5).split(':')
  if(!draft||!slotName[slot])return
  detailsForm();return fillDraft({[slot]:rest.join(':')})
 }
 case 'typeInstead':{
  voiceNote=null;render()
  const box=$('words')
  if(box){box.placeholder='打字，或点键盘上的话筒说';box.focus({preventScroll:true});box.scrollIntoView({block:'center'})}
  return
 }
 case 'plus30':detailsForm();draft.time=fmt(now()+1800000).slice(-5);render();updatePeers().catch(()=>{});return
 case 'dish':{
  const d=dishes[+a]
  detailsForm();draft.item=d.item;draft.from=d.from;draft.meal=true
  render();updatePeers().catch(()=>{});return
 }
 case 'prefs':settingsPanel();return
 case 'credit':creditPanel();return
 case 'withdraw':return withdraw(a)
 case 'willing':case 'decline':
  await youthCall('answer',{ref:a,answer:k==='willing'?'yes':'no'})
  await refreshCircle();render();return
 case 'choose':inviteAuth(a);return
 case 'rate':
  popConfirm('rate','给出 '+a+' 星？','<p>提交后不能修改。</p>','vote:'+a,'确认评价');return
 case 'vote':{
  const o=data.orders[sel]
  await youthCall('rate',{oid:o.id,at:o.at,value:+a})
  closeSheet();await refreshCircle();render();notify('评价已保存。');return
 }
 case 'select':detailsForm();peer=a;render();return
 case 'dispatch':detailsForm();draft.auto=!account.group&&(!!account.side||a==='auto');if(draft.auto&&Number(draft.ttl)===10)draft.ttl=60;render();return
 case 'feed':feedFilter=a;render();return
 case 'deskMode':deskMode=a;render();return
 case 'grab':publicPanel(+a);return
 case 'approve':detailsForm();return authPanel('new')
 case 'take':authPanel('take');return
 case 'confirmAuth':{
  const grant=authorization
  if(!grant||grant.epoch!==stamp||Date.now()>=grant.until||$('sheet').querySelectorAll('input[name=ok]:checked').length!==3)throw Error('请重新确认。')
  if(grant.rev!==data.rev){closeSheet();render();throw Error('订单有更新，请重新核对。')}
  if(grant.q?.here){
   if(!pin||pin.name!==grant.q.pick||Date.now()-pin.at>60000){closeSheet();pin=null;render();throw Error('取件定位过期，请重新获取。')}
   return commit({...grant.q,fix:asFix(pin)})
  }
  return grant.kind==='book'?booked(grant):commit(grant.q)
 }
 case 'sort':sort=a;render();return
 case 'filter':filter=a;render();return
 case 'deskFilter':filterDesk=a;render();return
 // 总览里点「待接单」「执行中」「待调解」：管理员去订单明细按这类筛好，待调解直接打开争议调解（H1219-16）。
 case 'deskJump':
  if(a==='review'&&manager()&&host.dispute)return host.dispute('todo')
  if(manager()){filterDesk=a;deskMode='';return navigate('report')}
  return navigate(a==='review'?'cases':'orders')
 case 'export':return exportList()
 case 'point':pointPanel();return
 case 'pay':case 'send':case 'dispute':case 'refund':case 'release':case 'message':actionDialog(k);return
 case 'limits':pop('limits','积分上限','<form id="limits">'+field('cap','单笔上限',point(balance().cap),'','inputmode="decimal" required')+field('daily','每日上限',point(balance().daily),'','inputmode="decimal" required')+'<button class="primary wide">保存</button></form>');return
 case 'rooms':{
  const r=await request('who')
  if(!r.account){forget();navigate('login');return}
  account=r.account
  pop('rooms','我的空间','<div class="links">'+account.rooms.map(z=>line('people','空间 '+z.id+' · '+esc(z.owner),z.id===space?'当前':z.role==='m'?'调解员':'成员','room:'+z.id)).join('')+'</div>');return
 }
 case 'room':await enter(account,+a,mode);return
 case 'invite':{
  const available=['b','c','d'].filter(v=>!names[v])
  if(!available.length)throw Error('当前空间席位已满。')
  pop('invite','邀请同伴','<form id="invite">'+select('role','选择身份',available.map(k=>[k,k==='m'?'调解员':'同学 · 席位 '+k.toUpperCase()]),available[0])+'<button class="primary wide">生成邀请码</button></form>');return
 }
 case 'join':pop('join','加入空间','<form id="join">'+field('code','邀请码','','输入同伴给的 8 位码','required maxlength="8" autocomplete="off"')+'<button class="primary wide">确认加入</button></form>');return
 case 'logout':popConfirm('logout','退出当前账号？','<p>此浏览器的 13 号原页面也会退出。</p>','out','确认退出');return
 case 'out':await request('logout');forget();loginCreate=false;store.put('mode','');store.put('room','');navigate('login');return
 }
}
async function submit(form){
 const f=Object.fromEntries(new FormData(form))
 switch(form.id){
 case 'login':{
  const r=await request(loginCreate?'register':'login',f);form.reset();loginCreate=false
  await enter(r.account,r.account.primary||store.get('room'));return
 }
 case 'ask':return speak($('words').value)
 case 'prefs':return savePrefs(form,f)
 case 'details':detailsForm();return
 case 'pointForm':await availability(f.place);closeSheet();render();notify(f.place?'已开启，15 分钟后自动关闭。':'已关闭位置。');return
 case 'perform':{
  if(f.text&&Hub.guardText(f.text))throw Error('请只填写与本单有关的情况，不要写隐私信息。')
  return commit({type:modal,id:sel,...f})
 }
 case 'limits':return commit({type:'limits',...f})
 case 'invite':{
  const r=await request('invite',{sid:space,actor:me,role:f.role});apply(r)
  pop('code','一次性邀请码','<p>对方在「我的」里点「加入空间」。五分钟内有效。</p><div id="joinCode">'+esc(r.code)+'</div>');return
 }
 case 'join':{
  const r=await request('join',f);await enter(r.account,r.sid,mode);notify('已进入同一空间。');return
 }
 }
}
async function runJob(fn){
 if(busy||voiceBusy)return
 busy=true;busyState()
 try{await fn()}catch(err){
  const message=/^[\u4e00-\u9fa5]/.test(err.message)?err.message:'操作未完成，请刷新后重试。'
  if($('err')&&page==='login')$('err').textContent=message
  else {
   if(authorization&&/账本|无效|处理|有更新|过期|刷新|接单时限|重试/.test(message))closeSheet()
   notify(message)
  }
  if(/刷新|账本|时限|结清|更新|已处理|重试/.test(message))setTimeout(()=>sync(true),50)
 }finally{
  busy=false;busyState()
  if($('sendText'))$('sendText').innerHTML='发送 '+arrow
 }
}
function startMic(){
 if(record||voiceBusy)return
 voiceNote=null
 SpeechInput.choose(engine=>{
  if(record||!$('words')||!account)return
  const epoch=stamp,previous=$('words').value
  let h
  try{h=SpeechInput.start(engine,()=>{if(record===h)render()})}
  catch(e){voiceNote={kind:'fail',text:e.message||'这个浏览器不能录音，请直接打字。',code:e.code||'unsupported'};render();return}
  record=h;render()
  h.done.then(result=>{
   if(record!==h||stamp!==epoch)return
   record=null
   if(host.screen()!=='home'||!account)return
   // 取消、切后台：什么都不提交，也不提示。
   if(!result){render();return}
   if(result.error){voiceNote={kind:'fail',text:result.error,code:result.code||''};render();return}
   if(previous.length+result.text.length>120){voiceNote={kind:'fail',text:'这段话太长了，请分两句说。',code:'long'};render();return}
   text=previous+result.text
   render()
   if(document.hidden||modal)return
   runJob(async()=>{
    await speak(text,false,true)
    const left=draft?['item','from','to','time','fee'].filter(k=>!(k==='item'?draft.item:k==='time'?Campus.clock(draft.time):k==='fee'?Number(draft.fee)>0:Hub.site(draft[k]))).length:5
    const t=result.timing||{},drafted=window.performance?.now?.()??Date.now()
    // 说完到草稿显示的耗时。只报数字和缺几项，不报文字。录音模块没给时间点时不记。
    window.ttVoiceTiming=Number.isFinite(t.end)?{engine:result.engine,fallback:!!result.fallback,asr:Math.round(t.heard-t.end),total:Math.round(drafted-t.end),missing:left}:null
    voiceNote={kind:'done',at:Date.now()}
    if(draft)render()
    if(result.ref&&window.ttVoiceTiming)request('voiceLog',{ref:result.ref,total:window.ttVoiceTiming.total,missing:left}).catch(()=>{})
    if(result.fallback)notify('腾讯云暂不可用，已用本站识别。')
   })
  })
 })
}
function stopMic(send){
 if(!record)return
 if(send){record.stop();return}
 const h=record;record=null;h.cancel()
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-a]')
 if(!b||b.disabled)return
 if(b.dataset.a==='refresh'){sync(true);return}
 runJob(()=>act(b.dataset.a))
})
document.addEventListener('submit',e=>{e.preventDefault();runJob(()=>submit(e.target))})
document.addEventListener('keydown',e=>{if(e.target.id==='words'&&e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('ask').requestSubmit()}})
document.addEventListener('input',e=>{
 if(e.target.id==='words')text=e.target.value
 if(e.target.name==='ok')$('confirmAuth').disabled=$('sheet').querySelectorAll('input[name=ok]:checked').length!==3
 if(e.target.closest('#details'))detailsForm()
})
document.addEventListener('change',e=>{
 if(e.target.id==='f-askOnly'&&draft){detailsForm();draft.only=e.target.value;render();return}
 if(e.target.id==='f-adminRoom'){adminRoom=+e.target.value;render()}
 if(e.target.closest('#details')){
  detailsForm()
  if(e.target.name==='from'){pin=null;peer='';team={};loadedFor=''}
  if(['from','item','fee','to','time'].includes(e.target.name))updatePeers()
 }
})
$('sheet').addEventListener('cancel',e=>{e.preventDefault();if(!busy){closeSheet();render()}})
window.addEventListener('pagehide',()=>{if(record){stopMic(false);if(account&&host.screen()==='home')render()}})
document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync(true);else if(record){stopMic(false);render()}})
window.addEventListener('pageshow',e=>{if(e.persisted)sync(true)})
setInterval(()=>sync(),2200)
setInterval(()=>{
 for(const e of document.querySelectorAll('[data-until]'))e.textContent=countdown(+e.dataset.until)+' 后退回'
 for(const e of document.querySelectorAll('[data-priority]'))if(+e.dataset.priority<=now()){e.removeAttribute('data-priority');e.innerHTML=tag('全校抢单')}
 for(const e of document.querySelectorAll('[data-expand]'))if(+e.dataset.expand<=now()){e.removeAttribute('data-expand');e.textContent='全校可抢'}
 if(authorization&&authorization.until<Date.now()&&!busy){closeSheet();notify('本次授权已过期，请重新核对。')}
},1000)
start()

