(function(){
const {C}=FX;
const hash = location.hash.replace(/^#/, '');
let curSubj = ['computer-cbse-c', 'computer-cbse', 'computer-simple'].includes(hash) ? hash : 'computer-cbse';
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function bar(name,att,tot,extra,cls){const w=tot?Math.round(att/tot*100):0;return `<div class="bar"><div class="name" title="${esc(name)}">${esc(name)}</div><div class="track"><div class="fill ${cls||''}" style="width:${w}%"></div></div><div class="num">${extra||att+' / '+tot}</div></div>`}

const SUBJ_INFO = {
  'computer-cbse-c': { name: 'CS C Paper', icon: '💻', file: 'computer-cbse-c.html', data: () => window.COMPUTER_CBSE_C_QDATA || [] },
  'computer-cbse': { name: 'CS CBSE Paper', icon: '🖥', file: 'computer-cbse.html', data: () => window.COMPUTER_CBSE_QDATA || [] },
  'computer-simple': { name: 'CS Simple Paper', icon: '⌨️', file: 'computer-simple.html', data: () => window.COMPUTER_SIMPLE_QDATA || [] }
};

const REVIEW_LEVEL={blue:1,green:2,red:3};
const REVIEW_LABELS={blue:'Solved',green:'Revise',red:'Board priority'};
const reviewImageSrc=path=>window.QIMG?window.QIMG[path]:'images/'+path;
function reviewSection(level,title,description,questions,progress,file){
  const rows=questions.filter(q=>{
    const status=progress[q.id]&&progress[q.id].review;
    return REVIEW_LEVEL[status]>=REVIEW_LEVEL[level];
  });
  const groups=new Map();
  rows.forEach(q=>{
    const key=q.ch+'|'+q.t;
    if(!groups.has(key))groups.set(key,{ch:q.ch,chn:q.chn,topic:q.t,questions:[]});
    groups.get(key).questions.push(q);
  });
  const content=groups.size?[...groups.values()].map(group=>`<details class="review-group" open>
    <summary>Chapter ${esc(group.ch)}: ${esc(group.chn)} · ${esc(group.topic)} <span>${group.questions.length}</span></summary>
    <div class="review-question-list">${group.questions.map(q=>{
      const status=progress[q.id].review;
      return `<article class="review-question">
        <div class="review-question-title"><a href="${esc(file)}#review-${encodeURIComponent(q.id)}">Q ${esc(q.n)}</a><span>${esc(q.f)}</span><span class="review-badge ${status}">${REVIEW_LABELS[status]}</span></div>
        <div class="review-images">
          <figure><figcaption>Question</figcaption><img loading="lazy" src="${esc(reviewImageSrc(q.q))}" alt="Question ${esc(q.n)}"></figure>
          <figure><figcaption>Solution</figcaption><img loading="lazy" src="${esc(reviewImageSrc(q.s))}" alt="Solution ${esc(q.n)}"></figure>
        </div>
      </article>`;
    }).join('')}</div>
  </details>`).join(''):'<p class="review-empty">No questions in this section yet.</p>';
    return `<section class="panel review-panel ${level}" id="review-${level}">
      <div class="review-title"><div><h2>${title}</h2><p>${description}</p></div><strong>${rows.length}</strong><button type="button" data-toggle-review-images="${level}" aria-controls="review-${level}" aria-expanded="true">Hide images</button><button type="button" class="primary review-download" data-review-pdf="${level}" ${rows.length?'':'disabled'}>Download PDF</button></div>
    ${content}
  </section>`;
}

async function downloadReviewPdf(level,questions,progress,sInfo){
  const rows=questions.filter(q=>{
    const status=progress[q.id]&&progress[q.id].review;
    return REVIEW_LEVEL[status]>=REVIEW_LEVEL[level];
  });
  if(!rows.length)return;
  if(rows.length>150&&!confirm(`This PDF has ${rows.length} questions and may be very large and slow. Continue?`))return;
  const ov=document.createElement('div');ov.id='prog';ov.innerHTML='<div><b id="pt">Preparing PDF…</b><div class="pb"><i id="pbar"></i></div></div>';document.body.appendChild(ov);
  const upd=i=>{document.getElementById('pt').textContent=`Preparing PDF… ${i} / ${rows.length}`;document.getElementById('pbar').style.width=(i/rows.length*100)+'%'};
  const A=value=>String(value).replace(/[–—]/g,'-').replace(/[^\x20-\xFF]/g,'');
  try{
    await FX.loadPdfLibrary();
    const {jsPDF}=window.jspdf,doc=new jsPDF({unit:'mm',format:'a4'});
    const W=210,H=297,M=10,CW=190,BOT=H-12;
    const bg=()=>{doc.setFillColor(225,241,253);doc.rect(0,0,W,H,'F')};
    bg();let y=M;
    const nextPage=()=>{doc.addPage();bg();y=M;return y};
    doc.setTextColor(11,61,145);doc.setFont('helvetica','bold');doc.setFontSize(18);doc.text(A(`${C.SITE_NAME} · ${sInfo.name} · ${REVIEW_LABELS[level]}`),M,y+6);y+=11;
    doc.setFont('helvetica','normal');doc.setFontSize(10);doc.setTextColor(60,70,90);
    doc.text(A(`${rows.length} questions · ${new Date().toLocaleDateString()} · includes solutions`),M,y);y+=9;
    let prev=null;
    for(let i=0;i<rows.length;i++){
      const q=rows[i],key=q.ch+'|'+q.t;upd(i);
      if(key!==prev){
        if(y>BOT-40)nextPage();
        doc.setFillColor(11,61,145);doc.roundedRect(M,y,CW,8,2,2,'F');doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(10);
        doc.text(A(`Chapter ${q.ch}: ${q.chn}  >  ${q.t}`),M+3,y+5.4,{maxWidth:CW-6});y+=12;prev=key;
      }
      if(y>BOT-30)nextPage();
      doc.setTextColor(60,70,90);doc.setFont('helvetica','bold');doc.setFontSize(9);doc.text(A(`Q ${q.n}  |  ${q.f}  |  ${REVIEW_LABELS[progress[q.id].review]}`),M,y+3);y+=6;
      doc.setFont('helvetica','bold');doc.setTextColor(11,61,145);doc.text('QUESTION',M,y+3);y+=5;
      y=await FX.addImageToPdf(doc,reviewImageSrc(q.q),{x:M,y,width:CW,bottom:BOT,top:M,nextPage});y+=4;
      if(y>BOT-25)nextPage();
      doc.setFont('helvetica','bold');doc.setTextColor(0,128,100);doc.text('ANSWER / SOLUTION',M,y+3);y+=5;
      y=await FX.addImageToPdf(doc,reviewImageSrc(q.s),{x:M,y,width:CW,bottom:BOT,top:M,nextPage});y+=7;
    }
    const pages=doc.getNumberOfPages();doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(100,110,130);
    for(let p=1;p<=pages;p++){doc.setPage(p);doc.text(`${A(C.SITE_NAME)}  -  page ${p} of ${pages}`,W/2,H-5,{align:'center'})}
    upd(rows.length);
    const subject=sInfo.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
    await FX.saveBlob(doc.output('blob'),`${subject}-${level}-review.pdf`);
  }catch(e){alert('Could not create the PDF: '+(e&&e.message?e.message:e)+'\nCheck the internet connection and try again.')}
  finally{ov.remove()}
}

function draw(){
  const sInfo = SUBJ_INFO[curSubj] || SUBJ_INFO['computer-cbse'];
  const curD = sInfo.data();
  const P = FX.progress(curSubj);
  const rows = curD.map(q=>({q,p:P[q.id]})).filter(r=>r.p&&r.p.att);
  const att = rows.length, tot = curD.length;
  const judged = rows.filter(r=>r.p.correct===true||r.p.correct===false);
  const correct = judged.filter(r=>r.p.correct).length, wrong = judged.length-correct;
  const score = rows.reduce((s,r)=>s+(r.p.correct?FX.marks(r.q):0),0);
  const maxm = judged.reduce((s,r)=>s+FX.marks(r.q),0);
  const acc = judged.length?Math.round(correct/judged.length*100):0;
  const k = (v,l)=>`<div class="kpi"><div class="v">${v}</div><div class="l">${l}</div></div>`;

  const retryPage = sInfo.file;

  const tabButtons = Object.entries(SUBJ_INFO).map(([k, info]) => {
    const count = info.data().length;
    return `<button class="chip ${curSubj===k?'on':''}" data-subj="${k}" style="font-size:14px;padding:6px 14px">${info.icon} ${info.name} (${count})</button>`;
  }).join('');

  let h = `<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:14px">
    <h2 style="margin:0">Hello, ${esc(FX.user().name||'Student')} 👋</h2>
    <div style="display:flex;flex-wrap:wrap;gap:8px">
      ${tabButtons}
    </div>
  </div>`;

  h += `<div class="kpis">`+
    k(att+' / '+tot,'Questions attempted ('+(tot?Math.round(att/tot*100):0)+'%)')+
    k(correct,'Correct')+
    k(wrong,'Incorrect / missed')+
    k(score+' / '+maxm,'Marks scored (judged questions)')+
    k(acc+'%','Accuracy')+
  `</div>`;

  h+=`<section class="review-list"><h2>Question review</h2><p class="review-intro">${esc(sInfo.name)} questions grouped by chapter and topic. A red-marked question also appears in the Blue and Green sections.</p>`+
    reviewSection('blue','Blue · Solved','Solved; no further revision planned.',curD,P,sInfo.file)+
    reviewSection('green','Green · Revise','Solved; revisit for revision.',curD,P,sInfo.file)+
    reviewSection('red','Red · Board priority','Solved; revisit as important for board exams.',curD,P,sInfo.file)+
    `</section>`;

  // by chapter
  const chs=[...new Map(curD.map(q=>[q.ch,q.chn])).entries()].sort((a,b)=>a[0]-b[0]);
  h+=`<div class="grid2"><div class="panel"><h2>Progress by chapter</h2>`+chs.map(([n,t])=>{const all=curD.filter(q=>q.ch===n).length;const a=rows.filter(r=>r.q.ch===n).length;return bar(n+'. '+t,a,all)}).join('')+`</div>`;
  h+=`<div class="panel"><h2>Accuracy by chapter</h2>`+chs.map(([n,t])=>{const j=judged.filter(r=>r.q.ch===n);const c=j.filter(r=>r.p.correct).length;return bar(n+'. '+t,c,j.length,j.length?Math.round(c/j.length*100)+'% ('+c+'/'+j.length+')':'–',c/(j.length||1)<.5&&j.length?'r':'g')}).join('')+`</div></div>`;

  // difficulty and format
  const dd=['Easy','Medium','Hard'];
  const fmtOrder={'MCQ':1,'Assertion-Reason':2,'1 Mark':3,'2 Marks':4,'3 Marks':5,'4 Marks':6,'5 Marks':7,'Case Based':8};
  const ff=[...new Set(curD.map(q=>q.f))].sort((a,b)=>(fmtOrder[a]||99)-(fmtOrder[b]||99));

  h+=`<div class="grid2"><div class="panel"><h2>By difficulty</h2>`+dd.map(d=>{const j=judged.filter(r=>r.q.d===d);const c=j.filter(r=>r.p.correct).length;const all=curD.filter(q=>q.d===d).length;const a=rows.filter(r=>r.q.d===d).length;return bar(C.DIFFICULTY_LABELS[d]+' – attempted',a,all)+bar(C.DIFFICULTY_LABELS[d]+' – correct',c,j.length,j.length?Math.round(c/j.length*100)+'%':'–','g')}).join('')+`</div>`;
  h+=`<div class="panel"><h2>By question format</h2>`+ff.map(f=>{const all=curD.filter(q=>q.f===f).length;const a=rows.filter(r=>r.q.f===f).length;const j=judged.filter(r=>r.q.f===f);const c=j.filter(r=>r.p.correct).length;return bar(f+' – attempted',a,all)+bar(f+' – correct',c,j.length,j.length?Math.round(c/j.length*100)+'%':'–','g')}).join('')+`</div></div>`;

  // activity last 14 days
  const days=[];for(let i=13;i>=0;i--){const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-i);days.push(d)}
  const counts=days.map(d=>{const a=d.getTime(),b=a+864e5;return rows.filter(r=>r.p.ts>=a&&r.p.ts<b).length});
  const mx=Math.max(1,...counts);
  h+=`<div class="panel"><h2>Activity – last 14 days (${sInfo.name})</h2><div class="act">`+counts.map(c=>`<div style="height:${Math.max(2,c/mx*100)}%">${c?`<span>${c}</span>`:''}</div>`).join('')+`</div><div class="actl">`+days.map(d=>`<span>${d.getDate()}/${d.getMonth()+1}</span>`).join('')+`</div></div>`;

  // difficult questions
  const hard=judged.filter(r=>!r.p.correct).sort((a,b)=>b.p.ts-a.p.ts);
  h+=`<div class="panel"><h2>Questions you found difficult (${hard.length})</h2>`+(hard.length?`<table><tr><th>Question</th><th>Chapter</th><th>Topic</th><th>Format</th><th>Level</th><th></th></tr>`+hard.map(r=>`<tr><td>Q ${r.q.n}</td><td>${esc(r.q.chn)}</td><td>${esc(r.q.t)}</td><td>${r.q.f}</td><td>${C.DIFFICULTY_LABELS[r.q.d]||r.q.d}</td><td><a href="${retryPage}#retry-${r.q.id}">Practise</a></td></tr>`).join('')+`</table>`:'<p style="color:var(--muted)">Nothing here yet — questions you get wrong (or mark as missed) will be listed here.</p>')+`</div>`;

  // weak topics
  const tm=new Map();judged.forEach(r=>{const k=r.q.t;const o=tm.get(k)||{c:0,n:0,ch:r.q.ch};o.n++;if(r.p.correct)o.c++;tm.set(k,o)});
  const weak=[...tm.entries()].filter(([t,o])=>o.n>=2||o.c<o.n).sort((a,b)=>a[1].c/a[1].n-b[1].c/b[1].n).slice(0,8);
  h+=`<div class="panel"><h2>Weakest topics</h2>`+(weak.length?weak.map(([t,o])=>bar(t,o.c,o.n,Math.round(o.c/o.n*100)+'% ('+o.c+'/'+o.n+')',o.c/o.n<.5?'r':'g')).join(''):'<p style="color:var(--muted)">Attempt a few questions to see your weak topics.</p>')+`</div>`;

  h+=`<div class="panel"><button class="danger" id="rst">Reset my ${sInfo.name} progress</button></div>`;
  document.getElementById('dash').innerHTML=h;

  document.querySelectorAll('[data-review-pdf]').forEach(btn=>{
    btn.onclick=()=>downloadReviewPdf(btn.dataset.reviewPdf,curD,P,sInfo);
  });
  document.querySelectorAll('[data-toggle-review-images]').forEach(btn=>{
    btn.onclick=()=>{
      const section=document.getElementById(btn.getAttribute('aria-controls'));
      if(!section)return;
      const hidden=section.classList.toggle('images-hidden');
      btn.textContent=hidden?'Show images':'Hide images';
      btn.setAttribute('aria-expanded',String(!hidden));
    };
  });

  document.querySelectorAll('[data-subj]').forEach(btn => {
    btn.onclick = () => {
      curSubj = btn.dataset.subj;
      location.hash = curSubj;
      draw();
    };
  });

  const rstBtn = document.getElementById('rst');
  if (rstBtn) {
    rstBtn.onclick=()=>{
      if(confirm(`Delete all your ${sInfo.name} attempts? This cannot be undone.`)){
        FX.save({}, curSubj);
        draw();
      }
    };
  }
}

FX.requireLogin(()=>{FX.header('d');draw()});
})();
