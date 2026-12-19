// 进入派单、接单或我的订单。订单操作仍由本人确认。
// current：现在在派单（send）还是接单（take）。同一个账号一键切换，亮着的是现在这边（2026-12-18 用户要求）。
function tunyaGuides(labels = [],publicEntry=false,current='') {
 const defaults = ['我要派单', '我要接单', '查我的单']
 const art = [
  '<path fill="#3082f6" d="M2.3 9.5 21 2c.8-.3 1.5.4 1.2 1.2l-7.5 18.5c-.3.8-1.4.8-1.8.1l-3.8-7.2-7-3.3c-.8-.4-.7-1.5.2-1.8Z"/><path fill="#1459c8" d="M9.1 14.6 21.8 2.4l-7 19.3c-.4.8-1.5.8-1.9.1Z"/><path fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" d="m9.4 14.3 7.9-7.7"/>',
  '<circle cx="12" cy="12" r="10.5" fill="#ed780c"/><path stroke="#fff" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round" fill="none" d="m6.7 12.4 3.6 3.6 7.2-7.6"/>',
  '<rect x="3.5" y="2.5" width="17" height="20" rx="3.5" fill="#07897d"/><rect x="8" y="1" width="8" height="4" rx="1.5" fill="#46cabb"/><path stroke="#fff" stroke-width="1.9" stroke-linecap="round" d="M7.5 9h9m-9 4h9m-9 4h5"/>'
 ]
 return '<div class="ttGuides" role="group" aria-label="互助入口">' + defaults.map((fallback, i) => {
  const label = typeof labels?.[i] === 'string' && labels[i].trim() || fallback
  const safe = label.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  // 登录页（publicEntry 为 'login'）只换登录标题，登录后落到对应页；扫码页 live.html 仍指向旧链接，打开后同样先登录。
  const links=publicEntry==='login'?['#send','#take','#orders']:['/saig/13/?side=send','/saig/13/?side=take','/saig/13/#orders']
  const on=i<2&&current?(current===(i?'take':'send')):null
  const open=publicEntry?'<a href="'+links[i]+'">':'<button type="button" data-a="guide:'+i+'"'+(on===null?'':' aria-pressed="'+on+'"'+(on?' class="on"':''))+'>'
  return open+'<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">' + art[i] + '</svg><span>' + safe + '</span>'+(publicEntry?'</a>':'</button>')
 }).join('') + '</div>'
}
