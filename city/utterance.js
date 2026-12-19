// 两个入口共用一次录音、一次识别。只在当前标签、当前身份内记住语音选择。
const SpeechInput=(()=>{
 const key=()=>storageKey('asr.v1.'+sid+'.'+role)
 const memory=new Map()
 function mode(){
  let v=memory.get(key())
  try{v=v||sessionStorage.getItem(key())}catch{}
  return ['local','cloud'].includes(v)?v:''
 }
 function clear(){
  memory.delete(key())
  try{sessionStorage.removeItem(key())}catch{}
  document.getElementById('voiceChoice')?.close()
 }
 function choose(next,settings=false){
  if(!settings&&mode())return next(mode())
  if(document.getElementById('voiceChoice'))return
  const scope=key(),view=screen,box=document.createElement('dialog')
  box.id='voiceChoice';box.setAttribute('aria-labelledby','voiceChoiceTitle')
  box.innerHTML='<h2 id="voiceChoiceTitle">语音识别</h2><p>说完自动填草稿，派单前请核对。请勿说出取件码、电话或住址。</p>'+
   '<button type="button" value="cloud"><b>用腾讯云</b><small>将这段录音发给腾讯云识别，失败时改用本站。</small></button>'+
   '<button type="button" value="local"><b>仅用本站</b><small>录音只在本站服务器识别。</small></button>'+
   '<p>授权账号的文字可交给模型整理。可随时切换识别方式。</p><button type="button" value="">取消</button>'
  document.body.append(box)
  box.onclose=()=>box.remove()
  box.onclick=e=>{
   const b=e.target.closest('button')
   if(!b)return
   box.close();box.remove()
   if(!b.value||scope!==key()||screen!==view||document.hidden)return
   memory.set(scope,b.value)
   try{sessionStorage.setItem(scope,b.value)}catch{}
   next(b.value)
  }
  box.showModal()
 }
 function label(){return mode()==='cloud'?'腾讯云':mode()==='local'?'本站识别':'语音设置'}
 // 每 20 毫秒计算一次音量。短促碰撞不算开口，保留开口前的音频，避免丢掉第一个字。
 function detector(rate){
  const frame=Math.round(rate*.02),initial=[]
  let energy=0,n=0,elapsed=0,noise=.003,run=0,spoke=false,last=0
  return data=>{
   let level=0
   for(let i=0;i<data.length;i++){
    energy+=data[i]*data[i]
    if(++n<frame)continue
    const rms=Math.sqrt(energy/n)
    level=Math.max(level,rms);elapsed+=20;n=0;energy=0
    // 稳定的底噪用作参照。开口就说话时，保留起始音节。
    if(elapsed<=300)initial.push(rms)
    if(elapsed===300){
     initial.sort((a,b)=>a-b)
     const low=initial[3],high=initial[12]
     if(low<.03&&high<low*1.7+.002){
      noise=Math.max(.002,low)
      if(low>.006){run=0;spoke=false;last=0}
     }
    }
    const loud=rms>Math.max(.007,noise*2.6)
    if(!loud)noise+=(rms-noise)*(rms<noise ? .2 : .04)
    if(loud){run=Math.min(120,run+20);if(run>=80)spoke=true}
    else run=Math.max(0,run-40)
    if(spoke&&loud&&run>=40)last=elapsed
   }
   return {spoke:spoke&&elapsed>=300,level,finish:spoke&&elapsed-last>=1300,empty:!spoke&&elapsed>=7000}
  }
 }
 function start(engine,onState,shared=null){
  const AC=window.AudioContext||window.webkitAudioContext
  if(!AC||!navigator.mediaDevices?.getUserMedia)throw Error('请用手机浏览器或键盘上的话筒。')
  const room=sid,scope=key(),ctx=shared?.ctx||new AC(),rate=ctx.sampleRate,detect=detector(rate)
  const controller=new AbortController(),chunks=[]
  let src,tap,stream,timer,settled=false,heard=false,resolve
  const done=new Promise(r=>resolve=r)
  const h={phase:'准备中',done,stop:()=>finish(heard),cancel:()=>complete(null)}
  function state(v){h.phase=v;onState(v)}
  function release(){
   clearTimeout(timer)
   if(tap){tap.onaudioprocess=null;tap.disconnect();tap=null}
   src?.disconnect();src=null
   // 对话中麦克风保持开着，供豚豚说话时判断有没有人打断；退出对话时整段释放。
   if(!shared)stream?.getTracks().forEach(t=>{t.onended=null;t.stop()})
   stream=null
   if(!shared&&ctx.state!=='closed')ctx.close().catch(()=>{})
  }
  function complete(result){
   if(settled)return
   settled=true;controller.abort();release();chunks.length=0;resolve(result)
  }
  async function finish(keep){
   if(settled||h.phase==='识别中')return
   if(!keep||!heard)return complete({error:'没听到说话，请再试一次。'})
   state('识别中');release()
   try{
    const body=encodeWave(chunks,rate)
    chunks.length=0
    if(scope!==key()||document.hidden)return complete(null)
    timer=setTimeout(()=>complete({error:'识别超时，请重试。'}),30500)
    const r=await fetch('/saig/13/voice',{method:'POST',credentials:'same-origin',redirect:'error',cache:'no-store',
     headers:{'Content-Type':'audio/wav','X-TT13':'1',...liveHeaders(),'X-Room':String(room),...(engine==='cloud'?{'X-TT13-ASR':'tencent-v1'}:{})},
     body,signal:controller.signal})
    const res=await r.json()
    if(!r.ok||!res.text)return complete({error:res.err||'没听清，请再说一次。'})
    complete(scope===key()&&!document.hidden?{text:res.text,fallback:engine==='cloud'&&res.engine!=='tencent'}:null)
   }catch{complete({error:'语音暂时不可用，请重试或打字。'})}
  }
  ctx.resume().catch(()=>{})
  timer=setTimeout(()=>complete({error:'麦克风未就绪，请允许录音。'}),20000)
  Promise.resolve().then(()=>shared?shared.stream:navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1}})).then(s=>{
   if(settled){if(!shared)s.getTracks().forEach(t=>t.stop());return}
   stream=s
   if(scope!==key()||document.hidden)return complete(null)
   clearTimeout(timer)
   src=ctx.createMediaStreamSource(s);tap=ctx.createScriptProcessor(2048,1,1)
   if(shared)s.getAudioTracks().forEach(t=>{t.enabled=true})
   else s.getAudioTracks().forEach(t=>t.onended=()=>complete({error:'录音已中断，请重试。'}))
   tap.onaudioprocess=e=>{
    if(settled||!tap)return
    const pcm=e.inputBuffer.getChannelData(0)
    chunks.push(pcm.slice())
    const m=detect(pcm)
    if(!heard&&m.spoke){heard=true;state('正在听')}
    const meter=document.getElementById('voiceLevel')
    if(meter)meter.style.transform='scaleX('+Math.min(1,.06+m.level*7)+')'
    if(m.finish||m.empty)finish(m.spoke)
   }
   src.connect(tap);tap.connect(ctx.destination)
   ctx.resume().catch(()=>{})
   // 打断朗读时人已经开口：接上打断前半秒的录音，直接进入“正在听”。
   const pre=shared?.preroll
   if(pre){shared.preroll=null;for(const p of pre){chunks.push(p);detect(p)}}
   state(pre?'正在听':'请说话');heard=heard||!!pre;timer=setTimeout(()=>shared?complete({error:'请一句一句说，再试一次。'}):finish(true),15000)
  }).catch(e=>complete({error:e.name==='NotAllowedError'?'请允许麦克风访问，或用键盘话筒。':'麦克风未就绪，请用键盘话筒。'}))
  return h
 }
 return {start,choose,label,clear,detector}
})()

