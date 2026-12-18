'use strict';
glyphs.mic='M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0ZM5 10v1a7 7 0 0 0 14 0v-1M12 18v4m-3 0h6';
let draft=null,recording=null,transcribing=false,aiBusy=false,speechStop=null;
const slots=['cat','title','pick','goods','dest','when','value'];
const labels={cat:'互助类型',title:'任务内容',pick:'取件地点',goods:'数量规格',dest:'交接地点',when:'送达时间',value:'跑腿积分'};
function assistEntry(){
 return btn('<span class="sound">'+ic('mic',23)+'</span><span class="grow"><b>说一句发单</b><small>试试说「我要取个快递」</small></span>'+ic('right',18),'createVoice','notice magic')
}
function startPlan(){
 draft={facts:{},messages:[],ttl:900,b:peers()[0]||'',editing:'',using:'',audio:''};
 setPage('voice')
}
const genericPickup=v=>/^(门口|门卫|大门|校门口|门卫室|校门|快递站|快递站点|取件点|快递柜|柜子|驿站|菜鸟驿站|快递驿站|服务台|食堂|打印店|图书馆的柜台|其他)$/.test(v||'');
function nextSlot(f){
 if(!topics.includes(f.cat))return 'cat';
 if(f.cat==='其他'&&!f.title)return 'title';
 for(const k of ['pick','goods','dest','when','value'])if(!f[k]||(k==='pick'&&genericPickup(f.pick)))return k;
 return ''
}
function toNumber(s){
 if(!s||/^[0-9.]+$/.test(s))return s;
 const d='零一二三四五六七八九';
 if(s.includes('十')){const [a,b]=s.split('十');return String((a?d.indexOf(a):1)*10+(b?d.indexOf(b):0))}
 return s==='两'?'2':String(d.indexOf(s))
}
function parseReply(text,need,f,extra={}){
 let q=text.trim().replace(/\s+/g,'').replace(/[。！!？?，,；;、\s]+$/g,'').replaceAll('門','门').replaceAll('衛','卫').replaceAll('遞','递').replaceAll('站點','站点').replaceAll('個','个').replaceAll('積','积').replaceAll('點','点').replaceAll('櫃','柜').replaceAll('東','东').replaceAll('書','书').replaceAll('館','馆').replaceAll('圖','图').replaceAll('兩','两').replaceAll('號','号');
 let got={};for(const k of slots)if(typeof extra?.[k]==='string'&&extra[k].trim()&&extra[k].length<=30&&!/未知|不详|未提供|不确定|待定|null|未说明|无信息|(?:\d[\s-]*){6}|@|https?:/i.test(extra[k]))got[k]=extra[k].trim();
 if(!topics.includes(got.cat))delete got.cat;
 if(need==='pick'&&genericPickup(q))got.pick=q;
 if(/快递|包裹|取件/.test(q))got.cat='取快递';else if(/带饭|带餐|买饭|早餐|午餐|晚餐|带.+饭/.test(q))got.cat='带餐';else if(/借书|还书|取书|借还书/.test(q))got.cat='借还书';else if(/打印|复印/.test(q))got.cat='打印';else if(topics.includes(q))got.cat=q;
 if(need!=='cat'&&f.cat)delete got.cat;
 if(need==='cat'&&got.cat==='其他'&&q!=='其他'&&!got.title&&!/^(你好|谢谢|没事|再见|取消|不知道)/.test(q))got.title=q.slice(0,28);
 const money=q.match(/([0-9]{1,5}(?:\.[0-9]{1,2})?|[一二两三四五六七八九十]{1,3})\s*(?:个)?积分|(?:报酬|跑腿费|给你|给他|给她|给|奖励|出价)\s*([0-9.]+|[一二两三四五六七八九十]+)\s*分/);
 if(money)got.value=toNumber(money[1]||money[2]);
 if(need==='value'&&/^(?:给|改成|要|就)?(?:\d+(?:\.\d{1,2})?|[一二两三四五六七八九十]+)(?:分|积分)?$/.test(q))got.value=toNumber(q.match(/[0-9.]+|[一二两三四五六七八九十]+/)[0]);
 const timePart=q.match(/(?:今天|明天|后天)?(?:早上|上午|中午|下午|傍晚|晚上)?(?:[一二两三四五六七八九十零\d]{1,3}(?:点|时(?!内)|:|：)(?:半|[零一二三四五六七八九十\d]{1,3}分?)?(?:之前|前|左右|整)?|[一二两三四五六七八九十\d]{1,3}(?:个)?(?:小时|分钟)(?:内|后)|半小时内|今晚|尽快)/);
 if(timePart)got.when=timePart[0];
 const drop=q.match(/(?:送往|送到|送至|送去|放在|交到|交接点是|带到|送来|交给我在)([^，,。；;]{2,24}?)(?=$|[，,。；;]|跑腿费|报酬|(?:给|奖励|付)?[一二两三四五六七八九十\d]+(?:个)?积分|今天|明天|下午|中午|上午|晚上)/);
 if(drop)got.dest=drop[1];
 const qty=q.match(/([一二两三四五六七八九十\d]+(?:个|件|份|本|袋|张|箱|杯|包)?(?:小件|大件|中件|小包裹|大包裹|快递|包裹|本书|本画册|件衣服))|[一二两三四五六七八九十\d]+(?:件|本|份|袋|张|箱|杯)(?:小|大|中)?(?!积分)/);
 if(qty&&!got.goods)got.goods=qty[0];
 const place=q.match(/(?:从|位于|去|在|^|[，,])([^，,。；;送]{0,11}?(?:门卫室|门卫|快递站|快递柜|菜鸟驿站|驿站|快递点|收发室))/);
 if(place&&!/^我|^帮/.test(place[1]))got.pick=place[1].replace(/^(?:在|去|从|就去|是|到)/,'');
 const short=q.replace(/^(?:改成|改为|换成|就选|那就|帮我|在|到|是)/,'');
 const simple=short.length<=28&&!/[，,。；;!?？]/.test(short)&&!/^(不知道|随便|没想好|不清楚|算了|取消|好的|谢谢|你好|跳过|没有|不确定|怎么|什么|不要|不填|嗯)/.test(short);
 if(simple&&need&&need!=='cat'&&!got[need]&&!Object.keys(got).some(k=>k!==need&&k!=='title')){
  if(['pick','dest','goods','title'].includes(need)&&short.length>=2)got[need]=short;
  if(need==='when'&&/中午|早上|早晨|下午|晚饭|晚上|下课|放学|午休|今晚|小时前|午饭/.test(short))got[need]=short
 }
 if(need==='pick'&&genericPickup(f.pick)&&f.pick!=='收发室'&&got.pick&&!genericPickup(got.pick)&&!/(卫|驿站|快递|柜|收发室)/.test(got.pick))got.pick+=f.pick;
 if(need==='cat'&&got.cat==='取快递'&&/^(?:帮我|我想|我要|我想要|我要去|帮忙|想|去|请帮我)?(?:去)?(?:拿|取|领|收)(?:一?个)?快递$/.test(q))got={cat:'取快递'};
 if(got.pick&&/^(快递|取快递|取个快递|取件|拿快递|我要取个快递)$/.test(got.pick))delete got.pick;
 if(got.value&&!/^\d{1,5}(\.\d{1,2})?$/.test(got.value))delete got.value;
 if(got.when&&/^(今天|明天|后天|上午|下午|晚上)$/.test(got.when))delete got.when;
 return got
}
function promptFor(f,k){
 if(!k)return ['信息齐了。请核对交接地点、时间和积分，确认后再派单。',[]];
 if(k==='cat')return ['要找同伴帮什么忙？可以说“我要取个快递”。',topics];
 if(k==='pick'){
  if(genericPickup(f.pick)){
   if(/门|卫/.test(f.pick))return ['具体是哪个门的门卫？',['南门门卫','北门门卫','东门门卫']];
   if(/柜/.test(f.pick))return ['是哪个快递柜？只说位置，不要发取件码。',['东门快递柜','食堂旁快递柜']];
   return ['请说具体位置，比如“北门菜鸟驿站”。',['北门菜鸟驿站','西区快递站','食堂旁驿站']]
  }
  if(f.cat==='取快递')return ['快递放在哪里？是门卫、快递站，还是快递柜？',['门卫','快递站','快递柜','收发室']];
  return ['到哪里办理或取东西？请说具体的公共地点。',({'带餐':['一食堂二楼','二食堂东窗口'],'借还书':['图书馆一楼服务台','图书馆还书处'],'打印':['南门打印店','教学楼打印室']})[f.cat]||[]]
 }
 if(k==='goods')return ({'取快递':['有几件？大概多大？',['一件小件','两件小件','一件大件']],'带餐':['要带什么、几份？',['一份热干面','两份番茄鸡蛋饭']],'打印':['打印什么、几份？',['两份活动海报','一份报名表']],'借还书':['是什么书？一共几本？',['两本画册','一本设计年鉴']]})[f.cat]||['对数量或交付有什么要求？',[]];
 return ({title:['具体需要同伴做什么？',[]],dest:['最后送到哪里交接？请选公共地点。',['图书馆门口','一食堂门口','体育馆入口']],when:['希望什么时候送到？',['30 分钟内','1 小时内','今天 18:00 前']],value:['愿意给多少虚拟积分？单笔最高 '+fee(wallet().cap)+' 分。',['5 积分','8 积分','10 积分']]})[k]
}
function planFacts(f,k){
 return '<div class="summaryFields">'+slots.filter(n=>f[n]&&(n!=='title'||f.cat==='其他')).map(n=>btn('<small>'+labels[n]+'</small><b>'+esc(f[n])+(n==='value'?' 分':'')+'</b>'+ic('right',14),'editFact:'+n,n===k?'editing':'')).join('')+'</div>'
}
const peerLabel=p=>users[p]||'同伴';
function voice(){
 const f=draft.facts,k=draft.editing||nextSlot(f),[question,tips]=promptFor(f,k);
 const msg=draft.messages.slice(-1)[0],p=peers();
 if(!p.includes(draft.b))draft.b=p[0]||'';
 const review=!k;
 return title('说一句发单','home',btn('重填','resetVoice','link'))+
 '<div class="planIntro">'+brand()+'<div><b>豚豚帮你填单</b><small>'+(demo?'本机体验':draft.using||'支持语音或打字')+' · 只用虚拟信息</small></div></div>'+
 (msg?'<div class="lastLine">'+esc(msg)+'</div>':'')+
 (Object.keys(f).length?'<div class="card recap"><div class="bt"><b>互助草稿</b><small>点一项可改</small></div>'+planFacts(f,k)+'</div>':'')+
 '<div class="box question">'+esc(question)+'</div><div class="questions">'+tips.map((x,i)=>btn(esc(x),'hintVoice:'+i)).join('')+'</div>'+
 (review?'<div class="card"><h3>派给谁？</h3><div class="fgrid spacer">'+p.map(u=>btn(avatar(u)+esc(peerLabel(u)),'pickVoice:'+u,'radio '+(draft.b===u?'on':''))).join('')+'</div><label for="acceptTime">无人接单，多久退回？</label><select id="acceptTime">'+[[10,'10 秒（演示）'],[60,'1 分钟'],[300,'5 分钟'],[900,'15 分钟'],[1800,'30 分钟'],[3600,'1 小时']].map(([n,t])=>'<option value="'+n+'" '+(draft.ttl===n?'selected':'')+'>'+t+'</option>').join('')+'</select><p class="sub">下单冻结 '+esc(f.value)+' 分。收到后再确认放款。</p></div><div class="foot">'+btn('确认并派单','sendVoice','btn')+'</div>':
 '<form class="voiceForm card" data-form="speak"><div class="voiceLine"><input name="text" id="utterance" required maxlength="150" placeholder="输入回答，或点下方说话" autocomplete="off">'+submit('发送','btn')+'</div><div role="alert" class="error"></div><button type="button" class="record" id="recordBtn" data-k="record">'+ic('mic')+'点一下说话</button><small id="voiceHint">'+(demo?'体验区可打字或用输入法语音。登录后可直接录音。':'语音在服务器转成文字，确认文字后才提交。自由输入可由 OpenAI 提取任务信息，请勿输入个人资料。')+'</small></form>')+
 (draft.messages.length>1?'<details class="reviewHistory"><summary>查看问答</summary>'+draft.messages.map(m=>'<p>'+esc(m)+'</p>').join('')+'</details>':'')
}
async function answerVoice(text,quick=false){
 const d=draft,f=d.facts,k=d.editing||nextSlot(f);
 text=words(text.replace(/(\d)\s*[:：]\s*(\d)/,'$1:$2'),150);valid(!/取件码|验证码|手机号|密码|(?:\d[\s-]*){6}/.test(text),'请去掉取件码或个人资料');
 if(recording||transcribing||aiBusy)return;
 aiBusy=true;
 try{
  const el=$('voiceHint');if(el)el.textContent='正在整理…';
  let ext=null;
  if(!demo&&!quick&&text.length>=3&&!/^\d+(\.\d+)?\s*(分|积分)?$/.test(text)){
   try{ext=(await api('extract',{sid,category:f.cat||'',need:k,text})).fields}catch(e){if(!model||!account)throw e}
  }
  if(draft!==d||screen!=='voice')return;
  d.using=ext?'GPT-6 Luna 已提取':quick?'已选择选项':'本地识别';
  const got=parseReply(text,k,f,ext);
  if(got.value){try{canpay(model,role,points(got.value),now())}catch(e){delete got.value;toast(e.message,true)}}
  for(const [field,v] of Object.entries(got))if(v&&(field===k||!f[field]||/改为|改成|换成/.test(text)))f[field]=v;
  if(d.editing&&got[d.editing])d.editing='';
  d.messages.push(text);if(d.messages.length>20)d.messages.shift();
  paint();if(!Object.keys(got).length)toast('没听清这一项，请换个说法',true);
  const form=document.querySelector('.voiceForm');if(form&&form.getBoundingClientRect().bottom>innerHeight)form.scrollIntoView({block:'end'})
 }finally{aiBusy=false}
}
async function confirmVoice(){
 const f=draft.facts;valid(!nextSlot(f)&&!draft.editing,'请先补全任务');valid(peers().includes(draft.b),'请选择同伴');canpay(model,role,points(f.value),now());
 const desc='地点：'+f.pick+'，要求：'+f.goods+'，交接：'+f.dest+'，送达：'+f.when;
 valid(desc.length<=110,'交接说明太长，请点一下草稿精简内容');
 if(hasDispatch())return delivery.simple({type:'new',cat:f.cat,b:draft.b,ttl:Number(draft.ttl),value:f.value,title:f.cat==='其他'?f.title:f.cat+' · '+f.goods.slice(0,20),desc})
 const id=await action({type:'new',cat:f.cat,b:draft.b,ttl:draft.ttl,value:f.value,title:f.cat==='其他'?f.title:({'取快递':'帮取快递','带餐':'帮带餐','借还书':'帮忙借还书','打印':'帮忙打印'})[f.cat]+' · '+f.goods.slice(0,20),desc});
 orderId=id;fromDetail='home';draft=null;setPage('detail');toast('派单成功，已冻结积分')
}
async function voiceClick(el){
 const [k,v]=el.dataset.k.split(':');
 if(k==='createVoice'||k==='resetVoice'){if(!peers().length)return setPage('new');stopRecording(false);return startPlan()}
 if(!draft||screen!=='voice')return;
 if(k==='record')return micClick();
 if(k==='hintVoice'){stopRecording(false);return answerVoice(promptFor(draft.facts,draft.editing||nextSlot(draft.facts))[1][Number(v)],true)}
 if(k==='editFact'){stopRecording(false);if(v==='cat'){draft.facts={};draft.editing=''}else draft.editing=v;paint()}
 if(k==='pickVoice'){draft.b=v;paint(true)}
 if(k==='sendVoice')return confirmVoice()
}
document.addEventListener('change',e=>{if(e.target.id==='acceptTime'&&draft)draft.ttl=Number(e.target.value)});
function encodeWave(buffers,rate){
 const n=buffers.reduce((s,b)=>s+b.length,0),raw=new Float32Array(n);let j=0;for(const b of buffers){raw.set(b,j);j+=b.length}
 const len=Math.min(400000,Math.floor(n*16000/rate)),out=new ArrayBuffer(44+len*2),v=new DataView(out),word=(i,a)=>v.setUint16(i,a,true),uint=(i,a)=>v.setUint32(i,a,true),str=(p,s)=>{for(let k=0;k<s.length;k++)v.setUint8(p+k,s.charCodeAt(k))};
 str(0,'RIFF');uint(4,36+2*len);str(8,'WAVEfmt ');uint(16,16);word(20,1);word(22,1);uint(24,16000);uint(28,32000);word(32,2);word(34,16);str(36,'data');uint(40,len*2);
 for(let i=0;i<len;i++){let k=Math.floor(i*rate/16000),end=Math.max(k+1,Math.floor((i+1)*rate/16000)),sum=0;for(let a=k;a<end;a++)sum+=raw[a]||0;v.setInt16(44+i*2,Math.round(32767*Math.max(-1,Math.min(1,sum/(end-k)))),true)}
 return out
}
async function micClick(){
 if(recording)return stopRecording(true);
 if(transcribing)return;
 if(demo||!navigator.mediaDevices?.getUserMedia||!(window.AudioContext||window.webkitAudioContext)){if($('utterance'))$('utterance').focus();throw Error(demo?'登录后可录音，体验区请用输入法语音':'请用手机浏览器或键盘上的话筒')}
 let stream,ctx;
 try{
  ctx=new (window.AudioContext||window.webkitAudioContext)();await ctx.resume();
  stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true}});
  const mic=ctx.createMediaStreamSource(stream),tap=ctx.createScriptProcessor(4096,1,1),buffers=[];
  tap.onaudioprocess=e=>buffers.push(e.inputBuffer.getChannelData(0).slice());
  mic.connect(tap);tap.connect(ctx.destination);
  recording={mic,tap,stream,ctx,buffers};$('recordBtn').classList.add('live');$('recordBtn').innerHTML=ic('mic')+'说完点这里';$('voiceHint').textContent='正在听，最多 25 秒。说完再点一次。';
  speechStop=setTimeout(()=>stopRecording(true),25000);
 }catch{stream?.getTracks().forEach(t=>t.stop());ctx?.close().catch(()=>{});throw Error('请允许麦克风访问，或用键盘上的话筒')}
}
async function stopRecording(send){
 const r=recording;if(!r)return;recording=null;clearTimeout(speechStop);r.tap.onaudioprocess=null;r.tap.disconnect();r.mic.disconnect();r.stream.getTracks().forEach(t=>t.stop());r.ctx.close().catch(()=>{});
 const old=draft,btn=$('recordBtn'),el=$('utterance');
 if(btn){btn.classList.remove('live');btn.textContent=send?'正在识别…':'点一下说话'}
 if(!send||!el)return;
 transcribing=true;
 try{
  const blob=encodeWave(r.buffers,r.ctx.sampleRate);valid(blob.byteLength>4000,'录音太短，请重试');
  const res=await fetch('/saig/13/voice',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'audio/wav','X-TT13':'1',...liveHeaders(),'X-Room':String(sid)},body:blob,signal:AbortSignal.timeout(30500)});
  const data=await res.json();valid(data.text,data.err||'没听清，请再说一次');
  if(old===draft&&el.isConnected){el.value=(el.value+data.text).slice(0,150);$('voiceHint').textContent='请核对文字，点「发送」后继续。请勿发送私人资料。'}
 }catch(e){toast(/^[\u4e00-\u9fa5]/.test(e.message)?e.message:'暂时无法识别，可直接打字',true);if(el.isConnected)$('voiceHint').textContent='可以再试一次，或用输入法语音。'}
 finally{transcribing=false;if(btn?.isConnected)btn.innerHTML=ic('mic')+'再说一次'}
}
window.addEventListener('pagehide',()=>stopRecording(false));
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopRecording(false)});
