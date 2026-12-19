'use strict'
// 浏览器的原始定位用于直线距离。仅在用户点选高德后，查一次粗略地名。
// 不写入日志、订单、持久缓存。只将坐标和高德服务参数发给固定域名。
const fs=require('node:fs')
function loadKey(){
 try{return fs.readFileSync('/etc/saig13-map.key','utf8').trim()}catch{return ''}
}
module.exports=function createAreaLookup({key=loadKey(),get=globalThis.fetch,limit=600}={}){
 let day=-1,used=0,active=0
 const clean=s=>typeof s==='string'&&/^[\u3400-\u9fffA-Za-z0-9·（）()]{2,26}$/.test(s)?s:''
 async function query(path,args,signal){
  const uri=new URL('https://restapi.amap.com/v3/'+path)
  uri.search=new URLSearchParams({...args,output:'json',key})
  const r=await get(uri,{signal,redirect:'error'})
  if(!r.ok)return
  const x=await r.json()
  if(x.status==='1')return x
 }
 return async function area({lat,lng}){
  if(!key||!Number.isFinite(lat)||!Number.isFinite(lng)||lng<73||lng>136||lat<3||lat>54)return ''
  const today=Math.floor((Date.now()+28800000)/86400000)
  if(day!==today){day=today;used=0}
  if(used>=limit||active>=6)return ''
  used++;active++
  try{
   const signal=AbortSignal.timeout(3300)
   const res=await query('assistant/coordinate/convert',{coordsys:'gps',locations:lng.toFixed(4)+','+lat.toFixed(4)},signal)
   if(typeof res?.locations!=='string')return ''
   const pair=res.locations.split(',').map(Number)
   if(pair.length!==2||!pair.every(Number.isFinite)||Math.abs(pair[0]-lng)>.03||Math.abs(pair[1]-lat)>.03)return ''
   const area=await query('geocode/regeo',{location:pair.map(n=>n.toFixed(6)).join(','),radius:'200',extensions:'base'},signal)
   const a=area?.regeocode?.addressComponent
   if(!a)return ''
   const district=clean(a.district)||clean(a.city),town=clean(a.township)
   return [...new Set([district,town].filter(Boolean))].join(' · ')
  }catch{return ''}finally{active--}
 }
}
