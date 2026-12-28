/* The reader. Plays any book file from books/*.json; nothing here is specific to one exam.
   The build inlines the book as JSON in <script id="book">, so a page works with no
   network calls after it loads and progress never leaves the reader's browser. */
{
const B=JSON.parse(document.getElementById('book').textContent);
const GL={good:'Good',okay:'Okay, could be better',bad:'Bad'};
const K=B.outcomes,S=B.sections,STATIONS=B.stations;
const ACT={};STATIONS.forEach(s=>{ACT[s.id]=s.act||''});
const IDX={};S.forEach((s,i)=>{IDX[s.id]=i+1});
/* Endings are picked by score, highest threshold first. */
const ENDS=S.filter(s=>s.ending).sort((a,b)=>b.ending.min-a.ending.min);
/* Print scorecard numbers: a fixed shuffle so a code never hints at its grade. */
const CODES=Object.keys(K);
const NUM={};{let seed=B.printSeed||1;const a=CODES.slice();for(let i=a.length-1;i>0;i--){seed=seed*16807%2147483647;const j=seed%(i+1);[a[i],a[j]]=[a[j],a[i]]}a.forEach((k,i)=>NUM[k]=i+11)}
const pts=k=>K[k].points??B.points[K[k].grade];
const sign=n=>(n>0?'+':n<0?'−':'')+Math.abs(n);
const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* Story text may hold `inline code`. A paragraph may also be a block of code, {code, say}. */
const fmt=t=>esc(t).replace(/`([^`]+)`/g,'<code>$1</code>');
const block=c=>`<pre class="code" tabindex="0"><code>${esc(c)}</code></pre>`;
const para=x=>typeof x==='string'?`<p>${fmt(x)}</p>`:block(x.code);
const KEY='book-'+B.id;
let st={at:S[0].id,path:[],coach:false};
/* Expert mode hides the choices at a decision until the reader asks, so they recall an answer instead of
   recognizing one. It is a way of studying, not part of a story, so one setting covers every book. */
const XKEY='expert-mode';
let expert=false,shown=null;
try{expert=localStorage.getItem(XKEY)==='1'}catch(e){}
const $=id=>document.getElementById(id);
const sec=id=>S[IDX[id]-1];
const score=()=>st.path.reduce((a,p)=>a+(p.k?pts(p.k):0),0);
const endFor=n=>ENDS.find(e=>n>=e.ending.min)||ENDS[ENDS.length-1];
const range=j=>j===0?ENDS[0].ending.min+' or more':j===ENDS.length-1?(ENDS[j-1].ending.min-1)+' or less':ENDS[j].ending.min+' to '+(ENDS[j-1].ending.min-1);
const scale=`Good choices score ${sign(B.points.good)}, okay ${sign(B.points.okay)}, bad ${sign(B.points.bad)}.`;
function save(){try{localStorage.setItem(KEY,JSON.stringify(st))}catch(e){}}
function stationGrades(){const m={};for(const p of st.path){if(p.k)m[K[p.k].station]=K[p.k].grade}return m}
function visited(){const v=new Set();if(sec(st.at).station)v.add(sec(st.at).station);for(const p of st.path){if(p.k)v.add(K[p.k].station)}return v}
function draw(){
  const s=$('map'),W=s.clientWidth,H=s.clientHeight;if(!W)return;
  const per=W<560?6:9,rows=Math.ceil(STATIONS.length/per),padX=W<560?34:72,rowH=(H-24)/rows,gap=(W-2*padX)/(per-1);
  /* Long routes get more rows: grow the map so each row keeps its usual height. */
  const want=Math.round(24+rows*(W<560?69:73));if(Math.abs(H-want)>2){s.parentElement.style.height=want+'px';return}
  const pos=STATIONS.map((_,i)=>{const r=Math.floor(i/per),c=i%per,x=r%2?W-padX-c*gap:padX+c*gap;return[x,14+rowH*r+rowH*.32]});
  let d='M'+pos[0][0]+' '+pos[0][1];
  for(let i=1;i<pos.length;i++){const[,b]=pos[i-1],[x,y]=pos[i];if(y!==b){const side=x>W/2?1:-1,rx=side>0?W-padX+(W<560?30:46):padX-(W<560?30:46);d+=` C${rx} ${b} ${rx} ${y} ${x} ${y}`}else d+=` L${x} ${y}`}
  const g=stationGrades(),v=visited(),done=sec(st.at).ending||sec(st.at).final,cur=sec(st.at).station,show=st.coach||done;
  const col={good:'var(--good)',okay:'var(--okay)',bad:'var(--bad)'};
  let out=`<path d="${d}" fill="none" stroke="var(--line)" stroke-width="7" stroke-linecap="round"/>`;
  STATIONS.forEach((stn,i)=>{const k=stn.id,[x,y]=pos[i];const gr=g[k];const fill=gr?(show?col[gr]:'var(--line)'):'var(--bg)';const dash=!v.has(k)&&done?' stroke-dasharray="3 3"':'';
    if(k===cur&&!done)out+=`<circle class="cur" cx="${x}" cy="${y}" r="13" fill="none" stroke="var(--coral)" stroke-width="3"/>`;
    out+=`<circle cx="${x}" cy="${y}" r="${k===cur&&!done?10:8}" fill="${k===cur&&!done?'var(--coral)':fill}" stroke="var(--line)" stroke-width="3"${dash}/>`;
    out+=`<text x="${x}" y="${y+28}" text-anchor="middle">${esc(W<560&&stn.short?stn.short:stn.label)}</text>`});
  s.innerHTML=out;
}
new ResizeObserver(draw).observe($('map'));
/* Narration: pre-made MP3s, one per section. While Listen is on, each new section plays by itself. */
const AUD=new Set(B.audio||[]),player=new Audio();let listen=false,playing=null;
function narrate(){
  const b=$('listenBtn');b.setAttribute('aria-pressed',listen);b.textContent=listen?'Stop listening':'Listen';
  const pe=document.body.classList.contains('pe');
  if(!listen||pe||!AUD.has(st.at)){player.pause();playing=null;return}
  if(playing===st.at)return;
  playing=st.at;player.src='audio/'+st.at+'.mp3';player.play().catch(()=>{listen=false;playing=null;narrate()});
}
if(AUD.size){$('listenBtn').hidden=false;$('listenBtn').onclick=()=>{listen=!listen;playing=null;narrate()}}
function coachBox(){const last=st.path[st.path.length-1];if(!st.coach||!last||!last.k)return'';const k=K[last.k];return`<div class="coach g-${k.grade}"><strong>${GL[k.grade]} (${sign(pts(last.k))})</strong> · ${fmt(k.concept)}<br>${fmt(k.why)}</div>`}
function render(){
  const s=sec(st.at),n=IDX[st.at];
  let h=`<div class="num">${n}</div><div class="act">${s.ending?'Ending':ACT[s.station]||''}</div>${coachBox()}<h2>${esc(s.title)}</h2>`+s.text.map(para).join('');
  const hide=expert&&shown!==st.at&&s.choices&&s.choices.some(c=>c.outcome);
  if(hide)h+=`<div class="choices"><p class="hint">What would you do? Say it out loud, and say why.</p><button class="ch" id="reveal"><b>Show</b><span>Show me the choices</span></button></div>`;
  else if(s.choices)h+=`<div class="choices">`+s.choices.map((c,i)=>`<button class="ch" data-i="${i}"><b>${c.outcome?'Choose':'Turn'}</b><span>${fmt(c.text)}</span>${c.code?`<code class="code">${esc(c.code)}</code>`:''}</button>`).join('')+`</div>`;
  if(s.final)h+=`<div class="choices"><button class="ch" id="finish"><b>Turn</b><span>See how it ended</span></button></div>`;
  if(s.ending)h+=debrief();
  $('page').innerHTML=h;
  $('page').querySelectorAll('.ch[data-i]').forEach(b=>b.onclick=()=>choose(+b.dataset.i));
  const v=$('reveal');if(v)v.onclick=()=>{shown=st.at;render();$('page').querySelector('.ch[data-i]').focus({preventScroll:true})};
  const f=$('finish');if(f)f.onclick=()=>{const to=endFor(score()).id;st.path.push({from:st.at,to,k:null});st.at=to;go()};
  const a=$('again');if(a)a.onclick=restart;
  $('trail').innerHTML=st.path.filter(p=>p.k).map(p=>{const k=K[p.k];const show=st.coach||s.ending;return`<li><span class="n">${IDX[p.from]}</span><span>${fmt(k.concept)}${show?` <span class="pill g-${k.grade}">${GL[k.grade].split(',')[0]}</span>`:''}</span></li>`}).join('');
  $('trailHint').style.display=st.path.length?'none':'';
  $('backBtn').disabled=!st.path.length;
  $('coachBtn').setAttribute('aria-pressed',st.coach);
  $('expertBtn').setAttribute('aria-pressed',expert);
  narrate();
  draw();
}
function debrief(){
  const ch=st.path.filter(p=>p.k),n=score(),cnt={good:0,okay:0,bad:0};ch.forEach(p=>cnt[K[p.k].grade]++);
  let h=`<div class="tally ui"><div>Score<span>${n}</span></div><div class="g-good">Good<span>${cnt.good}</span></div><div class="g-okay">Okay<span>${cnt.okay}</span></div><div class="g-bad">Bad<span>${cnt.bad}</span></div></div>`;
  h+=`<p class="ui" style="font-size:15px;color:var(--soft)">Endings: ${ENDS.map((e,j)=>range(j)+', '+esc(e.title)).join('. ')}. ${scale}</p><h2 style="font-size:24px;margin-top:28px">Your debrief</h2><ol class="deb">`;
  h+=ch.map(p=>{const k=K[p.k];const c=sec(p.from).choices.find(c=>c.outcome===p.k);return`<li class="g-${k.grade}"><div class="h"><span class="pill">${GL[k.grade]}</span><span>Section ${IDX[p.from]} · ${fmt(k.concept)}</span></div><p class="q">You chose: ${fmt(c.text)}</p>${c.code?block(c.code):''}<p>${fmt(k.why)}</p></li>`}).join('');
  return h+`</ol><div class="choices"><button class="ch" id="again"><b>Again</b><span>Start over and try a different route</span></button></div>`;
}
function choose(i){const c=sec(st.at).choices[i];st.path.push({from:st.at,to:c.to,k:c.outcome||null});st.at=c.to;go()}
function go(){shown=null;save();render();window.scrollTo({top:0})}
function restart(){st={at:S[0].id,path:[],coach:st.coach};go()}
$('restartBtn').onclick=restart;
$('backBtn').onclick=()=>{const p=st.path.pop();if(p){st.at=p.from;go()}};
$('coachBtn').onclick=()=>{st.coach=!st.coach;go()};
$('expertBtn').onclick=()=>{expert=!expert;shown=null;try{localStorage.setItem(XKEY,expert?'1':'0')}catch(e){}render()};
/* Print edition: the same book laid out as numbered sections with a scorecard key. */
function buildPrint(){
  let h=`<h2>${esc(B.title)}: print edition</h2><p class="pdf"><a href="${esc(B.id)}-print.pdf">Download the PDF</a> or print this page.</p><div class="card"><p><strong>How to read it.</strong> Start at section 1. At each choice, write the scorecard number on a scrap of paper, then turn to the section shown. At the end, look up each number in the scorecard key at the back and add the points: good ${sign(B.points.good)}, okay ${sign(B.points.okay)}, bad ${sign(B.points.bad)}. Your total picks your ending.</p></div>`;
  h+=S.map((s,i)=>{let b=`<div class="sec"><h3><span>${i+1}</span>${esc(s.title)}</h3>`+s.text.map(para).join('');
    if(s.choices)b+=`<ul>`+s.choices.map(c=>`<li>${fmt(c.text)}${c.code?block(c.code):''} <span class="tn">Turn to ${IDX[c.to]}.${c.outcome?' Scorecard: '+NUM[c.outcome]+'.':''}</span></li>`).join('')+`</ul>`;
    if(s.final)b+=`<p><strong>Add up your scorecard.</strong></p><ul>`+ENDS.map((e,j)=>`<li>${range(j)}: <span class="tn">turn to ${IDX[e.id]}.</span></li>`).join('')+`</ul>`;
    if(s.ending)b+=`<p><em>The end. Now look up each number on your scorecard in the key to see which choices were good, bad, or okay but could have been better.</em></p>`;
    return b+`</div>`}).join('');
  const rows=CODES.slice().sort((a,b)=>NUM[a]-NUM[b]).map(k=>`<tr class="keyrow"><td class="c">${NUM[k]}</td><td class="c">${sign(pts(k))}</td><td><strong>${GL[K[k].grade]}.</strong> ${fmt(K[k].concept)}. ${fmt(K[k].why)}</td></tr>`).join('');
  h+=`<div class="sec" style="break-before:page"><h3>Scorecard key</h3><div class="scroll"><table><thead><tr><th>No.</th><th>Points</th><th>What it means</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
  h+=`<div class="sec"><p style="font-size:14px">${esc(B.factCheck||'')} ${esc(B.disclaimer||'')}</p></div>`;
  $('print').innerHTML=h;
}
buildPrint();
function route(){const pe=location.hash==='#print-edition';document.body.classList.toggle('pe',pe);$('printBtn').textContent=pe?'Back to the story':'Print edition';narrate()}
$('printBtn').onclick=()=>{location.hash=location.hash==='#print-edition'?'':'print-edition';route();window.scrollTo({top:0})};
window.addEventListener('hashchange',route);
/* Resume saved progress, but only if it still fits this version of the book. */
try{const x=JSON.parse(localStorage.getItem(KEY)||'null');if(x&&IDX[x.at]&&Array.isArray(x.path)&&x.path.every(p=>IDX[p.from]&&IDX[p.to]&&(!p.k||K[p.k])))st={at:x.at,path:x.path,coach:!!x.coach}}catch(e){}
route();render();
}
