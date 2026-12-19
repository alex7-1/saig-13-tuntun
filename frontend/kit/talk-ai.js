// 模型只能给出意图和本轮修改。核对文案、动作、积分及确认口令均由原订单流程产生。
function talkNeed(d){
 if(!d)return 'none'
 if(d.direction)return 'direction'
 if(!d.item||d.item==='书'||genericMeal(d.item))return 'item'
 if(!Hub.site(d.from))return 'from'
 if(!Hub.site(d.to)||d.to===d.from)return 'to'
 if(!Campus.clock(d.time))return 'time'
 if(!d.fee||+d.fee<=0||+d.fee>50)return 'fee'
 return 'none'
}
const directedTalk=v=>/指定|只给|只让|派给|发给|让.+来接|不.{0,3}(全校|公开|自动)|别.{0,3}(全校|公开|自动)|私下|仅限/.test(v)
function talkTarget(c,v,prev){
 const specify=directedTalk(v)
 const auto=!account.group&&!specify&&(/自动派单|全校抢单|公开抢单/.test(v)||(prev?.auto??true))
 if(!auto){
  const matches=peers().filter(k=>names[k]&&v.includes(names[k]))
  if(specify||matches.length)c.select=matches.length===1?matches[0]:''
 }else c.select=''
 return auto
}
async function askTalkAI(c,input){
 const d=c.d||{},controller=c.thinking=new AbortController()
 const timer=setTimeout(()=>controller.abort(),50000)
 try{
  let text=input
  for(const name of Object.values(names).filter(n=>n&&n.length>=2).sort((a,b)=>b.length-a.length)){
   if(d.item?.includes(name))return null
   text=text.replaceAll(name,'同伴')
  }
  if(talkPrivate(text)||d.item&&(talkPrivate(d.item)||Hub.guardText(d.item)))return null
  const draft={item:d.item,from:d.from,to:d.to,time:d.time,fee:d.fee}
  const r=await fetch('/saig/13/api',{method:'POST',credentials:'same-origin',redirect:'error',cache:'no-store',
   headers:{'Content-Type':'application/json','X-TT13':'1',...liveHeaders()},
   body:JSON.stringify({op:'talkAI',sid:c.space,ai:'v2',consent:c.engine==='cloud',text,draft,need:talkNeed(c.d)}),
   signal:controller.signal})
  if(!r.ok)return null
  return (await r.json()).turn
 }catch{return null}finally{clearTimeout(timer);c.thinking=null}
}
// 地点必须能在本轮语音中找到，也允许把上次的两个地点对调。
function mentionedPlace(site,v,d){
 if(!Hub.site(site))return false
 const normalized=v.replace(/([一二两三四五六七八九十\d]+)(?:号楼|栋|舍|号宿舍楼|号公寓)(?:楼下|下|门口|大门)?/g,(_,n)=>Campus.num(n)+'号楼下')
 if(/号楼下$/.test(site))return (new RegExp('(^|\\D)'+site)).test(normalized)
 if(normalized.includes(site)||Hub.site(site).alias&&new RegExp(Hub.site(site).alias).test(normalized))return true
 return site==='图书馆'&&d.direction&&/馆里|那里|送来|送去|去取|取书|^(取|拿|借|还|送)(回来|过去)?$/.test(v)
}
function heardItem(item,v){
 if(!item||!safeSpoken(item)||item.length>18||talkPrivate(item))return false
 const name=item.replace(/[《》]/g,'')
 if(!name)return false
 if(v.includes(name))return true
 if(!/^《.+》$/.test(item))return item==='书'&&/小说|教材/.test(v)
 // 允许口语书名少量缺字、近音或“怎么 / 怎样”，仍须在整单核对时念出书名。
 if(name.length<4)return false
 let last=Array(v.length+1).fill(0)
 for(const ch of name){
  const row=[last[0]+1]
  for(let j=1;j<=v.length;j++)row.push(Math.min(row[j-1]+1,last[j]+1,last[j-1]+Number(v[j-1]!==ch)))
  last=row
 }
 return Math.min(...last)<=Math.min(3,Math.floor(name.length*.4))
}
function understoodDraft(c,v,r){
 if(account.side==='take')return '这里是扫码接单页。发单请从派单入口进入。'
 const prev=c.d,d=prev?{...prev}:Hub.fresh()
 const direction=!d.from&&!d.to&&!d.direction&&/图书馆/.test(v)&&/书|小说|教材|《/.test(v)&&
  (r.ask==='direction'||/我.{0,5}(要去|去|前往|路过)图书馆/.test(v)&&!(r.from&&r.to)&&!/(从|送到|带到|送去)图书馆|图书馆.{0,4}(借|取|拿|还)/.test(v))
 let unverified=false
 if(r.item&&r.item!==d.item){
  if(heardItem(r.item,v)){
   d.item=/^(?:一?本|带|借|取|捎|拿)?(?:图?书|书籍|小说)$/.test(r.item)?'书':r.item
   d.meal=!!meal({item:d.item})
  }else unverified=true
 }
 for(const key of ['from','to']){
  if(direction||!r[key]||r[key]===d[key])continue
  if(mentionedPlace(r[key],v,d)||/对调|反过来|互换|颠倒|说反/.test(v)&&r[key]===prev?.[key==='from'?'to':'from']){
   d[key]=r[key];d.direction=false
  }else unverified=true
 }
 if(direction)d.direction=true
 if(r.minutes||r.time&&r.time!==d.time){
  if(/小时|半个?钟|刻钟|分钟|分(之?内|以后|后)|点|时|:|钟头/.test(v)){
   d.time=r.minutes?fmt(now()+r.minutes*60000).slice(-5):r.time
  }else unverified=true
 }
 if(r.fee&&r.fee!==d.fee){
  const amounts=v.replace(/[零〇一二两三四五六七八九十百\d]+(?:号楼|栋|舍|号宿舍楼|号公寓|分钟|小时|点钟?)/g,'').match(/[零〇一二两三四五六七八九十百\d]+(?:\.\d+)?/g)||[]
  if(!/[负\-]/.test(v)&&(/积分|报酬|酬劳|给|预算|分(?!钟)|酬谢|点数/.test(v)||talkNeed(prev)==='fee')&&
     amounts.some(s=>(s.includes('.')?Number(s):Campus.num(s))===Number(r.fee)))d.fee=r.fee
  else unverified=true
 }
 if(unverified&&(prev||!d.item))return null
 d.auto=talkTarget(c,v,prev)
 c.intent='draft';c.candidates=[];c.d=d
 const checked=draftPrompt(c),need=talkNeed(d)
 if(unverified||c.proposed||need==='none'||!r.reply||Hub.guardText(r.reply)||!/[？?]/.test(r.reply))return checked
 const questions={item:/哪本|书名|什么书|吃什么|带什么|什么物品|什么东西/,from:/从哪|哪.{0,5}(拿|取|买|领)|取件点/,to:/送(去|到|往|哪)|目的地|哪里交接/,time:/几点|多久|什么时间|什么时候|多长时间/,fee:/多少.{0,4}(积分|分)|积分.{0,5}(多少|几分)|报酬/,direction:/还是/}
 if(Hub.sites.some(p=>r.reply.includes(p.name)&&![d.to,d.from].some(s=>s?.includes(p.name))&&!(d.direction&&p.name==='图书馆')))return checked
 if([...r.reply.matchAll(/《[^》]+》/g)].some(m=>m[0]!==d.item))return checked
 const last=r.reply.split(/[，。！]/).filter(Boolean).at(-1)
 if(r.ask&&r.ask!=='none'&&r.ask!==need||!questions[need]?.test(last))return checked
 if(d.item!=='书'&&d.item&&/哪本|书名|什么书/.test(r.reply))return checked
 if(/^《.*》$/.test(d.item)&&d.item!==prev?.item&&!r.reply.includes(d.item.slice(1,-1)))return d.item+'，'+checked
 return r.reply
}
async function smartTalk(c,input,v){
 talkView(c,'正在理解')
 const r=await askTalkAI(c,input)
 if(!liveTalk(c)||!r)return null
 // 上一问只有一个候选地点。用户已明确取送方向时，不能因模型又问方向而丢失答案。
 if(c.d?.direction&&['draft','chat'].includes(r.intent)){
  const pick=/^(?:就|是|要|帮我)?(?:从|去|在)?(?:那里|那儿|那边|图书馆|馆里)?(?:拿|取|借)(?:书|回来|的|就行|吧)?$/.test(v)
  const drop=/^(?:就|是|要|帮我)?(?:还|送|送到|送去|还到|送回)(?:那里|那儿|那边|图书馆|馆里|过去)(?:就行|吧)?$/.test(v)
  if(pick||drop)return understoodDraft(c,pick?'从图书馆取':'送到图书馆',{[pick?'from':'to']:'图书馆'})
 }
 if(r.intent==='draft')return understoodDraft(c,v,r)
 if(r.intent==='chat')return r.reply&&!Hub.guardText(r.reply)&&!/\d|余额|冻结|可用.{0,5}积分|接单人是/.test(r.reply)?r.reply:null
 if(r.intent==='cancel'){talkClear(c);return '已取消这次操作。已有订单不变。还想办什么？'}
 if(['take','query','wallet','send','pay'].includes(r.intent)){
  await talkSync(c)
  return r.intent==='wallet'?sayBalance()+(c.d?'可以说继续派单。':'还想办什么？'):talkList(c,r.intent)
 }
 return null
}

