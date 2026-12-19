'use strict';
// 第五线页面：主人偏好、让豚豚找人（11 商量 + 15 排序）、豚豚来问、豚豚日记（16）。
// 服务器在 city/pal.cjs。按钮用 data-p，不经过 events.js；表单用 data-pal，自己处理提交。
glyphs.pen='M4 20h4L19 9l-4-4L4 16v4ZM14 6l4 4';
const Pal=(()=>{
 const emptyState=()=>({data:null,at:0,busy:false,text:'',card:null,rank:null,rankKey:'',view:'',diary:null,err:'',seen:{},typing:{},chips:{},cards:[],mode:''})
 const S=emptyState()
 let revision=0,currentOwner='',rec=null
 function bind(){
  const key=account&&!demo?String(account.primary||account.rooms?.[0]?.id||sid)+'/'+role:''
  if(key===currentOwner)return
  micOff()
  currentOwner=key;revision++
  PalCast.clear()
  for(const key of Object.keys(S))delete S[key]
  Object.assign(S,emptyState());PalWear.reset()
  if(!key)document.getElementById('palBell')?.remove()
 }
 const cats=['带餐','取快递','借还书','打印','其他']
 const personas=[['yuan','元气','嗨！我是你的豚豚，有事交给我，冲呀！'],['wen','稳重','你好，我会按你的规矩办事，结果及时告诉你。'],['meng','软萌','主人～我会乖乖帮你问的，嘿嘿']]
 const places=['桂园食堂','湖畔食堂','小麦面馆','稻香小馆','青豆轻食','南门驿站','图书馆','打印店','体育馆','南门','教学楼',...Array.from({length:12},(_,i)=>(i+1)+'号楼下')]
 const pb=(label,key,cls='',extra='')=>'<button type="button" data-p="'+key+'" class="'+cls+'" '+extra+'>'+label+'</button>'
 const pts=n=>Shell.points(n)
 const ok=()=>!!account&&!demo&&hasDispatch()&&!account.group
 const side=()=>account?.side||''
 const canAsk=()=>ok()&&side()!=='take'
 // ---- 取数据：每 3 秒一次，页面在前台才取 ----
 async function load(force=false){
  if(!ok()||(!force&&(document.hidden||S.busy)))return
  const request=revision
  S.busy=true
  try{
   const signature=d=>JSON.stringify([d?.batch,d?.inbox?.map(x=>x.id+x.talk.length),d?.promised?.map(x=>x.id),Object.values(d?.talks||{}).map(x=>x.talk.length+(x.swap?.state||'')+x.ostate),d?.swapped,d?.prefs?.named,d?.prefs?.name,d?.prefs?.persona,d?.prefs?.style,d?.prefs?.voice,d?.prefs?.outfit,d?.looks])
   const before=signature(S.data)
   const result=await api('pal',{do:'me'})
   if(request!==revision)return
   S.data=result;S.at=Date.now();S.err=''
   bell();Buddy.sync()
   if(before!==signature(result)&&!sheet.open&&!typing()&&(['pal','palAsk','palInbox','orders'].includes(screen)||screen==='detail'||screen==='palDress'&&!document.getElementById('pwRoom')))paint(true)
  }catch(e){if(request===revision){S.err=e.message;if(screen==='palDress'&&!S.data)paint(true)}}finally{if(request===revision)S.busy=false}
 }
 const typing=()=>{const a=document.activeElement;return a&&['INPUT','TEXTAREA','SELECT'].includes(a.tagName)&&a.closest('.palPage')}
 // 有豚豚来问时，在底栏上方挂一条，点了去看。
 function bell(){
  let el=document.getElementById('palBell')
  const n=S.data?.inbox?.length||0
  document.body.classList.toggle('palBellOn',!!n&&screen!=='palInbox'&&ok())
  if(!n||screen==='palInbox'||!ok()){el?.remove();return}
  if(!el){el=document.createElement('button');el.id='palBell';el.type='button';el.dataset.p='go:palInbox';document.body.append(el)}
  const x=S.data.inbox.find(y=>y.me?.chosen)||S.data.inbox[0]
  el.innerHTML='<span class="palDot"></span><span class="grow"><b>'+esc(x.a)+(x.me?.chosen?'选了你，点愿意就成交':'的豚豚来问')+'</b><small>'+esc(x.item)+' · '+pts(x.me?.terms?.n||x.n)+'</small></span><span class="palGo">看看'+(n>1?' · '+n:'')+'</span>'
 }
 // ---- 一句话拆成任务卡 ----
 const cn={零:0,一:1,二:2,两:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9,十:10}
 function number(s){
  if(/^\d+(\.\d+)?$/.test(s))return Number(s)
  if(s==='十')return 10
  if(/^十[一二三四五六七八九]$/.test(s))return 10+cn[s[1]]
  if(/^[一二两三四五六七八九]十[一二三四五六七八九]?$/.test(s))return cn[s[0]]*10+(s[2]?cn[s[2]]:0)
  return cn[s]??NaN
 }
 function parse(text){
  const t=String(text||'').trim(),card={item:'',cat:'',from:'',to:'',time:'',fee:''},notes=[]
  if(window.Speech?.settle){try{const r=Speech.settle(Speech.fix?Speech.fix(t):t);if(r&&typeof r==='object')Object.assign(card,Object.fromEntries(Object.entries(r).filter(([k,v])=>k in card&&v)))}catch{}}
  if(/现金|转账|微信|支付宝|[零一二三四五六七八九十\d]\s*元/.test(t))notes.push('只用虚拟积分，不收现金或转账')
  // 先认完整地点，避免把 11 号楼又当成 1 号楼。
  const siteNames=places.slice().sort((a,b)=>b.length-a.length).map(p=>p.replace('号楼下','号楼下?'))
  const found=[...t.matchAll(new RegExp(siteNames.join('|'),'g'))]
  for(const name of found){
   const p=name[0].endsWith('号楼')?name[0]+'下':name[0]
   if(!card.to&&/(?:送到|送去|送往|带到|拿到|到)\s*$/.test(t.slice(0,name.index)))card.to=p
   else if(!card.from&&card.to!==p)card.from=p
   else if(!card.to&&card.from!==p)card.to=p
  }
  if(!card.to&&card.from&&/号楼下/.test(card.from)&&found.length===1){card.to=card.from;card.from=''}
  let m=t.match(/(\d{1,2}|[一二两三四五六七八九十]{1,3})\s*[点:：]\s*(\d{1,2}|半|一刻|三刻)?\s*(?:分)?/)
  if(m){
   let h=number(m[1]),mi=m[2]==='半'?30:m[2]==='一刻'?15:m[2]==='三刻'?45:m[2]?Number(m[2]):0
   if(/下午|晚上|傍晚/.test(t)&&h<12)h+=12
   if(h>=0&&h<24&&mi<60)card.time=String(h).padStart(2,'0')+':'+String(mi).padStart(2,'0')
  }else if((m=t.match(/(\d{1,3}|半|[一二两三四五六七八九十]{1,3})\s*(个)?(小时|分钟)(之内|以内|内)/))){
   const v=m[1]==='半'?0.5:number(m[1]),add=m[3]==='小时'?v*60:v
   if(add>0){const d=new Date(now()+add*60000+28800000);card.time=d.toISOString().slice(11,16)}
  }
  m=t.match(/(\d{1,2}(?:\.\d)?|[一二两三四五六七八九十]{1,3})\s*(积分|个积分|分|块)/)
  if(m&&!/[点:：]\s*$/.test(t.slice(0,m.index))){card.fee=String(number(m[1]));if(m[2]==='块')notes.push('已按 '+card.fee+' 积分填入')}
  // 只看物品和动作。图书馆或面馆可以是送达地点。
  let item=t
  for(const match of [...found].reverse())item=item.slice(0,match.index)+' '+item.slice(match.index+match[0].length)
  if(/快递|包裹|驿站|取件/.test(item))card.cat='取快递'
  else if(/打印|复印|扫描/.test(item))card.cat='打印'
  else if(/书(?!包)/.test(item))card.cat='借还书'
  else if(/饭|面(?!包车|试|具|膜|罩)|餐|粉|粥|奶茶|咖啡|豆浆|豆皮|包子|烧麦|糯米鸡|外卖|饮料|水果|轻食|早点/.test(item))card.cat='带餐'
  else if(t)card.cat='其他'
  item=item.replace(/[，。,.!！?？~～]/g,' ').replace(/(?:谁能|谁可以|有没有人|有人|能不能|可不可以|可以|帮我|帮忙|麻烦|请|豚豚|一下|吗|呀|啊|吧|哦|我想|想要|需要)/g,' ')
   .replace(/(?:下午|上午|中午|晚上|傍晚|今天|明天)/g,' ').replace(/(\d{1,2}|[一二两三四五六七八九十]{1,3})\s*[点:：]\s*(\d{1,2}|半|一刻|三刻)?\s*分?\s*(之前|以前|前)?/g,' ')
   .replace(/(\d{1,3}|半|[一二两三四五六七八九十]{1,3})\s*(个)?(小时|分钟)(之内|以内|内)/g,' ').replace(/(\d{1,2}(?:\.\d)?|[一二两三四五六七八九十]{1,3})\s*(积分|个积分|分|块|元)/g,' ')
   .replace(/(?:送到|送去|带到|拿到|从|到|去|在|给我|跑腿费|跑腿|愿意付|付)/g,' ').replace(/\s+/g,' ').trim()
  item=item.split(' ').filter(Boolean).sort((a,b)=>b.length-a.length)[0]||''
  if(card.cat==='带餐'&&item&&!/^(带|买|取|拿)/.test(item))item='带'+item
  card.item=card.item||item.slice(0,18)
  return {card,notes}
 }
 // ---- 页面 ----
 const head=(h,back='pal')=>title(h,back)
 const tag=(t,c='')=>'<span class="tag '+c+'">'+esc(t)+'</span>'
 const sim=x=>x.sim?tag('模拟同学','palSim'):''
 // ---- 豚豚群聊：左边是我的豚豚，右边是对方的豚豚；主人的话放中间。新消息先出“正在想…”，再一条一条冒出来。----
 const hue=s=>{let h=0;for(const ch of String(s))h=(h*31+ch.charCodeAt(0))%360;return h}
 // 小豚头像：颜色按豚豚编号固定，表情跟着这条消息（开心、委屈、眨眼、嘟嘴、想事情、打招呼）
 // 成长解锁的样子：星星眼（开心时）、小墨镜、小皇冠，只给自己家的豚豚戴
 function face(agent,mood='hi',size=36,gear=''){
  const h=hue(agent),body='hsl('+h+',85%,86%)',ear='hsl('+h+',75%,76%)',nose='hsl('+h+',80%,72%)'
  const eye=x=>mood==='star'?'<path d="M'+x+' 28l1.6 3.4 3.6.4-2.7 2.4.8 3.6-3.3-1.9-3.3 1.9.8-3.6-2.7-2.4 3.6-.4z" fill="#ffb300" stroke="#c77700" stroke-width=".6"/>':mood==='happy'?'<path d="M'+(x-4)+' 32q4 -5 8 0" stroke="#33393f" stroke-width="2.6" fill="none" stroke-linecap="round"/>':
   mood==='wink'&&x>32?'<path d="M'+(x-4)+' 32h8" stroke="#33393f" stroke-width="2.6" stroke-linecap="round"/>':
   mood==='sad'?'<circle cx="'+x+'" cy="34" r="2.6" fill="#33393f"/><path d="M'+(x-5)+' '+(x<32?27:29)+'l10 '+(x<32?2:-2)+'" stroke="#33393f" stroke-width="1.8" stroke-linecap="round"/>':
   mood==='think'?'<circle cx="'+(x+1.5)+'" cy="31" r="2.8" fill="#33393f"/>':'<circle cx="'+x+'" cy="33" r="3" fill="#33393f"/>'
  const mouth=mood==='happy'||mood==='star'?'<path d="M28 49q4 4 8 0" stroke="#c45a75" stroke-width="2" fill="none" stroke-linecap="round"/>':mood==='sad'?'<path d="M28 51q4 -3 8 0" stroke="#c45a75" stroke-width="2" fill="none" stroke-linecap="round"/>':mood==='pout'?'<circle cx="32" cy="50" r="1.8" fill="#c45a75"/>':''
  return '<svg class="palFace m-'+mood+'" viewBox="0 0 64 64" width="'+size+'" height="'+size+'" aria-hidden="true"><ellipse cx="32" cy="36" rx="24" ry="20" fill="'+body+'"/><circle cx="20" cy="20" r="7" fill="'+ear+'"/><circle cx="44" cy="20" r="7" fill="'+ear+'"/>'+eye(24)+eye(40)+
   '<ellipse cx="32" cy="42" rx="7.5" ry="5" fill="'+nose+'"/><circle cx="29.5" cy="42" r="1.4" fill="#c45a75"/><circle cx="34.5" cy="42" r="1.4" fill="#c45a75"/>'+mouth+
   (mood==='sad'?'<path d="M17 39q-2 4 0 6q2 -2 0 -6z" fill="#7cc0ff"/>':'')+(gear==='cool'?'<path d="M15 29h15v5a5 5 0 0 1-5 5h-5a5 5 0 0 1-5-5zM34 29h15v5a5 5 0 0 1-5 5h-5a5 5 0 0 1-5-5zM30 31h4" fill="#22272e" stroke="#22272e" stroke-width="1.4"/>':'')+(gear==='crown'?'<path d="M21 15l4-9 7 6 7-6 4 9z" fill="#ffc83d" stroke="#d99a00" stroke-width="1.2"/>':'')+(mood==='happy'||mood==='star'?'<ellipse cx="16" cy="42" rx="4" ry="2.4" fill="#ff9fb6" opacity=".7"/><ellipse cx="48" cy="42" rx="4" ry="2.4" fill="#ff9fb6" opacity=".7"/>':'')+'</svg>'
 }
 const look=f=>f.me?S.data?.prefs:S.data?.looks?.[f.agent]
 window.__ttSeats=scope=>({...(S.data?.ttSeats?.scope===scope?S.data.ttSeats.peers:{}),...(S.rank?.ttSeats?.scope===scope?S.rank.ttSeats.peers:{})})
 const palName=f=>{
  const pet=look(f)
  if(!pet?.name)return f.me?'我家豚豚':f.name+'家的豚豚'
  return (f.me?'我家':f.name+'家')+' · '+pet.name
 }
 function priceTag(b){
  // 加分和晚一点可能在同一句里（D-041），两个价签都给
  const late=b?.time&&b.time.old!==b.time.new?'<span class="palPrice"><s>'+esc(b.time.old)+'</s><b>'+esc(b.time.new)+' 前</b></span>':''
  if(b?.price&&b.price.old!==b.price.new)return '<span class="palPrice'+(b.deal?' deal':'')+'">'+(b.deal?'<i>谈成</i>':'')+'<s>'+Shell.num(b.price.old)+'</s><b>'+Shell.num(b.price.new)+' 积分</b></span>'+late
  if(late)return late
  if(b?.deal)return '<span class="palPrice deal"><b>谈成 '+Shell.num(b.points)+' 积分</b></span>'
  return ''
 }
 // 约的时间地点、加分的理由，在句子下面写清楚
 function planTag(m){
  const b=m.body||{}
  if(m.type==='task.meet'&&b.kind==='place')return '<span class="palPlan"><b>'+esc(b.at)+'</b> · '+esc(b.place)+(b.needs?(m.from.me?' · 先问你':' · 它先问主人'):'')+'</span>'
  if(m.type==='task.meet'&&b.kind==='time')return '<span class="palPlan">'+esc(b.pick)+' 取 · <b>'+esc(b.at)+'</b> 到</span>'
  if(m.type==='task.counter'&&b.why)return '<span class="palPlan why">理由：'+esc(b.why)+'</span>'
  if(m.type==='task.bundle'&&(b.why||b.route))return '<span class="palPlan">'+esc(b.why||b.route)+(b.off?' · 省 '+Shell.num(b.off)+' 分':'')+'</span>'
  if(m.type==='task.swap'&&b.kind==='done')return '<span class="palPlan"><s>'+esc(b.old||'')+'</s> → <b>'+esc(b.next)+'</b></span>'
  return ''
 }
 // 每句话前面的动作标签：一眼看出豚豚在约时间、约地点、合单、换一样、找替补……（D-029 起不再有砍价、竞价）
 const ACTS={'task.offer':['发邀请','ask'],'task.chat':['聊两句','chat'],'task.screen':['对规矩','chat'],'task.decline':['婉拒','no'],'task.accept':['答应','yes'],'task.bundle':['合单','mix'],'task.bundle-ack':['合单','mix'],
  'pal.advice':['出主意','idea'],'task.cancel':['结束','end'],'task.confirm':['派单','yes'],'owner.note':['告诉主人','chat'],'task.status':['汇报','chat'],'task.counter-ack':['先问你','ask'],'task.swap':['换一样','swap']}
 function actOf(m){
  const b=m.body||{}
  // 一句里又晚又加分（D-041）叫“晚点加分”
  if(m.type==='task.counter'){const a=b.ask||[];return a.includes('fee')&&a.includes('time')?['晚点加分','up']:a.includes('fee')?['加分','up']:['晚一点','late']}
  if(m.type==='task.chat'&&b.ok)return ['能接','yes']
  if(m.type==='task.meet')return b.kind==='place'?['约地点','place']:['约时间','time']
  if(m.type==='task.haggle')return b.deal?['答应','yes']:['商量','chat']
  if(m.type==='task.status'&&b.sub)return ['找替补','sub']
  if(m.type==='task.create'&&b.habit)return ['照旧','habit']
  if(m.type==='owner.ask')return m.to.me?['先问你','ask']:['问主人','ask']
  if(m.type==='task.counter-ack')return m.from.me?['先问你','ask']:['问主人','ask']
  if(m.type==='owner.note'&&b.swap)return ['换一样','swap']
  if(m.type==='task.decline'&&(b.reason==='drop'||b.reason==='idle'))return ['婉拒','no']
  return ACTS[m.type]||null
 }
 const actTag=m=>{const a=actOf(m);return a?'<span class="palAct a-'+a[1]+'">'+a[0]+'</span>':''}
 function bubble(m){
  if(m.from.kind==='owner')return '<div class="palLine owner"><span>'+(m.body?.habit?actTag(m):'')+esc(m.from.name)+(m.from.me?'（我）':'')+'<tt-companion hidden compact data-seat="'+(m.from.me?'self':esc(m.from.agent))+'"></tt-companion>：'+esc(m.text)+'</span></div>'
  const side=m.from.me?'me':'them',toOwner=m.to.kind==='owner'
  // 对方豚豚问它自己主人的话：灰色小字，标“跟它的主人说”，免得派单人以为在问自己
  return '<div class="palLine '+side+(toOwner&&!m.to.me?' aside':'')+'" data-agent="'+esc(m.from.agent)+'" data-mood="'+esc(m.body?.mood||'hi')+'">'+(look(m.from)?.outfit?PalWear.tiny(look(m.from).outfit):face(m.from.agent,m.body?.mood))+'<div class="palSay"><small><b>'+esc(palName(m.from))+'<tt-companion hidden compact data-seat="'+(m.from.me?'self':esc(m.from.agent))+'"></tt-companion></b>'+(m.from.tone?' · '+PalWear.toneLabel(m.from.tone):'')+(toOwner?' · 跟'+(m.to.me?'我':'它的主人')+'说':' → '+esc(m.to.me?'我家豚豚':m.to.group?m.to.name:m.to.name+'家'))+' · '+Shell.when(m.at)+'</small>'+
   '<p>'+actTag(m)+esc(m.text)+'</p>'+priceTag(m.body)+planTag(m)+'</div></div>'
 }
 // key 用来记已经播过几条；第一次打开很久以前的对话就直接全显示，刚开始的对话一条条播。
 function talkList(list,key='',opts={}){
  if(!list?.length)return ''
  if(key&&S.seen[key]==null){const i=opts.play?list.findIndex(m=>Date.now()-m.at<30000):-1;S.seen[key]=i<0?list.length:i}
  const seen=key?S.seen[key]:list.length
  return '<div class="palTalk palChat"'+(key?' data-chat="'+esc(key)+'"':'')+'>'+list.map((m,i)=>i<seen?bubble(m):bubble(m).replace('class="palLine','class="palHide palLine')).join('')+'</div>'
 }
 const calm=matchMedia('(prefers-reduced-motion: reduce)').matches
 const playing=new Set()
 async function reveal(box){
  const key=box.dataset.chat;if(playing.has(key))return
  playing.add(key)
  try{
   while(box.isConnected){
    const next=box.querySelector('.palHide');if(!next)break
    if(!calm&&!next.classList.contains('owner')){
     const typing=document.createElement('div')
     typing.className='palLine palTyping '+(next.classList.contains('me')?'me':'them')
     const f=next.querySelector('.palFace')
     typing.innerHTML=(f?f.outerHTML.replace(/m-\w+/,'m-think'):'')+'<div class="palSay"><p>正在想<i>.</i><i>.</i><i>.</i></p></div>'
     next.before(typing);if(box.offsetParent)typing.scrollIntoView({block:'nearest'})
     S.typing[key]=next.dataset.agent
     // 只按说的话安排接话间隔，名字、性格牌和价签不计入。
     const words=next.querySelector('.palSay p')?.textContent.length||0
     await new Promise(r=>setTimeout(r,640+Math.min(550,words*12)))
     typing.remove();delete S.typing[key]
     if(!box.isConnected)break
    }
    // 聊天按原进度展开，圆桌的声音有自己的播放位置。
    if(!box.isConnected)break
    next.classList.remove('palHide');next.classList.add('palPop')
    S.seen[key]=(S.seen[key]||0)+1
    if(!calm&&box.offsetParent)next.scrollIntoView({block:'nearest'})
    if(!calm)await new Promise(r=>setTimeout(r,250))
   }
  }finally{playing.delete(key)}
 }
 setInterval(()=>{for(const box of document.querySelectorAll('.palChat[data-chat]'))if(box.querySelector('.palHide'))reveal(box)},300)
 // 第一次打开豚豚页面时先取一次数据。
 function kick(){if(!S.data&&!S.busy)load(true).then(()=>{if(['pal','palAsk','palInbox','palPrefs','diary'].includes(screen)&&!sheet.open&&!typing())paint(true)})}
 function hub(){
  kick()
  const d=S.data,p=d?.prefs?.persona||'yuan'
  return head('我的豚豚','me')+'<div class="palPage">'+
   '<div class="palHero">'+(d?.prefs&&!d.prefs.named?setupCard():PalWear.banner(d?.prefs))+'</div>'+helloCard()+growthCard()+
   (d?.prefs&&!d.prefs.named?'':section('性格')+'<div class="card palPersona ptQuick">'+personas.map(([k,l,s])=>pb('<b>'+l+'</b><small>'+esc(s)+'</small>','persona:'+k,'palPick'+(k===p?' on':''),'aria-pressed="'+(k===p)+'"')).join('')+pb('<b>自己写</b><small>'+esc(d?.prefs?.style||'写一句性格')+'</small>','setup:1','palPick'+(p==='self'?' on':''))+'</div>')+
   '<div class="card list">'+(canAsk()?btn(ic('send')+'<span class="grow">让豚豚找人</span><small>先问最合适的 3 位</small>'+ic('right',17),'go:palAsk','menu'):'')+
   btn(ic('bell')+'<span class="grow">豚豚来问</span><small>'+(d?.inbox?.length?d.inbox.length+' 条待回':'暂无')+'</small>'+ic('right',17),'go:palInbox','menu')+
   btn(ic('pen')+'<span class="grow">主人偏好</span><small>'+(d?.prefs?.take?.pause?'已暂停接单':'接单派单规矩')+'</small>'+ic('right',17),'go:palPrefs','menu')+
   btn(ic('book')+'<span class="grow">豚豚日记</span><small>按订单写</small>'+ic('right',17),'go:diary','menu')+
   btn(ic('lock')+'<span class="grow">授权设置</span><small>能说什么、先问我</small>'+ic('right',17),'go:guard','menu')+'</div>'+
   (S.err&&!d?'<div class="box gold">'+esc(S.err)+'</div>':'')+'</div>'
 }
 function cardForm(c){
  const opt=(list,v,blank)=>(blank?'<option value="">'+blank+'</option>':'')+list.map(x=>'<option'+(x===v?' selected':'')+'>'+esc(x)+'</option>').join('')
  return '<div class="card palCard"><div class="bt"><h3>任务卡</h3>'+(rec?.where==='card'?'':pb(ic('mic',16)+'语音改','mic:card','outline mini palMicBtn',rec?'disabled':''))+'</div>'+
   micLive('card')+micFail('card')+(S.heard&&S.heardCard===cardKey(c)?'<p class="palHeard" role="status">'+esc(S.heard)+'</p>':'')+
   '<label for="palItem">要办什么</label><input id="palItem" maxlength="18" value="'+esc(c.item)+'" placeholder="例：带一份热干面">'+
   '<div class="two"><div><label for="palCat">类型</label><select id="palCat">'+opt(cats,c.cat,'选类型')+'</select></div><div><label for="palFee">积分</label><input id="palFee" inputmode="decimal" value="'+esc(c.fee)+'" placeholder="1～50"></div></div>'+
   '<div class="two"><div><label for="palFrom">从哪取</label><select id="palFrom">'+opt(places,c.from,'选地点')+'</select></div><div><label for="palTo">送到哪</label><select id="palTo">'+opt(places,c.to,'选地点')+'</select></div></div>'+
   '<label for="palTime">几点前送到</label><input id="palTime" type="time" value="'+esc(c.time)+'">'+
   '<p class="hint">只写公共地点，不写宿舍号、手机号、取件码。</p></div>'
 }
 function readCard(){
  const v=id=>document.getElementById(id)?.value.trim()||''
  return {item:v('palItem'),cat:v('palCat'),from:v('palFrom'),to:v('palTo'),time:v('palTime'),fee:v('palFee')}
 }
 function missing(c){
  if(!c.item)return '请写要办什么'
  if(!c.cat)return '请选类型'
  if(!c.from||!c.to)return '请选从哪取、送到哪'
  if(c.from===c.to)return '取和送不能是同一个地方'
  if(!c.time)return '请选几点前送到'
  if(!/^\d{1,2}(\.\d{1,2})?$/.test(c.fee)||+c.fee<=0||+c.fee>50)return '积分填 1～50'
  return ''
 }
 function candidates(){
  const r=S.rank
  if(!r)return ''
  if(r.err)return '<div class="box gold">'+esc(r.err)+'</div>'
  if(!r.list.length)return '<div class="card"><h3>豚豚会先问谁</h3><p class="sub">现在没有合适的人。可以直接发到大厅。</p></div>'
  return '<div class="card"><h3>豚豚会先问这 '+r.list.length+' 位</h3>'+r.list.map((x,i)=>'<div class="palWho"><b class="palRank">'+(i+1)+'</b><div class="grow"><b>'+esc(x.name)+'<tt-companion hidden compact data-seat="'+esc(x.agent)+'"></tt-companion></b>'+sim(x)+'<small>'+esc(x.why)+'</small></div><span class="palScore">'+x.score+'</span></div>').join('')+
   '<p class="hint">按距离、空闲、意愿、信用打分。'+(r.more?'后面还有 '+r.more+' 位排队。':'')+(r.skipped?'另有 '+r.skipped+' 位不合规矩，不问。':'')+'</p></div>'
 }
 // ---- 食堂菜单：豚豚按主人的口味推荐，选一道就填进任务卡（菜单数据在 city/canteen.cjs）----
 const wants=['清淡','辣','面','饭','汤']
 function menuCard(){
  const m=S.menu
  const chips='<div class="palChips">'+wants.map(w=>pb(w,'want:'+w,'chip'+(S.want===w?' on':''),'aria-pressed="'+(S.want===w)+'"')).join('')+'</div>'
  if(!m)return '<div class="card palMenu"><h3>想吃食堂的菜？</h3><p class="sub">豚豚按你的口味和忌口挑几道。</p>'+chips+pb('看看今天的菜','menu','outline full')+'</div>'
  if(m.err)return '<div class="card palMenu"><h3>今天的菜</h3><div class="box gold">'+esc(m.err)+'</div>'+pb('再试一次','menu','outline full')+'</div>'
  const dish=d=>'<div class="palDish"><div class="grow"><b>'+esc(d.name)+'</b>'+(d.today?'<span class="tag">今日推荐</span>':'')+'<small>'+esc(d.site)+' · '+esc(d.winName)+(d.reason&&d.reason!=='今日推荐'?' · '+esc(d.reason.replace(/^今日推荐 · /,'')):'')+'</small></div>'+pb('选这道','dish:'+d.id,'soft')+'</div>'
  const open=m.list.open,closed=m.list.closed
  return '<div class="card palMenu"><h3>豚豚推荐（'+esc(m.now)+'）</h3>'+chips+
   (m.picks.length?m.picks.map(dish).join(''):'<p class="sub">'+(open.length?'没有合口味的菜，换个口味试试。':'现在食堂都没开。')+'</p>')+
   (m.note?'<p class="hint">'+esc(m.note)+'</p>':'')+
   (open.length?'<details class="palAll"><summary>全部在卖的菜（'+open.reduce((n,c)=>n+c.dishes.length,0)+' 道）</summary>'+open.map(c=>'<h4>'+esc(c.site)+' <small>'+esc(c.meal)+'到 '+esc(c.until)+(c.soldOut?' · 售罄 '+c.soldOut+' 道':'')+'</small></h4>'+c.dishes.map(dish).join('')).join('')+'</details>':'')+
   (closed.length?'<p class="hint">没开：'+closed.map(c=>esc(c.site)+(c.next?' '+esc(c.next)+' 开':'（'+esc(c.why)+'）')).join('、')+'</p>':'')+'</div>'
 }
 // 给语音线、Codex 对话用：认出“今天有什么菜 / 二食堂有什么 / 来点不辣的”后调这里，参数 {canteen, want:[], no:[]}。
 async function menu(o={}){
  const q={canteen:o.canteen||undefined,want:o.want||(S.want?[S.want]:[]),no:o.no||[]}
  try{
   const [picks,list]=await Promise.all([api('canteen',{do:'suggest',...q}),api('canteen',{do:'list',canteen:q.canteen})])
   S.menu={...picks,list}
  }catch(e){S.menu={err:e.message}}
  if(screen!=='palAsk')setPage('palAsk');else paint(true)
  return S.menu
 }
 async function pickDish(id){
  const r=await api('canteen',{do:'pick',dish:Number(id)})
  const old=S.card||{}
  S.card={item:r.card.item,cat:'带餐',from:r.card.from,to:old.to||'',time:old.time||'',fee:old.fee||''}
  S.notes=['已填好「'+r.card.item+'」和取餐点'+r.card.from+'（'+r.until+'前在卖），再补送到哪、几点、多少积分']
  S.rank=null;S.rankKey='';paint(true)
  document.querySelector('.palCard')?.scrollIntoView({block:'start'})
  await rankNow();paint(true)
  return S.card
 }
 // 记得主人的习惯：“你每周三都点这家，照旧吗？”点「照旧」就照上次的去问（问的时候不冻结积分）
 function habitCard(){
  const h=S.data?.habit;if(!h||S.card||S.cards.length)return ''
  return '<div class="card palHello palHabit">'+myFace('wink',40)+'<div class="grow"><p>'+(h.weekly?'你每'+esc(h.weekly)+'都让我带「'+esc(h.item)+'」，照旧吗？':'你最近常让我带「'+esc(h.item)+'」（'+h.count+' 次），照旧吗？')+'</p>'+
   '<small>'+esc(h.from)+' → '+esc(h.to)+' · '+esc(h.time)+' 前 · '+esc(h.fee)+' 积分</small><div class="palRow">'+pb('照旧','habitGo','btn mini')+pb('改一改','habit','link mini')+'</div></div></div>'
 }
 // 已经攒下、等着一起问的几件事
 function queued(){
  if(!S.cards.length)return ''
  return '<div class="card palQueue"><h3>一起交给豚豚的事</h3>'+S.cards.map((c,i)=>'<div class="palYes"><span>'+dot(i)+NUMS[i]+' '+esc(c.item)+' · '+esc(c.from)+' → '+esc(c.to)+' · '+esc(c.time)+' 前 · '+esc(c.fee)+' 积分</span>'+pb('去掉','dropCard:'+i,'link mini')+'</div>').join('')+
   '<p class="sub">下面接着写第 '+(S.cards.length+1)+' 件。不同的同学可以接不同的单，每单各自确认、各自冻结。</p></div>'
 }
 // ---- 我派过的单（2026-12-19 用户反馈 H1219-05：“这个地方，要显示我已经派出去的单，我可以在这里点一键派送”）----
 // 只读本空间里自己发出去的单，同样内容只留最近一笔。「一键派送」照原单让豚豚去问：
 // 问的时候不冻结积分，谈好后仍由主人点「确认派单」才冻结，和手写任务卡一样。
 const MIN=60000
 const bjDay=t=>new Date(t+28800000).toISOString().slice(0,10)
 const hm=t=>new Date(t+28800000).toISOString().slice(11,16)
 const atClock=(day,v)=>Date.parse(day+'T'+v+':00+08:00')
 function routeOf(o){
  if(o.pick&&o.dest)return {from:o.pick,to:o.dest,time:String(o.byTime||'').slice(-5),next:/^明天/.test(o.byTime||'')}
  const m=String(o.desc||'').match(/^(.+?) → (.+?) · (今天 |明天 )?(\d{2}:\d{2})/)
  return m?{from:m[1],to:m[2],time:m[4],next:m[3]==='明天 '}:{from:'',to:'',time:'',next:false}
 }
 // 几点前送到：原来的钟点还在 20 分钟～3 小时以后就照旧；否则按原单留的时长，从现在往后算，凑到整 5 分钟。
 function againTime(o,r){
  const t=now()
  if(!/^\d{2}:\d{2}$/.test(r.time))return hm(t+60*MIN)
  let keep=atClock(bjDay(t),r.time);if(keep<=t)keep+=1440*MIN
  if(keep-t>=20*MIN&&keep-t<=180*MIN)return r.time
  const by=atClock(bjDay(o.at),r.time)+(r.next?1440*MIN:0),lead=by-o.at
  const span=Number.isFinite(lead)&&lead>0?Math.min(180*MIN,Math.max(30*MIN,lead)):60*MIN
  return hm(Math.ceil((t+span)/(5*MIN))*5*MIN)
 }
 function againCard(o){
  const r=routeOf(o)
  return {item:String(o.title||'').trim().slice(0,18),cat:cats.includes(o.cat)?o.cat:'其他',from:places.includes(r.from)?r.from:'',to:places.includes(r.to)?r.to:'',time:againTime(o,r),fee:Shell.num(o.n)}
 }
 function sentList(){
  const seen=new Set(),out=[]
  for(const o of Object.values(model?.orders||{}).filter(o=>o.a===role&&o.title).sort((a,b)=>b.at-a.at||b.id-a.id)){
   const r=routeOf(o),key=o.title+'|'+r.from+'|'+r.to
   if(seen.has(key))continue
   seen.add(key);out.push(o)
  }
  return out
 }
 function sentCard(){
  if(S.card||S.cards.length)return ''
  const list=sentList()
  if(!list.length)return ''
  const row=o=>{
   const c=againCard(o),full=!missing(c)
   return '<div class="palSentRow">'+btn('<b>'+esc(o.title)+'</b><small>'+(c.from&&c.to?esc(c.from)+' → '+esc(c.to)+' · ':'')+esc(c.time)+' 前 · '+pts(o.n)+'</small>','order:'+o.id,'palSentInfo')+
    '<div class="palSentGo">'+tag(Shell.states[o.state]||'',o.state)+(full?pb('一键派送','resend:'+o.id,'btn mini'):'')+pb('改一改','redo:'+o.id,'link mini')+'</div></div>'
  }
  return '<div class="card palSent"><div class="bt"><h3>我派过的单</h3>'+(list.length>5?pb('全部 '+list.length+' 单','sentAll','link mini'):'')+'</div>'+list.slice(0,5).map(row).join('')+'</div>'
 }
 function compose(){
  const c=S.card
  return '<div class="card palSay"><h3>跟豚豚说一句</h3><textarea id="palText" rows="2" placeholder="例：谁能帮我从桂园食堂带份热干面到3号楼，12点半前，6积分">'+esc(S.text)+'</textarea>'+
   (rec?.where==='say'?micLive('say'):'<div class="palSayGo">'+pb(ic('mic',18)+'语音说','mic:say','outline palMicBtn',rec?'disabled':'')+pb('拆成任务卡','parse','btn')+'</div>')+micFail('say')+(S.notes?.length?'<p class="hint">'+esc(S.notes.join('；'))+'</p>':'')+'</div>'+
   habitCard()+queued()+menuCard()+sentCard()+
   (c?cardForm(c)+candidates()+
    '<div class="card">'+pb(S.cards.length?'让豚豚同时去问这 '+(S.cards.length+1)+' 件事':'让豚豚去问','ask','btn full')+(S.cards.length<2?pb('再加一件事（最多 3 件）','addCard','outline full'):'')+pb('急单，直接发到大厅','hallNow','outline full')+'<p class="hint">先问离取件点最近的 3 位，都没空再问下一批。问的时候不冻结积分；谈好后由你点「确认派单」才冻结。</p></div>':'')
 }
 // ---- 任务卡语音输入（2026-12-19 本人反馈 H1219-07：“任务卡应该可以语音输入”）----
 // 复用派单页「语音填单」的录音和识别（SpeechInput：同一个腾讯云／仅用本站选择，停顿 1.3 秒自动识别）。
 // 还没有任务卡：接在框里已写的字后面，自动拆成任务卡。已有任务卡：只改听到的几项，说到要带的东西才换「要办什么」。
 // 只填卡片：不替主人去问、不冻结积分，照旧由主人点「让豚豚去问」。
 const SLOT={item:'要办什么',cat:'类型',from:'从哪取',to:'送到哪',time:'几点前',fee:'积分'}
 // 「听到：…」只跟着这一张卡：主人手改了格子或换了别的卡就不再显示
 const cardKey=c=>c?Object.keys(SLOT).map(k=>String(c[k]??'').trim()).join('|'):''
 function micLive(where){
  if(rec?.where!==where)return ''
  const live=['正在听','请说话'].includes(rec.phase)
  return '<div class="palMicLive" data-voice="'+(live?'listen':rec.phase==='准备中'?'ready':'think')+'"><div class="bt"><b role="status">'+ic('mic',18)+(rec.phase==='识别中'?'正在听写':rec.phase)+'</b>'+pb('取消','micCancel','link mini')+'</div>'+
   '<div class="palMicTrack"><span id="voiceLevel"></span></div><div class="bt"><small>'+(live?(where==='card'?'说要改的，例：改成 8 积分':'说完自动拆成任务卡'):rec.phase==='准备中'?'正在打开麦克风':'马上填好')+'</small>'+(live?pb('说好了','micStop','btn mini'):'')+'</div></div>'
 }
 function micFail(where){
  const f=S.micErr
  return f&&f.where===where&&!rec?'<div class="palMicFail" role="alert"><p>'+esc(f.text)+'</p>'+pb(ic('mic',16)+'重说','mic:'+where,'outline mini')+'</div>':''
 }
 function micPaint(){
  const box=document.querySelector('.palMicLive')
  if(box&&rec&&screen==='palAsk'){const t=document.createElement('div');t.innerHTML=micLive(rec.where);box.replaceWith(t.firstElementChild)}
  else paint(true)
 }
 function micOff(){if(!rec)return;const h=rec.h;rec=null;h.cancel()}
 function micGo(where){
  if(rec||screen!=='palAsk'||!canAsk())return
  // 先把手上写的存住，录音时页面重画不会冲掉
  const box=document.getElementById('palText');if(box)S.text=box.value
  if(document.querySelector('.palCard'))S.card=readCard()
  if(where==='card'&&!S.card)where='say'
  S.micErr=null
  SpeechInput.choose(engine=>{
   if(rec||screen!=='palAsk'||!canAsk())return
   const epoch=revision
   let h
   try{h=SpeechInput.start(engine,phase=>{if(rec?.h===h){rec.phase=phase;micPaint()}})}
   catch(e){S.micErr={where,text:e.message||'这个浏览器不能录音，请直接打字。'};paint(true);return}
   rec={h,where,phase:h.phase};paint(true)
   h.done.then(r=>heard(r,h,where,epoch)).catch(()=>{if(rec?.h===h){rec=null;paint(true)}})
  })
 }
 async function heard(r,h,where,epoch){
  if(rec?.h!==h)return
  rec=null
  if(epoch!==revision||screen!=='palAsk')return
  // 取消、切后台：什么都不改
  if(!r){paint(true);return}
  if(r.error){S.micErr={where,text:r.error};paint(true);return}
  const said=String(r.text||'').trim()
  if(!said){S.micErr={where,text:'没听清，请再说一次。'};paint(true);return}
  let note
  if(S.card){
   const got=parse(said.replace(/换成|改成|改为|换一份|换个/g,' ')).card,c={...S.card},changed=[]
   for(const k of ['from','to','time','fee'])if(got[k]&&got[k]!==c[k]){c[k]=got[k];changed.push(k)}
   if(got.cat&&got.cat!=='其他'||!c.item){
    if(got.cat&&got.cat!==c.cat&&(got.cat!=='其他'||!c.cat)){c.cat=got.cat;changed.push('cat')}
    if(got.item&&got.item!==c.item){c.item=got.item;changed.push('item')}
   }
   S.card=c
   note='听到：“'+said+'”'+(changed.length?'，改了'+changed.map(k=>SLOT[k]).join('、'):'，没听出要改哪一项，可以再说一次或直接改')
  }else{
   const prev=String(S.text||'').trim()
   S.text=prev?prev+(/[，。,.!！?？]$/.test(prev)?'':'，')+said:said
   const p=parse(S.text);S.card=p.card;S.notes=p.notes
   note='听到：“'+said+'”'
  }
  S.heard=note;S.heardCard=cardKey(S.card);S.rank=null;S.rankKey=''
  paint(true)
  document.querySelector('.palCard')?.scrollIntoView({block:'start',behavior:'smooth'})
  await rankNow();if(screen==='palAsk')paint(true)
  const miss=missing(S.card);if(miss)toast('豚豚没听全：'+miss.replace('请',''),true)
  else if(r.fallback)toast('腾讯云暂不可用，已用本站识别。')
 }
 setInterval(()=>{if(rec&&(screen!=='palAsk'||document.hidden))micOff()},400)
 window.addEventListener('pagehide',micOff)
 // ---- 一次交给豚豚几件事：每单一种颜色、一个编号 ----
 const COLORS=['#ff7a45','#2f80ed','#1f9d55'],NUMS=['①','②','③']
 const dot=c=>'<i class="palDot" style="background:'+COLORS[(c||0)%3]+'"></i>'
 const live=()=>(S.data?.batch||[]).filter(k=>k.state==='asking')
 const myAgent=()=>{for(const k of S.data?.batch||[])for(const m of k.talk)if(m.from.me&&m.from.kind==='pal')return m.from.agent;return 'pal:me'}
 // 成长解锁：开心时换星星眼；小墨镜、小皇冠一直戴着
 const gear=()=>{const u=(S.data?.growth?.unlocked||[]).map(x=>x.mood);return u.includes('crown')?'crown':u.includes('cool')?'cool':''}
 const flair=m=>m==='happy'&&(S.data?.growth?.unlocked||[]).some(x=>x.mood==='star')?'star':m
 const myFace=(mood,size)=>S.data?.prefs?.outfit?PalWear.tiny(S.data.prefs.outfit,size):face(myAgent(),flair(mood),size,gear())
 // 主人一打开，豚豚先汇报一句
 function helloCard(){
  const h=S.data?.hello;if(!h)return ''
  return '<div class="card palHello">'+myFace(h.mood,44)+'<p>'+esc(h.text)+'</p></div>'
 }
 // 成长：帮主人办成几件事、解锁了什么、下一个是什么
 function growthCard(){
  const g=S.data?.growth;if(!g)return ''
  const all=[['happy','开心跳'],['star','星星眼'],['cool','小墨镜'],['crown','小皇冠']]
  return '<div class="card palGrow">'+myFace(g.mood==='happy'?'happy':g.mood,56)+'<div class="grow"><b>Lv.'+g.level+' · 帮主人办成 '+g.done+' 件事</b>'+
   '<small>'+(g.next?'再办成 '+g.next.need+' 件，解锁「'+esc(g.next.name)+'」':'表情全部解锁啦')+'</small>'+
   '<div class="palBadges">'+all.map(([m,n])=>'<span class="'+((g.unlocked||[]).some(x=>x.mood===m)?'on':'')+'">'+esc(n)+'</span>').join('')+'</div></div></div>'
 }
 // 豚豚给主人出主意：点一下才算数
 function adviceCard(k){
  const a=k.advice;if(!a||k.state!=='asking')return ''
  const m=[...k.talk].reverse().find(x=>x.type==='pal.advice');if(!m)return ''
  const btns=a.do==='raise'?pb('好，加到 '+Shell.num(a.points)+' 积分','raise:'+k.id,'btn')+pb('先不加','skip:'+k.id,'outline'):
   a.do==='hall'?pb('好，发到大厅','hallTask:'+k.id,'btn')+pb('先等等','skip:'+k.id,'outline'):pb('知道了','skip:'+k.id,'btn')
  return '<div class="card palAdvice">'+myFace('think',40)+'<div class="grow"><small>'+dot(k.color)+'我家豚豚出主意 · '+esc(k.item)+'</small><p>'+esc(m.text)+'</p><div class="two">'+btns+'</div></div></div>'
 }
 // 派单人一直看得到的状态卡：问了几位、几位在等、几位没空；接不接由对方在自己手机上点。
 // 贴在按钮上方，往上滑时也粘在屏幕下方（2026-12-18 用户真机反馈：“这里怎么没有按钮让我选择同意或者拒绝呢”）。
 function waitCard(list){
  const one=list.length===1
  const row=k=>{
   const asked=k.cands.filter(x=>x.round),n=a=>asked.filter(x=>x.answer===a).length,yes=asked.filter(x=>x.answer==='yes')
   const parts=[n('think')&&'豚豚在想怎么问 '+n('think')+' 位',n('wait')&&n('wait')+' 位在等回复',yes.length&&yes.length+' 位愿意',n('no')&&n('no')+' 位没空',(n('void')+n('expired'))&&(n('void')+n('expired'))+' 位已结束'].filter(Boolean)
   // 还没回话的也能先选（D-039）：按他家豚豚谈的价点「选这位」，他点愿意就直接派单
   const waiting=asked.filter(x=>x.answer==='wait'&&x.terms&&k.state==='asking'&&!k.thinking)
   return '<p>'+(one?'':dot(k.color)+'<b>'+NUMS[k.color]+' '+esc(k.item)+'</b> ')+'<b>已问 '+asked.length+' 位'+(parts.length?'：'+parts.join('，'):'')+'。</b></p>'+
    waiting.map(x=>'<div class="palYes rtChoice palWaitRow'+(x.chosen?' on':'')+'"><span><b>'+esc(x.name)+'</b> '+(x.chosen?'已选，等他点愿意':'在等回复')+'<br>'+pts(x.terms.n)+' · '+esc(x.terms.time)+' 前'+
     (x.bump?.length?'<br><em class="palWhyTxt">要加分：'+esc(x.bump.join('、'))+'</em>':'')+'</span>'+(x.chosen?tag('已选','yes'):pb('选这位','choose:'+x.agent+'@'+k.id,'btn mini'))+'</div>').join('')+
    yes.map(x=>'<div class="palYes rtChoice"><span><b>'+esc(x.name)+'<tt-companion hidden compact data-seat="'+esc(x.agent)+'"></tt-companion></b> 愿意接'+(x.sub?'（替'+esc(x.sub.name)+'）':'')+'<br>'+pts(x.terms?.n??k.n)+' · '+esc(x.terms?.time||k.time)+' 前'+
     (x.meet?'<br>约 '+esc(x.meet.at)+' 在'+esc(x.meet.spot)+'交接':'')+(x.bump?.length?'<br><em class="palWhyTxt">加分理由：'+esc(x.bump.join('、'))+'</em>':'')+'</span>'+
     (x.merge?pb('看看能不能合单省分','merge:'+x.agent+'@'+k.id,'rtCut'):'')+pb('选这位','pick:'+x.agent+'@'+k.id,'btn mini')+'</div>').join('')
  }
  const any=list.some(k=>k.cands.some(x=>x.answer==='yes')),canChoose=list.some(k=>k.state==='asking'&&!k.thinking&&k.cands.some(x=>x.round&&x.answer==='wait'&&x.terms))
  // 看圆桌时状态卡默认收成一行，免得盖住圆桌；有人愿意或看群聊时默认展开。主人点了收起/展开就按主人的。
  // 只是有人在等回复（能先选人，D-039）时不自动展开，收起的一行里放醒目的「选人」按钮，点开就是每位的「选这位」
  const open=S.waitOpen??(any||(S.mode||modeSaved())==='chat')
  if(!open){
   const all=list.flatMap(k=>k.cands.filter(x=>x.round)),n=a=>all.filter(x=>x.answer===a).length
   return '<div class="card palWait mini" id="palWait"><p><b>已问 '+all.length+' 位'+(n('wait')?' · '+n('wait')+' 位在等':'')+(n('yes')?' · '+n('yes')+' 位愿意':'')+(n('no')?' · '+n('no')+' 位没空':'')+'</b></p>'+(canChoose?pb('选人','wait:1','btn mini palPickOpen'):pb('展开','wait:1','link mini'))+'</div>'
  }
  return '<div class="card palWait" id="palWait">'+pb('收起','wait:0','link mini palFold')+list.map(row).join('')+
   '<p class="sub">'+(any?'点「选这位」，再点「确认派单」。'+(one?'':'每单各自确认、各自冻结。'):canChoose?'可以先点「选这位」：他在自己手机上点愿意，就直接派单。':'接不接由对方在自己手机上点。有人愿意，这里会出现「选这位」。')+'</p></div>'
 }
 const states=k=>({asking:'豚豚在帮你问',booked:'已派给 '+k.winner,hall:'已发到全校大厅',none:'这次没找到人',closed:'已撤回'})[k.state]||''
 // 每单一张卡：被问到的同学一人一张彩色小卡（颜色跟圆桌上的小豚一样），写清他家豚豚现在在干什么、报的价
 const mateState=(x,k)=>x.answer==='think'?['在想','think']:x.answer==='yes'?['愿意接','yes']:x.answer==='wait'&&x.chosen?['已选，等他点头','wait']:x.answer==='no'?[x.reason||'婉拒','no']:x.answer==='void'?['已结束','end']:x.answer==='expired'?['同意过期','end']:x.answer==='wait'&&x.rebid?['等确认','wait']:
  x.terms&&x.terms.n>k.n?['要加分','up']:x.terms&&x.terms.n<k.n?['合单','mix']:x.terms&&x.terms.time!==k.time?['晚一点','late']:['等回复','wait']
 function mate(x,k){
  const [label,cls]=mateState(x,k),t=x.terms,moved=t&&(t.n!==k.n||t.time!==k.time)
  const price=t&&t.n!==k.n?'<span class="palPrice"><s>'+Shell.num(k.n)+'</s><b>'+Shell.num(t.n)+' 积分</b></span>':'<span class="palPrice plain"><b>'+Shell.num(t?.n??k.n)+' 积分</b></span>'
  return '<div class="palWho palMate m-'+cls+'" style="--h:'+hue(x.agent)+'">'+face(x.agent,{yes:'happy',no:'sad',up:'wink',think:'think'}[cls]||'hi',40)+
   '<div class="grow"><div class="palMateTop"><b>'+esc(x.name)+'家</b>'+sim(x)+'<span class="palState s-'+cls+'">'+esc(label)+'</span></div>'+
   price+(t&&t.time!==k.time?'<span class="palPrice"><s>'+esc(k.time)+'</s><b>'+esc(t.time)+' 前</b></span>':'')+
   '<small>第 '+x.round+' 轮'+(x.answer==='no'||!x.why||/^[a-z_-]+$/i.test(x.why)?'':' · '+esc(x.why))+(x.sub?' · 替'+esc(x.sub.name):'')+'</small>'+
   (x.meet&&x.answer!=='no'?'<small>约 '+esc(x.meet.at)+' 在'+esc(x.meet.spot)+'交接</small>':'')+
   (x.bump?.length&&t?.n>k.n&&x.answer!=='no'?'<small class="warn">加分理由：'+esc(x.bump.join('、'))+'，你点头才算</small>':moved&&x.answer!=='no'?'<small class="warn">商量好：'+pts(t.n)+'，'+esc(t.time)+' 前</small>':'')+'</div>'+
   (x.answer==='yes'&&k.state==='asking'?pb('选这位','pick:'+x.agent+'@'+k.id,'btn mini'):
    x.answer==='wait'&&x.terms&&k.state==='asking'&&!k.thinking?(x.chosen?tag('已选','yes'):pb('选这位','choose:'+x.agent+'@'+k.id,'btn mini')):'')+'</div>'
 }
 function orderCard(k,one){
  const yes=k.cands.filter(x=>x.answer==='yes')
  return '<div class="card palStatus" style="--c:'+COLORS[k.color%3]+'"><div class="bt"><h2>'+(one?'':NUMS[k.color]+' ')+esc(states(k))+'</h2>'+(k.state==='asking'?tag('第 '+k.round+' 轮'):'')+'</div>'+
   '<p><b>'+esc(k.item)+'</b> · '+esc(k.from)+' → '+esc(k.to)+' · '+esc(k.time)+' 前 · '+(k.n0&&k.n0!==k.n?'<s>'+Shell.num(k.n0)+'</s> ':'')+pts(k.n)+'</p>'+
   (k.state==='asking'&&!yes.length?'<p class="sub">等对方回复。3 位都没空，豚豚会接着问下一批最近的。</p>':'')+
   (k.cands.length?'<div class="palMates">'+k.cands.map(x=>mate(x,k)).join('')+'</div><p class="hint">每轮最多 3 位，离取件点近的先问。'+(k.skipped?'另有 '+k.skipped+' 位不合你的规矩，没问。':'')+'</p>':'')+'</div>'
 }
 function actions(k,one){
  const tagx=one?'':'<p class="sub">'+dot(k.color)+NUMS[k.color]+' '+esc(k.item)+'</p>'
  if(k.state==='asking')return '<div class="card palAct">'+tagx+(k.more?pb(k.cands.some(x=>x.answer==='wait')?'不等了，再问 3 个':'再问 3 个','more:'+k.id,'outline full'):'')+pb('发到大厅','hallTask:'+k.id,'outline full')+pb('撤回','withdraw:'+k.id,'link full')+'</div>'
  if(k.oid)return '<div class="card palAct">'+tagx+btn('看这单','order:'+k.oid,'btn full')+(one?pb('再找一单','again','link full'):'')+'</div>'
  return '<div class="card palAct">'+tagx+(k.state==='none'?pb('发到大厅','hallTask:'+k.id,'btn full'):'')+(one?pb('改一改再问','again','outline full'):'')+'</div>'
 }
 // 圆桌、回放、同学详情只取群聊已展示的消息。
 const shownOf=k=>k.talk.slice(0,S.seen['own:'+k.id]??0)
 function modeSaved(){try{return localStorage.getItem('tt13.palMode')||''}catch{return ''}}
 function stage(list){
  // 主人上次选的看法（圆桌或群聊）记在本机，刷新后不变；没选过默认圆桌
  const mode=S.mode||modeSaved()||'table'
  return '<div class="card palStage palChatCard"><div class="bt"><h3>'+(mode==='table'?'豚豚圆桌':'豚豚群聊')+'</h3>'+pb(PalWear.badge(PalWear.toneOf(S.data?.prefs)),'setup:1','ptRoundPick','aria-label="换名字和性格"')+'<div class="palMode">'+pb('圆桌','mode:table',mode==='table'?'on':'')+pb('群聊','mode:chat',mode==='chat'?'on':'')+'</div></div>'+
   (list.length>1?'<p class="palLegend">'+list.map(k=>'<span>'+dot(k.color)+NUMS[k.color]+' '+esc(k.item)+'</span>').join('')+'</p>':'')+
   '<div id="palTable" class="'+(mode==='table'?'':'palHideBox')+'">'+tableHtml(list)+'</div>'+
   '<div class="palChats '+(mode==='chat'?'':'palHideBox')+'">'+list.map(k=>(list.length>1?'<p class="palLegend">'+dot(k.color)+NUMS[k.color]+' '+esc(k.item)+'</p>':'<small class="sub">左边是我家豚豚，右边是对方的豚豚。价钱和时间最后都由你点头。</small>')+talkList(k.talk,'own:'+k.id,{play:true})+(k.thinking?thinkLine():'')).join('')+'</div></div>'
 }
 const thinkLine=()=>'<div class="palLine me palThinking">'+myFace('think',36)+'<div class="palSay"><p>豚豚在想<i>.</i><i>.</i><i>.</i></p></div></div>'
 function tableHtml(list){return PalScene.render(list,S,shownOf)}
 function syncDialogue(list){
  const task=list.find(x=>x.id===S.focusTask)||list.find(x=>x.state==='asking')||list[0]
  if(!PalCast.active()||S.replay||document.hidden||!task||task.state!=='asking'){
   S.listen=null;return
  }
  const id=task.id,shown=shownOf(task)
  if(S.listen?.id!==id||S.listen.at>shown.length)S.listen={id,at:shown.length}
  if(PalCast.busy(id))return
  while(S.listen.at<shown.length){
   const m=shown[S.listen.at++]
   if(m.from.kind==='pal'&&m.to.kind==='pal'&&m.from.me!==m.to.me)break
  }
 }
 // 圆桌跟着“播放”刷新：只在内容变了时换，免得动画一直重来
 setInterval(()=>{
  const box=document.getElementById('palTable'),on=!!box&&!box.classList.contains('palHideBox')&&!!box.offsetParent
  // 看圆桌时浮动豚豚缩到屏幕边上，不压住圆桌右边的豚豚；离开就回来
  document.body.classList.toggle('palTableOn',on)
  // 顶上的大卡跟着播放走：圆桌或群聊播到哪句，大白话就说到哪句
  const big=document.querySelector('.palBig'),blist=S.data?.batch||[]
  if(big&&blist.length){const bs=JSON.stringify(blist.map(k=>[k.id,shownOf(k).length,k.state,k.thinking,k.cands.map(c=>c.answer+(c.terms?.n||''))]));if(big.dataset.sig!==bs){const fresh=heroCard(blist);big.outerHTML=fresh.replace('class="card palBig"','class="card palBig" data-sig=\''+bs.replace(/'/g,'&#39;')+'\'')}}
  if(!on){S.listen=null;PalCast.tick(S,null);return}
  const list=S.data?.batch||[];if(!list.length){S.listen=null;PalCast.tick(S,null);return}
  PalScene.step(S,shownOf)
  syncDialogue(list)
  const sig=JSON.stringify([list.map(k=>[k.id,S.seen['own:'+k.id],k.talk.length,k.thinking,k.state]),S.focusTask,S.listen?.at,S.night,S.replay?.index,S.replay?.hold])
  if(box.dataset.sig===sig){PalCast.tick(S,box);return}
  const rest=box.querySelector('.rtOthers')?.scrollTop||0
  box.dataset.sig=sig;box.innerHTML=tableHtml(list)
  PalCast.tick(S,box)
  if(rest&&box.querySelector('.rtOthers'))box.querySelector('.rtOthers').scrollTop=rest
 },250)
 // ---- 顶上的大卡：一句大白话说现在在干什么 + 每单走到哪一步（照 11 号三席界面）----
 const STEPS=['派单','接单','约定','交餐','付分','互评']
 const stepAt=k=>k.state==='booked'?3:k.cands.some(x=>x.answer==='yes')?2:1
 const stepsBar=(k,names=true)=>{const c=stepAt(k);return '<div class="palSteps'+(names?'':' bare')+'">'+STEPS.map((x,i)=>'<span class="'+(i<c?'past':i===c?'now':'')+'"><i></i>'+(names?x:'')+'</span>').join('')+'</div>'}
 function heroTitle(list){
  const yes=list.flatMap(k=>k.state==='asking'?k.cands.filter(x=>x.answer==='yes'):[]).length
  if(list.every(k=>k.state==='booked'))return '已派出 '+list.length+' 单'
  if(yes)return yes+' 人愿意接单'
  if(list.some(k=>k.thinking))return '豚豚在想怎么谈…'
  if(list.some(k=>k.advice&&k.state==='asking'))return '豚豚给你出了个主意'
  if(list.some(k=>k.state==='asking')){const w=list.flatMap(k=>k.cands.filter(x=>x.answer==='wait')).length;return w?'等 '+w+' 位同学回复':'豚豚在商量'}
  if(list.some(k=>k.state==='hall'))return '已发到全校大厅'
  return '这次没找到人'
 }
 // 每位同学挑他家豚豚最近（已经播出来的）一句，翻成大白话
 const WHY={far:'路远',heavy:'东西重',late:'太晚',rush:'赶时间',min:'最低积分'}
 const why=b=>(b.reason||[]).map(x=>WHY[x]).filter(Boolean).join('、')
 function explain(list){
  const n=a=>Shell.num(a)+' 分',last=new Map()
  // 加价后的摘要只报告本轮及后面的替补。聊天和回放仍保留完整历史。
  const recent=k=>{
   const log=shownOf(k)
   for(let i=k.talk.length-1;i>=0;i--)if(k.talk[i].type==='task.status'&&k.talk[i].body?.raise)return log.slice(i)
   return log
  }
  for(const k of list)for(const m of recent(k)){
   if(m.from.kind!=='pal'||m.to.kind!=='pal'||m.type==='task.counter-ack')continue
   const other=m.from.me?m.to:m.from;if(other.me)continue
   // 一句话对几位说的（D-041）：每位都算问到了
   if(m.to.group){for(const c of k.cands||[])if(m.body?.to?.includes(c.agent))last.set(c.agent+'@'+k.id,{m,k,name:c.name});continue}
   last.set(other.agent+'@'+k.id,{m,k,name:other.name})
  }
  const multi=list.length>1,said=[...last.values()].map(({m,k,name})=>{
   const b=m.body||{},pre=multi?NUMS[k.color]:''
   if(m.type==='task.counter')return pre+((b.ask||[]).includes('fee')?name+'家'+(why(b)?'因为'+why(b):'')+'想加到 '+n(b.points)+'，你点头才算':name+'家想晚一点，'+(b.time?.new||'')+' 前送到')
   if(m.type==='task.meet')return pre+(b.kind==='place'?'和'+name+'家约 '+b.at+' 在'+b.place+'交接':name+'家 '+b.pick+' 能取到，'+b.at+' 送到')
   if(m.type==='task.haggle')return pre+(b.deal?name+'家答应了 '+n(b.points):name+'家在商量')
   if(m.type==='task.chat'&&b.ok)return pre+name+'家能接，在问主人'
   if(m.type==='task.offer')return pre+'问了'+name+'家，等回话'
   if(m.type==='task.bundle')return pre+name+'家能合单：'+(b.why||b.route||'顺路')+(b.off?'，这单省 '+n(b.off):'')
   if(m.type==='task.bundle-ack')return pre+'答应了'+name+'家合单，你点头才算'
   if(m.type==='task.decline')return b.reason==='drop'||b.reason==='idle'?'':pre+name+'家替主人婉拒了'
   if(m.type==='task.accept')return pre+name+'家答应了，'+n(b.points)
   if(m.type==='task.choose')return pre+'你选了'+name+'家（'+n(b.points)+'），他点愿意就派单'
   if(m.type==='task.cancel')return ''
   return pre+name+'家在考虑'
  }).filter(Boolean)
  // 找替补：“阿宁来不了，已改请小雨”
  for(const k of list)for(const m of recent(k))if(m.type==='task.status'&&m.body?.sub)said.push((multi?NUMS[k.color]:'')+m.text.replace(/[。！～!]+$/,''))
  const asked=list.flatMap(k=>k.state==='asking'?k.cands.filter(x=>['think','wait','yes'].includes(x.answer)):[]).length
  const yes=list.some(k=>k.state==='asking'&&k.cands.some(x=>x.answer==='yes'))
  if(list.some(k=>k.thinking)&&!said.length)return '你的豚豚正在问 '+asked+' 位同学，回话马上一句句给你看。'
  if(!said.length)return list.some(k=>k.state==='asking')?'你的豚豚正在去敲门的路上。':''
  return (asked?'你的豚豚正在和 '+asked+' 只豚豚商量：':'刚才：')+said.slice(-4).join('；')+'。'+(yes?'点「选这位」再确认派单，积分这时才冻结。':'')
 }
 // 谁几点到：同一单这轮问的几位，各自约的交接时间、积分、能不能合单，摆一起看
 // 一次几单时（slim）每单只写几点到，免得大卡太高把圆桌挤下去
 function bidBoard(k,slim=false){
  const now=k.cands.filter(x=>x.round===k.round&&x.answer!=='void')
  if(now.length<2||k.state!=='asking')return ''
  const say=x=>x.answer==='think'?'在想':x.answer==='no'?'婉拒':slim?(x.meet?esc(x.meet.at):Shell.num(x.terms?.n??k.n)+' 分'):(x.meet?esc(x.meet.at)+' · ':'')+Shell.num(x.terms?.n??k.n)+' 分'+(x.bundle?' · 合单':'')
  return '<div class="palBid"><span class="palAct a-time">'+(slim?'几点到':'谁几点到')+'</span><span class="grow">'+now.map(x=>'<span class="palBidItem s-'+mateState(x,k)[1]+'">'+esc(x.name)+' <b>'+say(x)+'</b></span>').join('')+'</span></div>'
 }
 function heroCard(list){
  const multi=list.length>1,live=list.some(k=>k.state==='asking')
  return '<div class="card palBig"><div class="palBigTop"><p class="palEyebrow">'+(live?'<i class="palLive"></i>':'')+(multi?list.length+' 单同时在谈':'第 '+(list[0].round||1)+' 轮')+'</p>'+palPill()+'</div>'+
   '<h2>'+esc(heroTitle(list))+'</h2><p class="palExplain">'+esc(explain(list))+'</p>'+
   (multi?'<div class="palOrders">'+list.map(k=>'<div class="palOrder slim" style="--c:'+COLORS[k.color%3]+'"><p><b>'+NUMS[k.color]+' '+esc(k.item)+'</b><small>'+esc(k.time)+' 前 · '+(k.n0&&k.n0!==k.n?'<s>'+Shell.num(k.n0)+'</s> ':'')+pts(k.n)+'</small></p>'+stepsBar(k,false)+bidBoard(k,true)+'</div>').join('')+'<div class="palSteps names">'+STEPS.map(x=>'<span>'+x+'</span>').join('')+'</div></div>':
    list.map(k=>'<div class="palOrder" style="--c:'+COLORS[k.color%3]+'"><p><b>'+esc(k.item)+'</b><small>'+esc(k.from)+' → '+esc(k.to)+' · '+esc(k.time)+' 前 · '+(k.n0&&k.n0!==k.n?'<s>'+Shell.num(k.n0)+'</s> ':'')+pts(k.n)+'</small></p>'+stepsBar(k)+bidBoard(k)+'</div>').join(''))+'</div>'
 }
 // ---- 我家豚豚：名字和性格（16 号）。顶上一直显示，点一下就能换 ----
 const toneName=()=>S.data?.personaName||(personas.find(x=>x[0]===S.data?.prefs?.persona)||personas[0])[1]
 // 商量大卡右上角的小牌子：我家豚豚 · 元气，点一下换
 function palPill(){
  const p=S.data?.prefs;if(!p)return ''
  return '<button type="button" class="palPill" data-p="setup:1" aria-label="换名字、换性格">'+myFace('hi',22)+'<span>我家豚豚'+(p.name?'「'+esc(p.name)+'」':'')+' · '+esc(toneName())+'</span><b>换</b></button>'
 }
 function progressAll(list){
  const one=list.length===1,asking=list.some(k=>k.state==='asking')
  // 圆桌放最上面：一打开就看到各家豚豚在谈；每单的细节在下面
  return heroCard(list)+list.map(adviceCard).join('')+stage(list)+list.map(k=>orderCard(k,one)).join('')+(asking?waitCard(list.filter(k=>k.state==='asking')):'')+list.map(k=>actions(k,one)).join('')
 }
 // 第五线的首次起名。编辑已命名的豚豚、换装和试听共用衣橱。
 const TONES=[...personas,['self','自己写','用自己的话描述性格']]
 function setupCard(){
  const p=S.data?.prefs||{},pick=S.pick||p.persona||'yuan'
  const sample={yuan:'出发！我去帮你约好时间地点！',wen:'我会核对时间和积分。',meng:'交给我吧，嘿嘿～',self:'我会照你写的风格说话。'}
  const tone=PalWear.toneOf({persona:pick,style:S.styleDraft||p.style})
  return '<div class="card palSetup" id="palSetup"><div class="palSetupHead pt-'+tone+'"><span class="ptFirstFace">'+PalWear.costume(p.outfit)+'</span><div><h2>给豚豚取名</h2><small>同桌可见</small></div>'+PalWear.badge(tone)+'</div>'+
   '<label for="palName">名字</label><input id="palName" maxlength="8" value="'+esc(S.nameDraft??p.name??'')+'" autocomplete="off" placeholder="例：团子">'+
   '<label>性格</label><div class="palPersona four">'+TONES.map(([k,l])=>pb('<b>'+l+'</b><small>'+({yuan:'蹦起来谈',wen:'点头商量',meng:'歪头撒娇',self:'写一句性格'})[k]+'</small>','tone:'+k,'palPick'+(k===pick?' on':''),'aria-pressed="'+(k===pick)+'"')).join('')+'</div>'+
   (pick==='self'?'<label for="palStyle">说话风格</label><textarea id="palStyle" rows="2" maxlength="40" placeholder="例：像老朋友一样说话，爱开小玩笑，谈价钱很精明">'+esc(S.styleDraft??p.style??'')+'</textarea>':'')+
   '<div class="palSample">'+PalWear.tiny(p.outfit,30)+'<p>'+esc(sample[pick])+'</p></div>'+
   '<div class="ptSetupActions">'+pb('去衣橱','wearFirst','soft')+pb('保存','setupSave','btn')+'</div></div>'
 }
 function clearSetup(){S.pick=null;S.nameDraft=S.styleDraft=undefined}
 document.addEventListener('input',e=>{
  if(!e.target.closest('#palSetup'))return
  if(e.target.id==='palName')S.nameDraft=e.target.value
  if(e.target.id!=='palStyle')return
  S.styleDraft=e.target.value
  const head=document.querySelector('#palSetup .palSetupHead'),tone=PalWear.toneOf({persona:'self',style:S.styleDraft})
  if(head&&!head.classList.contains('pt-'+tone)){
   head.className='palSetupHead pt-'+tone
   head.querySelector('.ptBadge').outerHTML=PalWear.badge(tone)
  }
 })
 function palBar(){
  const p=S.data?.prefs
  if(!p)return ''
  return pb(PalWear.tiny(p.outfit,34)+'<b>'+esc(p.name||'给豚豚取名')+'</b>'+PalWear.badge(PalWear.toneOf(p))+'<span>换性格 ›</span>','setup:1','palBar')
 }
 function askPage(){
  kick()
  if(!canAsk())return head('让豚豚找人')+empty('这个身份只能接单','用派单身份或正式账号来派单。')
  const list=S.data?.batch||[]
  return head('让豚豚找人')+'<div class="palPage">'+(list.length&&(list.some(k=>k.state==='asking')||S.view===list[0].id)?progressAll(list):S.data?.prefs&&!S.data.prefs.named?setupCard():palBar()+helloCard()+compose())+'</div>'
 }
 // 已经答应、等对方确认派单的单：临时有变就点「来不了」，豚豚替你说，并帮对方找替补
 function promisedCards(){
  const list=S.data?.promised||[]
  return list.map(x=>{const t=x.me.terms||{n:x.n,time:x.time}
   return '<div class="card palAsk palPromised"><div class="bt"><h3>已答应'+esc(x.a)+'</h3>'+tag('等对方派单','yes')+'</div><p><b>'+esc(x.item)+'</b></p><p class="sub">'+esc(x.from)+' → '+esc(x.to)+' · '+esc(t.time)+' 前 · '+pts(t.n)+(x.me.meet?' · 约 '+esc(x.me.meet.at)+' 在'+esc(x.me.meet.spot):'')+'</p>'+pb('来不了','drop:'+x.id,'outline full')+'</div>'}).join('')
 }
 function inboxPage(){
  kick();setTimeout(bell)
  const list=S.data?.inbox||[]
  return head('豚豚来问')+'<div class="palPage">'+(!S.data?'<div class="card"><p class="sub">正在读取…</p></div>':!list.length&&!(S.data.promised||[]).length?empty('暂时没有人来问','别人的豚豚来问你时，会出现在这里。规矩在「主人偏好」里改。',btn('去改偏好','go:palPrefs','soft')):
   list.map(x=>{const t=x.me.terms||{n:x.n,time:x.time}
    return '<div class="card palAsk'+(x.me.chosen?' palChosen':'')+'"><div class="bt"><h3>'+esc(x.a)+'的豚豚来问</h3>'+tag(pts(t.n),'wait')+'</div>'+(x.me.chosen?'<p class="palChosenTip">'+esc(x.a)+'已经选了你，点「愿意接」就直接成交</p>':'')+'<p><b>'+esc(x.item)+'</b></p><p class="sub">'+esc(x.from)+' → '+esc(x.to)+' · '+esc(t.time)+' 前送到</p>'+
     '<details class="palPeek" open><summary class="link">看两只豚豚怎么谈的（'+x.talk.length+' 条）</summary>'+talkList(x.talk,'in:'+x.id,{play:true})+'</details><div class="two">'+pb('没空','no:'+x.id+'@'+x.me.at+'@'+t.n+'@'+t.time+'@'+(x.me.chosen?1:0),'outline')+pb('愿意接','yes:'+x.id,'btn')+'</div></div>'}).join(''))+promisedCards()+'</div>'
 }
 function prefsPage(){
  kick()
  const d=S.data
  if(!d)return head('主人偏好')+'<div class="card"><p class="sub">正在读取…</p></div>'
  const p=d.prefs,k=p.take,s=p.send,people=d.people||[]
  const box=(name,val,on,label)=>'<label class="palCheck"><input type="checkbox" name="'+name+'" value="'+esc(val)+'" '+(on?'checked':'')+'> '+esc(label)+'</label>'
  const sel=(id,list,v)=>'<select id="'+id+'" name="'+id+'">'+list.map(([a,b])=>'<option value="'+a+'"'+(String(a)===String(v)?' selected':'')+'>'+esc(b)+'</option>').join('')+'</select>'
  const slot=i=>{const x=k.slots[i]||{};return '<div class="two"><input type="time" name="s'+i+'" value="'+esc(x.start||'')+'" aria-label="第 '+(i+1)+' 段开始"><input type="time" name="e'+i+'" value="'+esc(x.end||'')+'" aria-label="第 '+(i+1)+' 段结束"></div>'}
  return head('主人偏好')+'<form class="palPage" data-pal="prefs">'+
   section('我接单')+'<div class="card"><p class="sub">别人的豚豚来问时，我的豚豚先按这些筛。</p>'+box('pause','1',k.pause,'暂停接单')+
   '<label>接哪类单</label><div class="palChips">'+cats.map(c=>box('cats',c,k.cats.includes(c),c)).join('')+'</div>'+
   '<div class="two"><div><label for="min">最低积分</label><input id="min" name="min" type="number" min="0" max="50" value="'+k.min+'"></div><div><label for="radius">多远以内</label>'+sel('radius',[[0,'不限'],[300,'300 米'],[600,'600 米'],[1000,'1 公里']],k.radius)+'</div></div>'+
   '<div class="two"><div><label for="daily">每天最多</label>'+sel('daily',[[0,'不限'],[1,'1 单'],[2,'2 单'],[3,'3 单'],[5,'5 单']],k.daily)+'</div><div><label for="spot">常在哪</label>'+sel('spot',[['','不填'],...places.map(x=>[x,x])],k.spot)+'</div></div>'+
   '<label>哪些时间有空</label><p class="hint">北京时间，最多 3 段；都空着就是全天。</p>'+[0,1,2].map(slot).join('')+
   box('known','1',k.known,'只接合作过的人的单')+
   (people.length?'<label>屏蔽谁</label><div class="palChips">'+people.map(x=>box('block',x.id,k.block.includes(x.id),x.name)).join('')+'</div>':'')+'</div>'+
   section('我派单')+'<div class="card"><p class="sub">我的豚豚去找人时，只找合这些的人。全校大厅也照这个藏单。</p>'+
   '<label>只让谁接</label>'+(people.length?'<div class="palChips">'+people.map(x=>box('only',x.id,s.only.includes(x.id),x.name)).join('')+'</div><p class="hint">一个都不勾就是不限。</p>':'<p class="hint">合作过或问过的人会出现在这里。现在不限。</p>')+
   '<div class="two"><div><label for="credit">信用至少</label>'+sel('credit',[[0,'不限'],[80,'80'],[90,'90']],s.credit)+'</div><div><label for="gender">我的性别</label>'+sel('gender',[['','不填'],['f','女'],['m','男']],p.gender)+'</div></div>'+
   '<p class="hint">性别不公开，谁也看不到，只用于下面这一项。</p>'+box('same','1',s.same,'只要同性别的人接')+'</div>'+
   section('口味和忌口')+'<div class="card"><p class="sub">只给你自己的豚豚推荐菜用，别人看不到。</p>'+
   '<label>忌口</label><div class="palChips">'+[['nospicy','不吃辣'],['veg','素食'],['noscallion','不要葱'],['nocoriander','不要香菜'],['nopork','不吃猪肉'],['noseafood','不吃海鲜']].map(([a,b])=>box('no',a,(p.taste?.no||[]).includes(a),b)).join('')+'</div>'+
   '<label>爱吃</label><div class="palChips">'+['清淡','辣','面','饭','汤','甜'].map(x=>box('like',x,(p.taste?.like||[]).includes(x),x)).join('')+'</div></div>'+
   '<p class="hint palFoot">不收手机号、宿舍号、课表、真实姓名。</p><div class="error" role="alert"></div><button class="btn full" type="submit">保存偏好</button></form>'
 }
 function diaryPage(){
  kick()
  if(!S.diaryAt||Date.now()-S.diaryAt>4000){S.diaryAt=Date.now();loadDiary()}
  const d=S.diary
  const p=S.data?.prefs?.persona||'yuan'
  return head('豚豚日记')+'<div class="palPage"><div class="card palPersona">'+[...personas,...(S.data?.prefs?.style?[['self','自己写']]:[])].map(([k,l])=>pb(l,'persona:'+k,'palPick small'+(k===p?' on':''))).join('')+'</div>'+
   (d?.list?.some(x=>x.rewriting)?'<div class="card">正在写日记…</div>':'')+
   (!d?'<div class="card"><p class="sub">正在读取…</p></div>':!d.list.length?empty('还没有日记','让豚豚帮你找一次人，或者回一次豚豚来问，就会写日记。',canAsk()?btn('让豚豚找人','go:palAsk','soft'):''):
   d.list.map((x,i)=>'<div class="card palDiary"><div class="bt"><h3>'+esc(x.title)+'</h3>'+tag(x.personaName)+'</div><small>'+esc(x.date)+' · '+esc(Shell.states[x.state]||({asking:'进行中',none:'没找到人',closed:'已撤回',booked:'已派单',hall:'已进大厅'})[x.state]||'')+'</small>'+
    x.lines.map(l=>'<p>'+esc(l)+'</p>').join('')+pb(ic('export',16)+'分享成图片','share:'+i,'soft full')+'</div>').join(''))+'</div>'
 }
 // ---- 示意形象：自己画的圆滚滚小豚，只用于本题 ----
 function pig(){return '<svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true"><ellipse cx="32" cy="36" rx="24" ry="20" fill="#ffd1dc"/><circle cx="20" cy="20" r="7" fill="#ffb3c6"/><circle cx="44" cy="20" r="7" fill="#ffb3c6"/><circle cx="24" cy="33" r="3" fill="#33393f"/><circle cx="40" cy="33" r="3" fill="#33393f"/><ellipse cx="32" cy="42" rx="8" ry="5.5" fill="#ff9fb6"/><circle cx="29" cy="42" r="1.5" fill="#c45a75"/><circle cx="35" cy="42" r="1.5" fill="#c45a75"/></svg>'}
 async function shareImage(x){
  const W=720,pad=48,c=document.createElement('canvas'),g=c.getContext('2d'),lines=[]
  g.font='28px "Microsoft YaHei",sans-serif'
  for(const t of x.lines){let row='';for(const ch of t){if(g.measureText(row+ch).width>W-pad*2-20){lines.push(row);row=ch}else row+=ch}lines.push(row);lines.push(null)}
  const H=330+lines.reduce((v,l)=>v+(l===null?16:42),0)+90
  c.width=W;c.height=H
  const bg=g.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#e7f6ff');bg.addColorStop(1,'#fff6ea');g.fillStyle=bg;g.fillRect(0,0,W,H)
  g.fillStyle='#fff';g.beginPath();g.roundRect(28,200,W-56,H-260,28);g.fill()
  const draw=(cx,cy,s)=>{g.fillStyle='#ffd1dc';g.beginPath();g.ellipse(cx,cy+4*s,24*s,20*s,0,0,7);g.fill();g.fillStyle='#ffb3c6';for(const dx of[-12,12]){g.beginPath();g.arc(cx+dx*s,cy-12*s,7*s,0,7);g.fill()}
   g.fillStyle='#33393f';for(const dx of[-8,8]){g.beginPath();g.arc(cx+dx*s,cy+s,3*s,0,7);g.fill()}g.fillStyle='#ff9fb6';g.beginPath();g.ellipse(cx,cy+10*s,8*s,5.5*s,0,0,7);g.fill()}
  draw(W-120,110,2.4)
  g.fillStyle='#0b4f8a';g.font='bold 44px "Microsoft YaHei",sans-serif';g.fillText('豚豚日记',pad,96)
  g.font='26px "Microsoft YaHei",sans-serif';g.fillStyle='#4b6478';g.fillText(x.date+' · '+x.personaName+'豚豚',pad,140)
  g.fillStyle='#1d2b36';g.font='bold 30px "Microsoft YaHei",sans-serif';g.fillText(x.title.slice(0,20),pad+8,250)
  g.font='28px "Microsoft YaHei",sans-serif';g.fillStyle='#2c3e4c'
  let y=300;for(const l of lines){if(l===null){y+=16;continue}g.fillText(l,pad+8,y);y+=42}
  g.font='22px "Microsoft YaHei",sans-serif';g.fillStyle='#7b8d99';g.fillText('武汉青年卡 · 豚豚互助 · 仅用虚拟积分 · 示意形象仅用于本题',pad,H-36)
  const blob=await new Promise(r=>c.toBlob(r,'image/png'))
  const file=new File([blob],'豚豚日记-'+x.date+'.png',{type:'image/png'})
  // 页面安全规则只允许 data: 图片，所以不用 blob 地址。
  const url=c.toDataURL('image/png');S.shareFile=file
  show('分享成图片','<img class="palShot" alt="豚豚日记图片" src="'+url+'"><a class="btn full" download="'+esc(file.name)+'" href="'+url+'">存到手机</a>'+(navigator.canShare?.({files:[file]})?pb('转发给同学','shareGo','soft full'):'')+'<p class="hint">长按图片也能保存或转发。</p>')
 }
 // ---- 点按钮 ----
 async function rankNow(){
  const c=readCard(),key=JSON.stringify(c)
  S.card=c
  if(missing(c)){S.rank=null;return}
  if(key===S.rankKey)return
  S.rankKey=key
  try{S.rank=await api('pal',{do:'rank',card:c})}catch(e){S.rank={err:e.message}}
 }
 async function sendAction(action){
  const r=await api('action',{sid,rev:model.rev,uuid:UUID(),action})
  applyOnline(r);return r
 }
 function confirmSheet(h,items,key,label){
  show(h,'<div class="palConfirm">'+items.map(s=>'<label class="palCheck"><input type="checkbox" class="palOk"> '+esc(s)+'</label>').join('')+'<p class="hint" id="palNeeded" aria-live="polite">请勾选全部 '+items.length+' 项。</p>'+pb(label,key,'btn full','disabled id="palGo"')+'</div>')
 }
 async function click(k,v,el){
  if(k==='reloadDress'){S.err='';await load(true);return}
  if(k==='mic'){micGo(v==='card'?'card':'say');return}
  if(k==='micStop'){rec?.h.stop();return}
  if(k==='micCancel'){micOff();paint(true);return}
  if(k==='rt'){
   PalScene.click(S,v,shownOf,talkList)
   const box=document.getElementById('palTable')
   if(box&&!sheet.open)delete box.dataset.sig
   return
  }
  // 看看能不能合单省分（代替原来的“再砍一分”）：对方要重新确认，原来的同意失效
  if(k==='merge'||k==='mergeGo'){
   const [agent,id,at,n,time]=v.split('@')
   const task=S.data.batch.find(x=>x.id===id),c=task?.cands.find(x=>x.agent===agent)
   if(!c?.merge||c.answer!=='yes'||task.state!=='asking')throw Error('情况已变，请刷新')
   if(k==='merge'){
    const next=c.merge
    show('看看能不能合单省分','<p>'+esc(task.item)+' · '+esc(c.name)+'</p><p>两单'+esc(next.why)+'，请'+esc(c.name)+'一起带。</p><p><s>'+pts(c.terms.n)+'</s> → <b>'+pts(next.n)+'</b>（省 1 分）</p><p class="hint">原来的同意会失效，要等对方重新确认。</p>'+pb('去问问','mergeGo:'+v+'@'+c.at+'@'+next.n+'@'+next.time,'btn full'))
    return
   }
   S.data=await api('pal',{do:'merge',task:id,pick:agent,at:+at,points:+n,time})
   S.seen['own:'+id]=task.talk.length
   S.focusTask=id;S.replay=null;sheet.close();paint(true)
   document.getElementById('palTable')?.scrollIntoView({block:'center'})
   toast('已去问能不能合单');return
  }
  // 答应了又来不了：豚豚替你说，并帮对方找替补
  if(k==='drop'){S.data=await api('pal',{do:'drop',task:v});bell();paint(true);toast('豚豚替你说了来不了，会帮对方找人');return}
  // 送单时在店里：卖完了、没有这个
  if(k==='swap'){const [why,task]=v.split('@');S.data=await api('pal',{do:'swap',task,why});paint(true);toast('已告诉对方的豚豚');return}
  if(k==='swapAnswer'){const [value,task,...rest]=v.split('@');S.data=await api('pal',{do:'swapAnswer',task,value,next:decodeURIComponent(rest.join('@'))});paint(true);toast(value==='yes'?'已换好':'好，先不换');return}
  // 照旧：照上次的直接让豚豚去问（只是去问，不冻结积分；谈好后还要你点「确认派单」）
  if(k==='habitGo'){
   const h=S.data.habit,c={item:h.item,cat:h.cat,from:h.from,to:h.to,time:h.time,fee:h.fee}
   const r=await api('pal',{do:'ask',sid,card:c,habit:true})
   S.data=r;S.view=r.task;S.card=null;S.cards=[];S.text='';S.rank=null;paint();toast('照旧，豚豚出发去问了');return
  }
  if(k==='go'){if(sheet.open)sheet.close();setPage(v);if(v==='diary')loadDiary();load(true);return}
  const draft=()=>{const n=document.getElementById('palName'),y=document.getElementById('palStyle');if(n)S.nameDraft=n.value;if(y)S.styleDraft=y.value}
  if(k==='tone'){draft();S.pick=v;paint(true);return}
  if(k==='setupSave'){
   draft()
   const name=(S.nameDraft||'').trim(),persona=S.pick||S.data.prefs.persona||'yuan',style=(S.styleDraft??S.data.prefs.style??'').trim()
   if(!name)throw Error('给豚豚起个名字吧')
   if(persona==='self'&&!style)throw Error('用一两句话写写它的性格')
   const start=revision,saved=await api('pal',{do:'persona',name,persona,style})
   if(start!==revision)return
   clearSetup();revision++;S.busy=false;S.at=Date.now();S.data=saved;S.diaryAt=0
   paint(true);toast('已保存');return
  }
  if(k==='wearFirst'){draft();S.dressFrom=screen;setPage('palDress');return}
  if(k==='setup'){
   S.text=document.getElementById('palText')?.value??S.text
   S.dressFrom=screen;setPage('palDress');return
  }
  if(k==='persona'){
   const data=S.data.prefs,start=revision
   const saved=data.named?await api('pal',{do:'persona',name:data.name,persona:v,style:data.style}):
    await api('pal',{do:'prefs',prefs:{...data,persona:v}})
   if(start!==revision)return
   revision++;S.busy=false;S.data=saved;S.at=Date.now();S.diaryAt=0
   if(screen==='diary')await loadDiary()
   paint(true);toast('已换成'+saved.personaName);return
  }
  if(k==='menu'){await menu();return}
  if(k==='want'){S.want=S.want===v?'':v;if(S.menu)await menu();else paint(true);return}
  if(k==='dish'){await pickDish(v);return}
  if(k==='parse'){
   S.micErr=null
   S.text=document.getElementById('palText').value.trim()
   if(!S.text)throw Error('先跟豚豚说一句要办什么')
   const r=parse(S.text);S.card=r.card;S.notes=r.notes;S.rank=null;S.rankKey=''
   paint(true);await rankNow();paint(true)
   const miss=missing(S.card);if(miss)toast('豚豚没听全：'+miss.replace('请',''),true)
   return
  }
  if(k==='ask'||k==='hallNow'){
   const c=readCard(),miss=missing(c);if(miss)throw Error(miss)
   if(k==='hallNow'){
    confirmSheet('直接发到大厅',['冻结 '+c.fee+' 积分（没人接会退回）','在大厅公开取送点：'+c.from+' → '+c.to,'谁先接就和谁当面交接'],'hallGo:'+encodeURIComponent(JSON.stringify(c)),'发到大厅');return
   }
   // 一次交几件事：先“再加一件事”攒起来（最多 3 件），最后一起让豚豚去问
   const cards=[...S.cards,c]
   const r=await api('pal',cards.length>1?{do:'ask',sid,cards}:{do:'ask',sid,card:c})
   S.data=r;S.view=r.task;S.card=null;S.cards=[];S.text='';S.rank=null;paint();toast(cards.length>1?'豚豚同时去问这 '+cards.length+' 件事了':'豚豚出发去问了');return
  }
  if(k==='addCard'){
   const c=readCard(),miss=missing(c);if(miss)throw Error(miss)
   if(S.cards.length>=2)throw Error('一次最多交给豚豚 3 件事')
   S.cards.push(c);S.card=null;S.text='';S.rank=null;paint(true);toast('记下了，再说下一件事');return
  }
  if(k==='dropCard'){S.cards.splice(+v,1);paint(true);return}
  // 我派过的单：一键派送照原单让豚豚去问；改一改把原单填进任务卡再改
  if(k==='resend'||k==='redo'){
   const o=model?.orders?.[v];if(!o||o.a!==role)throw Error('找不到这单，请刷新')
   const c=againCard(o)
   if(k==='redo'||missing(c)){
    S.card=c;S.rank=null;S.rankKey='';S.notes=['照「'+o.title+'」填好了'+(missing(c)?'，'+missing(c).replace(/^请/,'再'):'，改完点「让豚豚去问」')];paint(true)
    document.querySelector('.palCard')?.scrollIntoView({block:'start'})
    await rankNow();paint(true);return
   }
   const r=await api('pal',{do:'ask',sid,card:c})
   S.data=r;S.view=r.task;S.card=null;S.rank=null;paint();toast('豚豚照原单去问了：'+c.time+' 前送到');return
  }
  if(k==='sentAll'){filter='我发的';setPage('orders');return}
  if(k==='habit'){const h=S.data.habit;S.card={item:h.item,cat:h.cat,from:h.from,to:h.to,time:'',fee:h.fee};S.rank=null;paint(true);await rankNow();paint(true);toast('照上次的填好了，补一下几点前');return}
  if(k==='wait'){S.waitOpen=v==='1';paint(true);return}
  if(k==='mode'){S.mode=v;try{localStorage.setItem('tt13.palMode',v)}catch{}paint(true);return}
  if(k==='hallGo'){
   const c=JSON.parse(decodeURIComponent(v))
   const r=await api('pal',{do:'ask',sid,card:c})
   S.view=r.task
   const out=await sendAction({type:'palHall',task:r.task,approve:['fee']})
   sheet.close();S.card=null;S.text='';await load(true);detailPage(out.last);toast('已发到全校大厅');return
  }
  // 下面这些按钮都带着是哪一单（一次交几单时各管各的）
  const [pv,tid]=v.includes('@')?v.split('@'):[v,v]
  const k2=(S.data?.batch||[]).find(x=>x.id===tid)||S.data?.own
  const after=async(out,msg)=>{sheet.close();await load(true);if((S.data.batch||[]).some(x=>x.state==='asking')){paint(true);toast(msg)}else{detailPage(out.last);toast(msg)}}
  if(k==='pick'){
   const x=k2.cands.find(c=>c.agent===pv);if(!x||k2.id!==tid||x.answer!=='yes')throw Error('请刷新再试')
   const more=x.terms.n>k2.n&&x.bump?.length?'（比原来多 '+Shell.num(x.terms.n-k2.n)+' 分，因为'+x.bump.join('、')+'）':''
   confirmSheet('确认派单',['冻结 '+Shell.num(x.terms.n)+' 积分'+more+'，送达后你确认才放给对方','共享取送点：'+k2.from+' → '+k2.to,x.meet?'和'+x.name+'约 '+x.meet.at+' 在'+x.meet.spot+'当面交接':'和'+x.name+'在 '+x.terms.time+' 前于'+k2.to+'当面交接'],'book:'+pv+'@'+k2.id+'@'+x.terms.n+'@'+x.terms.time,'确认派单');return
  }
  // 对方还没回话就先选他（D-039）：确认后他点愿意就直接派单冻结
  if(k==='choose'){
   const x=k2.cands.find(c=>c.agent===pv);if(!x||k2.id!==tid||x.answer!=='wait'||!x.terms)throw Error('请刷新再试')
   const more=x.terms.n>k2.n&&x.bump?.length?'（比原来多 '+Shell.num(x.terms.n-k2.n)+' 分，因为'+x.bump.join('、')+'）':''
   confirmSheet('选'+x.name,['他点「愿意接」就直接派单：冻结 '+Shell.num(x.terms.n)+' 积分'+more+'，送达后你确认才放给对方','共享取送点：'+k2.from+' → '+k2.to,x.meet?'和'+x.name+'约 '+x.meet.at+' 在'+x.meet.spot+'当面交接':'和'+x.name+'在 '+x.terms.time+' 前于'+k2.to+'当面交接'],'chooseGo:'+pv+'@'+k2.id+'@'+x.terms.n+'@'+x.terms.time+'@'+x.at,'选这位');return
  }
  if(k==='chooseGo'){
   const [agent,task,n,time,at]=v.split('@')
   const x=k2.cands.find(c=>c.agent===agent)
   if(k2.id!==task||x?.answer!=='wait'||x.terms.n!==+n||x.terms.time!==time||x.at!==+at)throw Error('情况已变，请重新确认')
   S.data=await api('pal',{do:'choose',task,pick:agent,approve:['fee','place','meet'],points:+n,time,at:+at})
   sheet.close();S.waitOpen=true;paint(true);toast('已选'+x.name+'，他点愿意就派单');return
  }
  if(k==='book'){
   const [agent,task,n,time]=v.split('@')
   const x=k2.cands.find(c=>c.agent===agent)
   if(k2.id!==task||x?.answer!=='yes'||x.terms.n!==+n||x.terms.time!==time)throw Error('报价已变，请重新确认')
   const out=await sendAction({type:'palBook',task,pick:agent,approve:['fee','place','meet'],points:+n,time})
   await after(out,'已派给'+x.name);return
  }
  if(k==='hallTask'){
   confirmSheet('发到大厅',['冻结 '+Shell.num(k2.n)+' 积分（没人接会退回）','在大厅公开取送点：'+k2.from+' → '+k2.to,'谁先接就和谁当面交接'],'hallTaskGo:'+k2.id,'发到大厅');return
  }
  if(k==='hallTaskGo'){
   const out=await sendAction({type:'palHall',task:k2.id,approve:['fee']})
   await after(out,'已发到全校大厅');return
  }
  if(k==='raise'){S.data=await api('pal',{do:'raise',task:k2.id});paint(true);toast('加好了，豚豚再去问');return}
  if(k==='skip'){S.data=await api('pal',{do:'advice',task:k2.id});paint(true);toast('好，先不改');return}
  if(k==='more'){S.data=await api('pal',{do:'more',task:k2.id});paint(true);toast('豚豚去问下一批了');return}
  if(k==='withdraw'){S.data=await api('pal',{do:'withdraw',task:k2.id});S.view=S.data.own?.id||'';paint(true);toast('已撤回');return}
  if(k==='again'){S.view='';S.card=null;paint();return}
  if(k==='no'){
   const [task,at,n,time,flag]=v.split('@')
   S.data=await api('pal',{do:'answer',task,at:+at,points:+n,time,chosen:flag==='1',value:'no'});bell();paint(true);toast('豚豚替你回了没空');return}
  if(k==='yes'){
   const x=S.data.inbox.find(t=>t.id===v),t=x.me.terms||{n:x.n,time:x.time}
   const meet=x.me.meet
   confirmSheet(x.me.chosen?'接这单（对方已选你）':'愿意接这单',[...(x.me.chosen?[x.a+'已经选了你，点了就直接成交，单子进「我的单」']:[]),'收 '+Shell.num(t.n)+' 积分'+(x.bundle==='merge'?'（两单合着送的价）':'')+'，对方确认收到后才到账',t.time+' 前把「'+x.item+'」从'+x.from+'送到'+x.to,meet?'和'+x.a+'约 '+meet.at+' 在'+meet.spot+'当面交接':'和'+x.a+'当面交接'],'yesGo:'+v+'@'+x.me.at+'@'+t.n+'@'+t.time+'@'+(x.me.chosen?1:0),'愿意接');return
  }
  if(k==='yesGo'){
   const [task,at,n,time,flag]=v.split('@'),chosen=flag==='1'
   const sid0=sid,start=revision,origin=screen
   const approve=['fee','place','meet']
   if(chosen)approve.push('direct')
   let response
   try{
    response=await api('pal',{do:'answer',task,at:+at,points:+n,time,chosen,value:'yes',approve})
   }catch(e){
    if(revision!==start||sid!==sid0||screen!==origin)return
    if(!/邀请已变化|选人已变化|对方选了你|邀请已经变化|邀请已过期|这单已经结束/.test(e.message))throw e
    if(el.isConnected&&sheet.open)sheet.close()
    await load(true)
    if(revision!==start||sid!==sid0||screen!==origin||sheet.open)return
    paint(true)
    const fresh=S.data?.inbox?.find(x=>x.id===task)
    if(fresh&&!S.err){
     await click('yes',task)
     toast('邀请有变，请重新勾选',true)
    }else toast('邀请有变，请刷新',true)
    return
   }
   if(revision!==start||sid!==sid0)return
   S.data=response;sheet.close();bell()
   // 对方先选了我：已经直接成交，打开这一单；没成交就照旧等对方确认
   const deal=Object.values(S.data.talks||{}).find(x=>x.id===task&&x.runner)
   if(deal){
    // 直接成交由接单接口完成。拿到最新订单再进详情，失败时保留“已接单”结果。
    const fresh=()=>revision===start&&sid===sid0&&!demo&&screen===origin
    if(!model?.orders?.[deal.oid]&&fresh()){
     const rev=model?.rev
     try{
      const latest=await api('sync',{sid:sid0,sig:'',mobile:hasDispatch()&&!account.group,pick:delivery.pick()})
      if(fresh()&&!locked&&model?.rev===rev&&latest.sid===sid0&&latest.role===role&&latest.view?.orders?.[deal.oid])applyOnline(latest)
     }catch{}
    }
    if(!fresh())return
    if(model?.orders?.[deal.oid]){detailPage(deal.oid);toast('成交了！这单是你的')}
    else{setPage('orders');toast('已接单，正在同步订单');void refresh(true)}
    return
   }
   paint(true);toast('已告诉对方的豚豚，等对方确认派单');return
  }
  if(k==='share'){await shareImage(S.diary.list[+v]);return}
  if(k==='shareGo'){try{await navigator.share({files:[S.shareFile],title:'豚豚日记'})}catch{}return}
 }
 async function loadDiary(){
  const start=revision
  try{
   const diary=await api('pal',{do:'diary'})
   if(start!==revision)return
   S.diary=diary
   if(diary.list.some(x=>x.rewriting))setTimeout(()=>{if(start===revision&&screen==='diary'&&S.diary===diary)loadDiary()},1800)
  }catch(e){if(start!==revision)return;S.diary={list:[]};toast(e.message,true)}
  if(screen==='diary')paint(true)
 }
 document.addEventListener('click',async e=>{
  const el=e.target.closest('button[data-p]');if(!el||el.disabled)return
  const i=el.dataset.p.indexOf(':'),k=i<0?el.dataset.p:el.dataset.p.slice(0,i),v=i<0?'':el.dataset.p.slice(i+1)
  el.disabled=true
  try{await click(k,v,el)}catch(err){toast(err.message||'没办成，请再试',true)}finally{if(el.isConnected)el.disabled=false;if(el.id==='palGo')syncConfirm()}
 })
 function syncConfirm(){
  const go=document.getElementById('palGo'),hint=document.getElementById('palNeeded')
  if(!go)return
  const boxes=[...go.closest('.palConfirm').querySelectorAll('.palOk')],left=boxes.filter(x=>!x.checked).length
  go.disabled=left>0||!boxes.length
  if(hint)hint.textContent=left?'还差 '+left+' 项。':'已全部勾选。'
 }
 document.addEventListener('change',e=>{
  if(e.target.classList.contains('palOk'))syncConfirm()
  if(e.target.closest('.palCard')){rankNow().then(()=>{const box=document.querySelector('.palCard')?.nextElementSibling;if(box&&screen==='palAsk'){const html=candidates();if(html){const t=document.createElement('div');t.innerHTML=html;if(box.querySelector('h3')?.textContent.startsWith('豚豚会先问')||box.classList.contains('gold'))box.replaceWith(t.firstElementChild);else box.before(t.firstElementChild)}}})}
 })
 window.addEventListener('submit',async e=>{
  const f=e.target;if(f.dataset?.pal!=='prefs')return
  e.preventDefault();e.stopImmediatePropagation()
  const fd=new FormData(f),err=f.querySelector('.error'),go=f.querySelector('button[type=submit]')
  err.textContent='';go.disabled=true
  try{
   const slots=[0,1,2].map(i=>({start:fd.get('s'+i),end:fd.get('e'+i)})).filter(x=>x.start&&x.end)
   const num=x=>fd.getAll(x).map(Number)
   const prefs={take:{cats:fd.getAll('cats'),min:Math.round(+fd.get('min')||0),radius:+fd.get('radius'),slots,daily:+fd.get('daily'),block:num('block'),known:fd.has('known'),pause:fd.has('pause'),spot:fd.get('spot')},
    send:{only:num('only'),credit:+fd.get('credit'),same:fd.has('same')},gender:fd.get('gender'),persona:S.data.prefs.persona,taste:{no:fd.getAll('no'),like:fd.getAll('like')}}
   if(!prefs.take.cats.length&&!prefs.take.pause)throw Error('至少选一类单，或者勾“暂停接单”')
   S.data=await api('pal',{do:'prefs',prefs});toast('偏好已保存');setPage('pal')
  }catch(x){err.textContent=x.message}finally{if(go.isConnected)go.disabled=false}
 },true)
 // ---- 挂到统合骨架 ----
 const who=['account','scan']
 function dressPage(){
  if(!ok())return head('豚豚衣橱','me')+empty('请先登录','')
  if(!S.data){
   if(!S.busy&&!S.err)load(true)
   return head('豚豚衣橱','me')+'<div class="card">'+(S.err?pb('重新加载','reloadDress','btn'):'正在打开…')+'</div>'
  }
  return PalWear.page(S.data.prefs,currentOwner,{
   initial:!S.data.prefs.named&&S.dressFrom?{name:S.nameDraft?.trim()||'豚豚',persona:S.pick||S.data.prefs.persona,style:S.styleDraft||''}:null,
   firstTab:S.dressFrom?'persona':'set',
   back:()=>{const dest=S.dressFrom||'me';S.dressFrom=null;setPage(dest)},
   save:async(name,outfit,persona,style,voice)=>{
    const start=revision
    const saved=await api('pal',{do:'dress',name,outfit,persona,style,voice})
    if(start!==revision)throw Error('账号已切换')
    clearSetup();revision++;S.busy=false;S.data=saved;S.at=Date.now();S.diaryAt=0
    Buddy.sync()
   }
  })
 }
 Shell.page('palDress',{hash:'#palDress',tab:'me',bar:false,who,render:dressPage})
 Shell.menu('我的豚豚',{label:'豚豚衣橱',key:'go:palDress',icon:'user',desc:()=>(S.data?.prefs?.name||'取名和装扮'),who})
 Shell.page('pal',{hash:'#pal',tab:'me',bar:true,who,render:hub})
 Shell.page('palAsk',{hash:'#palAsk',tab:'send',bar:true,who,render:askPage})
 Shell.page('palInbox',{hash:'#palInbox',tab:'take',bar:true,who,render:inboxPage})
 Shell.page('palPrefs',{hash:'#palPrefs',tab:'me',bar:true,who,render:prefsPage})
 Shell.page('diary',{hash:'#diary',tab:'me',bar:true,who,render:diaryPage})
 const count=()=>S.data?.inbox?.length?S.data.inbox.length+' 条待回':''
 Shell.menu('我的豚豚',{label:'让豚豚找人',key:'go:palAsk',icon:'send',desc:'先问 3 位',who})
 Shell.menu('我的豚豚',{label:'豚豚来问',key:'go:palInbox',icon:'bell',desc:count,who})
 Shell.menu('我的豚豚',{label:'主人偏好',key:'go:palPrefs',icon:'pen',desc:()=>S.data?.prefs?.take?.pause?'已暂停接单':'接单派单规矩',who})
 Shell.menu('我的豚豚',{label:'性格',key:'go:pal',icon:'user',desc:()=>S.data?.personaName||'元气',who})
 Shell.menu('我的豚豚',{label:'豚豚日记',key:'go:diary',icon:'book',desc:'按订单写',who})
 Shell.provide('talk',o=>{
  const k=S.data?.talks?.[o.id]
  if(!k)return ''
  const short=k.talk.length>6
  const w=k.swap,live=k.ostate==='taken'
  const tools=live&&k.runner&&w?.state!=='ask'?'<div class="palRow palSwapBar"><span class="sub">店里临时有变？</span>'+pb('卖完了','swap:soldout@'+k.id,'outline mini')+pb('没有这个','swap:missing@'+k.id,'outline mini')+'</div>':
   live&&k.mine&&w?.state==='ask'?'<div class="palSwapAsk"><p><span class="palAct a-ask">先问你</span>「'+esc(w.old)+'」没有了，换成'+esc(w.site)+'的「'+esc(w.next)+'」吗？要多走 '+w.m+' 米，积分不变。</p><div class="two">'+pb('不换','swapAnswer:no@'+k.id+'@'+encodeURIComponent(w.next),'outline')+pb('换','swapAnswer:yes@'+k.id+'@'+encodeURIComponent(w.next),'btn')+'</div></div>':''
  return '<div class="card palTalkCard"><h3>豚豚商量记录</h3><small>'+k.talk.length+' 条 · 价钱、时间、见面都经主人点过</small>'+tools+(short?talkList(k.talk.slice(-4))+'<details><summary class="link">看全部 '+k.talk.length+' 条</summary>'+talkList(k.talk)+'</details>':talkList(k.talk))+'</div>'
 })
 // 换一样之后，订单卡片和详情顶上加一行“已换成 X”，派单人和送单人看到的一样（订单原记录、账本不改）
 Shell.provide('item',o=>{
  const w=S.data?.swapped?.[o.id]
  return w?'<small class="palSwapped" title="原来是「'+esc(w.old)+'」">已换成 '+esc(w.next)+'</small>':''
 })
 Shell.provide('candidates',async draft=>{
  const c={item:draft.item||draft.title||'',cat:draft.cat||'其他',from:draft.from||draft.pick,to:draft.to||draft.dest,time:draft.time,fee:String(draft.fee??draft.value??'')}
  const r=await api('pal',{do:'rank',card:c})
  return r.list.slice(0,Shell.rounds.size).map(x=>({b:x.agent,name:x.name,why:x.why}))
 })
 // 派单页顶上的入口（统合骨架的 unifiedPage 调用）。
 // 2026-12-19 本人反馈 H1219-07“豚豚找人做的不够明显”：整条橙色大卡，右边白色「去找人」按钮，在问时写「看进度」。
 function entry(){
  if(!canAsk())return ''
  const k=S.data?.own
  const live=k&&k.state==='asking'
  return '<button type="button" class="palEntry'+(live?' live':'')+'" data-p="go:palAsk">'+'<span class="palEntryFace">'+tunyaMascot()+'</span>'+'<span class="grow"><b>'+(live?'豚豚在帮你问':'让豚豚帮我找人')+'</b><small>'+(live?esc(k.item)+' · 第 '+k.round+' 轮':'说一句话，先问最合适的 3 位')+'</small></span>'+'<span class="palEntryGo">'+(live?'看进度':'去找人')+ic('right',15)+'</span></button>'
 }
 setInterval(()=>load(),3000)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)load(true)})
 return {bind,load,parse,entry,state:S,bell,menu,pickDish}
})();
