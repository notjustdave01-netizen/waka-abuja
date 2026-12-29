import {accounts, initAccounts} from './accounts.js';

const places=['Wuse Market','Garki Area 1','Berger Junction','Jabi','Utako','Gwarinpa','Maitama','Central Area','Kubwa','Lugbe'];const modes=[['bus','🚌','Bus'],['taxi','🚕','Shuttle'],['keke','🛺','Keke']];const rideHailing=['ride_hailing','🚘','Car-hailing service'];const allModes=[...modes,rideHailing];function journeyModes() {
  const isLugbeToAreaOne = origin.value === 'Lugbe' && destination.value === 'Garki Area 1';
  return isLugbeToAreaOne ? allModes : modes;
}
function syncModes() {
  drawFilters();
}
const origin=document.getElementById('origin'),destination=document.getElementById('destination'),filters=document.getElementById('filters'),routes=document.getElementById('routes');let selected=new Set(allModes.map(m=>m[0]));let saved=[];try{saved=JSON.parse(localStorage.getItem('waka-saved')||'[]');if(!Array.isArray(saved))saved=[];saved=saved.filter(s=>s&&typeof s.key==='string'&&places.includes(s.start)&&places.includes(s.end)&&allModes.some(m=>m[0]===s.id))}catch{saved=[]}let current=[];let tripBusy=false;let cloudReady=true;let tripEpoch=0;const escapeHtml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));for(const p of places){origin.add(new Option(p,p));destination.add(new Option(p,p))}destination.value='Garki Area 1';document.getElementById('year').textContent=new Date().getFullYear();function drawFilters(){filters.innerHTML=journeyModes().map(([id,icon,name])=>`<button class="filter ${selected.has(id)?'active':''}" data-mode="${id}" aria-pressed="${selected.has(id)}">${icon} ${name}</button>`).join('');filters.querySelectorAll('button').forEach(b=>b.onclick=()=>{selected.has(b.dataset.mode)?selected.delete(b.dataset.mode):selected.add(b.dataset.mode);drawFilters();render()})}function hash(a,b){let n=0;for(const c of a+'|'+b)n=(n*31+c.charCodeAt(0))>>>0;return n}function makeRoutes(){if(origin.value===destination.value)return [];const h=hash(origin.value,destination.value);const base=2+(h%13);return journeyModes().filter(m=>selected.has(m[0])).map(([id,emoji,name],i)=>{const mult={bus:1,taxi:1.7,keke:1.45,ride_hailing:3.5}[id];const fare=Math.round((180+base*68)*mult/50)*50;const mins=Math.round(base*3.5+({bus:15,taxi:9,keke:12,ride_hailing:9}[id])+(h%9));const transfer=id==='bus'&&base>8;const start=origin.value,end=destination.value;const steps=id==='ride_hailing'?[`Open your preferred car-hailing app and set pickup in ${start} and destination to ${end}.`,`Check the live fare and pickup point in that app before booking. Waka does not book rides.`,`Match the driver and number plate to your booking before boarding.`,`Follow the trip in your booking app until arrival.`]:[`Head to a recognised ${name.toLowerCase()} pickup point near ${start}.`,`Confirm that the vehicle is going towards ${end} and agree on the fare before boarding.`,...(transfer?[`Ask the conductor where to change for ${end}; a transfer may be needed.`]:[]),`Get off at a suitable stop near ${end} and complete the final short walk.`];return{id,emoji,name,fare,mins,steps,start,end,transfer}})}function money(n){return '₦'+n.toLocaleString('en-NG')}function render(){current=makeRoutes();const total=current.length;const budget=Number(document.getElementById("fare-budget").value);if(budget)current=current.filter(r=>r.fare<=budget);document.getElementById("result-count").textContent=`${current.length} of ${total} sample options${budget?" within your budget":""} · illustrative fares; car-hailing is per vehicle`;document.getElementById('results-title').textContent='Your moves, sorted. ✨';document.getElementById('results-sub').textContent=`${origin.value} → ${destination.value} · illustrative estimates`;if(origin.value===destination.value){routes.innerHTML='<div class="empty">You are already there! Choose two different locations.</div>';return}if(!current.length){routes.innerHTML=total?'<div class="empty">No sample options fit this budget. Choose a higher limit or Any budget.</div>':'<div class="empty">Pick at least one transport option to see your moves.</div>';return}const cheapest=Math.min(...current.map(r=>r.fare)),fastest=Math.min(...current.map(r=>r.mins));current.sort(document.getElementById("sort-order").value==="time"?(a,b)=>a.mins-b.mins||a.fare-b.fare:(a,b)=>a.fare-b.fare||a.mins-b.mins);routes.innerHTML=current.map((r,i)=>{const key=[r.start,r.end,r.id].join('|');const isSaved=saved.some(s=>s.key===key);return `<article class="route ${i===0?'featured':''}"><div class="route-top"><span class="route-label">${r.emoji} ${r.name}</span>${r.fare===cheapest?'<span class="ribbon">💸 POCKET FRIENDLY</span>':r.mins===fastest?'<span class="ribbon">⚡ SHARP SHARP</span>':'<span class="ribbon">👌 ANOTHER MOVE</span>'}</div><h3>${escapeHtml(r.start)} <span style="color:#8fa89a">→</span> ${escapeHtml(r.end)}</h3><div><div class="price">${money(r.fare)}</div><div class="meta">Approx. ${r.mins} min · ${r.transfer?'Possible transfer':'Direct-style journey'} · Sample estimate${r.id==='ride_hailing'?' per vehicle':' per person'}</div></div><div class="route-actions"><button class="secondary" data-preview="${r.id}" aria-expanded="false">See steps ↓</button><button class="save" data-save="${r.id}">${isSaved?'★ Saved':'☆ Save'}</button></div><div class="steps hidden" id="steps-${r.id}"><strong>Your journey, step by step</strong><ol>${r.steps.map(s=>`<li>${escapeHtml(s)}</li>`).join('')}</ol><small>Illustrative guidance, not verified stop-by-stop directions.</small></div></article>`}).join('');routes.querySelectorAll('[data-preview]').forEach(b=>b.onclick=()=>{const panel=document.getElementById('steps-'+b.dataset.preview);panel.classList.toggle('hidden');b.setAttribute('aria-expanded',String(!panel.classList.contains('hidden')));b.textContent=panel.classList.contains('hidden')?'See steps ↓':'Hide steps ↑'});routes.querySelectorAll('[data-save]').forEach(b=>{b.disabled=tripBusy||!cloudReady;b.onclick=()=>void changeTrip(current.find(x=>x.id===b.dataset.save))})}function renderSaved(){
const el=document.getElementById('saved');
if(!saved.length){el.textContent=cloudReady?'No saved journeys yet. Tap ☆ Save on a route.':'Account trips are not loaded yet.';return}
el.innerHTML=saved.map((s,i)=>`<div class="saved-row"><span>${escapeHtml(s.start)} → ${escapeHtml(s.end)} <small>(${escapeHtml(allModes.find(m=>m[0]===s.id)?.[2]||s.id)})</small></span><div class="saved-actions"><button class="save" data-reopen="${i}">Plan again</button><button class="save" data-remove="${i}" aria-label="Remove saved journey" ${tripBusy?'disabled':''}>×</button></div></div>`).join('');
el.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>void changeTrip(saved[Number(b.dataset.remove)]));
el.querySelectorAll('[data-reopen]').forEach(b=>b.onclick=()=>{const s=saved[Number(b.dataset.reopen)];origin.value=s.start;destination.value=s.end;document.getElementById('fare-budget').value='0';selected=new Set([s.id]);drawFilters();render();routes.scrollIntoView({behavior:'smooth',block:'start'})});
}
document.getElementById('search').onclick=()=>{render();document.getElementById('routes').scrollIntoView({behavior:'smooth',block:'start'})};origin.onchange=()=>{syncModes();render()};destination.onchange=()=>{syncModes();render()};drawFilters();renderSaved();render();
document.getElementById('swap-trip').onclick=()=>{const start=origin.value;origin.value=destination.value;destination.value=start;syncModes();render()};
document.getElementById('sort-order').onchange=render;
document.getElementById('fare-budget').onchange=render;
void initAccounts();

function deviceTrips(){try{const rows=JSON.parse(localStorage.getItem('waka-saved')||'[]');return Array.isArray(rows)?rows.filter(s=>s&&places.includes(s.start)&&places.includes(s.end)&&allModes.some(m=>m[0]===s.id)).map(s=>({...s,key:[s.start,s.end,s.id].join('|')})):[]}catch{return []}}
function tripStatus(message){document.getElementById('trip-status').textContent=message}
async function refreshTrips(){
 const turn=++tripEpoch,owner=accounts.user?.id;
 saved=[];cloudReady=!owner;
 document.getElementById('saved-context').textContent=owner?'Saved privately to your account.':'Saved right here on this device.';
 document.getElementById('import-trips').classList.toggle('hidden',!owner||!deviceTrips().length);
 document.getElementById('retry-trips').classList.add('hidden');
 tripStatus(owner?'Loading account trips…':'');renderSaved();render();
 try{
  const rows=owner?await accounts.trips():deviceTrips();
  if(turn!==tripEpoch||accounts.user?.id!==owner||rows===null)return;
  saved=rows.filter(s=>places.includes(s.start)&&places.includes(s.end)&&allModes.some(m=>m[0]===s.id));cloudReady=true;tripStatus('');
 }catch(error){if(turn!==tripEpoch)return;tripStatus(error.message);document.getElementById('retry-trips').classList.remove('hidden')}
 renderSaved();render();
}
async function changeTrip(trip){
 if(!trip||tripBusy||!cloudReady)return;
 const owner=accounts.user?.id,turn=tripEpoch,key=[trip.start,trip.end,trip.id].join('|');
 const existing=saved.some(s=>s.key===key);tripBusy=true;render();renderSaved();
 try{
  if(owner){if(existing)await accounts.remove(trip);else await accounts.save(trip)}
  else{
   const next=existing?saved.filter(s=>s.key!==key):[...saved,{key,start:trip.start,end:trip.end,id:trip.id,name:trip.name||allModes.find(m=>m[0]===trip.id)?.[2]}];
   localStorage.setItem('waka-saved',JSON.stringify(next));saved=next;
  }
  if(turn!==tripEpoch||accounts.user?.id!==owner)return;
  if(owner)await refreshTrips();
  tripStatus(existing?'Trip removed.':owner?'Trip saved to your account.':'Trip saved on this device.');
 }catch(error){if(turn===tripEpoch)tripStatus(owner?error.message:'This browser could not save your trip. Check storage settings and try again.')}
 finally{tripBusy=false;renderSaved();render()}
}
window.addEventListener('waka-account-change',()=>void refreshTrips());
document.getElementById('retry-trips').onclick=()=>void refreshTrips();
document.getElementById('import-trips').onclick=async()=>{
 if(!accounts.user||tripBusy||!cloudReady)return;
 const owner=accounts.user.id;tripBusy=true;document.getElementById('import-trips').disabled=true;render();
 try{for(const trip of deviceTrips()){if(accounts.user?.id!==owner)return;await accounts.save(trip)}if(accounts.user?.id===owner){await refreshTrips();tripStatus('Device trips copied to your account. The device copy is unchanged.')}}
 catch{if(accounts.user?.id===owner)tripStatus('Some trips could not be copied. You can retry safely.');}
 finally{tripBusy=false;document.getElementById('import-trips').disabled=false;render();renderSaved()}
};
