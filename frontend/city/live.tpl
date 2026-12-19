<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#075ad4"><meta name="robots" content="noindex">
<title>豚豚互助 · 派单与接单</title>
<style>
*{box-sizing:border-box}body{margin:0;background:linear-gradient(180deg,#e1f1ff 0%,#f1f6ff 58%,#f7faff);color:#102949;font:16px/1.55 "Segoe UI","Microsoft YaHei",system-ui,sans-serif;min-height:100vh}
main{max-width:960px;margin:auto;padding:clamp(20px,4vh,56px) 24px}header,.bar,.title{display:flex;align-items:center;justify-content:space-between;gap:14px}
header{padding-bottom:20px;border-bottom:1px solid #cadef4}header a{font-size:16px;color:#214675;font-weight:700;display:flex;align-items:center;gap:10px}
a{text-decoration:none}header img{border-radius:11px;width:36px;height:36px}#status{font-weight:600;font-variant-numeric:tabular-nums;font-size:14px;color:#076054;border-radius:30px;background:#d8f7ed;padding:7px 13px}
h1{font-size:clamp(28px,4vw,42px);margin:24px 0 4px;letter-spacing:.02em}p{margin:0;color:#506681}.grid{display:grid;grid-template-columns:1fr 1fr;gap:22px;margin:24px auto}
article{--color:#0764e8;--tint:#e8f3ff;padding:20px 28px 24px;border:1px solid white;border-radius:26px;box-shadow:0 12px 38px #1958a312;background:white;min-width:0}
article+article{--color:#b54705;--tint:#fff1df}h2{font-size:24px;letter-spacing:1px;margin:0}.title{justify-content:flex-start}.icon{background:var(--tint);color:var(--color);height:46px;width:46px;border-radius:15px;display:grid;place-items:center}
svg{width:26px;height:26px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linejoin:round;stroke-linecap:round}
article p{margin:12px 0 4px;font-size:15px}canvas{width:min(100%,33vh,305px);height:auto;aspect-ratio:1;display:block;margin:6px auto;image-rendering:pixelated}
.enter{display:flex;justify-content:center;gap:10px;align-items:center;background:var(--color);color:white;font-weight:700;border-radius:14px;padding:13px 10px;font-size:17px}.enter svg{width:20px}
footer,.bar{font-size:14px;color:#566b86}.bar{justify-content:center;gap:24px;flex-wrap:wrap;margin-top:18px}.bar a{color:#075ab9;font-weight:600}footer{text-align:center}
@media(max-width:660px){main{padding:18px 15px 30px}header{padding-bottom:14px}header a{font-size:14px;gap:6px}header img{width:28px;height:28px}#status{font-size:12px;padding:6px 9px}h1{margin:18px 0 6px}.grid{grid-template-columns:1fr;gap:14px;margin:18px 0}article{position:relative;padding:16px;border-radius:20px;display:grid;grid-template-columns:1fr 102px;column-gap:5px;align-items:center}canvas{grid-column:2;grid-row:1/3;width:100%;margin:0}.icon{width:34px;height:34px;border-radius:10px}.icon svg{width:21px}h2{font-size:20px}.title{gap:8px}article p{font-size:14px;margin:5px 0}.enter{grid-column:1/-1;margin-top:12px;padding:10px;font-size:16px}p{font-size:14px}.bar{gap:16px}footer{font-size:12px}}
/*MASCOT_STYLE*/
.scanIntro{display:flex;justify-content:space-between;align-items:center;gap:6px;padding-top:12px}
.scanIntro h1{margin:0 0 3px}.scanIntro p{margin:0}.scanIntro .ttMascot{--tt-size:105px;flex-shrink:0}
.scanLearn{display:inline-flex;font-size:14px;align-items:center;min-height:38px;padding:0 12px;background:white;color:#075ab9;vertical-align:middle;border-radius:30px;border:1px solid #c6dffc;letter-spacing:normal}
#scanGuides{max-width:520px;margin:0 auto}#scanGuides .ttGuides a svg{stroke:none}
@media(max-width:660px){.scanIntro .ttMascot{--tt-size:76px}.scanIntro h1{font-size:21px}.scanIntro p{font-size:13px}}
</style></head>
<body><main>
<header><a href="./"><img src="./app.png" alt="">武汉市青年卡 · 豚豚互助</a><span id="status" role="status">正在同步</span></header>
<div id="scanGuides"></div>
<div class="scanIntro"><div><h1>校园互助 <a class="scanLearn" href="./learn.html?read=1">看图教程</a></h1><p>扫码或点击进入。附近优先，先接先得。</p></div><span id="scanMascot"></span></div>
<div class="grid">
<article>
<div class="title"><div class="icon"><svg viewBox="0 0 24 24"><path d="m3 9 18-6-6 18-4-8zM11 13 21 3"/></svg></div><h2>我要派单</h2></div>
<p>说出需求，确认取送点和积分后发到大厅。</p>
<canvas id="send" aria-label="用户派单二维码"></canvas><a class="enter" href="./?side=send">进入派单页 <svg viewBox="0 0 24 24"><path d="M4 12h16m-6-6 6 6-6 6"/></svg></a>
</article>
<article>
<div class="title"><div class="icon"><svg viewBox="0 0 24 24"><path d="M3 7 12 3l9 4v11l-9 4-9-4zM3 7l9 4 9-4m-9 4v11M8 5l9 4"/></svg></div><h2>我要接单</h2></div>
<p>挑选顺路的订单，接单后和用户联系。</p>
<canvas id="take" aria-label="接单大厅二维码"></canvas><a class="enter" href="./?side=take">进入接单大厅 <svg viewBox="0 0 24 24"><path d="M4 12h16m-6-6 6 6-6 6"/></svg></a>
</article></div>
<footer>每个浏览器按身份独立登录 7 天 · 仅使用虚拟积分
<div class="bar"><a href="./">账号登录</a><a href="./admin.html">管理后台</a><a href="./guide.pdf">使用说明</a><a href="./flow.pdf">结算流程</a></div></footer>
</main><script src="./qr.js"></script><script>
/*MASCOT_CODE*/
document.getElementById('scanGuides').innerHTML=tunyaGuides([],true)
document.getElementById('scanMascot').innerHTML=tunyaMascot()
for(const canvas of document.querySelectorAll('canvas')){
 const target=canvas.nextElementSibling.href;
 const qr=LocalQR.create(target,{errorCorrectionLevel:'M'}).modules,n=qr.size,s=14;
 canvas.width=canvas.height=(n+8)*s;
 const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#081f41';
 for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(qr.get(i,j))ctx.fillRect((j+4)*s,(i+4)*s,s,s)
}
async function update(){
 if(document.hidden)return;
 const el=document.getElementById('status');
 try{
  const r=await fetch('./api',{method:'POST',headers:{'Content-Type':'application/json','X-TT13':'1'},body:JSON.stringify({op:'hallStats'}),signal:AbortSignal.timeout(5000)});
  const d=await r.json();if(!r.ok||!Number.isInteger(d.waiting))throw Error();
  el.textContent='待接单 '+d.waiting+' 笔'
 }catch{el.textContent='正在重连'}
}
update();setInterval(update,6000);document.addEventListener('visibilitychange',update)
</script></body></html>
