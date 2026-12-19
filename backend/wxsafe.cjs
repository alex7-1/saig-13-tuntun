'use strict'
// 小程序内容安全检测（微信 msg_sec_check 2.0）。
// - 只在服务器上有小程序密钥时工作：/etc/saig13-wx.key，内容 {"appid":"wx…","secret":"…"}。密钥不进代码、备份和对话。
//   测试用环境变量 SAIG13_WX_KEY（同样的 JSON）和 SAIG13_WX_API（模拟接口地址）。
// - 没有密钥：什么都不做，原流程不变。
// - 微信要求带发言人的 openid：小程序外壳把 wx.login 的一次性登录码交给网页，网页调 wxBind 换成一个随机凭条，
//   之后请求头 X-TT13-WX 带凭条。openid 只存在服务器，不回给网页，不和账号绑定。
// - 判为 risky 的挡回；review 和 pass 放行。微信接口出错或超时放行（不让检测故障挡住互助），记数供后台查看。
const fs=require('node:fs'),crypto=require('node:crypto')
const KEY_FILE='/etc/saig13-wx.key'
const HOLD=12*3600000
// 这些键里是账号、编号、坐标、密码、命令名，不是同学写的话。
const SKIP=new Set(['op','sid','uuid','password','old','login','code','wxcode','token','subscription','fix','secret','sig','actor','type','command','mode','rev','id','role','engine','voice','pick','expectedDue','ttl','value','cap','daily','hours','b','room'])
// 会写进别人能看到的文字的请求。场景：1 资料，2 评论，3 论坛，4 社交日志。
const SCENE={register:1,rename:1,feedback:2,feedbackMore:2,ticketReply:2,action:4,pal:4,talkAI:4}

module.exports=({db,get,run,mediateOps=[]})=>{
 db.exec('CREATE TABLE IF NOT EXISTS wxbind(id TEXT PRIMARY KEY, openid TEXT NOT NULL, until INTEGER NOT NULL)')
 const count={checked:0,blocked:0,failed:0,skipped:0}
 let cache={at:0,key:null},token={value:'',until:0}
 const api=()=>(process.env.SAIG13_WX_API||'https://api.weixin.qq.com').replace(/\/$/,'')
 function key(){
  const env=process.env.SAIG13_WX_KEY
  if(!env&&Date.now()-cache.at<60000)return cache.key
  let k=null
  try{
   const raw=env||fs.readFileSync(KEY_FILE,'utf8')
   const j=JSON.parse(raw)
   if(/^wx[0-9a-f]{16}$/.test(j.appid)&&/^[0-9a-zA-Z]{16,64}$/.test(j.secret))k={appid:j.appid,secret:j.secret}
  }catch{}
  if(!env)cache={at:Date.now(),key:k}
  return k
 }
 const hash=v=>crypto.createHash('sha256').update(v).digest('hex')
 async function call(url,body){
  const r=await fetch(url,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(3500)})
  const j=await r.json()
  if(!r.ok||(j.errcode&&j.errcode!==0))throw Error('wx '+(j.errcode||r.status))
  return j
 }
 async function accessToken(k){
  if(token.value&&Date.now()<token.until)return token.value
  const j=await call(api()+'/cgi-bin/stable_token',{grant_type:'client_credential',appid:k.appid,secret:k.secret})
  token={value:j.access_token,until:Date.now()+Math.max(60,(j.expires_in||7200)-300)*1000}
  return token.value
 }
 // 一次性登录码换 openid，回给网页一个随机凭条。没密钥时回 {off:true}，网页照常用。
 async function bind(code){
  const k=key()
  if(!k)return {off:true}
  if(typeof code!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(code))throw Error('登录码无效，请重新打开小程序')
  const q=new URLSearchParams({appid:k.appid,secret:k.secret,js_code:code,grant_type:'authorization_code'})
  let j
  try{j=await call(api()+'/sns/jscode2session?'+q)}catch{throw Error('微信暂时连不上，请重新打开小程序')}
  if(typeof j.openid!=='string'||!j.openid)throw Error('微信暂时连不上，请重新打开小程序')
  const handle=crypto.randomBytes(24).toString('base64url'),now=Date.now()
  run('DELETE FROM wxbind WHERE until<?',now)
  run('INSERT INTO wxbind(id,openid,until) VALUES(?,?,?)',hash(handle),j.openid,now+HOLD)
  return {handle}
 }
 // 把请求里同学写的话拿出来：跳过编号、命令等键，只要带中文或空格、标点的字符串和长字符串。
 function texts(q){
  const out=[]
  const walk=(v,k,depth)=>{
   if(depth>5||out.length>40)return
   if(typeof v==='string'){
    const s=v.trim()
    if(s&&!SKIP.has(k)&&(/[^\x21-\x7e]/.test(s)||s.length>24))out.push(s)
   }else if(Array.isArray(v))v.forEach(x=>walk(x,k,depth+1))
   else if(v&&typeof v==='object')for(const [kk,x] of Object.entries(v))walk(x,kk,depth+1)
  }
  walk(q,'',0)
  return [...new Set(out)]
 }
 const scene=op=>SCENE[op]||(mediateOps.includes(op)?2:0)
 // 发出前检查。没密钥、不是要发文字的请求、不是小程序里来的（没有凭条），都直接放行。
 async function check(op,q,handle){
  const sc=scene(op)
  if(!sc)return
  const k=key()
  if(!k)return
  const row=typeof handle==='string'&&handle.length<80?get('SELECT openid FROM wxbind WHERE id=? AND until>?',hash(handle),Date.now()):null
  if(!row){count.skipped++;return}
  const list=texts(q)
  if(!list.length)return
  const all=list.join('\n')
  const parts=[];for(let i=0;i<all.length&&parts.length<4;i+=2500)parts.push(all.slice(i,i+2500))
  for(const content of parts){
   let j
   try{j=await call(api()+'/wxa/msg_sec_check?access_token='+encodeURIComponent(await accessToken(k)),{content,version:2,scene:sc,openid:row.openid})}
   catch(e){count.failed++;if(/wx (40001|42001)/.test(e.message))token={value:'',until:0};return}
   count.checked++
   if(j.result?.suggest==='risky'){count.blocked++;throw Error('这段话里有不合适的内容，请改一改再发')}
  }
 }
 const forget=handle=>{if(typeof handle==='string')run('DELETE FROM wxbind WHERE id=?',hash(handle))}
 return {bind,check,texts,forget,stats:()=>({on:!!key(),...count})}
}
