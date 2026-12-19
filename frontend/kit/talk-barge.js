// 豚豚说话时，判断“是不是有人在跟它说话”。只看声音本身，不碰页面；talk.js 用它决定要不要打断朗读。
// 只是声音大不算：要有清楚的音高、能量在说话频段、频谱不平、有几条谐波，而且一小段时间里大部分都这样、音量有起伏。
// 敲键盘、关门、杯子碰撞、风扇、咳嗽、放音乐、多人背景说话都不该算；检查见 phone-checks/talk.cjs 的“打断”一节，声音样例在 barge-sounds.cjs（全是合成的）。
// 按真机反馈调的数值都在 BARGE 里，别处不要另写数字。
const BARGE={
 // ── 音量门槛：先过这一关，才去看像不像人声 ──
 minLevel:.02,          // 云端朗读（小Q童声）时，声音至少多大（均方根，0～1）
 minLevelLocal:.035,    // 本机朗读没有放音参考，估不准回声，门槛高一点
 overFloor:2,           // 至少是环境底噪的几倍。底噪只在“不像人声”时学，风扇、远处说话会把它抬高
 overEcho:2,            // 至少是估计回声的几倍（回声按豚豚实际放音音量估）
 // ── 像不像人声：每 20 毫秒看一次，四样都满足才算这 20 毫秒“像人声” ──
 f0Min:80,f0Max:400,    // 基频（音高）范围，赫兹
 periodic:.45,          // 周期性（0～1）：说话、唱歌有明显周期，噪声没有（敲键盘约 0.03，风扇约 0.2，说话 0.7 以上）
 bandLow:300,bandHigh:3400, // 说话频段，赫兹
 bandShare:.12,         // 说话频段的能量至少占多少（关门的闷响多在低频）；女声说“乌”“对”这类元音只有一两成，不能定太高
 flatMax:.35,           // 频谱平坦度上限：白噪声约 0.56，风扇、敲键盘偏平；人声有谐波，多在 0.1～0.3
 harmonics:2,           // 至少几条谐波各占 3% 以上的能量（杯子“叮”一声只有一条落在说话频段）
 // ── 时长和起伏：一小段时间里看 ──
 windowMs:600,          // 看最近多长时间
 voicedMs:300,          // 这段时间里累计至少多久“像人声”，才算有人开口（“不对”两个字约 0.3～0.4 秒）
 dip:.5,                // 一字一顿：两段像人声的声音之间，音量至少一次降到最响时的几成以下。连着弹的音乐、多人背景声没有这种停顿
 strong:.6,             // 停顿两边的人声都要至少是最响时的几成，远处小声说话不算
 warmupMs:240,          // 豚豚每次刚开口这段时间先学回声，不判断
 echoUp:.05,echoDown:.03, // 回声估计每帧往上、往下跟多快。上快下慢＝宁可估大（回声不误打断），但差太多会越估越大、正常说话也打断不了
 echoGapMs:300,         // 学回声时，前后这么久之内有过门槛的声音（有人在说）就不学，免得把人说话的尾音当成回声、越学越大
 // ── 两步打断 ──
 duck:.3,               // 第一步：疑似有人说话，豚豚音量先降到几成，接着录
 pauseMs:600,           // 疑似说话后停顿这么久，就把这段送去识别；识别出真正的字才停（第二步）
 maxMs:3000,            // 一直在说超过这么久，不等识别，直接停朗读转去听
 keepMs:500,            // 接上开口前多少毫秒的录音，免得丢第一个字
 asrMs:8000             // 识别这段最多等多久，超时当没听到，豚豚音量恢复
}
const Barge=(()=>{
 const SR=16000,W=512,N=1024
 // 原地傅里叶变换（长度 2 的幂）。
 function fft(re,im){
  const n=re.length
  for(let i=1,j=0;i<n;i++){
   let b=n>>1
   for(;j&b;b>>=1)j^=b
   j^=b
   if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}
  }
  for(let len=2;len<=n;len<<=1){
   const a=-2*Math.PI/len,wr=Math.cos(a),wi=Math.sin(a),h=len>>1
   for(let i=0;i<n;i+=len){
    let cr=1,ci=0
    for(let k=0;k<h;k++){
     const p=i+k,q=p+h,tr=re[q]*cr-im[q]*ci,ti=re[q]*ci+im[q]*cr
     re[q]=re[p]-tr;im[q]=im[p]-ti;re[p]+=tr;im[p]+=ti
     const t=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=t
    }
   }
  }
 }
 // 一个 32 毫秒窗口（16k 采样）像不像人声。返回各项数值，方便检查和调参。
 function features(x){
  const re=new Float64Array(N),im=new Float64Array(N),P=new Float64Array(N),S=new Float64Array(W+1)
  let mean=0
  for(let i=0;i<W;i++)mean+=x[i]
  mean/=W
  for(let i=0;i<W;i++){re[i]=x[i]-mean;S[i+1]=S[i]+re[i]*re[i]}
  fft(re,im)
  for(let k=0;k<N;k++){P[k]=re[k]*re[k]+im[k]*im[k];re[k]=P[k];im[k]=0}
  fft(re,im)
  // 周期性：基频范围内的归一化自相关最大值。
  let best=0,lag=0
  for(let L=Math.floor(SR/BARGE.f0Max);L<=Math.ceil(SR/BARGE.f0Min)&&L<W-32;L++){
   const r=re[L]/N/Math.sqrt((S[W-L]*(S[W]-S[L]))||1)
   if(r>best){best=r;lag=L}
  }
  const bin=SR/N,from=Math.ceil(60/bin),lo=Math.ceil(BARGE.bandLow/bin),hi=Math.floor(BARGE.bandHigh/bin),top=N/2
  let all=0,low=0,band=0,logs=0
  for(let k=from;k<top;k++)all+=P[k]
  for(let k=from;k<=hi;k++)low+=P[k]
  for(let k=lo;k<=hi;k++){band+=P[k];logs+=Math.log(P[k]+1e-12)}
  const share=all?band/all:0,flat=band?Math.exp(logs/(hi-lo+1))/(band/(hi-lo+1)):1
  let count=0
  if(lag)for(let f=SR/lag,k=1;k*f<BARGE.bandHigh;k++){
   const c=Math.round(k*f/bin)
   let e=0
   for(let j=c-1;j<=c+1;j++)e+=P[j]||0
   if(low&&e/low>=.03)count++
  }
  const voice=best>=BARGE.periodic&&share>=BARGE.bandShare&&flat<=BARGE.flatMax&&count>=BARGE.harmonics
  return {periodic:best,f0:lag?SR/lag:0,share,flat,harmonics:count,voice}
 }
 // 连续送进麦克风的声音，逐 20 毫秒判断。rate 是采样率；有放音参考（云端朗读）时 echo 为真。
 function analyzer(rate,echo){
  const d=Math.max(1,Math.round(rate/SR)),F=SR/50,frames=Math.round(BARGE.windowMs/20)
  const ring=new Float64Array(W),hist=[]
  let pos=0,acc=0,accN=0,e=0,n=0,ms=0,floor=.004,ratio=.4,quiet=0,since=1e9
  const wait=[],gap=Math.round(BARGE.echoGapMs/20)
  const learn=r=>{ratio+=(r-ratio)*(r>ratio?BARGE.echoUp:BARGE.echoDown)}
  const min=echo?BARGE.minLevel:BARGE.minLevelLocal
  function frame(out){
   const rms=Math.sqrt(e/n);e=n=0;ms+=20
   const loud=ms>BARGE.warmupMs&&rms>Math.max(min,floor*BARGE.overFloor,echo?ratio*out*BARGE.overEcho:0)
   // 过了门槛，或者豚豚正在放音（要分清回声），才看像不像人声。
   const echoing=echo&&out>.005&&rms>min/2
   let like=false
   if(loud||echoing){
    const x=new Float64Array(W)
    for(let i=0;i<W;i++)x[i]=ring[(pos+i)%W]
    like=features(x).voice
   }
   const voice=loud&&like
   // 不像人声的声音（风扇、敲键盘、音乐的平稳段）只算环境底噪。
   if(!like)floor+=(rms-floor)*.05
   // 回声比例只从“像人声、但没过门槛”的声音里学（豚豚自己的声音传回来就是这样）；每句开头的预热段全都学。
   // 杂音不算回声，人说话一般会过门槛，都不会把回声估大。
   // 预热段直接学；之后先排队，前后 echoGapMs 内都没人说话才算数。
   since=loud?0:since+1
   if(loud)wait.length=0
   if(echoing&&like&&ms<=BARGE.warmupMs)learn(Math.min(2,rms/out))
   else if(echoing&&like&&!loud&&since>gap)wait.push(Math.min(2,rms/out))
   while(wait.length>gap)learn(wait.shift())
   quiet=loud?0:quiet+20
   hist.push({voice,rms})
   if(hist.length>frames)hist.shift()
  }
  // 最近一段：累计像人声的时长够了，而且两段人声之间有一次明显的停顿（一字一顿），才算有人开口。
  function speaking(){
   if(hist.filter(h=>h.voice).length*20<BARGE.voicedMs)return false
   // 停顿两边都要是够响的人声，远处的小声说话不算。
   const peak=Math.max(...hist.filter(h=>h.voice).map(h=>h.rms)),strong=h=>h.voice&&h.rms>=peak*BARGE.strong
   const first=hist.findIndex(strong),last=hist.findLastIndex(strong)
   for(let i=first+1;i<last;i++)if(hist[i].rms<peak*BARGE.dip)return true
   return false
  }
  return {
   reset(){hist.length=0;wait.length=0;ms=0;quiet=0;since=1e9},
   // pcm：一块麦克风采样；out：这块时间里豚豚放音的音量（没有就 0）。
   push(pcm,out=0){
    let hit=false
    for(const v of pcm){
     acc+=v
     if(++accN<d)continue
     const s=acc/d;acc=accN=0
     ring[pos]=s;pos=(pos+1)%W
     e+=s*s
     if(++n>=F){frame(out);if(speaking())hit=true}
    }
    return {speaking:hit,quiet}
   }
  }
 }
 // 识别出的字算不算“真的在说话”：空的、只有嗯啊不算；大多能在豚豚正说的话里按顺序找到，多半是回声，也不算。
 // 打断用的短指令（等一下、不对、停、取消、确认……）总算。
 function real(text,phrase){
  const strip=v=>String(v||'').normalize('NFKC').replace(/[\s。.!！?？,，、…~～"“”'‘’]/g,'')
  const t=strip(text)
  if(!t||/^(?:嗯|啊|呃|哦|噢|额|唔|哎|诶|欸|嘿|哈|喂)+$/.test(t))return false
  if(/等一下|等等|不对|停|别说|取消|确认|结束|重来|不是|改/.test(t))return true
  const p=strip(phrase)
  let i=0,hit=0
  for(const ch of t){const j=p.indexOf(ch,i);if(j>=0){hit++;i=j+1}}
  return !(t.length>=3&&hit/t.length>=.8)
 }
 return {analyzer,features,real}
})()
