let circle=null,circleSeq=0,circleKey=''
const dishes=Campus.shops.flatMap(shop=>shop.items.map(item=>({item,from:shop.name})))
const meal=d=>d&&(d.meal||Hub.group(d.item)==='带餐'||dishes.some(x=>x.item===d.item))
const genericMeal=s=>/^(一份|份|带)?(饭|餐|饭菜|午饭|晚饭|早餐|外卖)$/.test(s)
const draftKey=()=>JSON.stringify([space,me,draft?.from,draft?.to,draft?.time,draft?.fee])
async function refreshCircle(){
 if(!data||staff())return false
 const seq=++circleSeq,epoch=stamp,key=draftKey()
 const c=await request('youth',{sid:space,from:draft?.from,to:draft?.to,time:draft?.time,fee:draft?.fee},true)
 if(seq!==circleSeq||epoch!==stamp||c.role!==me||c.sid!==space||key!==draftKey())return false
 const changed=JSON.stringify(c)!==JSON.stringify(circle)||key!==circleKey
 if(circle&&c.inbox.some(x=>!circle.inbox.some(y=>y.ref===x.ref)))notify('同伴想请你带饭。')
 if(circle?.own&&!c.own&&!busy)notify('邀请已结束，请查看订单。')
 circle=c;circleKey=key
 return changed
}
const youthCall=(op,q)=>request(op,{sid:space,...q},true)
const newAsks=()=>circle?.inbox.filter(x=>x.answer==='wait').length||0
const ratingDue=o=>o.state==='paid'&&circle?.book[o.id]&&!circle.book[o.id].mine
function pendingReviews(){
 const todo=all().filter(ratingDue)
 if(!todo.length)return ''
 return btn('order:'+todo[0].id,ic('list',17)+todo.length+' 单待评价'+chevron,'bannerlink')
}
function menuBlock(d){
 if(!meal(d))return ''
 const choices=dishes.map((x,i)=>btn('dish:'+i,esc(x.item),d.item===x.item?'chosen':'')).join('')
 return '<div class="chips dishes">'+choices+'</div>'
}
function matches(){
 if(!peers().length)return inviteHint()
 const ordered=members().sort((a,b)=>{
  const l=circle?.partners[a],r=circle?.partners[b]
  return Number(!!l?.reason)-Number(!!r?.reason)||(l?.meters??2000)-(r?.meters??2000)||(r?.credit||0)-(l?.credit||0)
 })
 const target=draft.only||''
 const options=[['','询问合适同伴'],...ordered.map(k=>[k,'只问 '+names[k]])]
 if(target&&!ordered.includes(target))options.push([target,'该同伴暂不可选'])
 return '<article class="box pick">'+top('同伴意向',tag('未冻结'))+select('askOnly','指定同伴',options,target)+ordered.filter(k=>!target||k===target).map(k=>{
  const p=circle?.partners[k],fresh=circleKey===draftKey()
  const hint=!fresh?'待核对':p?.reason||'可询问'
  return '<div class="match">'+avatar(k)+'<div><b>'+esc(names[k])+'<tt-companion hidden data-seat="'+k+'"></tt-companion></b><p>信用 '+(p?.credit??'—')+(fresh&&p?.meters!=null?' · '+p.meters+' 米':'')+'</p>'+(p?.info?'<p>'+esc(p.info)+'</p>':'')+'</div>'+tag(hint,p?.reason?'warm':'')+'</div>'
 }).join('')+'<p>先问报酬和时间，选定后再共享取送点。</p></article>'
}
function inboxBlock(){
 return (circle?.inbox||[]).map(x=>'<article class="box askbox">'+top('帮忙带饭',tag(point(x.n)+' 积分','warm'))+
 '<b>'+esc(names[x.a])+'</b> · '+fmt(x.by)+' 前送到<p>'+esc(circle.partners[x.a]?.info||'')+'</p><p>'+(x.answer==='yes'?'同意':'邀请')+'至 '+fmt(x.expires).slice(-5)+' · 未共享地点</p>'+
 (x.answer==='yes'?'<div class="between"><b>已答应，等对方选你</b>'+btn('decline:'+x.ref,'撤回同意','link')+'</div>':'<div class="buttons">'+btn('decline:'+x.ref,'没空')+btn('willing:'+x.ref,'愿意帮忙','primary')+'</div>')+'</article>').join('')
}
function ownBlock(){
 const r=circle?.own
 if(!r)return ''
 const state=r.chosen?'核对订单中':r.targets.some(x=>x.answer==='yes')?'有人愿意帮忙':r.targets.some(x=>x.answer==='wait')?'豚豚正在帮你问':'这轮没人能接'
 return '<article class="box askbox">'+top(state,tag('带饭'))+
 '<div class="between"><b>'+esc(r.item)+'</b><strong>'+point(r.n)+' 积分</strong></div>'+route(r.from,r.to)+
 '<p>'+fmt(r.by)+' 前送到 · 邀请至 '+fmt(r.expires).slice(-5)+'</p>'+
 r.targets.map(x=>'<div class="match">'+avatar(x.b)+'<div><b>'+esc(names[x.b])+'</b><p>信用 '+(circle.partners[x.b]?.credit??'—')+'</p></div>'+
 (r.chosen?tag('核对中'):x.answer==='yes'?btn('choose:'+x.b,'选这位','primary small'):tag(x.answer==='wait'?'等回复':x.answer==='expired'?'同意超时':'暂时没空','warm'))+'</div>').join('')+
 (r.chosen?'':'<div class="between"><small>未冻结积分</small>'+btn('withdraw:'+r.ref,'撤回修改','link')+'</div>')+'</article>'
}
function inviteAuth(b){
 const r=circle?.own,x=r?.targets.find(t=>t.b===b&&t.answer==='yes')
 if(!x||x.at+120000<=now()||r.expires<=now())throw Error('同意已过期，请撤回后再问。')
 pop('book','确认派单','<div class="ticket"><h3>'+esc(r.item)+'</h3><p>'+esc(r.from)+' → '+esc(r.to)+'</p><p>'+fmt(r.by)+' 前送到</p></div><div class="checks">'+
 ['冻结 '+point(r.n)+' 虚拟积分','同意共享本单取送点','和'+names[b]+'当面交接'].map(s=>'<label><input type="checkbox" name="ok">'+esc(s)+'</label>').join('')+'</div><p>无人接单，'+period(r.ttl)+'后自动退回。</p>'+
 btn('confirmAuth','确认派单','primary wide','id="confirmAuth" disabled'))
 authorization={kind:'book',q:{ref:r.ref,b,agreed:x.at,rev:data.rev,approve:['fee','place','meet']},rev:data.rev,epoch:stamp,until:Date.now()+Math.min(r.expires-now(),x.at+120000-now(),120000)}
}
async function booked(grant){
 const r=await youthCall('book',grant.q)
 if(r.sid!==space||r.role!==me||!r.view?.orders?.[r.last])throw Error('请刷新查看订单。')
 apply(r);closeSheet();draft=null;question='';response='';text='';peer='';sel=r.last;page='detail';prevPage='home'
 circle.own=null;await refreshCircle().catch(()=>{});render(true)
}
async function askPeers(){
 const d=draft
 if(missing(d))throw Error(missing(d))
 const date=day(now()+(d.time<=fmt(now()).slice(-5)?86400000:0))
 if(d.only&&!peers().includes(d.only))throw Error('请重新选择同伴。')
 await youthCall('search',{only:d.only||'',d:{item:d.item,from:d.from,to:d.to,fee:d.fee,ttl:Number(d.ttl),time:d.time,date}})
 draft=null;text='';question='';response='';peer='';page='home'
 await refreshCircle();render(true)
}
async function withdraw(ref){
 const r=circle?.own
 if(!r||r.ref!==ref)throw Error('请刷新再试。')
 await youthCall('withdraw',{ref})
 circle.own=null
 newDraft({...Hub.fresh(),meal:true,item:r.item,from:r.from,to:r.to,time:r.time,fee:point(r.n),ttl:r.ttl})
 await refreshCircle();render()
}
function settingsPanel(){
 const p=circle?.settings
 if(!p)throw Error('请刷新再试。')
 const checks=Object.keys(names).filter(k=>k!==me&&['a','b','c','d'].includes(k)&&names[k]).map(k=>'<label><input type="checkbox" name="block" value="'+k+'" '+(p.block.includes(k)?'checked':'')+'>'+esc(names[k])+'</label>').join('')
 pop('prefs','带饭设置','<form id="prefs">'+select('on','新邀请',[['on','接收邀请'],['off','暂停接单']],p.on?'on':'off')+
 '<div class="split">'+field('min','最低积分',p.min,'','type="number" min="0" max="50" required')+select('radius','距取餐点',[[0,'不限'],[300,'300 米内'],[600,'600 米内'],[1000,'1 公里内']],p.radius)+'</div>'+
 '<p>限距离时，请先设置接单点。</p><div class="split">'+field('start','开始时间',p.start,'','type="time" required')+field('end','结束时间',p.end,'','type="time" required')+'</div><p>北京时间，起止相同为全天。</p>'+
 '<h3>公开资料</h3><div class="split">'+select('hobby','虚构兴趣',[['','不公开'],...['纸雕','观星','阅读','运动'].map(x=>[x,x])],p.hobby)+select('club','虚构社团',[['','不公开'],...['手作社','读书社','跑步社'].map(x=>[x,x])],p.club)+'</div>'+
 (checks?'<h3>屏蔽邀请</h3><div class="checks">'+checks+'</div>':'')+
 '<p>不提供手机号、宿舍号或课表。</p><button class="primary wide">保存设置</button></form>')
}
async function savePrefs(form,f){
 await youthCall('settings',{settings:{on:f.on==='on',min:+f.min,start:f.start,end:f.end,radius:+f.radius,hobby:f.hobby,club:f.club,block:new FormData(form).getAll('block')}})
 closeSheet();await availability();await refreshCircle();render();notify('接单设置已保存。')
}
function creditPanel(){
 const s=circle?.self
 if(!s)return
 pop('credit','我的信用','<div class="runner"><small>空间 '+space+' · 信用分</small><h1>'+s.credit+'</h1><div class="numbers">'+[['履约',s.ok+'/'+s.count],['收到评价',s.n],['平均星级',s.n?s.mean.toFixed(1):'—']].map(([k,v])=>'<div><small>'+k+'</small><strong>'+v+'</strong></div>').join('')+'</div></div>'+
 '<p>履约率 '+(s.rate*100).toFixed(1)+'% × 70 ＋ 平均星级 × 6，四舍五入。没有记录时按全部履约和 4 星起算。</p><p>放款算履约，调解退回算未完成。超时未接不计。双方都评完才计星级。</p><details><summary>哪些单不计分？</summary><p>按结算时间，同两人七天内从第四单起、同一人十分钟内从第三单起、一天内三人循环满星的最后一单。只检查已互评的订单。</p></details>'+pendingReviews())
}
function outcome(o){
 if(staff()||!circle)return ''
 const r=circle.trail[o.id],b=circle.book[o.id]
 const trail=r?'<article class="box">'+top('豚豚邀约',tag(r.count+' 人'))+'<div class="between"><small>'+fmt(r.asked).slice(-5)+' 询问</small>'+chevron+'<small>'+fmt(r.yes).slice(-5)+' 答应</small>'+chevron+'<small>'+fmt(r.ok).slice(-5)+' 授权</small></div></article>':''
 if(!b)return trail
 const a=b.mine?'<div class="between"><b>我给 '+b.mine+' 星</b><b>'+(b.received?'收到 '+b.received+' 星':'等对方评价')+'</b></div>':'<p>给 '+esc(names[o.a===me?o.b:o.a])+' 评几星？双方都评完才公开。</p><div class="starrow">'+[1,2,3,4,5].map(n=>btn('rate:'+n,'★ '+n,'soft','aria-label="'+n+' 星"')).join('')+'</div>'
 return '<article class="box scores">'+top('本单互评',btn('credit','信用 '+circle.self.credit+chevron,'link'))+a+
 (b.flags.length?'<p>未计分 · '+esc(b.flags.join('、'))+'</p>':'')+'</article>'+trail
}
