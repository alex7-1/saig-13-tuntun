const {ic,glyphs,avatar,swim,brand,flower,pic,skyline}=Art
Object.assign(glyphs,{
 mic:'M9 5a3 3 0 0 1 6 0v6a3 3 0 1 1-6 0zM5 10v1a7 7 0 0 0 14 0v-1M12 18v4M8 22h8',
 step:'M4 12h16M14 6l6 6-6 6',stats:'M4 20V10h3v10zM11 20V4h3v16zM18 20V8h3v12z',
 redo:'M3 11a9 9 0 1 1 2 7M3 5v6h6',route:'M5 3v12a3 3 0 0 0 3 3h11m-4-4 4 4-4 4M2 6l3-3 3 3',
 edit:'M4 16L16 4l4 4L8 20H4ZM14 6l4 4',bike:'M8 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM22 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM5 16l4-8 4 8H5Zm14 0L14 5h-3M7 8h10'
})
const $=id=>document.getElementById(id==='sheet'?'youthSheet':id)
const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[x])
const btn=(action,html,c='soft',extra='')=>'<button type="button" class="'+c+'" data-a="'+esc(action)+'" '+extra+'>'+html+'</button>'
const chevron=ic('right',16),arrow=ic('step',18)
const tag=(s,c='')=>'<span class="tag '+c+'">'+s+'</span>'
const field=(k,label,val='',hint='',attrs='')=>'<label><span>'+label+'</span><input name="'+k+'" id="f-'+k+'" value="'+esc(val)+'" placeholder="'+esc(hint)+'" '+attrs+'></label>'
const select=(k,name,items,v)=>'<label><span>'+name+'</span><select name="'+k+'" id="f-'+k+'">'+items.map(([x,s])=>'<option value="'+esc(x)+'" '+(String(v)===String(x)?'selected':'')+'>'+esc(s)+'</option>').join('')+'</select></label>'
const sites=Hub.sites.map(p=>[p.name,p.name])
const point=n=>String(Number(n||0)/100)
const status={wait:'待接单',taken:'进行中',sent:'待确认',paid:'已完成',review:'调解中',back:'已退回'}
const sn=o=>'TT'+String(o.id).padStart(4,'0')
const open=o=>!['paid','back'].includes(o.state)
const fmt=t=>new Date(t+28800000).toISOString().slice(5,16).replace('T',' ')
const day=t=>new Date(t+28800000).toISOString().slice(0,10)
const store={get:k=>storage.get(k),put:(k,v)=>storage.set(k,v)}
const original='/saig/13/'
const desired=location.hash.slice(1)
let account=null,space=0,me='',names={},data=null,sig='',online=true,clockOffset=0,mode=desired==='take'?'take':'send',page='start',sel=0,filter='all',filterDesk='',sort='time',prevPage='',draft=null,question='',response='',text='',peer='',panel=null,team={},currentPoint='',until=0,loginCreate=false,quiet=false,busy=false,reading=false,modal='',lastTouch=0,stamp=0,record=null,voiceBusy=false,maySpeak=false,tipTimer,pointSeq=0,adminRoom=0,justSent=false,authorization=null
let reportTime=0,where='',loadedFor='',taskRequest=null
let offers=[],deskMode='',feedFilter='all'
const onBoard=o=>(!filterDesk||(filterDesk==='run'?o.state==='taken'||o.state==='sent':o.state===filterDesk))&&(!deskMode||deskMode===(o.campus?'public':'direct'))
const hasOffers=()=>offers.some(o=>o.due>now())
const manager=()=>!!account?.operator
const staff=()=>manager()||me==='m'
const now=()=>Date.now()+clockOffset
const all=()=>Object.values(data?.orders||{}).sort((a,b)=>b.last-a.last||b.id-a.id)
const mine=()=>all().filter(o=>mode==='take'?o.b===me:o.a===me)
const balance=()=>data?.wallet?.[me]||{cash:0,hold:0,cap:0,daily:0}
const remaining=()=>Math.max(0,balance().daily-all().reduce((n,o)=>n+(o.a===me&&day(o.at)===day(now())&&o.state!=='back'?o.n:0),0))
const peers=()=>Object.keys(names).filter(k=>k!==me&&['a','b','c','d'].includes(k)&&names[k]&&!team[k]?.off&&!circle?.partners[k]?.unavailable)
const members=()=>peers().sort((x,y)=>(team[x]?.meters??Infinity)-(team[y]?.meters??Infinity)||Number(!!team[y]?.ready)-Number(!!team[x]?.ready))
const uuid=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('')
function notify(t){
 clearTimeout(tipTimer)
 if($('sheet').open&&$('warn')){$('warn').textContent=t;return}
 host.toast(t)
}
function closeSheet(){authorization=null;modal='';if($('sheet').open)$('sheet').close();$('sheet').innerHTML=''}
function pop(type,title,body){
 closeSheet();modal=type
 $('sheet').innerHTML='<div class="between"><h2 id="modalTitle">'+esc(title)+'</h2>'+btn('close',ic('close',20),'round','aria-label="关闭"')+'</div>'+body+'<div id="warn" role="alert"></div>'
 $('sheet').showModal();$('sheet').scrollTop=0
}
function popConfirm(type,title,content,yes,desc){
 pop(type,title,content+'<div class="buttons">'+btn('close','返回','soft')+btn(yes,desc,'primary')+'</div>')
}
function forget(){
 resetPhone();clearArrivals()
 circle=null;circleSeq++;circleKey=''
 offers=[];deskMode='';filterDesk='';feedFilter='all'
 stamp++;pointSeq++;closeSheet();stopMic(false)
 account=null;space=0;me='';names={};data=null;sig='';draft=null;text='';question='';response='';panel=null;team={};peer='';currentPoint='';until=0;adminRoom=0;loadedFor='';taskRequest=null;lastTouch=0;busy=false;voiceBusy=false
}
window.__ttPeople=()=>account&&space&&['a','b','c','d'].includes(me)?{key:'space-'+space+'-'+me,load:async look=>{const x=await request('ttlooks',{sid:space,look});return x?.scope?{...x,peers:{...window.__ttSeats?.(x.scope),...x.peers}}:x}}:null
async function request(op,obj={},extra=false){
 const url=extra?original+'mobile/data':original+'api'
 let r
 try{r=await fetch(url,{method:'POST',credentials:'same-origin',redirect:'error',cache:'no-store',headers:{'Content-Type':'application/json','X-TT13':'1',...liveHeaders()},body:JSON.stringify({op,...obj}),signal:AbortSignal.timeout(op==='extract'?50000:9000)})}
 catch{throw Error('连接中断，请先刷新查看订单再重试。')}
 if(r.status===401){
  if(op==='who')return {out:true}
  if(account)host.exit()
  throw Error('请重新登录。')
 }
 const resp=await r.json().catch(()=>({}))
 if(!r.ok||resp.err)throw Error(resp.err||'暂时无法读取，请刷新重试。')
 return resp
}
function apply(x){
 if(!x?.view||!x.names?.[x.role])throw Error('空间资料不完整。')
 clockOffset=x.now-Date.now()
 data=x.view;space=x.sid;sig=x.sig;names=x.names;me=x.role;account=x.account;online=true
 host.apply(x)
 store.put('mode','online');store.put('room',String(space))
}
async function board(){
 const epoch=stamp
 const r=await request('report',manager()?{}:{sid:space},true)
 if(epoch!==stamp)return
 panel=r;reportTime=Date.now()
 if(!adminRoom&&r.scope==='room')adminRoom=r.batch[0]?.id||0
}
function takeMarket(x,alert=false){
 if(!x||x.sid!==space||me!==x.role)return false
 const next=x.offers||[]
 const changed=JSON.stringify([team,currentPoint,offers,until,gps.until,gps.area,mapped])!==JSON.stringify([x.team,x.own,next,x.until,x.gps?.until||0,x.gps?.area,!!x.mapped])
 gps=x.gps||{until:0};mapped=!!x.mapped
 offers=next;team=x.team;currentPoint=x.own;until=x.until;loadedFor=x.pick
 if(alert&&authorization?.q.type==='grab'&&!offers.some(o=>o.id===authorization.q.id)){
  closeSheet();notify('已被抢走或已过期。')
 }
 queueMicrotask(checkArrivals)
 return changed
}
async function availability(place){
 if(staff()||!data)return
 const mine=++pointSeq,pick=draft?.from||'',epoch=stamp
 try{
  if(account?.group){
   const p=await request(place===undefined?'status':'point',{sid:space,pick,...(place===undefined?{}:{place})},true)
   if(epoch===stamp&&mine===pointSeq)takeMarket({...p,offers:[]})
   return
  }
  const x=await request('market',{sid:space,actor:me,pick,...(place===undefined?{}:{place})})
  if(place!==undefined&&epoch===stamp&&me===x.role&&space===x.sid)await request('point',{sid:space,place,pick},true)
  if(epoch!==stamp||mine!==pointSeq||x.sid!==space||me!==x.role||pick!==(draft?.from||''))return
  takeMarket(x)
 }catch(e){
  if(place!==undefined)throw e
  if(epoch===stamp){team={};loadedFor='';currentPoint='';until=0}
 }
}
async function enter(a,which,forceMode){
 const roleChoice=forceMode||desired
 const requested=a.rooms?.find(r=>r.id===Number(which))||a.rooms?.find(r=>r.id===a.primary)||a.rooms?.[0]
 const r=!a.operator&&requested?await request('sync',{sid:requested.id}):null
 forget();account=a
 if(r)apply(r)
 if(!manager()&&!r)throw Error('请先加入互助空间。')
 if(staff()){page='desk';await board().catch(()=>{});online=!!panel}
 else{
  mode=roleChoice==='take'?'take':roleChoice==='send'?'send':store.get('mobile.'+space+'.'+me)==='take'?'take':'send'
  page='home';await availability();await refreshCircle()
 }
 filter='all';online=!staff()||!!panel;render(true)
 if(!staff()&&roleChoice==='admin')notify('后台需要管理或调解权限。')
}
async function start(){
 try{
  const r=await request('who')
  if(!r.account){forget();page='login';online=true;render();return}
  await enter(r.account,store.get('room'))
 }catch{online=false;page='retry';render()}
}
function busyState(){
 for(const b of document.querySelectorAll('.kit button:not([disabled])'))b.classList.toggle('pause',busy)
}
async function sync(force=false){
 if(reading||busy||!account||document.hidden&&!force)return
 reading=true
 const epoch=stamp,rev=data?.rev,old=online
 try{
  let changed=false
  if(!manager()){
   const seq=pointSeq
   const r=await request('sync',{sid:space,sig:force?'':sig,mobile:true,pick:draft?.from||''})
   if(busy||epoch!==stamp||rev!==data?.rev)return
   if(!r.same){
    if(r.role!==me||r.sid!==space){forget();await start();return}
    const more=Object.values(r.view.orders).some(o=>o.b===me&&o.state==='wait'&&!data.orders[o.id])
    apply(r);changed=true
    if(more)notify('收到新邀请，去接单页看看。')
   }else clockOffset=r.now-Date.now()
   if(seq===pointSeq&&r.market)changed=takeMarket(r.market,true)||changed
  }
  if(staff()&&(force||changed||Date.now()-reportTime>4500)){await board();changed=true}
  if(!staff()&&!busy&&epoch===stamp)changed=await refreshCircle()||changed
  if(epoch!==stamp||busy)return
  online=true
  const input=document.activeElement?.matches('input,textarea,select')
  if((changed||!old||force)&&!modal&&!input&&!record&&!voiceBusy)render()
  else header()
 }catch{
  if(epoch===stamp){online=false;header();if(force)notify('同步失败，重新连接后再操作。')}
 }finally{reading=false}
}
async function action(q){
 if(!data||!online)throw Error('请先连接到 13 号。')
 if(q.type==='new'&&(!peers().includes(q.b)||q.b===me))throw Error('请选择已加入的同伴。')
 const payload={sid:space,actor:me,rev:data.rev,action:q}
 const fingerprint=JSON.stringify(payload,(k,v)=>k==='fix'?undefined:v)
 if(!taskRequest||taskRequest.fingerprint!==fingerprint)taskRequest={uuid:uuid(),fingerprint}
 const r=await request('action',{...payload,uuid:taskRequest.uuid,mobile:!account.group})
 if(!r.view||r.sid!==space||r.role!==me)throw Error('请重新核对登录身份。')
 apply(r);takeMarket(r.market);taskRequest=null
 return r.last
}
const examples=[
 ['借还书','取书','从图书馆取《小王子》，半小时内送到3号楼下，8积分'],
 ['带餐','带饭','从湖畔食堂带份鸡腿饭到5号楼下，半小时内，6积分'],
 ['取快递','取快递','南门驿站取快递送到图书馆，半小时内，8积分'],
 ['打印','送文件','从打印店取讲义送到教学楼，半小时内，5积分']
]
function dynamicTime(input){
 const v=input.normalize('NFKC')
 const m=v.match(/([零一二两三四五六七八九十百\d]+)分钟(?:后|之?内)/)
 const offset=m?Campus.num(m[1]):/半小时(内|后)/.test(v)?30:/一小时(内|后)/.test(v)?60:0
 return offset>0?fmt(now()+offset*60000).slice(-5):''
}
function routeInfo(o){
 const m=o.desc?.match(/^(.+?) → (.+?) · (.+?)前/)
 if(m)return {from:m[1],to:m[2],time:m[3].trim()}
 const find=key=>o.desc?.match(new RegExp(key+'[：:]\\s*([^，。；;\\n·]+)'))?.[1]?.trim()||''
 const from=find('取件地点')||find('取件'),to=find('交接地点')||find('送到')
 return {from,to,time:find('送达时间')||find('时间')}
}
function missing(d){
 if(!d)return '想找人帮你做什么？'
 if(d.direction)return '书是送到图书馆，还是从馆里取？'
 if(meal(d)&&(!d.item||genericMeal(d.item)))return '想吃什么？'
 if(!d.item||/^(书|一本书|本书|饭|餐|午饭|晚饭)$/.test(d.item))return /书/.test(d.item)?'要带哪本书？':'具体要带什么？'
 if(Hub.guardText(d.item))return '请去掉隐私信息，只填物品名称。'
 if(!Hub.site(d.from))return /快递/.test(d.item)?'快递在哪儿？请选择取件站点。':'从哪里取？'
 if(!Hub.site(d.to)||d.to===d.from)return '送到哪里？取送地点要不同。'
 if(!Campus.clock(d.time))return '几点前送到？'
 if(!/^\d{1,2}(\.\d{1,2})?$/.test(d.fee)||+d.fee<=0||+d.fee>50)return '要给多少积分？单笔最多 50。'
 if(Math.round(Number(d.fee)*100)>Math.min(balance().cap,balance().cash,remaining()))return '超过可用积分或限额，请调整。'
 if(!d.auto&&!peers().length)return '可选豚豚自动派单，或先邀请同伴。'
 return ''
}
function when(d){
 if(!d.time)return ''
 return (d.time<=fmt(now()).slice(-5)?'明天 ':'今天 ')+d.time
}
function routeText(d){return d.from+' → '+d.to+' · '+when(d)+' 前'}
function badge(k){
 const v=team[k]
 return !v?.ready?'距离未知':loadedFor&&loadedFor===draft?.from&&Number.isFinite(v.meters)?'距取件点 '+v.meters+' 米':'可接单'
}

