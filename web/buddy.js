'use strict';
// 普通账号和扫码身份的手机页都有；管理后台、调解员、登录页、离线练习没有。
// 按住能拖，松手贴到最近的左边或右边；位置按账号记在本机。点一下（移动不到 8 像素、不到 0.5 秒）
// 走现有的语音对话入口 kit:talk，打开就开始听；对话开着时藏起来（见 buddy.css）。
// 不盖底栏，也尽量不盖输入框和确认按钮：放下、页面重画、转屏、滚动停下后都会避开它们。
const Buddy=(()=>{
 const size=64,edge=8,tapMove=8,tapTime=500
 const avoidList='nav.tabbar,input:not([type=hidden]),textarea,select,button[type=submit],.foot button,.btn.full,.kit .primary,.kit button.wide,.kit .pickupGeo button,.kit .talkDock,#ttTalk,#ttFeedbackTab'
 let el=null,pos=null,drag=null,lastKey='',tapped=0,guard=null
 const key=()=>'buddy.v1.'+(sid||0)+'.'+role
 const wanted=()=>location.protocol!=='file:'&&!demo&&!!account&&!account.operator&&role!=='m'&&typeof hasDispatch==='function'&&hasDispatch()&&screen!=='admin'
 function load(){
  try{const v=JSON.parse(storage.get(key())||'null');if(v&&(v.side==='l'||v.side==='r')&&v.y>=0&&v.y<=1)return v}catch{}
  return {side:'r',y:.62}
 }
 function save(){storage.set(key(),JSON.stringify(pos))}
 // 能放的上下范围：页头下面到底栏上面。
 function bounds(){
  const bar=document.querySelector('nav.tabbar'),r=bar&&bar.getClientRects().length?bar.getBoundingClientRect():null
  const bottom=(r&&r.top>innerHeight/2?r.top:innerHeight)-edge-size
  const top=Math.min(64,Math.max(edge,bottom))
  return {top,bottom:Math.max(top,bottom)}
 }
 const xOf=side=>side==='l'?edge:innerWidth-size-edge
 // 新手指引开着时，当前圈的按钮（四周多让 8 像素，指引的框比按钮大 6 像素）。
 function guarded(){
  const r=guard?.()
  return r&&r.width?[{left:r.left-8,top:r.top-8,right:r.right+8,bottom:r.bottom+8,width:r.width+16,height:r.height+16}]:[]
 }
 function hits(x,y,extra=[]){
  const me={left:x-4,top:y-4,right:x+size+4,bottom:y+size+4}
  const rects=[...document.querySelectorAll(avoidList)].filter(n=>!el.contains(n)&&n.getClientRects().length).map(n=>n.getBoundingClientRect()).concat(extra,guarded())
  return rects.some(r=>r.width&&r.height&&r.left<me.right&&r.right>me.left&&r.top<me.bottom&&r.bottom>me.top)
 }
 // 从想放的位置起，上下找最近一个不挡东西的高度；两边都找不到就换另一边，再不行就原地放。
 function fit(side,y,extra=[]){
  const {top,bottom}=bounds()
  y=Math.min(bottom,Math.max(top,y))
  for(const s of [side,side==='l'?'r':'l']){
   for(let d=0;d<=bottom-top;d+=8){
    for(const t of [y-d,y+d])if(t>=top&&t<=bottom&&!hits(xOf(s),t,extra))return {side:s,top:t}
   }
  }
  return {side,top:y}
 }
 function put(extra=[]){
  if(!el||!pos||drag)return
  const {top,bottom}=bounds(),want=top+pos.y*Math.max(1,bottom-top)
  const f=fit(pos.side,want,extra)
  el.style.left=xOf(f.side)+'px';el.style.top=f.top+'px';el.dataset.side=f.side
 }
 function make(){
  el=document.createElement('button')
  el.type='button';el.id='ttBuddy';el.className='ttBuddy'
  el.setAttribute('aria-label','和豚豚语音对话（可拖动）')
  el.innerHTML=tunyaMascot()
  el.addEventListener('pointerdown',down)
  el.addEventListener('pointermove',move)
  el.addEventListener('pointerup',up)
  el.addEventListener('pointercancel',()=>{if(drag){drag=null;el.classList.remove('dragging');put()}})
  // 手指和鼠标：pointerup 判定是“点”后，在紧跟的 click 里打开，让这次 click 落在豚豚自己身上；
  // 若在 pointerup 里就打开，豚豚随即藏起，这次 click 会落到下面的页面上，把刚开的对话关掉。
  // 键盘、读屏：回车或空格触发的 click 没有坐标（detail 为 0），直接打开。
  el.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();if(e.detail===0||Date.now()-tapped<800){tapped=0;talk()}})
  el.addEventListener('contextmenu',e=>e.preventDefault())
  document.body.appendChild(el)
 }
 function down(e){
  if(e.button>0)return
  const r=el.getBoundingClientRect()
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,dx:e.clientX-r.left,dy:e.clientY-r.top,at:Date.now(),moved:false}
  try{el.setPointerCapture(e.pointerId)}catch{}
 }
 function move(e){
  if(!drag||e.pointerId!==drag.id)return
  if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<=tapMove)return
  drag.moved=true;el.classList.add('dragging')
  const {top,bottom}=bounds()
  el.style.left=Math.min(innerWidth-size-edge,Math.max(edge,e.clientX-drag.dx))+'px'
  el.style.top=Math.min(bottom,Math.max(top,e.clientY-drag.dy))+'px'
 }
 function up(e){
  if(!drag||e.pointerId!==drag.id)return
  const d=drag;drag=null;el.classList.remove('dragging')
  const far=d.moved||Math.hypot(e.clientX-d.x,e.clientY-d.y)>tapMove
  if(!far&&Date.now()-d.at<=tapTime){tapped=Date.now();return}
  tapped=0
  if(!far){put();return}
  // 松手：贴最近的一边，高度换成比例记下（转屏后还在屏幕里）。
  const r=el.getBoundingClientRect(),side=r.left+size/2<innerWidth/2?'l':'r'
  const f=fit(side,r.top),{top,bottom}=bounds()
  pos={side:f.side,y:+((f.top-top)/Math.max(1,bottom-top)).toFixed(4)};save();put()
 }
 // 语音对话正忙（比如正在录音、正在提交）时 kit/talk.js 不接、也不提示。
 // 这里在 1.5 秒内每 0.15 秒再试一次，还打不开就说一声，免得像没反应。
 let trying=0
 function talk(){
  if(document.getElementById('ttTalk')||trying)return
  if(sheet.open)sheet.close()
  let n=0
  const attempt=()=>{
   if(document.getElementById('ttTalk')){trying=0;return}
   if(n++>=10){trying=0;toast('豚豚在忙，稍后再点');return}
   delivery.dispatch('talk')
   // 打开了就停，不再排下一次（否则刚关掉的对话会被重新打开）。
   trying=document.getElementById('ttTalk')?0:setTimeout(attempt,150)
  }
  attempt()
 }
 // 每次重画页面后调用：该显示就显示，换了账号就读那个账号的位置。
 function sync(){
  tunyaRefresh()
  const on=wanted()
  if(!on){el?.remove();el=null;return}
  if(!el||!el.isConnected)make()
  const suit=Pal.state.data?.prefs?.outfit,stamp=suit?JSON.stringify(suit):''
  if((el.dataset.suit||'')!==stamp){
   el.dataset.suit=stamp
   el.innerHTML=suit?PalWear.costume(suit):tunyaMascot()
  }
  const k=key()
  if(k!==lastKey||!pos){lastKey=k;pos=load()}
  put()
 }
 let settle=0
 const later=()=>{clearTimeout(settle);settle=setTimeout(()=>{if(el)put()},180)}
 addEventListener('resize',later);addEventListener('orientationchange',later)
 addEventListener('scroll',later,{passive:true})
 new MutationObserver(()=>requestAnimationFrame(sync)).observe(document.getElementById('root'),{childList:true})
 return {
  sync,
  shown:()=>!!el&&el.isConnected&&!!el.getClientRects().length,
  // 新手指引圈别的按钮时，豚豚让开那块地方。
  // 指引开着时给一个“现在圈的按钮在哪”的函数，之后每次摆位置（含滚动、重画后）都让开它；指引结束传 null。
  avoid:fn=>{guard=typeof fn==='function'?fn:null;if(el)put()},
  reset:()=>{storage.set(key(),'');pos=null;sync()}
 }
})();
