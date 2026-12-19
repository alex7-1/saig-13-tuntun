// 调解工作台模块。独立页面 mediate.html 和管理后台都用它：Mediate.mount(容器, {call:(op,参数)=>Promise})。
// 调解员看到：待受理、我处理的、已裁决；管理员另外能任命、停用调解员，把卡住的案件退回队列。
const Mediate=(()=>{
 let host=null,call=null,data=null,view=null,tab='open',busy=false,timer=0,panel='',note='',err='',draft={},kind='',way='',focus=null,trace=null
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
 const at=t=>t?new Date(t+28800000).toISOString().slice(5,16).replace('T',' '):'—'
 const pts=n=>(n/100).toFixed(2)
 function span(t){
  const m=Math.round((t-Date.now())/60000),a=Math.abs(m),txt=a<60?a+' 分钟':a<2880?Math.round(a/60)+' 小时':Math.round(a/1440)+' 天'
  return m>=0?'还剩 '+txt:'已超时 '+txt
 }
 const b=(k,label,cls='')=>'<button type="button" class="md-btn '+cls+'" data-md="'+k+'">'+label+'</button>'
 const tag=(x,cls='')=>'<span class="md-tag '+cls+'">'+esc(x)+'</span>'
 const stCls={open:'open',work:'work',wait:'wait',done:'done'}
 const style=`.md{max-width:640px;margin:0 auto;color:#122441;font:15px/1.55 "Microsoft YaHei",system-ui,sans-serif;overflow-wrap:anywhere}
.md *{box-sizing:border-box}.md h2{font-size:20px;margin:0}.md h3{font-size:16px;margin:0 0 8px}.md p{margin:4px 0}.md small{color:#5b6b82;font-size:13px}
.md-card{background:#fff;border-radius:16px;padding:14px;margin:10px 0;box-shadow:0 4px 18px #1b3b6b10}
.md-nums{display:grid;grid-template-columns:repeat(6,1fr);gap:6px;margin:10px 0}.md-nums>*{background:#fff;border-radius:12px;padding:8px 4px;text-align:center;border:2px solid transparent;font:inherit;color:inherit;cursor:pointer;min-height:56px;box-shadow:0 2px 10px #1b3b6b0d}.md-nums .on{border-color:#0d5fe0;background:#eef4ff}.md-nums b{display:block;font-size:20px}.md-nums small{font-size:12px;white-space:nowrap}.md-nums .late b{color:#d43c1e}
.md-tabs{display:flex;gap:6px;overflow-x:auto;margin:8px 0;padding-bottom:2px}.md-tabs .md-btn{flex:0 0 auto}
.md-btn{font:inherit;border:1px solid #c9d6ea;background:#fff;color:#0d4fb8;border-radius:999px;padding:8px 14px;min-height:40px;cursor:pointer}.md-btn.on{background:#0d5fe0;color:#fff;border-color:#0d5fe0}
.md-btn.main{background:linear-gradient(110deg,#ff9e17,#ff6518);color:#fff;border:0;font-weight:bold}.md-btn.wide{width:100%;margin-top:8px}.md-btn.warn{color:#b42f12;border-color:#f0b9a8}.md-btn:disabled{opacity:.55}
.md-row{display:flex;justify-content:space-between;align-items:center;gap:8px}.md-item{width:100%;text-align:left;border:0;background:#fff;border-radius:16px;padding:12px 14px;margin:8px 0;box-shadow:0 4px 18px #1b3b6b10;font:inherit;color:inherit;cursor:pointer}
.md-tag{display:inline-block;border-radius:999px;padding:1px 9px;font-size:12px;background:#eef3fb;color:#34507a;white-space:nowrap}.md-tag.open{background:#fff1dc;color:#9a5300}.md-tag.work{background:#e3efff;color:#0d4fb8}.md-tag.wait{background:#f3e8ff;color:#6b2fb3}.md-tag.done{background:#e1f6ec;color:#11714a}.md-tag.late,.md-late{background:#ffe5de;color:#b42f12}
.md-late{border-radius:10px;padding:8px 10px;margin:8px 0;font-size:14px}.md-err{background:#ffe5de;color:#8c2410;border-radius:12px;padding:10px;margin:8px 0}.md-ok{background:#e1f6ec;color:#11714a;border-radius:12px;padding:10px;margin:8px 0}
.md-kv{display:grid;grid-template-columns:5.5em 1fr;gap:4px 10px;font-size:14px}.md-kv span{color:#5b6b82}
.md-talk{border-left:3px solid #c9d6ea;padding:4px 10px;margin:8px 0}.md-talk.m{border-color:#0d5fe0}.md-talk.issue{border-color:#ff8a1f}.md-talk.verdict{border-color:#11714a;background:#f1fbf6}
.md-line{display:flex;justify-content:space-between;gap:8px;border-bottom:1px solid #eef2f8;padding:6px 0;font-size:14px}.md-line:last-child{border:0}
.md label{display:block;font-weight:bold;margin:10px 0 4px}.md select,.md textarea,.md input{width:100%;font:inherit;border:1px solid #c9d6ea;border-radius:12px;padding:9px;background:#f7faff}.md textarea{min-height:84px;resize:vertical}
.md-pick{display:flex;gap:6px;flex-wrap:wrap}.md-pick label{flex:1 1 8em;font-weight:normal;border:1px solid #c9d6ea;border-radius:12px;padding:8px;margin:0;background:#fff}.md-pick input{width:auto;margin-right:6px}
.md-bar{position:sticky;bottom:0;background:#f4f7fcee;padding:8px 0;display:flex;gap:6px;flex-wrap:wrap}.md-bar .md-btn{flex:1 1 8em}
@media(max-width:560px){.md-nums{grid-template-columns:repeat(3,1fr)}}@media(max-width:360px){.md{font-size:14px}.md-kv{grid-template-columns:5em 1fr}}`
 function css(){if(!document.getElementById('md-style')){const s=document.createElement('style');s.id='md-style';s.textContent=style;document.head.appendChild(s)}}
 const admin=()=>!!data?.me?.admin
 // 按状态分：未结＝待受理＋处理中＋等补充。调解员只看自己手里的处理中、等补充和裁决过的；管理员看全部。
 function groups(){
  const l=data.list,own=x=>admin()||x.mine,mineDone=x=>admin()||x.mine||x.mod===data.me.nick
  const g={open:l.filter(x=>x.st==='open'),work:l.filter(x=>x.st==='work'&&own(x)),wait:l.filter(x=>x.st==='wait'&&own(x)),done:l.filter(x=>x.st==='done'&&mineDone(x))}
  g.todo=[...g.open,...g.work,...g.wait];g.late=g.todo.filter(x=>x.late)
  return g
 }
 // 再按类型（快递、带饭……）和方式（全校抢单、指定同伴）分；需要回避的案件看不到类型，只算在「全部」里。
 const sorted=rows=>rows.filter(x=>(!kind||x.cat===kind)&&(!way||(way==='campus')===!!x.campus))
 function chips(rows){
  const cats=[...new Set(rows.map(x=>x.cat).filter(Boolean))],ways=[...new Set(rows.filter(x=>!x.recuse).map(x=>x.campus?'campus':'direct'))]
  const n=f=>rows.filter(f).length
  const row1=cats.length>1||kind?'<div class="md-tabs">'+b('kind:','全部类型',kind?'':'on')+cats.map(c=>b('kind:'+esc(c),esc(c)+' '+n(x=>x.cat===c),kind===c?'on':'')).join('')+'</div>':''
  const row2=ways.length>1||way?'<div class="md-tabs">'+b('way:','全部方式',way?'':'on')+[['campus','全校抢单'],['direct','指定同伴']].map(([k,l])=>b('way:'+k,l+' '+n(x=>!x.recuse&&(k==='campus')===!!x.campus),way===k?'on':'')).join('')+'</div>':''
  return row1+row2
 }
 function item(x){
  const due=x.st==='wait'?x.askDue:x.due
  return '<button type="button" class="md-item" data-md="open:'+x.sid+':'+x.oid+'"><div class="md-row"><b>'+esc(x.sn)+' · '+pts(x.n)+' 分</b>'+tag(x.label,stCls[x.st])+'</div>'+
  '<p>'+(x.recuse?'<small>你与当事人有关，需回避</small>':esc(x.title)+' <small>· '+esc(x.cat)+' · '+(x.campus?'全校抢单':'指定同伴')+'</small>')+'</p>'+
  '<div class="md-row"><small>'+(x.st==='done'?'裁决 '+(x.result==='release'?'放款':'退回')+' · '+esc(x.mod):(x.mod?esc(x.mod)+' 处理中':'申请于 '+at(x.at)))+'</small>'+(x.st==='done'?'':x.late?tag(span(due),'late'):'<small>'+(x.st==='wait'?'补充':'期限')+' '+span(due)+'</small>')+'</div></button>'
 }
 function list(){
  const g=groups(),c=data.counts
  if(!g[tab]&&tab!=='people')tab='todo'
  // 上面的数字就是分类按钮，点哪个看哪类（H1219-16）。
  const nums='<div class="md-nums">'+[['todo','未结'],['open','待受理'],['work',admin()?'处理中':'我处理中'],['wait','等补充'],['late','已超时','late'],['done','已裁决']].map(([k,l,cl])=>'<button type="button" class="'+(cl||'')+(tab===k?' on':'')+'" data-md="tab:'+k+'"'+(tab===k?' aria-pressed="true"':'')+'><b>'+g[k].length+'</b><small>'+l+'</small></button>').join('')+'</div>'
  let body
  if(tab==='people')body=people()
  else{
   const all=g[tab]||[],rows=sorted(all)
   body=chips(all)+(rows.length?rows.map(item).join(''):'<div class="md-card"><p>'+(all.length?'这一类没有案件。':({todo:'现在没有要处理的争议。当事人申请调解后会出现在这里。',open:'暂时没有待受理的案件。当事人申请调解后会出现在这里。',work:admin()?'没有正在处理的案件。':'你还没有受理案件。去「待受理」里接一件。',wait:'没有在等补充的案件。',late:'没有超时的案件。',done:'还没有已裁决的案件。'})[tab])+'</p></div>')
  }
  const hint=c.late?'<div class="md-late">有 '+c.late+' 件案件已超过时限：'+(data.limits.accept/3600000)+' 小时内要受理，受理后 '+(data.limits.handle/3600000)+' 小时内要裁决。</div>':''
  return '<div class="md-row"><h2>'+(admin()?'调解管理':'调解工作台')+'</h2><span>'+(admin()?b('tab:people','调解员',tab==='people'?'on':'')+' ':'')+b('refresh','刷新')+'</span></div><small>'+esc(data.me.nick)+(data.me.viewer?' · 只读查看':admin()?' · 管理员':' · 调解员')+' · 更新于 '+at(data.now)+'</small>'+nums+hint+body
 }
 function people(){
  const m=data.mediators||[],ro=!!data.me.viewer
  return (ro?'<div class="md-card"><p><small>只读查看：能看名单，不能任命或停用。</small></p></div>':'<div class="md-card"><h3>任命调解员</h3><p><small>从普通账号里选。管理员、扫码临时身份不能当调解员。调解员和当事人同一空间时自动回避。</small></p><form data-mdform="appoint"><label for="md-target">账号编号</label><input id="md-target" name="target" inputmode="numeric" maxlength="9" required placeholder="在「用户和权限」里查看编号">'+'<button class="md-btn main wide">任命</button></form></div>')+
  (m.length?m.map(x=>'<div class="md-card"><div class="md-row"><b>'+esc(x.nick)+' <small>编号 '+x.uid+'</small></b>'+tag(x.active?(x.stopped?'账号已停用':'在任'):'已停用',x.active&&!x.stopped?'done':'late')+'</div><p><small>任命于 '+at(x.since)+' · 处理中 '+x.working+' 件</small></p>'+(ro?'':x.active?b('stop:'+x.uid,'停用','warn wide'):b('start:'+x.uid,'重新任命','wide'))+'</div>').join(''):'<div class="md-card"><p>还没有调解员。</p></div>')
 }
 const kept=k=>draft.kind===k?esc(draft.text||''):''
 function form(){
  if(panel==='ask')return '<form class="md-card" data-mdform="ask"><h3>要求补充说明</h3><label>问谁</label><div class="md-pick">'+[['take','接单方'],['send','发单方'],['both','双方']].map(([v,l],i)=>'<label><input type="radio" name="to" value="'+v+'"'+((draft.kind==='ask'?draft.to===v:!i)?' checked':'')+'>'+l+'</label>').join('')+'</div><label for="md-hours">截止时间</label><select id="md-hours" name="hours">'+data.limits.ask.map(h=>'<option value="'+h+'"'+(h===(draft.kind==='ask'?draft.hours:24)?' selected':'')+'>'+h+' 小时内</option>').join('')+'</select><label for="md-q">要对方说明什么</label><textarea id="md-q" name="text" maxlength="120" required placeholder="例如：第二袋物料现在在哪里？">'+kept('ask')+'</textarea><p><small>双方都会在「调解记录」里看到问题和截止时间。到时没回复，案件回到你这里按已有记录处理。</small></p><button class="md-btn main wide">发出问题</button>'+b('cancel','取消','wide')+'</form>'
  if(panel==='note')return '<form class="md-card" data-mdform="note"><h3>给双方留言</h3><textarea name="text" maxlength="150" required placeholder="双方都能看到">'+kept('note')+'</textarea><button class="md-btn main wide">发送</button>'+b('cancel','取消','wide')+'</form>'
  if(panel==='rule')return '<form class="md-card" data-mdform="rule"><h3>裁决</h3><div class="md-pick">'+[['release','积分付给接单方'],['refund','积分退回发单方']].map(([v,l])=>'<label><input type="radio" name="result" value="'+v+'" required'+(draft.kind==='rule'&&draft.result===v?' checked':'')+'>'+l+'</label>').join('')+'</div><label for="md-why">裁决理由（双方都能看到）</label><textarea id="md-why" name="text" maxlength="150" required placeholder="写清核实了什么、为什么这样判">'+kept('rule')+'</textarea><label class="md-pick"><span><input type="checkbox" name="sure" required>确认后不能修改，积分立即结算</span></label><button class="md-btn main wide">确认裁决</button>'+b('cancel','取消','wide')+'</form>'
  if(panel==='unassign')return '<form class="md-card" data-mdform="unassign"><h3>退回队列</h3><p><small>案件回到「待受理」，由其他调解员接手。</small></p><textarea name="text" maxlength="80" required placeholder="说明原因，例如：发现与当事人认识">'+kept('unassign')+'</textarea><button class="md-btn warn wide">退回队列</button>'+b('cancel','取消','wide')+'</form>'
  return ''
 }
 function detail(){
  const v=view,c=v.case,o=v.order,p=v.people
  const due=c.st==='wait'?c.ask.due:c.due
  const head='<div class="md-row">'+b('back','← 返回')+'<span>'+tag(c.label,stCls[c.st])+' '+b('refresh','刷新')+'</span></div><h2 style="margin-top:8px">'+esc(v.sn)+' · '+pts(o.n)+' 分</h2><p>'+esc(o.title)+'</p>'+
   (c.st==='done'?'<div class="md-ok">'+(c.result==='release'?'已裁决：积分付给接单方':'已裁决：积分退回发单方')+'<br><small>理由：'+esc(c.reason)+' · '+esc(c.mod)+' · '+at(c.ruled)+'</small></div>':
   '<div class="'+(c.late?'md-late':'md-card')+'">'+(c.st==='open'?'等待受理，':c.st==='wait'?'等'+({send:'发单方',take:'接单方',both:'双方'})[c.ask.to]+'补充，':(esc(c.mod)+' 处理中，'))+span(due)+(c.st==='wait'?'<br><small>问题：'+esc(c.ask.text)+'</small>':'')+(c.ask?.miss?.length?'<br><small>'+c.ask.miss.map(k=>k==='send'?'发单方':'接单方').join('、')+'没有按时补充</small>':'')+'</div>')
  const info='<div class="md-card"><div class="md-row"><h3>订单</h3>'+(trace?b('trace','查这单全过程'):'')+'</div><div class="md-kv"><span>类型</span><b>'+esc(o.cat)+(o.campus?' · 全校抢单':' · 指定同伴')+'</b><span>发单方</span><b>'+esc(p.send)+'</b><span>接单方</span><b>'+esc(p.take)+'</b>'+(o.pick?'<span>取送</span><b>'+esc(o.pick)+' → '+esc(o.dest)+'</b><span>约定送达</span><b>'+esc(o.byTime)+' 前</b>':'')+(o.desc&&!o.pick?'<span>说明</span><b>'+esc(o.desc)+'</b>':'')+'<span>下单</span><b>'+at(o.at)+'</b></div></div>'
  const send='<div class="md-card"><h3>送达情况</h3><div class="md-kv"><span>接单</span><b>'+at(v.delivery.taken)+'</b><span>标记送达</span><b>'+(v.delivery.sent?at(v.delivery.sent):'没有标记送达')+'</b><span>申请调解</span><b>'+at(c.at)+' · '+esc(v.opener)+'</b></div><p><small>申请理由：'+esc(v.reason)+'</small></p></div>'
  const talk='<div class="md-card"><h3>双方陈述和留言 · '+v.thread.length+' 条</h3>'+(v.thread.length?v.thread.map(e=>'<div class="md-talk '+(e.who==='调解员'?'m ':'')+(e.issue?'issue ':'')+(e.verdict?'verdict':'')+'"><small>'+esc(e.who)+(e.name?' · '+esc(e.name):'')+' · '+at(e.t)+(e.issue?' · 申请调解':e.ask?' · 要求补充':'')+'</small><p>'+esc(e.text)+'</p></div>').join(''):'<p><small>暂无留言</small></p>')+'</div>'
  const L=v.ledger
  const money='<div class="md-card"><div class="md-row"><h3>积分流水</h3>'+tag(L.ok?'本单核对相符':'需要复核',L.ok?'done':'late')+'</div><p><small>冻结 '+pts(L.frozen)+' ＝ 担保中 '+pts(L.held)+' ＋ 已放款 '+pts(L.paid)+' ＋ 已退回 '+pts(L.back)+'</small></p>'+L.events.map(e=>'<div class="md-line"><span>'+at(e.t)+' '+esc(e.label)+'<br><small>'+(e.n?esc(e.from)+' → '+esc(e.to):esc(e.who))+'</small></span><b>'+(e.n?pts(e.n):'—')+'</b></div>').join('')+'</div>'
  const alerts='<div class="md-card"><h3>提醒送达</h3><p><small>'+(v.alerts.receipts?'':'送达回执由后台提醒记录接入。')+'当前待发送提醒 '+v.alerts.pending+' 条。</small></p></div>'
  const log='<div class="md-card"><h3>操作日志</h3>'+v.log.map(e=>'<div class="md-line"><span>'+at(e.at)+' · '+esc(e.actor)+'<br><small>'+esc(({open:'申请调解',accept:'受理',ask:'要求补充',reply:'补充说明',resume:'补充已收齐',nores:'未按时补充',note:'留言',unassign:'退回队列',late:'超时提醒',rule:'裁决'})[e.kind]||e.kind)+(e.note?'：'+esc(e.note):'')+'</small></span></div>').join('')+'<p><small>日志只能追加，不能修改或删除。</small></p></div>'
  const k=v.can,acts=[]
  if(k.accept)acts.push(b('do:accept',admin()?'我来处理':'受理这件','main'))
  if(k.rule)acts.push(b('panel:rule','裁决','main'))
  if(k.ask)acts.push(b('panel:ask','要求补充'))
  if(k.note)acts.push(b('panel:note','留言'))
  if(k.unassign)acts.push(b('panel:unassign','退回队列','warn'))
  const hint=admin()&&!data.me.viewer&&c.st!=='done'?'<div class="md-card"><small>'+(v.party?'你是这笔订单的当事人，不能自己处理，请交给调解员。':k.accept?'点「我来处理」后，你可以给双方留言、要求某一方补充说明，核实后再裁决。':k.rule?'你在处理这件：可以留言、要求补充，核实后裁决。':'调解员在处理。需要换人可以退回队列。')+'</small></div>':''
  return head+hint+(note?'<div class="md-ok">'+esc(note)+'</div>':'')+(err?'<div class="md-err">'+esc(err)+'</div>':'')+form()+info+send+talk+money+alerts+log+(acts.length&&!panel?'<div class="md-bar">'+acts.join('')+'</div>':'')
 }
 function paint(){
  if(!host)return
  if(!data){host.innerHTML='<div class="md"><div class="md-card">'+(err?'<div class="md-err">'+esc(err)+'</div>'+b('refresh','重新加载','wide'):'<p>正在加载…</p>')+'</div></div>';return}
  host.innerHTML='<div class="md">'+(view?detail():(err?'<div class="md-err">'+esc(err)+'</div>':'')+(note?'<div class="md-ok">'+esc(note)+'</div>':'')+list())+'</div>'
 }
 async function run(fn){
  if(busy)return;busy=true;err='';host?.querySelectorAll('.md-btn').forEach(x=>x.disabled=true)
  try{await fn()}catch(e){err=e?.message||'操作没有完成，请稍后再试'}finally{busy=false;paint()}
 }
 async function load(){const r=await call('cases');if(r?.out)throw Error('请重新登录');data=r}
 async function open(sid,oid){view=await call('case',{sid,oid});panel='';note=''}
 function typing(){return host&&host.contains(document.activeElement)&&document.activeElement.matches('textarea,input,select')}
 async function click(e){
  const el=e.target.closest('[data-md]');if(!el||!host.contains(el))return
  const [k,x,y]=el.dataset.md.split(':')
  if(k==='tab'){tab=x;note='';err='';paint();return}
  if(k==='kind'){kind=x||'';paint();return}
  if(k==='way'){way=x||'';paint();return}
  if(k==='trace'&&view){trace?.({sid:view.sid,oid:view.oid});return}
  if(k==='cancel'){panel='';err='';paint();return}
  if(k==='panel'){panel=x;note='';err='';paint();host.querySelector('[data-mdform] textarea')?.focus();return}
  if(k==='back'){view=null;panel='';note='';err='';await run(load);window.scrollTo?.(0,0);return}
  if(k==='refresh'){note='';await run(async()=>{await load();if(view)await open(view.sid,view.oid)});return}
  if(k==='open'){await run(()=>open(Number(x),Number(y)));window.scrollTo?.(0,0);return}
  if(k==='do'&&x==='accept'){await run(async()=>{view=await call('caseAct',{sid:view.sid,oid:view.oid,kind:'accept'});note=admin()?'这件由你处理了：可以留言、要求补充，核实后裁决':'已受理，请在时限内裁决';await load()});return}
  if(k==='stop'||k==='start'){
   if(k==='stop'&&!confirm('停用后，他手里未结的案件会退回队列。确认停用？'))return
   await run(async()=>{data={...data,...await call('mediatorSet',{target:Number(x),on:k==='start'})};note=k==='stop'?'已停用':'已任命'});return
  }
 }
 async function submit(e){
  const f=e.target.closest('[data-mdform]');if(!f||!host.contains(f))return
  e.preventDefault()
  const v=Object.fromEntries(new FormData(f)),kind=f.dataset.mdform;draft={kind,text:v.text,result:v.result,to:v.to,hours:Number(v.hours)}
  if(kind==='appoint'){await run(async()=>{data={...data,...await call('mediatorSet',{target:Number(v.target),on:true})};note='已任命'});return}
  if(kind==='rule'&&String(v.text||'').trim().length<5){err='裁决理由至少写 5 个字';paint();return}
  await run(async()=>{
   view=await call('caseAct',{sid:view.sid,oid:view.oid,kind,text:v.text,to:v.to,hours:Number(v.hours),result:v.result})
   panel='';draft={};note=({ask:'问题已发给当事人',note:'留言已发送',rule:'裁决完成，结果已通知双方',unassign:'已退回队列'})[kind]
   await load()
  })
 }
 // 从「待调解」「争议待处理」或某一单跳进来：focus 是 {sid,oid} 就直接打开那一单；是 'todo' 就看未结的，只有一件时直接打开。
 async function jump(f){
  const g=groups()
  if(f==='todo'){tab='todo';if(g.todo.length===1)await open(g.todo[0].sid,g.todo[0].oid);return}
  const hit=data.list.find(x=>x.oid===f.oid&&(f.oid>1000000||!f.sid||x.sid===f.sid))
  if(hit){await open(hit.sid,hit.oid);return}
  tab='todo';note='这一单现在不在调解队列里'
 }
 function mount(el,opt){
  css();host=el;call=opt.call;tab=opt.tab||tab||'todo';view=null;panel='';note='';err='';data=null;trace=opt.trace||null;focus=opt.focus||null
  if(focus){kind='';way=''}
  if(!el.dataset.mdBound){el.dataset.mdBound='1';el.addEventListener('click',e=>click(e).catch(()=>{}));el.addEventListener('submit',e=>submit(e).catch(()=>{}))}
  paint();run(async()=>{await load();if(focus){const f=focus;focus=null;await jump(f)}})
  clearInterval(timer)
  timer=setInterval(()=>{if(!document.hidden&&host?.isConnected&&!view&&!busy&&!typing())run(load)},20000)
 }
 return {mount}
})()
