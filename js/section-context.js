(()=>{const params=new URLSearchParams(location.search),isGame=location.pathname.startsWith('/baynana'),context=isGame||params.get('section')==='baynana';if(!context)return;if(params.get('embeddedAccount')==='1')document.addEventListener('click',e=>{if(e.target.closest('[data-close-modal=accountModal]'))parent.postMessage({type:'zamn-close-account'},location.origin)});window.addEventListener('message',e=>{if(e.origin===location.origin&&e.source===document.getElementById('baynanaAccountFrame')?.contentWindow&&['zamn-close-account','zamn-email-login'].includes(e.data?.type)){document.getElementById('baynanaAccountFrame')?.remove();document.querySelector('.baynana-account-close')?.remove();if(e.data.type==='zamn-email-login'){location.replace('/baynana/')}}});document.documentElement.classList.add('challenge-context');if(params.get('embeddedAccount')==='1')document.documentElement.classList.add('challenge-auth');function init(){document.title='بيننا تحدّي';let icon=document.querySelector('link[rel="icon"]');if(!icon){icon=document.createElement('link');icon.rel='icon';document.head.append(icon)}icon.href='/baynana/assets/baynana-tab-geometric.png?v=2';icon.type='image/png';icon.setAttribute('sizes','64x64');document.querySelectorAll('.zamn-header-brand').forEach(brand=>{brand.setAttribute('aria-label','بيننا تحدّي');brand.innerHTML='<span class="baynana-header-logo" role="img" aria-label="بيننا تحدّي"><img src="/baynana/assets/baynana-wordmark-v2.webp" alt="" style="width:100%;height:100%;object-fit:contain"></span>'});document.querySelectorAll('.zamn-header-brand,.challenge-footer-brand>a:first-child').forEach(a=>{const brand=document.createElement('span');brand.className=a.className+' zamn-brand-static';brand.innerHTML=a.innerHTML;a.replaceWith(brand)});if(!isGame){const nav=document.querySelector('.zamn-section-nav');nav?.querySelectorAll('a').forEach(a=>{const active=a.getAttribute('href')==='/baynana/';a.classList.toggle('is-active',active);active?a.setAttribute('aria-current','true'):a.removeAttribute('aria-current')})}document.querySelectorAll('a[href]').forEach(a=>{const u=new URL(a.href,location.href);if(u.origin!==location.origin)return;if(['/about/','/contact/','/terms/','/privacy/','/blog/'].some(path=>u.pathname===path||u.pathname===path.slice(0,-1))){u.searchParams.set('section','baynana');a.href=u.href}if(a.classList.contains('legal-home'))a.href='/baynana/';if((a.classList.contains('zamn-header-login')||a.classList.contains('unified-header-login'))){a.href='/baynana/?account=1';if(isGame){if(localStorage.getItem('baynanaEmailAccount')){a.textContent='تسجيل الخروج';a.addEventListener('click',async e=>{e.preventDefault();try{const response=await fetch('/api/baynana-email',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'logout'})});if(!response.ok)throw Error();localStorage.removeItem('baynanaEmailAccount');localStorage.removeItem('baynanaEmailPlayerName');location.replace('/baynana/')}catch{alert('تعذّر تسجيل الخروج. حاول مرة أخرى.')}})}else a.addEventListener('click',e=>{e.preventDefault();openAccount()})}}});if(isGame){
 const accountWanted=params.get('account')==='1';
 restoreEmailSession().then((signedIn)=>{
  if(signedIn===false&&accountWanted)openAccount();
 });
}
}
async function restoreEmailSession(){
 try{
  const response=await fetch('/api/baynana-email',{
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'session'})
  });
  if(!response.ok)throw Error('session_unavailable');
  const session=await response.json();
  const previous=localStorage.getItem('baynanaEmailAccount');
  if(session.account){
   localStorage.setItem('baynanaEmailAccount',session.account);
   localStorage.setItem('baynanaEmailPlayerName',session.name);
  }else{
   localStorage.removeItem('baynanaEmailAccount');
   localStorage.removeItem('baynanaEmailPlayerName');
  }
  if(previous!==session.account){
   if(session.account||previous)location.reload();
   return null;
  }
  return Boolean(session.account);
 }catch{
  return Boolean(localStorage.getItem('baynanaEmailAccount'));
 }
}
function openAccount(){if(document.getElementById('baynanaAccountFrame'))return;const frame=document.createElement('iframe');frame.id='baynanaAccountFrame';frame.className='baynana-account-frame';frame.title='تسجيل الدخول إلى زامن';frame.src='/?login=email&section=baynana&embeddedAccount=1&v=192-otp-session';document.body.append(frame)}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();})();