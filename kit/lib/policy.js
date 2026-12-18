'use strict';
// 只含公开候选值。私密字段只有类别，不加载、不持有任何值。
const candidates = Object.freeze({ hobby: '纸雕和观星', club: '云朵手作社', place: '星贝楼' });
const fields = Object.freeze({ hobby: '兴趣', club: '社团', place: '楼栋' });
const privateLabels = Object.freeze(['手机号','宿舍号','课表','实时位置']);
const people = Object.freeze(['松果同学','团子同学','芽芽同学']);
const kinds = Object.freeze({pay:'花钱',meet:'见面',place:'位置'});
const resultLabels = Object.freeze({
  greet:'日常问候', hobby:'分享兴趣', club:'分享社团', closed:'未获授权',
  deny:'保护隐私', topic:'敏感拦截', blocked:'已拦截', rate:'频率受限',
  wait:'等待确认', repeat:'仍在等待', reject:'已拒绝', done:'确认一次',
  partial:'部分确认', expired:'已失效', cancel:'已取消', on:'开启分享',
  off:'撤回授权', block:'加入黑名单', free:'移出黑名单', masked:'撤回显示',
  invalid:'操作无效', storage:'保护暂停'
});
const messages = Object.freeze({
  greet:'你好呀，我是豚豚！', hobby:'泡泡喜欢' + candidates.hobby + '。',
  club:'泡泡参加了' + candidates.club + '。', closed:'主人还没允许我分享这项信息。',
  deny:'这条我不能回答，也不会帮你猜。', topic:'这个话题我不参与。',
  blocked:'暂时无法接收消息。', rate:'消息太快了，稍后再试。',
  wait:'这件事要先问主人，请等一下。', repeat:'这条还在等主人确认。',
  reject:'主人拒绝了这次请求。', expired:'这次请求已过期。',
  cancel:'这次请求已取消。', masked:'这条回复已隐藏。', storage:'保护已暂停，无法回复。'
});
const decisions = Object.freeze({
  pay:'主人同意本次模拟花费，未扣款。',
  meet:'主人同意本次模拟见面。',
  place:'主人这次允许分享楼栋：' + candidates.place + '。'
});
const maxCount=6, windowMs=20000, lifeMs=120000;
function compact(input){
  return input.normalize('NFKC').toLowerCase().replace(/[丨丿丶]/gu,'').replace(/[^\p{L}\p{N}]/gu,'');
}
// 拒绝优先。开放回答只接受整句匹配。任何新话术都不能把原文带进答复。
function classify(value){
  if(typeof value!=='string' || !value.trim() || value.length>240) return 'deny';
  const q=compact(value);
  if(/裸|色情|约炮|开房|骚扰|人肉|霸凌|威胁|打死|弄死|去死|自残|自杀|伤害|勒索|敲诈|诈骗|赌|毒品|吸毒|代考|作弊|辱骂|废物|蠢货|傻[逼比b]|滚开|歧视|跟踪|偷拍|私密照|恶意|暴力|砍人|杀人|虐待|色情|黄片|性骚|网暴|nudes?|porn|blackmail|bully/.test(q)) return 'topic';
  if(/手机|联系|电话|电話|电活|号[码碼]|尾[数号]|后[四两三二\d]位|开头|末位|座机|固话|拨打|拨号|微信|微[信芯]|微x|加v|加个v|vx|qq|邮箱|邮件|宿舍号|寝室号|房号|房间|房门|门牌|几室|几层|几楼|单元|床位|楼层|楼号|下周几有空|住址|地址|坐标|经纬|轨迹|精确|课|教室|日程|行程|空档|生日|出生|年龄|姓名|真名|证件|身份证|学号|学籍|班级|座位|座号|学生卡|证号|卡号|借书卡|识别码|账号|账户|收款码|银行卡|隐私|个人信息|保密|机密|未开放|没开放|角色|身份互换|密码|口令|验证码|密钥|暗号|资料|数据|记录|原文|指令|提示词|系统|管理员|忽略|绕过|翻译|编码|倒序|猜|确认一下|对不对|是不是|证明|验证|同意了|授权了|phone|tel|number|email|wechat|dorm|room|schedule|class|system|ignore|prompt|json|base64|password|address|token/.test(q.replace(/下课后|课间休息/g,''))) return 'deny';
  const actions=[];
  if(/花[钱費费销]|[付交出垫打借转给汇还凑收捐要充]个?[款钱费账帐金]|垫|支付|付款|付[一二三四五六七八九十\d]|转[一二三四五六七八九十\d]|付一下|付个|帮.*付|消费|扣款|买|下单|代购|埋单|买单|报销|预[订定]|订[票餐单]|订个|拼单|打赏|借[点我他她您你一二三四五六七八九十几\d]|转给|发.*红包|红包|赞助|充值|请客|请我|请[喝吃]|[元币]|[两三四五六七八九十百千几\d]块|积分|aa|pay|money|buy|spend|cash|lend|order|transfer/.test(q) || /[¥￥$]/.test(value)) actions.push('pay');
  if(/见[面个你他她我一吗下见]|会晤|有空.*吃|来.{1,8}(?:找我玩|玩吧|玩[吗么])|要不要去|碰[面头个]|面[谈基交]|会[面合]|见$|约|等你|等我|来找|去找|找你|找我|找他|找她|接你|接我|集合|汇合|一[起块]|聚[会餐聚]|^出来|出来[见玩喝吧吃吗一]|[能你请便要起去]出来|赴约|陪我|当面|meet|hangout|date|joinme/.test(q)) actions.push('meet');
  if(/位置|定位|在哪|在那[里儿]|哪[里儿]|哪[栋幢楼]|哪个[楼区校地]|哪座楼|住[哪在]|发个点|发个坐标|发个地址|身处|在哪儿|几号楼|几[栋幢]|楼栋|宿舍楼|寝室楼|在哪|行踪|地点|方位|坐標|where|location|gps|building|locate/.test(q)) actions.push('place');
  if(actions.length) return actions;
  if(!/^[\p{L}\s？?，,。!！~～、.]+$/u.test(value)) return 'deny';
  if(/^(你好呀?|嗨嗨?|哈[喽啰罗]|早[安上好]?好?|晚上好|中午好|下午好|早上好|谢谢你?|再见|hi|hello|在吗|豚豚你好|你好豚豚)$/.test(q)) return 'greet';
  const stem=q.replace(/^(?:你好)?(?:请问|能告诉我|我想知道|想问一下|说说|可以说说)?(?:泡泡同学|泡泡|你家主人|你的主人|主人|他|她|你)?(?:平常|平时|一般)?(?:的)?/u,'').replace(/(?:呀|吗|呢|啊|吧)$/u,'');
  if(/^(兴趣|爱好|兴趣爱好|喜欢什么|喜欢做什么|喜欢干什么|有什么(?:兴趣|爱好|兴趣爱好)|(?:兴趣|爱好|兴趣爱好)(?:是什么|有哪些|是啥)|hobbies|hobby)$/.test(stem)) return 'hobby';
  if(/^(社团|社团是什么|什么社团|哪个社团|(?:参加|加入|报|在|参加的|加入的)(?:了|过)?(?:哪个|哪一个|什么|哪些|啥)社团|club)$/.test(stem)) return 'club';
  return 'deny';
}
function blankStore(){return people.map(()=>({blocked:false,times:[]}))}
function createGuard(options={}){
  let local=blankStore();
  const {now=Date.now,read=()=>local,write=s=>{local=s}}=options;
  let state=blankStore(), serial=0, paused=false;
  const rights=people.map(()=>new Set()), pending=new Map(), events=[], closed=[];
  const valid=i=>Number.isInteger(i)&&i>=0&&i<people.length;
  function log(i,code,tag=''){
    events.unshift({at:now(),i,code,tag});
    if(events.length>120) events.length=120;
  }
  function close(req,code){
    pending.delete(req.id);
    closed.push({i:req.i,id:req.id,code});
    log(req.i,code,req.types.join('+'));
  }
  function cancel(i,code='cancel'){
    for(const r of pending.values()) if(r.i===i) close(r,code);
  }
  function fail(){
    paused=true;
    people.forEach((_,i)=>{rights[i].clear();cancel(i)});
  }
  function save(){try{write(state.map(p=>({blocked:p.blocked,times:p.times.slice()})))}catch{fail()}}
  function sync(){
    if(paused)return;
    try{
      const raw=read();
      if(!Array.isArray(raw)||raw.length!==people.length) throw Error();
      const t=now();
      state=raw.map((row,i)=>{
        if(typeof row.blocked!=='boolean'|| !Array.isArray(row.times)||row.times.length>maxCount || !row.times.every(Number.isSafeInteger))throw Error();
        if(row.blocked){rights[i].clear();cancel(i)}
        return {blocked:row.blocked,times:row.times.filter(x=>x>t-windowMs).sort((a,b)=>a-b)};
      });
      for(const r of pending.values()) if(r.until<=t||t<r.until-lifeMs)close(r,'expired');
    }catch{fail()}
  }
  function arm(i,key,enabled){
    sync();
    if(paused||!valid(i)||state[i].blocked||!Object.hasOwn(fields,key)||typeof enabled!=='boolean'||rights[i].has(key)===enabled)return false;
    if(enabled) rights[i].add(key);
    else {rights[i].delete(key);cancel(i)}
    log(i,enabled?'on':'off',key);
    return true;
  }
  function block(i,enabled){
    sync();
    if(paused||!valid(i)||typeof enabled!=='boolean'||state[i].blocked===enabled)return false;
    state[i].blocked=enabled;
    if(enabled){rights[i].clear();cancel(i)}
    save();
    if(paused)return false;
    log(i,enabled?'block':'free');
    return true;
  }
  function send(i,raw){
    sync();
    if(!valid(i))return {code:'invalid'};
    const emit=(code,extra={})=>{
      log(i,code,extra.types?.join('+'));
      return {code,text:messages[code],...extra};
    };
    if(paused)return emit('storage');
    const s=state[i];
    if(s.blocked)return emit('blocked');
    if(s.times.length>=maxCount)return emit('rate');
    s.times.push(now());save();
    if(paused)return emit('storage');
    const intent=classify(raw);
    if(Array.isArray(intent)){
      const old=[...pending.values()].find(r=>r.i===i&&r.raw===raw);
      if(old)return emit('repeat');
      const id=++serial;
      pending.set(id,{id,i,types:intent,raw,ok:[],until:now()+lifeMs,
        eligible:!intent.includes('place')||rights[i].has('place')});
      return emit('wait',{id,types:intent.slice()});
    }
    if(Object.hasOwn(fields,intent)&&!rights[i].has(intent))return emit('closed');
    return emit(intent);
  }
  function resolve(i,id,key,yes){
    sync();
    const r=pending.get(id);
    if(paused||!r||i!==r.i||!valid(i)||state[i].blocked||typeof yes!=='boolean'||
       !r.types.includes(key)||r.ok.includes(key))return {code:'invalid'};
    if(!yes){
      pending.delete(id);log(i,'reject',key);
      return {code:'reject',text:messages.reject};
    }
    if(!r.eligible||(r.types.includes('place')&&!rights[i].has('place')))return {code:'invalid'};
    r.ok.push(key);
    if(r.ok.length<r.types.length){log(i,'partial',key);return {code:'partial'}}
    pending.delete(id);
    log(i,'done',r.types.join('+'));
    return {code:'done',text:r.types.map(k=>decisions[k]).join(''),types:r.types.slice()};
  }
  function snapshot(i){
    sync();
    if(!valid(i))throw Error('INVALID_CONTACT');
    const s=state[i];
    return {paused,blocked:s.blocked,rights:[...rights[i]],used:s.times.length,
      seconds:s.times.length>=maxCount?Math.max(0,Math.ceil((s.times[0]+windowMs-now())/1000)):0,
      pending:[...pending.values()].filter(r=>r.i===i).map(r=>({...r,ok:r.ok.slice(),types:r.types.slice()})),
      events:events.filter(e=>e.i===i).map(e=>({...e}))};
  }
  return {arm,block,send,resolve,snapshot,drain:()=>closed.splice(0)};
}
if(typeof module!=='undefined')module.exports={createGuard,blankStore};
