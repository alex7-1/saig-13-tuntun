'use strict'
const path=require('node:path'),http=require('node:http'),fs=require('node:fs')
// 端口可用 TT13_TEST_PORT 覆盖（并行子线各用自己的端口段），默认仍是 18987–18989。
const port=Number(process.env.TT13_TEST_PORT)||18987
const origin='http://127.0.0.1:'+port,folder=path.join(__dirname,'../frontend/kit')
process.env.PORT=String(port+1)
process.env.MOBILE_PORT=String(port+2)
process.env.TEST_ORIGIN=origin
process.env.SAIG13_DB=(fs.mkdirSync(path.join(__dirname,'../private'),{recursive:true}),path.join(__dirname,'../private/test-')+Date.now()+'.db')
process.env.YOUTH_DB=process.env.SAIG13_DB+'.youth'
process.env.YOUTH_CORE_PORT=process.env.PORT
process.env.TT_CORE=path.join(__dirname,'../backend/core.js')
const app=require('../backend/server.cjs')
const dash=require('../backend/metrics.cjs')
const router=http.createServer((req,res)=>{
 if(req.url==='/saig/13/learn.pdf'){
  const paper=path.join(__dirname,'../release/guide/guide.pdf')
  if(fs.existsSync(paper)){res.writeHead(200,{'Content-Type':'application/pdf','Cache-Control':'no-store'});return res.end(fs.readFileSync(paper))}
 }
 if(req.url.split('?')[0]==='/saig/13/learn.html'){
  const guide=path.join(__dirname,'../release/guide/learn.html')
  if(fs.existsSync(guide)){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(fs.readFileSync(guide))}
 }
 if(req.url.startsWith('/saig/13/mobile/?'))req.url='/saig/13/mobile/'
 if(['/saig/13/mobile/sw.js','/saig/13/mobile/mobile.webmanifest'].includes(req.url)){
  res.writeHead(200,{'Content-Type':req.url.endsWith('.js')?'application/javascript':'application/manifest+json','Cache-Control':'no-store'})
  return res.end(fs.readFileSync(path.join(folder,path.basename(req.url))))
 }
 if(req.url==='/saig/13/mobile/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(fs.readFileSync(path.join(folder,'..','city','index.html')))}
 const pipe=http.request({method:req.method,host:'127.0.0.1',port:req.url==='/saig/13/mobile/data'?port+2:port+1,path:req.url,headers:req.headers},r=>{res.writeHead(r.statusCode,r.headers);r.pipe(res)})
 res.on('close',()=>{if(!res.writableEnded)pipe.destroy()});pipe.on('error',()=>res.destroy());req.pipe(pipe)
})
router.listen(port,'127.0.0.1')
module.exports=()=>{for(const s of [router,dash,app]){s.closeAllConnections();s.close()}}



