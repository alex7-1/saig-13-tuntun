'use strict';
// 12 号页面：授权设置（#guard）、防护记录（#guardLog）、问问豚豚（#guardChat）。服务器在 city/guard.cjs。
// 入口按钮由第五线加在「我的豚豚」页（go:guard）。按钮用 data-g，表单用 data-guard，自己处理，不经过 events.js。
const Guard=(()=>{
 const S={data:null,busy:false,err:'',chat:[],to:''}
 const gb=(label,key,cls='',extra='')=>'<button type="button" data-g="'+key+'" class="'+cls+'" '+extra+'>'+label+'</button>'
 const hm=t=>new Date(t).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false})
 const day=t=>{const d=new Date(t);return (d.getMonth()+1)+'/'+d.getDate()+' '+hm(t)}
 const codes={greet:'打招呼',share:'说了能说的',closed:'没开放',deny:'拦下套话',topic:'拦下敏感话题',blocked:'拉黑拦下',mute:'自动暂停',rate:'太快被拦',
  ask:'来问主人',repeat:'重复请求',yes:'主人同意',no:'主人拒绝',block:'拉黑',free:'解除拉黑',other:'其他闲聊',fix:'改掉不能说的话'}
 const bad=['deny','topic','blocked','mute','rate','fix']
 async function load(force=false){
  if(S.busy&&!force)return
  S.busy=true
  const before=JSON.stringify(S.data)+S.err
  try{S.data=await api('guard',{do:'me'});S.err=''}catch(e){S.err=e.message}finally{S.busy=false}
  // 没变就不重画，免得冲掉还没保存的勾选
  if(before===JSON.stringify(S.data)+S.err)return
  // 问问豚豚页：只换对话那一块，正在输入的字不丢
  const box=document.getElementById('guardChatBox')
  if(screen==='guardChat'&&box){box.outerHTML=chatBox();return}
  if(['guard','guardLog','guardChat'].includes(screen)&&!typing())paint(true)
 }
 const typing=()=>{const a=document.activeElement;return a&&['INPUT','TEXTAREA','SELECT'].includes(a.tagName)&&a.closest('.guardPage')}
 const wait=()=>'<div class="card"><p class="sub">'+(S.err?esc(S.err)+' '+gb('再试','reload','link'):'正在读取…')+'</p></div>'
 const kindText=(d,ks)=>ks.map(k=>d.kinds[k]).join('、')
 function asks(d){
  if(!d.asks.length)return ''
  return section('等你决定','<small>'+d.asks.length+' 条</small>')+d.asks.map(a=>'<div class="card guardAsk"><div class="guardRow"><b>'+esc(a.who)+'</b><span class="guardTag warn">'+esc(kindText(d,a.kinds))+'</span></div>'+
   (a.text?'<p class="guardQuote">“'+esc(a.text)+'”</p>':'')+'<p class="hint">'+hm(a.until)+' 前不回就作废'+(a.canYes?'':'。位置一项都没打开，只能拒绝')+'</p>'+
   '<div class="two">'+gb('拒绝','no:'+a.id,'btn ghost')+gb('同意','yes:'+a.id,'btn',a.canYes?'':'disabled')+'</div></div>').join('')
 }
 function settings(){
  if(!S.data)return title('授权设置','pal')+wait()
  const d=S.data,p=d.prefs
  const row=(f,input)=>'<div class="guardField"><label class="guardCheck"><input type="checkbox" name="open" value="'+f+'" '+(p.open[f]?'checked':'')+'> '+esc(d.fields[f])+(d.place.includes(f)?' <small>每次先问我</small>':'')+'</label>'+input+'</div>'
  const own=(f,ph)=>row(f,'<input name="'+f+'" maxlength="20" value="'+esc(p[f])+'" placeholder="'+ph+'" aria-label="'+esc(d.fields[f])+'">')
  const from=(f,v)=>row(f,'<p class="hint">'+(v?esc(v):'还没填')+' · '+gb('去改','go:palPrefs','link')+'</p>')
  return title('授权设置','pal')+'<form class="guardPage" data-guard="prefs">'+asks(d)+
   section('可以说')+'<div class="card"><p class="sub">勾上才说。没勾的，豚豚说“主人没允许”。</p>'+
   own('building','如 7 号楼')+from('spot',d.from.spot)+from('free',d.from.free)+own('hobby','如 羽毛球')+own('club','如 摄影社')+'</div>'+
   section('永远不说')+'<div class="card"><div class="guardChips">'+d.never.map(x=>'<span class="guardTag">'+esc(x)+'</span>').join('')+'</div><p class="hint">这些不收、不存，谁问都不说，也不帮猜。</p></div>'+
   section('先问我')+'<div class="card"><div class="guardChips">'+Object.values(d.kinds).map(x=>'<span class="guardTag warn">'+esc(x)+'</span>').join('')+'</div><p class="hint">遇到这三类，豚豚先回“要问主人”，你点同意才回话。</p></div>'+
   section('防骚扰')+'<div class="card"><label for="gRate">每人每分钟最多</label><select id="gRate" name="rate">'+d.rates.map(n=>'<option value="'+n+'"'+(n===p.rate?' selected':'')+'>'+n+' 条</option>').join('')+'</select>'+
   '<label for="gWords">另外不聊的话题</label><input id="gWords" name="words" maxlength="80" value="'+esc(p.words.join('，'))+'" placeholder="用逗号隔开，如 前任，成绩">'+
   '<p class="hint">脏话、威胁、色情等本来就拦。10 分钟里连问 3 次不能说的，自动暂停 30 分钟。</p>'+gb('拉黑名单和记录','go:guardLog','link')+'</div>'+
   '<div class="error" role="alert"></div><button class="btn full" type="submit">保存</button></form>'
 }
 function logPage(){
  if(!S.data)return title('防护记录','guard')+wait()
  const d=S.data,stopped=d.log.filter(x=>bad.includes(x.code)).length
  const blocks=d.blocks.length?d.blocks.map(b=>'<div class="guardRow"><span>'+esc(b.who)+' <small>编号 '+b.other+'</small></span>'+(b.auto?'<small>暂停到 '+hm(b.until)+'</small>':'')+gb('解除','free:'+b.other,'link')+'</div>').join(''):'<p class="hint">没有拉黑谁。</p>'
  const items=d.log.length?d.log.map(x=>'<div class="guardRow"><span><b>'+esc(x.who)+'</b> <small>'+day(x.at)+'</small></span><span class="guardTag'+(bad.includes(x.code)?' warn':'')+'">'+esc(codes[x.code]||x.code)+(x.tag&&(x.code==='ask'||x.code==='yes'||x.code==='no')?' · '+esc(kindText(d,x.tag.split(','))):'')+'</span>'+
   (!['block','free'].includes(x.code)&&!d.blocks.some(b=>b.other===x.other&&!b.auto)?gb('拉黑','block:'+x.other,'link'):'')+'</div>').join(''):'<p class="hint">还没有人来问。</p>'
  return title('防护记录','guard')+'<div class="guardPage">'+asks(d)+
   '<div class="card"><p class="sub">最近 '+d.log.length+' 条，拦下 '+stopped+' 条。只记谁、几点、哪一类，不存原话。</p></div>'+
   section('拉黑名单')+'<div class="card">'+blocks+'<form class="guardInline" data-guard="block"><input name="target" inputmode="numeric" maxlength="9" placeholder="对方编号" aria-label="对方编号"><button class="btn mini" type="submit">拉黑</button></form></div>'+
   section('记录')+'<div class="card">'+items+'</div></div>'
 }
 function chatBox(){
  const sent=S.data?.sent||[]
  const lines=S.chat.map(m=>{const r=m.id?sent.find(x=>x.id===m.id):null
   return '<div class="guardMsg me">'+esc(m.q)+'</div><div class="guardMsg pig"><small>'+esc(m.to)+'的豚豚</small>'+esc(m.a)+'</div>'+(r&&r.state!=='wait'?'<div class="guardMsg pig"><small>主人回复后</small>'+esc(r.text)+'</div>':'')}).join('')
  return '<div id="guardChatBox" class="card guardChat"'+(lines?'':' hidden')+'>'+lines+'</div>'
 }
 function chatPage(){
  return title('问问豚豚','guard')+'<div class="guardPage"><div class="card"><p class="sub">对别的同学的豚豚说一句话。它只说主人允许的；花钱、见面、问位置要等对方主人点。</p></div>'+
   chatBox()+
   '<form class="card" data-guard="say"><label for="gTo">对方编号</label><input id="gTo" name="to" inputmode="numeric" maxlength="9" value="'+esc(S.to)+'" required>'+
   '<label for="gText">想问什么</label><input id="gText" name="text" maxlength="200" required placeholder="如 你喜欢什么？"><div class="error" role="alert"></div><button class="btn full" type="submit">发送</button></form></div>'
 }
 document.addEventListener('click',async e=>{
  const el=e.target.closest('button[data-g]');if(!el||el.disabled)return
  e.preventDefault()
  const [k,v]=el.dataset.g.split(':')
  if(k==='go'){setPage(v);load(true);return}
  if(k==='reload')return load(true)
  el.disabled=true
  try{
   if(k==='yes'||k==='no')S.data=await api('guard',{do:'decide',id:Number(v),yes:k==='yes'}),toast(k==='yes'?'已同意，豚豚已回话':'已拒绝')
   else if(k==='block'||k==='free')S.data=await api('guard',{do:'block',target:Number(v),on:k==='block'}),toast(k==='block'?'已拉黑':'已解除')
   paint(true)
  }catch(x){toast(x.message||'没办成，请再试',true)}finally{if(el.isConnected)el.disabled=false}
 })
 window.addEventListener('submit',async e=>{
  const f=e.target,kind=f.dataset?.guard;if(!kind)return
  e.preventDefault();e.stopImmediatePropagation()
  const fd=new FormData(f),err=f.querySelector('.error'),go=f.querySelector('button[type=submit]')
  if(err)err.textContent='';go.disabled=true
  try{
   if(kind==='prefs'){
    const open=Object.fromEntries(Object.keys(S.data.fields).map(k=>[k,fd.getAll('open').includes(k)]))
    S.data=await api('guard',{do:'prefs',prefs:{open,building:fd.get('building'),hobby:fd.get('hobby'),club:fd.get('club'),rate:Number(fd.get('rate')),words:fd.get('words')}})
    toast('已保存');paint(true)
   }else if(kind==='block'){
    S.data=await api('guard',{do:'block',target:Number(fd.get('target')),on:true});toast('已拉黑');paint(true)
   }else if(kind==='say'){
    S.to=String(fd.get('to')).trim()
    const q=String(fd.get('text')),r=await api('guard',{do:'say',to:Number(S.to),text:q})
    S.chat.push({q,a:r.text,to:r.to,id:r.id});if(S.chat.length>20)S.chat.shift()
    paint(true);document.getElementById('gText')?.focus()
   }
  }catch(x){if(err)err.textContent=x.message;else toast(x.message,true)}finally{if(go.isConnected)go.disabled=false}
 },true)
 const who=['account','scan']
 Shell.page('guard',{hash:'#guard',tab:'me',bar:true,who,render:()=>{if(!S.data&&!S.busy)load();return settings()}})
 Shell.page('guardLog',{hash:'#guardLog',tab:'me',bar:true,who,render:()=>{if(!S.data&&!S.busy)load();return logPage()}})
 Shell.page('guardChat',{hash:'#guardChat',tab:'me',bar:true,who,render:()=>{if(!S.data&&!S.busy)load();return chatPage()}})
 // 在这几页时每 5 秒取一次：主人看到新请求，问的人看到主人的决定
 setInterval(()=>{if(!document.hidden&&['guard','guardLog','guardChat'].includes(screen)&&account)load()},5000)
 return {load,state:S}
})();
