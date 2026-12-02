import {parseBinding} from '../player-free/binding.js?v=6';
import {createScanner} from './scanner.js?v=6';
import {playerConfig} from '../player/config.js?v=connected1';
const $=id=>document.getElementById(id);let service=null,busy=false,activitySettings={};
function message(s){$('status').textContent=s}
if(!playerConfig.enabled){$('login').disabled=true;message('管理介面已備妥；這個瀏覽器尚未儲存免費試行設定，請先點上方「免費試行設定」。')}
else if(playerConfig.mode==='spark'){const api=await(await import('../player-free/admin-service.js?v=account-directory1')).sparkAdmin(playerConfig.firebase);service={call:api.call,listAccounts:api.listAccounts,lookupMember:api.lookupMember,syncHistory:api.syncHistory,loadSettings:async()=>(await api.fs.getDocFromServer(api.fs.doc(api.db,'epc_player_activity_settings','current'))).data()||{}};$('login').onclick=()=>api.au.signInWithPopup(api.auth,new api.au.GoogleAuthProvider()).catch(e=>message(e.message));$('logout').onclick=()=>api.au.signOut(api.auth);api.au.onAuthStateChanged(api.auth,async user=>{$('controls').disabled=true;resetAccounts();clearMember();scanner.stop();$('login').hidden=!!user;$('logout').hidden=!user;try{if(!user){message('請使用建立免費專案的管理員 Google 帳號登入。');return}await api.allowed();activitySettings=await service.loadSettings();fillActivitySettings();$('controls').disabled=false;void refreshAccounts();message('免費試行管理員：'+user.email+'。本頁只寫入 '+playerConfig.firebase.projectId+'。')}catch(e){message('沒有免費試行版管理員權限：'+e.message)}})}
else{const [am,au,fn]=await Promise.all(['firebase-app','firebase-auth','firebase-functions'].map(m=>import(`https://www.gstatic.com/firebasejs/12.4.0/${m}.js`))),app=am.getApps().find(a=>a.name==='epcmain-v3')||am.initializeApp(window.EPC_FIREBASE_CONFIG,'epcmain-v3'),auth=au.getAuth(app),functions=fn.getFunctions(app,playerConfig.region);service={call:async d=>(await fn.httpsCallable(functions,d.kind.startsWith('activity')?'epcPlayerActivityAdmin':'epcPlayerAdmin')(d.kind==='activityConfigure'?{...d,kind:'configure'}:d.kind==='activityRefresh'?{...d,kind:'refresh'}:d)).data};$('login').onclick=()=>au.signInWithPopup(auth,new au.GoogleAuthProvider()).catch(e=>message(e.message));$('logout').onclick=()=>au.signOut(auth);au.onAuthStateChanged(auth,user=>{$('controls').disabled=!user;$('login').hidden=!!user;$('logout').hidden=!user;message(user?'已登入 '+(user.email||'')+'；執行時由伺服器確認管理員權限。':'請使用 EPC 管理員 Google 帳號登入。')})}
for(const form of document.querySelectorAll('form')){let pending=null;form.addEventListener('submit',async event=>{event.preventDefault();if(busy||!service)return;if(form.id==='activityRefresh'&&playerConfig.mode==='spark'){location.href='../player-free/publisher.html?trial=1&auto=1';return}const values=Object.fromEntries(new FormData(form));for(const key of ['amount','delta'])if(key in values)values[key]=Number(values[key]);if(form.id==='bind'){if(!verifiedMember||verifiedMember.memberId!==values.memberId.trim()){message('請先查詢並核對會員');return}values.identityConfirmed=true;}if(form.id==='activityConfigure'){values.enabled=form.elements.enabled.checked;values.rules=String(values.rules||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean)}const signature=JSON.stringify(values);if(!pending||pending.signature!==signature)pending={signature,id:crypto.randomUUID()};busy=true;$('controls').disabled=true;message('正在儲存，請稍候…');try{await service.call({kind:form.id,...values,operationId:pending.id});pending=null;if(form.id==='activityConfigure')activitySettings[values.activity]={...values};let historyMessage='';if(form.id==='bind')void refreshAccounts();if(form.id==='bind'&&service.syncHistory){try{const result=await service.syncHistory(values.memberId);historyMessage='；已同步 '+result.count+' 筆個人參賽紀錄'}catch(e){message('會員綁定已完成，但紀錄同步失敗：'+e.message+'。請按「同步此會員參賽紀錄」重試。');return}}message((form.id==='activityConfigure'&&playerConfig.mode==='spark'?'已儲存設定，請到免費版同步頁發布：':'已完成：')+({bind:'會員綁定',coupon:'優惠券發放',points:'點數異動',redeemCoupon:'優惠券核銷',activityConfigure:'活動發布設定與同步',activityRefresh:'活動排行榜同步'})[form.id]+historyMessage);if(!form.id.startsWith('activity'))form.reset();if(form.id==='bind')clearMember()}catch(e){message('未確認完成，請核對後重試：'+e.message)}finally{busy=false;$('controls').disabled=false}})}

const bindForm=$('bind');let verifiedMember=null,lookupVersion=0,lookupTimer;
function clearMember(){lookupVersion++;verifiedMember=null;bindForm.elements.nickname.value='';$('confirmBinding').disabled=true;$('memberLookupStatus').textContent='輸入會員編號後會自動查詢。'}
async function lookupMember(){clearTimeout(lookupTimer);clearMember();const id=bindForm.elements.memberId.value.trim(),version=lookupVersion;if(!id)return;if(!service?.lookupMember){$('memberLookupStatus').textContent='請先使用管理員帳號登入';return}$('memberLookupStatus').textContent='正在查詢會員…';try{const member=await service.lookupMember(id);if(version!==lookupVersion)return;verifiedMember=member;bindForm.elements.memberId.value=member.memberId;bindForm.elements.nickname.value=member.nickname;$('memberLookupStatus').textContent='請核對：'+member.nickname+'（'+member.memberId+'）';$('confirmBinding').disabled=false}catch(e){if(version===lookupVersion)$('memberLookupStatus').textContent=e.message}}
bindForm.elements.memberId.addEventListener('input',()=>{clearMember();clearTimeout(lookupTimer);lookupTimer=setTimeout(lookupMember,650)});$('lookupMember').onclick=lookupMember;
function scanned(value){const code=parseBinding(value,playerConfig.firebase?.projectId);bindForm.elements.code.value=code;$('scanStatus').textContent='已讀取玩家綁定碼，請輸入會員編號後確認';$('stopScan').hidden=true;bindForm.elements.memberId.focus()}
const scanner=createScanner({video:$('scanVideo'),canvas:$('scanCanvas'),onResult:scanned,onStatus:s=>{$('scanStatus').textContent=s}});
$('scanBinding').onclick=()=>{$('stopScan').hidden=false;scanner.start()};$('stopScan').onclick=()=>{scanner.stop();$('stopScan').hidden=true};$('qrFile').onchange=e=>{scanner.file(e.target.files[0]);e.target.value=''};
if(location.hash){try{scanned(location.href)}catch(e){$('scanStatus').textContent=e.message}history.replaceState(null,'',location.pathname+location.search)}
document.addEventListener('visibilitychange',()=>{if(document.hidden){scanner.stop();$('stopScan').hidden=true}});window.addEventListener('pagehide',()=>scanner.stop());

$('syncMemberHistory').onclick=async()=>{if(busy||!service?.syncHistory)return;const id=bindForm.elements.memberId.value.trim();if(!id){message('請先在會員編號欄填入已綁定的會員');return}busy=true;$('controls').disabled=true;message('正在同步此會員參賽紀錄…');try{const result=await service.syncHistory(id);message('已同步會員 '+id+' 的 '+result.count+' 筆紀錄，玩家端會自動更新。')}catch(e){message('紀錄同步未完成：'+e.message)}finally{busy=false;$('controls').disabled=false}};

function fillActivitySettings(){const form=$('activityConfigure'),settings=activitySettings[form.elements.activity.value]||{};form.elements.subtitle.value=settings.subtitle||'';form.elements.rules.value=(settings.rules||[]).join('\n');form.elements.enabled.checked=settings.enabled===true;form.elements.nameMode.value=settings.nameMode==='anonymous'?'anonymous':'nickname';form.elements.anonymousMembers.value=Array.isArray(settings.anonymousMembers)?settings.anonymousMembers.join(', '):settings.anonymousMembers||''}
$('activityConfigure').elements.activity.addEventListener('change',fillActivitySettings);

let accountRows=[],accountRequestVersion=0;
function resetAccounts(){
 accountRequestVersion++;
 accountRows=[];
 $('accountSearch').value='';
 $('playerLink').value='';
 $('playerLinkLabel').hidden=true;
 $('playerLinkStatus').textContent='';
 $('pendingAccounts').replaceChildren();
 $('playerAccounts').replaceChildren();
 $('accountListStatus').textContent='';
}
function renderAccounts(){
 const query=$('accountSearch').value.trim().toLocaleLowerCase('zh-TW');
 const shown=accountRows.filter(row=>[row.nickname,row.memberId].some(value=>String(value||'').toLocaleLowerCase('zh-TW').includes(query)));
 const entries=shown.sort((a,b)=>Number(b.active)-Number(a.active)||String(a.memberId).localeCompare(String(b.memberId),'zh-TW',{numeric:true})).map(row=>{
  const entry=document.createElement('li');
  entry.textContent=(row.nickname||'未設定綽號')+'（'+row.memberId+'）・'+(row.active?'已開通':'已停用');
  return entry;
 });
 if(!entries.length){
  const empty=document.createElement('li');
  empty.textContent=query?'查無符合的帳號':'目前沒有會員帳號';
  entries.push(empty);
 }
 $('playerAccounts').replaceChildren(...entries);
}
async function refreshAccounts(){
 const version=++accountRequestVersion;
 const status=$('accountListStatus');
 if(!service?.listAccounts){status.textContent='帳號名單需連接玩家資料服務。';return;}
 status.textContent='正在讀取帳號名單…';
 $('reloadAccounts').disabled=true;
 try{
  const {accounts,pending}=await service.listAccounts();
  if(version!==accountRequestVersion)return;
  accountRows=accounts;
  renderAccounts();
  const requests=pending.sort((a,b)=>a.expiresAt-b.expiresAt).map(row=>{
   const entry=document.createElement('li'), open=document.createElement('button');
   entry.append('綁定碼 '+row.code+'・有效至 '+new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(row.expiresAt)+' ');
   open.type='button';
   open.className='text-button';
   open.textContent='前往核對';
   open.onclick=()=>{
    if(Date.now()>=row.expiresAt){void refreshAccounts();return;}
    clearMember();
    bindForm.elements.memberId.value='';
    bindForm.elements.code.value=row.code;
    bindForm.elements.memberId.focus();
   };
   entry.append(open);
   return entry;
  });
  if(!requests.length){
   const empty=document.createElement('li');
   empty.textContent='目前沒有待審核的綁定碼';
   requests.push(empty);
  }
  $('pendingAccounts').replaceChildren(...requests);
  status.textContent='待核對 '+pending.length+' 人 · 已開通 '+accounts.filter(row=>row.active).length+' 人';
 }catch(e){
  if(version===accountRequestVersion)status.textContent='讀取失敗：'+e.message;
 }finally{
  if(version===accountRequestVersion)$('reloadAccounts').disabled=false;
 }
}
$('reloadAccounts').onclick=refreshAccounts;
$('accountSearch').oninput=renderAccounts;

$('copyPlayerLink').onclick=async()=>{
 const status=$('playerLinkStatus');
 if(!playerConfig.firebase){status.textContent='請先設定獨立玩家專案。';return;}
 const url=new URL('../player/?trial=1',location.href);
 url.hash=new URLSearchParams({connect:JSON.stringify(playerConfig.firebase)}).toString();
 const input=$('playerLink');
 $('playerLinkLabel').hidden=false;
 input.value=url.href;
 try{
  await navigator.clipboard.writeText(url.href);
  status.textContent='已複製。玩家可直接在自己的手機開啟。';
 }catch{
  input.select();
  status.textContent='請複製上方連結。';
 }
};
