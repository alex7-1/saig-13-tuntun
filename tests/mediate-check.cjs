'use strict'
// 调解工作台六条争议路径：放款、退回、要求补充后裁决、一方不回应、调解员回避、重复裁决被拒。
// 隔离临时库，虚构账号，虚拟积分。每条路径用同一订单号核对派单方、接单方、调解员、后台和账本。
// 端口默认 19510，可用 TT13_MEDIATE_PORT 覆盖。
const path=require('node:path'),fs=require('node:fs'),os=require('node:os'),{randomBytes}=require('node:crypto')
const port=Number(process.env.TT13_MEDIATE_PORT||19510)
const file=path.join(os.tmpdir(),'tt13-mediate-'+process.pid+'-'+Date.now()+'.db')
process.env.PORT=String(port);process.env.SAIG13_DB=file
const web=require('../backend/server.cjs')
const {DatabaseSync}=require('node:sqlite')
const base='http://127.0.0.1:'+port+'/saig/13/'
let n=0;const passed=[]
const test=(v,k)=>{if(!v)throw Error(k);n++}
async function call(u,op,opt={}){
 const r=await fetch(base+'api',{method:'POST',headers:{'X-TT13':'1',Cookie:u.cookie||'','Content-Type':'application/json'},body:JSON.stringify({op,sid:u.sid,actor:u.role,...opt})})
 if(r.headers.get('set-cookie'))u.cookie=r.headers.get('set-cookie').split(';')[0]
 return r.json()
}
const sync=u=>call(u,'sync',{mobile:u.role!=='m'})
const act=(u,q,rev)=>call(u,'action',{uuid:randomBytes(16).toString('hex'),action:q,rev})
const cases=u=>call(u,'cases')
const view=(u,o)=>call(u,'case',{sid:o.sid,oid:o.id})
const step=(u,o,q)=>call(u,'caseAct',{sid:o.sid,oid:o.id,...q})
const fail=r=>typeof r.err==='string'&&r.err.length>0
async function main(){
 await new Promise(r=>setTimeout(r,400))
 const db=new DatabaseSync(file)
 const people={}
 for(const [k,nick] of [['send','小禾'],['take','阿远'],['runner','可可'],['m1','林老师'],['m2','周老师'],['m3','吴同学'],['op','值班管理']]){
  const u={nick};const x=await call(u,'register',{login:'qamd'+k,nick,password:'Q'+randomBytes(12).toString('hex')})
  test(x.account,'注册 '+k);u.sid=x.account.rooms[0].id;u.role='a';u.uid=Number(db.prepare('SELECT id FROM user WHERE login=?').get('qamd'+k).id);people[k]=u
 }
 const {send,take,runner,m1,m2,m3,op}=people
 db.prepare('INSERT INTO operators VALUES(?)').run(op.uid)
 // 同空间的接单方和第三位同学（用于回避）
 for(const [u,role] of [[take,'b'],[m3,'c']]){const x=await call(send,'invite',{role});const r=await call(u,'join',{code:x.code});test(r.sid===send.sid,'加入空间');u.role=role;u.sid=r.sid}
 test(fail(await call(send,'invite',{role:'m'})),'空间里不能再邀请调解员')
 test(fail(await cases(m1)),'未任命不能进工作台')
 for(const u of [m1,m2,m3,runner]){const r=await call(op,'mediatorSet',{target:u.uid,on:true});test(r.mediators?.some(x=>x.uid===u.uid&&x.active),'任命 '+u.nick)}
 test(fail(await call(m1,'mediatorSet',{target:m2.uid,on:true})),'调解员不能任命别人')
 test((await call(m1,'who')).account.mediator===true,'调解员账号带工作台标记')
 const clock=()=>{const t=new Date(Date.now()+28800000).toISOString().slice(11,16);return {time:'23:59',byTime:(t<'23:59'?'今天 ':'明天 ')+'23:59'}}
 async function direct(value,title){
  const x=await sync(send);const r=await act(send,{type:'new',b:'b',cat:'其他',title,desc:'活动室门口交接',ttl:900,value},x.view.rev)
  test(r.last>0&&r.last<1000000,'指定单 '+title);const o={id:r.last,sid:send.sid,n:Math.round(Number(value)*100)}
  test(!fail(await act(take,{type:'take',id:o.id}))&&!fail(await act(take,{type:'send',id:o.id})),'接单送达 '+title);return o
 }
 async function hall(value,title){
  const x=await sync(send);const r=await act(send,{type:'publish',consent:true,cat:'取快递',value,title,pick:'南门驿站',dest:'教学楼',ttl:900,...clock()},x.view.rev)
  test(r.last>1000000,'全校单 '+title+' '+(r.err||''));const o={id:r.last,sid:send.sid,n:Math.round(Number(value)*100),campus:true}
  test((await act(runner,{type:'grab',id:o.id,consent:true})).last===o.id,'抢单 '+title)
  test(!fail(await act(runner,{type:'send',id:o.id})),'送达 '+title);return o
 }
 // 同一订单号在五个视角核对
 async function check(o,expect){
  const a=await sync(send),b=await sync(o.campus?runner:take)
  const A=a.view.orders[o.id],B=b.view.orders[o.id]
  test(A&&B,'双方都能看到 TT'+o.id)
  test(A.case?.st===expect.st&&B.case?.st===expect.st,'双方案件状态 '+expect.st+' 实际 '+A.case?.st+'/'+B.case?.st)
  test(a.view.audit.ok&&b.view.audit.ok,'双方账本核对')
  if(expect.state)test(A.state===expect.state&&B.state===expect.state,'订单状态 '+expect.state)
  const list=(await cases(op)).list.find(x=>x.oid===o.id&&x.sid===o.sid)
  test(list&&list.st===expect.st,'后台队列状态')
  const admin=await view(op,o);test(admin.case.st===expect.st&&admin.ledger.ok,'后台全案和账本')
  return {a,b,A,B,admin}
 }
 async function wallets(){const a=await sync(send),b=await sync(take),c=await sync(runner);return {send:a.view.wallet.a,take:b.view.wallet.b,runner:c.view.wallet.a}}

 // 1 放款：全校单，接单方没拿到积分，调解员裁决放款
 {
  const before=await wallets(),o=await hall('6','路径一 放款')
  test((await act(send,{type:'dispute',id:o.id,text:'到货包装破了，先请人核实。'})).last===o.id,'发单方申请调解')
  let q=await cases(m1);const row=q.list.find(x=>x.oid===o.id)
  test(row&&row.st==='open'&&q.counts.open>=1,'进入待受理队列')
  test(fail(await act(send,{type:'release',id:o.id,text:'自己放款'})),'当事人不能自己裁决')
  test(fail(await step(m1,o,{kind:'rule',result:'release',text:'直接裁决不受理'})),'未受理不能裁决')
  test((await step(m1,o,{kind:'accept'})).case.st==='work','受理')
  test(fail(await step(m2,o,{kind:'accept'})),'已受理的案件别人不能再受理')
  test(fail(await step(m1,o,{kind:'rule',result:'release',text:'好'})),'理由太短被拒')
  const d=await step(m1,o,{kind:'rule',result:'release',text:'包装破损不影响物品，按约定放款。'})
  test(d.case.st==='done'&&d.case.result==='release'&&d.ledger.ok,'裁决放款')
  const x=await check(o,{st:'done',state:'paid'})
  test(x.A.thread.at(-1).verdict&&x.B.thread.at(-1).verdict,'裁决理由通知双方')
  const after=await wallets()
  test(after.send.cash===before.send.cash-o.n&&after.send.hold===before.send.hold&&after.runner.cash===before.runner.cash+o.n,'放款积分正确')
  test(JSON.stringify(x.admin.log.map(e=>e.kind))==='["open","accept","rule"]','日志：申请、受理、裁决')
  passed.push('路径一 放款 TT'+o.id)
 }
 // 2 退回：指定单，接单方申请调解，裁决退回
 {
  const before=await wallets(),o=await direct('5','路径二 退回')
  test(!fail(await act(take,{type:'dispute',id:o.id,text:'到了门口没人接，物品已带回。'})),'接单方申请调解')
  test((await step(m2,o,{kind:'accept'})).case.mine,'周老师受理')
  test(!fail(await step(m2,o,{kind:'note',text:'请双方确认物品是否已带回。'})),'调解员留言')
  const d=await step(m2,o,{kind:'rule',result:'refund',text:'交接没有完成，积分退回发单方。'})
  test(d.case.result==='refund'&&d.ledger.ok,'裁决退回')
  await check(o,{st:'done',state:'back'})
  const after=await wallets()
  test(after.send.cash===before.send.cash&&after.send.hold===before.send.hold&&after.take.cash===before.take.cash,'退回积分正确')
  passed.push('路径二 退回 TT'+o.id)
 }
 // 3 要求补充后裁决
 {
  const before=await wallets(),o=await direct('4','路径三 补充')
  await act(send,{type:'dispute',id:o.id,text:'约好两袋物料，只收到一袋。'})
  await step(m1,o,{kind:'accept'})
  test(fail(await step(m1,o,{kind:'ask',to:'take',hours:5,text:'请说明第二袋'})),'截止时间只能选固定档')
  const d=await step(m1,o,{kind:'ask',to:'take',hours:24,text:'请说明第二袋物料现在在哪里。'})
  test(d.case.st==='wait'&&d.case.ask.to==='take','等补充材料')
  let x=await check(o,{st:'wait'})
  test(x.B.case.ask&&x.A.case.ask.to==='take','双方都看到正在等接单方')
  test(fail(await step(m1,o,{kind:'ask',to:'send',hours:24,text:'再问一次发单方'})),'等补充时不能重复提问')
  test(!fail(await act(send,{type:'message',id:o.id,text:'我这边只收到一袋。'})),'未被提问的一方留言')
  test((await view(m1,o)).case.st==='wait','发单方留言不算接单方补充')
  test(!fail(await act(take,{type:'message',id:o.id,text:'第二袋还在领物处，我明早送去。'})),'接单方补充')
  x=await check(o,{st:'work'})
  const r=await step(m1,o,{kind:'rule',result:'refund',text:'第二袋未送达，按约定退回。'})
  test(r.case.st==='done'&&JSON.stringify(r.log.map(e=>e.kind))==='["open","accept","ask","reply","resume","rule"]','日志：提问、补充、恢复、裁决')
  await check(o,{st:'done',state:'back'})
  const after=await wallets();test(after.send.cash===before.send.cash&&after.take.cash===before.take.cash,'补充后退回积分正确')
  passed.push('路径三 要求补充后裁决 TT'+o.id)
 }
 // 4 一方不回应：全校单，向发单方提问，截止时间到了没回复
 {
  const before=await wallets(),o=await hall('3','路径四 不回应')
  await act(runner,{type:'dispute',id:o.id,text:'送到时发单方说不要了。'})
  await step(m2,o,{kind:'accept'})
  await step(m2,o,{kind:'ask',to:'send',hours:2,text:'请说明是否还需要这件快递。'})
  await check(o,{st:'wait'})
  // 模拟两小时过去：把本案截止时间改到过去（只改隔离库）
  const row=db.prepare('SELECT data FROM space WHERE id=?').get(o.sid),s=JSON.parse(row.data),past=Date.now()-1000
  s.orders[o.id].case.ask.due=past;db.prepare('UPDATE space SET data=? WHERE id=?').run(JSON.stringify(s),o.sid);db.prepare('UPDATE dispute SET askDue=? WHERE sid=? AND oid=?').run(past,o.sid,o.id)
  const q=await cases(m2);test(q.list.find(x=>x.oid===o.id).st==='work','截止后自动回到处理中')
  const x=await check(o,{st:'work'})
  test(JSON.stringify(x.A.case.ask.miss)==='["send"]'&&JSON.stringify(x.B.case.ask.miss)==='["send"]','双方都看到发单方未回复')
  test((await view(m2,o)).log.some(e=>e.kind==='nores'&&/发单方未在截止时间前补充/.test(e.note)),'日志记下发单方未回复')
  test(!fail(await act(send,{type:'message',id:o.id,text:'晚了才看到。'}))&&(await view(m2,o)).case.st==='work','截止后回复不改变状态')
  const d=await step(m2,o,{kind:'rule',result:'release',text:'发单方未在截止前补充，按已送达记录放款。'})
  test(d.case.result==='release'&&d.log.some(e=>e.kind==='nores'),'不回应后裁决')
  await check(o,{st:'done',state:'paid'})
  const after=await wallets();test(after.runner.cash===before.runner.cash+o.n&&after.send.cash===before.send.cash-o.n,'不回应放款积分正确')
  passed.push('路径四 一方不回应 TT'+o.id)
 }
 // 5 调解员回避：同空间同学、接单人本人都不能看和受理
 {
  const o=await hall('2','路径五 回避')
  await act(send,{type:'dispute',id:o.id,text:'少了一件，需要核实。'})
  let q=await cases(m3);const row=q.list.find(x=>x.oid===o.id)
  test(row.recuse&&!row.title,'同空间同学看到需回避，看不到内容')
  test(fail(await view(m3,o))&&fail(await step(m3,o,{kind:'accept'})),'同空间同学不能查看和受理')
  test(fail(await view(runner,o))&&fail(await step(runner,o,{kind:'accept'})),'接单人本人不能受理')
  test((await cases(runner)).list.find(x=>x.oid===o.id).recuse,'接单人看到需回避')
  test((await step(m1,o,{kind:'accept'})).case.mine,'无关系的调解员受理')
  // 管理员停用正在处理的调解员，案件退回队列
  const d2=await direct('1','路径五 停用')
  await act(send,{type:'dispute',id:d2.id,text:'需要换人核实。'})
  await step(m2,d2,{kind:'accept'})
  await call(op,'mediatorSet',{target:m2.uid,on:false})
  test((await view(op,d2)).case.st==='open'&&fail(await cases(m2)),'停用后案件退回队列，停用者进不了工作台')
  await step(m1,d2,{kind:'accept'});await step(m1,d2,{kind:'rule',result:'refund',text:'换人核实后退回。'})
  await check(d2,{st:'done',state:'back'})
  const r=await step(m1,o,{kind:'rule',result:'refund',text:'核实少件，退回发单方。'})
  test(r.case.st==='done','回避后由他人裁决')
  await check(o,{st:'done',state:'back'})
  passed.push('路径五 调解员回避 TT'+o.id+'（另含停用退回 TT'+d2.id+'）')
 }
 // 6 重复裁决被拒：同一单第二次裁决、改结果、改日志都不生效
 {
  const before=await wallets(),o=await direct('7','路径六 重复')
  await act(send,{type:'dispute',id:o.id,text:'数量对不上。'})
  await step(m1,o,{kind:'accept'})
  const p=[step(m1,o,{kind:'rule',result:'release',text:'核实后放款给接单方。'}),step(m1,o,{kind:'rule',result:'refund',text:'同时提交的退回请求。'})]
  const res=await Promise.all(p)
  test(res.filter(r=>!fail(r)).length===1,'并发两次裁决只成功一次')
  test(fail(await step(m1,o,{kind:'rule',result:'refund',text:'改判退回发单方。'})),'裁决后不能改判')
  test(fail(await step(m1,o,{kind:'note',text:'裁决后补一句'}))&&fail(await step(op,o,{kind:'unassign',text:'退回'})),'裁决后不能留言或退回队列')
  let blocked=0
  for(const sql of ["UPDATE dispute SET result='refund' WHERE sid="+o.sid+" AND oid="+o.id,"DELETE FROM dispute_log WHERE cid=(SELECT id FROM dispute WHERE sid="+o.sid+" AND oid="+o.id+")","UPDATE dispute_log SET note='x'"])try{db.exec(sql)}catch{blocked++}
  test(blocked===3,'数据库拒绝改案件和日志')
  const done=res.find(r=>!fail(r)),kind=done.case.result
  const x=await check(o,{st:'done',state:kind==='release'?'paid':'back'})
  test(x.a.view.events.filter(e=>e.id===o.id&&['release','refund'].includes(e.kind)).length===1,'账本只有一笔裁决流水')
  const after=await wallets()
  test(kind==='release'?after.take.cash===before.take.cash+o.n&&after.send.cash===before.send.cash-o.n:after.send.cash===before.send.cash,'重复裁决后积分正确')
  passed.push('路径六 重复裁决被拒 TT'+o.id)
 }
 // 超时提醒：待受理超过时限
 {
  const o=await direct('1','超时提醒')
  await act(send,{type:'dispute',id:o.id,text:'一直没人处理。'})
  const s=JSON.parse(db.prepare('SELECT data FROM space WHERE id=?').get(o.sid).data),past=Date.now()-1000
  s.orders[o.id].case.due=past;db.prepare('UPDATE space SET data=? WHERE id=?').run(JSON.stringify(s),o.sid);db.prepare('UPDATE dispute SET due=? WHERE sid=? AND oid=?').run(past,o.sid,o.id)
  const q=await cases(op),row=q.list.find(x=>x.oid===o.id)
  test(row.late&&q.counts.late>=1,'后台看到超时')
  test((await view(op,o)).log.some(e=>e.kind==='late'),'超时写进日志')
  const again=(await view(op,o)).log.filter(e=>e.kind==='late').length;await cases(op)
  test((await view(op,o)).log.filter(e=>e.kind==='late').length===again,'同一次超时只提醒一次')
  passed.push('超时提醒 TT'+o.id)
 }
 const total=await cases(op)
 test(total.list.every(x=>x.st!=='done'||x.result),'已裁决都有结果')
 const final=await Promise.all([send,take,runner].map(sync))
 test(final.every(x=>x.view.audit.ok&&x.view.wallet[x.role].hold>=0),'最终全部账本核对')
 db.close()
 console.log(passed.join('\n'))
 console.log('mediate passed',n)
}
main().catch(e=>{console.log(n,e.message);process.exitCode=1}).finally(()=>{web.closeAllConnections();web.close();for(const f of [file,file+'-wal',file+'-shm'])try{fs.unlinkSync(f)}catch{}setTimeout(()=>process.exit(),300).unref()})
