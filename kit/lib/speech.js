// 豚豚的“核对员”和规则兜底。纯函数，不碰页面。打包时放在 Hub 之后（kit/build.cjs），测试可直接在 node 里调用。
// 注意：旧版 iPhone Safari 不支持正则后行断言，这里一律不用 (?<= / (?<!。
// 地点叫法只读校园地图（Hub.sites 的 alias），本文件不另存地点表。
//
// 分工（2026-12-18 总管定）：理解需求、记上下文、追问、听改口由大模型做（Codex 在接）。
// 本文件不再扩理解规则，只做两件事：
//
// ── 一、核对员：模型理解完，交给本人确认之前必须过一遍 ──
// Speech.check(模型草稿, {said:本轮原话, nowMin, cap:可用积分, rollover}) → {ok, draft, fixed, problems, ask}
//   rollover=true（语音对话用）：时间只存钟点，过了现在就算明天，和对话读回的“明天几点”一致，不再按下午改成晚上。
//   said 里说了“明天/明早/明晚”：只认明天、而且不超过 24 小时（钟点要早于现在）；说了后天、下周、星期几：不收，请说今天或明天。
//   返回的 draft.day 是“今天”或“明天”。
//   模型草稿：{item, from, to, time, fee}，值可以是口语（“桂圆食堂”“三栋”“七点前”“十二块”“12”），由这里规范。
//   draft     规范后的副本：地点换成地图名，时间 HH:MM，积分字符串。核不过的格清空，不猜值（尤其积分）。
//   fixed     [[格, 原值, 新值]]，被规范过的格，可用来读回“已按桂园食堂填”。
//   problems  [{slot, text, chips}]，按 物品→取件点→送达点→时间→积分 排好；slot 为 '' 表示原话有真钱或隐私，整单拦下。
//   ask       problems[0]，一次只问这一项：text 读出来，chips 是可点的回答（'fill:格:值'）。
//   ok=true   才能进入“本人确认派单”。核对员从不发单、不冻结积分。
//   核对的规则：积分大于 0、最多 50、最多两位小数、不超过 cap，元/现金/转账一律拦；地点必须在校园地图上，取送不同；
//   时间是今天、还没过（“七点前”在下午说按 19:00）；物品不含个人信息。
//
// ── 二、规则兜底：模型断线或超时时，派单页 speak() 按下面的顺序自己理解 ──
// 草稿 d 的格式同 Hub.fresh()：{item, from, to, time:'HH:MM', fee:'整数字符串', direction, ...}。
// nowMin 是北京时间当天分钟数（15:00 → 900），由调用方给，便于测试。
//
// 1. Speech.tidy(原话) → {text, virtual}
//    口语整理。text 交给后面每一步；virtual=true 表示把“十二块”按积分换过。先调用它，再做 Hub.guardText 隐私和真钱检查。
// 2. Speech.fix(text, d, nowMin) → null | {patch} | {ask} | {text}（已有草稿时才调用）
//    {patch:{格:值}, revised}  改口或短回答，只改这几格，调用方 Object.assign 到草稿。revised=true 是改口（可说“改好了”）。
//    {ask:{text, chips:[[按钮字, 'fill:格:值'], ...]}}  要问一句：读出 text，按钮可点也可说。chips 可能为空。
//    {text}  改口后说了一整句：用这个 text 代替原话，继续第 3 步。
//    null    不是改口也不是短回答，原话继续第 3 步。
// 3. Hub.understand(text, AI字段, d) → {draft} | {warn} | {action}（原解析，不在本文件）
// 4. Speech.settle(新草稿, text, nowMin, virtual) → {msg, chips}
//    就地补算时间（相对时间、“七点前”按晚上）；地图上没有的地点给 msg 和 chips；“十二块”在 msg 里说明是虚拟积分。msg 为空就照常追问。
// 追问：Speech.slot(d) → 'item'|'from'|'to'|'time'|'fee'|'dir'|''（''=齐了）；
//       Speech.asks[slot] 是一句口语问句；Speech.choices(slot, d, nowMin) 给可点的回答（积分只给按钮，不预选）。
// 本文件只改草稿，从不发单、不冻结积分。发单仍要本人确认。
 const D='零一二两三四五六七八九十百'
 const toNum=s=>/^\d+$/.test(s)?Number(s):Campus.num(s)
 const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
 // 地点叫法只读校园地图（Hub.sites 的 alias：kit/lib/domain.js 和 kit/lib/campus.mjs），这里不另存一份。
 // 先认长名，避免“南门驿站”被拆成“南门”。
 const known=Hub.sites.flatMap(p=>(p.alias||p.name).split('|').map(a=>[a,p.name])).sort((a,b)=>b[0].length-a[0].length)
 const knownRe=new RegExp(known.map(x=>esc(x[0])).join('|'),'g')
 const canon=a=>known.find(x=>x[0]===a)?.[1]||''
 function places(s){return [...String(s).matchAll(knownRe)].map(m=>({name:canon(m[0]),i:m.index,len:m[0].length}))}
 // 只差一个字的就近匹配，只用于四个字的地名，首尾至少一半一致。
 const long=Hub.sites.map(p=>p.name).filter(n=>n.length===4)
 function fuzzy(s){
  for(let i=0;i+4<=s.length;i++){
   const w=s.slice(i,i+4)
   if(long.includes(w))continue
   const hit=long.find(n=>[...n].filter((c,k)=>c!==w[k]).length===1&&(n.slice(0,2)===w.slice(0,2)||n.slice(2)===w.slice(2)))
   if(hit&&/[一-鿿]{4}/.test(w)&&!places(w).length){s=s.slice(0,i)+hit+s.slice(i+4);i+=3}
  }
  return s
 }
 // 前一个字是“点”或“:”时，“十二分”是钟点，不是积分。
 const notClock=(s,at)=>!/[点:：时]/.test(s[at-1]||'')
 function tidy(raw){
  let s=String(raw||'').normalize('NFKC').replace(/\s+/g,'').replace(/號/g,'号').replace(/點/g,'点').replace(/積分/g,'积分').replace(/塊/g,'块')
  let virtual=false
  s=s.replace(/^(?:(?:嗯+|呃+|额+|啊+|喂|那个|豚豚|豚伢|你好)[，,、。]?)+/,'').replace(/[嗯呃]+[，,、]?/g,'')
  // 时间口语
  s=s.replace(/今天晚上|今晚/g,'晚上').replace(/今天(下午|中午|上午|早上|傍晚)/g,'$1').replace(/今早|今天早上/g,'早上')
  s=s.replace(/一刻钟/g,'15分钟').replace(/三刻钟/g,'45分钟').replace(/半个?(?:小时|钟头)/g,'半小时')
  s=s.replace(new RegExp('(['+D+'\\d]+)个半(?:小时|钟头)','g'),(_,n)=>(toNum(n)*60+30)+'分钟')
  s=s.replace(new RegExp('(['+D+'\\d]+)个?(?:小时|钟头)(之?内|以内|后)','g'),(_,n,t)=>toNum(n)*60+'分钟'+(t==='后'?'后':'内'))
  s=s.replace(/以内/g,'内').replace(/点钟/g,'点')
  // 宿舍楼：三栋、第3幢、5舍、六号宿舍、宿舍7栋 → N号楼下
  s=s.replace(new RegExp('宿舍(['+D+'\\d]+)(?:栋|幢|号楼)','g'),(_,n)=>toNum(n)+'号楼下')
  s=s.replace(new RegExp('第?(['+D+'\\d]+)(?:号)?(?:栋|幢|舍|号楼|号宿舍楼?|号公寓|号寝室楼)(?:楼下|下面|门口|大门|下)?','g'),(_,n)=>toNum(n)+'号楼下')
  s=s.replace(knownRe,m=>canon(m)||m)
  s=fuzzy(s)
  // 积分：十二块、12块钱、给十二分、积分给十二 → 12积分。元、现金、转账仍由隐私和真钱检查拦下。
  s=s.replace(new RegExp('(['+D+'\\d]+)(?:个)?块(?:钱)?(?=$|[，,。！!？?；;吧啊呀的]|跑腿|报酬|辛苦|谢谢|积分)','g'),(_,n)=>{virtual=true;return toNum(n)+'积分'}).replace(/积分积分/g,'积分')
  s=s.replace(new RegExp('积分(?:给|是|为|就|要)(['+D+'\\d]+)(?![\\d'+D+']|分钟|点|号)','g'),(_,n)=>toNum(n)+'积分')
  s=s.replace(new RegExp('(['+D+']+|\\d+)(个)?(虚拟)?(积分|分(?!钟))','g'),(m,n,_g,_v,unit,at,all)=>notClock(all,at)?toNum(n)+'积分':m)
  // “一块蛋糕”的块是量词，不是钱。
  s=s.replace(new RegExp('(['+D+'\\d]+)块(?=[\\u4e00-\\u9fff])(?!钱)','g'),'$1份')
  // 原解析会把“快递在”读成“递在”（送到），这里说清是取件地点。
  s=s.replace(/(快递|包裹)(?:放)?在/g,'$1从')
  return {text:s,virtual}
 }
 // 草稿现在缺哪一项：物品 → 取件点 → 送达点 → 时间 → 积分。
 function slot(d){
  if(!d)return 'item'
  if(d.direction)return 'dir'
  if(!d.item||/^(书|一本书|本书|饭|餐|午饭|晚饭|外卖)$/.test(d.item))return 'item'
  if(!Hub.site(d.from))return 'from'
  if(!Hub.site(d.to)||d.to===d.from)return 'to'
  if(!Campus.clock(d.time))return 'time'
  if(!/^\d{1,2}(\.\d{1,2})?$/.test(String(d.fee))||+d.fee<=0||+d.fee>50)return 'fee'
  return ''
 }
 const hm=t=>t?Number(t.slice(0,2))*60+Number(t.slice(3,5)):-1
 const clock=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
 // “七点前”在下午说，按晚上七点理解。
 function later(t,nowMin){
  if(!Campus.clock(t))return t
  const m=hm(t)
  return m<=nowMin&&m<720&&m+720>nowMin?clock(m+720):t
 }
 function relative(s,nowMin){
  const m=s.match(new RegExp('(['+D+'\\d]+)分钟(?:后|之?内|前)'))
  const n=m?toNum(m[1]):/半小时(?:内|后)/.test(s)?30:0
  return n>0&&nowMin+n<1440?clock(nowMin+n):''
 }
 // 地图上没有的地点，给最像的几个已有地点。
 const unknownRe=/东门|西门|北门|正门|后门|侧门|[东西北]区|[一二三四五六七八九十\d]+食堂|大食堂|食堂|超市|小卖部|操场|田径场|实验楼|行政楼|校医院|医务室|快递柜|丰巢|门卫室?|收发室|宿舍区|宿舍/
 // 说的是哪一类地方 → 地图上同一类的地点（名字或类型从地图读）。
 const like=re=>Hub.sites.filter(p=>re.test(p.name)||re.test(p.type||'')).map(p=>p.name)
 const nearMap=[[/门|门卫|收发室|快递柜|丰巢|超市|小卖部/,like(/门/)],[/食堂/,like(/^食堂$/)],[/操场|田径场/,like(/体育/)],[/实验楼|行政楼|区|医/,like(/教学楼|图书馆/)],[/宿舍/,like(/号楼下$/).slice(0,3)]].map(([re,list])=>[re,list.slice(0,3)])
 function unknown(s){
  const rest=s.replace(knownRe,m=>'＃'.repeat(m.length))
  const m=rest.match(unknownRe)
  if(!m)return null
  const before=s.slice(0,m.index)
  const lf=Math.max(before.lastIndexOf('从'),before.lastIndexOf('取'),before.lastIndexOf('拿'),before.lastIndexOf('在'))
  const lt=Math.max(before.lastIndexOf('送'),before.lastIndexOf('到'),before.lastIndexOf('交'),before.lastIndexOf('放'))
  const after=s.slice(m.index+m[0].length,m.index+m[0].length+2)
  const hint=lt>lf?'to':lf>lt?'from':/取|拿|领/.test(after)?'from':''
  return {name:m[0],slot:hint,near:(nearMap.find(([re])=>re.test(m[0]))||[,like(/^(南门|图书馆)$/)])[1]}
 }
 const slotWords=[['from',/取件|取货|取的地方|从哪|起点/],['to',/送达|送到|送去|交接|终点|送的地方/],['time',/时间|几点|截止/],['fee',/积分|报酬|跑腿费|酬劳/],['item',/物品|东西|书名|要带的/]]
 const lead=/^(?:不对|不是这样|不是的|错了|说错了|搞错了|弄错了|听错了|应该是|我说的是|我是说|更正一下|更正|纠正一下|改一下|重新说)[，,。!！、]*/
 const feeOnly=s=>{
  const m=s.match(new RegExp('^(?:那就给|就给|给他|给她|给|就|加到|改成|那就|是)?(\\d{1,3}(?:\\.\\d{1,2})?|['+D+']{1,4})(?:个)?(?:积分|分)?(?:吧|好了|就行|就好)?[。！!]?$'))
  return m?(m[1].includes('.')?m[1]:String(toNum(m[1]))):''
 }
 // 改口：“不对，是南门”“不是图书馆是教学楼”“时间改成八点前”“改成十五分”。
 // 返回 {patch} 直接改；{ask} 要问一句；null 表示这不是改口。
 function revise(s,d,nowMin=710){
  if(!d)return null
  let rest='',wrong='',forced=''
  const swap=s.match(/^不是(.+?)[，,]?而?是(.+)$/)
  const field=s.match(/^(取件点?|取件地点|取货点|送达点?|送达地点|送到|交接点?|交接地点|时间|送达时间|积分|报酬|跑腿费|物品|东西|书名)(?:改成|换成|改为|改到|换到|是)(.+)$/)
  if(swap){wrong=swap[1];rest=swap[2]}
  else if(field){rest=field[2];forced=slotWords.find(([,re])=>re.test(field[1]))?.[0]||''}
  else if(lead.test(s))rest=s.replace(lead,'').replace(/^(?:是|改成|换成|改为|改到)/,'')
  else if(/^(?:改成|换成|改为|改到|换到)/.test(s))rest=s.replace(/^(?:改成|换成|改为|改到|换到)/,'')
  else return null
  rest=rest.replace(/[。！!，,]+$/,'')
  if(!rest)return {ask:{text:'哪一项不对？点一下草稿里的那一格，或直接说正确的。',chips:[]}}
  // 改口后说了一整句：去掉“不对”，整句和原草稿合并重新理解。
  if(rest.length>10&&!swap&&!field)return {text:rest}
  if(!forced)forced=slotWords.find(([k,re])=>k!=='item'&&re.test(rest))?.[0]||''
  const at=places(rest),gone=unknown(rest)
  if(at.length===1||gone&&!at.length){
   const p=at[0]?.name
   let k=forced==='from'||forced==='to'?forced:''
   if(!k&&wrong){const w=places(wrong)[0]?.name;k=w&&d.from===w?'from':w&&d.to===w?'to':''}
   if(!k&&/^(?:从|在)/.test(rest)||/(?:取|拿|领)$/.test(rest))k='from'
   if(!k&&/^(?:送到|送去|到|交到|放到)/.test(rest))k='to'
   if(!k&&gone?.slot)k=gone.slot
   if(!k&&d.from&&!d.to)k='from'
   if(!k&&d.to&&!d.from)k='to'
   if(!k&&!d.from&&!d.to)k=slot(d)==='from'?'from':'to'
   if(!p)return {ask:{text:'地图上没有'+gone.name+'，选一个最近的地点：',chips:gone.near.filter(n=>Hub.site(n)).map(n=>[n,'fill:'+(k||'to')+':'+n])}}
   if(!k)return {ask:{text:'把'+p+'改成取件点，还是送达点？',chips:[['改取件点','fill:from:'+p],['改送达点','fill:to:'+p]]}}
   return {patch:{[k]:p}}
  }
  if(at.length===2){
   const r=Hub.understand(rest,{},{...d,from:'',to:''})
   if(r.draft?.from&&r.draft?.to)return {patch:{from:r.draft.from,to:r.draft.to}}
  }
  const fee=feeOnly(rest)
  if(fee&&forced!=='time')return {patch:{fee}}
  if(forced==='fee'){const n=rest.match(new RegExp('\\d+|['+D+']+'));if(n)return {patch:{fee:String(toNum(n[0]))}}}
  const rel=relative(rest,nowMin)
  if(rel)return {patch:{time:rel}}
  if(forced==='time'||/[点:：]|前$/.test(rest)){
   const r=Hub.understand(rest,{},{...d,time:''})
   if(r.draft?.time)return {patch:{time:later(r.draft.time,nowMin)}}
  }
  if(/^[\p{Script=Han}《》A-Za-z0-9]{1,16}$/u.test(rest)){
   const r=Hub.understand(rest,{},{...d,item:''})
   let item=r.draft?.item||''
   if(/《/.test(d.item||'')&&item===rest&&/^[\p{Script=Han}]{2,12}$/u.test(rest))item='《'+rest+'》'
   if(!item&&forced==='item'&&/^[\p{Script=Han}]{2,12}$/u.test(rest))item=rest
   if(item)return {patch:{item}}
  }
  // 改口后说了一整句：去掉“不对”，整句重新理解。
  return rest.length>8?{text:rest}:null
 }
 // 正在追问某一项时，短回答直接填进这一格。
 function answer(s,need,d,nowMin=710){
  if(!d||!need||s.length>16)return null
  if(need==='fee'){const fee=feeOnly(s);return fee?{patch:{fee}}:null}
  if(need==='from'||need==='to'){
   const at=places(s)
   if(at.length!==1)return null
   const other=need==='from'?/送到|送去|交到|放到/:/^从|取$|拿$/
   if(other.test(s))return null
   return {patch:{[need]:at[0].name}}
  }
  if(need==='time'){
   const rel=relative(s,nowMin)
   if(rel)return {patch:{time:rel}}
   if(/[点:：]/.test(s)&&!places(s).length){
    const r=Hub.understand(s,{},{...d,time:''})
    if(r.draft?.time)return {patch:{time:later(r.draft.time,nowMin)}}
   }
  }
  return null
 }
 // 追问时可以点的选项。积分只给按钮，不预先选中。
 function choices(need,d,nowMin=710){
  const kind=d?.item?Hub.group(d.item):''
  // 常用点按类型从地图挑，名字必须在地图上。
  const pick=({取快递:like(/驿站/),借还书:like(/^图书馆$/),打印:like(/打印/),带餐:like(/^(食堂|餐厅)$/)}[kind]||like(/^(南门驿站|图书馆|打印店)$/)).slice(0,3)
  if(need==='from')return pick.filter(n=>n!==d?.to).map(n=>[n,'fill:from:'+n])
  if(need==='to')return ['教学楼','图书馆','3号楼下','南门'].filter(n=>Hub.site(n)&&n!==d?.from).slice(0,3).map(n=>[n,'fill:to:'+n])
  if(need==='time'){
   const list=[[30,'30 分钟内'],[60,'1 小时内']].filter(([n])=>nowMin+n<1440).map(([n,t])=>[t,'fill:time:'+clock(nowMin+n)])
   const h=Math.floor(nowMin/60)+2
   if(h<=22)list.push([h+':00 前','fill:time:'+clock(h*60)])
   return list
  }
  if(need==='fee')return [5,8,10].map(n=>[n+' 积分','fill:fee:'+n])
  return []
 }
 // 已有草稿时先看是不是改口或短回答。revised 表示用户在改口。
 function fix(v,d,nowMin=710){
  if(!d)return null
  const r=revise(v,d,nowMin)
  if(r)return {...r,revised:true}
  return answer(v,slot(d),d,nowMin)
 }
 // 整句理解之后：补算相对时间，“七点前”按下午理解；地图上没有的地点给选项；“十二块”提示虚拟积分。
 function settle(d,v,nowMin=710,virtual=false){
  d.time=later(relative(v,nowMin)||d.time,nowMin)
  let msg='',chips=null
  const lost=unknown(v),k=lost&&(lost.slot||(!d.to?'to':!d.from?'from':''))
  if(lost&&k&&!Hub.site(d[k])){msg='地图上没有'+lost.name+'，选一个最近的地点：';chips=lost.near.filter(n=>n!==d.from&&n!==d.to).map(n=>[n,'fill:'+k+':'+n])}
  if(virtual&&d.fee)msg='已按 '+d.fee+' 虚拟积分填入。'+(msg||asks[slot(d)]||'')
  return {msg,chips}
 }
 // ── 核对员 ──
 // 大模型（或任何别的理解方）给出草稿后，用规则逐项核对，不替模型理解，也不猜缺的值。
 // check(草稿, {said:原话, nowMin, cap:可用积分上限}) →
 //  {ok, draft:规范后的副本, fixed:[[格,原值,新值]], problems:[{slot, text, chips}], ask:第一项问题}
 //  ok=true 才能进入本人确认；问题按 物品→取件点→送达点→时间→积分 排序，一次只问第一项。
 function placeOf(v){
  const t=tidy(String(v||'')).text
  if(Hub.site(t))return {name:t}
  const at=places(t)
  if(at.length===1&&at[0].len>=t.length-2)return {name:at[0].name}
  const lost=unknown(t)
  return {lost:lost||{name:String(v||''),near:[]}}
 }
 function timeOf(v,nowMin){
  const raw=String(v||'').trim()
  if(Campus.clock(raw))return later(raw,nowMin)
  const t=tidy(raw).text
  const rel=relative(t,nowMin)
  if(rel)return rel
  const r=t&&Hub.understand(t,{},{...Hub.fresh(),item:'x',time:''})
  return r?.draft?.time?later(r.draft.time,nowMin):''
 }
 function feeOf(v){
  if(typeof v==='number')return Number.isFinite(v)?String(v):''
  const t=tidy(String(v||'')).text.replace(/积分$/,'')
  if(/^\d+(\.\d+)?$/.test(t))return t
  return new RegExp('^['+D+']{1,4}$').test(t)?String(toNum(t)):''
 }
 function check(input,{said='',nowMin=710,cap=50,rollover=false}={}){
  const d={...Hub.fresh(),...input},fixed=[],problems=[]
  const note=(k,v)=>{if(String(d[k]??'')!==String(v))fixed.push([k,d[k],v]);d[k]=v}
  const say=(slot,text,chips=[])=>problems.push({slot,text,chips})
  // 原话里有真钱、隐私或越权说法：整单拦下，不往下核对。
  const guard=said&&Hub.guardText(tidy(said).text)
  if(guard)return {ok:false,draft:d,fixed,problems:[{slot:'',text:guard,chips:[]}],ask:{slot:'',text:guard,chips:[]}}
  const item=String(d.item||'').trim()
  if(!item||/^(书|一本书|本书|饭|餐|午饭|晚饭|外卖)$/.test(item))say('item',asks.item)
  else if(Hub.guardText(item)||item.length>18)say('item','物品名里不要有个人信息，18 个字以内。')
  for(const k of ['from','to']){
   if(!d[k]){say(k,asks[k],choices(k,d,nowMin));continue}
   const p=placeOf(d[k])
   if(p.name)note(k,p.name)
   else{say(k,'地图上没有'+p.lost.name+'，选一个最近的地点：',p.lost.near.filter(n=>n!==d.from&&n!==d.to).map(n=>[n,'fill:'+k+':'+n]));note(k,'')}
  }
  if(d.from&&d.from===d.to)say('to','取件和送达不能是同一个地点。',choices('to',d,nowMin))
  // 哪一天：原话或时间里说了才算。只派今天和明天（24 小时内）的单。
  const dayText=String(said||'')+String(d.time||'')
  const far=/后天|大后天|下周|下星期|下礼拜|星期[一二三四五六日天]|礼拜[一二三四五六日天]|周[一二三四五六日]/.test(dayText)
  const tomorrow=/明天|明早|明晚|明儿|明日/.test(dayText),today=/今天|今晚|今早|今儿/.test(dayText)
  const raw=String(d.time||'').replace(/^(今天|明天)\s*/,'')
  // 按钟点存、过了算明天时，不再把“七点”按下午改成 19:00（nowMin 传 -1 即不改）；相对时间仍从现在算。
  const keep=v=>Campus.clock(v)?v:relative(tidy(v).text,nowMin)||timeOf(v,-1)
  const time=!raw?'':rollover||tomorrow?keep(raw):timeOf(raw,nowMin)
  if(d.time&&time!==d.time)note('time',time)
  d.day=''
  if(far)say('time','只能派今天和明天的单，请说今天或明天几点。',choices('time',d,nowMin))
  else if(!time)say('time',asks.time,choices('time',d,nowMin))
  else if(tomorrow&&hm(time)>nowMin)say('time','最远只能约到明天这个时候，请说早一点的时间。',choices('time',d,nowMin))
  else if(hm(time)<=nowMin&&(!rollover&&!tomorrow||today))say('time','这个时间已经过了，请说一个之后的时间。',choices('time',d,nowMin))
  else d.day=hm(time)<=nowMin?'明天':'今天'
  if(/元|现金|转账|人民币|红包|支付宝|微信|块钱/.test(String(d.fee??''))){say('fee','这里只用虚拟积分，不能收付真钱。',choices('fee',d,nowMin));note('fee','')}
  const fee=d.fee===''||d.fee==null?'':feeOf(d.fee)
  note('fee',fee)
  // 不猜金额：没说就问，不填默认值。
  // 与派单表单一致：大于 0、最多 50、最多两位小数。
  if(!fee){if(!problems.some(p=>p.slot==='fee'))say('fee',asks.fee,choices('fee',d,nowMin))}
  else if(!/^\d{1,2}(\.\d{1,2})?$/.test(fee)||+fee<=0||+fee>50)say('fee','积分要大于 0、最多 50。',choices('fee',d,nowMin))
  else if(+fee>cap)say('fee','超过可用积分，最多 '+cap+'。',choices('fee',d,nowMin).filter(c=>+c[1].split(':')[2]<=cap))
  const order=['','item','from','to','time','fee']
  problems.sort((a,b)=>order.indexOf(a.slot)-order.indexOf(b.slot))
  return {ok:!problems.length,draft:d,fixed,problems,ask:problems[0]||null}
 }
 const asks={item:'要带什么？说物品或书名就行。',from:'从哪里取？',to:'送到哪里？',time:'几点前送到？',fee:'给多少积分？1 到 50 都行。'}
