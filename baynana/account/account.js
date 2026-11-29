(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const params=new URLSearchParams(location.search);
  const embedded=parent!==window && params.get("embeddedAccount")==="1";
  const zamn=params.get("section")==="zamn";
  const dashboard=$("sharedAccountDashboard");
  const recovery=$("recoverPurchases");
  const recoveryForm=$("purchaseRecoveryPhone");
  const recoveryStatus=$("recoveryStatus");
  const recoveryKey="zamnPurchaseRecoveryPending";
  let recoveringProfile;

  function normalizeDigits(value){
    return value.replace(/[٠-٩۰-۹]/g,digit=>String("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹".indexOf(digit)%10)).replace(/\D/g,"");
  }

  const stage=$("baynanaEmailStage");
  const status=$("baynanaEmailStatus");
  const register=$("baynanaRegister");
  const login=$("baynanaLogin");
  const credentials=$("baynanaCredentialsForm");
  const verification=$("baynanaEmailCodeStage");
  const resetEmailForm=$("baynanaResetEmailForm");
  const resetPasswordForm=$("baynanaResetPasswordForm");
  const name=$("baynanaPlayerName");
  const email=$("baynanaPlayerEmail");
  const resetEmail=$("baynanaResetEmail");
  const newPassword=$("baynanaNewPassword");
  const confirmNewPassword=$("baynanaConfirmNewPassword");
  const forgotPassword=$("baynanaForgotPassword");
  const password=$("baynanaPassword");
  const confirmation=$("baynanaConfirmPassword");
  const code=$("baynanaEmailCode");
  const submit=credentials.querySelector('[type="submit"]');
  const buttons=stage.querySelectorAll("button");
  const toggles=stage.querySelectorAll(".baynana-password-toggle");
  const errors={
    rate:"انتظر قليلًا ثم حاول مرة ثانية.",
    name:"اكتب اسم اللاعب، بحد أقصى ٤٠ حرفًا.",
    email:"أدخل بريدًا إلكترونيًا صحيحًا.",
    password:"استخدم كلمة مرور من ٨ إلى ١٢٨ حرفًا.",
    password_mismatch:"كلمتا المرور غير متطابقتين.",
    credentials:"البريد الإلكتروني أو كلمة المرور غير صحيحة. إذا سبق لك الدخول بالرمز فقط، اختر «سجّل جديد» لتعيين كلمة مرور.",
    account_exists:"يوجد حساب بهذا البريد. اختر «لدي حساب» لتسجيل الدخول.",
    code:"الرمز غير صحيح أو انتهت صلاحيته. يمكنك طلب رمز جديد.",
    challenge:"تغيّر طلب التحقق. ابدأ الطلب من جديد.",
    reset_expired:"انتهت مهلة تغيير كلمة المرور. اطلب رمز تحقق جديدًا."
  };
  let mode;
  let pending;
  let resetToken;
  let busy=false;
  let revision=0;

  const back=$(zamn?"zamnAccountBack":"baynanaAccountBack");
  if(zamn){
    $("sharedAccountSections").prepend($("zamnAccountSection"));
  }else{
    $("sharedAccountSections").prepend($("baynanaAccountSection"));
  }
  if(embedded){
    back.addEventListener("click",event=>{
      event.preventDefault();
      parent.postMessage({type:"zamn-close-account"},location.origin);
    });
  }

  function showPassword(toggle,visible){
    $(toggle.getAttribute("aria-controls")).type=visible?"text":"password";
    toggle.querySelector("use").setAttribute("href",visible?"#baynana-eye-closed":"#baynana-eye-open");
    toggle.setAttribute("aria-label",(visible?"إخفاء ":"إظهار ")+toggle.dataset.fieldLabel);
  }

  toggles.forEach(toggle=>{
    const field=$(toggle.getAttribute("aria-controls"));
    toggle.addEventListener("pointerdown",event=>{
      if(document.activeElement===field) event.preventDefault();
    });
    toggle.addEventListener("click",()=>showPassword(toggle,field.type==="password"));
  });

  let focusFrame;
  function keepFocusedFieldVisible(){
    cancelAnimationFrame(focusFrame);
    focusFrame=requestAnimationFrame(()=>{
      const input=document.activeElement;
      if(!input?.matches(".account-content input")) return;
      const field=input.getBoundingClientRect();
      const viewport=window.visualViewport;
      const top=viewport?.offsetTop||0;
      const bottom=top+(viewport?.height||window.innerHeight);
      if(field.bottom>bottom-18) window.scrollBy({top:field.bottom-bottom+18,behavior:"instant"});
      else if(field.top<top+12) window.scrollBy({top:field.top-top-12,behavior:"instant"});
    });
  }
  window.visualViewport?.addEventListener("resize",keepFocusedFieldVisible,{passive:true});
  window.addEventListener("resize",keepFocusedFieldVisible,{passive:true});
  document.querySelector(".account-content").addEventListener("focusin",keepFocusedFieldVisible);

  function selectMode(next,focus=true){
    mode=next;
    pending=resetToken=null;
    const signingUp=next==="register";
    const recovering=next==="reset";
    register.setAttribute("aria-pressed",String(signingUp));
    login.setAttribute("aria-pressed",String(!signingUp));
    verification.hidden=resetPasswordForm.hidden=true;
    resetEmailForm.hidden=!recovering;
    credentials.hidden=recovering;
    forgotPassword.hidden=signingUp;
    $("baynanaCredentialsTitle").textContent=signingUp?"إنشاء حساب":"تسجيل الدخول";
    $("baynanaNameField").hidden=!signingUp;
    name.disabled=!signingUp;
    name.required=signingUp;
    toggles.forEach(toggle=>showPassword(toggle,false));
    $("baynanaPasswordConfirmation").hidden=!signingUp;
    confirmation.disabled=!signingUp;
    confirmation.required=signingUp;
    password.value=confirmation.value=code.value=newPassword.value=confirmNewPassword.value="";
    password.autocomplete=signingUp?"new-password":"current-password";
    if(signingUp) password.setAttribute("aria-describedby","baynanaPasswordHint");
    else password.removeAttribute("aria-describedby");
    submit.textContent=signingUp?"إرسال رمز التحقق":zamn?"تسجيل الدخول":"دخول اللعبة";
    status.textContent="";
    if(recovering) resetEmail.value=email.value;
    if(focus) (recovering?resetEmail:signingUp?name:email).focus();
  }

  function showAccount(profile,offerRecovery=false){
    revision++;
    localStorage.setItem("baynanaEmailAccount",profile.account);
    localStorage.setItem("baynanaEmailPlayerName",profile.name);
    stage.hidden=true;
    recovery.hidden=!offerRecovery;
    dashboard.hidden=offerRecovery;
    if(offerRecovery){
      sessionStorage.setItem(recoveryKey,profile.account);
      recoveringProfile=profile;
      $("recoveryTitle").focus();
    }else{
      recoveringProfile=null;
      sessionStorage.removeItem(recoveryKey);
      window.ZamnDashboard.show(profile);
    }
  }

  function signedOut(){
    revision++;
    localStorage.removeItem("baynanaEmailAccount");
    localStorage.removeItem("baynanaEmailPlayerName");
    localStorage.removeItem("playerPhone");
    localStorage.removeItem("zamnPlayerProfile");
    sessionStorage.removeItem(recoveryKey);
    recoveringProfile=null;
    recoveryForm.reset();
    recoveryStatus.textContent="";
    dashboard.hidden=recovery.hidden=true;
    stage.hidden=false;
    selectMode("login",false);
  }

  async function finishRecovery(skip){
    const profile=recoveringProfile;
    if(!profile||busy) return;
    const revisionAtStart=revision;
    busy=true;
    const controls=recoveryForm.querySelectorAll("button,input");
    controls.forEach(control=>control.disabled=true);
    recoveryStatus.textContent=skip?"جارٍ فتح حسابك…":"جارٍ استرجاع مشترياتك…";
    try{
      await window.ZamnDashboard.request("/api/game-access",skip
        ?{action:"skip-recovery",emailAccount:profile.account}
        :{action:"recover-purchases",emailAccount:profile.account,phone:$("recoveryPhone").value});
      if(revision!==revisionAtStart) return;
      showAccount(profile);
      if(!skip) $("sharedAccountStatus").textContent="تم حفظ مشترياتك في حسابك.";
    }catch(error){
      if(revision!==revisionAtStart) return;
      if(error.status===401){ signedOut(); return; }
      if(error.code==="recovery_closed"){ showAccount(profile); return; }
      const messages={
        invalid_phone:"أدخل رقم جوال صحيحًا مع مفتاح الدولة.",
        no_matching_purchases:"ما لقينا طلبًا بهذا الرقم وبريد حسابك. راجع بيانات الشراء أو اختر تخطي.",
        phone_already_linked:"هذا الرقم مرتبط بحساب آخر.",
        too_many_attempts:"محاولات كثيرة. انتظر قليلًا ثم حاول مرة ثانية."
      };
      recoveryStatus.textContent=messages[error.code]||"تعذّر إكمال الطلب. حاول مرة ثانية.";
    }finally{
      busy=false;
      controls.forEach(control=>control.disabled=false);
    }
  }

  recoveryForm.addEventListener("submit",event=>{
    event.preventDefault();
    finishRecovery(false);
  });
  $("skipPurchaseRecovery").addEventListener("click",()=>finishRecovery(true));

  async function request(action,data,busyText){
    if(busy) return;
    busy=true;
    buttons.forEach(button=>button.disabled=true);
    status.textContent=busyText;
    let focus;
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),18000);
    try{
      const response=await fetch("/api/baynana-email",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action,...data}),signal:controller.signal
      });
      const result=await response.json();
      if(!response.ok || !result.ok){
        status.textContent=errors[result.error]||"تعذّر إكمال الطلب. حاول مرة ثانية.";
        if(result.error==="name") focus=name;
        if(result.error==="code") focus=code;
        if(result.error==="reset_expired"){
          const previousEmail=pending.email;
          selectMode("reset",false);
          resetEmail.value=previousEmail;
          status.textContent=errors.reset_expired;
          focus=resetEmail;
        }
        return;
      }
      if(["register","resend","reset-send","reset-resend"].includes(action)){
        const recovering=mode==="reset";
        pending={email:data.email,challenge:result.challenge};
        $("baynanaVerificationTitle").textContent=recovering?"أدخل رمز استعادة كلمة المرور":"فعّل حسابك";
        $("baynanaVerificationMessage").textContent=recovering?"إذا كان البريد مرتبطًا بحساب، سيصلك رمز التحقق على":"أرسلنا رمز التحقق إلى";
        $("baynanaVerificationEmail").textContent=pending.email;
        verification.querySelector('[type="submit"]').textContent=recovering?"تحقق من الرمز":"تحقق وادخل اللعبة";
        credentials.hidden=resetEmailForm.hidden=true;
        verification.hidden=false;
        password.value=confirmation.value=code.value="";
        toggles.forEach(toggle=>showPassword(toggle,false));
        status.textContent=action==="resend"?"تم إرسال رمز تحقق جديد.":action==="reset-resend"?"تم طلب رمز تحقق جديد.":"";
        focus=code;
        return;
      }
      if(action==="reset-verify"){
        resetToken=result.resetToken;
        verification.hidden=true;
        resetPasswordForm.hidden=false;
        status.textContent=code.value="";
        focus=newPassword;
        return;
      }
      if(action==="reset-password"){
        email.value=pending.email;
        selectMode("login",false);
        status.textContent=zamn?"تم حفظ كلمة المرور الجديدة. سجّل دخولك بها.":"تم حفظ كلمة المرور الجديدة. ادخل بها إلى اللعبة.";
        focus=password;
        return;
      }
      password.value=confirmation.value=code.value="";
      showAccount(result,action==="verify"&&result.purchaseRecovery);
    }catch{
      status.textContent=controller.signal.aborted
        ?"استغرق الطلب وقتًا طويلًا. حاول مرة ثانية."
        :"تعذّر الاتصال بالخادم. حاول مرة ثانية.";
    }finally{
      clearTimeout(timeout);
      busy=false;
      buttons.forEach(button=>button.disabled=false);
      focus?.focus();
    }
  }

  register.addEventListener("click",()=>selectMode("register"));
  login.addEventListener("click",()=>selectMode("login"));
  forgotPassword.addEventListener("click",()=>selectMode("reset"));
  resetEmailForm.addEventListener("submit",event=>{
    event.preventDefault();
    request("reset-send",{email:resetEmail.value.trim()},"جارٍ طلب رمز التحقق…");
  });
  resetPasswordForm.addEventListener("submit",event=>{
    event.preventDefault();
    if(newPassword.value!==confirmNewPassword.value){
      status.textContent=errors.password_mismatch;
      confirmNewPassword.focus();
      return;
    }
    request("reset-password",{email:pending.email,resetToken,password:newPassword.value,passwordConfirmation:confirmNewPassword.value},"جارٍ حفظ كلمة المرور…");
  });
  credentials.addEventListener("submit",event=>{
    event.preventDefault();
    const data={email:email.value.trim(),password:password.value};
    if(mode==="register"){
      data.name=name.value.trim();
      if(!data.name){
        status.textContent=errors.name;
        name.focus();
        return;
      }
      if(password.value!==confirmation.value){
        status.textContent=errors.password_mismatch;
        confirmation.focus();
        return;
      }
      data.passwordConfirmation=confirmation.value;
    }
    request(mode,data,mode==="register"?"جارٍ إرسال الرمز…":"جارٍ تسجيل الدخول…");
  });
  verification.addEventListener("submit",event=>{
    event.preventDefault();
    const entered=normalizeDigits(code.value);
    if(entered.length!==6){
      status.textContent="أدخل رمز التحقق المكوّن من ٦ أرقام.";
      code.focus();
      return;
    }
    request(mode==="reset"?"reset-verify":"verify",{...pending,code:entered},"جارٍ التحقق…");
  });
  $("baynanaResendCode").addEventListener("click",()=>request(mode==="reset"?"reset-resend":"resend",pending,"جارٍ طلب رمز جديد…"));
  selectMode("login",false);
  stage.querySelectorAll('button[type="submit"]').forEach(button=>button.disabled=false);
  window.ZamnDashboard.onLogout(signedOut);
  if(localStorage.getItem("baynanaEmailAccount")){
    const before=revision;
    const pendingAccount=sessionStorage.getItem(recoveryKey);
    window.ZamnDashboard.request("/api/baynana-email",{action:"session",checkPurchaseRecovery:Boolean(pendingAccount)},5000).then(profile=>{
      if(revision===before&&!busy) showAccount(profile,pendingAccount===profile.account&&profile.purchaseRecovery);
    }).catch(error=>{
      if(revision===before&&!busy&&error.status===401) signedOut();
    });
  }
})();
