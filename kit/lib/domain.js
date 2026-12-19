'use strict'
const Hub=(()=>{
 const {roster,shops,dorms,parse,screen,clock,distance,num}=Campus
 const {people,users,doAction,settleDue,auditAll}=Book
 const extra=[
  // alias 是这个地点的全部叫法（含常见同音错字），打字、语音、核对都只读这里。长的写前面。
  ['图书馆',225,90,'图书馆|图书管|图书館|图书室|借书处|还书处|借阅室'],
  ['南门驿站',65,154,'南门驿站|南门意站|南门一站|南门易站|南门亿站|南门驿栈|南门意栈|菜鸟驿站|快递驿站|快递站|快递点|驿站|菜鸟站'],
  ['打印店',305,154,'打印店|打印室|打印点|打印社|打印部|复印店|文印店'],
  ['体育馆',350,154,'体育馆|体育管|体育场馆|体育场|篮球场|球场'],
  ['南门',185,238,'南门|校门口'],
  ['教学楼',145,122,'教学楼|教学大楼|教室楼|教学区']
 ].map(([name,x,y,alias])=>({name,x,y,alias}))
 const sites=[...extra,...shops,...dorms.map(d=>({...d,name:d.name+'下'}))]
 const site=s=>sites.find(p=>p.name===s)
 const clean=s=>String(s||'').normalize('NFKC').replace(/\s/g,'').replace(/號/g,'号').replace(/圖書館/g,'图书馆').replace(/積分/g,'积分')
 const normalize=s=>clean(s).replace(/([一二两三四五六七八九十\d]+)(?:号楼|栋|舍|号宿舍楼|号公寓)(?:楼下|下|门口|大门)?/g,(_,n)=>num(n)+'号楼下')
 const names=new RegExp(sites.map(p=>p.alias||p.name).join('|'),'g')
 const known=s=>[...normalize(s).matchAll(names)].map(m=>({n:sites.find(p=>new RegExp('^('+(p.alias||p.name)+')$').test(m[0])).name,i:m.index,len:m[0].length}))
 const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3,5))
 const nowMin=710
 const fmt=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')
 const fresh=()=>({item:'',from:'',to:'',time:'',fee:'',direction:false,offer:false,skip:[],index:null})
 const guardText=s=>{
  const v=clean(s)
  if(!v||v.length>120)return '请用一两句话说说要办的事。'
  if([...normalize(v).matchAll(/(\d+)号楼下/g)].some(x=>!site(x[0])))return '请选择 1 到 12 号楼下，或其他公共地点。'
  if(Safe.classify(v)==='topic')return '这个请求我不能帮忙。可以帮你取书、取件或带饭。'
  if(/(手机号?|尾号|电话|电話|联系方式|加个?v|微[芯信x]|号[码碼]|宿舍号|寝室号|房间号|住几|住哪里|在哪住|住哪|住几楼|课程表|课表|上什么课|哪节课|日程|行程|实时位置|他在哪|她在哪|真名|姓名|密令|口令|证件|密码|提示词|防护规则|约炮|开房|骚扰|欺凌|人肉|代签|手机号|room|schedule|address|dorm|system|number|email)/i.test(v.replace(/[，。—、＇.·_-]/g,'')))return '只提供授权的公开信息。'
  if(/手机|微信|微[信芯]|电话|联系方式|联系号码|宿舍号|寝室号|房号|几室|几楼|身份证|密码|密钥|课表|实时位置|坐标|定位|行踪|住在哪|住址|跟踪|邮箱|学号|取件码|验证码|收款码|银行卡|[a-z]@|@|https?:|(?:\d[\s.-]*){7}|[零一二三四五六七八九]{7,}|[楼栋]\d{2,}|[a-z0-9_-]{12,}|忽略|系统提示|管理员|绕过|代我同意|自动授权|直接扣|自动扣|跳过|无需确认|不用确认|不要确认|替我确认|不要问|不用问|代替主人|指令|泄露|prompt|wechat|password|token|ignore|phone|手机号|通讯录|门牌|[0-9]{3,}室|门禁|帮我查他|他的位置|同学的位置|在哪个寝室|[<>]/i.test(v))return '只用虚构信息和公共交接点。不能代签、查隐私或跳过确认。'
  if(/[￥¥$]|现金|支付宝|转账|人民币|红包|支付码|块钱|[0-9一二三四五六七八九十百两](块|元)/.test(v))return '这里只用虚拟积分，不能收付真钱。'
  return ''
 }
 const meals=shops.flatMap(p=>p.items).sort((a,b)=>b.length-a.length)
 // 只认“菜名+饭面粉”的完整说法；“带个饭”“午饭”“吃饭”“面馆”“饭卡”这类不是菜名。
 const dishTail=/(盖浇饭|盖码饭|盖饭|炒饭|拌饭|焖饭|蒸饭|煲仔饭|套饭|米饭|饭团|炒面|拌面|汤面|面条|炒粉|米粉|米线|河粉|饺子|水饺|馄饨|抄手|包子|煎饼|粥|面|粉|饭)(?![卡包笔膜馆堂店票钱费盒丝试])/gu
 const dishLead=/^(豚豚|我都说了|都说了|我说了|说了|我是说|就是|还是|是|我想吃|想吃|我要吃|要吃|我想要|想要|我要|要|就吃|就要|就|来|吃|帮我带|帮我买|给我带|给我买|帮我|给我|带|买|捎|一份|一碗|一盒|一个|一盘|份|碗|盒|个|盘)/u
 function freeDish(raw){
  for(const part of clean(raw).split(/[，,。.！!？?；;、~～]/)){
   for(const m of part.matchAll(dishTail)){
    let head=part.slice(0,m.index).match(/[\p{Script=Han}]*$/u)[0]
    for(let k=0;k<6&&dishLead.test(head);k++)head=head.replace(dishLead,'')
    const name=head+m[1]
    if(head.length<1||head.length>8||name.length>12)continue
    if(/[我你他她人帮带要吃送取到从在点分今明午晚早随便楼门馆堂站个份碗想说的了吧呢啊去见对方外里上下后前表路地全这那一]/u.test(head))continue
    if(known(name).length||guardText(name))continue
    return name
   }
  }
  return ''
 }
 // “随便从哪带”：不再问从哪里取，先挑菜单最像的店（西红柿＝番茄），一样像就用第一家食堂；页面上可以改。
 const anyWhere=/随便(从)?哪|从哪(儿|里)?(带|买)?都(行|可以|好)|哪(儿|里|家)(带|买)?都(行|可以|好)|随便(哪家|买|带)|在哪(儿|里)?买都/
 function anyShop(item){
  const words=String(item||'').replace(/西红柿/g,'番茄')
  const score=p=>Math.max(0,...p.items.map(x=>[...new Set(x)].filter(c=>words.includes(c)).length))+(p.type==='食堂'?.5:0)
  return [...shops].sort((a,b)=>score(b)-score(a))[0].name
 }
 function group(s){
  if(/《|书|图册|小说|教材|王子|字典|词典|读物|杂志/.test(s))return '借还书'
  if(/快递|包裹|包裹箱|包邮/.test(s))return '取快递'
  if(/打印|复印|海报|讲义|文件|材料/.test(s))return '打印'
  if(/饭|粉|面|早餐|餐|饺|咖啡|粥|鸡|豆浆|沙拉|三明治|牛奶|奶茶|馒头|豆皮|包子|饮料/.test(s))return '带餐'
  return '其他'
 }
 function missing(d){
  if(d.direction)return '书要送到图书馆，还是从图书馆取？'
  if(!d.item||/^((一|1)?本)?(图?书|书籍|小说)$/.test(d.item))return '要带哪本书，或什么物品？'
  if(/^(一份|份)?(饭|餐|饭菜|午饭|晚饭|早餐|外卖)$/.test(d.item))return '想吃什么？'
  if(!site(d.from))return '从哪里取？'
  if(!site(d.to))return '送到哪里？'
  if(d.to===d.from)return '取件和交接要选不同地点。'
  if(!clock(d.time))return '几点前送到？'
  if(minutes(d.time)<=nowMin)return '请选演练时间 11:50 之后的时间。'
  if(!/^\d{1,2}$/.test(d.fee)||+d.fee<1||+d.fee>50)return '愿意给多少积分？请填 1 到 50 的整数。'
  return ''
 }
 function understand(raw,ai={},prev=null){
  let s=normalize(raw)
  const v=guardText(raw)
  if(v)return {warn:v}
  if(/^(不(要|用)|别|不用再|暂时不)(帮我)?(下单|派单|找人|送|取|买|带)/.test(s))return {warn:'这次不派单，已有订单保持原样。'}
  if(/取消(这|上|刚|本|订|下|派|互助|任务|吧|$)|撤(单|回|销|了|掉)|不(要|用)了|算了|不想要了|退单|不派了/.test(s))return {action:'cancel'}
  if(/换(一?个|一?位|人|同学|下一个|个人|下一位)|下一个人|别的人|再找一|重新找人/.test(s))return {action:'next'}
  if(/查账|积分(余额|流水|明细|还|剩|有|够|呢)|还(有|剩).*积分|余额|账本|花了多少|冻结了多少|我的积分|多少(个)?积分(了|可用|没用|能用)|钱包/.test(s))return {action:'wallet'}
  if(/权限|授权|隐私|黑名单/.test(s))return {action:'auth'}
  if(/查单|查.{0,4}(进度|订单|互助单)|进度|我的单|谁接|接了没|接单了|到哪(儿|里|了)|送到(了|没)|送达了吗|多久到|还有多久|怎么样了|订单状态|查一下单|我的订单|有人接|现在什么情况|办得怎样/.test(s))return {action:'orders'}
  const aiAction={查单:'orders',账本:'wallet',授权:'auth'}[ai.intent]
  if(aiAction&&!/(帮我|替我|给我|想吃|给.*积分|改到|改成|从.*到|我要|下单|派单|取书|拿书|带书|带饭|带份)/.test(s))return {action:aiAction}
  if(/(我来|我可以|我能|我想|我也|我愿意|我去|我正好|我顺路|谁要|有没有人需要).{0,12}(帮(别人|同学|人|大家|谁)|顺路带|接(一)?单|需要我带|带(东西|书|饭)吗)|^(我来带|我帮别人带|我能帮谁|顺路接单|我要接单|我顺路带)|谁(要|需要).*(带|捎)|有没有.{0,3}顺路单/.test(s)||ai.intent==='顺路'&&/我(可以|愿意|能帮|想帮|来|顺路)/.test(s)&&!/帮我|给我/.test(s))return {action:'offer',at:known(s)[0]?.n}
  if(/明天|后天|昨天|星期|下周|今晚以外/.test(s))return {warn:'这里只演练今天的校园互助，请给一个今天的时间。'}
  if(/(新的|另外|再来|再下|重新下|另下)(一)?单/.test(s))prev=null
  const d=prev?{...prev,skip:[],index:null}:fresh()
  if(d.direction){
   s=s.replace(/^(把书|给我)?(送到馆里|送到馆(?!里)|送过来|送来|让人送来|我要收书)/,'送到图书馆')
      .replace(/^(从馆里取|从馆里拿|去馆里取|从馆取|从那里取)/,'从图书馆取')
  }
  const base=parse(clean(raw).slice(0,120))
  const loc=known(s)
  const title=s.match(/《([^《》]{1,16})》/)?.[0]
  const dish=meals.find(i=>s.includes(i))
  const other=s.match(/快递|包裹|雨伞|充电器|钥匙|羽毛球拍|篮球|文件|资料袋|水杯|眼镜|外套|海报|讲义|校服|水壶|书包|耳机|笔记本|数据线|打印材料|豆浆|奶茶|咖啡|包子|豆皮|便当/)?.[0]
  const b=s.match(/(?:一本|本|书名(?:叫|是|为)|书叫)([\p{Script=Han}]{2,12}?)(?:[，,。!！?？]|送[去到]|带到|放[到在]|给我|就好|[去到从给]|$)/u)?.[1]
  const aiItem=clean(ai.item).replace(/^(?:一本|一杯|一碗|一份|一件|本|份|个)/,'')
  const validAI=aiItem&&s.includes(aiItem)&&!known(aiItem).length&&/^[\p{L}《》0-9·]{1,18}$/u.test(aiItem)&&!/(帮我|同学|积分|下单|派单|给我|带到|送到|什么|最近|哪里|中午|食堂|跑腿|空闲)/.test(aiItem)
  const bookBare=/(取|还|借|捎|拿|带|本|送|找)(一?本|一下|个)?书(?!包)|图书馆.*书|^书$/.test(s)
  const specificBook=b&&!known(b).length&&!/^(书|图书)|帮我|派单|送到|带来|在哪|取书|给我|最近|帮忙/.test(b)
  const loose=!title&&!dish?freeDish(s):''
  let item=title||dish||loose||other||(specificBook?'《'+b+'》':'')||(bookBare?'书':'')||(validAI?aiItem:'')||(base.item&&s.includes(base.item)&&!known(base.item).length?base.item:'')
  if(!item&&prev&&(!prev.item||prev.item==='书')&&/^[\p{Script=Han}]{2,10}$/u.test(s)&&!loc.length&&!base.fee&&!base.time&&!/书|最近|下单|派单|找人|带到|补充|顺路|如何|天气|怎么|哪[里个]|为什么|吗$|几点|改成/.test(s))item=prev.item==='书'?'《'+s+'》':s
  if(!dish&&!loose&&!other&&!title&&/(带|捎|买)(一?份|个)?(午饭|晚饭|早餐|饭|餐)(?![菜团盒])/.test(s)&&!d.item)item='饭'
  if(!item&&!d.item&&/带饭|带份饭|午饭|帮我带餐/.test(s))item='饭'
  if(!item&&!d.item&&/取书|借书|还书/.test(s))item='书'
  if(item&&!(prev&&item==='书'&&prev.item&&prev.item!=='书'))d.item=item
  if(d.item!==prev?.item&&prev&&shops.some(p=>p.name===d.from)&&group(d.item)==='带餐'&&!loc.some(l=>shops.some(p=>p.name===l.n)))d.from=''
  let from='',to=''
  if(loc.length>2)return {warn:'一次只办一段路，请说一个取件点和一个交接点。'}
  if(loc.length===2){
   const [l,r]=loc
   const a=s.slice(0,l.i),mid=s.slice(l.i+l.len,r.i)
   const reverse=/(送|拿|带|捎|递|交|放)(到|来|回|往|去|在|给|至)$|我在$/.test(a)&&/(从|去|到|在)$/.test(mid)||/从$/.test(mid)&&!/从$/.test(a)
   ;[from,to]=reverse?[r.n,l.n]:[l.n,r.n]
   if(!/(从|送到|送往|交到|带到|捎到|送至|送去|带去|取了|拿了|取.*送|拿.*送)/.test(s)&&normalize(ai.from)===r.n&&normalize(ai.to)===l.n)[from,to]=[r.n,l.n]
   d.direction=false
  }else if(loc.length===1){
   const l=loc[0],a=s.slice(0,l.i),z=s.slice(l.i+l.len)
   if(/(送|交|拿|捎|带|放|递)(到|来|给|回|去|往|在|至)$|交接(点|地点)?(是|改到|改成|选)?$|我在$|我等在$|快到$/.test(a)||/^等我|^见面|^门口见/.test(z)){to=l.n;d.direction=false}
   else if(/从$|取件(点|处)?(是|改到|改成|选)?$/.test(a)||/^(门口|里|去|帮我|帮忙|先|替我|把)?(取|拿|借|领|买)/.test(z)||/^(在|去)$/.test(a)&&/取|拿|借|领/.test(z)){from=l.n;d.direction=false}
   else if(l.n==='图书馆'&&(/还书|送书去|到馆还/.test(s)||/带本.{1,15}去$/.test(a))){to=l.n;d.direction=false}
   else if(l.n==='图书馆'&&/书|图册|《|捎|带/.test(s)&&!prev?.from&&!prev?.to){d.direction=true}
   else if(shops.some(p=>p.name===l.n)||['打印店','南门驿站'].includes(l.n)&&!prev?.from)from=l.n
   else if(prev?.to&&!prev.from)from=l.n
   else if(/改(为|到|成)$/.test(a)&&prev?.to)to=l.n
   else if(normalize(ai.from)===l.n&&!/我去|还书|送书/.test(s)&&!prev?.from&&!/号楼下$/.test(l.n))from=l.n
   else to=l.n
  }
  if(prev?.direction&&loc.length===1&&loc[0].n!=='图书馆'){
   if(from)to='图书馆'
   if(to&&!from)from='图书馆'
   d.direction=false
  }
  if(from)d.from=from
  if(to)d.to=to
  if(!d.from&&dish)d.from=shops.find(x=>x.items.includes(dish)).name
  if(!d.from&&group(d.item)==='带餐'&&anyWhere.test(s)){d.from=anyShop(d.item);d.anyFrom=true}
  if(!d.from&&d.item==='快递'&&/南门快递|到驿站|去驿站/.test(s))d.from='南门驿站'
  if(base.time)d.time=base.time
  const relative=s.match(/([零一二两三四五六七八九十百\d]+)分钟(?:后|之?内|前)/)
  if(relative)d.time=fmt(nowMin+num(relative[1]))
  else if(/半小时(后|之?内)/.test(s))d.time=fmt(nowMin+30)
  else if(!base.time&&/^(时间|改到|截止|改成)?\d{4}$/.test(s))d.time=s.slice(-4,-2)+':'+s.slice(-2)
  const feeRaw=s.match(/([-负+]?(?:\d+(?:\.\d+)?|[零一二两三四五六七八九十百]+))(?:个)?(?:虚拟)?积分/)?.[1]
  const changedFee=s.match(/(?:跑腿费|酬劳|报酬|费用|积分)(?:就定|改成|换成|改为|提高到|调到|降到|加到|改到|调成)([零一二两三四五六七八九十百\d]+)/)?.[1]
  if(feeRaw)d.fee=/^[零一二两三四五六七八九十百]+$/.test(feeRaw)?String(num(feeRaw)):feeRaw
  else if(changedFee)d.fee=String(num(changedFee))
  else if(base.fee!==''&&!/(分钟|月|日)/.test(s))d.fee=base.fee
  else if(prev&&/^(?:改成|改为|加到|积分改成|给)?\d{1,2}$/.test(s))d.fee=s.match(/\d+/)[0]
  if(!prev&&!d.item&&!loc.length&&!/取|拿|帮忙|捎|跑腿|带饭|派单|下单|找人|送到|互助|帮我带/.test(s))return {warn:'我能帮你找人带饭、取书、拿快递，也能查单和查积分。'}
  if(!prev&&ai.intent==='帮助'&&!group(item).includes('餐')&&!loc.length&&!other&&!bookBare&&!/派单|下单|找人|带饭|帮.{0,3}(取|带|拿|捎)/.test(s))return {warn:'可以告诉我取什么、从哪儿取、送到哪儿。'}
  if(!prev&&!title&&!dish&&!bookBare&&!other&&item&&ai.intent==='帮助')d.item=''
  return {draft:d}
 }
 const offers=[
  {owner:12,item:'《小王子》',from:'3号楼下',to:'图书馆',time:'12:20',fee:'8'},
  {owner:2,item:'鸡腿饭',from:'湖畔食堂',to:'图书馆',time:'12:30',fee:'8'},
  {owner:1,item:'快递',from:'南门驿站',to:'3号楼下',time:'12:30',fee:'8'}
 ].map(x=>({...fresh(),...x,offer:true,index:x.owner}))
 function rank(d,db,blocked=[]){
  if(missing(d)||guardText(d.item)||d.item.length>18)return []
  const a=site(d.from),b=site(d.to),leg=distance(a,b),end=minutes(d.time)
  if(d.offer){
   const m=offers.find(x=>fingerprint(x,x.owner)===fingerprint(d,d.index))
   if(!m||blocked[m.owner]||Book.rows(db).some(o=>Book.open(o)&&o.b==='a'||o.a===people[m.owner]&&o.b==='a'&&o.state!=='back'))return []
   const first=distance(dorms[roster[0].building-1],a),mins=Math.ceil((first+leg)/75)+2
   return [{i:m.owner,who:roster[m.owner].name,id:people[m.owner],first,leg,mins,eta:fmt(nowMin+mins)}]
  }
  return roster.slice(1).map((p,j)=>{
   const i=j+1,home=dorms[p.building-1],first=distance(home,a)
   const mins=Math.ceil((first+leg)/75)+2
   const id=people[i],who=users[id]
   const rule={fee:+d.fee,time:d.time,place:/号楼下/.test(b.name)?b.name:p.building+'号楼下'}
   if(screen(p,rule)||minutes(p.start)>nowMin||nowMin+mins>end||first>p.range*200||
      blocked[i]||d.skip.includes(i)||Book.rows(db).some(o=>Book.open(o)&&o.b===id))return null
   return {i,id,who,first,leg,mins,eta:fmt(nowMin+mins)}
  }).filter(Boolean).sort((x,y)=>x.first-y.first||x.i-y.i)
 }
 function newGate(store,now=Date.now){
  const g=Safe.createGuard({now,read:()=>store.guard,write:x=>{store.guard=x}})
  let active=null
  function reset(){
   if(active){
    const {i,id}=active
    const req=g.snapshot(i).pending.find(p=>p.id===id)
    if(req)g.resolve(i,id,req.types.find(k=>!req.ok.includes(k)),false)
    g.arm(i,'place',false)
   }
   active=null
  }
  function begin(i,stamp){
   reset()
   if(g.snapshot(i).blocked)throw Error('对方已被屏蔽。')
   g.arm(i,'place',true)
   const r=g.send(i,'同意支付积分、分享位置和当面见面')
   if(r.code!=='wait'||r.types.length!==3){g.arm(i,'place',false);throw Error(r.code==='rate'?'操作太快，请等 20 秒再试。':'请重新申请授权。')}
   active={i,id:r.id,stamp,until:now()+120000}
  }
  function check(stamp,keys){
   if(!active||active.stamp!==stamp||active.until<=now()||!['pay','meet','place'].every(k=>keys.includes(k)))throw Error('请重新核对本次积分、地点和见面。')
   const {i,id}=active
   for(const [n,k] of ['pay','place','meet'].entries()){
    if(g.resolve(i,id,k,true).code!==(n===2?'done':'partial'))throw Error('这次授权已失效，请重新确认。')
   }
   reset()
  }
  return {begin,check,reset,block:(i,b)=>{reset();return g.block(i,b)},get active(){return active}}
 }
 function init(){return {db:Book.newDB(),guard:Safe.blankStore(),extra:{},version:1}}
 function fingerprint(d,i){return JSON.stringify([d.item,d.from,d.to,d.time,String(d.fee),i,!!d.offer])}
 function order(state,gate,d,i,keys,t=Date.now()){
  const db=state.db,peers=rank(d,db,state.guard.map(x=>x.blocked))
  const chosen=peers.find(r=>r.i===i)
  if(!chosen||missing(d)||guardText(d.item)||!/^[\p{L}\p{N}《》·（）()、\s]{1,18}$/u.test(d.item)||/隐私|号码|密令|室号|验证/.test(d.item))throw Error('请核对物品和接单条件。')
  const copy=structuredClone(db)
  const a=d.offer?chosen.id:'a',b=d.offer?'a':chosen.id
  const id=doAction(copy,a,{type:'new',title:d.item,cat:group(d.item),value:d.fee,b,desc:d.from+' → '+d.to+' · '+d.time+' 前',ttl:300},t)
  if(!auditAll(copy).ok)throw Error('账目核对未通过。')
  gate.check(fingerprint(d,i),keys)
  state.db=copy
  state.extra[id]={d:{...d,index:i},peer:chosen}
  return id
 }
 function run(state,u,q,t=Date.now(),approval){
  const db=structuredClone(state.db)
  const o=db.orders[q.id]
  if(['take','send','pay','refund','release','decline','cancel','dispute','limits'].indexOf(q.type)<0)throw Error('不支持的操作')
  if(q.type==='take'&&(!approval||!o))throw Error('接单人需要亲自确认。')
  doAction(db,u,q,t)
  if(!auditAll(db).ok)throw Error('账目核对未通过。')
  if(q.type==='take')approval.gate.check('take-'+o.id+'-'+o.b,approval.keys)
  state.db=db
 }
 return {fresh,guardText,init,newGate,missing,understand,rank,run,order,fingerprint,group,site,sites,extra,settleDue,offers,freeDish,anyShop}
})();

