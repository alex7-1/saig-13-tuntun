'use strict'
const fs=require('node:fs'),path=require('node:path')
process.chdir(__dirname)
// 源文件位置：kit/ 派单组件，core/ 结算规则（前后端共用），其余在 web/
const read=n=>{n=n.replace('city/','');return fs.readFileSync(n.startsWith('kit/')?n:['core.js','support.js'].includes(n)?'core/'+n:'web/'+n,'utf8')}
function unique(s,k){
 const j=s.indexOf(k)
 if(j<0||j!==s.lastIndexOf(k))throw Error('Missing or duplicate '+k)
 return j
}
const once=(s,k,value)=>{const i=unique(s,k);return s.slice(0,i)+value+s.slice(i+k.length)}
const splice=(s,a,b)=>s.slice(a?unique(s,a):0,b?unique(s,b):undefined)
const {data,themes,sites}=require('./kit/build.cjs')
if(JSON.stringify(sites)!==read('kit/sites.json'))throw Error('check sites')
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
 read('kit/phone.js'),read('dispatch.js')
].join('\n')
const script=['core.js','support.js','art.js','ui.js','city.js','voice.js','desk.js','events.js'].map(n=>read('city/'+n)).join('\n')
const boot='setInterval(tickTime,500);setInterval(()=>refresh(),2000);start();'
const app=once(script,boot,read('unify.js')+'\nconst delivery=((host)=>{\n'+kit+'\n})(appBridge)\n'+boot)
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
let html=read('city/index.tpl')
html=once(html,'/*CSS*/',read('city/mobile.css'))
html=once(html,'/*CITY*/',['city/city.css','city/plus.css','city/travel.css'].map(read).join('\n')+'\n'+component(read('kit/style.css')+'\n'+read('kit/device.css'))+read('unify.css'))
html=once(html,'/*JS*/',app)
html=html.split('href="./').join('href="/saig/13/').split('src="./').join('src="/saig/13/')
if(html.includes('\uFFFD')||app.includes('</script>'))throw Error('bad output')
fs.writeFileSync('web/index.html',html,'utf8')
console.log('one page',Buffer.byteLength(html))
