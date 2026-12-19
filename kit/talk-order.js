// 一轮只生成一条待核对操作。只有下一轮听到完整确认词，才调用原来的订单服务。
const spoken=v=>String(v??'').normalize('NFKC').replace(/\s/g,'').replace(/[。.!！,，、]+$/g,'')
const readTime=t=>t.replace(/(\d\d):(\d\d)/,(_,h,m)=>Number(h)+'点'+(+m?m+'分':'整'))
const commands={publish:'确认派单',new:'确认派单',grab:'确认接单',take:'确认接单',send:'确认送达',pay:'确认放款'}
const confirmations=new Set(Object.values(commands))
// 只去掉前后的语气词和标点再比对：“确认派单。嗯。”“好的确认派单”算确认；“确认派单吗”“确认派单不对”“不确认派单”不算。
const fillers=/^(?:嗯+|啊+|呃+|哦+|噢+|额+|那个|好的|好)/,fillersEnd=/(?:嗯+|啊+|呃+|哦+|噢+|额+|那个|好的|好)$/,marks=/^[。.!！,，、…~～]+|[。.!！,，、…~～]+$/g
function confirmSaid(input){
 let v=String(input??'').normalize('NFKC').replace(/\s/g,''),last
 if(/[?？]/.test(v))return ''
 do{last=v;v=v.replace(marks,'').replace(fillers,'').replace(fillersEnd,'')}while(v!==last)
 return confirmations.has(v)?v:''
}
function safeSpoken(s){
 return !!s&&!Hub.guardText(s)&&!/[<>@/\\]|确认.{0,3}(派单|接单|送达|放款)|请说|重复|取消|结束对话|[零一二三四五六七八九\d]{4}/.test(s)
}
async function talkSync(c){
 const r=await request('sync',{sid:space,actor:me,mobile:!account.group,pick:draft?.from||''})
 if(!liveTalk(c)||!r.view||r.role!==me||r.sid!==space)throw Error('身份有变化，请重新进入。')
 apply(r);takeMarket(r.market)
}
function proposal(c,q,summary,until=Infinity){
 const word=commands[q.type],phrase=summary+'同意请说“'+word+'”，或说取消。'
 if(phrase.length>145)return '内容较长，请缩短物品名称，或在订单页核对。'
 c.proposed={q,word,rev:data.rev,until:Math.min(until,Date.now()+120000),phrase}
 return phrase
}
function talkClear(c){
 c.d=null;c.select='';c.candidates=[];c.index=0;c.intent='';c.proposed=null;c.grant=null
}
function sayBalance(){
 return '可用'+point(balance().cash)+'积分，冻结'+point(balance().hold)+'积分。'
}
function talkRoute(o){
 const r=o.pick?{from:o.pick,to:o.dest,time:o.byTime}:routeInfo(o)
 if(Hub.site(r.from)&&Hub.site(r.to)&&/^(今天 |明天 )?\d\d:\d\d$/.test(r.time)){
  return '从'+r.from+'送到'+r.to+'，'+readTime(r.time)+'前。'
 }
 return ''
}
function talkChoice(c){
 const row=c.candidates[c.index]
 if(!row)return '没有更多订单了。'
 const {o,type}=row,fee=point(o.n),n=c.candidates.length
 const item=type==='grab'?o.cat:o.title
 const intro=(n>1?'第'+(c.index+1)+'单。':'')+(safeSpoken(item)?item:o.cat)+'，'
 const route=talkRoute(o),id=o.id
 if(type==='query'){
  return intro+fee+'积分，'+status[o.state]+'。'+(n>1?'说下一单，继续查。':'还想办什么？')
 }
 if(!safeSpoken(item)||(!route&&type==='take'))return '请在订单页查看这单的交接详情。'+(n>1?'也可以说下一单。':'')
 if(type==='grab'||type==='take'){
  const direct=type==='take'
  if(o.due<=now())return '这单已过期，请重新找单。'
  if(direct&&!safeSpoken(names[o.a]))return '请在订单页核对邀请人。'
  return proposal(c,direct?{type,id}:{type,id,consent:true},
   (direct?names[o.a]+'的邀请。':'全校抢单。')+intro+route+'报酬'+fee+'虚拟积分，'+(direct?'双方共享取送点，':'')+'当面交接，确认收货后到账。'+(n>1?'可说下一单。':''),
   Date.now()+o.due-now())
 }
 const label='尾号'+String(id).slice(-4).split('').join(' ')+'，'+intro+route
 if(type==='pay'&&!route)return '请在订单页核对物品和交接说明后放款。'
 if(type==='pay')return proposal(c,{type,id},label+'请核实已收齐物品。确认后立即把'+fee+'虚拟积分转给接单人，这单结清。')
 return proposal(c,{type,id},label+'确定已经当面送达吗？'+fee+'虚拟积分等对方确认后到账。')
}
function talkList(c,intent){
 const own=all().filter(o=>o.a===me||o.b===me)
 let rows=[]
 if(intent==='take'){
  if(account.side==='send')return '这里是扫码派单页。接单请从接单入口进入。'
  rows=own.filter(o=>o.b===me&&o.state==='wait'&&o.due>now()).map(o=>({o,type:'take'}))
  const available=offers.filter(o=>o.due>now()).sort((a,b)=>(a.meters??Infinity)-(b.meters??Infinity)||b.at-a.at)
  rows.push(...available.map(o=>({o,type:'grab'})))
 }else{
  const eligible=own.filter(o=>intent==='pay'?o.a===me&&o.state==='sent':intent==='send'?o.b===me&&o.state==='taken':true)
  rows=eligible.map(o=>({o,type:intent}))
  const selected=host.screen()==='detail'?host.selected():c.lastId
  rows.sort((a,b)=>Number(b.o.id===selected)-Number(a.o.id===selected))
 }
 c.intent=intent;c.candidates=rows;c.index=0
 if(!rows.length)return ({take:'暂时没有可接的订单。',pay:'没有等你确认收货的单。',send:'没有需要标记送达的单。',query:'你还没有订单。'})[intent]+'还想办什么？'
 return talkChoice(c)
}
function draftPrompt(c){
 const d=c.d
 if(d.direction)return '这本书是从图书馆取，还是送到图书馆？'
 if(!d.item)return '想让我帮你带什么？'
 if(!safeSpoken(d.item)){d.item='';return '请只说简短的物品名。'}
 if(d.item==='书')return '要带哪本书？请说书名。'
 if(meal(d)&&genericMeal(d.item))return '想吃什么？比如鸡腿饭，或热干面。'
 if(!Hub.site(d.from))return '从哪里取？比如南门驿站，或图书馆。'
 if(!Hub.site(d.to)||d.to===d.from)return '送到哪里？比如教学楼，或三号楼下。'
 if(!Campus.clock(d.time))return '几点前送到？也可以说半小时内。'
 const problem=missing(d)
 if(!problem){
  // 核对员最后把关（kit/lib/speech.js）：积分、地点、时间（今天或明天，24 小时内）、物品。核不过只问这一项，不读回，也就不能确认。
  const at=fmt(now()).slice(-5),{cash,cap}=balance()
  const r=Speech.check({item:d.item,from:d.from,to:d.to,time:d.time,fee:String(d.fee)},{said:d.dayWord||'',nowMin:Number(at.slice(0,2))*60+Number(at.slice(3)),cap:Math.min(cap,cash,remaining())/100,rollover:true})
  if(!r.ok){
   const slot=r.ask.slot
   if(slot)d[slot]=''
   if(slot==='time')d.dayWord=''
   return r.ask.text
  }
 }
 if(problem)return problem.includes('可用积分')?sayBalance()+'请降低积分。':problem
 if(!d.auto){
  if(account.side)return '扫码派单只支持全校抢单。要公开请说全校抢单，或说取消。'
  if(!peers().includes(c.select)||!safeSpoken(names[c.select]))return '请说指定给哪位同伴，或在页面上选择。'
  if(meal(d))return '指定同伴带饭需要先征求本人同意。请在带饭页邀请，或说取消。'
 }
 const common={title:d.item,cat:meal(d)?'带餐':Hub.group(d.item),value:d.fee,ttl:Number(d.ttl||300)}
 const q=d.auto?{...common,type:'publish',consent:true,time:d.time,byTime:when(d),pick:d.from,dest:d.to}:
  {...common,type:'new',b:c.select,desc:routeText(d)}
 const msg=(d.auto?'全校抢单。':'指定给'+names[c.select]+'。')+d.item+'，从'+d.from+'送到'+d.to+'，'+readTime(when(d))+'前。冻结'+d.fee+'虚拟积分。'+
  (d.auto?'全校可见类别、取送点和时间。':'双方共享取送点。')+'当面交接。'+period(q.ttl)+'无人接单自动退回。'
 return proposal(c,q,msg)
}
function talkDraft(c,input){
 if(account.side==='take')return '这里是扫码接单页。发单请从派单入口进入。'
 c.intent='draft';c.candidates=[]
 let v=input.replace(/级分|积份|积分儿/g,'积分').replace(/[,，。]/g,'，').replace(/半个小时/g,'半小时').replace(/一个小时/g,'一小时')
 const prev=c.d
 const auto=talkTarget(c,v,prev)
 if(/书(?!包)|小说|教材/.test(v)||prev?.item==='书'){
  v=v.replace(/(?:书名(?:是|叫|为)|(?:名[字称]?|就是|就|这本书|书)(?:是叫|叫做?|叫作|名为)|^叫做?)([\p{Script=Han}a-zA-Z0-9·]{1,16}?)(?=，|然后|帮我|送到|送去|带到|$)/u,'《$1》')
 }
 const number='[零一二两三四五六七八九十百0-9]+'
 const fee=v.match(new RegExp('^(?:就|给|给他|给她|改成|改为|换成|加到|积分改成)?('+number+'(?:\\.\\d{1,2})?)(?:个)?(?:积分|分)?(?:吧)?$'))
 if(fee&&prev?.time)v=fee[1]+'积分'
 v=v.replace(/(^|给|，|报酬|酬劳|改成|改为|换成)([零一二两三四五六七八九十百\d]+)(?:个)?分(?=$|，|吧)/g,'$1$2积分')
    .replace(/(半(?:个)?小时|一个小时|[零一二两三四五六七八九十百\d]+分钟)(?=$|，|送到|送达)/g,'$1内')

 if(prev&&!prev.direction&&prev.item&&!/从|送|取|拿|带|捎|交接|改|去|到|在/.test(v)){
  if(!prev.from)v='从'+v
  else if(!prev.to||prev.from===prev.to)v='送到'+v
 }
 let result
 try{result=Hub.understand(v,{},prev)}catch{return '请只说物品、公共交接点、时间和虚拟积分。'}
 if(result.warn)return result.warn
 if(result.action==='offer')return talkList(c,'take')
 if(result.action==='orders')return talkList(c,'query')
 if(result.action==='wallet')return sayBalance()
 if(result.action==='cancel'){talkClear(c);return '取消了这次操作。已有订单保持原样。'}
 if(!result.draft)return '请说要办的事，或说结束对话。'
 const d=result.draft
 if(prev?.item==='书'&&!prev.direction&&/^[\p{Script=Han}]{2,12}$/u.test(input)&&!/(送|取|带|积分|食堂|楼|改|前|后|点|馆|门|派单|下单)/.test(input))d.item='《'+input.replace(/^(书名是|书叫|叫|是)/,'')+'》'
 if(prev&&genericMeal(prev.item)&&(!d.item||genericMeal(d.item))&&/^[\p{Script=Han}]{2,12}$/u.test(input)&&!/(分钟|小时|送|取|带|积分|食堂|楼|改|前|后|点|馆|门|派单|下单)/.test(input))d.item=input.replace(/^(我想吃|我要|来|就吃|吃)(一?份|一?碗)?/,'')
 if(d.item!==prev?.item)d.meal=!!meal({item:d.item})||!!(prev&&genericMeal(prev.item))
 d.auto=auto;d.time=dynamicTime(v)||d.time
 // 记住这单说的是哪天，交给核对员：本句说了就换成本句的；只改了钟点没说哪天，就不带（过了现在算明天）。
 const day=v.match(/大后天|后天|明天|明早|明晚|明儿|明日|今天|今晚|今早|今儿|下周|下星期|下礼拜|星期[一二三四五六日天]|礼拜[一二三四五六日天]/)
 d.dayWord=day?day[0]:d.time!==prev?.time?'':prev?.dayWord||''
 if(/积分/.test(v)&&!/[零一二两三四五六七八九十百0-9](?:个)?(?:虚拟)?积分/.test(v))d.fee=''
 c.d=d
 return draftPrompt(c)
}
async function handleTalk(c,input,grant){
 const v=spoken(input)
 if(/^(?:好的?|谢谢|豚豚)?(?:结束对话|结束语音|挂断|再见|拜拜|退出|结束|停止|不用了|没事了|谢谢)(吧|了)?$/.test(v)){finishTalk(c);return}
 if(/取消|先别|算了|不要派|不要接|不派了|不接了|不确认|撤销|别发|不要发|不发了/.test(v)){talkClear(c);return '已取消这次操作。已有订单不变。还想办什么？'}
 if(c.uncertain&&!/查.*单|我的单|余额|积分/.test(v))return '请先查我的单，核对上一次提交的结果。'
 const word=confirmSaid(input)
 if(word){
  if(!grant||word!==grant.word)return '还没有核对这项操作。请先说要办什么。'
  if(Date.now()>=grant.until||data.rev!==grant.rev){talkClear(c);return '核对已过期，请重新说要办的事。'}
  const q=grant.q
  if((q.type==='publish'&&when(c.d)!==q.byTime)||(q.type==='new'&&routeText(c.d)!==q.desc)){talkClear(c);return '送达日期变了，请重新派单。'}
  if(!liveTalk(c))return
  talkClear(c)
  c.committing=true
  talkView(c,'正在提交','正在同步订单和积分。')
  let id
  try{id=await action(q)}
  catch(e){
   if(!liveTalk(c))return
   c.committing=false
   if(/被抢|已过期|优先/.test(e.message))return '这单现在不能接。请说我要接单，重新找单。'
   if(/有更新|变更/.test(e.message))return '订单有更新。请重新查单核对。'
   c.uncertain=true
   return '没有收到成功回执。请说查我的单，先核对记录，避免重复操作。'
  }
  if(!liveTalk(c))return
  c.committing=false
  c.lastId=id||q.id
  if(q.type==='publish'||q.type==='new'){
   if(c.fromDraft){draft=null;peer='';pin=null;page='home';response='';question='';text='';c.fromDraft=false}
   if(!account.side)mode='send'
   return '派单成功，已冻结'+q.value+'积分。还可用'+point(balance().cash)+'积分。还想办什么？'
  }
  if(q.type==='grab'||q.type==='take'){
   if(!account.side)mode='take'
   return '接单成功。交接完成后，可以说我送到了。'
  }
  return q.type==='pay'?'已放款，这单结清了。'+sayBalance():'已标记送达，等发单人确认。'
 }
 if(/确认(派单|接单|送达|放款)/.test(v))return '这次没有提交。请说重新核对，或说取消。'
 if(/^(重来|重说|重新开始|重新来|重新派单|重新下单|再来一单|重新发单)$/.test(v)){talkClear(c);return '想带什么，从哪里取？'}
 if(/^(再说一遍|再读一遍|重复|重播|重新核对|继续|继续派单)$/.test(v)){
  if(c.intent==='draft'&&c.d)return draftPrompt(c)
  return c.candidates.length?talkChoice(c):'可以说我要派单、我要接单，或查我的单。'
 }
 if(/^(换一单|下一单|下一个|换一个|上一单|第[一二三四五六七八九十\d]+单)$/.test(v)&&c.candidates.length){
  const i=v.startsWith('第')?Campus.num(v.slice(1,-1))-1:c.index+(v==='上一单'?-1:1)
  if(!c.candidates[i])return '没有这一单。可以说第一单，或重新找单。'
  c.index=i;return talkChoice(c)
 }
 const warn=Hub.guardText(input)
 if(warn)return warn
 if(talkPrivate(input))return '请只说物品和校园公共交接点，不要说个人信息。'
 if(/^(好|好的|是|对|确认|可以|嗯|没错|行|没问题|发吧|下单吧|不对)$/.test(v)&&grant)return '这次没有提交。请说重新核对，或直接告诉我要改什么。'
 if(c.engine==='cloud')c.ai=false
 if(c.engine==='cloud'&&!account.group&&!c.uncertain&&!/明天|后天|昨天|星期|下周/.test(v)){
  if(/(新的|另外|再来|再下|重新下|另下)(一)?单/.test(v))talkClear(c)
  const reply=await smartTalk(c,input,v)
  if(!liveTalk(c))return
  c.ai=!!reply
  if(reply)return reply
 }
 if(/积分余额|查积分|我的积分|账本|钱包|还.*积分|余额|多少积分|冻结了多少/.test(v)){
  await talkSync(c)
  return sayBalance()+(c.d?'可以说继续派单。':'还想办什么？')
 }
 const intent=/^(?:我|我已|我已经|已经)?(?:送到了|送达了?|交给他了|标记送达)$/.test(v)?'send':
  /^(?:我|我已|我已经|已经)?(?:收到了|收到货了|收到东西了|收货|确认收货|放款|已收齐)$/.test(v)?'pay':
  /查.*单|我的单|我的订单|谁接|接了没|到哪了|进度|送到了吗|送达了吗|有人接/.test(v)?'query':
  /我要接单|我想接单|有.*单.*接|接什么单|找单|附近.*单|^接单$|^抢单$|可接订单|找.*单子/.test(v)?'take':''
 if(c.uncertain&&intent!=='query')return '上次提交的结果还没确定，请结束对话后查看订单。'
 if(intent){
  await talkSync(c)
  return talkList(c,intent)
 }

 if(/^(你好|你好呀|在吗|豚豚|帮助|你会什么|你能做什么|怎么用|喂)$/.test(v))return '可以说帮我取快递、我要接单、查我的单，或者查积分。'
 if(/^(好|好的|是|对|确认|可以|嗯|没错|行|没问题|发吧|下单吧|不对)$/.test(v))return '这次没有提交。请说重新核对，或直接告诉我要改什么。'
 return talkDraft(c,v)
}

