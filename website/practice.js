(function(){
const {D,C}=FX; const IMGSRC=window.QIMG?(p=>window.QIMG[p]):(p=>'images/'+p);
const PER=20;
const chs=[...new Map(D.map(q=>[q.ch,q.chn])).entries()].sort((a,b)=>a[0]-b[0]);
const chName=Object.fromEntries(chs);
const FORMAT_ORDER={'MCQ':1,'1 Mark':2,'2 Marks':3,'3 Marks':4,'4 Marks':5,'5 Marks':6,'6 Marks':7,'Case Based':8};
const FORMATS=[...new Set(D.map(q=>q.f))].sort((a,b)=>(FORMAT_ORDER[a]||99)-(FORMAT_ORDER[b]||99));
const DIFFS=['Easy','Medium','Hard'];
function getYears(q){
  if(!q.pyq)return [];
  const s=String(q.pyq).trim();
  const m=s.match(/(?:S)?(?:19|20)\d\d(?:-\d\d)?/g);
  if(m&&m.length)return [...new Set(m)];
  if(s.length<15&&!/not mentioned/i.test(s))return [s];
  return [];
}
const allYears=[...new Set(D.flatMap(getYears))].sort((a,b)=>{
  const na=parseInt(a.replace(/\D/g,''))||0;
  const nb=parseInt(b.replace(/\D/g,''))||0;
  return nb-na;
});
function matchesYear(q,selectedYears){
  if(!selectedYears||!selectedYears.size)return true;
  const yrs=getYears(q);
  for(const y of yrs){if(selectedYears.has(y))return true}
  return false;
}
// topic order = first appearance within chapter
const tOrder={};D.forEach(q=>{const k=q.ch+'|'+q.t;if(!(k in tOrder))tOrder[k]=Object.keys(tOrder).length});
const S={chs:new Set(),tops:new Set(),yrs:new Set(),fmts:new Set(),diffs:new Set(),status:'all',from:'',to:'',text:'',page:1};
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const lbl=d=>C.DIFFICULTY_LABELS[d]||d;
const tk=q=>q.ch+'|'+q.t;
let list=[];
const chip=(on,attr,html,cls)=>`<button class="chip${on?' on':''}${cls?' '+cls:''}" ${attr}>${html}</button>`;
function facetMatches(q, excluded){
  const txt=S.text.trim().toLowerCase();
  if(excluded!=='ch'&&S.chs.size&&!S.chs.has(q.ch))return false;
  if(excluded!=='top'&&S.tops.size&&!S.tops.has(tk(q)))return false;
  if(excluded!=='yr'&&S.yrs.size&&!matchesYear(q,S.yrs))return false;
  if(excluded!=='fmt'&&S.fmts.size&&!S.fmts.has(q.f))return false;
  if(excluded!=='diff'&&S.diffs.size&&!S.diffs.has(q.d))return false;
  if(txt&&!((/^\d+\.\d+$/.test(txt)?q.n===txt:q.n.includes(txt))||q.t.toLowerCase().includes(txt)||q.chn.toLowerCase().includes(txt)||(q.pyq&&String(q.pyq).toLowerCase().includes(txt))))return false;
  const p=FX.progress()[q.id];
  if(S.status==='att'&&!(p&&p.att))return false;
  if(S.status==='un'&&p&&p.att)return false;
  if(S.status==='ok'&&!(p&&p.correct===true))return false;
  if(S.status==='bad'&&!(p&&p.correct===false))return false;
  return true;
}
function buildChapters(){
  $('#fch').innerHTML=chs.map(([n,t])=>chip(S.chs.has(n),`data-ch="${n}"`,`${n}. ${esc(t)} <small>${D.filter(q=>q.ch===n&&facetMatches(q,'ch')).length}</small>`)).join('');
  $('#chsub').textContent=S.chs.size?`${S.chs.size} selected`:'none selected = all';
}
function buildTopics(){
  const pool=S.chs.size?chs.filter(c=>S.chs.has(c[0])):chs;
  // prune topics from deselected chapters
  [...S.tops].forEach(k=>{if(S.chs.size&&!S.chs.has(+k.split('|')[0]))S.tops.delete(k)});
  let h='';
  pool.forEach(([n,t])=>{
    const m=new Map();D.filter(q=>q.ch===n&&facetMatches(q,'top')).forEach(q=>m.set(q.t,(m.get(q.t)||0)+1));
    h+=`<div class="glabel">Ch ${n} · ${esc(t)}</div>`;
    [...m.entries()].forEach(([tp,c])=>{const k=n+'|'+tp;h+=chip(S.tops.has(k),`data-t="${esc(k)}"`,`${esc(tp)} <small>${c}</small>`)});
  });
  $('#ftop').innerHTML=h;
  $('#tsub').textContent=S.chs.size?(S.tops.size?`${S.tops.size} selected`:'none selected = all topics of chosen chapters'):(S.tops.size?`${S.tops.size} selected`:'showing all chapters\' topics');
}
function ensureYearBox(){
  let yrBox=$('#fbox-yr');
  if(!yrBox&&allYears.length){
    const boxes=document.querySelectorAll('.fbar .fbox');
    if(boxes.length>=3){
      yrBox=document.createElement('div');
      yrBox.className='fbox';
      yrBox.id='fbox-yr';
      yrBox.innerHTML='<div class="fh"><b>3 · PYQ Years</b><span class="sub" id="yrsub"></span><button id="clryr" class="linkbtn">clear</button></div><div id="fyr" class="chips"></div>';
      boxes[2].parentNode.insertBefore(yrBox,boxes[2]);
      const fmtH=boxes[2].querySelector('.fh b');
      if(fmtH&&fmtH.textContent.startsWith('3 ·'))fmtH.textContent=fmtH.textContent.replace('3 ·','4 ·');
    }
  }
}
function buildYears(){
  const yrBox=$('#fbox-yr');
  if(!yrBox)return;
  if(!allYears.length){
    yrBox.style.display='none';
    const fbar=$('.fbar');if(fbar)fbar.classList.remove('has-yr');
    return;
  }
  yrBox.style.display='';
  const fbar=$('.fbar');if(fbar)fbar.classList.add('has-yr');
  const h=allYears.map(y=>{
    const c=D.filter(q=>matchesYear(q,new Set([y]))&&facetMatches(q,'yr')).length;
    return chip(S.yrs.has(y),`data-y="${esc(y)}"`,`${esc(y)} <small>${c}</small>`);
  }).join('');
  const fyr=$('#fyr');if(fyr)fyr.innerHTML=h;
  const yrsub=$('#yrsub');if(yrsub)yrsub.textContent=S.yrs.size?`${S.yrs.size} selected`:'none selected = all';
}
function buildOthers(){
  $('#ffmt').innerHTML=FORMATS.map(f=>chip(S.fmts.has(f),`data-f="${f}"`,`${f} <small>${D.filter(q=>q.f===f&&facetMatches(q,'fmt')).length}</small>`)).join('');
  $('#fdiff').innerHTML=DIFFS.map(f=>chip(S.diffs.has(f),`data-d="${f}"`,`${lbl(f)} <small>${D.filter(q=>q.d===f&&facetMatches(q,'diff')).length}</small>`)).join('');
}
function apply(){
  const P=FX.progress();const txt=S.text.trim().toLowerCase();
  let l=D.filter(q=>{
    if(S.chs.size&&!S.chs.has(q.ch))return false;
    if(S.tops.size&&!S.tops.has(tk(q)))return false;
    if(S.yrs.size&&!matchesYear(q,S.yrs))return false;
    if(S.fmts.size&&!S.fmts.has(q.f))return false;
    if(S.diffs.size&&!S.diffs.has(q.d))return false;
    if(txt&&!((/^\d+\.\d+$/.test(txt)?q.n===txt:q.n.includes(txt))||q.t.toLowerCase().includes(txt)||q.chn.toLowerCase().includes(txt)||(q.pyq&&String(q.pyq).toLowerCase().includes(txt))))return false;
    const p=P[q.id];
    if(S.status==='att'&&!(p&&p.att))return false;
    if(S.status==='un'&&p&&p.att)return false;
    if(S.status==='ok'&&!(p&&p.correct===true))return false;
    if(S.status==='bad'&&!(p&&p.correct===false))return false;
    return true});
  l.sort((a,b)=>a.ch-b.ch||tOrder[tk(a)]-tOrder[tk(b)]||a.id-b.id);
  const a=parseInt(S.from)||1,b=parseInt(S.to)||l.length;
  if(S.from||S.to)l=l.slice(Math.max(a-1,0),b);
  list=l;
  const pages=Math.max(1,Math.ceil(l.length/PER));if(S.page>pages)S.page=pages;
  buildChapters();
  buildTopics();
  buildYears();
  buildOthers();
  render();
}
function badge(p){
  if(!p||!p.att)return '';
  if(p.correct===true)return '<span class="status ok">✔ Correct</span>';
  if(p.correct===false)return '<span class="status bad">✘ Incorrect</span>';
  return '<span class="status att">● Attempted</span>';
}
function card(q){
  const p=FX.progress()[q.id]||{};
  const mcq=q.f==='MCQ'&&q.c;
  const reviewLabels={blue:'Solved',green:'Revise',red:'Board priority'};
  const reviewControls=Object.entries(reviewLabels).map(([color,label])=>{
    const selected=p.review===color;
    return `<button type="button" class="review-toggle ${color}${selected?' selected':''}" data-review="${color}" aria-pressed="${selected}" aria-label="${color}: ${label}" title="${label}">${label}</button>`;
  }).join('');
  let opts='';
  if(mcq){
    const multi=q.c.length>1, L='abcd'.slice(0,q.no);
    const picked=p.ans?p.ans.split(''):[];
    opts=`<div class="opts" data-multi="${multi?1:0}">`+[...L].map(l=>{
      let cls='opt';
      if(p.ans!==undefined&&p.revealed){ if(q.c.includes(l))cls+=' right'; else if(picked.includes(l))cls+=' wrongsel'; }
      else if(picked.includes(l))cls+=' sel';
      return `<button class="${cls}" data-o="${l}">${l.toUpperCase()}</button>`}).join('')
      +(multi?`<button class="primary" data-submit="1">Check answer</button><span class="hint">More than one option may be correct</span>`:'<span class="hint">Tap an option to see the answer</span>')+`</div>`;
    if(p.revealed)opts+=`<div class="feedback ${p.correct?'ok':'bad'}">${p.correct?'Correct!':'Incorrect.'} Correct answer: ${[...q.c].map(x=>x.toUpperCase()).join(', ')}</div>`;
  }
  const solShown=p.sol;
  let self='';
  if(!mcq&&solShown){self=`<span class="hint">Did you get it right?</span><button data-self="1" class="${p.correct===true?'primary':''}">✔ I got it</button><button data-self="0" class="${p.correct===false?'danger':''}">✘ I missed it</button>`}
  const questionContent=q.q
    ? `<img loading="lazy" src="${IMGSRC(q.q)}" alt="Question ${q.n}">`
    : `<div class="qtext" style="white-space:pre-wrap;padding:16px;background:#fff;border-radius:8px">${esc(q.qt||'Question text is not available.')}</div>`;
  const solutionContent=q.s
    ? `<img loading="lazy" src="${IMGSRC(q.s)}" alt="Solution ${q.n}">`
    : `<div class="qtext" style="white-space:pre-wrap;padding:16px;background:#fff;border-radius:8px">${esc(q.st||'Solution text is not available.')}</div>`;
  return `<div class="qcard ${q.d}${p.att?' att':''}" data-id="${q.id}" id="q${q.id}">
  <div class="qhead"><span class="tag">Ch ${q.ch}</span><span class="tag">${esc(q.t)}</span>${q.pyq?`<span class="tag yr">PYQ ${esc(q.pyq)}</span>`:''}<span class="tag f">${q.f}</span><span class="tag d-${q.d}">${lbl(q.d)}</span>${badge(p)}<div class="review-controls" role="group" aria-label="Review status for question ${esc(q.n)}">${reviewControls}</div>${p.att?'<button class="linkbtn" data-undo="1">undo</button>':''}</div>
  <div class="qimg">${questionContent}</div>${opts}
  <div class="actions"><button data-sol="1">${solShown?'Hide solution':'Show solution'}</button>${self}</div>
  ${solShown?`<div class="sol">${solutionContent}</div>`:''}</div>`;
}
function summaryText(){
  const parts=[];
  parts.push(S.chs.size?[...S.chs].sort((a,b)=>a-b).map(n=>'Ch '+n).join(', '):'All chapters');
  if(S.tops.size)parts.push(S.tops.size+' topic'+(S.tops.size>1?'s':''));
  if(S.yrs.size)parts.push('PYQ: '+[...S.yrs].join(', '));
  if(S.fmts.size)parts.push([...S.fmts].join(', '));
  return parts.join(' · ');
}
function render(){
  const P=FX.progress();
  const att=list.filter(q=>P[q.id]&&P[q.id].att).length;
  $('#sum').innerHTML=`<b>${list.length}</b> question${list.length===1?'':'s'} · ${att} attempted<br><small style="color:var(--muted)">${esc(summaryText())}</small>`;
  $('#pdfbtn').textContent=`⬇ Download PDF (${list.length})`;$('#pdfbtn').disabled=!list.length;
  $('#pal').innerHTML=list.map((q,i)=>{const p=P[q.id];return `<div class="tile ${q.d}${p&&p.att?' att':''}${p&&p.correct===false?' wrong':''}" data-go="${q.id}" title="Q ${q.n} · ${lbl(q.d)}">${i+1}</div>`}).join('');
  const start=(S.page-1)*PER, page=list.slice(start,start+PER);
  let h='',prev=start>0?tk(list[start-1]):null;
  if(!page.length)h='<div class="empty">No questions match these filters. Try removing some.</div>';
  page.forEach(q=>{
    const k=tk(q);
    if(k!==prev){const n=list.filter(x=>tk(x)===k).length;h+=`<div class="grp">Chapter ${q.ch}: ${esc(q.chn)} <span>›</span> <b>${esc(q.t)}</b> <small>(${n} question${n>1?'s':''})</small></div>`;prev=k}
    h+=card(q)});
  $('#list').innerHTML=h;
  const pages=Math.ceil(list.length/PER);
  let pg='';if(pages>1){pg+=`<button data-p="${S.page-1}" ${S.page<=1?'disabled':''}>‹ Prev</button>`;
    for(let i=1;i<=pages;i++)if(i===1||i===pages||Math.abs(i-S.page)<=2)pg+=`<button data-p="${i}" class="${i===S.page?'on':''}">${i}</button>`;else if(Math.abs(i-S.page)===3)pg+='…';
    pg+=`<button data-p="${S.page+1}" ${S.page>=pages?'disabled':''}>Next ›</button>`}
  $('#pager').innerHTML=pg;$('#pager2').innerHTML=pg;
}
function rerenderCard(id){
  const q=FX.byId[id],el=document.getElementById('q'+id);if(!el)return;
  const t=document.createElement('div');t.innerHTML=card(q);el.replaceWith(t.firstElementChild);
  const P=FX.progress();const att=list.filter(x=>P[x.id]&&P[x.id].att).length;
  $('#sum').innerHTML=`<b>${list.length}</b> question${list.length===1?'':'s'} · ${att} attempted<br><small style="color:var(--muted)">${esc(summaryText())}</small>`;
  const tl=document.querySelector(`.tile[data-go="${id}"]`);if(tl){const p=P[id];tl.className='tile '+q.d+(p&&p.att?' att':'')+(p&&p.correct===false?' wrong':'')}
}
function markAttempt(id){const p=FX.progress()[id];if(!p||!p.att)FX.update(id,{att:1})}
/* ---------- PDF ---------- */
const A=s=>String(s).replace(/[–—]/g,'-').replace(/[^\x20-\xFF]/g,'');
async function makePDF(){
  if(!list.length)return;
  const incl=document.getElementById('incsol').checked;
  if(list.length>150&&!confirm(`This PDF has ${list.length} questions and may be very large and slow. Continue?`))return;
  const ov=document.createElement('div');ov.id='prog';ov.innerHTML='<div><b id="pt">Preparing PDF…</b><div class="pb"><i id="pbar"></i></div></div>';document.body.appendChild(ov);
  const upd=(i)=>{document.getElementById('pt').textContent=`Preparing PDF… ${i} / ${list.length}`;document.getElementById('pbar').style.width=(i/list.length*100)+'%'};
  try{
    await FX.loadPdfLibrary();
    const {jsPDF}=window.jspdf;const doc=new jsPDF({unit:'mm',format:'a4'});
    const W=210,H=297,M=10,CW=190,BOT=H-12;
    const bg=()=>{doc.setFillColor(225,241,253);doc.rect(0,0,W,H,'F')};
    bg();let y=M;
    const np=()=>{doc.addPage();bg();y=M;return y};
    const subjTitle = {
      maths:'Class 12 Mathematics',
      'ch-pyqs':'Class 12 Chemistry PYQs',
      'ch-samplepapers':'Class 12 Chemistry Sample Papers',
      'ch-exampler':'Class 12 Chemistry NCERT Exemplar',
      'ch-ncert-solutions':'Class 12 Chemistry NCERT Solutions',
      'physics-pyqs':'Class 12 Physics PYQs',
      'computer-cbse-c':'Computer Science CBSE C Paper',
      'computer-cbse':'Computer Science CBSE Paper',
      'computer-simple':'Computer Science Simple Paper',
      'physical-education':'Class 12 Physical Education'
    }[FX.subject]||'Class 12 Physics';
    doc.setTextColor(11,61,145);doc.setFont('helvetica','bold');doc.setFontSize(18);doc.text(A(`${C.SITE_NAME} · ${subjTitle}`),M,y+6);y+=11;
    doc.setFont('helvetica','normal');doc.setFontSize(10);doc.setTextColor(60,70,90);
    doc.text(A(`${summaryText()}  |  ${list.length} questions  |  ${incl?'with solutions':'questions only'}  |  ${new Date().toLocaleDateString()}`),M,y);y+=8;
    async function putImage(src,text){
      if(src){y=await FX.addImageToPdf(doc,src,{x:M,y,width:CW,bottom:BOT,top:M,nextPage:np});return}
      const lines=doc.splitTextToSize(A(text||'Text is not available.'),CW);
      doc.setFont('helvetica','normal');doc.setFontSize(10);doc.setTextColor(35,45,60);
      lines.forEach(line=>{if(y>BOT-5)np();doc.text(line,M,y);y+=5});
    }
    let prev=null;
    for(let i=0;i<list.length;i++){
      const q=list[i];upd(i);
      const k=tk(q);
      if(k!==prev){if(y>BOT-40)np();
        doc.setFillColor(11,61,145);doc.roundedRect(M,y,CW,8,2,2,'F');doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(10);
        doc.text(A(`Chapter ${q.ch}: ${q.chn}  >  ${q.t}`),M+3,y+5.4,{maxWidth:CW-6});y+=12;prev=k}
      if(y>BOT-45)np();
      doc.setTextColor(60,70,90);doc.setFont('helvetica','bold');doc.setFontSize(9);doc.text(A(`Q ${q.n}  |  ${q.f}  |  ${lbl(q.d)}`),M,y+3);y+=5;
      await putImage(q.q?IMGSRC(q.q):'',q.qt);
      if(incl){y+=3;if(y>BOT-30)np();doc.setTextColor(0,128,100);doc.setFont('helvetica','bold');doc.setFontSize(9);doc.text('ANSWER / SOLUTION',M,y+3);y+=5;await putImage(q.s?IMGSRC(q.s):'',q.st)}
      y+=7;
    }
    const n=doc.getNumberOfPages();doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(100,110,130);
    for(let p=1;p<=n;p++){doc.setPage(p);doc.text(`${A(C.SITE_NAME)}  -  page ${p} of ${n}`,W/2,H-5,{align:'center'})}
    upd(list.length);
    await FX.saveBlob(doc.output('blob'),FX.subject+'-questions.pdf');
  }catch(e){alert('Could not create the PDF: '+(e&&e.message?e.message:e)+'\n(If you opened this page directly from your files, run the site through a web server or host it online.)')}
  finally{ov.remove()}
}
/* ---------- events ---------- */
document.addEventListener('click',e=>{
  const t=e.target;
  const c1=t.closest('[data-ch]');
  if(c1&&c1.classList.contains('chip')){const n=+c1.dataset.ch;S.chs.has(n)?S.chs.delete(n):S.chs.add(n);S.page=1;buildChapters();buildTopics();apply();return}
  const c2=t.closest('[data-t]');
  if(c2&&c2.classList.contains('chip')){const k=c2.dataset.t;S.tops.has(k)?S.tops.delete(k):S.tops.add(k);S.page=1;buildTopics();apply();return}
  const cY=t.closest('[data-y]');
  if(cY&&cY.classList.contains('chip')){const y=cY.dataset.y;S.yrs.has(y)?S.yrs.delete(y):S.yrs.add(y);S.page=1;buildChapters();buildTopics();buildYears();buildOthers();apply();return}
  const c3=t.closest('[data-f]');
  if(c3&&c3.classList.contains('chip')){const k=c3.dataset.f;S.fmts.has(k)?S.fmts.delete(k):S.fmts.add(k);S.page=1;buildOthers();apply();return}
  const c4=t.closest('[data-d]');
  if(c4&&c4.classList.contains('chip')){const k=c4.dataset.d;S.diffs.has(k)?S.diffs.delete(k):S.diffs.add(k);S.page=1;buildOthers();apply();return}
  if(t.id==='clrch'){S.chs.clear();S.page=1;buildChapters();buildTopics();apply();return}
  if(t.id==='clrtop'){S.tops.clear();S.page=1;buildTopics();apply();return}
  if(t.id==='clryr'){S.yrs.clear();S.page=1;buildYears();apply();return}
  if(t.id==='clrfmt'){S.fmts.clear();S.page=1;buildOthers();apply();return}
  if(t.id==='reset'){S.chs.clear();S.tops.clear();S.yrs.clear();S.fmts.clear();S.diffs.clear();S.status='all';S.from=S.to=S.text='';S.page=1;$('#fst').value='all';$('#ffrom').value=$('#fto').value=$('#ftext').value='';buildChapters();buildTopics();buildYears();buildOthers();apply();return}
  if(t.id==='pdfbtn'){makePDF();return}
  const go=t.closest('[data-go]');if(go){const id=+go.dataset.go;const idx=list.findIndex(q=>q.id===id);S.page=Math.floor(idx/PER)+1;render();setTimeout(()=>{const el=document.getElementById('q'+id);if(el)el.scrollIntoView({behavior:'smooth',block:'start'})},60);return}
  const pg=t.closest('[data-p]');if(pg&&!pg.disabled){S.page=+pg.dataset.p;render();window.scrollTo({top:0,behavior:'smooth'});return}
  const card_=t.closest('.qcard');if(!card_)return;
  const id=+card_.dataset.id,q=FX.byId[id];
  const review=t.closest('[data-review]');
  if(review){const p=FX.progress()[id]||{};FX.update(id,{review:p.review===review.dataset.review?null:review.dataset.review});rerenderCard(id);return}
  if(t.closest('[data-undo]')){FX.clear(id);rerenderCard(id);return}
  const o=t.closest('[data-o]');
  if(o){
    const wrap=o.closest('.opts');const P=FX.progress()[id]||{};
    if(P.revealed)return;
    const l=o.dataset.o;
    if(wrap.dataset.multi==='1'){let cur=new Set((P.ans||'').split('').filter(Boolean));cur.has(l)?cur.delete(l):cur.add(l);FX.update(id,{att:1,ans:[...cur].sort().join('')});rerenderCard(id)}
    else{FX.update(id,{att:1,ans:l,revealed:1,correct:q.c===l,marks:q.c===l?1:0});rerenderCard(id)}
    return}
  if(t.closest('[data-submit]')){
    const P=FX.progress()[id]||{};if(!P.ans){alert('Select at least one option first.');return}
    FX.update(id,{att:1,revealed:1,correct:P.ans===q.c,marks:P.ans===q.c?1:0});rerenderCard(id);return}
  if(t.closest('[data-sol]')){const P=FX.progress()[id]||{};FX.update(id,{att:1,sol:P.sol?0:1});rerenderCard(id);return}
  const sf=t.closest('[data-self]');
  if(sf){const ok=sf.dataset.self==='1';FX.update(id,{att:1,correct:ok,marks:ok?FX.marks(q):0});rerenderCard(id);return}
  if(!card_.classList.contains('att')){markAttempt(id);rerenderCard(id)}
});
function bind(){
  $('#fst').addEventListener('change',e=>{S.status=e.target.value;S.page=1;apply()});
  ['from','to','text'].forEach(k=>$('#f'+k).addEventListener('input',e=>{S[k]=e.target.value;S.page=1;apply()}));
}
FX.requireLogin(()=>{
  const tab = {
    maths:'m',
    'ch-pyqs':'ch-pyqs',
    'ch-samplepapers':'ch-sp',
    'ch-exampler':'ch-ex',
    'ch-ncert-solutions':'ch-ncert',
    'physics-pyqs':'physics-pyqs',
    'computer-cbse-c':'computer-cbse-c',
    'computer-cbse':'computer-cbse',
    'computer-simple':'computer-simple',
    'physical-education':'physical-education'
  }[FX.subject]||'p';
  ensureYearBox();
  FX.header(tab);buildChapters();buildTopics();buildYears();buildOthers();bind();apply();FX.refreshPractice=apply;
  FX.retry=function(id){const q=FX.byId[id];if(!q)return;S.chs.clear();S.tops.clear();S.yrs.clear();S.fmts.clear();S.diffs.clear();S.chs.add(q.ch);S.text=q.n;$('#ftext').value=q.n;FX.clear(id);S.page=1;buildChapters();buildTopics();buildYears();buildOthers();apply()};
  FX.openQuestion=function(id){const q=FX.byId[id];if(!q)return;S.chs.clear();S.tops.clear();S.yrs.clear();S.fmts.clear();S.diffs.clear();S.chs.add(q.ch);S.text=q.n;S.from=S.to='';$('#ftext').value=q.n;$('#ffrom').value=$('#fto').value='';S.page=1;buildChapters();buildTopics();buildYears();buildOthers();apply();setTimeout(()=>{const el=document.getElementById('q'+id);if(el)el.scrollIntoView({behavior:'smooth',block:'start'})},60)};
  const checkReview=()=>{const m=location.hash.match(/review-(\d+)/);if(m)FX.openQuestion(+m[1]);};
  const checkRetry=()=>{const m=location.hash.match(/retry-(\d+)/);if(m)FX.retry(+m[1]);};
  checkReview();checkRetry();
  window.addEventListener('hashchange',checkReview);
  window.addEventListener('hashchange',checkRetry);
});
})();
