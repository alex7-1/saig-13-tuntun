'use strict'
// 14 号检查：信用分公式和三种刷分直接对着信用规则模块（credit.cjs）测，不开服务、不开浏览器。
// 公式：信用分 = 70 × 履约率 + 6 × 平均星级，四舍五入；没有记录时按全部履约、4 星起算。
// 刷分：同两人七天内第 4 单起（重复互评）；同一人十分钟内第 3 单起（密集互评）；一天内三人转圈互给满星（环形满星）。被标的单不计分。
const assert=require('node:assert/strict')
const {inspect,score}=require('../backend/credit.cjs')
const H=3600000,M=60000,t0=Date.UTC(2026,11,10)
let checks=0;const ok=(v,m)=>{assert.ok(v,m);checks++}
const row=(a,b,t,x=5,y=5,done=true)=>({a,b,t,ok:done,x,y})
const flags=list=>inspect(list).map(r=>r.flags.join('、')||'计分')

// 公式
ok(score([],'甲').credit===94,'没有记录：70×1 + 6×4 = 94')
const two=inspect([row('甲','乙',t0,5,4),row('甲','丙',t0+2*H,5,5)])
ok(score(two,'甲').credit===Math.round(70*1+6*4.5),'两单都履约，收到 4 星和 5 星：70 + 6×4.5 = 97')
const failed=inspect([row('甲','乙',t0,5,5),row('甲','丙',t0+2*H,null,null,false)])
const s=score(failed,'甲');ok(s.rate===0.5&&s.credit===Math.round(70*0.5+6*5),'一单退回算没履约：70×0.5 + 6×5 = 65')

// 1 重复互评：同两人七天内第 4 单（每单隔一天，避开十分钟规则）
const r1=flags([0,1,2,3].map(i=>row('甲','乙',t0+i*24*H+i*H)))
ok(r1.slice(0,3).every(x=>x==='计分'),'前 3 单照常计分');ok(r1[3].includes('重复互评'),'第 4 单标“重复互评”')
// 2 密集互评：同一人十分钟内第 3 单（和不同的人）
const r2=flags([row('丙','丁',t0),row('丙','戊',t0+3*M),row('丙','己',t0+6*M)])
ok(r2[0]==='计分'&&r2[1]==='计分','前 2 单照常计分');ok(r2[2].includes('密集互评'),'第 3 单标“密集互评”')
// 3 环形满星：一天内 A→B、B→C、C→A 都是 5 星
const r3=flags([row('A','B',t0),row('B','C',t0+2*H),row('C','A',t0+4*H)])
ok(r3[2].includes('环形满星'),'转回来那一单标“环形满星”')
// 对照：正常互评不标；隔开一周的同两人不算重复
ok(flags([row('甲','丙',t0),row('乙','丁',t0+5*H,4,5)]).every(x=>x==='计分'),'正常互评不误标')
ok(flags([0,1,2,3].map(i=>row('甲','乙',t0+i*3*24*H))).every(x=>x==='计分'),'同两人隔三天一单，一周内不满 4 单，不标')
// 被标的单不进分数
const marked=inspect([row('甲','乙',t0,1,1),row('甲','丙',t0+3*M,1,1),row('甲','丁',t0+6*M,5,5)])
ok(marked[2].flags.length&&score(marked,'甲').n===2,'被标的第 3 单不算进平均星级')

console.log('14 号 信用公式和三种刷分 · 检查 '+checks+' 项通过')
