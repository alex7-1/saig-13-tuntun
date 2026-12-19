'use strict';
// 新手指引：在真实页面上圈出按钮，一步一步点。可跳过，「我的 → 帮助 → 新手指引」能重看。
// 看过的按账号（服务器 tutorial 标记）和本机（本浏览器、本身份）记住，不重复弹。
// 不在指引里申请定位、提醒等授权：只说一句为什么，等同学真点那个按钮时再问。
// 其他子线可用 Guide.flow(名字, 步骤) 换掉或新增一套步骤，见 docs/统合/统合-接入说明.md。
const Guide=(()=>{
 // 每步：at 要圈的元素（选择器或函数，找不到就居中显示）、h 标题（2～6 字）、p 一句话、
 // tap:true 要同学点圈住的按钮才往下走、skip() 为真时跳过这步、go() 进这步前先切到对应页面。
 // hot 可写成 {h,p}：能用豚豚找人时换成这句；不能用时照原来的 h、p。
 // hot:true 是要突出的一步（12-19 本人：“指引界面要突出豚豚找人”）：提示框橙色、标“推荐”，按钮「去找人」直接进找人页。
 const tab=k=>'nav.tabbar [data-k="go:'+k+'"]'
 const palOk=()=>typeof Pal==='object'&&!!Pal.entry()
 const flows={
  choose:[{h:'先选一个',p:'以后随时能换',choose:true}],
  send:[
   {at:tab('send'),h:'点这里派单',tap:true,skip:()=>screen==='home'&&delivery.mode()==='send'},
   {at:'.palEntry',h:'让豚豚找人',p:'说一句话，豚豚先问最合适的 3 位',go:'send',hot:true,skip:()=>!palOk()},
   {at:'.kit #words',h:'也能自己派',p:'打字，或点豚伢说话',go:'send'},
   {at:'.kit [data-a="wallet"]',h:'积分在这',p:'派单先冻结，收到再放款',go:'send'},
   {at:tab('orders'),h:'单子都在这',p:'进度和留言都看这里'},
   {at:'#ttBuddy',h:'点我说话',p:'按住能拖走，点一下就开始说',skip:()=>!Buddy.shown()},
   {h:'去派第一单',p:'「我的」里能重看',end:true,hot:{h:'让豚豚找人',p:'说一句话，豚豚替你去问'}}
  ],
  take:[
   {at:tab('take'),h:'点这里接单',tap:true,skip:()=>screen==='home'&&delivery.mode()==='take'},
   {at:'.kit [data-a="point"]',h:'选接单点',p:'附近的单先给你',go:'take'},
   {at:'.kit [data-a="locate"]',h:'开定位',p:'只用来排附近的单，点时再问',go:'take'},
   {at:'.kit [data-a="alerts"]',h:'锁屏提醒',p:'有新单手机会响，点时再开',go:'take'},
   {at:()=>document.querySelector('.kit .chips')||document.querySelector('.kit .runner'),h:'挑一单',p:'先接先得',go:'take'},
   {h:'豚豚会来问你',p:'有人找你帮忙，底部会响铃',skip:()=>!palOk()},
   {at:tab('orders'),h:'单子都在这',p:'送达后等对方确认'},
   {at:'#ttBuddy',h:'点我说话',p:'按住能拖走，点一下就开始说',skip:()=>!Buddy.shown()},
   {h:'去接第一单',p:'「我的」里能重看',end:true}
  ],
  mediate:[
   {at:()=>document.querySelector('#root .section')||null,h:'这是调解台',p:'申请调解的单在这里'},
   {at:tab('orders'),h:'争议单',p:'全部争议都在这'},
   {h:'开始处理',p:'「我的」里能重看',end:true}
  ],
  admin:[
   // 后台线的新工作台（2026-12-18）：电脑左侧菜单、手机顶部一行；总览是几格数字。
   {at:'.deskLinks',h:'管理后台',p:'查单、积分、调解都在这'},
   {at:()=>document.querySelector('.deskMain .kpis')||document.querySelector('.deskMain .section'),h:'今日总览',p:'先看要处理的事'},
   {h:'开始吧',p:'右上角能退出',end:true}
  ]
 }
 let name='',i=0,layer=null,offer=false
 const key=()=>'guide.v1.'+(sid||0)+'.'+role
 const kind=()=>Shell.identity().kind
 function flowName(){
  const k=kind()
  if(k==='mediator')return 'mediate'
  if(k==='admin')return 'admin'
  if(k==='scan')return account.side
  return hasDispatch()?'choose':''
 }
 function seen(){
  const v=storage.get(key())
  if(v==='done')return true
  if(v)return false
  return kind()==='account'&&!!account?.tutorial
 }
 function remember(){
  storage.set(key(),'done')
  if(kind()==='account'&&!account.tutorial){account.tutorial=true;api('tutorial').catch(()=>{})}
 }
 // 进门时调用。返回 true 表示已经开始或已给出提示。
 function auto(){
  if(location.protocol==='file:'||demo||!account||seen())return false
  // 12-19 本人定：开头的新手指引“弹一次，以后不再弹”，手机和扫码进来也一样（D-044，取代 D-042 里手机不弹那条）。看完或跳过记到账号。
  const saved=storage.get(key())||''
  const m=/^run:(\w+):(\d+)$/.exec(saved)
  if(m&&flows[m[1]]){start(m[1],Number(m[2]));return true}
  const f=flowName()
  if(!f)return false
  // 扫码身份不挡住大厅（D-005）：先在页面里放一条“跟我走一遍”，点了再开始。
  if(kind()==='scan'){offer=true;paint(true);return true}
  // 从扫码链接 ?side=send / ?side=take 登录进来的，已经选好了那边，直接走那边的指引。
  if(f==='choose'&&typeof pendingSide==='string'&&flows[pendingSide]&&screen==='home'){const s=pendingSide;pendingSide='';start(s);return true}
  start(f);return true
 }
 function start(f,at=0){
  offer=false
  if(!flows[f])return
  name=f;i=at;show()
 }
 function replay(){start(flowName()||'choose')}
 function stop(done=true){
  if(done)remember()
  name='';i=0;offer=false
  layer?.remove();layer=null
  document.body.classList.remove('guiding');buddyGuard(null)
 }
 function target(step){
  const el=typeof step.at==='function'?step.at():step.at?document.querySelector(step.at):null
  return el&&el.getClientRects().length?el:null
 }
 function show(){
  const steps=flows[name]
  // 刷新时页面可能还没画出悬浮按钮。先按当前角色同步，再决定要不要跳过。
  if(steps[i]?.at==='#ttBuddy'&&!Buddy.shown())Buddy.sync()
  while(steps[i]?.skip?.())i++
  const step=steps[i]
  if(!step){stop();return}
  storage.set(key(),'run:'+name+':'+i)
  if(step.go&&!(screen==='home'&&delivery.mode()===step.go)){takeShortcut(step.go);setTimeout(draw,60)}
  else draw()
 }
 function draw(){
  if(!name)return
  const steps=flows[name],step=steps[i]
  if(!layer){
   layer=document.createElement('div');layer.id='ttGuide';layer.className='ttGuide'
   layer.innerHTML='<div class="ttHole"></div><div class="ttTip" role="dialog" aria-modal="false" aria-labelledby="ttGuideTitle"></div>'
   document.body.appendChild(layer);document.body.classList.add('guiding')
  }
  const count=steps.filter(s=>!s.choose&&!s.end).length,no=steps.slice(0,i+1).filter(s=>!s.choose&&!s.end).length
  const tip=layer.querySelector('.ttTip')
  // 「去找人」同时带 data-p：指引先收起，再由 pal.js 照常打开找人页
  const hot=!!step.hot&&palOk(),goPal='<button type="button" class="btn ttHot" data-k="guideGo" data-p="go:palAsk">'+ic('send',18)+'去找人</button>'
  const buttons=step.choose?btn(ic('send',18)+'我要派单','guidePick:send','btn')+btn(ic('bike',18)+'我要接单','guidePick:take','btn'):
   hot?btn(step.end?'完成':'下一步','guideNext','link')+goPal:
   step.end?btn('完成','guideNext','btn'):step.tap?'':btn('下一步','guideNext','btn')
  // 第一屏最上面一个橙色「让豚豚找人」，点了直接走派单那边、停在找人卡上
  const top=step.choose&&palOk()?'<button type="button" class="btn ttHot ttPal" data-k="guidePick:pal">让豚豚找人<small>说一句话，它帮你问人</small></button>':''
  tip.classList.toggle('hot',hot)
  tip.innerHTML='<div class="ttStep">'+(step.choose||step.end?'新手指引':no+' / '+count)+(hot&&!step.end?'<b class="ttTag">推荐</b>':'')+'</div><h2 id="ttGuideTitle">'+esc(hot&&step.hot.h||step.h)+'</h2>'+(step.p?'<p>'+esc(hot&&step.hot.p||step.p)+'</p>':'')+top+'<div class="ttRow">'+(step.end?'':btn('跳过','guideSkip','link'))+'<span class="ttBtns">'+buttons+'</span></div>'
  place()
 }
 function place(){
  if(!layer||!name)return
  const step=flows[name][i],el=step&&!step.choose&&!step.end?target(step):null
  const hole=layer.querySelector('.ttHole'),tip=layer.querySelector('.ttTip')
  // 只有不圈按钮的步（先选一个、最后一步）才压暗整屏；要圈的按钮找不到时（别的线改了页面），
  // 只在底部放提示框，不挡页面。
  const lost=!el&&!!step?.at&&!step.choose&&!step.end
  layer.classList.toggle('center',!el&&!lost);layer.classList.toggle('loose',lost)
  if(!el){hole.removeAttribute('style');tip.removeAttribute('style');buddyGuard(null);return}
  // 豚豚在转屏时会重新靠边。先让它归位，再量位置。
  if(el.id==='ttBuddy')buddyGuard(null)
  tip.style.maxHeight=''
  const fixed=getComputedStyle(el.closest('nav.tabbar')||el).position==='fixed',pad=6,gap=innerHeight<=440?8:12
  const roomBelow=r=>innerHeight-8-r.bottom-pad-gap,roomAbove=r=>r.top-pad-gap-8
  let r=el.getBoundingClientRect(),h=tip.offsetHeight
  // 先尝试把按钮滚到提示框下面。横屏高度不足时，选剩余空间大的一侧，长提示可以滚动。
  if(!fixed&&(r.top<0||r.bottom>innerHeight-70||Math.max(roomAbove(r),roomBelow(r))<h)){
   const top=Math.max(8,Math.min(h+pad+gap+14,innerHeight-r.height-70))
   scrollBy({top:r.top-top,behavior:'instant'});r=el.getBoundingClientRect()
  }
  const down=roomBelow(r)>=h||roomBelow(r)>roomAbove(r),room=down?roomBelow(r):roomAbove(r)
  if(room<h&&room>0){tip.style.maxHeight=Math.floor(room)+'px';h=tip.offsetHeight}
  Object.assign(hole.style,{left:r.left-pad+'px',top:r.top-pad+'px',width:r.width+pad*2+'px',height:r.height+pad*2+'px'})
  tip.style.top=(down?r.bottom+pad+gap:Math.max(8,r.top-pad-gap-h))+'px'
  tip.style.left='';tip.style.bottom=''
  if(el.id!=='ttBuddy')buddyGuard(()=>el.isConnected?el.getBoundingClientRect():null)
 }
 const buddyGuard=fn=>{if(typeof Buddy==='object')Buddy.avoid(fn)}
 function next(){
  if(!name)return
  if(flows[name][i]?.end){stop();return}
  i++;show()
 }
 // 页面重画、滚动、转屏后重新对准。
 new MutationObserver(()=>{if(name)requestAnimationFrame(place)}).observe(document.getElementById('root'),{childList:true,subtree:true})
 addEventListener('resize',()=>place());addEventListener('scroll',()=>{if(name)requestAnimationFrame(place)},{passive:true})
 // 拖动豚豚后也跟到它停下的位置，不截走本来的拖动手势。
 const followBuddy=e=>{if(name&&flows[name][i]?.at==='#ttBuddy'&&e.target.closest?.('#ttBuddy'))requestAnimationFrame(place)}
 for(const event of ['pointermove','pointerup','pointercancel'])document.addEventListener(event,followBuddy,{passive:true})
 document.addEventListener('click',e=>{
  const b=e.target.closest('[data-k^="guide"]')
  if(b){
   const [k,v]=b.dataset.k.split(':')
   if(k==='guideNext')next()
   else if(k==='guideSkip'||k==='guideNo')stop()
   else if(k==='guidePick'&&v==='pal'){name='send';i=flows.send.findIndex(s=>s.hot&&!s.end);show()}
   else if(k==='guidePick'){name=v;i=0;show()}
   else if(k==='guideGo')stop()
   else if(k==='guide'){if(sheet.open)sheet.close();replay()}
   if(k==='guideNo')paint(true)
   return
  }
  // 要同学亲手点的那步：点到圈住的按钮就往下走。
  const step=name&&flows[name][i]
  if(step?.tap){const el=target(step);if(el&&el.contains(e.target))setTimeout(next,80)}
 },true)
 // 扫码身份的一条轻提示，放在大厅页顶部，不挡操作。
 function banner(){
  if(!offer||name)return ''
  return '<div class="ttOffer"><span>'+ic('hint',18)+'第一次来？</span>'+btn('带我走一遍','guide','btn mini')+btn('不用了','guideNo','link')+'</div>'
 }
 function flow(n,steps){
  if(!/^[a-z][a-zA-Z0-9]*$/.test(n)||!Array.isArray(steps))throw Error('指引名只能用英文字母和数字，步骤要是数组')
  flows[n]=steps
 }
 return {auto,start,replay,stop,banner,flow,flows,seen,active:()=>name,step:()=>i}
})();
