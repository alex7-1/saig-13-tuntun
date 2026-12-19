// 循环使用同一个麦克风，退出时释放整个会话。豚豚说话时麦克风也开着：人声或点屏幕都能打断朗读，转去听。
let phoneTalk=null
const talkModes=new Map()
// 只保存当前用户的声音偏好。正式账号跨同伴空间共用，扫码身份由原有存储前缀隔开。
const talkKey=()=>'talk.sound.v1.'+(account?.primary?'primary.'+account.primary:'room.'+space+'.'+me)
function talkMode(){
 const k=talkKey()
 return (talkModes.get(k)||store.get(k))==='local'?'local':'cloud'
}
// 豚豚说话一律小Q童声（D-031）；这个开关只选怎么听、怎么理解：AI 对话（腾讯云识别 + AI）或基础对话（本站识别 + 基础规则）。
const soundName=()=>talkMode()==='local'?'基础对话':'AI 对话'
const soundUse=()=>talkMode()==='local'?'本站识别 · 基础对话 · 小Q童声':'腾讯云识别 · AI 理解 · 小Q童声'
function rememberTalk(c,value){
 if(!liveTalk(c)||!['local','cloud'].includes(value)||c.key!==talkKey())return
 talkModes.set(c.key,value)
 store.put(c.key,value)
 for(const n of document.querySelectorAll('[data-talk-sound]'))n.textContent=soundName()
 for(const n of document.querySelectorAll('[data-talk-use]'))n.textContent=soundUse()
}
const talkControl=()=>btn('talkSettings','<span data-talk-sound>'+soundName()+'</span><svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="m4 6 4 4 4-4"/></svg>','talkSettings','aria-label="切换对话方式"')
const talkButton=()=>'<div class="talkDock"><div class="talkActions">'+btn('talk',ic('mic',21)+'语音对话<span aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>','talkEntry')+talkControl()+'</div><small data-talk-use>'+soundUse()+'</small></div>'
function focusTalk(){
 if(!isStudent()||document.hidden||phoneTalk)return
 // 派单页没有「语音对话」条（D-044）时落到页面上的豚豚
 const control=document.querySelector('.kit [data-a="talk"]')||document.querySelector('.kit [data-a="buddy"]')
 if(!control)return
 if(document.activeElement?.matches(':focus-visible'))control.focus({preventScroll:true})
 if(control.getBoundingClientRect().bottom>innerHeight-95)control.scrollIntoView({block:'center'})
}
const liveTalk=c=>phoneTalk===c&&c.epoch===stamp&&!!account&&c.space===space&&me===c.me&&!document.hidden&&c.box.open
const talkDelay=n=>new Promise(r=>setTimeout(r,n))
function releaseTalk(c){
 c.grant=c.proposed=c.pendingText=null
 c.wake?.('end');c.wake=null
 clearTimeout(c.limit);clearTimeout(c.timeout)
 c.listener?.cancel();c.listener=null
 c.thinking?.abort();c.thinking=null
 c.output?.abort();c.output=null
 if(c.barge){c.barge.tap.onaudioprocess=null;c.barge.tap.disconnect();c.barge.src.disconnect();c.barge=null}
 if(c.cand){const k=c.cand;c.cand=null;k.resolve(null)}
 c.cut=c.preroll=c.ref=c.gain=null
 c.stream?.getTracks().forEach(t=>{t.onended=null;t.stop()});c.stream=null
 if(c.ctx&&c.ctx.state!=='closed')c.ctx.close().catch(()=>{})
 c.ctx=null
}
function endTalk(){
 const c=phoneTalk
 if(!c)return
 phoneTalk=null;releaseTalk(c)
 c.box.close();c.box.remove()
 if(c.committing)host.toast('请查看订单，核对提交结果。')
}
function finishTalk(c){
 if(phoneTalk!==c)return
 const id=c.lastId
 endTalk()
 if(id&&data?.orders[id]&&!document.hidden)host.order(id)
 else if(isStudent()&&!document.hidden)host.sync().catch(()=>{})
}
function failTalk(c,msg){
 if(!liveTalk(c))return
 if(c.committing)msg='请在订单页核对提交结果。'
 const result=c.lastId?'已有操作成功，请查看订单。':''
 const phrase=c.lastPhrase||''


 endTalk()
 if(isStudent())openTalk('retry',msg+result,phrase)
}
// 读回条款时对话框里的按钮：和说确认词走同一条路（同样核对有效期、账本版本和日期）。
const talkGoLabel={'确认派单':'一键派单','确认接单':'一键接单','确认送达':'确认送达','确认放款':'确认放款'}
function talkView(c,phase,phrase){
 if(!liveTalk(c))return
 const listening=phase==='正在听'||phase==='请说话',speaking=phase==='豚豚在说',typing=c.typing||c.noMic
 const node=c.box
 node.dataset.phase=listening?'listen':speaking?'speak':'wait'
 node.querySelector('.talkFace').innerHTML=tunyaMascot(listening?'listening':speaking?'happy':'thinking')
 node.querySelector('.talkStatus').textContent=phase
 if(phrase)node.querySelector('.talkWords').textContent=phrase
 const verb=typing?'打':'说'
 node.querySelector('.talkMe').textContent=c.heard?'我'+(c.heardHow||'说')+'　'+c.heard:!c.fromDraft&&(speaking||listening||typing)?(account.side==='take'?'试试'+verb+'「我要接单」「查我的单」':'试试'+verb+'「帮我取快递」「查我的单」'):''
 node.querySelector('.talkMode').textContent=(c.noMic?'打字':(c.engine==='cloud'&&!c.localAsr?'腾讯云':'本站')+'识别')+' · '+(c.engine==='cloud'&&c.ai!==undefined?(c.ai?'AI 对话 · ':'基础对话 · '):'')+(c.miss?'只显示文字':'小Q童声')
 const g=!c.committing&&(c.grant||c.proposed),go=node.querySelector('.talkGo')
 // 读回还在念时照旧提示怎么打断（按钮已经能点），念完再提示说确认词或点按钮。
 node.querySelector('.talkHelp').textContent=c.committing?'请稍候':c.grant?'请'+verb+'「'+c.grant.word+'」或点「'+talkGoLabel[c.grant.word]+'」':
  c.noMic?c.noMic:speaking?(c.bargeOff?'点一下就能打断':'开口就能打断'):typing?'打完点发送':'说「结束对话」可挂断'
 if(go){
  const was=go.hidden
  go.hidden=!g
  if(g){go.textContent=talkGoLabel[g.word];if(was)go.scrollIntoView({block:'nearest'})}
 }
 const send=node.querySelector('.talkType [value=type]')
 if(send)send.disabled=!!(c.committing||c.busy)
 node.querySelector('[value="change"]').disabled=!!c.committing
}
// 打字或点按钮：先停朗读（同打断），排进这一轮当作本人说的话。核对和提交中不收。
function typeTalk(c,text,how='打字',shown=''){
 text=String(text||'').trim().slice(0,80)
 if(!text||!liveTalk(c)||c.committing||c.busy)return false
 if(c.cand)endCand(c,c.cand,null)
 cutTalk(c,{tap:true})
 c.pendingText={text,how,shown}
 c.wake?.('text')
 return true
}
// 这一轮听本人的话：正在打字（输入框有焦点或有字）或没有麦克风就只等打字，不开收音，免得没说话被算作“没听清”；
// 打完、点了按钮就用打的字；不打了就回来接着听。
async function talkHear(c,cut){
 c.preroll=cut?.chunks||null
 while(liveTalk(c)){
  const typed=c.pendingText
  if(typed){c.pendingText=null;c.preroll=null;return typed}
  let wake
  const woke=new Promise(r=>wake=r)
  c.wake=wake
  if(c.typing||c.noMic){
   talkView(c,'请打字')
   await woke
   c.wake=null
   continue
  }
  const listener=c.listener=SpeechInput.start(c.engine,state=>talkView(c,state),c)
  const result=await Promise.race([listener.done,woke])
  c.wake=null;c.listener=null
  if(typeof result==='string'){listener.cancel();c.preroll=null;continue}
  return result
 }
 return null
}
async function speakCloud(c,phrase,signal){
 // 两种对话方式都请服务端用小Q童声读；15 秒没回来就当这句读不了。
 const wait=new AbortController(),quit=()=>wait.abort(),timer=setTimeout(quit,15000)
 signal.addEventListener('abort',quit,{once:true})
 let raw
 try{
  const r=await fetch('/saig/13/api',{method:'POST',credentials:'same-origin',redirect:'error',cache:'no-store',
   headers:{'Content-Type':'application/json','X-TT13':'1',...liveHeaders()},
   body:JSON.stringify({op:'talkVoice',sid:c.space,voice:'xiaoq-v1',consent:true,text:phrase}),signal:wait.signal})
  if(!r.ok||!/^audio\/mpeg/.test(r.headers.get('Content-Type')||''))throw Error('tts')
  raw=await r.arrayBuffer()
 }finally{clearTimeout(timer);signal.removeEventListener('abort',quit)}
 const audio=await c.ctx.decodeAudioData(raw)
 if(!liveTalk(c)||signal.aborted||!audio.duration||audio.duration<Math.max(.25,phrase.length/13))throw Error('stop')
 if(c.ctx.state==='suspended')await c.ctx.resume()
 talkView(c,'豚豚在说')
 return new Promise((resolve,reject)=>{
  if(!liveTalk(c)||signal.aborted)return reject(Error('stop'))
  const out=c.ctx.createBufferSource()
  // 经过音量节点放出：疑似有人说话时先把豚豚调小。回声参考取调小后的实际音量。
  out.buffer=audio
  if(c.gain){c.gain.gain.value=1;out.connect(c.gain)}else out.connect(c.ctx.destination)
  out.onended=()=>{out.disconnect();resolve()}
  signal.addEventListener('abort',()=>{out.onended=null;try{out.stop();out.disconnect()}catch{}reject(Error('stop'))},{once:true})
  out.start()
 })
}
// 朗读时一直听着，分两步决定要不要打断（数值都在 talk-barge.js 的 BARGE）：
// 第一步：像有人在说话（不是只看音量，要像人声、一字一顿），豚豚先把声音调小，接着录；
// 第二步：这段送去识别，认出真正的字（不是空的、不只是嗯啊、不是豚豚自己的回声）才停下朗读，这句就当作用户说的话。
// 认不出字就恢复音量，豚豚接着说。一直说个不停（超过 BARGE.maxMs）就不等识别，直接停朗读转去听，接上开口前的录音。
// 面板上的“开口打断”关掉后只靠点一下打断。
const bargeKey='talk.barge.v1'
function bargeWatch(c){
 const ctx=c.ctx,ref=c.ref,buf=ref?new Float32Array(ref.fftSize):null
 const src=ctx.createMediaStreamSource(c.stream),tap=ctx.createScriptProcessor(1024,1,1),keep=[]
 const a=Barge.analyzer(ctx.sampleRate,!!ref),chunkMs=1024/ctx.sampleRate*1000
 tap.onaudioprocess=ev=>{
  if(!(c.output||c.cand)||c.cut||c.committing||!liveTalk(c)){a.reset();keep.length=0;return}
  const pcm=ev.inputBuffer.getChannelData(0).slice(),cand=c.cand
  if(cand?.state==='capture')cand.chunks.push(pcm)
  else{
   keep.push(pcm)
   while(keep.length>1&&(keep.length-1)*chunkMs>BARGE.keepMs+BARGE.windowMs)keep.shift()
  }
  let out=0
  if(ref&&c.output){ref.getFloatTimeDomainData(buf);let s=0;for(const x of buf)s+=x*x;out=Math.sqrt(s/buf.length)}
  const r=a.push(pcm,out)
  if(c.bargeOff)return
  if(!cand){if(r.speaking&&c.output)startCand(c,keep.splice(0));return}
  if(cand.state!=='capture')return
  cand.ms+=chunkMs
  if(r.quiet>=BARGE.pauseMs)hearCand(c,cand)
  else if(cand.ms>=BARGE.maxMs)endCand(c,cand,{voice:true,chunks:cand.chunks})
 }
 src.connect(tap);tap.connect(ctx.destination)
 c.barge={src,tap}
}
// 第一步：疑似有人说话。豚豚声音先调小，开始收这段录音。
function startCand(c,chunks){
 let resolve
 const done=new Promise(r=>resolve=r)
 c.cand={state:'capture',chunks,ms:0,done,resolve}
 if(c.gain)c.gain.gain.value=BARGE.duck
}
// 第二步：送去识别。认出真正的字才打断。
async function hearCand(c,cand){
 cand.state='asr'
 let text=''
 try{
  const r=await fetch('/saig/13/voice',{method:'POST',credentials:'same-origin',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(BARGE.asrMs),
   headers:{'Content-Type':'audio/wav','X-TT13':'1',...liveHeaders(),'X-Room':String(c.space),...(c.engine==='cloud'?{'X-TT13-ASR':'tencent-v1'}:{})},
   body:encodeWave(cand.chunks,c.ctx.sampleRate)})
  const res=await r.json()
  if(r.ok)text=String(res.text||'').trim()
 }catch{}
 endCand(c,cand,Barge.real(text,c.lastPhrase)?{voice:true,text}:null)
}
// 结束这次疑似：why 为空就恢复音量接着说；否则停朗读（朗读已说完也记下这句）。
function endCand(c,cand,why){
 if(c.cand!==cand)return
 c.cand=null
 if(c.gain)c.gain.gain.value=1
 if(why&&!c.committing&&liveTalk(c)){c.cut=why;c.output?.abort()}
 cand.resolve(why)
}
// 停掉正在说的话。提交中不打断；打断只停朗读，不会提交任何东西。
function cutTalk(c,why){
 if(!c?.output||c.cut||c.committing)return
 c.cut=why;c.output.abort()
}
// 点屏幕任何地方、开始打字，都先停朗读；按钮本身照常生效。“开口打断”开关本身不算。
function tapTalk(e){
 const c=phoneTalk
 if(!c||e.type==='keydown'&&['Shift','Control','Alt','Meta','Tab'].includes(e.key))return
 if(e.target?.closest?.('#ttTalk [value=barge]'))return
 if(c.cand)endCand(c,c.cand,null)
 cutTalk(c,{tap:true})
}
document.addEventListener('pointerdown',tapTalk,true)
document.addEventListener('keydown',tapTalk,true)
async function sayTalk(c,phrase){
 if(!liveTalk(c))return
 if(phrase.length>150)throw Error('long')
 c.lastPhrase=phrase
 talkView(c,'准备朗读',phrase)
 const ctl=c.output=new AbortController()
 c.timeout=setTimeout(()=>{if(c.output===ctl)failTalk(c,'朗读超时，请重新选择。')},55000)
 try{
  // 读不了（网络、合成出错、今天读够了）：这句只显示文字，不换成手机自带的声音。连着两句不行，这次对话就不再请求。
  if(!c.mute){
   try{await speakCloud(c,phrase,ctl.signal);c.miss=0;return}
   catch(e){
    if(ctl.signal.aborted||!liveTalk(c))return
    c.miss=(c.miss||0)+1
    if(c.miss>=2)c.mute=true
   }
  }
  // D-007：条款没读出来就不能口头确认。结束语音，把这一项交回页面，由本人核对后点按钮（H1219-03）。
  if(c.proposed?.phrase===phrase)return talkToPage(c)
  talkView(c,'请看文字')
  await new Promise(r=>{const t=setTimeout(r,Math.min(2500,300+phrase.length*50));ctl.signal.addEventListener('abort',()=>{clearTimeout(t);r()},{once:true})})
 }finally{
  clearTimeout(c.timeout);c.output=null
 }
}
// 条款读不出来：结束语音，把这一项放回页面。派单回到派单页的草稿，接单、送达、放款打开那一单。
function talkToPage(c){
 const g=c.proposed,d=c.d&&{...c.d},to=c.select
 endTalk()
 if(!g||!isStudent()||document.hidden)return
 const tip='豚豚发不出声音，请核对后点按钮确认。'
 if((g.q.type==='publish'||g.q.type==='new')&&d){
  newDraft(d,'',tip)
  draft.auto=g.q.type==='publish'&&!account?.group
  if(!draft.auto)peer=to
  render(true)
  return
 }
 if(g.q.id&&data?.orders[g.q.id])host.order(g.q.id)
 notify(tip)
}
async function converse(c){
 let phrase=c.fromDraft?draftPrompt(c):account.side==='take'||mode==='take'?'你好，我是豚豚。想接单，还是查我的单？':'你好，我是豚豚。今天想让我帮你做什么？'
 let missed=0
 while(liveTalk(c)){
  try{await sayTalk(c,phrase)}
  catch(e){
   if(!c.cut)return failTalk(c,'对话中断，请再试一次。')
  }
  if(!liveTalk(c))return
  // 朗读刚好说完、有人正在说（疑似阶段）：等这段识别完再决定。
  if(c.cand)await c.cand.done
  if(!liveTalk(c))return
  const cut=c.cut
  c.cut=null
  if(!cut){
   await talkDelay(320)
   if(!liveTalk(c))return
  }
  // 读回被打断也照样能确认：内容一直显示在屏幕上，确认仍要说完整确认词。
  if(c.proposed?.phrase===phrase)c.grant=c.proposed
  c.proposed=null
  // 打断时已经认出整句：直接当作这一轮说的话；否则开始听（接上开口前的录音），也收打的字。
  let result
  if(cut?.text)result={text:cut.text}
  else result=await talkHear(c,cut)
  if(!liveTalk(c)||!result)return endIfCurrent(c)
  const grant=c.grant
  c.grant=null
  if(result.error){
   if(++missed>=2||/未就绪|中断|授权|允许|频繁|上限|不可用|超时/.test(result.error))return failTalk(c,'已停止收音。'+result.error)
   phrase=grant?'没听清。请说重新核对，或说取消。':'我没听清，请再说一遍。'
   continue
  }
  missed=0
  if(!result.how)c.localAsr=!!result.fallback
  const input=String(result.text).trim()
  // 读回还没说完就听到确认词：可能是豚豚自己的回声（读回里就有这几个字），请本人再说一次，不提交。打字和点按钮不会是回声。
  if(!result.how&&cut?.voice&&grant&&confirmSaid(input)===grant.word){
   c.heard=input.slice(0,72)
   phrase='请再说一次“'+grant.word+'”。'
   c.proposed={...grant,phrase}
   continue
  }
  c.heard=result.shown||(Hub.guardText(input)||talkPrivate(input)?'请只用虚构信息':input.slice(0,72))
  c.heardHow=result.how||'说'
  c.busy=true
  talkView(c,'正在核对')
  try{phrase=await handleTalk(c,input,grant)}finally{c.busy=false}
  if(!phrase)return endIfCurrent(c)
 }
 if(liveTalk(c))finishTalk(c)
}
function endIfCurrent(c){if(c===phoneTalk)endTalk()}
async function beginTalk(c,engine){
 if(!liveTalk(c)||c.engine)return
 c.engine=engine
 rememberTalk(c,engine)
 const AC=window.AudioContext||window.webkitAudioContext
 if(!AC)return failTalk(c,'请用支持麦克风的手机浏览器打开。')
 c.box.innerHTML='<div class="talkHeader"><b id="talkTitle">语音对话</b><span><button value="barge" aria-pressed="'+!c.bargeOff+'">开口打断</button><button value="change">切换方式</button></span></div>'+
  '<div class="talkFace"></div><div class="talkStatus" role="status"></div><div class="talkBar"><i id="voiceLevel"></i></div>'+
  '<div class="talkWords" aria-live="polite"></div><button type="button" class="talkGo" value="go" hidden></button><div class="talkMe"></div>'+
  '<div class="talkType"><input type="text" maxlength="80" enterkeyhint="send" autocomplete="off" placeholder="也可以打字跟豚豚说" aria-label="打字跟豚豚说"><button type="button" value="type">发送</button></div>'+
  '<p class="talkHelp"></p><button class="talkEnd" value="end">结束对话</button><div class="talkMode"></div>'
 // 输入框有焦点或有字就算在打字：这时不开收音。回车发送；中文输入法选字时的回车不算。
 const field=c.box.querySelector('.talkType input')
 const typing=()=>{
  const on=document.activeElement===field||!!field.value.trim()
  if(on===!!c.typing)return
  c.typing=on;c.wake?.(on?'pause':'resume')
 }
 field.addEventListener('focus',typing);field.addEventListener('blur',typing);field.addEventListener('input',typing)
 field.addEventListener('keydown',e=>{
  if(e.key!=='Enter'||e.isComposing||e.keyCode===229)return
  e.preventDefault()
  if(typeTalk(c,field.value)){field.value='';typing()}
 })
 c.typeField=field
 talkView(c,'打开麦克风','请允许使用麦克风。')
 try{
  c.ctx=new AC()
  if(!navigator.mediaDevices?.getUserMedia)throw Error('mic')
  const ready=c.ctx.resume().catch(()=>{})
  c.timeout=setTimeout(()=>failTalk(c,'麦克风未就绪，请重新开始。'),20000)
  const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1}})
  if(!liveTalk(c)){stream.getTracks().forEach(t=>t.stop());return}
  c.stream=stream
  stream.getAudioTracks().forEach(t=>{t.onended=()=>failTalk(c,'录音中断，请重新开始。')})
  if(!stream.getAudioTracks().length)throw Error('mic')
  await ready
  if(!liveTalk(c))return
  clearTimeout(c.timeout)
  if(c.ctx.createGain){c.gain=c.ctx.createGain();c.gain.connect(c.ctx.destination)}
  if(c.ctx.createAnalyser){c.ref=c.ctx.createAnalyser();c.ref.fftSize=1024;c.gain?.connect(c.ref)}
  try{bargeWatch(c)}catch{}
 }catch(e){
  // 麦克风打不开：豚豚照常说话，本人改成打字。
  if(!liveTalk(c))return
  clearTimeout(c.timeout)
  if(!c.ctx)return failTalk(c,'请用支持麦克风的手机浏览器打开。')
  c.stream?.getTracks().forEach(t=>{t.onended=null;t.stop()});c.stream=null
  c.noMic=e.name==='NotAllowedError'?'没开麦克风，可以打字跟豚豚说':'麦克风用不了，可以打字跟豚豚说'
 }
 c.limit=setTimeout(()=>{if(liveTalk(c))finishTalk(c)},300000)
 try{await converse(c)}catch(e){failTalk(c,'连接中断，请核对订单后再试。')}
}
function openTalk(view='start',error='',last=''){
 if(phoneTalk||!isStudent()||document.hidden||busy||modal||record||voiceBusy||!host.enabled()||document.querySelector('dialog[open]'))return
 const box=document.createElement('dialog')
 const c=phoneTalk={box,space,me,epoch:stamp,key:talkKey(),bargeOff:store.get(bargeKey)==='off',fromDraft:page==='draft'&&!!draft&&mode==='send'&&host.screen()==='home'}
 talkClear(c)
 if(c.fromDraft&&view!=='settings'){
  detailsForm();c.d={...draft};c.select=peer
  if(pin&&pin.name===draft.from){phoneTalk=null;notify('使用了取件定位，请在本页核对派单。');return}
 }
box.id='ttTalk';box.setAttribute('aria-labelledby','talkTitle')
 const header=title=>'<div class="talkHeader"><b id="talkTitle">'+title+'</b><button value="end">关闭</button></div>'
 if(view==='settings'||view==='switch'){
  const option=(value,title,icon,detail)=>'<button type="button" class="talkOption" value="'+value+'" aria-pressed="'+(talkMode()===value)+'"><b>'+ic(icon,21)+title+(talkMode()===value?'<span>当前</span>':'')+'</b><small>'+detail+'</small></button>'
  box.innerHTML=header('对话方式')+option('cloud','AI 对话','mic','腾讯云识别录音，AI 理解对话。')+
   option('local','基础对话','shield','本站识别录音，按基础规则对话，不交给 AI。')+
   '<p class="talkPrivacy">两种都用小Q童声朗读：要读的文字交给火山引擎。</p>'+
   '<p class="talkPrivacy">本机记住选择。请勿说电话、住址或取件码。</p>'
 }else if(view==='retry'){
  box.innerHTML=header('语音对话')+'<p class="talkError" role="alert">'+esc(error)+'</p>'+(last?'<div class="talkLast">'+esc(last)+'</div>':'')+
   '<button value="retry" class="talkEnd">再试一次</button><button class="talkChange" value="change">切换方式</button>'
 }
 box.oncancel=e=>{e.preventDefault();finishTalk(c)}
 box.onclose=()=>endIfCurrent(c)
 box.onclick=e=>{
  const button=e.target.closest('button')
  if(!button||button.disabled||!liveTalk(c))return
  const value=button.value
  if(value==='end')return finishTalk(c)
  if(value==='change'){endTalk();openTalk('switch');return}
  // 开口打断：默认开；吵的地方关掉，只靠点一下打断。本机记住。
  if(value==='barge'){
   c.bargeOff=!c.bargeOff;store.put(bargeKey,c.bargeOff?'off':'on')
   button.setAttribute('aria-pressed',String(!c.bargeOff))
   if(c.bargeOff&&c.cand)endCand(c,c.cand,null)
   talkView(c,c.box.querySelector('.talkStatus').textContent)
   return
  }
  if(value==='type'){
   const f=c.typeField
   if(f&&typeTalk(c,f.value)){f.value='';f.dispatchEvent(new Event('input'))}
   return
  }
  if(value==='go'){
   const g=c.grant||c.proposed
   if(g)typeTalk(c,g.word,'点了',talkGoLabel[g.word])
   return
  }
  if(value==='retry')return beginTalk(c,talkMode())
  if(!['local','cloud'].includes(value))return
  if(view==='settings'){
   rememberTalk(c,value);endTalk()
   return
  }
  beginTalk(c,value)
 }
 document.body.append(box)
 // 对话时不盖住页面：停在底部，页面上的按钮照常能点。
 if(view==='start'){box.classList.add('talkDocked');box.show()}else box.showModal()
 if(view==='start')beginTalk(c,talkMode())
}
window.addEventListener('pagehide',endTalk)
document.addEventListener('visibilitychange',()=>{if(document.hidden)endTalk()})

