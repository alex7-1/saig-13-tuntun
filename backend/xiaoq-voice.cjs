'use strict'
// 按小Q视频 engine/voices.json 的 Q 和故事版配音流程配置。客户端不能选音色、改提示或传凭据。
const fs=require('node:fs'),{randomUUID}=require('node:crypto')
const endpoint='https://openspeech.bytedance.com/api/v3/tts/unidirectional'
const voice='zh_male_tiancaitongsheng_uranus_bigtts'
const resource='seed-tts-2.0'
// 豚豚说话的地方（助手、圆桌、衣橱试听）都用这一个声音（D-031）。
const rate=25
// 每人每天最多读多少字（D-031）。火山按字数收费；超了只显示文字。已缓存的固定问候和试听句不算。
const perUser=()=>Number(process.env.SAIG13_TTS_USER_DAILY||2000)
const common=new Set([
 '你好，我是豚豚。今天想让我帮你做什么？','你好，我是豚豚。想接单，还是查我的单？',
 '想让我帮你带什么？','这本书是从图书馆取，还是送到图书馆？','要带哪本书？请说书名。',
 '想吃什么？比如鸡腿饭，或热干面。','从哪里取？比如南门驿站，或图书馆。',
 '送到哪里？比如教学楼，或三号楼下。','几点前送到？也可以说半小时内。','要给多少积分？单笔最多 50。',
 '我没听清，请再说一遍。','已取消这次操作。已有订单不变。还想办什么？',
 // 衣橱「试听」四种性格各一句（和 pal-dress.js 的 traits 一致）
 '卖完了？我马上换一样！','我们约十二点半，在南门见。','顺路的话，一起送好不好呀？','两单顺路，一起送省一分！'
])
const prompts=new Map()
const fail=()=>{throw Error('小Q朗读暂时不可用，请稍后再试。')}
function key(){
 try{
  const raw=process.env.SAIG13_TTS_KEY||fs.readFileSync('/etc/saig13-xiaoq.key','utf8')
  const secret=raw.trim()
  if(secret&&!/[\s\x00-\x1f]/.test(secret))return secret
 }catch{}
 return fail()
}
// 放行：积分数字、钟点、公开地点（食堂、驿站、几号楼下）、豚豚名字。
// 挡掉：连着 7 位以上的数字（电话、订单号）、取件码这类词、网址、@、长串字母数字、宿舍房间号（几栋几零几、几零几室）。
function checkText(text){
 if(typeof text!=='string'||!text.trim()||text.length>150||/[\x00-\x1f<>@\\]|https?:|验证码|取件码|邮箱|银行卡|密码|身份证|联系方式|收款码|宿舍号|寝室号|门牌|[a-z0-9_-]{16,}/i.test(text)||/[0-9零一二三四五六七八九]{7}/.test(text.normalize('NFKC').replace(/[\s,，.。-]/g,''))||/(栋|幢|号楼|单元)\s*[0-9]{3,4}|[0-9]{3,4}\s*(室|房间|寝)/.test(text.normalize('NFKC')))throw Error('请仅使用简短的虚拟互助信息。')
}
// 网关按顺序返回多个 JSON 对象。字符串内可能有引号、括号及转义，不能直接按换行或右括号切分。
function decode(raw){
 const chunks=[]
 let start=0,depth=0,quoted=false,escape=false,done=false
 for(let i=0;i<raw.length;i++){
  const ch=raw[i]
  if(!depth){
   if(/\s/.test(ch))continue
   if(ch!=='{'||done)fail()
   start=i
  }
  if(quoted){
   if(escape)escape=false
   else if(ch==='\\')escape=true
   else if(ch==='"')quoted=false
  }else if(ch==='"')quoted=true
  else if(ch==='{')depth++
  else if(ch==='}'&&--depth===0){
   const part=JSON.parse(raw.slice(start,i+1))
   if(![0,20000000].includes(part.code??0))fail()
   if(part.data){
    if(typeof part.data!=='string'||!/^[a-zA-Z0-9+/]+={0,2}$/.test(part.data))fail()
    chunks.push(Buffer.from(part.data,'base64'))
   }
   if(part.code===20000000)done=true
  }
 }
 const audio=Buffer.concat(chunks)
 if(!done||depth||audio.length<1000||!(audio.toString('ascii',0,3)==='ID3'||(audio[0]===255&&(audio[1]&224)===224)))fail()
 return audio
}
async function synth(text,secret){
 const context=/冻结|放款|确认|送达|全校抢单|积分/.test(text)?
  '像朋友认真核对一遍，普通话，语气亲切自然。地点、时间、积分和确认词都要逐字读清楚。':
  '像跟好朋友面对面说话，普通话，轻快亲切，耐心自然，不夸张。'
 const body={user:{uid:'saig13'},req_params:{text,speaker:voice,
  audio_params:{format:'mp3',sample_rate:24000,speech_rate:rate,loudness_rate:0,enable_subtitle:true},
  additions:JSON.stringify({context_texts:[context]})}}
 const r=await fetch(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(22000),
  headers:{'Content-Type':'application/json','X-Api-Key':secret,'X-Api-Resource-Id':resource,'X-Api-Request-Id':randomUUID()},
  body:JSON.stringify(body)})
 if(!r.ok||!r.body){await r.body?.cancel().catch(()=>{});fail()}
 let n=0
 const data=[]
 for await(const chunk of r.body){
  n+=chunk.length
  if(n>3000000)fail()
  data.push(chunk)
 }
 return decode(Buffer.concat(data).toString('utf8'))
}
let day='',used=0,busy=0
const spent=new Map()
// who：登录账号编号，只用来数这个人今天读了多少字，不发给火山。
async function read(text,who){
 checkText(text)
 if(common.has(text)&&prompts.has(text))return prompts.get(text)
 const today=new Date(Date.now()+28800000).toISOString().slice(0,10)
 if(day!==today){day=today;used=0;spent.clear()}
 const mine=spent.get(who)||0
 if(who!=null&&mine+text.length>perUser())throw Error('今天的朗读用完了，明天再听。')
 if(busy>=4||used>=Number(process.env.SAIG13_TTS_DAILY||1500))fail()
 const secret=key()
 used++;busy++
 if(who!=null)spent.set(who,mine+text.length)
 try{
  const audio=await synth(text,secret)
  // 只缓存固定问候、问题和试听句。订单内容、昵称、积分和聊天文字不会写入缓存。
  if(common.has(text))prompts.set(text,audio)
  return audio
 }catch{
  if(who!=null)spent.set(who,Math.max(0,(spent.get(who)||0)-text.length))
  return fail()
 }finally{busy--}
}
module.exports={read,decode,rate,perUser}

