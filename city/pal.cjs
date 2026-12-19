'use strict'
// 第五线：主人偏好、15 号找人排序、11 号豚豚商量、16 号豚豚日记的服务器部分。
// 商量阶段不动积分；只有派单主人点「确认派单」或「发到大厅」时，才经 campus.cjs 原写法冻结。
// 消息格式见 docs/协议/豚豚消息格式.md。性别只存这里，任何接口都不返回别人的性别。
const fs=require('node:fs'),path=require('node:path'),{randomBytes}=require('node:crypto'),{DatabaseSync}=require('node:sqlite')
// 服务器上 /opt/saig13 是平铺的，信用算法和本文件放在一起；本机开发时在 ../kit/。
const {inspect,score}=(()=>{try{return require('./credit.cjs')}catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e;return require('../kit/credit.cjs')}})()
const places=new Map(require('./campus-sites.json').map(p=>[p.name,p]))
const {codebook}=require('./pal-voice.cjs')
// 豚豚说话的模型：主人 ChatGPT 额度里的 gpt-6.3-astra（总管写的 astra.cjs，主人电脑上的连接器来取活）。
// 本机还没有 astra.cjs 时用一个“电脑不在线”的替身：不调模型，set(fn) 给检查用。
const astra=(()=>{try{return require('./astra.cjs')}catch(e){if(e.code!=='MODULE_NOT_FOUND'||!/astra\.cjs/.test(e.message))throw e
 let fn=null;return {online:()=>!!fn,ask:j=>fn?Promise.resolve().then(()=>fn(j)).catch(()=>null):Promise.resolve(null),set:f=>{fn=f||null}}}})()
const topics=['取快递','带餐','借还书','打印','其他']
// 主人先「选这位」以后，等这位回话最多 10 分钟（CHOSEN_IDLE）；他点「愿意接」就直接派单（D-039）。
const ROUND=3,YES=600000,CHOSEN_IDLE=600000,ONLINE=600000
// 被问的同学 3 分钟不回，豚豚自动去问下一位（本机检查可用 PAL_IDLE_MS 缩短，正式服务不认）。
const IDLE=process.env.NODE_ENV!=='production'&&Number(process.env.PAL_IDLE_MS)>0?Number(process.env.PAL_IDLE_MS):180000
// 接单人的豚豚想多要分必须带真实理由，最多加 2 分；派单人的豚豚不砍价，理由转给主人，主人点头才算。
// 没有天气数据，所以不会用“下雨”当理由。
const BUMP=200,BUMPS={far:'路远',heavy:'东西重',late:'太晚',rush:'赶时间',min:'主人定的最低积分'}
const HEAVY=/重|箱|桶|大件|行李|搬|一摞|整袋|大米|饮用水/
// 约地点只用公开地点：楼下、食堂门口、驿站这些（校园地点表里的名字），不说宿舍号
const spotName=p=>/楼下$|门$|门口$/.test(p)?p:p+'门口'
const dist=(a,b)=>a&&b?2*(Math.abs(a.x-b.x)+Math.abs(a.y-b.y)):null
const bj=t=>new Date(t+28800000).toISOString()
const hm=t=>bj(t).slice(11,16),day=t=>bj(t).slice(0,10)
const mins=v=>+v.slice(0,2)*60+ +v.slice(3,5)
const tm=x=>typeof x==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(x)
const inSlot=(s,v)=>s.start===s.end||(s.start<s.end?v>=s.start&&v<s.end:v>=s.start||v<s.end)
const free=(slots,v)=>!slots.length||slots.some(s=>inSlot(s,v))
const fee=n=>{const v=Math.round(n)/100;return Number.isInteger(v)?String(v):v.toFixed(2).replace(/0$/,'')}
function deadline(v,t){const x=Date.parse(day(t)+'T'+v+':00+08:00');return x<=t?x+86400000:x}
const blankPrefs=()=>({take:{cats:[...topics],min:0,radius:0,slots:[],daily:0,block:[],known:false,pause:false,spot:''},send:{only:[],credit:0,same:false},gender:'',persona:'yuan',voice:'auto',name:'',style:'',named:false,taste:{no:[],like:[]}})
// 口味和忌口：只给主人自己的豚豚推荐菜用，不给别人看（键和 canteen.cjs 的 AVOID、LIKE 一致）。
const TASTE_NO=['nospicy','veg','noscallion','nocoriander','nopork','noseafood'],TASTE_LIKE=['清淡','辣','面','饭','汤','甜']
const personas={yuan:'元气',wen:'稳重',meng:'软萌'}
const SELF='self',SELF_NAME='自己写的'
const guess=t=>/[！!]|活泼|热情|元气|兴奋|话多|开朗|冲/.test(t)?'yuan':/可爱|软|萌|撒娇|～|~|嘿嘿|温柔|害羞/.test(t)?'meng':'wen'
const BAD=/傻[逼比屄]|[操草肏]你|他妈|妈的|尼玛|去死|弄死|杀了|贱人|婊|滚蛋|色情|约炮|裸|赌博|毒品|自杀|政治|台独|法轮|习近平|共产党/
const standardTone=k=>typeof k==='string'&&Object.hasOwn(personas,k)
const publicTone=p=>p.persona===SELF?(/精明|机灵|算账|算盘|聪明|砍价|狡黠|俏皮/.test(p.style)?'qiao':guess(p.style||'')):standardTone(p.persona)?p.persona:'yuan'
// 离取件点远不远：交给模型、说给别家听都只用这个大概说法，不给地点和准确米数（12 号：透露位置要主人每次同意）
const band=m=>m==null?'远近不清楚':m<=150?'很近':m<=400?'不远':m<=800?'有点远':'挺远'
const voices=new Set(['auto','spark','calm','sweet','bright'])
const publicVoice=p=>voices.has(p.voice)&&p.voice!=='auto'?p.voice:({yuan:'spark',wen:'calm',meng:'sweet',qiao:'bright'})[publicTone(p)]
const reasons={drop:'主人临时来不了',idle:'主人一直没回',pause:'主人暂停接单了',block:'主人这次不方便',cat:'主人不接这类单',daily:'主人今天接够啦',known:'主人只接熟人的单',time:'这个时间主人没空',far:'主人离得有点远',late:'时间上赶不及',fee:'积分和主人的设定差得有点多',busy:'主人手上还有单没送完',owner:'主人这会儿没空',gone:'主人没来得及回',pal:'对方豚豚替主人婉拒了'}
// 三种性格的说话方式，每种情况好几种说法，按任务号和第几条轮着用，同一句别老重复。
// 规矩：元气每句都带“！”；软萌每句都带“～/啦/嘿嘿/呜”之一；稳重不用“！～嘿嘿”。
// 数字、地点、时间、昵称全由程序填（d.xxx），说法里不自己编数字。
const lines={
 offer:{
  yuan:[d=>`嗨！我是${d.a}家的豚豚！想请${d.b}帮个忙：${d.item}，${d.from}取，${d.by}前送到${d.to}，${d.n} 积分，冲不冲？`,
   d=>`${d.b}在吗！${d.a}想要${d.item}，从${d.from}送到${d.to}，${d.by}前就行，给 ${d.n} 积分！`,
   d=>`叮咚！${d.a}家的豚豚来敲门啦！${d.item}，${d.from}→${d.to}，${d.by}前，${d.n} 积分，一起冲呀！`],
  wen:[d=>`你好，我是${d.a}家的豚豚。${d.a}需要：${d.item}，${d.from}取，${d.by}前送到${d.to}，跑腿费 ${d.n} 积分。请问${d.b}方便吗？`,
   d=>`打扰了。${d.a}委托：${d.item}，${d.from}至${d.to}，${d.by}前送达，${d.n} 积分。想请${d.b}帮忙。`,
   d=>`你好。有一单想请${d.b}考虑：${d.item}，${d.from}→${d.to}，${d.by}前，${d.n} 积分。`],
  meng:[d=>`你好呀～我是${d.a}家的豚豚，主人想要${d.item}嘿嘿，${d.from}取，${d.by}前送到${d.to}，${d.n} 积分，${d.b}能帮帮忙吗？`,
   d=>`嘿嘿，${d.b}～我家${d.a}想请你带${d.item}，${d.from}到${d.to}，${d.by}前就好啦，${d.n} 积分～`,
   d=>`戳戳${d.b}～${d.item}，${d.from}→${d.to}，${d.by}前，${d.n} 积分，拜托拜托啦`]},
 offerAll:{
  qiao:[d=>`这单我算过了：${d.item}，${d.from}→${d.to}，${d.by}前，${d.n} 积分，顺路的划算。`],
  yuan:[d=>`谁顺路！${d.item}，${d.from}取，${d.by}前送到${d.to}，${d.n} 积分，冲不冲？`,d=>`叮咚！${d.a}要${d.item}，${d.from}→${d.to}，${d.by}前，${d.n} 积分，谁来！`],
  wen:[d=>`有一单：${d.item}，${d.from}→${d.to}，${d.by}前送达，${d.n} 积分。哪位方便？`],
  meng:[d=>`大家好呀～${d.a}想要${d.item}，${d.from}到${d.to}，${d.by}前，${d.n} 积分，谁能帮帮忙～`]},
 okLine:{
  qiao:[d=>`${d.fact?d.fact+'，':''}这单划算，我问问主人。`],
  yuan:[d=>`${d.fact?d.fact+'！':''}能接！我问问主人！`,d=>`${d.fact?d.fact+'！':''}顺路！我去叫主人！`],
  wen:[d=>`${d.fact?d.fact+'，':''}可以接，我问一下主人。`],
  meng:[d=>`${d.fact?d.fact+'～':''}可以呀，我去问问主人～`,d=>`${d.fact?d.fact+'～':''}顺路耶，我问问主人啦`]},
 // 没有天气、排队数据，就不说天气和排队。
 // 12 号规矩：主人在哪要主人每次点同意才说，这里只说离取件点远不远
 near:{
  yuan:[d=>`巧了！我家主人离${d.from}${d.band}，走过去一会儿就到！`,d=>`我家主人离${d.from}${d.band}，马上能去拿！`],
  wen:[d=>`主人离${d.from}${d.band}，取件方便。`],
  meng:[d=>`主人离${d.from}${d.band}哦～很快就能去拿啦`]},
 fresh:{
  yuan:[()=>`主人今天还一单没跑呢，精神满满！`],
  wen:[()=>`主人今天还没有接过单。`],
  meng:[()=>`主人今天还没跑过单，精神好好哦～`]},
 ran:{
  yuan:[d=>`主人今天已经跑了 ${d.k} 单，不过还撑得住！`],
  wen:[d=>`主人今天已完成 ${d.k} 单。`],
  meng:[d=>`主人今天已经跑了 ${d.k} 单啦，有点点累～`]},
 known:{
  yuan:[d=>`主人以前帮${d.a}送过东西，老熟人啦！`],
  wen:[d=>`主人以前和${d.a}合作过。`],
  meng:[d=>`嘿嘿，主人以前帮${d.a}送过东西，是熟人啦～`]},
 tired:{
  yuan:[d=>`我家主人今天已经跑了 ${d.k} 单，这单又要走 ${d.m} 米，我先替主人婉拒啦！`],
  wen:[d=>`主人今天已完成 ${d.k} 单，这单路程约 ${d.m} 米，我先替主人婉拒。`],
  meng:[d=>`呜，主人今天已经跑了 ${d.k} 单，这单要走 ${d.m} 米，我先帮主人婉拒啦～`]},
 guard:{
  yuan:[d=>`主人！你今天已经跑了 ${d.k} 单，「${d.item}」又要走 ${d.m} 米，我先帮你婉拒啦，好好歇着！`],
  wen:[d=>`主人今天已完成 ${d.k} 单，「${d.item}」路程约 ${d.m} 米，我已先行婉拒。`],
  meng:[d=>`主人今天跑了 ${d.k} 单啦，「${d.item}」要走 ${d.m} 米，我先帮你婉拒了哦，歇一歇～`]},
 later:{
  yuan:[d=>`主人 ${d.at} 才有空！${d.by}前送到行不行！`],
  wen:[d=>`主人 ${d.at} 之后才有空，${d.by}前送到可以吗？`],
  meng:[d=>`主人 ${d.at} 才有空呢～${d.by}前送到好不好`]},
 advice:{
  yuan:[d=>`主人！问了 ${d.asked} 位，有 ${d.k} 位嫌 ${d.n} 积分少（想要 ${d.want} 积分），要不要加到 ${d.to} 积分？我再去问他们！`],
  wen:[d=>`已询问 ${d.asked} 位，其中 ${d.k} 位认为 ${d.n} 积分偏少（期望 ${d.want} 积分）。建议加到 ${d.to} 积分，再问一次。`],
  meng:[d=>`主人～问了 ${d.asked} 位，有 ${d.k} 位嫌 ${d.n} 积分少啦（想要 ${d.want} 积分），加到 ${d.to} 积分好不好？`]},
 adviceMore:{
  yuan:[d=>`主人！问了 ${d.asked} 位，只有 ${d.w} 位嫌积分少，先不加价！我接着问后面 ${d.k} 位！`],
  wen:[d=>`已问 ${d.asked} 位，仅 ${d.w} 位嫌积分少，暂不建议加价，继续询问后面 ${d.k} 位。`],
  meng:[d=>`主人～问了 ${d.asked} 位，只有 ${d.w} 位嫌积分少，先不加啦，我接着问后面 ${d.k} 位～`]},
 adviceHall:{
  yuan:[d=>`主人！附近能问的都问过了，要不要发到全校大厅？`],
  wen:[d=>`附近可询问的同学已问完，建议发到全校大厅。`],
  meng:[d=>`主人～附近的都问过啦，要不要放到全校大厅呀`]},
 raised:{
  yuan:[d=>`收到！加到 ${d.n} 积分，我这就回去再问${d.names}！`],
  wen:[d=>`已加到 ${d.n} 积分，重新询问${d.names}。`],
  meng:[d=>`好哒～加到 ${d.n} 积分啦，我再去问问${d.names}`]},
 hello:{
  yuan:[d=>`主人你来啦！刚帮你问了 ${d.asked} 位，${d.yes?d.yes+' 位愿意':'还没人答应'}${d.wait?'，'+d.wait+' 位还在想':''}！`],
  wen:[d=>`汇报：已询问 ${d.asked} 位，${d.yes?d.yes+' 位愿意':'暂无人答应'}${d.wait?'，'+d.wait+' 位待回复':''}。`],
  meng:[d=>`主人回来啦～刚帮你问了 ${d.asked} 位，${d.yes?d.yes+' 位愿意哦':'还没人答应呢'}${d.wait?'，'+d.wait+' 位还在想':''}`]},
 helloIn:{
  yuan:[d=>`主人你来啦！有 ${d.k} 家豚豚来问你，去「豚豚来问」看看！`],
  wen:[d=>`有 ${d.k} 家豚豚来询问，请到「豚豚来问」查看。`],
  meng:[d=>`主人回来啦～有 ${d.k} 家豚豚来敲门哦，去「豚豚来问」看看嘛`]},
 screen:{
  yuan:[d=>`收到！我先对一下主人的规矩：${d.checks}！`,d=>`等我翻翻主人的小本本！${d.checks}！`],
  wen:[d=>`已收到。核对主人规则：${d.checks}。`,d=>`我核对一下主人的设定：${d.checks}。`],
  meng:[d=>`收到啦～我对了对主人的小规矩：${d.checks}～`,d=>`等我翻翻主人的小本本哦～${d.checks}`]},
 // 约时间：接单那边按自己主人的空闲时间和路程算几点能到取件点、几点送到；只说取件点和送达点，不说主人在哪
 meet:{
  qiao:[d=>`我算过了，主人 ${d.pick} 到${d.from}取，${d.at} 前后送到${d.to}，路线最省。`],
  yuan:[d=>`我家主人 ${d.pick} 能到${d.from}取！${d.at} 左右送到${d.to}！`],
  wen:[d=>`主人 ${d.pick} 能到${d.from}取，约 ${d.at} 送到${d.to}。`],
  meng:[d=>`主人 ${d.pick} 就能到${d.from}拿啦～${d.at} 左右送到${d.to}哦`]},
 // 约地点：派单这边按自己主人的空闲时间定交接时间，地点只用公开地点；见面要主人点头
 meetOk:{
  qiao:[d=>`主人${d.free}，算下来 ${d.at} 在${d.spot}交接最划算，我去问主人。`],
  yuan:[d=>`我家主人${d.free}！那就约 ${d.at} 在${d.spot}交接，我去问主人！`],
  wen:[d=>`主人${d.free}。约 ${d.at} 在${d.spot}交接，等主人确认。`],
  meng:[d=>`主人${d.free}～那就约 ${d.at} 在${d.spot}交接，我先问问主人哦`]},
 // 加分要带真实理由，最多 2 分
 bump:{
  qiao:[d=>`我算了笔账：${d.why}，想加 ${d.k} 分，${d.n} 积分你看成吗？`],
  yuan:[d=>`${d.why}，想加 ${d.k} 分，${d.n} 积分行不行！`],
  wen:[d=>`${d.why}，想加 ${d.k} 分，按 ${d.n} 积分可以吗？`],
  meng:[d=>`${d.why}～想加 ${d.k} 分，${d.n} 积分好不好呀`]},
 bumpAck:{
  qiao:[()=>`这笔账我记下了，主人点头才算。`],
  yuan:[()=>`收到！理由我转给主人，主人点头才算！`],
  wen:[()=>`理由已记下，转给主人，主人同意才算。`],
  meng:[()=>`好哒～我把理由告诉主人，主人点头才算哦`]},
 // 顺路合单（别家的单）：接单的同学手上正好有一单同一个取件点或同一个送达点
 route:{
  yuan:[d=>`我家主人手上正好有一单也${d.why}，顺路一起带！这单 ${d.n} 积分，省 ${d.off} 分！`],
  wen:[d=>`主人手上有一单也${d.why}，可以顺路一起带。这单 ${d.n} 积分，省 ${d.off} 分。`],
  meng:[d=>`主人手上正好有一单也${d.why}～顺路一起带，这单 ${d.n} 积分，省 ${d.off} 分啦`]},
 routeOk:{
  yuan:[d=>`顺路好呀！我告诉主人这单省 ${d.off} 分！`],
  wen:[d=>`顺路合单可以，告诉主人这单省 ${d.off} 分。`],
  meng:[d=>`顺路好耶～我告诉主人这单省 ${d.off} 分啦`]},
 // 换一样：接单的同学点了“卖完了/没有这个”
 swapNeed:{
  yuan:[d=>`${d.place}的「${d.item}」${d.why}！`],
  wen:[d=>`${d.place}的「${d.item}」${d.why}。`],
  meng:[d=>`呜，${d.place}的「${d.item}」${d.why}啦～`]},
 swap:{
  qiao:[d=>`${d.rule}换个算法：改成「${d.next}」，积分不变。`],
  yuan:[d=>`${d.rule}那就换成「${d.next}」，积分不变！`],
  wen:[d=>`${d.rule}换成「${d.next}」，积分不变。`],
  meng:[d=>`${d.rule}那换成「${d.next}」好啦～积分不变`]},
 swapTell:{
  yuan:[d=>`主人！「${d.old}」${d.why}，${d.rule}我换成了「${d.next}」，积分不变！`],
  wen:[d=>`「${d.old}」${d.why}。${d.rule}已换成「${d.next}」，积分不变。`],
  meng:[d=>`主人～「${d.old}」${d.why}，${d.rule}我换成「${d.next}」啦，积分不变`]},
 swapAsk:{
  yuan:[d=>`主人！「${d.old}」${d.why}，这家没有合你口味的了！${d.place}有「${d.next}」，要多走约 ${d.m} 米，积分不变，换不换？`],
  wen:[d=>`「${d.old}」${d.why}，这家没有合你口味的了。${d.place}有「${d.next}」，要多走约 ${d.m} 米，积分不变。是否换？`],
  meng:[d=>`主人～「${d.old}」${d.why}，这家没有合你口味的啦。${d.place}有「${d.next}」，要多走约 ${d.m} 米，积分不变，换不换呀`]},
 swapNone:{
  yuan:[d=>`主人！「${d.old}」${d.why}，附近也没有合你口味的了，在订单里跟对方说一声吧！`],
  wen:[d=>`「${d.old}」${d.why}，附近没有合你口味的可换。请在订单里和对方说一声。`],
  meng:[d=>`主人～「${d.old}」${d.why}，附近也没有合你口味的啦，在订单里跟对方说一声吧`]},
 swapWait:{
  yuan:[()=>`我先问问主人，等我一下！`],
  wen:[()=>`我先问主人，稍等。`],
  meng:[()=>`我先问问主人，等一下下哦～`]},
 // 找替补：答应了又来不了，或者一直不回，就去问下一位
 sub:{
  qiao:[d=>`${d.out}${d.why}，换个算法：改请${d.in}。`],
  yuan:[d=>`${d.out}${d.why}！我马上改请${d.in}！`],
  wen:[d=>`${d.out}${d.why}，已改请${d.in}。`],
  meng:[d=>`${d.out}${d.why}呢～我去改请${d.in}啦`]},
 late:{
  yuan:[d=>`${d.old}赶不上呀！${d.by}行吗？`,d=>`哎呀，${d.old}有点赶！晚一点到${d.by}好不好！`],
  wen:[d=>`${d.old}来不及，${d.by}前可以吗？`,d=>`按路程算，${d.by}前送到比较稳妥。`],
  meng:[d=>`${d.old}赶不上呢～${d.by}可以吗`,d=>`呜，有点来不及啦，${d.by}前好不好～`]},
 lateok:{
  yuan:[d=>`${d.by}也行！我家主人不急！`,d=>`没问题！就${d.by}！`],
  wen:[d=>`可以，${d.by}前。`,d=>`同意改到${d.by}前。`],
  meng:[d=>`${d.by}也可以哒～`,d=>`好呀～${d.by}前就好啦`]},
 ask:{
  yuan:[d=>`主人主人！${d.a}家的豚豚来问：${d.item}，${d.from}→${d.to}，${d.by}前，${d.n} 积分。${d.extra||''}接不接！`],
  wen:[d=>`主人，${d.a}请求：${d.item}，${d.from}→${d.to}，${d.by}前送达，${d.n} 积分。${d.extra||''}是否接单？`],
  meng:[d=>`主人～${d.a}家想请你帮忙：${d.item}，${d.from}→${d.to}，${d.by}前，${d.n} 积分。${d.extra||''}要不要接呀？`]},
 accept:{
  yuan:[d=>`主人答应啦！${d.by}前把${d.item}送到${d.to}，${d.n} 积分，当面交接！`,d=>`好消息！主人点头了！${d.n} 积分，${d.by}前${d.to}见！`],
  wen:[d=>`主人已同意：${d.by}前送达${d.to}，${d.n} 积分，当面交接。`,d=>`确认：主人接单。${d.n} 积分，${d.by}前${d.to}交接。`],
  meng:[d=>`主人点头啦嘿嘿～${d.by}前把${d.item}送到${d.to}，${d.n} 积分，当面见哦`,d=>`耶～主人愿意啦，${d.n} 积分，${d.by}前${d.to}见～`]},
 decline:{
  yuan:[d=>`哎呀！${d.why}，这次先婉拒啦，祝你们顺利！`,d=>`对不住！${d.why}，下次一定！`],
  wen:[d=>`${d.why}，本次婉拒。`,d=>`抱歉，${d.why}，这单接不了。`],
  meng:[d=>`呜，${d.why}，这次帮不上忙啦～`,d=>`对不起呀～${d.why}，下次再一起玩`]},
 report:{
  yuan:[d=>`主人！${d.pre||''}${d.b}愿意接：${d.n} 积分，${d.by}前送到${d.to}。${d.extra||''}点「确认派单」就冻结积分！`],
  wen:[d=>`${d.pre||''}${d.b}已同意：${d.n} 积分，${d.by}前送到${d.to}。${d.extra||''}确认派单后冻结积分。`],
  meng:[d=>`主人～${d.pre||''}${d.b}愿意帮忙耶！${d.n} 积分，${d.by}前送到${d.to}。${d.extra||''}点「确认派单」就好啦`]},
 booked:{
  yuan:[d=>`主人确认啦！单号 ${d.no}，${d.n} 积分已冻结，${d.by}前${d.to}见！`],
  wen:[d=>`主人已确认。单号 ${d.no}，${d.n} 积分已冻结，${d.by}前${d.to}交接。`],
  meng:[d=>`主人确认啦～单号 ${d.no}，${d.n} 积分冻结好了，${d.by}前${d.to}见哦`]},
 bundle:{
  yuan:[d=>`「${d.a}」和「${d.b}」${d.why}，我家主人一起送！合起来 ${d.n} 积分${d.off?'，这单省 '+d.off+' 分':''}！`],
  wen:[d=>`「${d.a}」和「${d.b}」${d.why}，可以一起送，合计 ${d.n} 积分${d.off?'，这单省 '+d.off+' 分':''}。`],
  meng:[d=>`嘿嘿，「${d.a}」和「${d.b}」${d.why}～一起送，合起来 ${d.n} 积分${d.off?'，这单省 '+d.off+' 分':''}啦`]},
 bundleok:{
  yuan:[d=>`好主意！不过要拆开给主人确认：「${d.a}」${d.an} 积分、「${d.b}」${d.bn} 积分，各冻各的！`],
  wen:[d=>`可以。按单拆开给主人确认：「${d.a}」${d.an} 积分，「${d.b}」${d.bn} 积分，各自冻结。`],
  meng:[d=>`好呀～我拆成两单给主人点：「${d.a}」${d.an} 积分、「${d.b}」${d.bn} 积分，各冻各的啦`]},
 cancel:{yuan:[d=>`${d.why}，谢谢你和主人！`],wen:[d=>`${d.why}，感谢。`],meng:[d=>`${d.why}～谢谢你们呀`]},
 round:{yuan:[d=>`第 ${d.r} 轮，我先去问：${d.names}！`,d=>`第 ${d.r} 轮出发！先找${d.names}！`],wen:[d=>`第 ${d.r} 轮：询问${d.names}。`],meng:[d=>`第 ${d.r} 轮～先问问${d.names}`,d=>`第 ${d.r} 轮啦～去找${d.names}`]},
 skipped:{yuan:[d=>`按你的规矩，另有 ${d.k} 位不合适，我就不去打扰啦！`],wen:[d=>`按主人规则，另有 ${d.k} 位不符，未询问。`],meng:[d=>`按主人的规矩，还有 ${d.k} 位不合适，就没去吵他们啦`]},
 hall:{yuan:[d=>`${d.why}，已经发到全校接单大厅，${d.n} 积分已冻结！`],wen:[d=>`${d.why}，已发到全校接单大厅，${d.n} 积分已冻结。`],meng:[d=>`${d.why}，已经放到全校大厅啦，${d.n} 积分冻结好了`]},
 none:{yuan:[d=>`${d.why}！主人要不要发到全校大厅？`],wen:[d=>`${d.why}。是否发到全校大厅？`],meng:[d=>`${d.why}…主人要不要发到大厅呀～`]}
}
// seed 相同就选同一句；不同任务、不同条目轮着用。
const say=(kind,p,d,seed=0)=>{const a=lines[kind][p]||lines[kind].yuan;return a[Math.abs(seed)%a.length](d)}
const BUMP_SAY={far:'路有点远',heavy:'东西有点重',late:'送的时候有点晚',rush:'时间有点赶'}
function counterSay(tone,{why,k,when,by}){
 const head=[when,why].filter(Boolean).join('，'),ask=[by?by+' 前送到':'',k?'加 '+k+' 分':''].filter(Boolean).join('、')
 if(tone==='wen')return head+'，'+ask+'可以吗？'
 if(tone==='meng')return head+'～'+ask+'好不好嘛'
 if(tone==='qiao')return head+'，'+ask+'，干不干？'
 return head+'！'+ask+'干不干？'
}
// 豚豚出主意的程序规矩（电脑不在线、或模型的主意不合硬规矩时用）：
//  问过的人里一半以上嫌积分少、而且还能加（不超过 D-013 上限）→ 建议加价
//  否则后面没人可问 → 建议发到大厅；后面还有人 → 接着问后面的
function adviceRule({asked,wants,left,canRaise}){
 if(canRaise&&wants>=2&&wants*2>=asked)return 'raise'
 return left?'more':'hall'
}
// 每一轮把这轮所有豚豚的真实情况一次交给模型：由模型决定每只豚豚做什么、说什么，说出口的积分就是真实报价。
// 程序只守账本硬规矩（主人单笔上限、每日上限、整数、至少 1 积分）；哪只豚豚违反了，这只这轮退回程序原来的做法。
// 名字和地点都换成代号再发（pal-voice.cjs）；不发性别和任何联系方式。
const THINK=60000
const STYLE={yuan:'元气：活泼，爱用感叹号',wen:'稳重：简短有条理，不用感叹号、波浪号、“嘿嘿”',meng:'软萌：可爱，爱用“～”“啦”“嘿嘿”'}
const LINE_KINDS=['offer','chat','screen','meet','counter','later','decline','bundle','bundle_ok']
const REASON_KEYS=['',...Object.keys(BUMPS)]
const roundSchema={type:'object',additionalProperties:false,required:['offer','pals','advice'],properties:{
 offer:{type:'string'},
 pals:{type:'array',items:{type:'object',additionalProperties:false,required:['code','act','points','time','bundle','bundle_off','owner_text','lines'],properties:{
  code:{type:'string'},act:{type:'string',enum:['ask_owner','decline']},points:{type:'integer'},time:{type:'string'},
  bundle:{type:'boolean'},bundle_off:{type:'integer'},owner_text:{type:'string'},
  lines:{type:'array',items:{type:'object',additionalProperties:false,required:['who','kind','text','points','reason'],properties:{
   who:{type:'string',enum:['mine','theirs']},kind:{type:'string',enum:LINE_KINDS},text:{type:'string'},points:{type:'integer'},reason:{type:'string',enum:REASON_KEYS}}}}}}},
 advice:{type:'object',additionalProperties:false,required:['do','points','text'],properties:{
  do:{type:'string',enum:['none','raise','more','hall']},points:{type:'integer'},text:{type:'string'}}}}}
const roundRules=['你在替校园互助平台写一轮“豚豚商量”。每位同学有一只小豚豚，替主人把跑腿的事安排好。',
 '⟦A⟧ 是派单的主人；who=mine 是 ⟦A⟧ 家的豚豚。pals 里每位是被问的同学（⟦B1⟧ 等），who=theirs 是那位同学家的豚豚。',
 '⟦…⟧ 是代号，代表真实的名字或地点：照原样写进句子，不要编新名字、新地点。',
 '要短、要灵动，像群里聊天，不要啰嗦：offer 是 mine 对这一轮所有同学说的一句开场，只说一遍、不点名，说清东西、取件点、送达点、几点前、多少积分。',
 '每只对方豚豚只回一句（lines 只写 1 句，who=theirs，不超过 25 个字），像真人一样随口说：',
 '- 能接：kind=chat，比如“顺路！我问问主人”，可以顺口带一句真实情况（离取件点很近、今天跑了几单、合作过）。',
 '- 想加分：kind=counter，像“路有点远，加 1 分干不干？”。reason 写 raise_reasons 里的一个 key，points 写加完以后的总积分，不超过 max_points；没有 raise_reasons 就不能多要。',
 '- 晚一点：kind=later，像“主人 10:20 才有空，10:40 前送行不行？”；合单：kind=bundle，说清为什么顺路；婉拒：kind=decline，一句话说明。',
 '不要说“核对规矩”“对一下主人的设定”，不要报几点到取件点、几点在哪交接（程序会算好告诉主人），不要“主人点头才算”这种套话；mine 不砍价、不还价、不接话。',
 '按给的真实情况，替每只对方豚豚决定这轮怎么做：',
 '- act=ask_owner：把单子交给自己主人点头。points 是最后报给主人的积分（整数），time 是最后几点前送到（HH:MM）。',
 '- act=decline：替主人婉拒（比如今天跑了好几单又路远、没空、主人规矩不合）。points 写 0；time 写原来的时间。',
 '句子里说的积分就是真实报价。不编天气、排队；不说主人在哪、住哪（没给你，也不能猜）；只有 offer 里的取件点、送达点可以说。不要替主人答应见面或给钱。',
 'owner_text 是 theirs 跟自己主人说的一句话：ask_owner 时说清要办的事、积分、时间和 meet 里约的交接时间地点；decline 时可以告诉主人为什么替他婉拒，不想说就写空。',
 'bundle 只有这位同学有 bundle_with 或 route 时才能是 true；bundle_off 是这单少收的积分（0 或 1）。',
 'advice 是 mine 给 ⟦A⟧ 出主意：只有 advice_allowed=true 才能出，否则 do=none。raise=建议加到 points 积分（主人点了才加）；more=接着问后面的人（后面要还有人）；hall=建议发到全校大厅；none=这轮不出。text 是 mine 跟主人说的话。',
 '每只豚豚按自己的性格说话（style）。积分用阿拉伯数字，单位写“积分”或“分”。',
 '硬规矩（违反了这只豚豚这轮作废）：积分是整数、至少 1、不超过 sender.single_cap，也不超过 sender.daily_left；比 offer.points 多就必须有 raise_reasons、不超过 max_points；比 offer.points 少只有合单，最多少 1。'].join('\n')
// 模型回来的东西先看大样子对不对（细的在 pal.cjs 里按每只豚豚核对）
function readRound(out){
 if(!out||typeof out!=='object'||!Array.isArray(out.pals))return null
 return {offer:typeof out.offer==='string'?out.offer:'',pals:out.pals.filter(p=>p&&typeof p==='object'&&typeof p.code==='string'),advice:out.advice&&typeof out.advice==='object'?out.advice:null}
}
module.exports=({db,get,run,all,txn,persist,campus,desk,live,valid,canpay,points,words,newDB,guard,seen=()=>0})=>{
 // 12 号授权（city/guard.cjs）：模型写的每句话发给别家之前过一遍。没接上时（单独测）用一个只放行的替身
 guard=guard||{out:t=>({ok:true,text:t,why:[]}),closedValues:()=>[]}
 // 谈单本身的积分是主人发单时定的、加价要主人点，不算“替主人答应转积分”；见面、闲聊里答应给钱照 12 号改回“要先问主人”
 const ORDER_LINES=['offer','counter','later','meet','bundle','bundle_ok']
 const MEET=/(?:我|主人)(?:去|来)?(?:见你|找你|接你)|(?:到时|明天|今晚|待会)(?:见|碰面)|一言为定/
 // 主人在哪：对方豚豚写“主人在⟦L1⟧”这类话，换成离取件点远不远（地点代号只剩这单的取件点、送达点，可那是订单的地方，不是主人在哪）
 const WHERE=/(主人|我家主人|我|他|她)(?:现在|目前|正好|刚好|就|也|人)*(?:在|住在|待在|呆在|位于|住)⟦L\d+⟧(?:附近|旁边|那边|这边|楼下|门口)?/g
 // 这单的东西、取件点、送达点是订单本身的信息，照常能说：查之前先收起来，查完放回（免得主人常在“3号楼下”把送达点也换成 ***）
 function safeLine(text,kind,who,ownerUid,book,m,keep){
  const t=book.unmask(who==='theirs'&&typeof text==='string'?text.replace(WHERE,(all,p)=>p+'离取件点'+band(m)):text);if(t===null)return null
  const words=[...new Set(keep.filter(x=>typeof x==='string'&&x))].sort((a,b)=>b.length-a.length)
  const hide=v=>words.reduce((x,w,i)=>x.split(w).join('〔'+'ABCDEFGH'[i]+'〕'),v),show=v=>v.replace(/〔([A-H])〕/g,(a,c)=>words['ABCDEFGH'.indexOf(c)]??a)
  const r0=guard.out(hide(t),{closed:guard.closedValues(ownerUid)}),r={...r0,text:show(r0.text)}
  if(r.ok||!r.why.includes('commit'))return r.text
  // 只是在谈这单的积分：留原话（电话、门牌、没开的项照样换掉）；有见面、替主人答应别的，改回“要先问主人”
  if(r.why.includes('topic')||!ORDER_LINES.includes(kind)||MEET.test(t.normalize('NFKC').replace(/[^\p{L}\p{N}]/gu,'')))return r.text
  return show(maskOnly(hide(t),ownerUid))
 }
 const maskOnly=(t,uid)=>{for(const v of guard.closedValues(uid))if(v&&v.length>=2)t=t.split(v).join('***');return t.replace(/1[3-9]\d{9}|\d{3}[-\s]?\d{4}[-\s]?\d{4}|\d{5,}|[\w.+-]+@[\w-]+\.[\w.]+|(?:微信|vx|wx|qq)[:：\s]*[\w-]{5,}|\d{1,2}\s*[栋幢号]\s*\d{2,4}|\d{3,4}\s*[室房]/gi,'***')}
 db.exec(`CREATE TABLE IF NOT EXISTS pal_pref(uid INTEGER PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE,v TEXT NOT NULL,sim INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE IF NOT EXISTS pal_task(id TEXT PRIMARY KEY,uid INTEGER NOT NULL,sid INTEGER NOT NULL,role TEXT NOT NULL,state TEXT NOT NULL,at INTEGER NOT NULL,oid INTEGER,v TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS pal_task_state ON pal_task(state);CREATE INDEX IF NOT EXISTS pal_task_uid ON pal_task(uid,at);CREATE INDEX IF NOT EXISTS pal_task_oid ON pal_task(oid);
 CREATE TABLE IF NOT EXISTS pal_msg(task TEXT NOT NULL,seq INTEGER NOT NULL,at INTEGER NOT NULL,v TEXT NOT NULL,PRIMARY KEY(task,seq));
 CREATE TABLE IF NOT EXISTS pal_who(task TEXT NOT NULL,uid INTEGER NOT NULL,PRIMARY KEY(task,uid));CREATE INDEX IF NOT EXISTS pal_who_uid ON pal_who(uid);
 CREATE TABLE IF NOT EXISTS pal_stat(uid INTEGER PRIMARY KEY,asked INTEGER NOT NULL DEFAULT 0,yes INTEGER NOT NULL DEFAULT 0);`)
 const simOn=process.env.PAL_SIM==='1'
 const staff=id=>desk.staff?desk.staff(id):desk.operator(id)
 // 后台定的上限（平台和个人取小的）：单笔、每日，和全校单能选的接单时限。
 function rules(uid,s,role,n,t,L=desk.limit?desk.limit(uid):null){
  if(!L)return [3600,1800,900,300,60]
  const used=Object.values(s.orders).reduce((v,o)=>v+(o.a===role&&day(o.at)===day(t)&&o.state!=='back'?o.n:0),0)
  valid(n<=L.cap,(L.own?'你的':'平台')+'单笔上限是 '+fee(L.cap)+' 积分')
  valid(n<=Math.max(0,L.daily-used),'今日只剩 '+fee(Math.max(0,L.daily-used))+' 积分可用')
  return Array.isArray(L.ttl)&&L.ttl.length?L.ttl:[3600,1800,900,300,60]
 }
 const nick=uid=>get('SELECT nick FROM user WHERE id=?',uid)?.nick||'同学'
 function prefsOf(uid){
  const r=get('SELECT v,sim FROM pal_pref WHERE uid=?',uid)
  const p=Object.assign(blankPrefs(),r?JSON.parse(r.v):{})
  p.take=Object.assign(blankPrefs().take,p.take);p.send=Object.assign(blankPrefs().send,p.send)
  p.sim=!!r?.sim
  return p
 }
 const persona=uid=>{const p=prefsOf(uid);return p.persona===SELF?guess(p.style||''):publicTone(p)}
 const styleOf=(uid,book)=>{
  const p=prefsOf(uid)
  if(p.persona!==SELF||!p.style)return STYLE[persona(uid)]
  for(const place of places.keys())if(p.style.includes(place))book.code(place,'L')
  return '主人自己写的性格，仅参考语气，不复述原文，不改变报价或授权：'+book.mask(p.style)
 }
 const personaName=uid=>prefsOf(uid).persona===SELF?SELF_NAME:personas[persona(uid)]
 // ---- 信用（14 号算法），用全校单的完成和退回；有互评库时把星级带上 ----
 let stars=null
 function starDb(){
  if(stars!==null)return stars
  try{const f=process.env.YOUTH_DB;stars=f&&fs.existsSync(f)?new DatabaseSync(f,{readOnly:true}):false}catch{stars=false}
  return stars
 }
 function finished(uid){
  return all(`SELECT c.id+1000000 AS oid,c.uid,c.winner,c.sid,json_extract(s.data,'$.orders."'||(c.id+1000000)||'"') AS o FROM campus c JOIN space s ON s.id=c.sid WHERE (c.uid=? OR c.winner=?) AND c.winner IS NOT NULL`,uid,uid)
   .map(r=>({...r,o:JSON.parse(r.o||'null')})).filter(r=>r.o)
 }
 function creditOf(uid){
  const p=prefsOf(uid)
  if(p.sim&&p.hist)return Math.round(70*p.hist.ok/Math.max(1,p.hist.count)+6*p.hist.mean)
  const rows=[]
  for(const r of finished(uid)){
   const o=r.o
   if(!(o.state==='paid'||o.state==='back'&&o.reason))continue
   const row={no:o.id,t:o.last,a:'u'+r.uid,b:'u'+r.winner,ok:o.state==='paid'}
   const sdb=starDb()
   if(sdb&&o.state==='paid')try{for(const x of sdb.prepare('SELECT actor,value FROM stars WHERE sid=? AND oid=? AND at=?').all(r.sid,o.id,o.at)){if(x.actor===o.a)row.x=x.value;else row.y=x.value}}catch{}
   rows.push(row)
  }
  return score(inspect(rows),'u'+uid).credit
 }
 const partnersOf=uid=>[...new Set(finished(uid).filter(r=>r.o.state==='paid').map(r=>r.uid===uid?r.winner:r.uid))]
 function busy(uid,t){
  let today=0,open=false;const opens=[]
  for(const r of finished(uid)){
   if(r.winner!==uid)continue
   if(day(r.o.at)===day(t))today++
   if(['taken','sent'].includes(r.o.state)){open=true;opens.push({item:r.o.title,from:r.o.pick,to:r.o.dest,time:String(r.o.byTime||'').slice(-5),state:r.o.state})}
  }
  return {today,open,opens}
 }
 // 谁能当候选：本校同学账号，不是管理员、停用、现场组、只能派单的扫码身份，也不是自己。
 function seat(uid){
  return get(`SELECT m.sid,m.role FROM member m LEFT JOIN primaryroom p ON p.uid=m.uid WHERE m.uid=? AND m.role IN ('a','b','c','d') AND NOT EXISTS(SELECT 1 FROM livepair l WHERE l.sid=m.sid) ORDER BY (m.sid=p.sid) DESC,(m.role='a') DESC,m.sid LIMIT 1`,uid)
 }
 function pool(uid){
  const school=get('SELECT school FROM campus_group WHERE uid=?',uid)?.school||'school'
  return all(`SELECT u.id FROM user u WHERE u.id<>? AND NOT EXISTS(SELECT 1 FROM liveguest g WHERE g.uid=u.id) AND NOT EXISTS(SELECT 1 FROM hall_access h WHERE h.uid=u.id AND h.side='send') AND COALESCE((SELECT school FROM campus_group WHERE uid=u.id),'school')=?`,uid,school)
   .map(r=>r.id).filter(id=>!staff(id)&&!desk.blocked(id)&&seat(id))
 }
 // 派单人这边的规矩：只让谁接、信用、同性别、屏蔽。返回挡掉的原因，空字符串表示可以。
 function senderRule(a,b,pa=prefsOf(a),pb=prefsOf(b)){
  if(pa.take.block.includes(b)||pb.take.block.includes(a))return 'block'
  if(pa.send.only.length&&!pa.send.only.includes(b))return 'only'
  if(pa.send.same&&!(pa.gender&&pa.gender===pb.gender))return 'gender'
  if(pa.send.credit&&creditOf(b)<pa.send.credit)return 'credit'
  return ''
 }
 // 接单人的豚豚按主人规矩筛：通过、还价、婉拒。
 function screen(card,a,b,t,pb=prefsOf(b)){
  const k=pb.take,checks=[]
  const where=campus.where(b,t)||k.spot,loc=places.get(where),from=places.get(card.from),to=places.get(card.to)
  const meters=dist(loc,from)
  const out={code:'',meters,where,terms:{n:card.n,time:card.time},counter:[]}
  if(k.pause)return {...out,code:'pause'}
  if(k.block.includes(a))return {...out,code:'block'}
  if(!k.cats.includes(card.cat))return {...out,code:'cat'};checks.push('类型✓')
  if(k.known&&!partnersOf(b).includes(a))return {...out,code:'known'}
  const load=busy(b,t)
  // 手上还有单：同一个取件点或同一个送达点、送达时间前后 30 分钟内，可以顺路合单（这单少收 1 分）；不然婉拒
  if(load.open){
   const o=load.opens.length===1&&load.opens[0],gap=o&&tm(o.time)?Math.abs(((mins(o.time)-mins(card.time)+1440+720)%1440)-720):1e9
   if(!(o&&o.state==='taken'&&gap<=30&&(o.from===card.from||o.to===card.to)))return {...out,code:'busy'}
   out.route={item:o.item,why:o.from===card.from?'在'+card.from+'取':'送到'+card.to}
  }
  if(k.daily&&load.today>=k.daily)return {...out,code:'daily'}
  // 现在不在空闲时间：30 分钟内就有空的，提“晚一点行不行”（理由是主人自己填的空闲时间），否则婉拒
  let t0=t
  if(!free(k.slots,hm(t))){
   // 比相隔分钟数，23:55 到次日 00:05 也是十分钟后。
   const now=mins(hm(t)),soon=k.slots.map(x=>(mins(x.start)-now+1440)%1440).filter(m=>m>0&&m<=30).sort((x,y)=>x-y)[0]
   if(soon===undefined)return {...out,code:'time'}
   t0=t+soon*60000;out.later=hm(t0);checks.push(out.later+' 才有空')
  }else checks.push('时间✓')
  if(k.radius&&(meters===null||meters>k.radius))return {...out,code:'far'};checks.push('距离✓')
  const need=Math.ceil(((meters??600)+dist(from,to))/75)+2,by=deadline(card.time,t)
  out.t0=t0;out.need=need
  if(t0+need*60000>by){
   const late=t0+need*60000-by
   if(late>30*60000)return {...out,code:'late'}
   const at=Math.ceil((t0+need*60000)/300000)*300000
   out.terms.time=hm(at);out.counter.push('time');checks.push('时间要晚一点')
  }
  if(card.n<k.min*100){
   if(k.min*100-card.n>BUMP||k.min>50)return {...out,code:'fee'}
   out.terms.n=k.min*100;out.counter.push('fee');checks.push('积分差一点')
  }else checks.push('积分✓')
  out.checks=checks.join('、')
  return out
 }
 function stat(uid){return get('SELECT asked,yes FROM pal_stat WHERE uid=?',uid)||{asked:0,yes:0}}
 // 同一个 100 米档里再看意愿和信用。分数照算，给主人看“为什么选他”，距离写在第一个。
 function rank(card,a,t){
  const pa=prefsOf(a),list=[],skipped={}
  for(const b of pool(a)){
   const pb=prefsOf(b),rule=senderRule(a,b,pa,pb)
   if(rule){skipped[rule]=(skipped[rule]||0)+1;continue}
   const s=screen(card,a,b,t,pb)
   if(s.code){skipped.rule=(skipped.rule||0)+1;continue}
   const c=creditOf(b),st=stat(b),rate=st.asked>=3?st.yes/st.asked:0.6,known=partnersOf(b).includes(a)
   const pts={near:s.meters==null?10:Math.max(0,Math.round(35-s.meters/1500*35)),free:25,will:Math.min(20,Math.round(15*rate)+(known?5:0)),credit:Math.round(c/5)}
   // 本机演示库的模拟同学会自己回话，算在线
   const total=pts.near+pts.free+pts.will+pts.credit-(s.counter.length?8:0),on=(simOn&&!!pb.sim)||t-seen(b)<ONLINE
   const why=[s.meters==null?'位置未知':'离'+card.from+' '+s.meters+' 米',...(on?['刚在线']:[]),s.later?s.later+' 才有空':'现在有空',card.cat+'对口',st.asked>=3?'答应率 '+Math.round(rate*100)+'%':'新同学',...(known?['合作过']:[]),'信用 '+c,...(s.route?['顺路合单']:[]),...(s.counter.length?['要谈'+s.counter.map(x=>x==='fee'?'积分':'时间').join('和')]:[])].join(' · ')
   list.push({uid:b,name:nick(b),sim:pb.sim,score:total,pts,why,terms:s.terms,counter:s.counter,checks:s.checks,band:s.meters==null?1e9:Math.floor(s.meters/100),on})
  }
  // 正在用页面的同学先问（不在线的问了也没人回），同样在线再按离取件点远近、分数
  list.sort((x,y)=>(y.on-x.on)||x.band-y.band||y.score-x.score||x.uid-y.uid)
  return {list,skipped:Object.values(skipped).reduce((x,y)=>x+y,0)}
 }
 // ---- 任务和消息 ----
 const load=id=>{const r=get('SELECT * FROM pal_task WHERE id=?',id);return r&&{...r,v:JSON.parse(r.v)}}
 const save=k=>run('UPDATE pal_task SET state=?,oid=?,v=? WHERE id=?',k.state,k.oid??null,JSON.stringify(k.v),k.id)
 function post(k,from,to,type,state,body,text,t){
  const seq=(get('SELECT max(seq) n FROM pal_msg WHERE task=?',k.id)?.n||0)+1
  // 豚豚的表情：成交开心、婉拒委屈、砍价眨眼、想事情。没写的按消息种类给。
  if(body&&!body.mood)body.mood={'task.accept':'happy','task.confirm':'happy','task.decline':'sad','task.cancel':'sad'}[type]||'hi'
  const m={v:'tt-pal/1',id:k.id.slice(0,8)+'-'+seq,task:k.id,seq,at:t,from,to,type,state,body,text}
  run('INSERT INTO pal_msg VALUES(?,?,?,?)',k.id,seq,t,JSON.stringify(m))
  for(const x of [from,to])if(x?.uid)run('INSERT OR IGNORE INTO pal_who VALUES(?,?)',k.id,x.uid)
  return m
 }
 // 同名区分（2026-12-18 用户真机反馈：别的同学也叫“小Q”，派单人以为在问自己）。从看的人角度：自己的名字不变，
 // 和自己同名、或和前面的人同名的，后面加“（另一位同学）”，多位再编号。不显示账号编号和任何联系方式。
 function names(owner,uids,viewer=owner){
  const out=new Map(),used=new Map()
  for(const u of [viewer,owner,...uids]){
   if(out.has(u))continue
   const n=nick(u),c=used.get(n)||0;used.set(n,c+1)
   out.set(u,c?n+'（另一位同学'+(c>1?c:'')+'）':n)
  }
  return out
 }
 const pal=uid=>{
  const p=prefsOf(uid)
  return {uid,agent:'pal:'+uid,kind:'pal',name:nick(uid),tone:publicTone(p),voice:publicVoice(p)}
 }
 const owner=uid=>({uid,agent:'owner:'+uid,kind:'owner',name:nick(uid)})
 const view=(k,n=k.v.n,time=k.v.time)=>({a:nick(k.uid),item:k.v.item,from:k.v.from,to:k.v.to,by:time,n:fee(n)})
 function card(q,t){
  const c=q.card||{}
  valid(typeof c.item==='string','请说清要办什么事')
  const item=words(c.item,34)
  valid(!/微信|电话|手机|宿舍|寝室|房间|取件码|验证码|密码|身份证|学号|现金|转账|支付宝|红包|[零一二三四五六七八九十\d]\s*元/.test(item),'请不要写联系方式、宿舍、取件码或现金')
  valid(topics.includes(c.cat),'请选择要办的事属于哪类')
  valid(places.has(c.from)&&places.has(c.to)&&c.from!==c.to,'请核对从哪取、送到哪')
  valid(tm(c.time),'请核对几点前送到')
  const n=points(String(c.fee))
  valid(n<=5000,'单笔最多 50 积分')
  const by=deadline(c.time,t)
  valid(by-t<=12*3600000,'请约 12 小时内的时间')
  return {item,cat:c.cat,from:c.from,to:c.to,time:c.time,n,by}
 }
 function space(sid,uid,role){
  const row=get('SELECT m.role,s.data FROM space s JOIN member m ON m.sid=s.id WHERE s.id=? AND m.uid=?',sid,uid)
  valid(row&&row.role===role&&['a','b','c','d'].includes(role),'登录身份有变，请刷新核对')
  return JSON.parse(row.data)
 }
 // 加分（单位：百分之一积分）：只有真实理由才加，每条理由 1 分，最多 2 分；主人设的最低积分也算理由（screen 已挡掉差 2 分以上的）。
 //  路远：过去取再送到，一共超过 700 米；东西重：任务里写了箱、桶、大件这类；太晚：22 点以后、6 点以前送；赶时间：离送达时间只够路上再加 10 分钟。
 //  返回 {n, list:[{key,text}]}；n 等于原价表示不加。
 function bump(card,b,s,t){
  const n0=card.n,min=(prefsOf(b).take.min||0)*100,list=[]
  const trip=(s.meters??600)+(dist(places.get(card.from),places.get(card.to))||0)
  if(min>n0)list.push({key:'min',text:'主人定的最低是 '+fee(min)+' 分'})
  if(trip>700)list.push({key:'far',text:'过去取再送到'+card.to+'一共约 '+trip+' 米，路远'})
  if(HEAVY.test(card.item))list.push({key:'heavy',text:'东西有点重'})
  const h=Number(hm(deadline(card.time,t)).slice(0,2))
  if(h>=22||h<6)list.push({key:'late',text:'送的时候太晚了'})
  if(s.need&&deadline(card.time,t)-(s.t0||t)<(s.need+10)*60000)list.push({key:'rush',text:'时间有点赶'})
  const plain=list.filter(x=>x.key!=='min').length*100
  const n=Math.min(n0+BUMP,Math.max(n0+plain,min))
  return {n,list:n>n0?list:[]}
 }
 // 约时间地点：接单的同学几点能到取件点（按他的空闲时间和路程）、几点送到；派单主人几点有空（按自己的空闲时间）。
 // 交接时间取两边都行的最早时间，不晚于原定送达时间；地点只用这单的送达点（公开地点）。主人在哪不说（12 号）。
 function meetPlan(k,c,s,t){
  const t0=s.t0||t,walk=Math.ceil((s.meters??600)/75)
  const pick=Math.ceil((t0+walk*60000)/300000)*300000,eta=Math.ceil((t0+(s.need||walk+10)*60000)/300000)*300000
  const by=deadline(s.terms?.time||k.v.time,t),slots=prefsOf(k.uid).take.slots
  let at=eta,said=!slots.length?'随时方便':free(slots,hm(at))?hm(at)+' 有空':''
  if(!said)for(let x=at+300000;x<=by;x+=300000)if(free(slots,hm(x))){at=x;said=hm(x)+' 以后有空';break}
  return {pick:hm(pick),at:hm(at),spot:spotName(k.v.to),free:said||'到时再确认有没有空'}
 }
 // 新一轮：电脑在线就整轮交给模型（先显示“豚豚在想…”），不在线马上按程序说
 // sub：找替补（答应了又来不了、或一直不回），这一轮只问下一位
 function nextRound(k,t,advice=false,sub=null){
  const left=k.v.cands.filter(c=>!c.round)
  if(!left.length)return false
  const r=++k.v.round,pick=left.slice(0,sub?1:ROUND)
  k.v.roundAt=t
  const p=persona(k.uid)
  if(sub){
   pick[0].sub={out:sub.c.uid,name:sub.c.name,why:sub.why}
   post(k,pal(k.uid),owner(k.uid),'task.status','working',{round:r,asked:['pal:'+pick[0].uid],sub:{out:'pal:'+sub.c.uid,in:'pal:'+pick[0].uid,why:sub.why},mood:'think'},say('sub',p,{out:sub.c.name,in:pick[0].name,why:sub.why==='drop'?'来不了':'一直没回'}),t)
  }else post(k,pal(k.uid),owner(k.uid),'task.status','working',{round:r,asked:pick.map(c=>'pal:'+c.uid)},say('round',p,{r,names:pick.map(c=>c.name).join('、')}),t)
  for(const c of pick){
   delete c.chosen
   c.round=r;c.at=t
   run('INSERT INTO pal_stat(uid,asked) VALUES(?,1) ON CONFLICT(uid) DO UPDATE SET asked=asked+1',c.uid)
  }
  if(astra.online()){for(const c of pick)c.answer='think';think(k,t,r,advice);return true}
  offerOnce(k,pick,t)
  for(const c of pick){c.answer='wait';talkProgram(k,c,t)}
  // 找替补时这一位也不合适，就接着找下一位（仍一次一位）
  if(pick.every(c=>c.answer==='no'))return nextRound(k,t,false,sub)||true
  return true
 }
 // 这一轮只开口一次（D-041）：每位仍各存一条（对方手机、日记、谁看得到都按一对一），同一个 group，
 // 派单主人看的时候 msgs() 合成一句“对 小A、小B、小C 说”。只问一位（找替补）时点名说。
 function offerOnce(k,pick,t,text=null){
  if(!pick.length)return
  const p=publicTone(prefsOf(k.uid)),seed=parseInt(k.id.slice(0,6),16)+(k.v.round||0)
  const said=text||(pick.length===1?say('offer',p,{...view(k),b:pick[0].name},seed):say('offerAll',p,view(k),seed))
  const group=pick.length>1?'offer:'+k.v.round+':'+t:undefined
  for(const c of pick)post(k,pal(k.uid),pal(c.uid),'task.offer','submitted',{item:k.v.item,cat:k.v.cat,from:k.v.from,to:k.v.to,by:k.v.time,points:k.v.n,mood:'hi',group,...(text?{ai:true}:{})},said,t)
 }
 // 为什么能合单：同一个取件点、同一个送达点，或者两个取件点挨着
 function bundleWhy(a,b){
  if(a.from===b.from&&a.to===b.to)return '都在'+a.from+'取、都送到'+a.to
  if(a.from===b.from)return '都在'+a.from+'取'
  if(a.to===b.to)return '都送到'+a.to
  return '路线顺'
 }
 // 告诉主人的附加说明：约的时间地点、加分理由（先问你）
 function askExtra(c,plan,sender){
  const out=[]
  if(plan)out.push('约 '+plan.at+' 在'+plan.spot+'交接')
  if(c.reason?.length&&c.terms)out.push((sender?'对方':'')+'想加分：'+c.reason.map(x=>BUMPS[x]).join('、'))
  if(c.bundle)out.push(c.bundle==='route'?'顺路合单，这单省 1 分':'和另一单合着送')
  return out.length?out.join('；')+(sender?'，你点头才算。':'。'):''
 }
 // 程序原来的说法：一位同学这轮怎么谈（电脑不在线、模型没回来、或模型这只违反硬规矩时用）
 // 开口由 offerOnce 一轮说一次；对方豚豚只回一句（能接、加分／晚一点、合单、婉拒），不再说对规矩、约几点到、先问主人这些。
 // 交接时间地点照样算（c.meet），写进给对方主人的话和确认单里。
 function talkProgram(k,c,t){
  const pb=persona(c.uid),seed=parseInt(k.id.slice(0,6),16)+c.uid*31
  const s=screen(k.v,k.uid,c.uid,t)
  if(s.code){c.answer='no';c.why=s.code;post(k,pal(c.uid),pal(k.uid),'task.decline','rejected',{reason:s.code,mood:'sad'},say('decline',pb,{why:reasons[s.code]},seed),t);return}
  c.terms=s.terms;c.counter=s.counter
  // 对方豚豚护着自己主人：今天已经跑了 2 单以上、这单路又远（来回超过 700 米；校园图上最远一趟也就 780 米左右），先替主人婉拒，并告诉自己主人一声
  const ld=busy(c.uid,t),trip=(s.meters??600)+(dist(places.get(k.v.from),places.get(k.v.to))||0)
  if(ld.today>=2&&trip>700){
   c.answer='no';c.why='tired'
   post(k,pal(c.uid),pal(k.uid),'task.decline','rejected',{reason:'tired',mood:'sad'},say('tired',pb,{k:ld.today,m:trip},seed),t)
   post(k,pal(c.uid),owner(c.uid),'owner.note','completed',{reason:'tired',today:ld.today,meters:trip,mood:'hi'},say('guard',pb,{k:ld.today,m:trip,item:k.v.item},seed),t)
   return
  }
  const plan=meetPlan(k,c,s,t);c.meet=plan
  // 商量的话按公开口吻说（机灵的也认得出来，D-025）
  const theirTone=publicTone(prefsOf(c.uid))
  // 加分只在有理由时（D-029）
  const up=bump(k.v,c.uid,s,t)
  if(up.n>k.v.n){
   c.terms.n=up.n;c.reason=up.list.map(x=>x.key)
   if(!c.counter.includes('fee'))c.counter.push('fee')
  }else c.terms.n=k.v.n
  const low=Math.max(100,(prefsOf(c.uid).take.min||0)*100)
  let line=null
  // 顺路合单（别家的单）：对方手上正好有一单同一个取件点或同一个送达点，一起带，这单省 1 分
  if(s.route&&c.terms.n-100>=low){
   c.terms.n-=100;c.bundle='route';c.route=s.route
   line=()=>post(k,pal(c.uid),pal(k.uid),'task.bundle','input-required',{route:s.route.why,points:c.terms.n,off:100,price:{old:c.terms.n+100,new:c.terms.n},reason:c.reason,mood:'wink'},say('route',theirTone,{why:s.route.why,n:fee(c.terms.n),off:'1'},seed),t)
  }
  // 顺路合单（自己这一批）：这位同学另一单也在等，同一个取件点、同一个送达点或路线挨着，就一起送，这单省 1 分。
  // 合单只是说法：两单仍各自确认、各自冻结，账本按单记；拆开的两个数加起来就是合计。
  if(!line&&k.v.batch)for(const r of all("SELECT id FROM pal_task WHERE uid=? AND state='asking' AND id<>?",k.uid,k.id)){
   const j=load(r.id);if(!j||j.v.batch!==k.v.batch)continue
   const cj=j.v.cands.find(x=>x.uid===c.uid&&x.answer==='wait'&&x.terms&&!x.bundle);if(!cj)continue
   const off=c.terms.n-100>=low?100:0;c.terms.n-=off
   const why=bundleWhy(j.v,k.v),total=cj.terms.n+c.terms.n,split=[{task:j.id,item:j.v.item,color:j.v.color,n:cj.terms.n},{task:k.id,item:k.v.item,color:k.v.color,n:c.terms.n}]
   line=()=>post(k,pal(c.uid),pal(k.uid),'task.bundle','input-required',{split,points:total,off,why,price:off?{old:total+off,new:total}:undefined,reason:c.reason,mood:'wink'},say('bundle',theirTone,{a:j.v.item,b:k.v.item,why,n:fee(total),off:off?fee(off):''},seed),t)
   c.bundle=j.id;cj.bundle=k.id;save(j)
   break
  }
  // 加分、晚一点：一句话说完
  if(!line&&(c.terms.n>k.v.n||c.terms.time!==k.v.time)){
   const fee_=c.terms.n>k.v.n,time_=c.terms.time!==k.v.time
   const why=fee_?up.list.map(x=>x.key==='min'?'主人最低要 '+fee((prefsOf(c.uid).take.min||0)*100)+' 分':BUMP_SAY[x.key]||x.text).join('，'):''
   const when=time_?(s.later?'主人 '+s.later+' 才有空':k.v.time+' 有点赶'):''
   const body={ask:[...(fee_?['fee']:[]),...(time_?['time']:[])],points:c.terms.n,mood:fee_?'wink':'think',
    ...(fee_?{price:{old:k.v.n,new:c.terms.n},reason:c.reason,why:up.list.map(x=>x.text).join('，')}:{}),
    ...(time_?{by:c.terms.time,time:{old:k.v.time,new:c.terms.time},later:s.later}:{})}
   line=()=>post(k,pal(c.uid),pal(k.uid),'task.counter','input-required',body,counterSay(theirTone,{why,k:fee_?fee(c.terms.n-k.v.n):'',when,by:time_?c.terms.time:''}),t)
  }
  // 能接：一句话，一半带一句真事（离取件点近、今天跑了几单、合作过）
  if(!line){
   const facts=[...(s.meters!=null&&s.meters<=300?['离'+k.v.from+band(s.meters)]:[]),ld.today?'今天跑了 '+ld.today+' 单':'今天还没跑单',...(partnersOf(c.uid).includes(k.uid)?['老熟人了']:[])]
   const fact=seed%2?facts[(seed>>1)%facts.length]:''
   line=()=>post(k,pal(c.uid),pal(k.uid),'task.chat','working',{ok:true,mood:'happy'},say('okLine',theirTone,{fact},seed>>2),t)
  }
  line()
  post(k,pal(c.uid),owner(c.uid),'owner.ask','input-required',{points:c.terms.n,by:c.terms.time,meet:{at:plan.at,place:plan.spot},reason:c.reason,mood:'hi'},say('ask',pb,{...view(k,c.terms.n,c.terms.time),extra:askExtra(c,plan,false)},seed),t)
 }
 // ---- 模型这一边：一轮一次写 ----
 // 这些是对方主人自己明说的“别来问”（暂停、屏蔽、只接熟人、手上有单、今天接够），不交给模型，程序直接婉拒
 const HARD=['pause','block','known','busy','daily']
 // 派单主人还能出多少（账本硬规矩）：单笔上限、今天还剩多少。没有后台上限时按平台单笔 50
 function room(k,t){
  const L=desk.limit?desk.limit(k.uid):null
  if(!L)return {cap:5000,left:null}
  let s;try{s=space(k.sid,k.uid,k.role)}catch{return {cap:0,left:0}}
  const used=Object.values(s.orders).reduce((v,o)=>v+(o.a===k.role&&day(o.at)===day(t)&&o.state!=='back'?o.n:0),0)
  return {cap:Math.min(5000,L.cap),left:Math.max(0,L.daily-used)}
 }
 const fits=(k,n,t,r=room(k,t))=>Number.isInteger(n)&&n%100===0&&n>=100&&n<=r.cap&&(r.left==null||n<=r.left)
 // 同一批里另一单也在等这位同学回话，就可以提合单
 function bundleWith(k,c){
  if(!k.v.batch)return null
  for(const r of all("SELECT id FROM pal_task WHERE uid=? AND state='asking' AND id<>?",k.uid,k.id)){
   const j=load(r.id);if(!j||j.v.batch!==k.v.batch)continue
   const cj=j.v.cands.find(x=>x.uid===c.uid&&x.answer==='wait'&&x.terms&&!x.bundle);if(cj)return {j,cj}
  }
  return null
 }
 // 交给模型的真实情况：名字地点都换成代号；不发性别、联系方式
 function roundJob(k,r,advice,t){
  const book=codebook(),A=book.code(nick(k.uid),'A'),L=x=>book.code(x,'L')
  const from=L(k.v.from),to=L(k.v.to),codes={},pals=[]
  for(const c of r?k.v.cands.filter(x=>x.round===r):[]){
   const s=screen(k.v,k.uid,c.uid,t);if(HARD.includes(s.code))continue
   const code=book.code(c.name,'B');codes[c.uid]=code
   const pb=prefsOf(c.uid).take,ld=busy(c.uid,t),trip=(s.meters??600)+(dist(places.get(k.v.from),places.get(k.v.to))||0),up=bump(k.v,c.uid,s,t),bw=bundleWith(k,c),plan=meetPlan(k,c,s,t)
   pals.push({code,style:styleOf(c.uid,book),distance_to_pickup:band(s.meters),trip:trip>700?'路远':trip>400?'中等':'路近',ran_today:ld.today,worked_with_sender:partnersOf(c.uid).includes(k.uid),
    owner_rules:{min_points:pb.min,free_now:s.code!=='time'&&!s.later,free_from:s.later||'',radius_meters:pb.radius||null,daily_limit:pb.daily||null},
    meet:{pickup_at:plan.pick,handover_at:plan.at,place:plan.spot,sender_free:plan.free},
    raise_reasons:up.list.map(x=>({key:x.key,text:x.text})),max_points:(up.list.length?k.v.n+BUMP:k.v.n)/100,
    program_plan:{verdict:s.code?reasons[s.code]:'可以接',points:up.n/100,time:s.terms.time},
    route:s.route?{why:s.route.why}:null,
    bundle_with:bw?{item:bw.j.v.item,points:bw.cj.terms.n/100,why:bundleWhy(bw.j.v,k.v)}:null})
  }
  for(const p of places.keys())if(k.v.item.includes(p))L(p)
  for(const p of pals){
   if(p.bundle_with){for(const x of places.keys())if(p.bundle_with.item.includes(x))L(x);p.bundle_with.item=book.mask(p.bundle_with.item);p.bundle_with.why=book.mask(p.bundle_with.why)}
   p.meet.place=book.mask(p.meet.place);if(p.route)p.route.why=book.mask(p.route.why)
   for(const x of p.raise_reasons)x.text=book.mask(x.text)
  }
  const asked=k.v.cands.filter(c=>c.round&&c.round!==r),wants=asked.filter(c=>c.answer==='no'&&c.terms&&c.terms.n>k.v.n).map(c=>c.terms.n/100),rm=room(k,t)
  const input={round:r,offer:{item:book.mask(k.v.item),type:k.v.cat,from,to,by:k.v.time,points:k.v.n/100},
   sender:{code:A,style:styleOf(k.uid,book),single_cap:rm.cap/100,daily_left:rm.left==null?rm.cap/100:rm.left/100},
   pals,advice_allowed:!!advice,history:{asked_before:asked.length,said_no:asked.filter(c=>c.answer==='no').length,wanted_more:wants,not_asked_yet:k.v.cands.filter(c=>!c.round).length}}
  return {book,codes,input}
 }
 // 交出去：等的时候页面显示“豚豚在想…”；回来（或出错、超时）再整轮放出
 function think(k,t,r,advice){
  const job=roundJob(k,r,advice,t),th={id:randomBytes(6).toString('hex'),round:r,advice:!!advice,at:t}
  if(!job.input.pals.length&&!advice){settle(k,th,null,null,t);return}
  k.v.thinking=th
  const q={kind:'pal-round',instructions:roundRules,input:job.input,schema:roundSchema,timeout:THINK}
  Promise.resolve().then(()=>astra.ask(q)).catch(()=>null).then(out=>land(k.id,th.id,out,job))
 }
 function land(id,thid,out,job){
  try{txn(()=>{
   const k=load(id);if(!k||k.v.thinking?.id!==thid)return
   const th=k.v.thinking;delete k.v.thinking
   if(k.state==='asking')settle(k,th,out,job,Date.now())
   save(k)
  })}catch(e){console.error('pal land',e.message)}
 }
 // 把模型写好的一轮放进对话；哪只豚豚不行就这只用程序的
 function settle(k,th,out,job,t){
  const res=job&&readRound(out)
  if(th.advice)adviceFrom(k,res?.advice,job,th,t)
  if(!th.round)return
  const now=k.v.cands.filter(x=>x.round===th.round&&x.answer==='think')
  // 开口只说一次（D-041）：模型写的那句过一遍再用，不行就用程序的
  const said=res?.offer&&job?safeLine(res.offer,'offer','mine',k.uid,job.book,null,[k.v.item,k.v.from,k.v.to,spotName(k.v.to)]):null
  offerOnce(k,now,t,said&&said.trim()&&said.length<=80?said:null)
  for(const c of now){
   c.answer='wait';c.at=t
   const d=res&&job.codes[c.uid]&&res.pals.find(x=>x.code===job.codes[c.uid])
   if(!(d&&talkModel(k,c,d,job,t)))talkProgram(k,c,t)
  }
 }
 // 一只对方豚豚按模型写的谈；返回 false 表示这只不合硬规矩，退回程序。
 // 硬规矩（D-029）：我的豚豚不还价；对方多要必须用程序给的理由，最多加 2 分；少收只有合单，最多少 1 分；交接时间地点按程序算的。
 // D-041：对方豚豚只回一句（模型写了几句也只用一句），消息种类按真实情况由程序定，话用模型的。
 function talkModel(k,c,d,job,t){
  const s=screen(k.v,k.uid,c.uid,t)
  if(HARD.includes(s.code)||!['ask_owner','decline'].includes(d.act)||!Array.isArray(d.lines))return false
  const yes=d.act==='ask_owner',n=Number.isInteger(d.points)?d.points*100:NaN,time=yes?d.time:k.v.time
  const up=bump(k.v,c.uid,s,t),allowed=up.list.map(x=>x.key),bw=yes&&d.bundle?bundleWith(k,c):null,route=yes&&d.bundle&&s.route&&!bw?s.route:null
  if(yes&&(!fits(k,n,t)||!tm(time)))return false
  if(yes&&n>k.v.n&&!(allowed.length&&n<=k.v.n+BUMP))return false
  if(yes&&n<k.v.n&&!((bw||route)&&n>=k.v.n-100))return false
  // 只挑对方豚豚的一句：有加分、合单、婉拒的那句优先
  const theirs=d.lines.filter(x=>x&&x.who==='theirs'&&LINE_KINDS.includes(x.kind)&&typeof x.text==='string'&&x.text.trim())
  const want=!yes?['decline']:(bw||route)?['bundle']:n>k.v.n?['counter']:time!==k.v.time?['later','counter']:['chat','screen','meet']
  const x=theirs.find(y=>want.includes(y.kind))||(yes&&n===k.v.n&&time===k.v.time?theirs[0]:null)
  if(!x)return false
  const text=safeLine(x.text,x.kind,'theirs',c.uid,job.book,s.meters,[k.v.item,k.v.from,k.v.to,spotName(k.v.to),bundleWith(k,c)?.j.v.item].slice(0,8))
  if(text===null||!text.trim()||text.length>80)return false
  // 句子里说的积分就是真实报价：写了数就要等于这只最后的积分
  if(yes&&n>k.v.n&&Number.isInteger(x.points)&&x.points>0&&x.points*100!==n)return false
  const said=d.owner_text?job.book.unmask(d.owner_text):''
  if(said===null)return false
  const pb=persona(c.uid),me=pal(k.uid),them=pal(c.uid),plan=meetPlan(k,c,s,t)
  if(!yes){
   c.answer='no';c.why='pal'
   // 婉拒时说过想多要（而且有真实理由），记下来给“加价建议”用
   if(n>k.v.n&&allowed.length)c.terms={n:Math.min(n,k.v.n+BUMP),time:k.v.time}
   post(k,them,me,'task.decline','rejected',{reason:'pal',mood:'sad',ai:true},text,t)
   if(said)post(k,them,owner(c.uid),'owner.note','completed',{reason:'pal',mood:'hi',ai:true},said,t)
   return true
  }
  const off=(bw||route)&&Number.isInteger(d.bundle_off)&&d.bundle_off>0?Math.min(100,d.bundle_off*100):0
  const reason=n>k.v.n?(allowed.includes(x.reason)?[x.reason]:allowed.slice(0,1)):undefined
  if(bw){
   const split=[{task:bw.j.id,item:bw.j.v.item,color:bw.j.v.color,n:bw.cj.terms.n},{task:k.id,item:k.v.item,color:k.v.color,n}],total=split[0].n+n
   post(k,them,me,'task.bundle','input-required',{split,points:total,off,why:bundleWhy(bw.j.v,k.v),price:off?{old:total+off,new:total}:undefined,reason,mood:'wink',ai:true},text,t)
   c.bundle=bw.j.id;bw.cj.bundle=k.id;save(bw.j)
  }else if(route){
   post(k,them,me,'task.bundle','input-required',{route:route.why,points:n,off,price:off?{old:n+off,new:n}:undefined,reason,mood:'wink',ai:true},text,t)
   c.bundle='route';c.route=route
  }else if(n!==k.v.n||time!==k.v.time){
   const fee_=n>k.v.n,time_=time!==k.v.time
   post(k,them,me,'task.counter','input-required',{ask:[...(fee_?['fee']:[]),...(time_?['time']:[])],points:n,mood:fee_?'wink':'think',ai:true,
    ...(fee_?{price:{old:k.v.n,new:n},reason,why:reason.map(r=>up.list.find(y=>y.key===r)?.text||'').join('，')}:{}),
    ...(time_?{by:time,time:{old:k.v.time,new:time}}:{})},text,t)
  }else post(k,them,me,'task.chat','working',{ok:true,mood:'happy',ai:true},text,t)
  c.terms={n,time};c.meet=plan;c.counter=[...(n!==k.v.n?['fee']:[]),...(time!==k.v.time?['time']:[])]
  c.reason=reason
  post(k,them,owner(c.uid),'owner.ask','input-required',{points:n,by:time,meet:{at:plan.at,place:plan.spot},reason:c.reason,mood:'hi',ai:true},said||say('ask',pb,{...view(k,n,time),extra:askExtra(c,plan,false)}),t)
  return true
 }
 // 模型给主人出的主意；不合硬规矩（加价超上限、不是整数、后面没人还说接着问）就按程序的规矩出
 function adviceFrom(k,a,job,th,t){
  if(k.v.advice||k.v.raised)return
  const asked=k.v.cands.filter(c=>c.round&&c.answer!=='think'),wants=asked.filter(c=>c.answer==='no'&&c.terms&&c.terms.n>k.v.n),left=k.v.cands.filter(c=>!c.round).length
  const text=a&&job?job.book.unmask(a.text):null,n=a&&Number.isInteger(a.points)?a.points*100:NaN
  const good=a&&['none','raise','more','hall'].includes(a.do)&&(a.do==='none'||text)&&(a.do!=='raise'||n>k.v.n&&fits(k,n,t))&&(a.do!=='more'||left>0||th.round>0)
  if(!good){advise(k,t);return}
  if(a.do==='none')return
  const pts=a.do==='raise'?{points:n}:{}
  k.v.advice={do:a.do,...pts,at:t,count:wants.length,ai:true}
  post(k,pal(k.uid),owner(k.uid),'pal.advice','input-required',{do:a.do,...pts,from:k.v.n,count:wants.length,asked:asked.length,left,mood:'think',ai:true},text,t)
 }
 function close(k,state,why,t){
  k.state=state;delete k.v.thinking
  for(const c of k.v.cands)if(c.answer==='think')c.answer='void'
  // 谢谢没选上的几位：只说一次（D-041），派单主人看到的是一句“对 小A、小B 说”
  const rest=k.v.cands.filter(c=>['wait','yes'].includes(c.answer)&&c.uid!==k.v.winner),group=rest.length>1?'cancel:'+t:undefined
  for(const c of rest){
   c.answer='void'
   post(k,pal(k.uid),pal(c.uid),'task.cancel','canceled',{reason:state,group},say('cancel',persona(k.uid),{why}),t)
  }
 }
 function publishHall(k,t,why,ctx){
  const inner=c=>{
   const allow=rules(k.uid,c.s,k.role,k.v.n,t,c.limit)
   const ttl=[3600,1800,900,300,60].filter(x=>allow.includes(x)).find(x=>t+x*1000<=k.v.by)||Math.min(...allow)
   const q={type:'publish',consent:true,pick:k.v.from,dest:k.v.to,time:k.v.time,cat:k.v.cat,ttl,value:fee(k.v.n),title:k.v.item,byTime:(k.v.time<=hm(t)?'明天 ':'今天 ')+k.v.time}
   const id=campus.publish(c,q)
   k.oid=id;close(k,'hall','这单已经发到全校大厅了',t)
   post(k,pal(k.uid),owner(k.uid),'task.status','working',{order:id,hall:true},say('hall',persona(k.uid),{why,n:fee(k.v.n)}),t)
   return id
  }
  if(ctx)return inner(ctx)
  const s=space(k.sid,k.uid,k.role),c={sid:k.sid,uid:k.uid,role:k.role,s,t}
  const id=inner(c);persist(k.sid,s);return id
 }
 // 派单这边的豚豚主动给主人出主意（一单只出一次）。电脑不在线时按程序：问过的人里有 2 位以上嫌积分少、最后都没接，就建议加到他们要的最低数。
 // 只是建议：主人点「好，加到 X 积分」才改；加价范围仍按 D-013（最多比原价高 5，单笔不超过 50）。
 function advise(k,t){
  if(k.v.advice||k.v.raised)return false
  const n0=k.v.n0||k.v.n,cap=Math.min(n0+500,5000)
  const asked=k.v.cands.filter(c=>c.round),wants=asked.filter(c=>c.answer==='no'&&c.terms&&c.terms.n>k.v.n).map(c=>c.terms.n)
  if(wants.length<2)return false
  const to=Math.min(cap,Math.min(...wants))
  // 程序的规矩：电脑不在线、或模型出的主意不合硬规矩时用（电脑在线时主意由模型出，见 adviceFrom）
  const p=persona(k.uid),left=k.v.cands.filter(c=>!c.round).length
  const pick=adviceRule({asked:asked.length,wants:wants.length,left,canRaise:to>k.v.n})
  const d={asked:asked.length,k:wants.length,n:fee(k.v.n),want:[...new Set(wants)].sort((x,y)=>x-y).map(fee).join('～'),to:fee(to)}
  const text=pick==='raise'?say('advice',p,d):pick==='more'?say('adviceMore',p,{asked:asked.length,w:wants.length,k:left}):say('adviceHall',p,{})
  k.v.advice={do:pick,...(pick==='raise'?{points:to}:{}),at:t,count:wants.length}
  post(k,pal(k.uid),owner(k.uid),'pal.advice','input-required',{do:pick,...(pick==='raise'?{points:to}:{}),from:k.v.n,count:wants.length,asked:asked.length,left,mood:'think'},text,t)
  return true
 }
 // 主人点了「好，加到 X 积分」：改这单的积分，把嫌少的那几位重新排到前面再问一次
 function raise(k,uid,t){
  const a=k.v.advice
  valid(a&&a.do==='raise','豚豚没有这个建议了，请刷新')
  const n0=k.v.n0||k.v.n
  valid(!k.v.thinking,'豚豚还在想，等它说完再点')
  valid(a.points>k.v.n&&(a.ai||a.points<=Math.min(n0+500,5000)),'加价超出了规矩')
  const s=space(k.sid,uid,k.role);canpay(s,k.role,a.points,t);rules(uid,s,k.role,a.points,t)
  k.v.n0=n0;k.v.n=a.points;k.v.raised=true;delete k.v.advice
  const again=k.v.cands.filter(c=>c.answer==='no'&&c.terms&&c.terms.n<=a.points)
  for(const c of again){
   c.round=0;c.answer=undefined;c.terms=undefined;c.counter=undefined;c.raised=true
   // 不把上一轮的拒绝理由、额外费用或交接时间交给新一轮。
   delete c.why;delete c.reason;delete c.sub;delete c.meet;delete c.simulated
  }
  k.v.cands=[...again,...k.v.cands.filter(c=>!again.includes(c))]
  post(k,owner(uid),pal(uid),'owner.reply','working',{raise:true,points:a.points},'好，加到 '+fee(a.points)+' 积分',t)
  post(k,pal(uid),owner(uid),'task.status','working',{raise:a.points,mood:'happy'},say('raised',persona(uid),{n:fee(a.points),names:again.map(c=>c.name).join('、')}),t)
  nextRound(k,t)
 }
 // 一只任务往前走：模拟同学回话、下一轮、到点进大厅、同意过期。
 // 选人只对这一次邀请有效。旧数据没有轮次时，也要核对是否早于本次邀请。
 function chosenNow(c){
  const h=c.chosen
  return !!(c.answer==='wait'&&h&&c.terms&&h.n===c.terms.n&&h.time===c.terms.time&&
    Number.isSafeInteger(h.at)&&h.at>=c.at&&(h.round===undefined||h.round===c.round)&&
    (h.invitedAt===undefined||h.invitedAt===c.at))
 }
 const replyUntil=c=>chosenNow(c)?c.chosen.at+CHOSEN_IDLE:c.at+IDLE
 const chosenMark=c=>c.answer==='yes'?!!c.chosen:chosenNow(c)
 function step(k,t){
  if(k.state!=='asking')return false
  let changed=false
  for(const c of k.v.cands){
   if(c.answer==='yes'&&c.at+YES<=t){c.answer='expired';changed=true}
   if(c.answer==='wait'&&!k.v.thinking&&!(simOn&&prefsOf(c.uid).sim)&&replyUntil(c)<=t){drop(k,c,'idle',t);changed=true}
   if(simOn&&c.answer==='wait'&&prefsOf(c.uid).sim){
    const h=parseInt(k.id.slice(0,6),16)+c.uid*7919
    if(t>=c.at+2500+(h%6)*1000){
     // 主人加了价再来问的，模拟同学更愿意接一点
     const mood=(prefsOf(c.uid).mood??0.6)+(c.raised?0.4:0)
     answer(k,c,(h%100)/100<mood?'yes':'no',t,true);changed=true
    }
   }
  }
  if(k.v.thinking){
   if(t-k.v.thinking.at<THINK+15000){if(changed)save(k);return changed}
   const th=k.v.thinking;delete k.v.thinking;settle(k,th,null,null,t);changed=true
  }
  const yes=k.v.cands.some(c=>c.answer==='yes')
  const current=k.v.cands.filter(c=>c.round)
  // 这一轮都回了“没空”才问下一批最近的；有人一直不回就等着，由主人点“再问 3 个”或“发到大厅”。
  if(!yes&&current.every(c=>c.answer!=='wait')&&astra.online()){
   // 电脑在线：主意也交给模型，和下一轮一起写；后面没人了就单独问一次主意
   const can=!k.v.advice&&!k.v.raised&&k.v.cands.some(c=>c.round&&c.answer==='no')
   if(nextRound(k,t,can))changed=true
   else if(can&&!k.v.adviceAsked){k.v.adviceAsked=true;think(k,t,0,true);changed=true}
   else if(!k.v.advice&&!k.v.thinking&&!k.v.cands.some(c=>c.answer==='wait')){
    const why='能问的 '+k.v.cands.length+' 位都没空'
    close(k,'none',why,t);post(k,pal(k.uid),owner(k.uid),'task.status','input-required',{hall:false},say('none',persona(k.uid),{why}),t)
    changed=true
   }
  }else if(!yes&&current.every(c=>c.answer!=='wait')){
   if(advise(k,t))changed=true
   if(nextRound(k,t))changed=true
   // 豚豚刚给主人出了主意（加价、发大厅）还没点：先别说“没找到人”，等主人决定
   else if(!k.v.advice&&!k.v.cands.some(c=>c.answer==='wait')){
    const why='能问的 '+k.v.cands.length+' 位都没空'
    close(k,'none',why,t);post(k,pal(k.uid),owner(k.uid),'task.status','input-required',{hall:false},say('none',persona(k.uid),{why}),t)
    changed=true
   }
  }
  if(changed)save(k)
  return changed
 }
 // 找替补（D-029）：答应了的人点“来不了”，或者被问了一直不回，豚豚替他婉拒，再自动去问下一位（这一轮只问 1 位）。
 // 已经有人答应时不再找替补；豚豚还在想的时候先不动，等想完再说。
 function drop(k,c,why,t){
  const pb=persona(c.uid)
  c.answer='no';c.why=why;c.at=t;delete c.chosen
  if(why==='drop')post(k,owner(c.uid),pal(c.uid),'owner.reply','working',{accept:false,drop:true},'临时来不了了',t)
  else post(k,pal(c.uid),owner(c.uid),'owner.note','completed',{reason:'idle',mood:'hi'},'你一直没回，我先替你婉拒了「'+k.v.item+'」',t)
  post(k,pal(c.uid),pal(k.uid),'task.decline','rejected',{reason:why,mood:'sad'},say('decline',pb,{why:reasons[why]},c.uid+t),t)
  if(k.v.thinking||k.v.cands.some(x=>x.answer==='yes'))return
  if(!nextRound(k,t,false,{c,why}))post(k,pal(k.uid),owner(k.uid),'task.status','working',{sub:{out:'pal:'+c.uid,none:true},mood:'sad'},c.name+(why==='drop'?'来不了':'一直没回')+'，附近能问的都问过了',t)
 }
 function answer(k,c,value,t,sim=false){
  if(value!=='yes'||!chosenNow(c))delete c.chosen
  c.answer=value;c.at=t;c.simulated=sim||undefined
  const pb=persona(c.uid),terms=c.terms||{n:k.v.n,time:k.v.time}
  if(value==='yes'){
   // 重新确认同一份邀请，答应率只计一次。
   if(!c.rebid)run('INSERT INTO pal_stat(uid,asked,yes) VALUES(?,0,1) ON CONFLICT(uid) DO UPDATE SET yes=yes+1',c.uid)
   post(k,owner(c.uid),pal(c.uid),'owner.reply','working',{accept:true,points:terms.n,by:terms.time,meet:true,simulated:sim||undefined},sim?'（模拟同学）愿意接':'愿意接：'+terms.time+' 前送到'+k.v.to+'，收 '+fee(terms.n)+' 积分，当面交接',t)
   post(k,pal(c.uid),pal(k.uid),'task.accept','working',{points:terms.n,by:terms.time,place:k.v.to},say('accept',pb,{...view(k,terms.n,terms.time)},c.uid+t),t)
   const pre=c.sub?c.sub.name+(c.sub.why==='drop'?'来不了':'一直没回')+'，已改请'+c.name+'，':''
   // 主人先选过这位：接着就自动派单（handle 的 answer），不再叫主人点「确认派单」
   if(!c.chosen)post(k,pal(k.uid),owner(k.uid),'owner.ask','input-required',{candidate:'pal:'+c.uid,points:terms.n,by:terms.time,meet:c.meet?{at:c.meet.at,place:c.meet.spot}:undefined,reason:c.reason,sub:c.sub?{out:'pal:'+c.sub.out}:undefined},say('report',persona(k.uid),{...view(k,terms.n,terms.time),b:c.name,pre,extra:askExtra(c,c.meet,true)}),t)
  }else{
   c.why=c.why||'owner'
   post(k,owner(c.uid),pal(c.uid),'owner.reply','working',{accept:false,simulated:sim||undefined},sim?'（模拟同学）这次没空':'这次没空',t)
   post(k,pal(c.uid),pal(k.uid),'task.decline','rejected',{reason:'owner'},say('decline',pb,{why:reasons.owner},c.uid+t),t)
  }
 }
 setInterval(()=>{
  const t=Date.now()
  for(const r of all("SELECT id FROM pal_task WHERE state='asking'")){
   try{txn(()=>{const k=load(r.id);if(k)step(k,t)})}catch(e){console.error('pal step',e.message)}
  }
 },1000).unref()
 // ---- 给页面的数据 ----
 function msgs(task,uid,all_=false){
  // 派单主人看全过程，但别家豚豚跟它自己主人说的话不给（D-041：太磨叽，主人只看豚豚之间的一来一回）
  const list=all('SELECT v FROM pal_msg WHERE task=? ORDER BY seq',task).map(r=>JSON.parse(r.v)).filter(m=>m.from.uid===uid||m.to.uid===uid||all_&&!(m.to.kind==='owner'&&m.to.uid!==uid))
  const k=load(task),nm=k?names(k.uid,k.v.cands.map(c=>c.uid),uid):new Map(),who=x=>nm.get(x.uid)||x.name
  const out=list
   .map(m=>({seq:m.seq,at:m.at,type:m.type,state:m.state,text:m.text,from:{tone:m.from.tone,voice:m.from.voice,agent:m.from.agent,kind:m.from.kind,name:who(m.from),me:m.from.uid===uid},to:{agent:m.to.agent,kind:m.to.kind,name:who(m.to),me:m.to.uid===uid},body:m.body}))
  // 一句话对几位说的（D-041，body.group）：派单主人这边合成一句，to.name 写“小A、小B、小C”，body.to 是这几位
  const first=new Map(),merged=[]
  for(const m of out){
   const g=m.body?.group
   if(!g){merged.push(m);continue}
   const f=first.get(g)
   if(!f){const x={...m,to:{...m.to,group:true},body:{...m.body,to:[m.to.agent]}};first.set(g,x);merged.push(x);continue}
   f.to.name+='、'+m.to.name;f.body.to.push(m.to.agent)
  }
  for(const x of first.values())if(x.body.to.length<2){x.to.group=undefined}
  return merged
 }
 function orderOf(k){
  if(!k.oid)return null
  const r=get('SELECT c.sid,c.winner,json_extract(s.data,\'$.orders."\'||?||\'"\') AS o FROM campus c JOIN space s ON s.id=c.sid WHERE c.id=?',String(k.oid),k.oid-1000000)
  const o=r&&JSON.parse(r.o||'null')
  if(!o)return null
  const s=JSON.parse(get('SELECT data FROM space WHERE id=?',r.sid).data)
  return {o,winner:r.winner,events:s.events.filter(e=>e.id===o.id&&e.kind!=='campusIncome').map(e=>({t:e.t,kind:e.kind,n:e.n}))}
 }
 // 看看能不能合单省分（替代“再砍一分”，D-029）：这位同学已经答应，而且也在等我这一批里另一单（或手上正有一单顺路），
 // 就问他合着送、这单省 1 分。同一位只问一次；不能合单就不给这个按钮。
 function mergeOffer(k,c,t){
  if(k.state!=='asking'||k.v.thinking||!c||c.answer!=='yes'||c.at+YES<=t||c.bundle||c.rebid||!c.terms)return null
  const n=c.terms.n-100
  if(!Number.isSafeInteger(n)||n<Math.max(100,prefsOf(c.uid).take.min*100))return null
  let why=''
  if(k.v.batch)for(const r of all("SELECT id FROM pal_task WHERE uid=? AND state='asking' AND id<>?",k.uid,k.id)){
   const j=load(r.id);if(!j||j.v.batch!==k.v.batch)continue
   if(j.v.cands.some(x=>x.uid===c.uid&&['wait','yes'].includes(x.answer)&&!x.bundle)){why=bundleWhy(j.v,k.v);break}
  }
  return why?{n,time:c.terms.time,why}:null
 }
 // 换一样（D-029）：接单的同学在店里点“卖完了/没有这个”。同一个地方有合主人口味的就直接换、积分不变，换完告诉主人；
 // 要换地方取就先问主人；都没有就告诉主人在订单里说一声。菜和口味从食堂模块来（只看派单主人自己的忌口）。
 let canteen=null
 const kindOf=item=>/面|粉|米线|饺/.test(item)?'面':/饭/.test(item)?'饭':/汤|粥/.test(item)?'汤':''
 function swapPlan(k){
  // 只有带餐能换一样；取快递、借书这些没有就是没有，告诉主人
  if(!canteen||k.v.cat!=='带餐')return {}
  const want=kindOf(k.v.item),tasteNo=taste(k.uid).no,rule=tasteNo.map(x=>canteen.AVOID[x]?.name).filter(Boolean).join('、')
  const pick=q=>{try{return canteen.suggest(k.uid,q).picks.filter(d=>!k.v.item.includes(d.name)&&d.name!==k.v.item)}catch{return []}}
  const here=places.has(k.v.from)?(want&&pick({canteen:k.v.from,want:[want]})[0])||pick({canteen:k.v.from})[0]:null
  if(here)return {same:true,next:here,rule}
  const other=(want&&pick({want:[want]})[0])||pick({})[0]
  if(!other)return {rule}
  const a=places.get(k.v.from),b=places.get(other.site),to=places.get(k.v.to)
  const m=Math.max(50,Math.round(((dist(a,b)||0)+(dist(b,to)||0)-(dist(a,to)||0))/50)*50)
  return {same:false,next:other,m,rule}
 }
 function swap(k,uid,why,t){
  valid(k.state==='booked'&&k.v.winner===uid,'这单不是你在送')
  const r=orderOf(k);valid(r&&r.o.state==='taken','这单已经送达或结束了')
  valid(k.v.swap?.state!=='ask','豚豚已经在问主人了，等一下')
  const said={soldout:'卖完了',missing:'没有了'}[why];valid(said,'请选卖完了还是没有这个')
  const old=k.v.item,me=pal(uid),mine=pal(k.uid),p=persona(k.uid)
  post(k,owner(uid),me,'owner.reply','working',{swap:why},'「'+old+'」'+said,t)
  post(k,me,mine,'task.swap','input-required',{kind:'need',why,item:old,mood:'sad'},say('swapNeed',persona(uid),{place:k.v.from,item:old,why:said}),t)
  const plan=swapPlan(k),rule=plan.rule
  if(plan.same){
   k.v.item0=k.v.item0||old;k.v.item=plan.next.name;k.v.swap={state:'done',old,next:plan.next.name,why,at:t}
   post(k,mine,me,'task.swap','working',{kind:'done',old,next:plan.next.name,rule,mood:'happy'},say('swap',p,{rule:rule?'主人说过'+rule+'，':'',next:plan.next.name}),t)
   post(k,mine,owner(k.uid),'owner.note','completed',{swap:{old,next:plan.next.name,rule},mood:'hi'},say('swapTell',p,{old,why:said,rule:rule?'你说过'+rule+'，':'',next:plan.next.name}),t)
  }else if(plan.next){
   k.v.swap={state:'ask',old,next:plan.next.name,site:plan.next.site,m:plan.m,why,at:t}
   post(k,mine,me,'task.swap','working',{kind:'wait',mood:'think'},say('swapWait',p,{}),t)
   post(k,mine,owner(k.uid),'owner.ask','input-required',{swap:{old,next:plan.next.name,place:plan.next.site,meters:plan.m},mood:'think'},say('swapAsk',p,{old,why:said,place:plan.next.site,next:plan.next.name,m:plan.m}),t)
  }else{
   k.v.swap={state:'none',old,why,at:t}
   post(k,mine,me,'task.swap','working',{kind:'none',mood:'sad'},'没有合适的可换，我告诉主人一声。',t)
   post(k,mine,owner(k.uid),'owner.ask','input-required',{swap:{old,none:true},mood:'sad'},k.v.cat==='带餐'?say('swapNone',p,{old,why:said}):'「'+old+'」'+said+'，在订单里跟对方说一声吧。',t)
  }
 }
 function brief(k,uid){
  const mine=k.uid===uid
  const c=k.v.cands.find(x=>x.uid===uid),nm=mine?names(k.uid,k.v.cands.map(x=>x.uid)):null
  return {id:k.id,state:k.state,mine,at:k.at,batch:k.v.batch||'',color:k.v.color||0,oid:k.oid||0,item:k.v.item,cat:k.v.cat,from:k.v.from,to:k.v.to,time:k.v.time,n:k.v.n,by:k.v.by,hall:k.v.hall,start:k.v.start,round:k.v.round,thinking:mine&&!!k.v.thinking,more:mine?k.v.cands.filter(c=>!c.round).length:0,
   a:nick(k.uid),skipped:mine?k.v.skipped:undefined,advice:mine?k.v.advice:undefined,n0:k.v.n0||k.v.n,bundle:k.v.cands.find(x=>x.uid===uid)?.bundle,
   cands:mine?k.v.cands.filter(x=>x.round).map(x=>({agent:'pal:'+x.uid,name:nm.get(x.uid)||x.name,sim:x.sim,why:x.why,score:x.score,round:x.round,answer:x.answer,terms:x.terms,at:x.at,reason:x.answer==='no'?reasons[x.why]||'':undefined,
    merge:mergeOffer(k,x,Date.now())||undefined,rebid:x.rebid,meet:x.meet,chosen:chosenMark(x)?true:undefined,bump:x.reason?.map(r=>BUMPS[r]),bundle:x.bundle?(x.bundle==='route'?'route':'batch'):undefined,sub:x.sub?{name:nm.get(x.sub.out)||x.sub.name,why:x.sub.why}:undefined})):undefined,
   me:c?{answer:c.answer,terms:c.terms,at:c.at,round:c.round,rebid:c.rebid,meet:c.meet,bump:c.reason?.map(r=>BUMPS[r]),chosen:chosenMark(c)?true:undefined}:undefined,
   swap:k.v.swap,item0:k.v.item0,
   winner:k.v.winner?nick(k.v.winner):'',
   talk:msgs(k.id,uid,mine)}
 }
 // 换一样过的单：订单卡片、订单详情顶上写“已换成 X”（D-029）。不改订单原记录和账本；
 // 不看日期（talks 只给 7 天内的），派单人和送单人都给同一份。
 function swappedOf(uid){
  const out={}
  for(const r of all('SELECT DISTINCT t.oid,t.uid,t.v FROM pal_task t LEFT JOIN pal_who w ON w.task=t.id WHERE t.oid IS NOT NULL AND (t.uid=? OR w.uid=?) AND t.v LIKE ? ORDER BY t.at DESC LIMIT 200',uid,uid,'%"swap":%')){
   const v=JSON.parse(r.v)
   if(v.swap?.state==='done'&&(r.uid===uid||v.winner===uid))out[r.oid]={old:v.item0||v.swap.old,next:v.item}
  }
  return out
 }
 function mine(uid,t){
  const rows=all('SELECT DISTINCT t.id FROM pal_task t LEFT JOIN pal_who w ON w.task=t.id WHERE (t.uid=? OR w.uid=?) AND t.at>? ORDER BY t.at DESC LIMIT 30',uid,uid,t-7*86400000)
  return rows.map(r=>load(r.id)).filter(Boolean)
 }
 // 衣橱只保存已绘制的物件。对话双方只共享名字和这些代号。
 const wardrobe={
  color:['sea','mint','rose','peach','lemon','lilac','berry','ink'],
  shape:['plain','bunny','bear','kitten','dino','angel'],
  coat:['plain','sailor','hoodie','overalls','berry','mandarin'],
  hat:['none','crown','sprout','bow','cap','beret','flower','star'],
  bag:['none','camera','satchel','shell','heart','lemon'],
  move:['float','bounce','nod','roll','kiss','sleep']
 }
 function checkedOutfit(v){
  valid(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===Object.keys(wardrobe).length,'请重新选择装扮')
  const outfit={}
  for(const [k,allowed] of Object.entries(wardrobe)){
   valid(allowed.includes(v[k]),'装扮不存在')
   outfit[k]=v[k]
  }
  return outfit
 }
 function looksOf(batch,inbox,talks){
  const agents=new Set()
  for(const k of [...batch,...inbox,...Object.values(talks)]){
   for(const c of k.cands||[])agents.add(c.agent)
   for(const msg of k.talk)for(const peer of [msg.from,msg.to])if(!peer.me&&peer.kind==='pal')agents.add(peer.agent)
  }
  const looks={}
  for(const a of agents){
   if(!/^pal:\d+$/.test(a))continue
   const p=prefsOf(Number(a.slice(4)))
   looks[a]={name:p.named?p.name:'',tone:publicTone(p),voice:publicVoice(p),outfit:p.outfit}
  }
  return looks
 }
 function me(uid,t){
  const p=prefsOf(uid),tasks=mine(uid,t)
  const known=[...new Set([...partnersOf(uid),...tasks.flatMap(k=>[k.uid,...k.v.cands.filter(c=>c.round).map(c=>c.uid)])])].filter(x=>x!==uid).slice(0,30)
  const listed=new Set([...p.take.block,...p.send.only])
  const people=[...new Set([...known,...listed])].map(x=>({id:x,name:nick(x)}))
  // 同一批的几单一起给：batch 按交代的顺序排，own 是第一单（老页面只看 own）
  const last=tasks.find(k=>k.uid===uid&&(k.state==='asking'||t-k.at<30*60000))
  const group=!last?[]:last.v.batch?tasks.filter(k=>k.uid===uid&&k.v.batch===last.v.batch).sort((x,y)=>x.v.color-y.v.color):[last]
  const batch=group.map(k=>brief(k,uid)),own=batch[0]||null
  const inbox=tasks.filter(k=>k.uid!==uid&&k.state==='asking'&&k.v.cands.some(c=>c.uid===uid&&c.answer==='wait')).map(k=>brief(k,uid))
  const promised=tasks.filter(k=>k.uid!==uid&&k.state==='asking'&&k.v.cands.some(c=>c.uid===uid&&c.answer==='yes'&&c.at+YES>t)).map(k=>brief(k,uid))
  const talks={}
  for(const k of tasks)if(k.oid&&(k.uid===uid||k.v.winner===uid))talks[k.oid]={...brief(k,uid),ostate:orderOf(k)?.o.state||'',runner:k.v.winner===uid}
  return {prefs:{...p,sim:undefined,hist:undefined,mood:undefined},looks:looksOf(batch,[...inbox,...promised],talks),personaName:personaName(uid),base:persona(uid),tone:publicTone(p),people,credit:creditOf(uid),own,batch,inbox,promised,talks,swapped:swappedOf(uid),habit:habit(uid,t),growth:growth(uid,last),hello:hello(uid,batch,inbox),rounds:{size:ROUND,next:'allDeclined',hall:'owner'}}
 }
 // 记得主人的习惯（只用主人自己的记录）：最近 4 周同一个星期几交代过 2 次以上同一件事，说“你每周三都点这家”；
 // 不然最近 14 天交代过 2 次以上，说“最近常让我带”。主人点「照旧」就照上次的发出去（时间过了就改成 40 分钟后）。
 function habit(uid,t){
  const rows=all('SELECT at,v FROM pal_task WHERE uid=? AND at>? ORDER BY at',uid,t-28*86400000).map(r=>({at:r.at,v:JSON.parse(r.v)}))
  const wd=x=>new Date(x+28800000).getUTCDay(),today=wd(t),by={}
  for(const r of rows){const key=(r.v.item0||r.v.item)+'|'+r.v.from+'|'+r.v.to;(by[key]=by[key]||[]).push(r)}
  let best=null
  for(const list of Object.values(by)){
   const week=new Set(list.filter(r=>wd(r.at)===today).map(r=>day(r.at))).size,recent=list.filter(r=>r.at>t-14*86400000).length
   const score=week>=2?100+week:recent>=2?recent:0
   if(score&&(!best||score>best.score))best={score,list,week}
  }
  if(!best)return null
  const v=best.list[best.list.length-1].v
  let time=v.time0||v.time
  const d=deadline(time,t);if(d-t<20*60000||d-t>12*3600000)time=hm(Math.ceil((t+40*60000)/300000)*300000)
  return {item:v.item0||v.item,cat:v.cat,from:v.from,to:v.to,fee:fee(v.n0||v.n),time,count:best.list.length,weekly:best.week>=2?'周'+'日一二三四五六'[today]:''}
 }
 // 豚豚的成长：帮主人办成几件事（派出去成交的 + 自己接到的），到数解锁新表情；心情跟着最近一单走
 const LEVELS=[[1,'happy','开心跳'],[3,'star','星星眼'],[6,'cool','小墨镜'],[10,'crown','小皇冠']]
 function growth(uid,last){
  const done=(get("SELECT count(*) n FROM pal_task WHERE uid=? AND state='booked'",uid)?.n||0)+(get("SELECT count(*) n FROM pal_task WHERE json_extract(v,'$.winner')=?",uid)?.n||0)
  const got=LEVELS.filter(x=>done>=x[0]),next=LEVELS.find(x=>done<x[0])
  const mood=!last?'hi':{asking:'think',booked:'happy',none:'sad',hall:'wink'}[last.state]||'hi'
  return {done,level:got.length,unlocked:got.map(x=>({mood:x[1],name:x[2]})),next:next?{need:next[0]-done,name:next[2],mood:next[1]}:null,mood}
 }
 // 主人一打开，豚豚先汇报一句
 function hello(uid,batch,inbox){
  const p=persona(uid),live=batch.filter(b=>b.state==='asking')
  if(live.length){
   const asked=live.flatMap(b=>b.cands).length,yes=live.flatMap(b=>b.cands).filter(c=>c.answer==='yes').length,wait=live.flatMap(b=>b.cands).filter(c=>c.answer==='wait').length
   return {text:say('hello',p,{asked,yes,wait}),mood:yes?'happy':'think'}
  }
  if(inbox.length)return {text:say('helloIn',p,{k:inbox.length}),mood:'wink'}
  return null
 }
 // ---- 16 号日记：按真实记录写，口吻跟主人选的性格 ----
 const diaryLines={
  start:{yuan:d=>`${d.t}，主人说想要「${d.item}」，我立刻冲出去找人啦！`,wen:d=>`${d.t}，主人交代：${d.item}，${d.by}前送到${d.to}，跑腿费 ${d.n} 积分。`,meng:d=>`${d.t}，主人说想要「${d.item}」，我抱着任务卡出门啦～`},
  got:{yuan:d=>`${d.t}，${d.a}的豚豚跑来问主人：${d.item}，${d.n} 积分！`,wen:d=>`${d.t}，${d.a}的豚豚来询问：${d.item}，${d.n} 积分。`,meng:d=>`${d.t}，${d.a}家的豚豚来敲门，问主人能不能帮忙带「${d.item}」～`},
  skip:{yuan:d=>`有 ${d.k} 位不合主人的规矩，我就没去打扰！`,wen:d=>`按主人规则，${d.k} 位未询问。`,meng:d=>`有 ${d.k} 位不合规矩，就没去吵他们啦`},
  round:{yuan:d=>`第 ${d.r} 轮问了${d.names}。`,wen:d=>`第 ${d.r} 轮询问：${d.names}。`,meng:d=>`第 ${d.r} 轮问了问${d.names}。`},
  no:{yuan:d=>`${d.b}的豚豚说${d.why}，没关系，下一个！`,wen:d=>`${d.b}：${d.why}。`,meng:d=>`${d.b}那边${d.why}，呜…`},
  counter:{yuan:d=>`${d.b}的豚豚${d.why?'说'+d.why+'，':''}想加到 ${d.n} 积分！`,wen:d=>`${d.b}${d.why?'因为'+d.why+'，':''}提出 ${d.n} 积分。`,meng:d=>`${d.b}家的豚豚${d.why?'说'+d.why+'～':''}想加到 ${d.n} 积分～`},
  meet:{yuan:d=>`提议 ${d.at} 在${d.spot}交接，先问问主人！`,wen:d=>`建议 ${d.at} 在${d.spot}交接，待本人确认。`,meng:d=>`想约 ${d.at} 在${d.spot}交接，等主人点头呀～`},
  swapped:{yuan:d=>`「${d.old}」没有了，换成「${d.next}」！`,wen:d=>`「${d.old}」没有了，换成「${d.next}」。`,meng:d=>`「${d.old}」没有了，换成「${d.next}」啦～`},
  subbed:{yuan:d=>`${d.out}来不了，我改请${d.in}！`,wen:d=>`${d.out}来不了，改请${d.in}。`,meng:d=>`${d.out}来不了，我去改请${d.in}啦～`},
  askmore:{yuan:d=>`我替主人提了个价，${d.n} 积分！`,wen:d=>`我替主人提出 ${d.n} 积分。`,meng:d=>`我替主人提议给 ${d.n} 积分～`},
  dealt:{yuan:d=>`豚豚商量到 ${d.n} 积分，先问问主人！`,wen:d=>`协商报价 ${d.n} 积分，待本人确认。`,meng:d=>`先报 ${d.n} 积分，等主人点头呀～`},
  late:{yuan:d=>`时间有点赶，提议改到${d.by}前！`,wen:d=>`提议调整到${d.by}前。`,meng:d=>`想改到${d.by}前呀～`},
  quote:{yuan:d=>`${d.i?"还有一句":"最好玩的一句"}：${d.who}说「${d.q}」！`,wen:d=>`${d.i?"另摘一句":"摘录"}：${d.who}说「${d.q}」。`,meng:d=>`${d.i?"还有一句":"记下来一句"}～${d.who}说「${d.q}」`},
  fit:{yuan:()=>`我按主人的规矩看了一遍，这单能接，就去问主人啦！`,wen:()=>`按主人规则看过，这单可以接，已去问主人。`,meng:()=>`我按主人的小规矩看了看，能接耶，就去问主人啦～`},
  screen:{yuan:d=>`我对了一遍主人的规矩：${d.checks}。`,wen:d=>`核对主人规则：${d.checks}。`,meng:d=>`我对了对主人的小规矩：${d.checks}。`},
  yes:{yuan:d=>`${d.b}答应啦！${d.n} 积分，${d.by}前送到。`,wen:d=>`${d.b}同意：${d.n} 积分，${d.by}前送达。`,meng:d=>`${d.b}答应啦嘿嘿，${d.n} 积分，${d.by}前送到～`},
  agree:{yuan:d=>`主人点了「愿意接」，我马上告诉对方！`,wen:d=>`主人确认接单，已回复对方。`,meng:d=>`主人说愿意，我开心地去回话啦～`},
  booked:{yuan:d=>`${d.t}，主人点了「确认派单」，${d.n} 积分冻结好，单号 ${d.no}！`,wen:d=>`${d.t}，主人确认派单，冻结 ${d.n} 积分，单号 ${d.no}。`,meng:d=>`${d.t}，主人确认派单啦，${d.n} 积分先冻起来，单号 ${d.no}～`},
  hall:{yuan:d=>`${d.t}，主人让我把单子发到全校大厅啦！`,wen:d=>`${d.t}，主人决定发到全校大厅，已发出。`,meng:d=>`${d.t}，主人让我把单子放到全校大厅啦～`},
  none:{yuan:d=>`${d.t}，这次没找到人，下次一定！`,wen:d=>`${d.t}，本次未找到合适的人。`,meng:d=>`${d.t}，这次没找到人，呜呜`},
  take:{yuan:d=>`${d.t}，${d.b}接单出发！`,wen:d=>`${d.t}，${d.b}开始配送。`,meng:d=>`${d.t}，${d.b}出发啦～`},
  send:{yuan:d=>`${d.t}，${d.b}说送到啦！`,wen:d=>`${d.t}，${d.b}标记送达。`,meng:d=>`${d.t}，${d.b}说送到了耶～`},
  pay:{yuan:d=>`${d.t}，主人确认收到，${d.n} 积分放给${d.b}，完美收工！`,wen:d=>`${d.t}，主人确认收到，${d.n} 积分已放给${d.b}。`,meng:d=>`${d.t}，主人收到啦，${d.n} 积分给${d.b}，好开心～`},
  paid:{yuan:d=>`${d.t}，${d.a}确认收到，${d.n} 积分进账！`,wen:d=>`${d.t}，${d.a}确认收到，入账 ${d.n} 积分。`,meng:d=>`${d.t}，${d.a}收到啦，${d.n} 积分到手～`},
  dispute:{yuan:d=>`${d.t}，有点小分歧，交给调解员啦。`,wen:d=>`${d.t}，转交调解。`,meng:d=>`${d.t}，有点小误会，请调解员帮忙看看`},
  back:{yuan:d=>`${d.t}，${d.n} 积分原路退回主人。`,wen:d=>`${d.t}，${d.n} 积分已退回。`,meng:d=>`${d.t}，${d.n} 积分退回来啦`},
  rated:{yuan:d=>`互评：主人给了 ${d.x} 星${d.y?'，收到 '+d.y+' 星':''}！`,wen:d=>`互评：给出 ${d.x} 星${d.y?'，收到 '+d.y+' 星':''}。`,meng:d=>`互评：主人给了 ${d.x} 颗星${d.y?'，还收到 '+d.y+' 颗':''}～`},
  end:{yuan:()=>`今天也是元气满满的一天！`,wen:()=>`以上。`,meng:()=>`今天也辛苦啦，抱抱主人～`}
 }
 const dsay=(kind,p,d)=>(diaryLines[kind][p]||diaryLines[kind].yuan)(d)
 function diary(k,uid){
  const p=persona(uid),mine=k.uid===uid,list=[],ts=t=>hm(t)
  const ms=all('SELECT v FROM pal_msg WHERE task=? ORDER BY seq',k.id).map(r=>JSON.parse(r.v))
  const add=(t,kind,d)=>list.push({t,text:dsay(kind,p,d)})
  const base={item:k.v.item,to:k.v.to,by:k.v.time0||k.v.time,n:fee(k.v.n0||k.v.n),a:nick(k.uid)}
  if(mine){
   add(k.at,'start',{...base,t:ts(k.at)})
   if(k.v.skipped)add(k.at,'skip',{k:k.v.skipped})
   for(const m of ms){
    if(m.type==='task.status'&&m.body.round)add(m.at,'round',{r:m.body.round,names:m.body.asked.map(a=>nick(+a.slice(4))).join('、')})
    if(m.type==='task.decline'&&m.to.uid===uid)add(m.at,'no',{b:m.from.name,why:reasons[m.body.reason]||'没空'})
    if(m.type==='task.counter'&&m.to.uid===uid&&(m.body.ask||[]).includes('fee'))add(m.at,'counter',{b:m.from.name,n:fee(m.body.points),why:(m.body.reason||[]).map(x=>BUMPS[x]).filter(Boolean).join('、')})
    if(m.type==='task.meet'&&m.from.uid===uid&&m.body.kind==='place')add(m.at,'meet',{at:m.body.at,spot:m.body.place})
    if(m.type==='task.status'&&m.body.sub?.in)add(m.at,'subbed',{out:nick(+m.body.sub.out.slice(4)),in:nick(+m.body.sub.in.slice(4))})
    if(m.type==='task.swap'&&m.body.kind==='done'&&m.from.uid===uid)add(m.at,'swapped',{old:m.body.old,next:m.body.next})
    if(m.type==='task.counter'&&m.to.uid===uid&&(m.body.ask||[]).includes('time'))add(m.at,'late',{by:m.body.by})
    if(m.type==='task.haggle'&&m.body.deal&&(m.from.uid===uid||m.to.uid===uid))add(m.at,'dealt',{n:fee(m.body.points)})
    if(m.type==='task.accept')add(m.at,'yes',{b:m.from.name,n:fee(m.body.points),by:m.body.by})
    if(m.type==='task.confirm')add(m.at,'booked',{t:ts(m.at),n:fee(m.body.points),no:'TT'+m.body.order})
    if(m.type==='task.status'&&m.body.hall)add(m.at,'hall',{t:ts(m.at)})
   }
   if(k.state==='none')add(Date.now(),'none',{t:ts(k.at)})
  }else{
   const first=ms.find(m=>m.type==='task.offer'&&m.to.uid===uid)
   if(first)add(first.at,'got',{...base,t:ts(first.at)})
   let fitted=ms.some(m=>m.type==='task.screen'&&m.from.uid===uid)
   for(const m of ms){
    if(m.from.uid!==uid&&m.to.uid!==uid)continue
    if(m.type==='task.screen'&&m.from.uid===uid&&m.body.checks)add(m.at,'screen',{checks:m.body.checks})
    // D-041 起不再发对规矩那句；能接的一句照样记成“按主人规矩看过”
    if(!fitted&&m.from.uid===uid&&(m.type==='task.chat'&&m.body?.ok||['task.counter','task.bundle'].includes(m.type))){fitted=true;add(m.at,'fit',{})}
    if(m.type==='task.counter'&&m.from.uid===uid&&(m.body.ask||[]).includes('fee'))add(m.at,'askmore',{n:fee(m.body.points)})
    if(m.type==='task.counter'&&m.from.uid===uid&&(m.body.ask||[]).includes('time'))add(m.at,'late',{by:m.body.by})
    if(m.type==='task.haggle'&&m.body.deal&&(m.from.uid===uid||m.to.uid===uid))add(m.at,'dealt',{n:fee(m.body.points)})
    if(m.type==='owner.reply'&&m.from.uid===uid&&m.body.accept)add(m.at,'agree',{})
    if(m.type==='task.confirm'&&m.to.uid===uid)add(m.at,'booked',{t:ts(m.at),n:fee(m.body.points),no:'TT'+m.body.order})
   }
  }
  const r=orderOf(k),other=mine?(k.v.winner?nick(k.v.winner):''):nick(k.uid)
  if(r&&(mine||r.winner===uid)){
   const b=r.o.runner||other
   for(const e of r.events){
    if(e.kind==='take'&&!k.v.winner)add(e.t,'take',{t:ts(e.t),b})
    if(e.kind==='send')add(e.t,'send',{t:ts(e.t),b:mine?b:'我家主人'})
    if(e.kind==='pay'||e.kind==='release')add(e.t,mine?'pay':'paid',{t:ts(e.t),n:fee(e.n),b,a:nick(k.uid)})
    if(e.kind==='dispute')add(e.t,'dispute',{t:ts(e.t)})
    if((e.kind==='refund'||e.kind==='timeout')&&mine)add(e.t,'back',{t:ts(e.t),n:fee(e.n)})
   }
   const sdb=starDb()
   if(sdb&&r.o.state==='paid')try{
    const v={};for(const x of sdb.prepare('SELECT actor,value FROM stars WHERE sid=? AND oid=? AND at=?').all(get('SELECT sid FROM campus WHERE id=?',k.oid-1000000).sid,r.o.id,r.o.at))v[x.actor]=x.value
    const my=mine?v[r.o.a]:Object.entries(v).find(([a])=>a!==r.o.a)?.[1],their=mine?Object.entries(v).find(([a])=>a!==r.o.a)?.[1]:v[r.o.a]
    if(my)add(Date.now(),'rated',{x:my,y:my&&their?their:0})
   }catch{}
  }
  list.sort((x,y)=>x.t-y.t)
  // 引用对话里最有趣的一两句（砍价、多要、闲聊优先）。原话照抄；口吻和日记不一致的不引，免得稳重的日记里冒出感叹号。
  const fit={yuan:()=>true,meng:()=>true,wen:q=>!/！|～|嘿嘿/.test(q)}[p]||(()=>true)
  const fun=m=>m.from.kind==='pal'&&(m.from.uid===uid||m.to.uid===uid)?({'task.swap':3,'task.bundle':3,'task.meet':2,'task.haggle':3,'task.counter':3,'task.chat':2}[m.type]||0):0
  const quotes=ms.filter(m=>fun(m)&&fit(m.text)).sort((x,y)=>fun(y)-fun(x)||x.seq-y.seq).slice(0,2).sort((x,y)=>x.seq-y.seq)
  quotes.forEach((m,i)=>list.push({t:m.at,text:dsay('quote',p,{i,who:m.from.uid===uid?'我':m.from.name+'家的豚豚',q:m.text})}))
  const state=r?r.o.state:k.state
  const out={id:k.id,oid:k.oid||0,mine,persona:p,personaName:personaName(uid),date:day(k.at),title:(mine?'帮主人找人：':'帮'+nick(k.uid)+'：')+k.v.item,state,
   lines:[...list.map(x=>x.text),dsay('end',p,{})],people:[nick(k.uid),...(k.v.winner?[nick(k.v.winner)]:[])]}
  return selfDiary(k,uid,out)
 }
 // 自己写的性格：日记也照主人写的性格说。电脑在线时交给模型改写（事实、数字、时间、单号不变，一行对一行），写好存起来；
 // 写好之前先给程序按最像的预设写的，页面显示“正在用自己的口吻写”。
 const rewriting=new Set()
 const diarySchema={type:'object',additionalProperties:false,required:['lines'],properties:{lines:{type:'array',items:{type:'string'}}}}
 function selfDiary(k,uid,out){
  const p=prefsOf(uid);if(p.persona!==SELF||!p.style)return out
  const key=p.style+'|'+out.lines.join('|'),have=k.v.diaryAi?.[uid]
  if(have&&have.key===key)return {...out,lines:have.lines}
  if(!astra.online())return out
  const id=k.id+':'+uid;if(rewriting.has(id))return {...out,rewriting:true}
  rewriting.add(id)
  const book=codebook()
  for(const n of [nick(k.uid),...k.v.cands.map(c=>c.name),...(k.v.winner?[nick(k.v.winner)]:[])])book.code(n,'P')
  for(const x of places.keys())if(p.style.includes(x)||out.lines.some(l=>l.includes(x)))book.code(x,'L')
  const input={style:book.mask(p.style),lines:out.lines.map(book.mask)}
  const q={kind:'pal-diary',instructions:'把这篇小豚豚写的日记，按 style 里主人写的性格改写口吻。⟦…⟧ 是代号，照原样保留。事实、数字、时间、单号、积分都不能改，不能加没发生的事；不说脏话和违规内容。一行对一行，行数不变，每行不超过 60 个字。',input,schema:diarySchema,timeout:THINK}
  Promise.resolve().then(()=>astra.ask(q)).catch(()=>null).then(r=>{
   rewriting.delete(id)
   const lines=Array.isArray(r?.lines)&&r.lines.length===out.lines.length?r.lines.map(book.unmask):null
   const nums=x=>(x.match(/\d+(?:\.\d+)?/g)||[]).join('|')
   if(!lines||lines.some((l,i)=>l===null||BAD.test(l)||nums(l)!==nums(out.lines[i])))return
   try{txn(()=>{const j=load(k.id);if(!j)return;j.v.diaryAi={...(j.v.diaryAi||{}),[uid]:{key,lines}};save(j)})}catch(e){console.error('pal diary',e.message)}
  })
  return {...out,rewriting:true}
 }
 // ---- 请求 ----
 function handle(uid,q){
  valid(!live.guest(uid),'现场组只供同组两人体验')
  const t=Date.now(),act=q.do
  if(act==='me')return me(uid,t)
  // 衣橱一次写入名字、性格、声音与装扮。兼容第五线单改性格和旧版单换装。
  if(act==='dress'||act==='persona'){
   valid(typeof q.name==='string','请填写名字')
   const name=words(q.name,8)
   valid(/^[\p{L}\p{N}· ]{1,8}$/u.test(name)&&!/\d{5}/.test(name)&&!BAD.test(name),'换个名字试试')
   const outfit=act==='dress'?checkedOutfit(q.outfit):null
   return txn(()=>{
    const p={...prefsOf(uid),name,named:true}
    if(outfit)p.outfit=outfit
    if(q.voice!==undefined){valid(voices.has(q.voice),'请选择声音');p.voice=q.voice}
    if(act==='persona'||q.persona!==undefined){
     const pick=q.persona
     valid(standardTone(pick)||pick===SELF,'请选一种性格')
     if(pick===SELF){
      valid(typeof q.style==='string','写一句性格吧')
      p.style=words(q.style,40)
      valid(!BAD.test(p.style)&&!/\d{5}/.test(p.style),'换个说法试试')
      p.base=guess(p.style)
     }else delete p.base
     p.persona=pick
    }
    if(!p.sim){delete p.hist;delete p.mood}
    delete p.sim
    run('INSERT INTO pal_pref(uid,v) VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET v=excluded.v',uid,JSON.stringify(p))
    return me(uid,t)
   })
  }
  if(act==='prefs'){
   const v=q.prefs||{},k=v.take||{},s=v.send||{}
   const ids=x=>Array.isArray(x)&&x.length<=20&&x.every(n=>Number.isSafeInteger(n)&&n!==uid)
   valid(Array.isArray(k.cats)&&k.cats.every(c=>topics.includes(c))&&Number.isInteger(k.min)&&k.min>=0&&k.min<=50&&[0,300,600,1000].includes(k.radius)&&Number.isInteger(k.daily)&&k.daily>=0&&k.daily<=20,'请核对接单规矩')
   valid(Array.isArray(k.slots)&&k.slots.length<=3&&k.slots.every(x=>tm(x?.start)&&tm(x?.end))&&ids(k.block)&&typeof k.known==='boolean'&&typeof k.pause==='boolean'&&(k.spot===''||places.has(k.spot)),'请核对接单规矩')
   valid(ids(s.only)&&[0,80,90].includes(s.credit)&&typeof s.same==='boolean','请核对派单规矩')
   valid(['','m','f'].includes(v.gender)&&(standardTone(v.persona)||v.persona===SELF&&prefsOf(uid).style),'请核对性别和性格')
   valid(!s.same||v.gender,'先填自己的性别，才能选“只要同性别”')
   const old=prefsOf(uid),ta=v.taste||old.taste
   valid(ta&&Array.isArray(ta.no)&&ta.no.every(x=>TASTE_NO.includes(x))&&Array.isArray(ta.like)&&ta.like.every(x=>TASTE_LIKE.includes(x)),'请核对口味和忌口')
   const value={take:{cats:[...new Set(k.cats)],min:k.min,radius:k.radius,slots:k.slots.map(x=>({start:x.start,end:x.end})),daily:k.daily,block:[...new Set(k.block)],known:k.known,pause:k.pause,spot:k.spot},send:{only:[...new Set(s.only)],credit:s.credit,same:s.same},gender:v.gender,persona:v.persona,taste:{no:[...new Set(ta.no)],like:[...new Set(ta.like)]}}
   for(const key of ['name','named','style','base','outfit','voice'])if(old[key]!==undefined)value[key]=old[key]
   if(old.sim)Object.assign(value,{hist:old.hist,mood:old.mood})
   run('INSERT INTO pal_pref(uid,v) VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET v=excluded.v',uid,JSON.stringify(value))
   return me(uid,t)
  }
  if(act==='rank'){
   const c=card(q,t)
   const r=rank(c,uid,t),nm=names(uid,r.list.slice(0,ROUND).map(x=>x.uid))
   return {list:r.list.slice(0,ROUND).map(x=>({agent:'pal:'+x.uid,name:nm.get(x.uid),sim:x.sim,why:x.why,score:x.score,pts:x.pts,terms:x.terms})),more:Math.max(0,r.list.length-ROUND),skipped:r.skipped}
  }
  if(act==='ask'){
   const sid=Number(q.sid),role=q.actor
   valid(get("SELECT side FROM hall_access WHERE uid=?",uid)?.side!=='take','接单身份不能派单')
   return txn(()=>{
    valid(!get("SELECT 1 FROM pal_task WHERE uid=? AND state='asking'",uid),'豚豚还在帮你问上一单，先看看进度')
    const list=Array.isArray(q.cards)?q.cards:[q.card]
    valid(list.length>=1&&list.length<=3,'一次最多交给豚豚 3 件事')
    const cs=list.map(x=>card({card:x},t)),s=space(sid,uid,role)
    const sum=cs.reduce((x,c)=>x+c.n,0)
    canpay(s,role,sum,t);for(const c of cs)rules(uid,s,role,c.n,t)
    const batch=randomBytes(8).toString('hex'),tasks=[]
    cs.forEach((c,color)=>{
     const r=rank(c,uid,t),nm=names(uid,r.list.map(x=>x.uid))
     const k={id:randomBytes(16).toString('hex'),uid,sid,role,state:'asking',at:t+color,oid:null,v:{...c,hall:false,start:t,round:0,roundAt:t,skipped:r.skipped,batch:cs.length>1?batch:undefined,color,cands:r.list.map(x=>({uid:x.uid,name:nm.get(x.uid),sim:x.sim,score:x.score,why:x.why}))}}
     run('INSERT INTO pal_task VALUES(?,?,?,?,?,?,?,?)',k.id,uid,sid,role,'asking',k.at,null,JSON.stringify(k.v))
     run('INSERT OR IGNORE INTO pal_who VALUES(?,?)',k.id,uid)
     post(k,owner(uid),pal(uid),'task.create','submitted',{item:c.item,cat:c.cat,from:c.from,to:c.to,by:c.time,points:c.n,hall:k.v.hall,batch:k.v.batch,count:cs.length,habit:q.habit===true||undefined},(q.habit===true?'照旧，':'')+'让豚豚去问：'+c.item+'，'+c.from+'→'+c.to+'，'+c.time+' 前，'+fee(c.n)+' 积分；先问刚在线、离'+c.from+'近的 3 位',t)
     if(r.skipped)post(k,pal(uid),owner(uid),'task.status','working',{skipped:r.skipped},say('skipped',persona(uid),{k:r.skipped}),t)
     if(!nextRound(k,t)){
      const why='现在没有合适的同学可问'
      close(k,'none',why,t);post(k,pal(uid),owner(uid),'task.status','input-required',{hall:false},say('none',persona(uid),{why}),t)
     }
     save(k);tasks.push(k)
    })
    const k=tasks[0]
    return {task:k.id,tasks:tasks.map(x=>x.id),...me(uid,t)}
   })
  }
  // 看看能不能合单省分：派单主人点了才去问，对方主人要重新确认（原来的同意失效）
  if(act==='merge'){
   return txn(()=>{
    const k=load(String(q.task||''))
    valid(k&&k.uid===uid&&k.state==='asking','这单已经变化，请刷新')
    const c=k.v.cands.find(x=>'pal:'+x.uid===q.pick),next=mergeOffer(k,c,t)
    valid(next&&q.points===next.n&&q.time===next.time&&q.at===c.at,'情况已变，请刷新')
    valid(!senderRule(uid,c.uid)&&!screen(k.v,uid,c.uid,t).code,'对方的接单条件变了')
    const old=c.terms
    c.terms={n:next.n,time:next.time};c.rebid=true;c.answer='wait';c.at=t;c.bundle='merge'
    c.counter=['fee',...(next.time!==k.v.time?['time']:[])]
    post(k,owner(uid),pal(uid),'owner.reply','working',{merge:true,candidate:q.pick,points:next.n},'看看能不能合单省分',t)
    post(k,pal(uid),pal(c.uid),'task.bundle','input-required',{merge:true,rebid:true,why:next.why,points:next.n,off:100,price:{old:old.n,new:next.n},mood:'wink'},'两单'+next.why+'，能一起带吗？这单 '+fee(next.n)+' 积分，省 1 分。',t)
    const reply={yuan:'收到！我马上问问主人！',wen:'稍等，我问一下主人。',meng:'等我一下下～我问问主人。',qiao:'这笔我先和主人算算。'}
    post(k,pal(c.uid),pal(uid),'task.chat','working',{rebid:true,mood:'think'},reply[publicTone(prefsOf(c.uid))],t)
    post(k,pal(c.uid),owner(c.uid),'owner.ask','input-required',{points:next.n,by:next.time,rebid:true,merge:true},'对方想合单：两单'+next.why+'，一起带，这单 '+fee(next.n)+' 积分（省 1 分），还愿意带吗？',t)
    save(k);return me(uid,t)
   })
  }
  // 答应了又来不了：豚豚替你婉拒，去找替补
  if(act==='drop'){
   return txn(()=>{
    const k=load(String(q.task||''))
    valid(k&&k.state==='asking','这单已经结束或被别人接了')
    const c=k.v.cands.find(x=>x.uid===uid)
    valid(c&&c.answer==='yes','这次邀请已经变化')
    drop(k,c,'drop',t);step(k,t);save(k)
    return me(uid,t)
   })
  }
  // 送单的人在店里：卖完了、没有这个
  if(act==='swap'){
   return txn(()=>{
    const k=load(String(q.task||''))
    valid(k,'这单已经变化，请刷新')
    swap(k,uid,q.why,t);save(k)
    return me(uid,t)
   })
  }
  // 要换地方取：派单主人点换不换
  if(act==='swapAnswer'){
   return txn(()=>{
    const k=load(String(q.task||''))
    valid(k&&k.uid===uid&&k.v.swap?.state==='ask'&&k.v.swap.next===q.next,'情况已变，请刷新')
    const w=k.v.swap,yes=q.value==='yes';valid(yes||q.value==='no','请选换还是不换')
    const r=orderOf(k);valid(r&&r.o.state==='taken','这单已经送达或结束了')
    post(k,owner(uid),pal(uid),'owner.reply','working',{swap:yes?'yes':'no'},yes?'好，换成「'+w.next+'」':'先不换',t)
    if(yes){
     k.v.item0=k.v.item0||w.old;k.v.item=w.next;w.state='done'
     post(k,pal(uid),pal(k.v.winner),'task.swap','working',{kind:'done',old:w.old,next:w.next,place:w.site,mood:'happy'},'主人同意了：换成'+w.site+'的「'+w.next+'」，积分不变。',t)
    }else{
     w.state='no'
     post(k,pal(uid),pal(k.v.winner),'task.swap','working',{kind:'no',mood:'think'},'主人说先不换，会在订单里跟你说。',t)
    }
    save(k);return me(uid,t)
   })
  }
  // 对方还没回时，主人就能按他家豚豚谈的积分、时间点头选他；这时先查积分够不够、上限，不冻结。
  // 对方点「愿意接」就直接派单（同一个写事务里按原「确认派单」冻结），不用主人再点一次。同一单一次只选一位，可以改选。
  if(act==='choose'){
   return txn(()=>{
    const k=load(String(q.task||''))
    valid(k&&k.uid===uid&&k.state==='asking','这单已经变化，请刷新')
    valid(!k.v.thinking,'豚豚还在想，等它说完再点')
    const c=k.v.cands.find(x=>'pal:'+x.uid===q.pick)
    valid(c&&c.answer==='wait'&&c.terms,'这位同学的情况变了，请刷新')
    valid((simOn&&prefsOf(c.uid).sim)||replyUntil(c)>t,'这次邀请已过期，请重新邀请')
    valid(q.points===c.terms.n&&q.time===c.terms.time,'谈的积分或时间有变化，请再核对')
    if(c.raised||c.rebid||q.at!==undefined)valid(q.at===c.at,'邀请已经更新，请重新选人')
    valid(Array.isArray(q.approve)&&['fee','place','meet'].every(x=>q.approve.includes(x)),'请逐项确认积分、地点和当面交接')
    valid(!senderRule(uid,c.uid),'对方不符合你的派单规矩了')
    const s=space(k.sid,uid,k.role);canpay(s,k.role,c.terms.n,t);rules(uid,s,k.role,c.terms.n,t)
    for(const x of k.v.cands)if(x!==c)delete x.chosen
    c.chosen={n:c.terms.n,time:c.terms.time,at:t,round:c.round,invitedAt:c.at}
    const d={n:fee(c.terms.n),by:c.terms.time,to:k.v.to,b:c.name}
    post(k,owner(uid),pal(uid),'owner.reply','working',{choose:true,candidate:'pal:'+c.uid,points:c.terms.n,by:c.terms.time},'就选'+c.name+'：'+d.n+' 积分，'+d.by+' 前送到'+d.to+'，他点愿意就派单',t)
    const line={yuan:`我家主人选你啦！${d.n} 积分，${d.by} 前送到${d.to}，你家主人点「愿意接」就成交！`,wen:`我家主人选定您：${d.n} 积分，${d.by} 前送到${d.to}。您家主人确认「愿意接」即成交。`,
     meng:`主人选的就是你呀～${d.n} 积分，${d.by} 前送到${d.to}，点「愿意接」就成交啦～`,qiao:`主人拍板选你了：${d.n} 积分，${d.by} 前到${d.to}，点「愿意接」这单就是你的。`}
    post(k,pal(uid),pal(c.uid),'task.choose','input-required',{points:c.terms.n,by:c.terms.time,mood:'happy'},line[publicTone(prefsOf(uid))]||line.yuan,t)
    post(k,pal(c.uid),owner(c.uid),'owner.ask','input-required',{points:c.terms.n,by:c.terms.time,chosen:true,meet:c.meet?{at:c.meet.at,place:c.meet.spot}:undefined,mood:'happy'},nick(uid)+'选了你：'+d.n+' 积分，'+d.by+' 前把「'+k.v.item+'」送到'+d.to+'。点「愿意接」就直接成交，单子进「我的单」。',t)
    save(k);return me(uid,t)
   })
  }
  if(act==='answer'){
   return txn(()=>{
    let k=load(String(q.task||''))
    valid(k&&k.state==='asking','这单已经结束或被别人接了')
    const c=k.v.cands.find(x=>x.uid===uid)
    valid(c&&c.answer==='wait','这次邀请已经变化')
    valid((simOn&&prefsOf(c.uid).sim)||replyUntil(c)>t,'这次邀请已过期，请重新邀请')
    // 双方可能在不同手机上同时操作。核对接单人打开确认单时的邀请和成交条件。
    const direct=chosenNow(c)
    if(c.rebid||c.raised||q.at!==undefined||direct&&q.value==='yes'){
     valid(c.terms&&q.points===c.terms.n&&q.time===c.terms.time&&q.at===c.at,'邀请已变化，请刷新后重新确认')
    }
    if(q.chosen!==undefined)valid(q.chosen===direct,'选人已变化，请重新确认')
    if(direct&&q.value==='yes')valid(q.chosen===true&&Array.isArray(q.approve)&&q.approve.includes('direct'),'对方选了你，请刷新确认直接成交')
    if(q.value==='yes'){
     if(c.rebid)valid(c.terms.n>=prefsOf(uid).take.min*100&&deadline(c.terms.time,k.at)>t,'请核对送达时间和最低积分')
     valid(Array.isArray(q.approve)&&['fee','place','meet'].every(x=>q.approve.includes(x)),'请确认积分、地点和当面交接')
     valid(!screen(k.v,k.uid,uid,t).code,'你的接单规矩或时间有变化，豚豚先替你婉拒了')
    }else valid(q.value==='no','请选愿意或没空')
    answer(k,c,q.value,t)
    const terms=c.terms||{n:k.v.n,time:k.v.time}
    const auto=q.value==='yes'&&c.chosen&&c.chosen.n===terms.n&&c.chosen.time===terms.time
    step(k,t);save(k)
    // 主人已经先选了这位：直接按原「确认派单」建单冻结。没成（积分不够、上限变了）就退回原样，主人照常点「选这位」。
    if(auto){
     run('SAVEPOINT palAuto')
     try{
      const fresh=load(k.id),s=space(fresh.sid,fresh.uid,fresh.role)
      book({sid:fresh.sid,uid:fresh.uid,role:fresh.role,s,t,limit:desk.limit?desk.limit(fresh.uid):null},{task:fresh.id,pick:'pal:'+uid,approve:['fee','place','meet'],points:terms.n,time:terms.time,auto:true})
      persist(fresh.sid,s)
      run('RELEASE palAuto')
     }catch(e){
      run('ROLLBACK TO palAuto');run('RELEASE palAuto')
      k=load(k.id);const x=k.v.cands.find(y=>y.uid===uid);if(x)delete x.chosen
      post(k,pal(k.uid),owner(k.uid),'task.status','input-required',{auto:false,candidate:'pal:'+uid,mood:'think'},nick(uid)+'答应了，但没能直接派单：'+String(e.message||'').slice(0,40)+'。请点「选这位」再确认。',t)
      save(k)
     }
    }
    return me(uid,t)
   })
  }
  // 主人点“再问 3 个”：有人一直不回时，接着问下一批最近的（每轮仍最多 3 位）。
  if(act==='more'){
   return txn(()=>{
    const k=load(String(q.task||''))
    valid(k&&k.uid===uid&&k.state==='asking','这单已经变化，请刷新')
    valid(!k.v.thinking,'豚豚还在想，等它说完再点')
    valid(nextRound(k,t),'附近能问的同学都问过了，可以发到大厅')
    save(k)
    return me(uid,t)
   })
  }
  if(act==='raise'){
   return txn(()=>{
    const k=load(String(q.task||''))
    valid(k&&k.uid===uid&&k.state==='asking','这单已经变化，请刷新')
    raise(k,uid,t);save(k)
    return me(uid,t)
   })
  }
  if(act==='advice'){
   return txn(()=>{
    const k=load(String(q.task||''))
    valid(k&&k.uid===uid&&k.state==='asking'&&k.v.advice,'这单已经变化，请刷新')
    const was=k.v.advice.do;delete k.v.advice;k.v.raised=true
    post(k,owner(uid),pal(uid),'owner.reply','working',{raise:false,advice:was},was==='more'?'好，接着问':was==='hall'?'先不发大厅，再等等':'先不加，再等等',t);save(k)
    return me(uid,t)
   })
  }
  if(act==='withdraw'){
   return txn(()=>{
    const k=load(String(q.task||''))
    valid(k&&k.uid===uid&&k.state==='asking','这单已经变化，请刷新')
    close(k,'closed','主人撤回了，打扰啦',t);save(k)
    post(k,owner(uid),pal(uid),'task.cancel','canceled',{},'撤回了这次找人',t)
    return me(uid,t)
   })
  }
  if(act==='diary'){
   valid(standardTone(q.persona)||q.persona===SELF||q.persona===undefined,'请核对性格')
   const tasks=mine(uid,t+1).filter(k=>k.uid===uid||k.v.winner===uid||k.v.cands.some(c=>c.uid===uid&&c.answer==='yes'))
   return {persona:prefsOf(uid).persona===SELF?SELF:persona(uid),personaName:personaName(uid),list:tasks.map(k=>diary(k,uid))}
  }
  valid(false,'请求无效')
 }
 // 派单主人点「确认派单」：按谈定的积分和时间建单，直接交给那位（同一个写事务，由 server.cjs 的 action 调用）。
 function book(ctx,q){
  const {uid,sid,role,t}=ctx
  const k=load(String(q.task||''))
  valid(k&&k.uid===uid&&k.sid===sid&&k.role===role&&k.state==='asking','这单已经变化，请刷新')
  const c=k.v.cands.find(x=>'pal:'+x.uid===q.pick)
  valid(c&&c.answer==='yes'&&c.at+YES>t,'对方的同意已过期，请再问一次')
  valid(Array.isArray(q.approve)&&['fee','place','meet'].every(x=>q.approve.includes(x)),'请逐项确认积分、地点和当面交接')
  const terms=c.terms||{n:k.v.n,time:k.v.time}
  valid(q.points===terms.n&&q.time===terms.time,'谈定的积分或时间有变化，请再核对')
  if(c.rebid)valid(terms.n>=prefsOf(c.uid).take.min*100&&deadline(terms.time,k.at)>t,'对方的条件已变，请重新商量')
  valid(!senderRule(uid,c.uid),'对方不符合你的派单规矩了')
  rules(uid,ctx.s,role,terms.n,t,ctx.limit)
  const w=seat(c.uid)
  const qq={consent:true,pick:k.v.from,dest:k.v.to,time:terms.time,cat:k.v.cat,ttl:3600,value:fee(terms.n),title:k.v.item,byTime:(terms.time<=hm(t)?'明天 ':'今天 ')+terms.time}
  const id=campus.assign(ctx,qq,{uid:c.uid,sid:w.sid,role:w.role})
  ctx.s.orders[id].viaPal=true
  k.oid=id;k.v.winner=c.uid;k.v.n0=k.v.n;k.v.time0=k.v.time;k.v.n=terms.n;k.v.time=terms.time
  post(k,owner(uid),pal(uid),'owner.reply','working',{accept:true,candidate:'pal:'+c.uid,approve:['fee','place','meet'],auto:q.auto?true:undefined},(q.auto?'先选了'+c.name+'，他答应了，自动派单：':'确认派单：')+'冻结 '+fee(terms.n)+' 积分，和'+c.name+'在'+k.v.to+'当面交接',t)
  post(k,pal(uid),pal(c.uid),'task.confirm','completed',{order:id,points:terms.n,by:terms.time,place:k.v.to},say('booked',persona(uid),{no:'TT'+id,n:fee(terms.n),by:terms.time,to:k.v.to}),t)
  close(k,'booked','这单已经有人接啦',t)
  save(k)
  return id
 }
 function hall(ctx,q){
  const k=load(String(q.task||''))
  valid(k&&k.uid===ctx.uid&&k.sid===ctx.sid&&k.role===ctx.role&&['asking','none'].includes(k.state),'这单已经变化，请刷新')
  valid(Array.isArray(q.approve)&&q.approve.includes('fee'),'请确认冻结积分')
  const id=publishHall(k,ctx.t,'主人选了发到大厅',ctx)
  save(k)
  return id
 }
 // 大厅里能不能看到、能不能抢：派单人的“只让谁接、信用、同性别”和双方屏蔽。
 const visible=(a,b)=>!senderRule(a,b)
 campus.hooks.visible=visible
 // 本机演示：放虚构同学（模拟主人自动回答）。只在本机临时库、PAL_SIM=1 时用。
 function demo(people){
  valid(simOn,'只在本机演示打开')
  const made=[]
  for(const x of people){
   const id=Number(run('INSERT INTO user(login,nick,salt,digest,created,tutorial) VALUES(?,?,?,?,?,1)','sim'+randomBytes(6).toString('hex'),x.nick,'',randomBytes(32).toString('hex'),Date.now()).lastInsertRowid)
   const sid=Number(run('INSERT INTO space(owner,data) VALUES(?,?)',id,JSON.stringify(newDB())).lastInsertRowid)
   run("INSERT INTO member VALUES(?,?,'a')",sid,id)
   const b=blankPrefs(),v={...b,gender:x.gender||'',persona:x.persona||'yuan',take:{...b.take,cats:x.cats||b.take.cats,min:x.min||0,spot:x.spot||'',slots:x.slots||[]},hist:x.hist,mood:x.mood}
   run('INSERT INTO pal_pref(uid,v,sim) VALUES(?,?,1)',id,JSON.stringify(v))
   made.push({id,nick:x.nick})
  }
  return made
 }
 // 给 canteen.cjs 推荐菜用：只回主人自己的口味和常在点，不经过别人。
 const taste=uid=>{const t=prefsOf(uid).taste||{};return {no:t.no||[],like:t.like||[]}}
 const spotOf=uid=>prefsOf(uid).take.spot||''
 return {handle,book,hall,visible,demo,rank,prefsOf,taste,spotOf,astra,bump,adviceRule,roundRules,roundSchema,useCanteen:c=>{canteen=c}}
}
module.exports.adviceRule=adviceRule
module.exports.round={rules:roundRules,schema:roundSchema,read:readRound,THINK}
