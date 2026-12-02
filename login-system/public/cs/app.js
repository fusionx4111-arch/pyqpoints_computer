/* Shared: auth + storage */
(function(){
const C=window.FX_CONFIG;
const subject = window.FX_SUBJECT || (
  location.pathname.includes('ch-pyqs') ? 'ch-pyqs' :
  location.pathname.includes('ch-samplepapers') ? 'ch-samplepapers' :
  location.pathname.includes('ch-exampler') ? 'ch-exampler' :
  location.pathname.includes('ch-ncert-solutions') ? 'ch-ncert-solutions' :
  location.pathname.includes('physics-pyqs') ? 'physics-pyqs' :
  location.pathname.includes('computer-cbse-c') ? 'computer-cbse-c' :
  location.pathname.includes('computer-cbse') ? 'computer-cbse' :
  location.pathname.includes('computer-simple') ? 'computer-simple' :
  location.pathname.includes('physical-education') ? 'physical-education' :
  location.pathname.includes('maths') ? 'maths' : 'computer-cbse'
);

let D = window.FX_DATA || [];
if (!D.length && subject === 'ch-pyqs') D = window.CH_PYQS_QDATA || [];
else if (!D.length && subject === 'ch-samplepapers') D = window.CH_SAMPLEPAPERS_QDATA || [];
else if (!D.length && subject === 'ch-exampler') D = window.CH_EXAMPLER_QDATA || [];
else if (!D.length && subject === 'ch-ncert-solutions') D = window.CH_NCERT_SOLUTIONS_QDATA || [];
else if (!D.length && subject === 'maths') D = window.MATHS_QDATA || [];
else if (!D.length && subject === 'physics-pyqs') D = window.PHYSICS_PYQ_QDATA || [];
else if (!D.length && subject === 'computer-cbse-c') D = window.COMPUTER_CBSE_C_QDATA || [];
else if (!D.length && subject === 'computer-cbse') D = window.COMPUTER_CBSE_QDATA || [];
else if (!D.length && subject === 'computer-simple') D = window.COMPUTER_SIMPLE_QDATA || [];
else if (!D.length && subject === 'physical-education') D = window.PHYSICAL_EDUCATION_QDATA || [];
else if (!D.length) D = window.QDATA || [];

const FX={C,D,subject};
FX.byId={};D.forEach(q=>FX.byId[q.id]=q);
FX.marks=q=>q.f==='MCQ'?1:(q.f==='Case Based'?4:(parseInt(q.f)||1));
FX.user=()=>{try{return JSON.parse(localStorage.getItem('fx_user')||'null')}catch(e){return null}};
FX.setUser=u=>localStorage.setItem('fx_user',JSON.stringify(u));
FX.logout=async()=>{
  try{
    const res=await fetch('/api/auth/logout',{method:'POST',credentials:'include'});
    if(!res.ok)throw new Error('Sign-out failed');
  }catch(e){
    window.alert('Sign-out failed. Your session is still active; please try again.');
    return;
  }
  localStorage.removeItem('fx_user');
  if(window.google&&google.accounts)google.accounts.id.disableAutoSelect();
  location.href='/';
};
const key=(subj)=>{
  const s = subj || FX.subject;
  const pfx = (s === 'physics') ? '' : (s + '_');
  const u = FX.user();
  return 'fx_progress_' + pfx + (u ? (u.email || u.phone || u.id || 'guest') : 'guest');
};
FX.progress=(subj)=>{try{return JSON.parse(localStorage.getItem(key(subj))||'{}')}catch(e){return {}}};
FX.save=(p,subj)=>localStorage.setItem(key(subj),JSON.stringify(p));
FX.update=(id,patch,subj)=>{const p=FX.progress(subj);p[id]=Object.assign({},p[id]||{},patch,{ts:Date.now()});FX.save(p,subj);return p[id]};
FX.clear=(id,subj)=>{const p=FX.progress(subj);delete p[id];FX.save(p,subj)};
FX.loadPdfLibrary=()=>new Promise((resolve,reject)=>{
  if(window.jspdf)return resolve();
  const script=document.createElement('script');script.src='https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';script.onload=resolve;script.onerror=()=>reject(new Error('Could not load the PDF library (check internet connection).'));document.head.appendChild(script);
});
FX.imageSrc=path=>{
  if(!path)return '';
  if(window.QIMG&&window.QIMG[path])return window.QIMG[path];
  const base=(C&&C.IMAGE_BASE_URL?C.IMAGE_BASE_URL:'images/').replace(/\/?$/,'/');
  return base+String(path).replace(/^\/+/,'');
};
FX.loadImage=src=>new Promise((resolve,reject)=>{
  const image=new Image();
  if(/^https?:\/\//i.test(src))image.crossOrigin='anonymous';
  image.onload=()=>resolve(image);image.onerror=()=>reject(new Error('Image failed to load: '+src));image.src=src;
});
FX.saveBlob=async(blob,name)=>{
  try{if(window.claude&&claude.use){const downloads=await claude.use('downloads');if(downloads){await downloads.save({filename:name,data:blob});return}}}catch(e){if(e&&e.code==='declined')return}
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},4000);
};
FX.addImageToPdf=async(doc,src,layout)=>{
  const image=await FX.loadImage(src),scale=layout.width/image.naturalWidth,total=image.naturalHeight*scale,usable=layout.bottom-layout.top;
  let y=layout.y;
  if(total<=usable&&total>layout.bottom-y)y=layout.nextPage();
  let pos=0;
  while(pos<image.naturalHeight){
    let available=layout.bottom-y;if(available<25){y=layout.nextPage();available=layout.bottom-y}
    const chunk=Math.max(1,Math.min(image.naturalHeight-pos,Math.floor(available/scale)));
    const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=chunk;
    const context=canvas.getContext('2d');if(!context)throw new Error('Could not prepare an image for the PDF.');
    context.drawImage(image,0,pos,image.naturalWidth,chunk,0,0,image.naturalWidth,chunk);
    doc.addImage(canvas.toDataURL('image/jpeg',0.85),'JPEG',layout.x,y,layout.width,chunk*scale);
    y+=chunk*scale;pos+=chunk;if(pos<image.naturalHeight)y=layout.nextPage();
  }
  return y;
};
function jwt(t){const b=t.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');return JSON.parse(decodeURIComponent(escape(atob(b))))}
const escHtml=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
FX.header=function(active){
  const u=FX.user();
  let subtitle = C.SUBTITLE;
  if(active==='p')subtitle="Class 12 CBSE · Physics NCERT Exemplar";
  else if(active==='m')subtitle="Class 12 CBSE · Mathematics PYQs & Practice";
  else if(active==='ch-pyqs')subtitle="Class 12 CBSE · Chemistry PYQs (2014–2026)";
  else if(active==='ch-sp')subtitle="Class 12 CBSE · Chemistry Sample Papers & Marking Schemes";
  else if(active==='ch-ex')subtitle="Class 12 CBSE · Chemistry NCERT Exemplar";
  else if(active==='ch-ncert')subtitle="Class 12 CBSE · Chemistry NCERT Solutions";
  else if(active==='physics-pyqs')subtitle="Class 12 CBSE · Physics PYQs";
  else if(active==='computer-cbse-c')subtitle="Class 12 CBSE · Computer Science C Paper";
  else if(active==='computer-cbse')subtitle="Class 12 CBSE · Computer Science CBSE Paper";
  else if(active==='computer-simple')subtitle="Class 12 CBSE · Computer Science Simple Paper";
  else if(active==='physical-education')subtitle="Class 12 CBSE · Physical Education Practice";
  else if(active==='d')subtitle="Class 12 CBSE · Learning Dashboard";
  document.body.insertAdjacentHTML('afterbegin',`<header class="top"><div><h1>${escHtml(C.SITE_NAME)}</h1><small>${escHtml(subtitle)}</small></div>
  <nav>
    <a href="index.html">Home</a>
    <a href="computer-cbse-c.html" class="${active==='computer-cbse-c'?'on':''}">CBSE C Paper</a>
    <a href="computer-cbse.html" class="${active==='computer-cbse'?'on':''}">CBSE Paper</a>
    <a href="computer-simple.html" class="${active==='computer-simple'?'on':''}">Simple Paper</a>
    <a href="${(active!=='p'&&active!=='d')?('dashboard.html#'+FX.subject):'dashboard.html'}" class="${active==='d'?'on':''}">Dashboard</a>
  </nav>
  <div class="user">${u?`${u.picture?`<img src="${escHtml(u.picture)}" referrerpolicy="no-referrer">`:''}<span>${escHtml(u.name||u.email)}</span><a href="/?account=1" class="linkbtn" style="text-decoration:none">Account</a><button id="lo">Logout</button>`:''}</div></header>`);
  const b=document.getElementById('lo');if(b)b.onclick=FX.logout;
};
/* run cb once user is verified against AuthPulse session */
FX.requireLogin=async function(cb){
  try{
    const res=await fetch('/api/auth/me',{credentials:'include',cache:'no-store'});
    if(res.ok){
      const data=await res.json();
      if(data&&data.success&&data.user){
        const u=data.user;
        FX.setUser({
          id:u.id,
          email:u.email||u.phone||u.id,
          phone:u.phone||'',
          name:u.name||u.email||u.phone||'Student',
          picture:u.avatar||'',
          authMethod:u.authMethod||''
        });
        cb();
        return;
      }
    }
  }catch(e){}
  localStorage.removeItem('fx_user');
  const next=encodeURIComponent(location.pathname+location.search+location.hash);
  location.replace('/?next='+next);
};
window.FX=FX;
})();
