'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
process.chdir(__dirname);
const {doAction,settleDue,auditAll,newDB,seed,subset,remain,respond}=new Function(['core.js','support.js'].map(f=>fs.readFileSync('../core/'+f,'utf8')).join('\n')+';return {doAction,settleDue,auditAll,newDB,seed,subset,remain,respond}')();
const start=Date.parse('2026-12-18T10:00:00+08:00');
let t=start,s=newDB();
function action(u,type,q={}){const r=doAction(s,u,{type,...q},t++);assert(auditAll(s).ok);return r}
const order=(value,n=900)=>action('a','new',{b:'b',title:'帮忙取两本书',desc:'请核对数量',value,cat:'借还书',ttl:n});
function expectFailure(fn){const v=JSON.stringify(s);assert.throws(fn);assert.equal(v,JSON.stringify(s))}
assert.equal(Object.keys(seed(t).orders).length,20);
assert.equal(s.wallet.a.cap,5000);expectFailure(()=>order(50.01));expectFailure(()=>order(-1));expectFailure(()=>order('1.555'));
action('a','limits',{cap:25,daily:35});const i=order(25);expectFailure(()=>order(10.01));expectFailure(()=>action('b','pay',{id:i}));
const j=order(10,10);expectFailure(()=>order(.01));assert.equal(remain(s,'a',t),0);
expectFailure(()=>action('a','take',{id:i}));action('b','take',{id:i});action('b','send',{id:i});
action('a','pay',{id:i});assert.equal(s.wallet.b.cash,22500);expectFailure(()=>action('a','pay',{id:i}));
t+=11000;expectFailure(()=>action('b','take',{id:j}));assert.deepEqual(settleDue(s,t),[j]);assert.deepEqual(settleDue(s,t),[]);assert.equal(remain(s,'a',t),1000);
assert.equal(s.wallet.a.cash,17500);assert.equal(s.wallet.a.hold,0);assert(auditAll(s).ok);
t=Date.parse('2026-12-18T23:59:59+08:00');const k=order(10,10);t+=15000;assert.equal(remain(s,'a',t),3500);settleDue(s,t);assert.equal(remain(s,'a',t),3500);
for(const rule of ['refund','release']){
 s=newDB();const id=order(12);action('b','take',{id});action('b','message',{id,text:'放到约好位置了。'});action('b','send',{id});
 assert.deepEqual(subset(s,'m').orders,{});action('a','dispute',{id,text:'只收到一本，需要核对。'});expectFailure(()=>action('a','pay',{id}));expectFailure(()=>action('b',rule,{id,text:'核对完成'}));assert.equal(subset(s,'m').orders[id].thread.length,2);
 expectFailure(()=>action('c','message',{id,text:'不应可见'}));action('m','message',{id,text:'请核实放书的位置。'});action('b','message',{id,text:'我再确认一下。'});
 action('a','ask',{id,text:'积分还冻着吗'});assert.equal(s.wallet.a.hold,1200);assert.deepEqual(subset(s,'b').chats,{});assert.deepEqual(subset(s,'m').chats,{});
 assert.match(subset(s,'a').chats[id][0].a,/12.00 分仍在担保/);assert.match(respond(s,'a',s.orders[id],'少东西了怎么办',t).text,/调解记录/);
 assert.deepEqual(settleDue(s,t+86400000),[]);action('m',rule,{id,text:'双方核对一致。'});expectFailure(()=>action('m',rule,{id,text:'再次操作'}));assert.equal(s.wallet.a.hold,0);assert.equal(s.wallet.b.cash,rule==='refund'?20000:21200);assert.equal(s.wallet.b.cash+s.wallet.a.cash,40000);
 const invalid=structuredClone(s);invalid.events[0].ac+=1;assert(!auditAll(invalid).ok)
}
s=newDB();t=start;
const single=order(8),long=order(10,3600),otherBefore=JSON.stringify(s.orders[long]);
const jump=(id,mode='15min')=>({id,expectedDue:s.orders[id].due,mode});
const original=jump(single);expectFailure(()=>action('b','advance',original));
action('a','advance',original);
assert.equal(s.orders[single].state,'back');assert.equal(s.wallet.a.cash,19000);
assert.equal(s.wallet.a.hold,1000);assert.equal(remain(s,'a',t),14000);
assert.equal(JSON.stringify(s.orders[long]),otherBefore);
assert.deepEqual(s.events.slice(-2).map(e=>e.kind),['advance','timeout']);
expectFailure(()=>action('a','advance',original));assert.deepEqual(settleDue(s,t),[]);
const times=jump(long);action('a','advance',times);assert.equal(s.orders[long].due,times.expectedDue-900000);
expectFailure(()=>action('a','advance',times));action('a','advance',jump(long,'expiry'));assert.equal(s.wallet.a.cash,20000);
const taken=order(2);action('b','take',{id:taken});expectFailure(()=>action('a','advance',jump(taken)));
action('a','dispute',{id:taken,text:'核对数量'});expectFailure(()=>action('a','advance',jump(taken)));
assert.equal(s.wallet.a.hold,200);assert(auditAll(s).ok);
console.log('Tests passed: balance, caps, date boundaries, timeout, role isolation, disputes, support, ledger audit, fast-forward and duplicate prevention.');
