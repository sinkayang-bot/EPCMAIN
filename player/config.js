import {readConfig,validateConfig} from '../player-free/config.js?v=5';
const playerDirectory=new URL('./',import.meta.url).pathname;
const path=globalThis.location?.pathname;
const onPlayer=path===playerDirectory||path===playerDirectory+'index.html';
const params=new URLSearchParams(globalThis.location?.search);
const channelKey='epc-player-distribution-v1';
let firebase=null;
if(params.get('trial')==='1'){
 if(onPlayer){
  const payload=new URLSearchParams(location.hash.slice(1)).get('connect');
  if(payload!==null){
   history.replaceState(null,'',location.pathname+location.search);
   try{
    firebase=validateConfig(JSON.parse(payload));
    localStorage.setItem(channelKey,JSON.stringify(firebase));
   }catch{
    firebase=null;
   }
  }else{
   try{firebase=validateConfig(JSON.parse(localStorage.getItem(channelKey)))}catch{}
   firebase ||= readConfig(localStorage);
  }
 }else firebase=readConfig(localStorage);
}
export const playerConfig={enabled:!!firebase,mode:'spark',firebase,region:'asia-east1',release:'player-connected-v1'};
