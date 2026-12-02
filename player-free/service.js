import {resolveActivityNames} from './ranking-names.js?v=9';
import {sdk} from './sdk.js?v=5';
import {monthRange} from '../player/model.js?v=5';
export async function connectSpark(config,onAuth,onLive,onError,onActivities,connectSdk=sdk){
 const {au,fs,auth,db}=await connectSdk(config);let publicEpoch=0,generation=0,historySequence=0,activeRange=monthRange(),off=[],disposed=false,publicBusy=false,privateState={user:null,profile:null,history:[],monthHistory:[],coupons:[],points:[]},names=new Map(),activities=[];
 const emit=()=>onAuth({...privateState,profile:privateState.profile?{...privateState.profile,publicRanking:names.has(privateState.profile.leaderboardKey),publicNickname:names.get(privateState.profile.leaderboardKey)||''}:null});
 const rank=()=>onActivities(resolveActivityNames(activities,names));
 async function publicRefresh(){if(publicBusy||disposed||document.hidden)return;publicBusy=true;const epoch=publicEpoch;try{const results=await Promise.all(['epc_player_public_events','epc_player_public_activities'].map(c=>fs.getDocsFromServer(fs.query(fs.collection(db,c),fs.where('active','==',true),fs.limit(16))))),directory=await fs.getDocFromServer(fs.doc(db,'epc_player_public_names','directory'));if(disposed||epoch!==publicEpoch)return;onLive(results[0].docs.map(d=>({id:d.id,...d.data()})));activities=results[1].docs.map(d=>({id:d.id,...d.data()}));names=new Map(Object.entries(directory.data()?.names||{}).filter(([,v])=>!!v));rank();emit()}catch(e){onError(e)}finally{publicBusy=false}}
 function historyQuery(uid,range,cursor){return fs.query(fs.collection(db,'epc_player_profiles',uid,'history'),fs.where('date','>=',range.from),fs.where('date','<=',range.to),fs.orderBy('date','desc'),...(cursor?[fs.startAfter(cursor)]:[]),fs.limit(500))}
 async function subscribe(user){const current=++generation;historySequence++;activeRange=monthRange();off.forEach(f=>f());off=[];privateState={user,profile:null,history:[],monthHistory:[],coupons:[],points:[]};emit();if(!user)return;
  const fail=e=>{if(current!==generation)return;generation++;off.forEach(f=>f());off=[];privateState={user,profile:null,history:[],monthHistory:[],coupons:[],points:[]};emit();onError(e)};
  try{const ref=fs.doc(db,'epc_player_profiles',user.uid);let privateStarted=false;off.push(fs.onSnapshot(ref,p=>{if(current!==generation)return;if(!p.exists()){privateState={...privateState,profile:null};emit();return}if(p.data().active!==true){fail(Error('會員綁定已停用，請洽櫃台'));return}privateState={...privateState,profile:p.data()};emit();if(privateStarted)return;privateStarted=true;
   off.push(fs.onSnapshot(historyQuery(user.uid,monthRange()),s=>{if(current!==generation)return;const rows=s.docs.map(d=>({id:d.id,...d.data()}));privateState={...privateState,history:activeRange.from===monthRange().from&&activeRange.to===monthRange().to?rows:privateState.history,monthHistory:rows};emit()},fail));
   for(const c of ['coupons','points'])off.push(fs.onSnapshot(fs.query(fs.collection(db,'epc_player_profiles',user.uid,c),fs.orderBy(c==='points'?'createdAt':'issuedAt','desc'),fs.limit(200)),s=>{if(current!==generation)return;privateState={...privateState,[c]:s.docs.map(d=>({id:d.id,...d.data()}))};emit()},fail));
  },fail))}catch(e){fail(e)}
 }
 const stopAuth=au.onAuthStateChanged(auth,subscribe),publicOff=[];
 const publicQuery=c=>fs.query(fs.collection(db,c),fs.where('active','==',true),fs.limit(16));
 publicOff.push(fs.onSnapshot(publicQuery('epc_player_public_events'),s=>{if(disposed)return;publicEpoch++;onLive(s.docs.map(d=>({id:d.id,...d.data()})))},onError));
 publicOff.push(fs.onSnapshot(publicQuery('epc_player_public_activities'),s=>{if(disposed)return;publicEpoch++;activities=s.docs.map(d=>({id:d.id,...d.data()}));rank()},onError));
 publicOff.push(fs.onSnapshot(fs.doc(db,'epc_player_public_names','directory'),s=>{if(disposed)return;publicEpoch++;names=new Map(Object.entries(s.data()?.names||{}).filter(([,v])=>!!v));rank();emit()},onError));
 const foreground=()=>{if(!document.hidden)void publicRefresh()};document.addEventListener('visibilitychange',foreground);
 return {login:()=>au.signInWithPopup(auth,new au.GoogleAuthProvider()),logout:()=>au.signOut(auth),refresh:async()=>{await subscribe(auth.currentUser);await publicRefresh()},
  async historyRange(from,to){const uid=auth.currentUser?.uid,current=generation,sequence=++historySequence;if(!uid||!privateState.profile)return;const rows=[];let cursor;
   do{
    const s=await fs.getDocsFromServer(historyQuery(uid,{from,to},cursor));
    if(current!==generation||sequence!==historySequence)return;
    rows.push(...s.docs.map(d=>({id:d.id,...d.data()})));
    cursor=s.docs.length===500?s.docs.at(-1):null;
   }while(cursor);
   activeRange={from,to};privateState={...privateState,history:rows};emit()},
  async binding(){const uid=auth.currentUser?.uid;if(!uid)throw Error('請先登入');const ref=fs.doc(db,'epc_player_binding_requests',uid),old=await fs.getDocFromServer(ref),p=old.data();if(p&&!p.consumed&&p.expiresAt.toMillis()>Date.now())return {code:p.code,expiresAt:p.expiresAt.toMillis()};const code=String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000),expiresAt=Date.now()+600000;await fs.setDoc(ref,{code,expiresAt:fs.Timestamp.fromMillis(expiresAt),createdAt:fs.serverTimestamp(),consumed:false});return {code,expiresAt}},
  async publicProfile(d){const p=privateState.profile;if(!p?.leaderboardKey)throw Error('請先完成會員綁定');const ref=fs.doc(db,'epc_player_public_names','directory');await fs.runTransaction(db,async tx=>{const snap=await tx.get(ref),values=snap.data()?.names||{};tx.set(ref,{names:{...values,[p.leaderboardKey]:d.publicRanking?String(d.nickname).trim().slice(0,30):''}})});if(d.publicRanking)names.set(p.leaderboardKey,d.nickname.trim().slice(0,30));else names.delete(p.leaderboardKey);rank();emit()},
  dispose(){disposed=true;generation++;stopAuth();off.forEach(f=>f());publicOff.forEach(f=>f());document.removeEventListener('visibilitychange',foreground)}
 };
}
