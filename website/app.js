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
FX.logout=()=>{localStorage.removeItem('fx_user');if(window.google&&google.accounts)google.accounts.id.disableAutoSelect();location.reload()};
const key=(subj)=>{
  const s = subj || FX.subject;
  const pfx = (s === 'physics') ? '' : (s + '_');
  return 'fx_progress_' + pfx + (FX.user() ? FX.user().email : 'guest');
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
  document.body.insertAdjacentHTML('afterbegin',`<header class="top"><div><h1>${C.SITE_NAME}</h1><small>${subtitle}</small></div>
  <nav>
    <a href="index.html">Home</a>
    <a href="computer-cbse-c.html" class="${active==='computer-cbse-c'?'on':''}">CBSE C Paper</a>
    <a href="computer-cbse.html" class="${active==='computer-cbse'?'on':''}">CBSE Paper</a>
    <a href="computer-simple.html" class="${active==='computer-simple'?'on':''}">Simple Paper</a>
    <a href="${(active!=='p'&&active!=='d')?('dashboard.html#'+FX.subject):'dashboard.html'}" class="${active==='d'?'on':''}">Dashboard</a>
  </nav>
  <div class="user">${u?`${u.picture?`<img src="${u.picture}" referrerpolicy="no-referrer">`:''}<span>${u.name||u.email}</span><button id="lo">Logout</button>`:''}</div></header>`);
  const b=document.getElementById('lo');if(b)b.onclick=FX.logout;
};
/* run cb once user is logged in */
FX.requireLogin=function(cb){
  if(FX.user()){cb();return}
  const el=document.createElement('div');el.id='login';
  el.innerHTML=`<div class="box"><h2>${C.SITE_NAME}</h2><p>Sign in with your Gmail account to save your attempts and see your dashboard.</p>
  <div id="gbtn"></div><div id="gmsg"></div>
  <button id="guest">Continue as guest (progress saved on this device only)</button></div>`;
  document.body.appendChild(el);
  const done=u=>{FX.setUser(u);location.reload()};
  document.getElementById('guest').onclick=()=>done({email:'guest',name:'Guest',picture:''});
  if(!C.GOOGLE_CLIENT_ID){document.getElementById('gmsg').innerHTML='<div class="warn">Google sign-in is not configured yet. Add your Google Client ID in <b>config.js</b> (see README). You can use guest mode meanwhile.</div>';return}
  const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.async=true;
  s.onload=()=>{google.accounts.id.initialize({client_id:C.GOOGLE_CLIENT_ID,callback:r=>{
      try{const p=jwt(r.credential);
        if(C.GMAIL_ONLY&&!/@gmail\.com$/i.test(p.email)){document.getElementById('gmsg').innerHTML='<div class="warn">Please use a Gmail (@gmail.com) account.</div>';return}
        done({email:p.email.toLowerCase(),name:p.name,picture:p.picture})}catch(e){document.getElementById('gmsg').innerHTML='<div class="warn">Sign-in failed. Try again.</div>'}}});
    google.accounts.id.renderButton(document.getElementById('gbtn'),{theme:'filled_blue',size:'large',text:'signin_with',shape:'pill'})};
  s.onerror=()=>{document.getElementById('gmsg').innerHTML='<div class="warn">Could not load Google sign-in (check internet).</div>'};
  document.head.appendChild(s);
};
window.FX=FX;
})();
