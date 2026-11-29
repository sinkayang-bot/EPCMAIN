export function tournamentPayoutDisplay(event,amount,elapsed=0){
 const plan=globalThis.EPCTournament.schedule(event,amount);
 const pageSize=10,pages=Math.max(1,Math.ceil(plan.rows.length/pageSize));
 const page=Math.floor(elapsed/10000)%pages;
 const status=(event.payoutSnapshot?.lockedAt?'正式獎金表':'報名中・預估獎金')+'｜'+plan.rows.length+' 個錢圈';
 const text=plan.rows.slice(page*pageSize,(page+1)*pageSize).map(r=>'第 '+r.rank+' 名： $'+Number(r.prize).toLocaleString('en-US')).join('\n');
 return {total:plan.total,status,text,pageLabel:pages>1?'第 '+(page+1)+' / '+pages+' 頁':''};
}
