const form=document.querySelector('#hand');
const status=document.querySelector('#status');
const list=document.querySelector('#records');
const demo=new URLSearchParams(location.search).get('demo')==='1';
const trial=new URLSearchParams(location.search).get('trial')==='1';
const key=demo?'epc-hand-history-demo-v1':'epc-hand-history-v1';
let activeId=null;
if(demo||trial)document.querySelector('#back').href='./?'+(demo?'demo=1':'trial=1');

const cardNames=['hero1','hero2','flop1','flop2','flop3','turn','river'];
const cards=[...'AKQJT98765432'].flatMap(rank=>[...'♠♥♦♣'].map(suit=>rank+suit));
function picker(name,label,required=false){
 return '<label>'+label+'<select name="'+name+'" '+(required?'required':'')+'><option value="">選牌</option>'+cards.map(card=>'<option>'+card+'</option>').join('')+'</select></label>';
}
document.querySelector('#hole').innerHTML=picker('hero1','手牌 1',true)+picker('hero2','手牌 2',true);
for(const [id,label,names] of [['pre','翻前',[]],['flop','翻牌',['flop1','flop2','flop3']],['turn','轉牌',['turn']],['river','河牌',['river']]]){
 document.querySelector('#streets').insertAdjacentHTML('beforeend','<fieldset><legend>'+label+'</legend><div class="hand-grid">'+names.map((name,i)=>picker(name,'公牌 '+(i+1))).join('')+'</div><label>我的動作<textarea maxlength="2000" name="'+id+'Hero" placeholder="照順序填寫動作與下注額"></textarea></label><label>對手的動作<textarea maxlength="2000" name="'+id+'Villain" placeholder="可填位置、動作與下注額"></textarea></label></fieldset>');
}
function scan(){
 const hand=Object.fromEntries(new FormData(form));
 const used=cardNames.map(name=>hand[name]).filter(Boolean);
 if(new Set(used).size!==used.length)throw Error('同一張牌只能選一次。');
 const flop=[hand.flop1,hand.flop2,hand.flop3].filter(Boolean).length;
 if(flop>0&&flop<3||hand.turn&&flop!==3||hand.river&&!hand.turn)throw Error('公牌須依序填完翻牌、轉牌、河牌。');
 return hand;
}
function load(){
 const value=JSON.parse(localStorage.getItem(key)||'[]');
 return Array.isArray(value)?value:[];
}
function renderList(){
 list.replaceChildren();
 for(const record of load()){
  const item=document.createElement('li');
  item.className='card';
  const label=document.createElement('span');
  label.textContent=record.hand.title||record.hand.hero1+' '+record.hand.hero2+'・'+record.hand.position;
  const open=document.createElement('button');
  open.textContent='開啟';
  open.onclick=()=>{
   activeId=record.id;
   form.reset();
   for(const [name,value] of Object.entries(record.hand)){
    const input=form.elements.namedItem(name);
    if(input)input.value=value;
   }
   status.textContent='已載入手牌。';
   window.scrollTo(0,0);
  };
  item.append(label,open);
  list.append(item);
 }
 if(!list.children.length){
  const item=document.createElement('li');
  item.textContent='目前沒有已儲存手牌。';
  list.append(item);
 }
}
form.onsubmit=event=>{
 event.preventDefault();
 try{
  const hand=scan();
  const id=activeId||crypto.randomUUID();
  localStorage.setItem(key,JSON.stringify([{id,hand},...load().filter(record=>record.id!==id)]));
  activeId=id;
  status.textContent='已儲存手牌。';
  renderList();
 }catch(error){status.textContent=error.message;}
};
document.querySelector('#clear').onclick=()=>{
 activeId=null;
 form.reset();
 status.textContent='';
 window.scrollTo(0,0);
};
document.querySelector('#review').onclick=()=>{
 if(!form.reportValidity())return;
 try{
  const hand=scan();
  const depth=Math.min(Number(hand.stack),Number(hand.opponentStack||hand.stack))/Number(hand.blind);
  const lines=[(hand.opponentStack?'有效籌碼 ':'我的起始籌碼 ')+depth.toFixed(1)+' BB'];
  if(hand.pot&&hand.call){
   const equity=100*Number(hand.call)/(Number(hand.pot)+Number(hand.call));
   lines.push(hand.decision+'：依目前底池賠率，跟注所需勝率約 '+equity.toFixed(1)+'%。');
  }else lines.push('填入底池和跟注金額即可計算跟注所需勝率。');
  lines.push('此計算未納入對手範圍、後續下注、多人底池或 ICM。AI／GTO 分析尚未啟用。');
  status.textContent=lines.join('\n');
 }catch(error){status.textContent=error.message;}
};
try{renderList()}catch(error){status.textContent='無法讀取瀏覽器中的手牌。'+error.message;}
