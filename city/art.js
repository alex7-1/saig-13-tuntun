const glyphs={
 home:'M3 10 12 3l9 7v10H3z M9 20v-7h6v7',list:'M8 5H4v16h16V5h-4M9 3h6v4H9ZM8 11h8M8 16h6',chat:'M3 5Q3 3 6 3h12q3 0 3 3v9q0 3-3 3H9l-6 4ZM8 10h.1M12 10h.1M16 10h.1',user:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 7 0 0 1 16 0',plus:'M4 12h16M12 4v16',right:'m9 5 7 7-7 7',left:'m15 5-7 7 7 7',down:'m5 9 7 7 7-7',close:'m6 6 12 12M18 6 6 18',check:'m4 12 5 5L20 6',lock:'M5 10h14v11H5ZM8 10V7a4 4 0 0 1 8 0v3M12 14v3',wallet:'M3 6h17v14H3V6l13-4v4M21 10h-6v6h6Z',shield:'M12 2 3 6v5q0 7 9 11 9-4 9-11V6ZM8 12l3 3 5-6',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 6v6l4 2',people:'M14 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM3 21a7 7 0 0 1 14 0M17 4q7 3 0 7M18 15q4 1 4 6',switch:'M3 7h17l-4-4M21 17H4l4 4',send:'M3 4l18 8-18 8 3-8ZM6 12h10',hint:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM9 9c0-4 7-4 6 0 0 2-3 2-3 5m0 3h.1',ledger:'M5 3h14v18l-4-2-3 2-3-2-4 2ZM9 8h6m-6 4h5',logout:'M10 4H4v16h6m-2-8h13m-5-5 5 5-5 5',cap:'M3 6h9m4 0h5M3 17h4m4 0h10M16 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM11 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',eye:'M2 12Q12-3 22 12 12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',export:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',pin:'M20 10q0 5-8 12-8-7-8-12a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',copy:'M9 9h12v12H9zM15 6V3H3v12h3'
};
function ic(k,w=21){return '<svg width="'+w+'" height="'+w+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+glyphs[k]+'"/></svg>'}
function brand(){return '<svg width="34" height="34" viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="16" fill="#047b70"/><path fill="#eaffef" d="M8 26Q10 12 25 13Q35 13 37 24L42 20Q44 27 38 30C35 38 18 40 10 30L6 30Z"/><path d="M21 13Q22 7 27 6L29 15" fill="#eaffef"/><circle cx="17" cy="22" r="2.4" fill="#054e4b"/><path d="M9 27Q18 31 22 26" fill="none" stroke="#087665" stroke-width="2" stroke-linecap="round"/><circle cx="23" cy="23" r="2" fill="#fcb67a"/></svg>'}
function swim(){return `<svg class="swim" viewBox="0 0 304 215" aria-hidden="true">
<defs>
<linearGradient id="body" x2="0.3" y2="1"><stop stop-color="#eeffff"/><stop offset=".32" stop-color="#aef0f7"/><stop offset="1" stop-color="#3ab4bd"/></linearGradient>
<linearGradient id="flipper" x2="0" y2="1"><stop stop-color="#5dc8d0"/><stop offset="1" stop-color="#1e8998"/></linearGradient>
</defs>
<circle cx="189" cy="102" r="84" fill="#f9df89"/><circle cx="189" cy="102" r="74" fill="#ffecad"/>
<g fill="#d2fff3" opacity=".8"><path d="M2 71q4-12 17-8 6-20 26-9 10-2 16 17zM243 51q1-11 13-9 10-16 26 1 10-2 16 8z"/></g>
<path d="M0 164Q72 139 155 159T310 142V215H0Z" fill="#53caba" opacity=".6"/>
<g transform="rotate(-9 158 125)">
<path d="M125 79Q142 24 167 38Q151 52 166 81" fill="url(#flipper)"/>
<path d="M214 139Q237 116 261 132Q263 111 296 106Q295 133 270 143Q292 158 288 176Q258 176 248 155L213 163Z" fill="url(#flipper)"/>
<path d="M57 121C53 53 163 23 209 107Q236 149 265 136C259 172 217 197 158 191C97 185 68 163 52 141Q35 123 57 121Z" fill="url(#body)" stroke="#207e89" stroke-width="2"/>
<path d="M49 132Q67 146 113 137Q165 125 194 166Q232 171 251 153Q210 205 128 183Q67 168 49 132Z" fill="#f9ffef"/>
<path d="M58 136Q83 149 112 132" fill="none" stroke="#08434b" stroke-width="4.2" stroke-linecap="round"/>
<ellipse cx="97" cy="107" rx="10.5" ry="13.5" fill="#093d4d"/><circle cx="94" cy="102" r="4" fill="white"/><ellipse cx="124" cy="120" rx="13" ry="6.6" fill="#ffac94"/>
<path d="M80 83Q103 62 130 65" stroke="#fff" stroke-width="7" stroke-linecap="round" fill="none" opacity=".8"/>
<path d="M147 65Q170 80 174 119Q172 143 155 165" stroke="#ff995b" stroke-width="9" fill="none"/>
<g transform="rotate(9 180 141)"><rect x="121" y="134" rx="10" width="79" height="53" fill="#c26731"/><rect x="121" y="131" rx="9" width="79" height="51" fill="#ffaa4d"/><path d="M121 151v-15q0-6 9-6h61q9 0 9 6v15q-34 15-79 0" fill="#ffce66"/><rect x="155" y="150" width="13" height="15" rx="4" fill="#fff9d6"/></g>
<path d="M186 117Q157 118 151 141Q141 160 163 156Q188 148 202 126" fill="url(#body)" stroke="#298d96" stroke-width="2"/>
</g>
<path d="M-3 191Q46 167 95 192T189 191T307 173V220H-3Z" fill="#0a9f91"/><path d="M3 194Q50 173 95 194T189 193T307 175" fill="none" stroke="#c4fff1" stroke-width="6"/>
<g fill="#fff9d5"><path d="M50 81l4 11 10 4-10 4-4 11-4-11-10-4 10-4Z M230 25l4 10 9 3-9 4-4 10-4-10-10-4 10-3Z"/><circle cx="240" cy="87" r="5"/><circle cx="35" cy="157" r="6"/></g></svg>`}
function avatar(u){
 if(/^x\d+$/.test(u))u='d';
 const bg={a:'#ffd994',b:'#ade4fa',c:'#f7c7da',d:'#ccd6fd',m:'#a8e7d4'}[u],hair={a:'#733d23',b:'#243d4c',c:'#643452',d:'#324076',m:'#18463e'}[u];
 return `<svg class="avatar" aria-hidden="true" viewBox="0 0 54 54"><circle cx="27" cy="27" r="27" fill="${bg}"/><path d="M11 45V25Q11 7 27 7T43 25V45Z" fill="${hair}"/><path d="M11 48Q14 39 27 39T43 48Q28 60 11 48" fill="${hair}"/><rect x="14" y="15" width="26" height="27" rx="12" fill="#ffe1bd"/><path d="${u==='a'||u==='c'?'M12 27Q9 7 27 8Q44 9 42 26Q31 22 28 14Q25 23 12 27':'M12 23Q14 6 26 7Q43 7 42 23L32 17L28 21L21 18Z'}" fill="${hair}"/><path d="M21 28v1m12-1v1" stroke="#3e3026" stroke-width="3" stroke-linecap="round"/><path d="M24 34q3 3 6 0" stroke="#9d4f3f" stroke-width="1.6" fill="none"/>${u==='c'||u==='a'?'<circle cx="39" cy="13" r="5" fill="#f48859"/>':''}</svg>`
}
function pic(cat){
 const n=topics.indexOf(cat);
 const paths=[
 '<path fill="#ce7132" d="M7 16L26 7l19 8v23l-19 9-19-9Z"/><path fill="#ffbe60" d="M7 16l19 9v22L7 38Z"/><path fill="#ffdb91" d="M7 16L26 7l19 8-19 10Z"/><path d="M18 11l18 9v10l-5 2V22l-18-9" fill="#ee9341"/><rect x="12" y="25" width="9" height="7" rx="2" fill="white"/>',
 '<path d="M8 29a18 17 0 0 1 36 0" fill="#fefcf1"/><circle cx="24" cy="22" r="8" fill="#ffbc39"/><path d="M5 26h42Q44 44 26 44T5 26Z" fill="#f77956"/><path d="M9 33Q26 40 43 33" stroke="#ffd1a4" stroke-width="3" fill="none"/><path d="M32 26L46 5M36 26L51 9" stroke="#794033" stroke-width="3" stroke-linecap="round"/>',
 '<rect x="10" y="7" width="33" height="39" rx="5" fill="#24638f"/><rect x="12" y="9" width="29" height="33" rx="3" fill="#fff"/><rect x="9" y="5" width="33" height="35" rx="4" fill="#46abc2"/><path d="M16 5v35" stroke="#298599" stroke-width="3"/><path d="M22 15h14m-14 6h9" stroke="white" stroke-width="3" stroke-linecap="round"/><path d="M28 39v10l4-4 4 4V39" fill="#ffaf4d"/>',
 '<rect x="13" y="5" width="26" height="34" fill="white" rx="3"/><rect x="5" y="16" width="42" height="23" rx="6" fill="#8e83ce"/><rect x="12" y="29" width="28" height="18" rx="2" fill="#fff"/><path d="M17 35h19m-19 5h13" stroke="#8e83ce" stroke-width="2.5"/><circle cx="38" cy="22" r="2" fill="white"/>',
 '<rect x="7" y="17" width="38" height="29" rx="6" fill="#1aa898"/><path d="M16 20q0-22 10-12 10-10 10 12" fill="none" stroke="#18726f" stroke-width="4"/><path fill="#fff5df" d="M26 39Q11 26 21 24Q24 23 26 26Q28 23 31 24Q41 26 26 39"/>'];
 return '<span class="pic pic'+n+'"><svg viewBox="0 0 52 52" aria-hidden="true">'+paths[n]+'</svg></span>'
}
