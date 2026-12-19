// 独立于短暂提示和锁屏权限。只有接单视角展示，标记只留在当前标签页。
let orderSound=null,alertScope='',knownArrivals=new Set(),lastOrderRing=0,activeNotice=''
const seenArrivals=new Set()
const muted=()=>store.get('orderSilent')==='yes'
const toneButton=()=>btn('orderTone','<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3z"/><path d="'+(muted()?'M16 9l6 6m0-6-6 6':'M16 8q4 4 0 8M19 5q7 7 0 14')+'"/></svg><span>'+(muted()?'已静音':'提示音')+'</span>','orderTone','aria-label="新单提示音" aria-pressed="'+!muted()+'"')
function enableTone(){
 if(muted()||mode!=='take'||!isStudent()||document.hidden)return
 try{
  const Audio=window.AudioContext||window.webkitAudioContext
  if(!Audio)return
  if(!orderSound||orderSound.state==='closed')orderSound=new Audio()
  if(orderSound.state==='suspended')orderSound.resume().catch(()=>{})
 }catch{}
}
function ringOrder(sample=false){
 if(muted()||document.hidden||record||phoneTalk||voiceBusy||(!sample&&Date.now()-lastOrderRing<1700))return
 lastOrderRing=Date.now()
 if(!sample&&navigator.userActivation?.hasBeenActive)try{navigator.vibrate?.([110,70,110])}catch{}
 if(orderSound?.state!=='running')return
 try{
  const ctx=orderSound,t=ctx.currentTime
  for(const [start,hz] of [[0,660],[.135,880]]){
   const wave=ctx.createOscillator(),amp=ctx.createGain()
   wave.frequency.value=hz
   amp.gain.setValueAtTime(0,t+start)
   amp.gain.linearRampToValueAtTime(.105,t+start+.018)
   amp.gain.exponentialRampToValueAtTime(.0001,t+start+.31)
   wave.connect(amp).connect(ctx.destination)
   wave.start(t+start);wave.stop(t+start+.33)
  }
 }catch{}
}
for(const event of ['pointerdown','touchend','keydown','click'])document.addEventListener(event,enableTone,{capture:true,passive:true})
function silenceOrders(){
 if(muted()){
  store.put('orderSilent','');enableTone()
  setTimeout(()=>{ringOrder(true);notify(orderSound?.state==='running'?'新单提示音已开启':'当前浏览器仅显示新单卡片')},110)
 }else{store.put('orderSilent','yes');notify('新单静音，保留卡片')}
 render()
}
function arrivalList(){
 if(!isStudent()||mode!=='take'||account.side==='send')return []
 const t=now()
 const direct=all().filter(o=>o.b===me&&o.a!==me&&o.state==='wait'&&o.due>t)
 return [...direct,...offers.filter(o=>o.due>t).sort((a,b)=>b.at-a.at)].filter(o=>!seenArrivals.has(o.id))
}
function clearArrivals(){
 document.getElementById('orderArrival')?.remove()
 seenArrivals.clear();knownArrivals.clear();alertScope='';activeNotice=''
}
function updateArrivals(){
 const list=arrivalList(),top=list[0],dock=document.getElementById('orderArrival')
 if(!top){
  dock?.remove();activeNotice=''
  if(mode!=='take')alertScope=''
  return
 }
 if(document.hidden||document.querySelector('dialog[open]')||voiceBusy||record||!host.enabled()){
  if(dock)dock.hidden=true
  return
 }
 const scope=space+'.'+me
 const fresh=list.some(o=>!knownArrivals.has(o.id))
 if(fresh&&scope===alertScope)ringOrder()
 alertScope=scope
 for(const o of list)knownArrivals.add(o.id)
 const mount=document.getElementById('orderArrivalMount')
 if(!mount&&document.activeElement?.matches('textarea,input,select')){if(dock)dock.hidden=true;return}
 const kind=top.state?'指定给你':top.nearUntil>now()?'附近新单':'全校新单'
 const key=[top.id,kind,list.length,!!mount].join('.')
 if(dock && key === activeNotice){dock.hidden=false;return}
 dock?.remove()
 const bar=document.createElement('div')
 bar.id='orderArrival';bar.className='kit '+(mount?'arrived':'arrived floatArrival')
 bar.setAttribute('role','status');bar.setAttribute('aria-live','polite')
 bar.innerHTML='<div class="arrivalBox">'+btn('arrivalView:'+top.id,
  '<i>'+ic('bell',20)+'</i><span><strong>'+kind+(list.length>1?' · 共 '+list.length+' 单':'')+'</strong><small>'+esc(top.cat)+' · '+point(top.n)+' 积分</small></span><b>查看</b>','arrivalView')+
  btn('arrivalHide',ic('close',16),'arrivalHide','aria-label="收起新单提醒"')+'</div>'
 ;(mount||document.body).append(bar);activeNotice=key
}
function checkArrivals(){
 if(alertScope!==space+'.'+me&&isStudent()&&mode==='take'&&!arrivalList().length)alertScope=space+'.'+me
 updateArrivals()
}
function readArrival(id){
 const rows=arrivalList(),o=rows.find(x=>x.id===id)
 if(!id){for(const x of rows)seenArrivals.add(x.id);updateArrivals();return}
 if(!o){updateArrivals();notify('订单已变化，请刷新');return}
 seenArrivals.add(id);updateArrivals()
 if(o.state){host.order(id);return}
 feedFilter='all';sort='time';switchMode('take')
 requestAnimationFrame(()=>{
  const card=document.querySelector('.grab[data-order="'+id+'"]')
  if(!card)return
  card.scrollIntoView({block:'center',behavior:'instant'})
  card.classList.add('arrivalFocus')
 })
}
setInterval(checkArrivals,900)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)setTimeout(checkArrivals,300)})
document.addEventListener('click',e=>{
 const key=e.target.closest('.kit button[data-a]')?.dataset.a
 if(key?.startsWith('grab:')||key?.startsWith('order:'))seenArrivals.add(Number(key.split(':')[1]))
 if(key==='guide:1'||key==='switch:take')queueMicrotask(enableTone)
},true)
