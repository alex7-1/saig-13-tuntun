'use strict'
const fs=require('node:fs'),path=require('node:path')
process.chdir(__dirname)
const back={"city/campus-sites.json":"backend/campus-sites.json","city/core.js":"backend/core.js","city/support.js":"backend/support.js","city/talk-ai.cjs":"backend/talk-ai.cjs","kit/sites.json":"backend/sites.json"}
const read=n=>fs.readFileSync(/^(city|kit)\//.test(n)?back[n]||'frontend/'+n:'frontend/web/'+n,'utf8')
function unique(s,k){
 const j=s.indexOf(k)
 if(j<0||j!==s.lastIndexOf(k))throw Error('Missing or duplicate '+k)
 return j
}
const once=(s,k,value)=>{const i=unique(s,k);return s.slice(0,i)+value+s.slice(i+k.length)}
const splice=(s,a,b)=>s.slice(a?unique(s,a):0,b?unique(s,b):undefined)
const {data,themes,sites}=require('./frontend/kit/build.cjs')
// 校园地点只有一份（kit/lib/domain.js 的 Hub.sites）；两个 json 是给服务器读的副本，必须一致。
for(const f of ['kit/sites.json','city/campus-sites.json'])if(JSON.stringify(sites)!==read(f))throw Error('check sites '+f)
const base=read('kit/base.js'),ui=read('kit/views.js'),act=read('kit/actions.js')
const kit=[
 data,themes,splice(base,null,'async function enter('),
 splice(base,'function busyState()','async function sync('),splice(base,'async function action(q)'),
 read('kit/flow.js'),splice(ui,'const head=','function login()'),splice(ui,'function composer(','function orders()'),
 splice(ui,'function report()','function render('),
 splice(act,null,'function actionDialog('),splice(act,'async function act(x)'," case 'pay':"),
 ' }\n}\nasync function submit(form){const f=Object.fromEntries(new FormData(form));switch(form.id){',
 splice(act," case 'ask':"," case 'perform':"),'}}',
 splice(act,'async function runJob(','document.addEventListener(\'click\''),
 splice(act,"document.addEventListener('keydown'","document.addEventListener('visibilitychange'"),
 splice(act,'setInterval(()=>{\n for(const e of document.querySelectorAll','\nstart()'),
 read('kit/phone.js'),read('kit/incoming.js'),splice(read('city/talk-ai.cjs'),'function talkPrivate(', "const fs=require("),
 read('kit/talk-ai.js'),read('kit/talk-order.js'),read('kit/talk-barge.js'),read('kit/talk.js'),read('dispatch.js')
].join('\n')
const tunyaCode=read('tunya-art.js')+'\n'+read('tunya-guides.js')
const tunyaStyle=read('tunya-art.css')+'\n'+read('tunya-guides.css')
const script=tunyaCode+'\n'+['core.js','support.js','art.js','ui.js','city.js','utterance.js','voice.js','desk.js','mediate.js','events.js'].map(n=>read('city/'+n)).join('\n')
const boot='setInterval(tickTime,500);setInterval(()=>refresh(),2000);start();'
// 豚豚说话统一用小Q童声，由服务端一句一句合成（D-031）。页面不带声库，也不再有 pal-cast.mp3。
const cast=read('pal-speech.js')
if(/pal-cast|speechSynthesis/.test(cast))throw Error('圆桌不能再用声库或手机自带朗读')
const app=once(script,boot,read('shell.js')+'\n'+read('guide.js')+'\n'+cast+'\n'+read('pal-dress.js')+'\n'+read('buddy.js')+'\n'+read('unify.js')+'\n'+read('pal-scene.js')+'\n'+read('pal.js')+'\n'+read('guard.js')+'\n'+read('pal-stage.js')+'\nconst delivery=((host)=>{\n'+kit+'\n})(appBridge)\n'+boot)
new Function(app)
// 为派单组件限定样式范围，保留同一页面的导航和表单。
function component(s){
 let result='',i=0
 while(i<s.length){
  const j=s.indexOf('{',i);if(j<0)break
  let depth=1,k=j+1
  for(;k<s.length&&depth;k++){if(s[k]==='{')depth++;if(s[k]==='}')depth--}
  const selectors=s.slice(i,j).trim(),body=s.slice(j+1,k-1)
  if(selectors.startsWith('@media'))result+=selectors+'{'+component(body)+'}'
  else if(selectors.startsWith('@'))result+=selectors+'{'+body+'}'
  else if(selectors!==':root')result+=selectors.split(',').map(x=>'.kit '+x.trim()).join(',')+'{'+body+'}\n'
  i=k
 }
 return result
}
// 明暗模式（2026-12-19）：每个页面 <head> 最前面放 theme.cjs 的 boot，样式最后加自动生成的暗色覆盖。
// 用 <!--theme--> 包起来，重建时先去掉旧的再加新的。
const theme=require('./frontend/web/theme.cjs')
// 后台（desk.js）和调解（mediate.js）的样式在脚本运行时才插进页面，这里把那几段字符串读出来一起生成暗色。
function jsCss(src,marker){
 let i=unique(src,marker)+marker.length,out=''
 for(;;){
  while(/\s/.test(src[i]))i++
  const q=src[i];if(q!=="'"&&q!=='"'&&q!=='`')break
  let j=i+1
  for(;src[j]!==q;j++){if(src[j]==='\\')j++;out+=src[j]}
  i=j+1;while(/\s/.test(src[i]))i++
  if(src[i]!=='+')break
  i++
 }
 if(!out.includes('{'))throw Error('没读到样式 '+marker)
 return out
}
const scriptCss=jsCss(read('city/desk.js'),"s.id='traceStyle';\n s.textContent=")+'\n'+jsCss(read('city/mediate.js'),'const style=')
function themed(page,extra=''){
 page=page.replace(/<!--theme-->[\s\S]*?<!--\/theme-->/g,'')
 const head=page.slice(0,unique(page,'</head>'))
 const css=[...head.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m=>m[1]).join('\n')+'\n'+extra
 page=once(page,'<meta charset="utf-8">','<meta charset="utf-8"><!--theme--><script>'+theme.boot+'</script><!--/theme-->')
 return once(page,'</head>','<!--theme--><style>'+theme.dark(css)+theme.inline(page)+'</style><!--/theme--></head>')
}
let html=read('city/index.tpl')
html=once(html,'/*CSS*/',read('city/mobile.css'))
html=once(html,'/*CITY*/',['city/city.css','city/plus.css','city/travel.css'].map(read).join('\n')+'\n'+component(read('kit/style.css')+'\n'+read('kit/device.css'))+read('unify.css')+'\n'+read('guide.css')+'\n'+read('buddy.css')+'\n'+read('pal.css')+'\n'+read('pal-scene.css')+'\n'+read('pal-dress.css')+'\n'+read('guard.css')+'\n'+tunyaStyle+'\n'+read('pal-stage.css')+'\n'+read('talk.css'))
html=once(html,'/*JS*/',app)
html=themed(html.split('href="./').join('href="/saig/13/').split('src="./').join('src="/saig/13/'),scriptCss)
if(html.includes('\uFFFD')||app.includes('</script>'))throw Error('bad output')
fs.writeFileSync('frontend/city/index.html',html,'utf8')
const live=themed(once(once(read('city/live.tpl'),'/*MASCOT_STYLE*/',tunyaStyle),'/*MASCOT_CODE*/',tunyaCode))
if(live.includes('\uFFFD')||tunyaCode.includes('</script>'))throw Error('bad mascot output')
fs.writeFileSync('frontend/city/live.html',live,'utf8')
// 旧链接 mediate.html：和 admin.html 同一个登录入口，登录后直接打开“调解”板块（2026-12-18 管理和调解合成一个平台）。
// admin.html 是源文件也是正式页面：暗色那段在 <!--theme--> 里，每次重建刷新。
const adminSrc=read('city/admin.html'),admin=themed(adminSrc)
if(admin!==adminSrc)fs.writeFileSync('frontend/city/admin.html',admin,'utf8')
const mediate=once(admin,"const goto='';","const goto='调解';")
if(mediate.includes('\uFFFD'))throw Error('bad mediate output')
fs.writeFileSync('frontend/city/mediate.html',mediate,'utf8')
// 本机体验后台的免登录入口和横幅不能出现在正式页面里。
for(const [name,text] of [['index.html',html],['live.html',live],['mediate.html',mediate],['admin.html',read('city/admin.html')]])if(/demo-enter|demoBanner|TT_DEMO|免登录/.test(text))throw Error('demo switch leaked into '+name)
console.log('main, scan, mediate',Buffer.byteLength(html),Buffer.byteLength(live),Buffer.byteLength(mediate))
