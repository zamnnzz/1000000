const crypto = require('crypto');
const admin = require('firebase-admin');
const {readSession,isCurrentSession}=require('./_lib/baynana-email-session');
const {CODES,BUNDLES}=require("./_lib/activation-catalog");
const {trackingUpdates}=require("./_lib/activation-tracking");
const {normalizePurchasePhone,recoverPurchases,linkedPhone,readLibrary}=require("./_lib/zamn-library");
function digits(v){return String(v||'').replace(/[٠-٩]/g,d=>'0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)]).replace(/[۰-۹]/g,d=>'0123456789'['۰۱۲۳۴۵۶۷۸۹'.indexOf(d)]).replace(/\D/g,'');}
function reply(res,status,data){res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json; charset=utf-8');res.status(status).end(JSON.stringify(data));}
function database(){
 if(!admin.apps.length){const credential=JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON||'{}');if(!credential.private_key)throw Error('not_configured');admin.initializeApp({credential:admin.credential.cert(credential),databaseURL:'https://zamn-games-default-rtdb.europe-west1.firebasedatabase.app'});}
 return admin.database();
}
module.exports=async function(req,res){
 if(req.method!=='POST')return reply(res,405,{ok:false,error:'method_not_allowed'});
 try{
  const origin=req.headers.origin;
  if(origin){let host;try{host=new URL(origin).host;}catch{return reply(res,403,{ok:false,error:'forbidden'});}if(host!==req.headers.host)return reply(res,403,{ok:false,error:'forbidden'});}
  const body=typeof req.body==='string'?JSON.parse(req.body):req.body||{};
  const {action}=body;
  if(!['library','activate','recover-purchases','skip-recovery','baynana-progress','baynana-rounds'].includes(action)){
   return reply(res,422,{ok:false,error:'invalid_action'});
  }
  const session=readSession(req);
  if(!session || (body.emailAccount && body.emailAccount!=='email:'+session.id)){
   return reply(res,401,{ok:false,error:'login_required'});
  }
  const db=database();
  if(!await isCurrentSession(db,session))return reply(res,401,{ok:false,error:'login_required'});
  const emailId=session.id;
  if(action==='recover-purchases'||action==='skip-recovery'){
   const phone=action==='recover-purchases'?normalizePurchasePhone(body.phone):null;
   if(action==='recover-purchases'&&!phone)return reply(res,422,{ok:false,error:'invalid_phone'});
   const error=await recoverPurchases(db,emailId,phone);
   if(error){
    const status={no_matching_purchases:404,too_many_attempts:429}[error]||409;
    return reply(res,status,{ok:false,error});
   }
   return reply(res,200,{ok:true});
  }
  if(body.action==='baynana-rounds'){
   const {batchLimit,saveRounds,listRounds}=require('./_lib/baynana-rounds');
   const ref=db.ref('baynanaEmailPlayers/'+emailId+'/rounds');
   if(body.rounds===undefined)return reply(res,200,{ok:true,rounds:await listRounds(ref)});
   if(!Array.isArray(body.rounds)||body.rounds.length>batchLimit)return reply(res,422,{ok:false,error:'invalid_rounds'});
   return reply(res,200,{ok:true,saved:await saveRounds(ref,body.rounds)});
  }
  if(body.action==='baynana-progress'){
   const {byId,readProgress,recordQuestion}=require('./_lib/baynana-progress');
   const customer=db.ref('baynanaEmailPlayers/'+emailId);
   const ref=customer.child('baynana');
   let snapshot;
   if(body.questionId!==undefined){
    const {questionId,roundId,slot}=body;
    if(!byId.has(questionId)||typeof roundId!=='string'||!/^[a-f0-9-]{36}$/i.test(roundId)||typeof slot!=='string'||!/^[0-5]-[0-5]$/.test(slot)){
     return reply(res,422,{ok:false,error:'invalid_question'});
    }
    const receipt=roundId+'_'+slot;
    snapshot=(await ref.transaction(data=>recordQuestion(data||{},questionId,receipt))).snapshot;
   }else snapshot=await ref.get();
   return reply(res,200,{ok:true,...readProgress(snapshot.val()||{})});
  }
  let activation=null;
  if(body.action==='activate'){
   const ip=String(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim();
   const bucket=Math.floor(Date.now()/900000),id=crypto.createHash('sha256').update(ip).digest('hex');
   const limit=await db.ref('activationRateV1/'+id).transaction(v=>{if(v?.bucket===bucket&&v.count>=15)return;return {bucket,count:v?.bucket===bucket?v.count+1:1};});
   if(!limit.committed)return reply(res,429,{ok:false,error:'too_many_attempts'});
   const entered=digits(body.code),bundle=BUNDLES[entered];
   const owner=await linkedPhone(db,emailId)||'email:'+emailId;
   const gamePath='baynanaEmailPlayers/'+emailId+'/games/';
   if(bundle){
    // Package codes grant only the explicitly listed current games, atomically.
    if(body.slug&&!bundle.games.includes(body.slug))return reply(res,422,{ok:false,error:'invalid_code'});
    const grants=Object.fromEntries(bundle.games.map(slug=>[CODES[slug],true]));
    const updates=Object.fromEntries(Object.entries(grants).map(([code,value])=>[gamePath+code,value]));
    Object.assign(updates,await trackingUpdates(db,owner,[{type:'bundle',id:bundle.id}], 'code'));
    await db.ref().update(updates);
    activation={type:'bundle',id:bundle.id,name:bundle.name,count:bundle.games.length};
   }else{
    // Existing individual-game codes and their optional slug check are unchanged.
    const slug=Object.keys(CODES).find(s=>CODES[s]===entered&&(!body.slug||body.slug===s));
    if(!slug)return reply(res,422,{ok:false,error:'invalid_code'});
    const updates={[gamePath+CODES[slug]]:true,...await trackingUpdates(db,owner,[{type:'game',id:slug}], 'code')};
    await db.ref().update(updates);
    activation={type:'game',slug};
   }
  }
  return reply(res,200,{ok:true,...await readLibrary(db,emailId),...(activation?{activation}:{})});
 }catch{return reply(res,503,{ok:false,error:'activation_unavailable'});}
};
