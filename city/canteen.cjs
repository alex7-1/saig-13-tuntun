'use strict'
// 食堂和菜单：挂在已有校园地点上（地点只认 kit/lib/campus.mjs → campus-sites.json），这里只管窗口、开饭时间和菜。
// 读：所有登录的人（学生、豚豚）。写：管理员（只读查看能看全量，不能改）。改完马上生效，不用重新发布。
// 只用虚构菜单；菜价不存钱，平台只有虚拟积分（见 docs/统合/第五线-设计.md 拍板点 5）。
const places=new Map(require('./campus-sites.json').map(p=>[p.name,p]))
const seed=require('./canteen-menu.json')
const TAGS=['辣','微辣','清淡','素','葱','香菜','牛肉','猪肉','鸡肉','海鲜','面','饭','甜','汤']
// 主人偏好里的“口味和忌口”怎么挡菜：key 是偏好里存的值。
const AVOID={nospicy:{name:'不吃辣',hit:d=>d.tags.includes('辣')||d.tags.includes('微辣')},veg:{name:'素食',hit:d=>!d.tags.includes('素')},
 noscallion:{name:'不要葱',hit:d=>d.tags.includes('葱')},nocoriander:{name:'不要香菜',hit:d=>d.tags.includes('香菜')},
 nopork:{name:'不吃猪肉',hit:d=>d.tags.includes('猪肉')},noseafood:{name:'不吃海鲜',hit:d=>d.tags.includes('海鲜')}}
const LIKE=['清淡','辣','面','饭','汤','甜']
const BJ=28800000
const tm=s=>typeof s==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s)
const mins=s=>Number(s.slice(0,2))*60+Number(s.slice(3,5))
const name20=s=>typeof s==='string'&&s.trim().length>0&&s.trim().length<=20&&!/[<>]/.test(s)

module.exports=function({db,get,run,all,txn,valid,desk,taste=()=>null,spotOf=()=>''}){
 db.exec("CREATE TABLE IF NOT EXISTS canteen(id TEXT PRIMARY KEY,v TEXT NOT NULL);CREATE TABLE IF NOT EXISTS dish(id INTEGER PRIMARY KEY,cid TEXT NOT NULL REFERENCES canteen(id),v TEXT NOT NULL);CREATE INDEX IF NOT EXISTS dish_cid ON dish(cid)")
 const now=()=>Date.now()
 const day=t=>new Date(t+BJ).toISOString().slice(0,10)
 // 本机演示和检查可以用 CANTEEN_AT=12:00 把“现在几点”定住；正式服务不认这个开关。
 const fixed=process.env.NODE_ENV!=='production'&&tm(process.env.CANTEEN_AT)?mins(process.env.CANTEEN_AT):null
 const minute=t=>fixed??Math.floor((t+BJ)/60000)%1440
 // 操作记录带原因（和后台其他操作一致：停用必须填原因）。desklog 的 reason 列由 manager.cjs 建。
 const audit=(kind,who,reason=null)=>run('INSERT INTO desklog(at,kind,target,who,reason) VALUES(?,?,?,?,?)',now(),kind,0,who,reason||null)
 const why=(q,need)=>{const r=typeof q.reason==='string'?q.reason.trim():'';if(!need&&!r)return null;valid(r&&r.length<=80&&!/(?:\d[\s-]*){7,}|@|https?:/i.test(r),'停用要填原因（80 字以内，不写电话等个人资料）');return r}
 // 第一次启动时放进虚构菜单；以后都以库里为准（管理员改的不会被覆盖）。
 if(!get('SELECT 1 FROM canteen LIMIT 1'))txn(()=>{
  for(const c of seed.canteens){
   run('INSERT INTO canteen(id,v) VALUES(?,?)',c.id,JSON.stringify({site:c.site,windows:c.windows.map(([id,name])=>({id,name})),hours:c.hours.map(([meal,start,end])=>({meal,start,end})),off:false}))
   c.dishes.forEach(([name,win,tags],i)=>run('INSERT INTO dish(cid,v) VALUES(?,?)',c.id,JSON.stringify({name,win,tags,today:i===0,off:false,out:''})))
  }
 })
 const canteens=()=>all('SELECT id,v FROM canteen ORDER BY rowid').map(r=>({id:r.id,...JSON.parse(r.v)}))
 const dishes=cid=>all('SELECT id,cid,v FROM dish'+(cid?' WHERE cid=?':'')+' ORDER BY id',...(cid?[cid]:[])).map(r=>({id:r.id,cid:r.cid,...JSON.parse(r.v)}))
 const oneCanteen=id=>{const r=get('SELECT id,v FROM canteen WHERE id=?',id);return r&&{id:r.id,...JSON.parse(r.v)}}
 const oneDish=id=>{const r=Number.isSafeInteger(id)&&get('SELECT id,cid,v FROM dish WHERE id=?',id);return r&&{id:r.id,cid:r.cid,...JSON.parse(r.v)}}
 // 现在开不开：在某一段里就开，到几点；不开就说下一段几点开。
 function status(c,m){
  if(c.off)return {open:false,meal:'',until:'',next:'',why:'暂停营业'}
  const hs=[...c.hours].sort((a,b)=>mins(a.start)-mins(b.start))
  const cur=hs.find(h=>m>=mins(h.start)&&m<mins(h.end))
  if(cur)return {open:true,meal:cur.meal,until:cur.end,next:'',why:''}
  const nx=hs.find(h=>mins(h.start)>m)||hs[0]
  return {open:false,meal:'',until:'',next:nx?(mins(nx.start)>m?'':'明天 ')+nx.start:'',why:nx?nx.meal+' '+nx.start+' 开':'没有开饭时间'}
 }
 const soldOut=(d,t)=>d.out===day(t)
 const pub=(d,c)=>({id:d.id,name:d.name,win:d.win,winName:(c.windows.find(w=>w.id===d.win)||{}).name||'',tags:d.tags,today:!!d.today,canteen:c.id,site:c.site})
 const findCanteen=x=>{
  if(typeof x!=='string'||!x)return null
  return canteens().find(c=>c.id===x||c.site===x)||null
 }
 // ---- 学生、豚豚读 ----
 // 只给开着的食堂、没售罄、没停用的菜。closed 里给关着的食堂几点开，方便豚豚回“二食堂要 16:50 才开”。
 function list(uid,q){
  const t=now(),m=tm(q.at)?mins(q.at):minute(t)
  let cs=canteens()
  if(q.canteen!=null){const c=findCanteen(q.canteen);valid(c,'没有这个食堂');cs=[c]}
  const out={now:String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0'),open:[],closed:[]}
  for(const c of cs){
   const s=status(c,m)
   if(!s.open){out.closed.push({id:c.id,site:c.site,next:s.next,why:s.why});continue}
   const ds=dishes(c.id).filter(d=>!d.off&&!soldOut(d,t)).map(d=>pub(d,c))
   out.open.push({id:c.id,site:c.site,meal:s.meal,until:s.until,windows:c.windows,dishes:ds,soldOut:dishes(c.id).filter(d=>!d.off&&soldOut(d,t)).length})
  }
  return out
 }
 // 推荐 2～3 道：先按主人的忌口挡掉，再按“今日推荐、主人爱吃的口味、这次想要的口味、离主人常在点近”打分。
 function suggest(uid,q){
  const t=now(),l=list(uid,q)
  const pref=taste(uid)||{no:[],like:[]}
  const no=[...new Set([...(pref.no||[]),...(Array.isArray(q.no)?q.no:[])])].filter(k=>AVOID[k])
  const want=(Array.isArray(q.want)?q.want:[]).filter(x=>TAGS.includes(x))
  const like=(pref.like||[]).filter(x=>LIKE.includes(x))
  const spot=places.get(spotOf(uid)||'')
  let skipped=0
  const pool=[]
  for(const c of l.open){
   const p=places.get(c.site),far=spot&&p?2*(Math.abs(spot.x-p.x)+Math.abs(spot.y-p.y)):null
   for(const d of c.dishes){
    const blocked=no.filter(k=>AVOID[k].hit(d))
    if(blocked.length){skipped++;continue}
    if(want.length&&!want.every(w=>d.tags.includes(w)||(w==='清淡'&&!d.tags.includes('辣')&&!d.tags.includes('微辣'))))continue
    let score=0;const why=[]
    if(d.today){score+=3;why.push('今日推荐')}
    for(const w of want)if(d.tags.includes(w)){score+=3;why.push('合你说的“'+w+'”')}
    for(const k of like)if(d.tags.includes(k)&&!want.includes(k)){score+=2;why.push('你爱吃'+k)}
    if(far!=null&&far<=300){score+=1;why.push('离你常在的'+spotOf(uid)+'近')}
    // 同分时按日期轮换，免得天天推同一道。
    score+=((d.id*7+Number(day(t).slice(8)))%10)/100
    pool.push({...d,score,why:why.length?why:[c.meal+'在卖'],until:c.until})
   }
  }
  pool.sort((a,b)=>b.score-a.score)
  const picks=[],seen=new Set()
  for(const d of pool){if(picks.length>=3)break;if(seen.has(d.canteen)&&pool.some(x=>!seen.has(x.canteen)&&x.score>=d.score-1&&!picks.includes(x)))continue;picks.push(d);seen.add(d.canteen)}
  for(const d of pool){if(picks.length>=3)break;if(!picks.includes(d))picks.push(d)}
  const note=no.length?'按你的忌口（'+no.map(k=>AVOID[k].name).join('、')+'）避开了 '+skipped+' 道':''
  return {now:l.now,picks:picks.slice(0,3).map(({score,...d})=>({...d,reason:d.why.join(' · ')})),note,closed:l.closed,count:pool.length}
 }
 // 选了一道菜：给出任务卡草稿（字段和语音线 Speech.check 一样：item、from、to、time、fee），送到哪、几点、多少积分让主人补。
 function pick(uid,q){
  const d=oneDish(q.dish);valid(d&&!d.off,'这道菜没有了')
  const c=oneCanteen(d.cid),t=now(),s=status(c,tm(q.at)?mins(q.at):minute(t))
  valid(s.open,c.site+'现在没开（'+s.why+'）')
  valid(!soldOut(d,t),'这道菜今天卖完了')
  return {card:{item:d.name,from:c.site,to:'',time:'',fee:''},need:['to','time','fee'],dish:pub(d,c),until:s.until}
 }
 // ---- 管理员写 ----
 function cleanWindows(w){
  valid(Array.isArray(w)&&w.length>=1&&w.length<=12&&w.every(x=>x&&/^[a-z0-9]{1,8}$/.test(x.id)&&name20(x.name))&&new Set(w.map(x=>x.id)).size===w.length,'窗口要有编号和名字，最多 12 个')
  return w.map(x=>({id:x.id,name:x.name.trim()}))
 }
 function cleanHours(h){
  valid(Array.isArray(h)&&h.length>=1&&h.length<=4&&h.every(x=>x&&name20(x.meal)&&tm(x.start)&&tm(x.end)&&mins(x.start)<mins(x.end)),'开饭时间要写清哪一顿、几点开、几点关，最多 4 段')
  return h.map(x=>({meal:x.meal.trim(),start:x.start,end:x.end}))
 }
 function cleanDish(x,c){
  valid(x&&name20(x.name),'菜名 1～20 个字')
  valid(c.windows.some(w=>w.id===x.win),'没有这个窗口')
  valid(Array.isArray(x.tags)&&x.tags.length<=6&&x.tags.every(k=>TAGS.includes(k)),'口味标签只能从这些里选：'+TAGS.join('、'))
  return {name:x.name.trim(),win:x.win,tags:[...new Set(x.tags)],today:!!x.today,off:!!x.off}
 }
 function saveCanteen(x){
  valid(x&&/^[a-z0-9]{2,16}$/.test(x.id),'食堂编号用 2～16 位小写字母或数字')
  const old=oneCanteen(x.id)
  if(!old){
   valid(places.has(x.site),'食堂要挂在已有的校园地点上；新地点先加进 kit/lib/campus.mjs')
   valid(!canteens().some(c=>c.site===x.site),'这个地点已经有食堂了')
  }
  const v={site:old?old.site:x.site,windows:x.windows!=null?cleanWindows(x.windows):old?.windows,hours:x.hours!=null?cleanHours(x.hours):old?.hours,off:x.off!=null?!!x.off:!!old?.off}
  valid(v.windows&&v.hours,'新食堂要写窗口和开饭时间')
  if(old&&x.windows!=null){const used=dishes(x.id).filter(d=>!v.windows.some(w=>w.id===d.win));valid(!used.length,'还有 '+used.length+' 道菜在要删的窗口里，先改菜的窗口')}
  run('INSERT INTO canteen(id,v) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET v=excluded.v',x.id,JSON.stringify(v))
  return {id:x.id,...v,created:!old}
 }
 function saveDish(x){
  if(x?.id!=null){
   const old=oneDish(x.id);valid(old,'没有这道菜')
   const c=oneCanteen(old.cid)
   const v={...cleanDish({...old,...x,win:x.win??old.win,tags:x.tags??old.tags},c),out:old.out}
   if(v.name!==old.name)valid(!dishes(c.id).some(d=>d.id!==old.id&&d.name===v.name),'这个食堂已经有这道菜')
   run('UPDATE dish SET v=? WHERE id=?',JSON.stringify(v),old.id)
   return {id:old.id,cid:c.id,...v}
  }
  const c=oneCanteen(x?.canteen);valid(c,'没有这个食堂')
  const v={...cleanDish(x,c),out:''}
  valid(!dishes(c.id).some(d=>d.name===v.name),'这个食堂已经有这道菜')
  valid(dishes(c.id).length<80,'一个食堂最多 80 道菜')
  const id=Number(run('INSERT INTO dish(cid,v) VALUES(?,?)',c.id,JSON.stringify(v)).lastInsertRowid)
  return {id,cid:c.id,...v}
 }
 // 批量导入：JSON（canteens、dishes 两个数组）或表格文字（每行：食堂编号,窗口编号,菜名,口味用/隔开）。
 // 同一食堂同名的菜就更新，没有就新加；先全部检查，有一行不对就整批不导，并说第几行。
 function importMenu(q){
  let cs=Array.isArray(q.canteens)?q.canteens:[],ds=Array.isArray(q.dishes)?q.dishes:[]
  if(typeof q.table==='string'){
   valid(q.table.length<=60000,'表格太长，一次最多 500 行')
   ds=ds.concat(q.table.split(/\r?\n/).map(s=>s.trim()).filter(s=>s&&!/^食堂/.test(s)).map(s=>{const [canteen,win,name,tags='']=s.split(/[,，\t]/).map(x=>x.trim());return {canteen,win,name,tags:tags?tags.split(/[\/、]/).filter(Boolean):[]}}))
  }
  valid(cs.length+ds.length>0,'没有要导入的内容')
  valid(cs.length<=20&&ds.length<=500,'一次最多 20 个食堂、500 道菜')
  return txn(()=>{
   let made=0,changed=0,added=0
   cs.forEach((c,i)=>{try{saveCanteen(c).created?made++:changed++}catch(e){throw Error('第 '+(i+1)+' 个食堂：'+e.message)}})
   ds.forEach((d,i)=>{try{
    const c=oneCanteen(d?.canteen);valid(c,'没有这个食堂')
    const same=dishes(c.id).find(x=>x.name===String(d.name||'').trim())
    if(same){saveDish({...d,id:same.id,canteen:undefined});changed++}else{saveDish(d);added++}
   }catch(e){throw Error('第 '+(i+1)+' 道菜：'+e.message)}})
   return {canteens:made,dishes:added,changed}
  })
 }
 function admin(uid,q){
  valid(desk.staff(uid),'需要管理员权限')
  const t=now()
  if(q.do==='all')return {tags:TAGS,today:day(t),canteens:canteens().map(c=>({...c,status:status(c,minute(t)),dishes:dishes(c.id).map(d=>({...d,soldOut:soldOut(d,t)}))}))}
  valid(desk.operator(uid),'只读查看不能改菜单')
  if(q.do==='canteen'){const reason=why(q,q.canteen?.off===true&&!oneCanteen(q.canteen?.id)?.off);const r=saveCanteen(q.canteen);audit((r.created?'新增食堂：':'修改食堂：')+r.site+(r.off?'（暂停营业）':''),uid,reason);return r}
  if(q.do==='dish'){const reason=why(q,q.dish?.off===true&&(q.dish?.id==null||!oneDish(q.dish.id)?.off));const r=saveDish(q.dish);audit('菜单：'+(q.dish?.id!=null?'修改 ':'新加 ')+r.name+(r.off?'（停用）':r.today?'（今日推荐）':''),uid,reason);return r}
  if(q.do==='soldOut'){
   const d=oneDish(q.id);valid(d,'没有这道菜');valid(typeof q.out==='boolean','请说明是售罄还是恢复')
   const v={...d,out:q.out?day(t):''};delete v.id;delete v.cid
   run('UPDATE dish SET v=? WHERE id=?',JSON.stringify(v),d.id)
   audit('菜单：'+d.name+(q.out?' 今天售罄':' 恢复供应'),uid)
   return {id:d.id,name:d.name,soldOut:q.out}
  }
  if(q.do==='import'){const reason=why(q,[...(Array.isArray(q.canteens)?q.canteens:[]),...(Array.isArray(q.dishes)?q.dishes:[])].some(x=>x?.off===true));const r=importMenu(q);audit('菜单批量导入：新食堂 '+r.canteens+'，新菜 '+r.dishes+'，更新 '+r.changed,uid,reason);return r}
  throw Error('不认识的操作')
 }
 function api(uid,q){
  if(q.op==='canteenAdmin')return admin(uid,q)
  if(q.do==='list')return list(uid,q)
  if(q.do==='suggest')return suggest(uid,q)
  if(q.do==='pick')return pick(uid,q)
  if(q.do==='tags')return {tags:TAGS,avoid:Object.entries(AVOID).map(([k,v])=>({k,name:v.name})),like:LIKE}
  throw Error('不认识的操作')
 }
 return {api,list,suggest,pick,TAGS,AVOID,LIKE,set taste(f){taste=f},set spotOf(f){spotOf=f}}
}
