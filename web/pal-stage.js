'use strict'
// 2026-12-18 青年卡反馈 H1218-01：“这个三d的豚豚要能移动，而且这个豚豚应该是我的个性化豚豚”。
// 一、样子：tunya-art.js 的 tunyaMascot 先问这里的 ttLook()。
//    登录后用自己在豚豚衣橱存的装扮（没装扮过就还是原来的豚伢）；扫码身份、调解员、离线练习照旧是豚伢。
//    登录页还没有账号，就用这台手机上次登录账号的豚豚。只在本机存装扮选项和豚豚名字，不存账号、不上传。
// 二、会动：登录页、派单页顶上那只（带 data-roam 的外层）在画面里自己游。
//    登录页沿江往左游远会变小、游回来变大，从标题字下面过，不挡字；派单页只在字右边来回游。
//    停下来会跳一下，或做自己在衣橱选的动作。手指按住能拖，松手接着游。
//    点一下照旧：派单页打开语音对话，登录页跳一下、说自己的名字。系统开了“减少动态效果”就不自己游，只能拖。
const PalStage=(()=>{
 const fields=['color','shape','coat','hat','bag','move']
 const lastKey='palLook.last'
 const owner=()=>account&&!demo&&!account.group&&typeof hasDispatch==='function'&&hasDispatch()?String(account.primary||account.rooms?.[0]?.id||sid)+'/'+role:''
 const clean=v=>v&&v.outfit&&typeof v.outfit==='object'?{name:String(v.name||'').slice(0,8),outfit:Object.fromEntries(fields.map(k=>[k,String(v.outfit[k]||'').replace(/[^\w]/g,'')]))}:null
 function stored(k){try{return clean(JSON.parse(storage.get(k)||'null'))}catch{return null}}
 // 现在该画谁：null 就是原来的豚伢。
 function look(){
  if(demo)return null
  const o=owner()
  if(o){
   const p=Pal.state.data?.prefs
   return p?clean(p.outfit?p:null):stored('palLook.'+o)
  }
  return account?null:stored(lastKey)
 }
 const sigOf=v=>v?fields.map(k=>v.outfit[k]).join('.'):''

 // ---- 记住、换样子：登录后拿到偏好就记下（按账号一份，登录页用的一份）；页面上画好的豚豚不对就换 ----
 let asked=''
 function tick(){
  let v=null
  try{v=look()}catch{return}
  const o=owner()
  // 这台手机第一次登录这个账号、还没记下样子：马上取一次偏好，不等豚豚那边每 3 秒的轮询。
  if(o&&!Pal.state.data&&!Pal.state.busy&&asked!==o&&!storage.get('palLook.'+o)){asked=o;Pal.load(true)}
  if(o&&Pal.state.data?.prefs){
   const text=v?JSON.stringify(v):''
   if((storage.get('palLook.'+o)||'')!==text)storage.set('palLook.'+o,text)
   if((storage.get(lastKey)||'')!==text)storage.set(lastKey,text)
  }
  const sig=sigOf(v)
  // 浮动豚豚自己管样子（buddy.js），这里不碰。
  for(const m of document.querySelectorAll('.ttMascot[data-look]'))if(m.dataset.look!==sig&&!m.closest('.ttBuddy'))m.outerHTML=tunyaMascot(m.dataset.state)
 }
 setInterval(tick,800)

 // ---- 游来游去 ----
 // far：游到最远时缩到多小；least：为了不挡字最小能缩到多少；sink：能往水里沉多少（按身高）；rise：能往上浮多少。
 const kinds={
  launch:{far:.42,least:.34,sink:.18,rise:.05,speed:34,say:true},
  send:{far:1,least:.9,sink:0,rise:.03,speed:26,say:false}
 }
 const spots=new Map()   // 每个 data-roam 一份位置，页面重画后接着游
 const bound=new Set()
 const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
 const rand=(a,b)=>a+Math.random()*(b-a)
 const ease=p=>.5-Math.cos(Math.PI*p)/2
 function spot(key){
  if(!spots.has(key))spots.set(key,{dx:0,dy:0,s:1,lean:0,trip:null,restUntil:performance.now()+1200,drag:null,dropped:-1e9,geo:null})
  return spots.get(key)
 }
 // 量一下：画面多大、豚豚原位、哪些地方有字。
 function measure(el){
  const lane=el.offsetParent
  if(!lane||!el.offsetWidth)return null
  const box=lane.getBoundingClientRect(),walls=[],range=document.createRange()
  for(const c of lane.children){
   if(c===el||c.contains(el)||c.namespaceURI==='http://www.w3.org/2000/svg')continue
   range.selectNodeContents(c)
   for(const r of range.getClientRects())if(r.width>1&&r.height>1)walls.push({l:r.left-box.left-8,t:r.top-box.top-5,r:r.right-box.left+8,b:r.bottom-box.top+5})
  }
  return {W:lane.clientWidth,H:lane.clientHeight,w:el.offsetWidth,h:el.offsetHeight,x0:el.offsetLeft,y0:el.offsetTop,walls}
 }
 // 豚豚（含耳朵、帽子、跳起来的高度）在画面里占的地方；缩放以脚底中间为准。
 function body(g,dx,dy,s){
  const cx=g.x0+g.w/2+dx,bottom=g.y0+g.h+dy,w=g.w*s,h=g.h*s
  return {l:cx-w*.43,r:cx+w*.43,t:bottom-h*1.02,b:bottom-h*.04}
 }
 const hit=(a,b)=>a.l<b.r&&a.r>b.l&&a.t<b.b&&a.b>b.t
 function inside(g,c,dx,dy,s){
  const b=body(g,dx,dy,s)
  return b.l>=0&&b.r<=g.W&&b.t>=0&&g.y0+g.h+dy<=Math.max(g.y0+g.h,g.H)+c.sink*g.h*s&&!g.walls.some(w=>hit(b,w))
 }
 // 越往左越远、越小（只有登录页这么画）。
 function depth(g,c,dx){
  if(c.far>=1)return 1
  const span=Math.max(1,g.x0+g.w/2-g.W*.2)
  return 1-(1-c.far)*Math.min(1,Math.max(0,-dx/span))
 }
 // 这个位置能放多大：先按远近，再为了不挡字往小缩；缩到最小还挡就是放不下（0）。
 function fit(g,c,dx,dy){
  for(let s=depth(g,c,dx);s>=c.least-1e-6;s-=.03)if(inside(g,c,dx,dy,s))return s
  return 0
 }
 // 把画面按 6 像素一格过一遍，找出放得下的地方；随便挑一个离现在远一点的（near：挑最近的）。
 function pick(st,g,c,near=false){
  const ok=[]
  // 往右最多比原位多 6%（再右就出画面了），往左可以一直游到画面左边。
  for(let dx=g.W*.1-g.x0-g.w/2;dx<=g.w*.06;dx+=6)for(const k of [0,.5,1]){
   const dy=-c.rise*g.h+(c.rise*g.h+c.sink*g.h*.6)*k,s=fit(g,c,dx,dy)
   if(s)ok.push({dx,dy,s,d:Math.hypot(dx-st.dx,dy-st.dy)})
  }
  if(!ok.length)return {dx:0,dy:0,s:1}
  if(near)return ok.reduce((a,b)=>b.d<a.d?b:a)
  // 多数时候在近处（大）游，偶尔游远；游远了下一趟多半回来，让主人看清自己的豚豚。
  const away=ok.filter(x=>x.d>28),near_=away.filter(x=>x.s>=.75),far_=away.filter(x=>x.s<.75)
  const big=Math.random()<(st.s<.75?.8:.65)
  const list=(big?near_:far_).length?(big?near_:far_):away.length?away:ok
  return list[Math.floor(Math.random()*list.length)]
 }
 function show(el,st){
  el.style.transform='translate('+st.dx.toFixed(1)+'px,'+st.dy.toFixed(1)+'px) rotate('+st.lean.toFixed(2)+'deg) scale('+st.s.toFixed(3)+')'
  el.style.setProperty('--ttS',st.s.toFixed(3))
 }
 function hop(el,trick){
  const m=el.querySelector('.ttMascot')
  if(!m||calm())return
  m.classList.remove('ttBoing');void m.offsetWidth;m.classList.add('ttBoing')
  const pose=trick&&m.querySelector('.pwPose')
  if(pose){pose.classList.add('pwEncore');setTimeout(()=>pose.classList.remove('pwEncore'),2300)}
 }
 // 路线分两段，保证一路不挡字（字都在豚豚上方或左边）：
 // 要变小——先在原地往远处缩、往水里沉，再平着游过去；要变大——先平着游回来，到了再长大、浮上来。
 function go(st,to,c,fast=1){
  const a={dx:st.dx,dy:st.dy,s:st.s}
  const leg=(from,dest)=>({from,dest,dur:Math.max(500,(Math.abs(dest.dx-from.dx)/c.speed*1000+Math.abs(dest.s-from.s)*1400+Math.abs(dest.dy-from.dy)*12)/fast)})
  const legs=Math.abs(to.s-a.s)<.02?[leg(a,to)]:to.s<a.s?[leg(a,{dx:a.dx,dy:to.dy,s:to.s}),leg({dx:a.dx,dy:to.dy,s:to.s},to)]:[leg(a,{dx:to.dx,dy:a.dy,s:a.s}),leg({dx:to.dx,dy:a.dy,s:a.s},to)]
  st.trip={legs:legs.filter(l=>l.dur>500||Math.abs(l.dest.dx-l.from.dx)+Math.abs(l.dest.dy-l.from.dy)+Math.abs(l.dest.s-l.from.s)>.5),t0:performance.now()}
  if(!st.trip.legs.length)st.trip=null
 }
 function step(el,now){
  const st=spot(el.dataset.roam),c=kinds[el.dataset.roam]
  if(!c||st.drag)return
  if(st.trip){
   const t=st.trip,l=t.legs[0],p=Math.min(1,(now-t.t0)/l.dur),e=ease(p),swim=Math.abs(l.dest.dx-l.from.dx)>4
   st.dx=l.from.dx+(l.dest.dx-l.from.dx)*e
   st.s=l.from.s+(l.dest.s-l.from.s)*e
   st.dy=l.from.dy+(l.dest.dy-l.from.dy)*e+(swim&&p<1?Math.sin(now/150)*1.5*st.s:0)
   st.lean=swim?Math.sign(l.dest.dx-l.from.dx)*5*Math.sin(Math.PI*p):0
   show(el,st)
   if(p<1)return
   t.legs.shift();t.t0=now
   if(t.legs.length)return
   st.trip=null;st.lean=0;Object.assign(st,{dx:l.dest.dx,dy:l.dest.dy,s:l.dest.s});show(el,st)
   const r=Math.random()
   if(r<.55)hop(el,r<.25)
   st.restUntil=now+rand(1300,3200)
   return
  }
  if(calm()||now<st.restUntil)return
  st.geo=measure(el)
  if(st.geo)go(st,pick(st,st.geo,c),c)
 }
 let raf=0
 function loop(now){
  raf=0
  for(const el of bound){
   if(!el.isConnected){bound.delete(el);continue}
   step(el,now)
  }
  if(bound.size)raf=requestAnimationFrame(loop)
 }
 // 说一句：装扮过的报名字；还是豚伢的提醒去换装。
 function say(el){
  const v=look()
  el.querySelector('.ttSay')?.remove()
  const b=document.createElement('span')
  b.className='ttSay';b.setAttribute('aria-hidden','true')
  b.textContent=v?'我是'+(v.name||'你的豚豚'):account?'去「我的」给我换装':'登录后给我换装'
  el.append(b)
  setTimeout(()=>b.remove(),1900)
 }
 function bind(el){
  if(el.dataset.roamOn)return
  el.dataset.roamOn='1'
  const key=el.dataset.roam,c=kinds[key]
  if(!c)return
  const st=spot(key)
  st.geo=null;st.drag=null
  // 页面重画是新的元素：接着上次的位置和路线，不跳回原位。
  show(el,st)
  el.addEventListener('pointerdown',e=>{
   if(e.button>0)return
   st.drag={id:e.pointerId,x:e.clientX,y:e.clientY,dx:st.dx,dy:st.dy,at:performance.now(),moved:false}
   try{el.setPointerCapture(e.pointerId)}catch{}
  })
  el.addEventListener('pointermove',e=>{
   const d=st.drag
   if(!d||e.pointerId!==d.id)return
   if(!d.moved&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<=8)return
   if(!d.moved){d.moved=true;st.trip=null;st.lean=0;el.classList.add('ttHeld')}
   const g=st.geo=measure(el)
   if(!g)return
   let dx=d.dx+e.clientX-d.x,dy=d.dy+e.clientY-d.y
   const s=depth(g,c,dx)
   // 拖的时候也不出画面。
   const b=body(g,dx,dy,s)
   if(b.l<0)dx-=b.l;if(b.r>g.W)dx-=b.r-g.W
   if(b.t<0)dy-=b.t
   const lowest=Math.max(g.y0+g.h,g.H)+c.sink*g.h*s-(g.y0+g.h)
   dy=Math.min(dy,lowest)
   st.dx=dx;st.dy=dy;st.s=s;show(el,st)
  })
  const up=e=>{
   const d=st.drag
   if(!d||e.pointerId!==d.id)return
   st.drag=null;el.classList.remove('ttHeld')
   if(!d.moved){
    if(c.say&&e.type==='pointerup'&&performance.now()-d.at<500)say(el)
    return
   }
   st.dropped=performance.now()
   const g=st.geo=measure(el)
   if(!g)return
   // 放在字上面了：游回最近一个不挡字的地方；否则原地歇一会儿再游。
   const s=fit(g,c,st.dx,st.dy)
   if(s&&Math.abs(s-st.s)<.02){hop(el,false);st.restUntil=performance.now()+rand(1600,2600);return}
   const to=pick(st,g,c,true)
   if(calm()){Object.assign(st,{dx:to.dx,dy:to.dy,s:to.s});show(el,st);return}
   go(st,to,c,3)
  }
  el.addEventListener('pointerup',up)
  el.addEventListener('pointercancel',up)
  el.addEventListener('contextmenu',e=>e.preventDefault())
  bound.add(el)
  if(!raf)raf=requestAnimationFrame(loop)
 }
 // 刚拖完松手的那一下不算“点”（派单页那只点了会打开语音对话）。
 document.addEventListener('click',e=>{
  const el=e.target.closest?.('[data-roam]')
  if(el&&performance.now()-spot(el.dataset.roam).dropped<450){e.preventDefault();e.stopImmediatePropagation()}
 },true)
 function scan(){for(const el of document.querySelectorAll('[data-roam]:not([data-roam-on])'))bind(el)}
 new MutationObserver(scan).observe(document.body,{childList:true,subtree:true})
 // 转屏、窗口变宽变窄：回原位重新游。手机地址栏收起只改高度，不管它。
 let settle=0,width=innerWidth
 addEventListener('resize',()=>{clearTimeout(settle);settle=setTimeout(()=>{
  if(innerWidth===width)return
  width=innerWidth
  for(const st of spots.values())Object.assign(st,{dx:0,dy:0,s:1,lean:0,geo:null,trip:null})
  for(const el of bound)show(el,spot(el.dataset.roam))
 },150)})
 return {look,sigOf,tick,scan}
})();
function ttLook(){
 try{
  const v=PalStage.look()
  return v?{sig:PalStage.sigOf(v),name:v.name,html:PalWear.costume(v.outfit)}:null
 }catch{return null}
}
