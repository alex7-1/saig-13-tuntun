'use strict'
// Local entry point for the integrated API and the mobile companion service.
const path=require('node:path'),http=require('node:http')
const env=process.env
const port=Number(env.HALL_PORT||8833)
env.PORT=String(port+1)
env.MOBILE_PORT=String(port+2)
env.YOUTH_CORE_PORT=env.PORT
env.TEST_ORIGIN='http://127.0.0.1:'+port
env.TT_CORE=path.join(__dirname,'..','core','core.js')
env.SAIG13_DB=env.SAIG13_DB||path.join(__dirname,'..','private.db')
env.YOUTH_DB=env.YOUTH_DB||path.join(__dirname,'..','youth.db')
if(env.NODE_ENV==='production')throw Error('Use this launcher only on localhost.')
require('./server.cjs')
require('../kit/metrics.cjs')
http.createServer((req,res)=>{
 if(req.headers.host!=='127.0.0.1:'+port||req.method==='POST'&&req.headers.origin!==env.TEST_ORIGIN){
  res.writeHead(403);res.end();return
 }
 const headers={...req.headers,'x-real-ip':'127.0.0.1'}
 const r=http.request({hostname:'127.0.0.1',port:req.url==='/saig/13/mobile/data'?port+2:port+1,path:req.url,method:req.method,headers},up=>{
  res.writeHead(up.statusCode,up.headers);up.pipe(res)
 })
 r.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end()})
 req.pipe(r)
}).listen(port,'127.0.0.1',()=>console.log(env.TEST_ORIGIN+'/saig/13/'))

