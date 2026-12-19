'use strict'
// 豚豚圆桌和衣橱试听统一用小Q童声（D-031），和豚豚助手同一个声音：每句话请服务端合成，只发要读的那句文字。
// 合成不了或今天读够了就只显示文字，不换成手机自带的声音。表情、嘴型和逐句高亮照 D-028 的做法。
const PalCast=(()=>{
 const key='tt13.round.muted.v1'
 let muted=false,armed=false,ctx,session,last='',blocked=false,spent=false,misses=0
 try{muted=localStorage.getItem(key)==='1'}catch{}
 const off=()=>document.hidden||!!document.querySelector('#ttTalk[open],#ttTalk:not(dialog),#sheet[open]')
 const running=()=>!!ctx&&ctx.state==='running'
 function prepare(){
  const AC=window.AudioContext||window.webkitAudioContext
  if(!AC){blocked=true;return}
  try{
   if(!ctx||ctx.state==='closed')ctx=new AC()
   if(!running())ctx.resume().then(refresh,()=>{blocked=true;refresh()})
   blocked=false
  }catch{blocked=true}
 }
 const active=()=>armed&&!muted&&!blocked&&!spent
 // 解码要有播放器；只建一个，不动“重试”状态。播放前由 prepare 在点按时唤醒。
 function ensure(){
  const AC=window.AudioContext||window.webkitAudioContext
  try{if(AC&&(!ctx||ctx.state==='closed'))ctx=new AC()}catch{}
 }
 function mood(m){
  if(!m)return 'idle'
  const b=m.body||{}
  if(b.beat)return b.beat
  if(m.type==='task.decline'||m.type==='task.cancel')return 'sorry'
  // D-029 的新动作：卖完了吃惊、换好了高兴、等主人想一想；约时间接话；合单省分劝一劝
  if(m.type==='task.swap')return b.kind==='done'?'happy':['need','none'].includes(b.kind)?'surprise':'ponder'
  if(m.type==='task.meet'&&b.kind==='time')return 'reply'
  if(m.type==='task.bundle'&&b.off)return 'encourage'
  if(m.type==='task.counter'&&b.reason?.length)return 'plead'
  if(b.needs||b.rebid&&m.type==='task.chat')return 'ponder'
  if(b.deal||['task.confirm','task.accept'].includes(m.type))return 'happy'
  if(m.type==='task.haggle')return m.from.me?'plead':'reply'
  if(m.type==='task.counter'||m.type==='task.bundle')return 'bid'
  if(m.type==='task.offer')return 'hello'
  if(m.type==='task.screen'||/想想|再算|稍等|问问|等一下|核对|算算/.test(m.text))return 'ponder'
  if(/这么|哇|哎呀|真的|太贵|怎么会/.test(m.text))return 'surprise'
  if(/能不能|拜托|帮帮|好不好|再少|便宜/.test(m.text))return 'plead'
  if(/谢谢|太好|好嘞|好呀|成交|没问题/.test(m.text))return 'happy'
  return 'reply'
 }
 const parts=text=>String(text||'').match(/[^，。！；？、…～!?\n]*[，。！；？、…～!?\n]+|[^，。！；？、…～!?\n]+/g)||[]
 // 钟点读成“12点30分”，箭头读成“到”；不改别的字。
 function pronounce(text){
  return String(text||'').replace(/([01]?\d|2[0-3]):([0-5]\d)(?!\d)/g,(_,h,n)=>Number(h)+'点'+(n==='00'?'整':(n[0]==='0'?'零':'')+Number(n)+'分'))
   .replace(/(\d)\s+(?=分|积分|米|单)/g,'$1').replace(/→/g,'到').replace(/～/g,'，').replace(/\s+/g,' ').trim()
 }
 // 一句话超过服务端上限（150 字）时按句号、问号切开，每段单独合成。
 function pieces(text){
  const out=[]
  for(const s of String(pronounce(text)).match(/[^。！？!?]*[。！？!?]+|[^。！？!?]+/g)||[]){
   const t=s.trim()
   if(!/[\p{L}\p{N}]/u.test(t))continue
   if(out.length&&(out.at(-1)+t).length<=120)out[out.length-1]+=t
   else for(let i=0;i<t.length;i+=120)out.push(t.slice(i,i+120))
  }
  return out
 }
 // 同一句只请求一次：本页内存里留最近 40 句（回放、换桌再听都不再花字数）。页面关掉就没了。
 const cache=new Map()
 function fetchLine(text){
  if(cache.has(text)){const hit=cache.get(text);cache.delete(text);cache.set(text,hit);return hit}
  ensure()
  const job=(async()=>{
   const r=await fetch('/saig/13/api',{method:'POST',credentials:'same-origin',redirect:'error',cache:'no-store',
    headers:{'Content-Type':'application/json','X-TT13':'1',...(typeof liveHeaders==='function'?liveHeaders():{})},
    body:JSON.stringify({op:'palVoice',text})})
   if(!r.ok||!/^audio\/mpeg/.test(r.headers.get('Content-Type')||'')){
    const e=await r.json().catch(()=>({}))
    if(/用完/.test(e.err||'')){spent=true;refresh()}
    throw Error('voice')
   }
   const raw=await r.arrayBuffer()
   if(!ctx)throw Error('voice')
   return await ctx.decodeAudioData(raw)
  })().catch(()=>{cache.delete(text);return null})
  cache.set(text,job)
  while(cache.size>40)cache.delete(cache.keys().next().value)
  return job
 }
 // 下一句提前取，句子之间不用等网络。
 function prefetch(text){if(active()&&text?.trim())for(const t of pieces(text).slice(0,1))fetchLine(t)}
 // 根据实际播放的波形开合嘴巴，按播放进度高亮字幕里的那一小句。
 function animate(job){
  if(session!==job||!job.started)return
  if(off()){stop();return}
  const stage=job.stage,clip=job.clip
  if(stage?.isConnected&&clip){
   const t=ctx.currentTime,at=Math.min(1,Math.max(0,(t-clip.start)/(clip.end-clip.start||1)))
   const progress=clip.from+(clip.to-clip.from)*at
   let energy=0
   if(t>=clip.start&&t<clip.end){
    const n=Math.floor((t-clip.start)*clip.hz)
    let power=0
    for(let i=n;i<n+480&&i<clip.pcm.length;i+=6)power+=clip.pcm[i]**2
    energy=Math.min(1,Math.sqrt(power/80)*6)
   }
   if(!job.reduced)stage.style.setProperty('--pvOpen',energy.toFixed(2))
   const words=job.words
   if(words?.length){
    const index=Math.max(0,words.findIndex(w=>progress<=w.end))
    if(index!==job.highlight){
     job.highlight=index
     words.forEach((w,i)=>w.el.classList.toggle('pvNow',i===index))
    }
   }
  }
  job.frame=requestAnimationFrame(()=>animate(job))
 }
 function label(){
  const on=active()
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3z"/><path d="'+(on?'M16 8q4 4 0 8M19 5q7 7 0 14':'M16 9l6 6m0-6-6 6')+'"/></svg>'+(spent?'今天听完了':blocked?'重试':on?'静音':'听商量')
 }
 const control=()=>'<button type="button" class="pvSwitch" data-sound="toggle" aria-pressed="'+active()+'">'+label()+'</button>'
 function refresh(){
  for(const el of document.querySelectorAll('[data-sound="toggle"]')){
   el.innerHTML=label();el.setAttribute('aria-pressed',String(active()))
  }
 }
 function wake(){
  armed=true;misses=0
  if(!muted)prepare()
  refresh()
 }
 function stop(){
  const prev=session
  session=null
  if(prev){
   clearTimeout(prev.timeout)
   cancelAnimationFrame(prev.frame)
   prev.stage?.style.removeProperty('--pvOpen')
   prev.words?.forEach(w=>w.el.classList.remove('pvNow'))
   for(const source of prev.sources){source.onended=null;try{source.stop()}catch{}}
   prev.end()
  }
  document.querySelectorAll('[data-speaking]').forEach(n=>n.removeAttribute('data-speaking'))
 }
 function clear(){last='';stop()}
 function mark(){
  const job=session
  if(!job?.started)return
  const el=document.querySelector(job.where==='sample'?'.pwStudio':'#palTable #rtStage')
  if(!el||job.stage===el)return
  el.dataset.speaking='xiaoq'
  job.stage=el;job.highlight=-1
  const note=el.closest('#palTable')?.querySelector('.rtNote p')
  const total=note?.textContent.length||1
  let cursor=0
  job.words=[...(note?.querySelectorAll('.pvPart')||[])].map(span=>({el:span,end:(cursor+=span.textContent.length)/total}))
  job.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  cancelAnimationFrame(job.frame)
  if(job.where!=='sample')animate(job)
 }
 // 合成不了的这句：字幕照常显示，留够看完的时间再接下一句；连着两句都不行就停下，按钮变“重试”。
 function miss(){
  if(++misses>=2&&!spent){blocked=true;refresh()}
 }
 function play(where,text,task=''){
  stop()
  const chunks=pieces(text)
  if(!chunks.length||off())return Promise.resolve(false)
  let end
  const promise=new Promise(resolve=>{end=resolve})
  let heard=false
  const job=session={task,where,end:()=>end(heard),sources:[],started:false}
  ;(async()=>{
   const total=chunks.reduce((n,c)=>n+c.length,0)
   let done=0
   for(let i=0;i<chunks.length;i++){
    if(chunks[i+1])fetchLine(chunks[i+1])
    const audio=await fetchLine(chunks[i])
    if(session!==job)return
    if(!audio){
     miss()
     if(where==='sample'||!active()){stop();return}
     await new Promise(r=>{job.timeout=setTimeout(r,Math.min(4000,700+chunks[i].length*140))})
     if(session!==job)return
     done+=chunks[i].length;continue
    }
    misses=0
    if(off()||!running()){stop();return}
    const source=ctx.createBufferSource()
    source.buffer=audio
    source.connect(ctx.destination)
    const start=ctx.currentTime+.02
    job.clip={start,end:start+audio.duration,from:done/total,to:(done+chunks[i].length)/total,hz:audio.sampleRate,pcm:audio.getChannelData(0)}
    job.sources=[source]
    const ended=new Promise(r=>{source.onended=r})
    source.start(start)
    heard=true
    if(!job.started){job.started=true;mark()}
    clearTimeout(job.timeout)
    job.timeout=setTimeout(()=>{if(session===job)stop()},audio.duration*1000+4000)
    await ended
    if(session!==job)return
    done+=chunks[i].length
   }
   if(session===job)stop()
  })().catch(()=>{if(session===job)stop()})
  return promise
 }
 function say(where,m,k){
  if(!active()||!m||off()||!m.text?.trim()){stop();return Promise.resolve(false)}
  return play(where,m.text,k.id)
 }
 // 衣橱「试听」：主人自己点的，静音时也读；读不了返回 false，页面只显示文字。
 function sample(text){
  if(spent)return Promise.resolve(false)
  prepare()
  if(blocked)return Promise.resolve(false)
  return play('sample',text)
 }
 const talking=m=>m.from.kind==='pal'&&m.to.kind==='pal'&&m.from.me!==m.to.me&&m.text?.trim()
 function tick(S,box){
  if(session?.where==='sample'&&!document.querySelector('.pwStudio'))stop()
  if(!box){
   if(session?.where==='live')stop()
   last='';return
  }
  const frame=box.querySelector('#rtStage'),id=frame?.dataset.task,seq=frame?.dataset.seq
  const k=S.data?.batch?.find(x=>x.id===id)
  if(!active()||!k||!seq||off()||S.replay?.hold){
   if(session?.where==='live')stop()
   if(!active()||!k||!seq||S.replay?.hold)last=''
   return
  }
  const token=[id,seq,S.replay?.id||'live'].join(':')
  if(token===last){mark();return}
  last=token
  const at=k.talk.findIndex(x=>String(x.seq)===seq),m=k.talk[at]
  if(!m)return
  say('live',m,k)
  prefetch(k.talk.slice(at+1).find(talking)?.text)
 }
 const busy=id=>session?.where==='live'&&session.task===id
 document.addEventListener('click',e=>{
  if(e.target.closest('[data-sound="toggle"]')){
   if(spent)return
   muted=active()
   try{localStorage.setItem(key,muted?'1':'0')}catch{}
   clear();wake()
   return
  }
  if(e.target.closest('[data-w="listen"],[data-p="ask"],[data-p="go:palAsk"],[data-k="go:palAsk"],[data-p="mode:table"],[data-p^="rt:replay@"]'))wake()
  if(e.target.closest('[data-p^="rt:"]:not([data-p="rt:night"]),[data-p="mode:chat"],[data-w="back"],#ttBuddy,[data-k="kit:talk"]'))clear()
 },true)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
 window.addEventListener('pagehide',()=>{clear();cache.clear()})
 return {mood,parts,control,wake,sample,stop,clear,say,tick,busy,active}
})()
