// 登录后读到本人在衣橱里的装扮（形象、颜色、衣服、头饰、挂件），就画本人的豚豚；没登录、扫码页、后台没有装扮时用豚伢原图。
// 主站还有 pal-stage.js 的 ttLook（H1218-01）：有它就先用它，登录页没账号时也画这台手机上次登录的那只；扫码页没有它，照旧按上面。
// 保留眨眼、脸红、轻跳、吐泡泡和在听、在想的状态。点击业务由外层按钮处理。
function tunyaOutfit(){
 try{return typeof Pal!=='undefined'&&typeof PalWear!=='undefined'&&Pal.state?.data?.prefs?.outfit||null}catch{return null}
}
function tunyaMascot(state='idle'){
 const mood=['listening','thinking','happy','confused'].includes(state)?state:'idle'
 const suit=tunyaOutfit(),stamp=suit?JSON.stringify(suit).replace(/[&"<>]/g,''):''
 const look=typeof ttLook==='function'?ttLook():null
 const own=look?look.html:suit?PalWear.costume(suit):''
 return '<span class="ttMascot'+(own?' ttOwn':'')+(look?' ttDressed':'')+'" data-state="'+mood+'" data-suit="'+stamp+'" data-look="'+(look?look.sig:'')+'" aria-hidden="true">'+
  '<span class="ttFloat"><span class="ttBody">'+
   (own||'<img src="/wuhan/img/avatar-256.png" width="256" height="288" alt="" draggable="false">'+
   '<i class="ttLid ttLeft"></i><i class="ttLid ttRight"></i>')+
   '<i class="ttCheek ttLeft"></i><i class="ttCheek ttRight"></i>'+
  '</span></span>'+
  '<span class="ttBubbles"><i></i><i></i><i></i><i></i><i></i><i></i></span>'+
  '<span class="ttMood"><i></i><i></i><i></i></span></span>'
}
// 装扮读到或换过以后，把页面上已经画好的旧头像换成本人的，状态不变。
function tunyaRefresh(){
 const suit=tunyaOutfit(),stamp=suit?JSON.stringify(suit).replace(/[&"<>]/g,''):''
 for(const m of document.querySelectorAll('.ttMascot'))if((m.dataset.suit||'')!==stamp){
  const box=document.createElement('span');box.innerHTML=tunyaMascot(m.dataset.state)
  m.replaceWith(box.firstChild)
 }
}

// 页面重新渲染会替换头像，用事件委托保持每次轻触都能重新弹起。
document.addEventListener('click',event=>{
 const mascot=event.target.closest?.('.ttMascot')
 if(!mascot||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return
 mascot.classList.remove('ttBoing')
 void mascot.offsetWidth
 mascot.classList.add('ttBoing')
},true)
document.addEventListener('animationend',event=>{
 if(event.animationName==='ttJump')event.target.closest('.ttMascot')?.classList.remove('ttBoing')
})
