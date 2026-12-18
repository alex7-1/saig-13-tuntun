'use strict'
// No fetch handler or cache. All order information requires a live, authenticated request.
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()))
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
self.addEventListener('push',event=>{
 let m={}
 try{m=event.data.json()||{}}catch{}
 const type=['invite','near','open','test'].includes(m.type)?m.type:'open'
 const body={invite:'你有一条接单邀请，点开查看。',near:'附近有新单，点开查看。',open:'全校有新单，点开查看。',test:'测试提醒已收到。'}[type]
 const room=type==='invite'&&Number.isSafeInteger(m.room)&&m.room>0?m.room:0
 event.waitUntil(self.registration.showNotification('豚豚互助',{body,icon:'/saig/13/small.png',tag:'tt13-'+type,renotify:true,data:{room},lang:'zh-CN'}))
})
self.addEventListener('notificationclick',event=>{
 event.notification.close()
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
 })())
})

