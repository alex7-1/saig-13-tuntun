'use strict'
// 豚豚的话发给模型前换代号：昵称、楼名、取件点先换成 ⟦A⟧ ⟦B1⟧ ⟦L1⟧ 这种代号，模型看不到真名和地点；回来再换回去。
// 2026-12-18 用户定：豚豚说话改用主人 ChatGPT 额度里的模型（astra.cjs），DeepSeek 的调用和钥匙读取都删了；
// 数字守门、每天次数、同时几句、几秒超时这些限制都撤了，只留这一条保护：名字和地点不外发。
// 也不发性别、手机号、宿舍等任何个人资料（pal.cjs 只把编好代号的情况交给这里）。
// 和 pal.cjs 放在同一个目录，服务器上平铺也能找到。
const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
// 一本代号簿：同一个真名或地点始终是同一个代号。
function codebook(){
 const fwd=new Map(),back=new Map(),count={}
 const code=(real,pre)=>{
  if(typeof real!=='string'||!real)return ''
  if(fwd.has(real))return fwd.get(real)
  count[pre]=(count[pre]||0)+1
  const c='⟦'+pre+(pre==='A'?'':count[pre])+'⟧'
  fwd.set(real,c);back.set(c,real);return c
 }
 // 把一段话里出现的真名、地点换成代号（先长后短，免得“3号楼”吃掉“3号楼下”）
 const mask=text=>{
  const words=[...fwd.keys()].sort((a,b)=>b.length-a.length)
  if(!words.length||typeof text!=='string')return text
  return text.replace(new RegExp(words.map(escape).join('|'),'g'),x=>fwd.get(x))
 }
 // 模型回来的话把代号换回真名；有不认识的代号就不用（返回 null），免得把“⟦B9⟧”给人看
 const unmask=out=>{
  if(typeof out!=='string')return null
  const s=out.replace(/\s*\n\s*/g,' ').trim().replace(/^["“「]|["”」]$/g,'')
  if(!s||s.length>200)return null
  const text=s.replace(/⟦[^⟧]{1,6}⟧/g,c=>back.has(c)?back.get(c):'\u0000')
  return text.includes('\u0000')||/[⟦⟧]/.test(text)?null:text
 }
 return {code,mask,unmask,has:c=>back.has(c)}
}
module.exports={codebook}
