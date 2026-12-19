'use strict'
// 本机启动：只监听 127.0.0.1，数据库建在 private/（不进仓库）。打开 http://127.0.0.1:8833/saig/13/
const path=require('node:path'),http=require('node:http'),fs=require('node:fs')
const env=process.env,port=Number(env.HALL_PORT||8833)
if(env.NODE_ENV==='production')throw Error('这个启动脚本只用于本机')
fs.mkdirSync(path.join(__dirname,'private'),{recursive:true})
env.PORT=String(port+1);env.MOBILE_PORT=String(port+2);env.YOUTH_CORE_PORT=env.PORT
env.TEST_ORIGIN='http://127.0.0.1:'+port
env.TT_CORE=path.join(__dirname,'backend','core.js')
env.SAIG13_DB=env.SAIG13_DB||path.join(__dirname,'private','tt13.db')
env.YOUTH_DB=env.YOUTH_DB||path.join(__dirname,'private','youth.db')
require('./backend/server.cjs')
require('./backend/metrics.cjs')
http.createServer((req,res)=>{
 if(req.headers.host!=='127.0.0.1:'+port||req.method==='POST'&&req.headers.origin!==env.TEST_ORIGIN){res.writeHead(403);return res.end()}
 if(req.url.startsWith('/saig/13/mobile/?'))req.url='/saig/13/mobile/'
 if(req.url==='/saig/13/mobile/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(fs.readFileSync(path.join(__dirname,'frontend','city','index.html')))}
 const up=http.request({hostname:'127.0.0.1',port:req.url==='/saig/13/mobile/data'?port+2:port+1,path:req.url,method:req.method,headers:{...req.headers,'x-real-ip':'127.0.0.1'}},r=>{res.writeHead(r.statusCode,r.headers);r.pipe(res)})
 up.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end()})
 req.pipe(up)
}).listen(port,'127.0.0.1',()=>console.log(env.TEST_ORIGIN+'/saig/13/'))
