'use strict'
// 依次跑 tests/ 里的检查，每项用自己的临时库和端口，不连线上。只跑某一题：node tests/run.cjs 14
const {spawnSync}=require('node:child_process'),path=require('node:path')
const all=[['pal-api.cjs','11 号 豚豚商量'],['guard.cjs','12 号 主人授权和隐私'],['campus-ledger.cjs','13 号 担保结算对账'],['mediate-check.cjs','13 号 争议调解'],['credit-rules.cjs','14 号 信用公式和刷分'],['pal-match.cjs','15 号 找最合适的 3 个'],['pal-diary.cjs','16 号 性格和日记']]
const want=process.argv.slice(2),list=want.length?all.filter(([,name])=>want.some(n=>name.startsWith(n+' 号'))):all
if(!list.length){console.log('没有这道题的检查，题号是 11–16');process.exit(1)}
let port=19600,bad=0
for(const [file,name] of list){
 port+=40
 const env={...process.env,TT13_TEST_PORT:String(port),TT13_GUARD_PORT:String(port+10),TT13_MEDIATE_PORT:String(port+20)}
 const r=spawnSync(process.execPath,[path.join(__dirname,file)],{env,encoding:'utf8',timeout:600000})
 const last=(r.stdout||'').trim().split('\n').pop()
 if(r.status===0)console.log('通过  '+name+'  '+last)
 else{bad++;console.log('失败  '+name+'\n'+((r.stderr||'')+(r.stdout||'')).trim().split('\n').slice(-12).join('\n'))}
}
process.exit(bad?1:0)
