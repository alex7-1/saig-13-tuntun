// 领域内检索式客服。用字符 1~3 元组 TF-IDF 和近邻投票识别意图，金额与进度只取当前账本。
const samples={
 progress:'现在到哪一步了|这单怎么样了|查一下这单进度|现在有人处理吗|订单状态|审核进度|还需要多久|谁在跟进|在吗|有结果了吗',
 balance:'我的余额|还有多少可用积分|我有多少分|我的账上还剩几分|钱包|可用余额怎么算|为什么少了积分|查余额',
 hold:'这笔钱在哪|我的积分去哪了|积分还冻着吗|谁保管跑腿费|为什么扣分了|资金在哪|冻结什么意思|他拿到钱了吗|这笔积分现在在谁手里|积分去哪里了|我被扣款了吗|担保是什么|冻结的积分什么时候解冻|现在冻结了几分|会不会丢钱',
 evidence:'怎么补充证据|我能提供什么材料|需要什么凭证|怎么补充说明|还能补充什么|凭证发给谁|证据要交什么|怎样举证|只有一袋怎么办|能发照片吗|我想补充信息',
 agent:'怎么找人工|我要转人工|联系人工客服|现在是真人吗|你是谁|转人工以后还能问你吗|我想找调解员|能帮我催一下吗|我要申诉|如何发起争议|怎么投诉',
 refund:'什么时候退回|多久能收到退款|能不能退钱|积分几时退回|退款到哪里|没接单怎么办|怎么取消订单|取消帮忙|无人接单会怎样|接单超时|我能退款吗|多久可以退还给我|退到哪里|什么时候能解冻',
 release:'什么时候到账|我怎么拿到跑腿费|怎么放款|我已经送到了|何时给我钱|确认收到|确认送达|对方不确认怎么办|如何结算|什么时候能收钱|能直接给他钱吗',
 limit:'额度不够|为什么不能下单|每日限制|单笔最高多少|每天能花多少|还能发多少分的单|怎么修改上限|今天还有多少额度|限额怎么改|超限了怎么办|一天能发多少',
 ledger:'查流水|每笔积分记录在哪看|如何对账|能导出明细吗|谁扣了钱|查账单|我想看我的收入和支出',
 duplicate:'会不会重复扣款|多点一次会怎样|多次放款|怎么扣了两次|多扣了钱|是否重复结算|重复点击',
 privacy:'可以用真钱吗|积分可以提现吗|能兑换现金吗|用微信付款|支付宝转账|真实支付|能不能充值|收款码|有没有风险|手机号安全吗',
 invite:'怎么让另一个手机加入|同学如何接单|邀请同学加入|怎么连接两台设备|切换身份|接单码|如何联机|我想接单',
 help:'你好|您好|可以问什么|你能做什么|能帮我什么|请问|怎么用|帮助|谢谢'
};
function tokens(str){
 const x=str.replace(/[\s！?？。，、!]/g,'').toLowerCase(),v={};
 for(let i=0;i<x.length;i++)for(let n=1;n<=3&&i+n<=x.length;n++){const k='_'+x.slice(i,i+n);v[k]=(v[k]||0)+1}
 return v
}
const train=[],df={};
for(const [k,v] of Object.entries(samples))for(const z of v.split('|')){const r=tokens(z);train.push({k,r});for(const f in r)df[f]=(df[f]||0)+1}
function vector(r){
 let sum=0;for(const k in r){r[k]*=Math.log((train.length+1)/(1+(df[k]||0)))*(k.length===2?.82:1);sum+=r[k]**2}
 for(const k in r)r[k]/=Math.sqrt(sum);return r
}
train.forEach(d=>vector(d.r));
function intent(q,last){
 if(/对方.*(看|知|收到)|他.*看.*(见|到)|消息.*发给|公开吗|谁.*(看见|看到|可见)|怎么联系|你能.*转告/.test(q))return 'visibility';
 if(/没送全|少了|少一|少收|少给|少东|缺件|丢件|不对劲|送错|没拿到|没收到|没有收到|未收到|没有送到|没送到|未送达|只收|只拿|破损|损坏|不认同|不同意|不属实|他骗人|没送齐|不完整|不符|漏送/.test(q)&&!/(钱|积分|跑腿费|报酬|退款)/.test(q))return 'evidence';
 if(/异议|申诉|转人工|投诉|找真人|争议|有分歧/.test(q)&&!/积分|退|几天|多久|时间|什么时候|补充|证据/.test(q))return 'agent';
 if(/发图|图片|拍照|上传|凭证/.test(q))return 'evidence';
 if(/接单(吗|呢|呀|啊|$)|如何接单|哪里接单|在哪接单/.test(q)&&!/没人|无人|超时|没接单/.test(q))return 'accept';
 if(/怎么发单|怎么下单|如何发单|如何下单|发起互助|派单|找人帮忙/.test(q))return 'create';
 if(/撤回(异议|投诉|申请|争议|调解)|取消(调解|争议|申诉)/.test(q))return 'withdraw';
 if(/到账|到我账|收到积分|收到钱|何时给我/.test(q)&&!/退/.test(q))return 'release';
 if(/^(那|然后|所以|具体|还要|要等|还得|大概|得|有|需要)*(呢|然后呢|多久|什么时候|怎么弄|怎么办|怎么做|多久呢|几天|多久啊)[?？。]*$/.test(q)&&last)return last;
 const x=vector(tokens(q)),weights={};
 const predictions=train.map(({k,r})=>{let sim=0;for(const a in r)sim+=r[a]*(x[a]||0);return [k,sim]}).sort((a,b)=>b[1]-a[1]);
 for(const [k,v] of predictions.slice(0,6))weights[k]=(weights[k]||0)+v*v;
 const cues={evidence:/凭证|举证|材料|证据|补充|上传|截图|照片/,duplicate:/两次|重复|多扣/,privacy:/电话|真实|现金|微信|提现|收款码|支付宝|充值|银行卡|隐私/,limit:/上限|限额|超限|额度|不能下单|还能发|每天能|每日/,ledger:/对账|明细|流水|账单|导出/,balance:/余额|还有多少分|还剩多少|可用积分|钱包/,invite:/联机|同一|邀请|换身份|换人|怎么接单/,release:/放款|跑腿费.*到账|何时收|收款|确认收|拿到报酬|送达|不确认/,refund:/退款|退回|退钱|退还|退到|退给|退了|退吗|撤销|超时|取消|无人|没人接|解冻/,hold:/担保|钱呢|冻结|扣了|钱在|积分.*哪|钱.*哪|扣款|拿到钱/,agent:/人工|找人|客服|催一|调解员|申诉|投诉|争议|仲裁/,progress:/状态|结果|进度|处理.*久|处理.*没|还要等|到哪|排队/};
 if(/什么时候|多久|多长时间|几天/.test(q)&&/处理|回复|答复|调解|人工|等多/.test(q)&&!/退|放款/.test(q))return 'progress';
 for(const [k,test] of Object.entries(cues))if(test.test(q)){weights[k]=(weights[k]||0)+1.45;break}
 const best=Object.entries(weights).sort((a,b)=>b[1]-a[1])[0];return best?.[1]>=.065?best[0]:'unknown'
}
function respond(s,u,o,q,t,last){
 const k=intent(q,last),w=s.wallet[u],v=o?fee(o.n):'',who=o?users[o.a]:'',helper=o?users[o.b]:'',st=o?.state;
 const prefix=o?sn(o)+' · ':'';
 const h=o?.thread?.filter(e=>e.u==='m').at(-1),c=o?.case&&caseInfo(o,u);
 const money=o?({paid:v+' 分已放给'+helper+'，这笔订单已结清。',back:v+' 分已原路退给'+who+'，不会再付给'+helper+'。'}[st]||v+' 分仍在担保中，'+helper+'还没收到。'):'';
 const end=o&&!open(o);
 const rule=st==='review'?'转人工后不会自动放款或退款。调解员核对双方说明，再决定把积分退给'+who+'还是付给'+helper+'。':'';
 const next=({wait:'请等'+helper+'接单。若到 '+(o?time(o.due):'')+' 还没人接，积分会原路退回。',taken:'已接单。等'+helper+'标记送达，再由'+who+'确认收到。',sent:'现在等'+who+'确认收到。如有缺件，请先申请调解。',review:c?'调解进度：'+c.label+'。'+c.text+'。':(h?'调解员已留言，请在「调解记录」中查看。':'争议已进入人工队列，还没有调解员回复。')+'暂时没有确定的处理时间。',paid:money,back:money})[st];
 const global={
 balance:'你可用 '+fee(w.cash)+' 积分，另有 '+fee(w.hold)+' 积分在担保中。冻结的部分不能重复使用。',limit:'每单最多 '+fee(w.cap)+' 积分，每天上限 '+fee(w.daily)+' 积分。今天还可发 '+fee(Math.min(w.cap,w.cash,remain(s,u,t)))+' 积分的一单。在「我的 → 限额设置」可调整。',ledger:'打开「我的 → 积分账本」可看每次积分变动和当时的余额。点任意流水可回到对应订单。',duplicate:'一笔订单只能结算一次。冻结只占用额度，确认后直接从担保中转出，不会再次扣可用积分。',privacy:'这里仅使用虚拟积分，不能提现、转账或充值。请别发送真实姓名、联系方式、收款码或证件。',invite:'空间创建人可以在「我的 → 邀请同伴」选择同学身份。对方用手机打开同一网址，在「我的 → 加入空间」输入一次性邀请码。',help:'我是豚豚，负责查进度、解释积分和限额。选一笔订单再问，我可以按它的实际情况回答。只有调解员能裁定。'};
 let a=global[k];
 if(k==='visibility')a='你在这里问我的话只有你能看到。订单留言由双方查看，转人工后调解员也能看到。要回复对方，请进'+(o?.reason?'「调解记录」':'订单详情里的「联系对方」')+'。';
 if(k==='accept')a=!o?'点底栏「接单」，在接单大厅点「立即接单」。指定给你的单也在那里。':st!=='wait'?next:o.b===u?'打开这笔订单的详情，点「我要接单」。完成后点「标记送达」，对方确认后积分到账。':'这单由'+helper+'接单。你可以在订单详情点「联系对方」。';
 if(k==='create')a='点底栏「派单」，说出或写下要办的事，核对取送点、积分和接单时限后确认。积分先冻结，对方确认收到后才放款。';
 if(k==='withdraw')a=st==='review'?'转人工后不能单方面撤回。请在「调解记录」里说明双方是否已协商一致，等待调解员核实。':'这笔订单当前不在调解中。';
 if(k==='evidence'&&st==='wait')a='这笔互助还没有人接单。你可以先在订单里联系对方。接单后如果交付有问题，可以点「申请调解」。';
 if(k==='progress'&&st==='review'&&!c&&!h&&users.m==='待加入')a='还没有调解员加入，请联系空间创建人在「我的 → 邀请同伴」里邀请调解员。'+money;
 if(k==='agent'&&st==='review'&&/谁|真人/.test(q))a='我是智能客服豚豚，不是人工调解员。'+next;
 if(!a&&k==='unknown')a='这句话我还没听懂。可以问“积分到哪了”“怎么补充证据”或“多久能退款”。我不会替你确认或划走积分。';
 if(!a&&!o)a='先从上方选择一笔订单，我就能帮你核对这笔积分。已接单但尚未结清时，可在订单详情申请人工调解。';
 if(!a){
  a=({
   progress:next+(st==='review'?money:''),
   hold:money+(end?'可以在详情里查到这次变动。':rule||next),
   refund:end?money:st==='review'?money+'调解员裁定退回后，积分会立即回到'+who+'的可用余额。'+(c?next:'暂时无法承诺具体时间。'):st==='wait'?next:'已经有人接单，不再自动退回。确实没有收到或数量不对，可以申请调解。',
   release:end?money:st==='review'?money+rule:next+'确认收到后，积分立即转入接单人的可用余额。',
   evidence:end?'这单已结束，详情里保留了处理记录。':st==='review'?'在「调解记录」里写清约定内容、实际收到的数量和时间。比如“约好两袋，实际收到一袋”。目前只收文字，别发联系方式或证件。':'接单后可在订单详情点「申请调解」，写明约定、实际情况和希望如何处理。',
   agent:end?'这单已结束。'+money:st==='review'?'你已转人工。我是智能客服豚豚，可以继续查进度。发给我的问题不会转给对方，请在「调解记录」里补充给调解员。':st==='wait'?'还未接单，到期系统会自动退回。接单后如有争议，可申请人工调解。':'可以在订单详情点「申请调解」。写清问题并提交后，积分会继续冻结，由调解员核实。'
  })[k]
 }
 return {k,text:(global[k]?'':prefix)+a}
}
function chatReply(s,u,o,q,t){
 const key=o?.id||0,box=(s.chats[u]??={}),thread=(box[key]??=[]),text=words(q.text,140);
 const ans=respond(s,u,o,text,t,thread.at(-1)?.k);thread.push({q:text,a:ans.text,k:ans.k,t});if(thread.length>30)thread.shift();s.rev++
}
