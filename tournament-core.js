(function(root){
'use strict';
const n=x=>Math.max(0,Number(x)||0);
function mode(e){return ['normal','guaranteed','tournament'].includes(e?.tournamentMode)?e.tournamentMode:'normal'}
function pool(e,gross){
 gross=n(gross);const m=mode(e),rate=m==='tournament'?0:n(e.jp??e.jpRate),unit=Math.max(1,n(e.jpRound)||1);
 const jp=rate?Math.ceil(gross*rate/100/unit)*unit:0;
 const earned=Math.max(0,gross-jp),guarantee=m!=='normal'?n(e.guaranteedPool):0;
 let avail=Math.max(earned,guarantee);if(m==='tournament')avail=Math.max(Math.ceil(avail/100)*100,n(e.payoutSnapshot?.plan?.total));const unroundedAvail=avail,overlay=Math.max(0,(m==='tournament'?avail:guarantee)-earned);
 if(m==='tournament'){
  avail=Math.floor(unroundedAvail/100)*100;
 }
 return {pool:gross+overlay,gross,jp,avail,overlay,earned,...(m==='tournament'?{unroundedAvail,roundingRemainder:unroundedAvail-avail}:{})};
}
function itm(e){
 const entries=(e.players||[]).reduce((s,p)=>s+n(p.buyin)+n(p.rebuy)+n(p.addon),0);
 if(e.itmPercent!=null){const percent=Number(e.itmPercent);if(!Number.isFinite(percent)||percent<=0||percent>100)throw Error('ITM 比例須大於 0 且不超過 100%');return {entries,percent,count:Math.ceil(entries*percent/100)}}
 return {entries,percent:null,count:Math.floor(n(e.itmCount))};
}
function parsePayoutAmounts(value){
 const amounts=String(value||'').trim().split(/[,，、\s]+/).map(Number);
 if(amounts.some(prize=>!Number.isSafeInteger(prize)||prize<=0||prize%100))throw Error('各名次獎金須為正整百金額');
 if(amounts.some((prize,i)=>i>0&&prize>amounts[i-1]))throw Error('各名次獎金須由高至低');
 return amounts;
}
function schedule(e,amount){
 if(e.payoutSnapshot?.lockedAt)return JSON.parse(JSON.stringify(e.payoutSnapshot.plan));
 const count=itm(e).count;if(count===0&&e.itmPercent!=null)return {rows:[],total:0,remainder:n(amount)};if(count<1||count>500)throw Error('ITM 人數須為 1–500 人');
 const custom=String(e.payoutPercentages||'').trim();
 const champion=n(e.guaranteedChampion),available=Math.ceil(Math.max(n(amount),n(e.guaranteedPool))/100)*100;
 if(String(e.payoutAmounts||'').trim()){
  const amounts=parsePayoutAmounts(e.payoutAmounts);
  if(amounts.length!==count)throw Error('自訂獎金須填寫 '+count+' 個名次');
  if(amounts[0]<champion)throw Error('第 1 名獎金須達到保證冠軍金額');
  const total=amounts.reduce((sum,prize)=>sum+prize,0);
  if(total!==available)throw Error('自訂獎金合計須等於實發獎池 '+available.toLocaleString('en-US')+' 元');
  const rows=amounts.map((prize,i)=>({rank:i+1,percent:prize/total*100,prize}));
  return {rows,total,remainder:0};
 }
 if(champion>available)throw Error('保證冠軍不可超過總獎池');
 const remainingCount=champion?count-1:count;
 const weights=custom?custom.split(/[,，\s]+/).map(Number):Array.from({length:remainingCount},(_,i)=>1/Math.pow(i+(champion?2:1),1.15));
 if(weights.length!==remainingCount||weights.some(x=>!Number.isFinite(x)||x<=0))throw Error('獎金比例筆數須等於待分配名次數（保冠時不含冠軍），每個比例須大於 0');
 const sum=weights.reduce((a,b)=>a+b,0);
 if(custom&&remainingCount&&Math.abs(sum-100)>0.00001)throw Error('自訂獎金比例合計須為 100%');
 if(weights.some((v,i)=>i>0&&v>weights[i-1]))throw Error('名次獎金比例須由高至低');
 const rows=weights.map((v,i)=>({rank:i+1+(champion?1:0),percent:available?(available-champion)*v/sum/available*100:0,prize:Math.floor((available-champion)*v/sum/100)*100}));
 if(champion)rows.unshift({rank:1,percent:available?champion/available*100:0,prize:Math.floor(champion/100)*100});
 if(rows.some((r,i)=>i&&r.prize>rows[i-1].prize))throw Error('冠軍獎金低於後續名次，請調整保冠或分配比例');
 return completeGuarantee(e,{rows,total:rows.reduce((a,b)=>a+b.prize,0),remainder:available-rows.reduce((a,b)=>a+b.prize,0)});
}
function completeGuarantee(e,plan,paidRanks=[]){
 const result=JSON.parse(JSON.stringify(plan)),target=Math.ceil(Math.max(n(e.guaranteedPool),n(plan.total)+n(plan.remainder))/100)*100,blocked=new Set(paidRanks);
 let deficit=Math.max(0,target-result.rows.reduce((s,r)=>s+n(r.prize),0));
 while(deficit>0){const row=result.rows.find((r,i)=>!blocked.has(r.rank)&&(!e.guaranteedChampion||r.rank!==1||result.rows.length===1)&&(i===0||result.rows[i-1].prize>=r.prize+100));if(!row)throw Error('無法在保留已發獎金及保冠金額下補足保底，請核對獎金分配');row.prize+=100;deficit-=100}
 const previous=n(plan.total);result.total=result.rows.reduce((s,r)=>s+r.prize,0);result.remainder=Math.max(0,n(plan.remainder)-(result.total-previous));return result;
}
function funding(e,gross,fees){const info=pool(e,gross),plan=schedule(e,info.unroundedAvail??info.avail),required=Math.max(plan.total,info.avail),overlay=Math.max(0,required-n(gross));return {payout:required,overlay,adminUsed:Math.min(n(fees),overlay),companyExpense:Math.max(0,overlay-n(fees)),adminRemaining:Math.max(0,n(fees)-overlay)}}
function adminRemainder(e,gross){return 0}
function pricing(p,e){
 const buy=n(p.buyin),re=n(p.rebuy)+n(p.addon),groups=buy+re,custom=e.pricingMode==='custom';
 const ba=n(custom?e.buyinAdmin:e.admin),ra=n(custom?e.rebuyAdmin:e.admin);
 const bt=custom?n(e.buyinTotal):n(e.poolUnit)+ba,rt=custom?n(e.rebuyTotal):n(e.poolUnit)+ra;
 const earlyDiscount=groups&&p.earlyBird?n(e.earlyBirdDiscount):0,lateDiscount=groups&&p.lateBird?n(e.lateBirdDiscount):0,ladiesDiscount=groups&&p.ladies?n(e.ladiesDiscount??Math.floor(ba/2)):0;
 const manual=n(p.manualDiscount)+earlyDiscount+lateDiscount+ladiesDiscount,original=buy*bt+re*rt,grossAdmin=buy*ba+re*ra;
 return {groups,original,paid:Math.max(0,original-manual),pool:buy*Math.max(0,bt-ba)+re*Math.max(0,rt-ra),grossAdmin,netAdmin:Math.max(0,grossAdmin-manual),manual,auto:0,totalDiscount:manual,earlyDiscount,lateDiscount,ladiesDiscount,birdDiscount:earlyDiscount+lateDiscount,rebuyDiscount:0,overbuyDiscount:0,accountingRebuyDiscount:0,accountingGroupDiscount:0};
}
const api={version:10,mode,pool,schedule,parsePayoutAmounts,pricing,itm,adminRemainder,completeGuarantee,funding};
 const old=root.EPCTournament;let active=Number(old?.version)>api.version?old:api;
 Object.defineProperty(root,'EPCTournament',{configurable:true,enumerable:true,get(){return active},set(value){if(Number(value?.version)>=Number(active.version))active=value}});
})(globalThis);
