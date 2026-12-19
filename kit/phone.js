let gps={until:0},mapped=false,pin=null,geoBusy=false,nextFix=0,geoTicket=0
// 在微信小程序的 web-view 里：网页推送和安卓安装包都用不了（审核也不允许下载安装包），整组藏起来。
const inMini=(()=>{try{if(/miniProgram/i.test(navigator.userAgent)||window.__wxjs_environment==='miniprogram'||/[?&]mp=1(&|$)/.test(location.search))sessionStorage.setItem('tt13mp','1');return sessionStorage.getItem('tt13mp')==='1'}catch{return /miniProgram/i.test(navigator.userAgent)}})()
const androidPhone=/Android/i.test(navigator.userAgent)&&!inMini
let androidLive=false,noticeEnabled=false,noticeKey='',workerReady=null,landmarks=[],selectedSite=''
const applePhone=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
const needsHome=()=>applePhone&&!navigator.standalone&&!matchMedia('(display-mode: standalone)').matches
const geoOn=()=>gps.until>now()
const canPush=()=>!inMini&&isSecureContext&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window&&!needsHome()
function resetPhone(){
 gps={until:0};mapped=false;pin=null;geoTicket++;androidLive=false;noticeEnabled=false;noticeKey='';landmarks=[];selectedSite=''
}
function locateOnce(){
 if(!isSecureContext||!navigator.geolocation)throw Error('请用手机系统浏览器打开安全网址。')
 return new Promise((ok,fail)=>navigator.geolocation.getCurrentPosition(p=>{
  if(!Number.isFinite(p.coords.accuracy)||p.coords.accuracy>100){fail(Error('定位偏差较大，请到开阔处重试。'));return}
  ok({lat:p.coords.latitude,lng:p.coords.longitude,accuracy:p.coords.accuracy,at:p.timestamp})
 },err=>fail(Error(err.code===1?'定位未授权，可在浏览器设置里允许定位。':err.code===3?'定位超时，请重试。':'暂时无法定位，请打开手机定位服务。')),
 {enableHighAccuracy:true,timeout:8500,maximumAge:0}))
}
function asFix(p){
 const age=Date.now()-p.at
 if(age>60000||age< -3000)throw Error('定位已过期，请重新获取。')
 return {lat:p.lat,lng:p.lng,accuracy:p.accuracy,age:Math.max(0,age)}
}
const mapSummary=()=>geoOn()&&gps.amap?'<div class="mapSummary">'+ic('pin',15)+'<span>'+esc(gps.area?'高德地图 · '+gps.area:'高德暂不可用，已用手机定位')+'</span></div>':''
const phoneRow=()=>'<div class="deviceRow">'+btn('locate',ic('pin',18)+'<span>'+(geoOn()?'定位中':'开启定位')+'</span>',geoOn()?'live':'')+(inMini?'':btn('alerts',ic('bell',17)+(androidLive||noticeEnabled?'提醒已开':'锁屏提醒'),androidLive||noticeEnabled?'live':''))+toneButton()+'</div>'+mapSummary()
const amapChoice='<p>选「高德定位」，本次坐标会发给高德查询所在区域。选「仅用手机」不发给高德。</p>'
function geoPanel(){
 pop('geo','接单定位','<div class="deviceInfo"><b>'+(geoOn()?'已开启至 '+fmt(gps.until).slice(-5):'附近优先')+'</b>'+mapSummary()+'<p>豚豚用手机定位计算到取件点的直线距离。其他同学看不到你的位置。</p><p>本站在内存保留位置 15 分钟，前台更新。锁屏后用最近一次有效定位。</p>'+amapChoice+'</div>'+
  '<div class="buttons">'+btn('gps:on','仅用手机')+btn('gps:map','高德定位','primary')+'</div>'+(geoOn()?btn('gps:off','停止定位','soft wide'):''))
}
async function changeGPS(command,amap=false){
 const epoch=stamp,ticket=++geoTicket
 const p=command==='stop'?null:await locateOnce()
 if(ticket!==geoTicket||epoch!==stamp||!account)return
 const state=await request('locate',{sid:space,command,consent:command==='start',amap,...(p?{fix:asFix(p)}:{})})
 if(ticket!==geoTicket||epoch!==stamp)return
 gps=state;nextFix=Date.now()+45000
 if(command!=='refresh'){
  await availability()
  if(epoch!==stamp)return
  closeSheet();render();notify(command==='stop'?'接单定位已关闭。':amap&&!gps.area?'高德暂不可用，手机定位已开启。':'定位已开启，有效 15 分钟。')
 }
}
async function refreshFix(){
 if(!account||staff()||!geoOn()||document.hidden||geoBusy||busy||Date.now()<nextFix)return
 geoBusy=true;nextFix=Date.now()+45000
 const epoch=stamp
 try{
  if(navigator.permissions){
   const permission=await navigator.permissions.query({name:'geolocation'}).catch(()=>null)
   if(epoch!==stamp)return
   if(permission&&permission.state!=='granted'){await changeGPS('stop');return}
  }
  await changeGPS('refresh')
 }catch(e){
  if(epoch===stamp&&/未授权/.test(e.message))await changeGPS('stop').catch(()=>{})
 }finally{geoBusy=false}
}
function pickupBlock(d){
 const here=pin&&pin.name===d.from&&Date.now()-pin.at<60000
 const ready=mapped&&loadedFor===d.from
 const info=here?(pin.area?'高德地图 · '+pin.area:pin.amap?'高德暂不可用，已用手机定位':'本单已用现场定位'):ready?'已登记公共取件点':'未登记坐标 · 按演练点排序'
 return '<div class="pickupGeo"><div class="between"><small>'+esc(info)+'</small>'+btn(here?'unpin':'pinHere',here?'撤销定位':'我在取件点','link')+'</div><p>真实定位按直线距离计算，300 米内优先 15 秒。附近无人时直接公开。</p></div>'
}
async function pinHere(){
 detailsForm()
 if(!draft?.from)throw Error('请先选择取件点。')
 pop('here','本次取件点','<p>请确认你就在「'+esc(draft.from)+'」。仅本单使用当前位置配对，抢到或到期后删除。请在公共场所使用。</p>'+amapChoice+'<div class="buttons">'+btn('fixHere','仅用手机')+btn('fixMap','高德定位','primary')+'</div>')
}
async function fixHere(amap=false){
 const epoch=stamp,site=draft.from
 const p=await locateOnce()
 if(epoch!==stamp||modal!=='here'||draft?.from!==site)return
 let area=''
 if(amap){
  try{area=(await request('mapPickup',{sid:space,amap:true,consent:true,fix:asFix(p)})).area||''}catch{}
  if(epoch!==stamp||modal!=='here'||draft?.from!==site)return
 }
 pin={...p,name:site,amap,area};closeSheet();render();notify('已定位，请在一分钟内确认。')
}
async function adminSites(){
 const r=await request('landmarks',{command:'list'})
 landmarks=r.points
 selectedSite=selectedSite||sites[0][0];drawSites()
}
function drawSites(){
 const registered=landmarks.find(p=>p.name===selectedSite)
 pop('sites','公共取件点','<p>管理员在公共取件点现场登记。坐标用于附近派单，保留至更新或移除。请勿登记私人住址。</p>'+
 select('siteName','校园地点',sites,selectedSite)+'<p>'+(registered?'已登记 · '+fmt(registered.updated):'未登记')+'　共 '+landmarks.length+' 处</p>'+
 btn('markSite',registered?'更新定位':'现场登记','primary wide')+(registered?btn('eraseSite','移除定位','soft wide'):''))
}
async function changeSite(save){
 const name=selectedSite,epoch=stamp
 const p=save?await locateOnce():null
 if(stamp!==epoch||name!==selectedSite)return
 const out=await request('landmarks',{command:save?'save':'remove',name,confirmed:true,...(p?{fix:asFix(p)}:{})})
 landmarks=out.points;drawSites();notify(save?'取件点已登记。':'已移除定位。')
}
const noticeReq=(command,extra={})=>request('alerts',{sid:space,command,...extra})
function worker(){
 if(!workerReady)workerReady=navigator.serviceWorker.register(original+'mobile/sw.js',{scope:original+'mobile/',updateViaCache:'none'}).then(reg=>reg.active?reg:new Promise((ok,fail)=>{
  const agent=reg.installing||reg.waiting
  const timer=setTimeout(()=>fail(Error('提醒启动超时，请重试。')),6000)
  const ready=()=>{if(reg.active||agent?.state==='activated'){clearTimeout(timer);ok(reg)}}
  agent?.addEventListener('statechange',ready);ready()
 })).catch(e=>{workerReady=null;throw e})
 return workerReady
}
async function readDevice(){
 if(androidPhone&&account&&!account.group&&!staff()){
  const epoch=stamp
  const current=await noticeReq('androidState').catch(()=>null)
  if(epoch!==stamp)return
  androidLive=!!current?.receiving
 }
 if(!canPush()||staff()||!account||account.group)return
 const epoch=stamp
 const [status,reg]=await Promise.all([noticeReq('status'),worker()])
 const sub=await reg.pushManager.getSubscription()
 const digest=sub?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(sub.endpoint))),v=>v.toString(16).padStart(2,'0')).join(''):''
 if(epoch!==stamp)return
 noticeKey=status.publicKey
 noticeEnabled=!!sub&&status.enabled&&Notification.permission==='granted'&&digest===status.binding
 if(!noticeEnabled&&status.enabled)await noticeReq('disable')
}
async function androidPanel(command='androidState'){
 const epoch=stamp,link=command==='androidPair'
 const state=await noticeReq(command,link?{consent:true}:{})
 if(epoch!==stamp)return
 if(!link)androidLive=state.receiving
 const install='<a class="androidFile" href="/saig/13/mobile/tuntun.apk" download="Tuntun.apk">'+ic('bell',20)+'安装提醒工具'+chevron+'</a>'
 const info='<div class="deviceInfo"><b>'+(link?'一次性连接码':androidLive?'正在接收新单':state.paired?'已连接 · 待开启':'不用谷歌服务')+'</b>'+
  (link?'<strong id="ttPair">'+esc(state.code)+'</strong><p>3 分钟有效，勿转发。粘贴到「豚豚接单」，点「开启提醒」。</p>':
   '<p>'+(state.paired?'允许锁屏通知和后台运行。退出本次登录后自动解除连接。':'安装后生成连接码，在「豚豚接单」里输入。仅提醒新单，不显示物品和地点。')+'</p>')+'</div>'
 const controls=link?btn('androidCopy','复制连接码','primary wide')+btn('android','查看状态','soft wide'):
 state.paired?'<div class="buttons">'+btn('androidDrop','解除连接','soft')+(androidLive?btn('androidTest','测试提醒','primary'):btn('android','刷新状态','primary'))+'</div>':
 btn('androidPair','生成连接码','primary wide')
 pop('android','安卓直连',(!state.paired&&!link?install:'')+info+controls+(state.paired?install:'')+
  '<div class="androidOptions">'+btn('webAlerts','网页提醒','link')+(link?btn('androidDrop','取消连接','link'):state.paired?btn('android','刷新状态','link'):'')+'</div>')
}
function notifyPanel(){
 const tips=inMini?'小程序里暂不支持锁屏提醒。':needsHome()?'在苹果手机上，用 Safari 浏览器打开，点分享，再选“添加到主屏幕”。从桌面图标进入后开启提醒。':
  !canPush()?'当前浏览器不支持锁屏推送。请用支持网页通知的系统浏览器打开。':
  Notification.permission==='denied'?'通知已被阻止。请在手机和浏览器设置中允许本站通知，再重新打开。':''
 pop('alerts','锁屏提醒','<div class="deviceInfo"><b>'+(noticeEnabled?'本机已开启':'有新单时提醒我')+'</b><p>只提示有新单，不显示姓名、物品和地点。退出账号或登录到期后停止。</p><p>'+(tips||'需允许手机在锁屏显示通知。是否送达取决于浏览器、网络和系统设置。')+'</p></div>'+
 (noticeEnabled?'<div class="buttons">'+btn('pushOff','关闭提醒')+btn('pushTest','测试提醒','primary')+'</div>':tips?'':btn('pushOn','允许提醒','primary wide'))+(applePhone||inMini?'':btn('android','安卓直连','soft wide')))
}
async function changePush(enable){
 const epoch=stamp
 if(enable){
  if(!canPush())throw Error('当前浏览器不支持推送。')
  if(await Notification.requestPermission()!=='granted')throw Error('未获得通知权限。')
  const reg=await worker()
  if(!noticeKey)noticeKey=(await noticeReq('status')).publicKey
  const bytes=Uint8Array.from(atob(noticeKey.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-noticeKey.length%4)%4)),x=>x.charCodeAt(0))
  let sub=await reg.pushManager.getSubscription()
  if(sub&&sub.options?.applicationServerKey&&String(new Uint8Array(sub.options.applicationServerKey))!==String(bytes)){
   await sub.unsubscribe();sub=null
  }
  if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes})
  if(epoch!==stamp)return
  await noticeReq('enable',{consent:true,subscription:sub.toJSON()})
 }else{
  await noticeReq('disable')
  try{const sub=await (await worker()).pushManager.getSubscription();if(sub)await sub.unsubscribe()}catch{}
 }
 if(epoch!==stamp)return
 noticeEnabled=enable;render();notifyPanel()
}
async function openPushInbox(room){
 if(!account){location.hash='take';return}
 if(staff()||account.group)return
 if(room&&space!==room){
  const res=await request('who')
  if(!res.account?.rooms?.some(r=>r.id===room))return
  await host.joinRoom(room);switchMode('take')
 }else{switchMode('take');await sync(true)}
 feedFilter=room?'direct':'all';render(true)
}
if('serviceWorker' in navigator)navigator.serviceWorker.addEventListener('message',e=>{
 if(e.data?.type==='inbox'&&e.origin===location.origin)openPushInbox(e.data.room).catch(()=>notify('请刷新接单大厅。'))
})
async function phoneAction(k,a){
 switch(k){
 case 'locate':return geoPanel()
 case 'gps':return changeGPS(a==='off'?'stop':'start',a==='map')
 case 'pinHere':return pinHere()
 case 'fixHere':case 'fixMap':return fixHere(k==='fixMap')
 case 'unpin':pin=null;render();return
 case 'sites':return adminSites()
 case 'markSite':case 'eraseSite':return popConfirm('site','确认'+(k==='markSite'?'登记':'移除'),' <p>'+esc(selectedSite)+' · '+(k==='markSite'?'我已到达该公共地点，同意登记当前位置。':'停止使用此地点的坐标。')+'</p>',k==='markSite'?'siteSave':'siteErase',k==='markSite'?'同意定位':'确认移除')
 case 'siteSave':case 'siteErase':return changeSite(k==='siteSave')
 case 'alerts':if(androidPhone)return androidPanel()
 case 'webAlerts':await readDevice().catch(()=>{});notifyPanel();return
 case 'android':return inMini?notifyPanel():androidPanel()
 case 'androidPair':return androidPanel('androidPair')
 case 'androidCopy':{
  const value=document.getElementById('ttPair')?.textContent
  if(!value)return
  try{await navigator.clipboard.writeText(value);notify('已复制，请在豚豚接单里粘贴。')}catch{notify('请长按连接码复制。')}
  return
 }
 case 'androidDrop':return popConfirm('androidDrop','解除连接','<p>此登录绑定的安卓工具会停止接收提醒，连接码也会失效。</p>','androidRemove','确认解除')
 case 'androidRemove':return androidPanel('androidDrop')
 case 'androidTest':await noticeReq('androidTest');notify('测试已发出，请查看手机。');return
 case 'pushOn':case 'pushOff':
  try{return await changePush(k==='pushOn')}catch(e){if(/^[\u4e00-\u9fa5]/.test(e.message))throw e;throw Error('无法连接手机推送服务，请检查浏览器和网络。')}
 case 'pushTest':await noticeReq('test');notify('已提交测试，请查看手机通知。');return
 }
}
document.addEventListener('change',e=>{if(e.target.id==='f-siteName'){selectedSite=e.target.value;drawSites()}})
document.addEventListener('visibilitychange',()=>{if(!document.hidden){refreshFix();readDevice().catch(()=>{})}})
setInterval(refreshFix,10000)
setInterval(()=>{if(pin&&Date.now()-pin.at>=60000&&!busy){pin=null;if(draft&&page==='draft'&&!modal)render()}},1000)

