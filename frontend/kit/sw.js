'use strict'
// No fetch handler or cache. All order information requires a live, authenticated request.
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()))
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
// 回执：只带服务器发来的一次性随机码，告诉后台“手机收到了”“点开了”。不带订单内容和身份。
function receipt(r,step){
 if(typeof r!=='string'||!/^[\w-]{22}$/.test(r))return Promise.resolve()
 return fetch(new URL('../api',self.location.href),{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-TT13':'1'},body:JSON.stringify({op:'alertSeen',r,step})}).catch(()=>{})
}
self.addEventListener('push',event=>{
 let m={}
 try{m=event.data.json()||{}}catch{}
 const type=['invite','near','open','test'].includes(m.type)?m.type:'open'
 const body={invite:'你有一条接单邀请，点开查看。',near:'附近有新单，点开查看。',open:'全校有新单，点开查看。',test:'测试提醒已收到。'}[type]
 const room=type==='invite'&&Number.isSafeInteger(m.room)&&m.room>0?m.room:0
 const r=typeof m.r==='string'?m.r:''
 event.waitUntil(Promise.all([self.registration.showNotification('豚豚互助',{body,icon:'/saig/13/small.png',tag:'tt13-'+type,renotify:true,data:{room,r},lang:'zh-CN'}),receipt(r,'got')]))
})
self.addEventListener('notificationclick',event=>{
 event.notification.close()
 const seen=receipt(event.notification.data?.r,'open')
 const url=new URL('./',self.location.href),id=event.notification.data?.room
 if(Number.isSafeInteger(id)&&id>0)url.searchParams.set('inbox',String(id))
 url.hash='take'
 event.waitUntil((async()=>{
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true})
  const view=windows.find(w=>new URL(w.url).pathname===url.pathname)
  if(view){
   try{await view.focus();view.postMessage({type:'inbox',room:id});return}catch{}
  }
  await self.clients.openWindow(url.href)
 })().finally(()=>seen))
})

