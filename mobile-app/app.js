const KEY="lifeos-mobile-v1";
const STORAGE_RECOVERY_KEY=KEY+"-recovery";
function storageGet(key){try{return localStorage.getItem(key)}catch(error){console.warn("INES-OS: lecture du stockage impossible",key,error);return null}}
let data,storageRecoveryRaw=null,storageRecoveryNotice="",storageWriteBlocked=false;
try{
 storageRecoveryRaw=localStorage.getItem(KEY);
 data=storageRecoveryRaw===null?null:JSON.parse(storageRecoveryRaw);
 if(storageRecoveryRaw===null)data={tasks:[],goals:[],notes:[],health:[]};
 if(!data||typeof data!=="object"||Array.isArray(data)||!Array.isArray(data.tasks)||!Array.isArray(data.goals)||!Array.isArray(data.notes))throw new Error("Structure locale invalide");
}catch(error){
 data={tasks:[],goals:[],notes:[],health:[]};
 if(storageRecoveryRaw!==null){
  try{localStorage.setItem(STORAGE_RECOVERY_KEY,storageRecoveryRaw);storageRecoveryNotice="Les données locales étaient illisibles. Une copie brute de récupération a été conservée. Exporte-la avant toute réinitialisation."}
  catch(recoveryError){storageWriteBlocked=true;storageRecoveryNotice="Les données locales sont illisibles et la copie de récupération n’a pas pu être enregistrée. Aucune nouvelle écriture ne sera autorisée afin de préserver les données brutes."}
 }else{storageWriteBlocked=true;storageRecoveryNotice="Le stockage local est inaccessible. Vérifie les réglages du navigateur avant de continuer."}
}
let startupMigrationChanged=false;
if(normalizeJournalData(data))startupMigrationChanged=true;
if(!Array.isArray(data.health)){data.health=[];startupMigrationChanged=true}
if(normalizeHealthData(data))startupMigrationChanged=true;
if(!Array.isArray(data.completedGoals)){data.completedGoals=[];startupMigrationChanged=true}
if(!Array.isArray(data.habits)){data.habits=[];startupMigrationChanged=true}
if(!Array.isArray(data.calendarEvents)){data.calendarEvents=[];startupMigrationChanged=true}
if(!Array.isArray(data.attributeHistory)){data.attributeHistory=[];startupMigrationChanged=true}
if(!data.attributeHistoryInitialized){data.tasks.filter(t=>t.done&&t.area).forEach(t=>data.attributeHistory.push({id:"legacy-task-"+t.id,domain:t.area,points:8+Math.max(1,Math.min(4,Number(t.difficulty)||2))*4+Math.max(1,Math.min(4,Number(t.importance)||2))*3,source:"task",date:t.completedAt||t.createdAt||Date.now()}));data.habits.forEach(h=>{if(h.area||h.domain)(h.logs||[]).forEach(day=>data.attributeHistory.push({id:"legacy-habit-"+h.id+"-"+day,domain:h.area||h.domain,points:2,source:"habit",date:day}))});[...data.goals,...data.completedGoals].forEach(g=>(g.steps||[]).filter(step=>step.done).forEach(step=>data.attributeHistory.push({id:"legacy-step-"+g.id+"-"+step.id,domain:g.area||"Personnel",points:5+Math.max(1,Math.min(5,Number(step.difficulty)||2))*2,source:"step",date:step.completedAt||g.completedAt||Date.now()})));data.attributeHistoryInitialized=true;startupMigrationChanged=true;}
if(!data.finance||typeof data.finance!=="object"||Array.isArray(data.finance)){data.finance={transactions:[],savings:[]};startupMigrationChanged=true}
if(!Array.isArray(data.finance.transactions)){data.finance.transactions=[];startupMigrationChanged=true}
if(!Array.isArray(data.finance.savings)){data.finance.savings=[];startupMigrationChanged=true}
if(!Array.isArray(data.finance.completedSavings)){data.finance.completedSavings=[];startupMigrationChanged=true}
if(normalizeFinanceData(data.finance))startupMigrationChanged=true;
if(!data.progression||typeof data.progression!=="object"||Array.isArray(data.progression)){data.progression={xp:0,cycleStart:parisCalendarDay()};startupMigrationChanged=true}
if(!Array.isArray(data.progression.events)){data.progression.events=[];startupMigrationChanged=true}
if(!Number.isFinite(data.progression.xp)){data.progression.xp=0;startupMigrationChanged=true}
let goalView="active";
let savingView="active";
let currentPage="home";
const $=id=>document.getElementById(id);

/* INES-OS procedural audio + haptics */
const SFX_KEY="ines-os-sfx-v1";
let sfxEnabled=storageGet(SFX_KEY)!=="off";
let audioContext=null;
let audioReady=false;
function initAudio(){
 if(audioContext)return audioContext;
 const AudioCtx=window.AudioContext||window.webkitAudioContext;
 if(!AudioCtx)return null;
 try{audioContext=new AudioCtx();}catch(error){audioContext=null}
 return audioContext;
}
function unlockAudio(){
 const ctx=initAudio();
 if(!ctx)return;
 if(ctx.state==="suspended")ctx.resume().then(()=>{audioReady=ctx.state==="running"}).catch(()=>{});
 else audioReady=ctx.state==="running";
}
document.addEventListener("pointerdown",unlockAudio,{once:true,capture:true});
document.addEventListener("keydown",unlockAudio,{once:true,capture:true});
function triggerHaptic(){
 if(!sfxEnabled)return;
 try{if(typeof navigator.vibrate==="function")navigator.vibrate(15)}catch(error){}
}
function tone(ctx,frequency,start,duration,waveform,volume){
 const osc=ctx.createOscillator(),gain=ctx.createGain();
 osc.type=waveform;osc.frequency.setValueAtTime(frequency,start);
 gain.gain.setValueAtTime(.0001,start);
 gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),start+.012);
 gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
 osc.connect(gain);gain.connect(ctx.destination);
 osc.start(start);osc.stop(start+duration+.025);
}
function playSFX(type){
 if(!sfxEnabled)return;
 triggerHaptic();
 const ctx=audioContext;
 if(!ctx||ctx.state!=="running"||!audioReady)return;
 const now=ctx.currentTime;
 if(type==="nav"){
  tone(ctx,145,now,.075,"sine",.045);
 }else if(type==="gain"){
  tone(ctx,660,now,.105,"sine",.055);
  tone(ctx,990,now+.105,.14,"sine",.05);
 }else if(type==="level"){
  tone(ctx,523.25,now,.42,"sine",.045);
  tone(ctx,659.25,now+.015,.42,"sine",.042);
  tone(ctx,783.99,now+.03,.48,"sine",.04);
  tone(ctx,1046.5,now+.07,.55,"triangle",.025);
 }
}
function syncSFXButton(){
 const button=$("sfxToggle");
 if(!button)return;
 button.textContent=sfxEnabled?"SFX ON":"SFX OFF";
 button.setAttribute("aria-pressed",String(sfxEnabled));
 button.setAttribute("aria-label",sfxEnabled?"Désactiver les effets sonores":"Activer les effets sonores");
}
$("sfxToggle").onclick=()=>{
 sfxEnabled=!sfxEnabled;
 try{localStorage.setItem(SFX_KEY,sfxEnabled?"on":"off")}catch(error){console.warn("INES-OS: préférence sonore non enregistrée",error)}
 if(sfxEnabled)unlockAudio();
 syncSFXButton();
};
syncSFXButton();


let telegramSyncTimer=null,telegramSyncBusy=false;
const TELEGRAM_ACCOUNT_KEY="ines-os-telegram-account-v1";
const TELEGRAM_SYNC_REVISIONS_KEY=KEY+"-telegram-sync-revisions-v1";
function telegramItems(){
 const today=parisCalendarDay();
 const tasks=data.tasks.map(t=>({id:String(t.id),type:"task",status:t.abandonedAt?"CANCELLED":t.done?"DONE":"PENDING",scheduledAt:t.deadline||null,payload:{text:t.text,area:t.area||"Personnel",priority:t.priority||"normal",difficulty:t.difficulty||2,importance:t.importance||2,minutes:t.minutes||30,deadline:t.deadline||null,completedAt:t.completedAt||null,abandonedAt:t.abandonedAt||null}}));
 const habits=data.habits.map(h=>{const id="habit-"+String(h.id)+"-"+today;return {id,type:"habit",status:Array.isArray(h.logs)&&h.logs.includes(today)?"DONE":"PENDING",scheduledAt:h.time?today+"T"+h.time+":00":today+"T09:00:00",payload:{name:h.name,area:h.area||h.domain||"Personnel",time:h.time||null,day:today}}});
 return tasks.concat(habits);
}
function telegramStableJSON(value){
 if(Array.isArray(value))return "["+value.map(telegramStableJSON).join(",")+"]";
 if(value&&typeof value==="object")return "{"+Object.keys(value).sort().map(key=>JSON.stringify(key)+":"+telegramStableJSON(value[key])).join(",")+"}";
 return JSON.stringify(value);
}
function applyTelegramItems(items){
 let changed=false;
 for(const item of items||[]){
  if(!item||!item.id||(item.status==="CANCELLED"&&item.type!=="task"))continue;
  if(item.type==="task"){
   const task=data.tasks.find(entry=>String(entry.id)===String(item.id));
   if(!task)continue;
   const done=item.status==="DONE";
   if(Boolean(task.done)!==done){task.done=done;changed=true}
   if(done&&item.payload?.completedAt&&task.completedAt!==item.payload.completedAt){task.completedAt=item.payload.completedAt;changed=true}
   if(!done&&task.completedAt){task.completedAt=null;changed=true}
   const hasAbandonment=Object.prototype.hasOwnProperty.call(item.payload||{},"abandonedAt");
   const remoteAbandonedAt=item.payload?.abandonedAt;
   if(item.status==="CANCELLED"||remoteAbandonedAt){
    const abandonedAt=Number(remoteAbandonedAt)||Date.parse(item.updatedAt)||1;
    if(Number(task.abandonedAt)!==abandonedAt){task.abandonedAt=abandonedAt;changed=true}
   }else if(hasAbandonment&&task.abandonedAt){
    delete task.abandonedAt;changed=true;
   }
  }else if(item.type==="habit"){
   const day=String(item.payload?.day||"");
   if(!/^\d{4}-\d{2}-\d{2}$/.test(day))continue;
   const habit=data.habits.find(entry=>String(item.id)==="habit-"+String(entry.id)+"-"+day);
   if(!habit)continue;
   if(!Array.isArray(habit.logs))habit.logs=[];
   const has=habit.logs.includes(day),done=item.status==="DONE";
   if(done&&!has){habit.logs.push(day);changed=true}
   if(!done&&has){habit.logs=habit.logs.filter(value=>value!==day);changed=true}
  }
 }
 if(changed){
  try{localStorage.setItem(KEY,JSON.stringify(data))}catch(error){throw new Error("Écriture locale impossible pendant la réconciliation : "+error.message)}
  markLocalMutation();
  render();
 }
 return changed;
}
async function telegramSync(){
 const account=storageGet(TELEGRAM_ACCOUNT_KEY);
 if(!account||telegramSyncBusy||!navigator.onLine)return;
 telegramSyncBusy=true;
 try{
  const base="https://ines-os-api.6hh7gb2bdv.workers.dev/api/sync";
  const headers={"content-type":"application/json","x-ines-account":account};
  const read=await fetch(base,{method:"GET",headers,cache:"no-store"});
  if(!read.ok)throw new Error("Lecture de synchronisation impossible ("+read.status+")");
  const first=await read.json();
  if(!first.ok||!Array.isArray(first.items))throw new Error(first.error||"Réponse de synchronisation invalide");
  const revisions=(()=>{try{const value=JSON.parse(storageGet(TELEGRAM_SYNC_REVISIONS_KEY)||"{}");return value&&typeof value==="object"&&!Array.isArray(value)?value:{}}catch(_){return {}}})();
  const remoteById=new Map(first.items.map(item=>[String(item.id),item]));
  const outgoing=[],remoteToApply=[],conflicted=[];
  for(const local of telegramItems()){
   const remote=remoteById.get(String(local.id));
   if(!remote){outgoing.push({...local,baseRevision:0});continue}
   const known=Object.prototype.hasOwnProperty.call(revisions,local.id)?Number(revisions[local.id]):null;
   if(known===null){
    const localComparable={id:local.id,type:local.type,status:local.status,scheduledAt:local.scheduledAt||null,payload:local.payload};
    const remoteComparable={id:remote.id,type:remote.type,status:remote.status,scheduledAt:remote.scheduledAt||null,payload:remote.payload};
    if(telegramStableJSON(localComparable)!==telegramStableJSON(remoteComparable))conflicted.push(remote);
    remoteToApply.push(remote);
    continue;
   }
   if(known!==Number(remote.revision)){
    const localComparable={id:local.id,type:local.type,status:local.status,scheduledAt:local.scheduledAt||null,payload:local.payload};
    const remoteComparable={id:remote.id,type:remote.type,status:remote.status,scheduledAt:remote.scheduledAt||null,payload:remote.payload};
    if(telegramStableJSON(localComparable)!==telegramStableJSON(remoteComparable)){
     conflicted.push(remote);
     remoteToApply.push(remote);
    }
    continue;
   }
   const same=local.type===remote.type&&local.status===remote.status&&(local.scheduledAt||null)===(remote.scheduledAt||null)&&telegramStableJSON(local.payload)===telegramStableJSON(remote.payload);
   if(!same)outgoing.push({...local,baseRevision:Number(remote.revision)});
  }
  if(conflicted.length)preserveCloudConflict(data,localUpdatedAt,conflicted.map(item=>item.updatedAt).filter(Boolean).sort().at(-1)||"");
  if(remoteToApply.length)applyTelegramItems(remoteToApply);
  if(outgoing.length){
   const write=await fetch(base,{method:"POST",headers,body:JSON.stringify({items:outgoing})});
   const result=await write.json().catch(()=>({}));
   if(!write.ok&&write.status!==409)throw new Error(result.error||"Écriture de synchronisation impossible ("+write.status+")");
   if(write.status===409){
    if(Array.isArray(result.items)){
     const localPending=outgoing.filter(local=>result.conflicts?.some(conflict=>String(conflict.id)===String(local.id)));
     if(localPending.length)preserveCloudConflict(data,localUpdatedAt,result.items.map(item=>item.updatedAt).filter(Boolean).sort().at(-1)||"");
     applyTelegramItems(result.items);
    }else throw new Error(result.error||"Conflit de synchronisation sans état de récupération");
   }else if(!result.ok)throw new Error(result.error||"Erreur de synchronisation");
  }
  const latestResponse=await fetch(base,{method:"GET",headers,cache:"no-store"});
  if(!latestResponse.ok)throw new Error("Vérification finale de synchronisation impossible");
  const latest=await latestResponse.json();
  if(!latest.ok||!Array.isArray(latest.items))throw new Error(latest.error||"État distant invalide");
  const nextRevisions={};
  for(const item of latest.items)nextRevisions[String(item.id)]=Number(item.revision)||0;
  localStorage.setItem(TELEGRAM_SYNC_REVISIONS_KEY,JSON.stringify(nextRevisions));
  const localIds=new Set(telegramItems().map(item=>String(item.id)));
  const newerRemote=latest.items.filter(item=>localIds.has(String(item.id))&&Number(revisions[item.id]||0)!==Number(item.revision));
  if(newerRemote.length)applyTelegramItems(newerRemote);
 }catch(error){console.warn("INES-OS bidirectional sync:",error.message)}
 finally{telegramSyncBusy=false}
}

/* Compte utilisateur et synchronisation cloud local-first */
const ACCOUNT_API_BASE="https://ines-os-api.6hh7gb2bdv.workers.dev";
const ACCOUNT_TOKEN_KEY="ines-os-user-token-v1";
const ACCOUNT_USERNAME_KEY="ines-os-user-username-v1";
const LOCAL_UPDATED_AT_KEY="ines-os-local-updated-at-v1";
const CLOUD_REVISION_KEY=KEY+"-cloud-revision-v1";
let cloudRevisionAt=storageGet(CLOUD_REVISION_KEY)||storageGet(LOCAL_UPDATED_AT_KEY)||new Date().toISOString();
const hasLocalRecords=[data.tasks,data.goals,data.completedGoals,data.habits,data.calendarEvents,data.notes,data.health,data.healthGoals,data.healthTrackers,data.attributeHistory].some(value=>Array.isArray(value)&&value.length>0)||Object.keys(data.healthRoutineLogs||{}).length>0||Number(data.progression?.xp)>0||(data.progression?.events||[]).length>0||(Number.isFinite(Number(data.healthRoutines?.sleep?.targetHours))&&Number(data.healthRoutines.sleep.targetHours)!==8)||Object.values(data.healthRoutines?.food||{}).some(value=>Number(value)>0);
let localUpdatedAt=storageGet(LOCAL_UPDATED_AT_KEY)||(hasLocalRecords?"1970-01-01T00:00:00.000Z":new Date().toISOString());
let localMutationVersion=0;
if(!Number.isFinite(Date.parse(localUpdatedAt)))localUpdatedAt=new Date().toISOString();
try{localStorage.setItem(LOCAL_UPDATED_AT_KEY,localUpdatedAt)}catch(error){console.warn("INES-OS: horodatage local non persistant",error)}
let cloudSyncTimer=null,cloudSyncBusy=false,cloudSyncQueued=false,accountMode="register";
let cloudStatusLabel="Hors ligne";

function accountToken(){return storageGet(ACCOUNT_TOKEN_KEY)||""}
function accountUsername(){return storageGet(ACCOUNT_USERNAME_KEY)||""}
function accountSetStatus(value){
 cloudStatusLabel=value;
 const status=$("accountCloudStatus");
 if(status)status.textContent=value;
}
function accountSetMessage(value){
 const message=$("accountAuthMessage");
 if(message)message.textContent=value||"";
}
function accountSwitchMode(mode){
 accountMode=mode==="login"?"login":"register";
 $("accountCreateMode")?.classList.toggle("active",accountMode==="register");
 $("accountLoginMode")?.classList.toggle("active",accountMode==="login");
 const submit=$("accountSubmit");
 if(submit)submit.textContent=accountMode==="register"?"Créer mon compte":"Se connecter";
 const password=$("accountPassword");
 if(password)password.autocomplete=accountMode==="register"?"new-password":"current-password";
 accountSetMessage("");
}
function accountRender(){
 const connected=!!accountToken();
 const signedOut=$("accountSignedOut"),signedIn=$("accountSignedIn");
 if(signedOut)signedOut.hidden=connected;
 if(signedIn)signedIn.hidden=!connected;
 if(connected){
  const name=$("accountActiveUsername");
  if(name)name.textContent=accountUsername();
  accountSetStatus(cloudStatusLabel);
 }else{
  $("accountCreateMode")?.classList.toggle("active",accountMode==="register");
  $("accountLoginMode")?.classList.toggle("active",accountMode==="login");
  const submit=$("accountSubmit");
  if(submit)submit.textContent=accountMode==="register"?"Créer mon compte":"Se connecter";
  const password=$("accountPassword");
  if(password)password.autocomplete=accountMode==="register"?"new-password":"current-password";
 }
}
async function accountRequest(path,options={}){
 const {auth,...requestOptions}=options;
 const headers={...(requestOptions.headers||{})};
 if(requestOptions.body&&!headers["content-type"])headers["content-type"]="application/json";
 if(auth!==false&&accountToken())headers.authorization="Bearer "+accountToken();
 const response=await fetch(ACCOUNT_API_BASE+path,{...requestOptions,headers});
 let result={};
 try{result=await response.json()}catch(_){}
 return {response,result};
}
function cloudStateHasData(value){
 if(!value||typeof value!=="object"||Array.isArray(value))return false;
 const arrays=["tasks","goals","completedGoals","habits","calendarEvents","notes","health","healthGoals","healthTrackers","attributeHistory"];
 if(arrays.some(key=>Array.isArray(value[key])&&value[key].length>0))return true;
 if(Object.keys(value.healthRoutineLogs||{}).length>0)return true;
 const sleepTarget=Number(value.healthRoutines?.sleep?.targetHours);
 if(Number.isFinite(sleepTarget)&&sleepTarget!==8)return true;
 if(Object.values(value.healthRoutines?.food||{}).some(target=>Number(target)>0))return true;
 const finance=value.finance||{};
 if(["transactions","savings","completedSavings"].some(key=>Array.isArray(finance[key])&&finance[key].length>0))return true;
 return Number(value.progression?.xp)>0||(value.progression?.events||[]).length>0;
}
const CLOUD_CONFLICT_KEY=KEY+"-cloud-conflict";
function preserveCloudConflict(localData,localTime,remoteTime){
 const conflict={kind:"INES-OS-cloud-conflict",capturedAt:new Date().toISOString(),localUpdatedAt:localTime,remoteUpdatedAt:remoteTime,data:JSON.parse(JSON.stringify(localData))};
 localStorage.setItem(CLOUD_CONFLICT_KEY,JSON.stringify(conflict));
 const button=$("exportCloudConflict");if(button)button.hidden=false;
 return conflict;
}
function exportCloudConflict(){
 const raw=storageGet(CLOUD_CONFLICT_KEY);
 if(!raw){accountSetMessage("Aucune copie locale en conflit disponible.");return}
 try{
  const conflict=JSON.parse(raw);
  const backup={app:"INES-OS",schemaVersion:1,exportedAt:new Date().toISOString(),data:conflict.data,conflict:{localUpdatedAt:conflict.localUpdatedAt,remoteUpdatedAt:conflict.remoteUpdatedAt}};
  const blob=new Blob([JSON.stringify(backup,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download="ines-os-cloud-conflict-backup.json";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }catch(error){accountSetMessage("Export de la copie en conflit impossible : "+error.message)}
}
function normalizeCloudState(value){
 const state=value&&typeof value==="object"&&!Array.isArray(value)?value:{};
 if(!Array.isArray(state.tasks))state.tasks=[];
 if(!Array.isArray(state.goals))state.goals=[];
 if(!Array.isArray(state.completedGoals))state.completedGoals=[];
 if(!Array.isArray(state.habits))state.habits=[];
 if(!Array.isArray(state.calendarEvents))state.calendarEvents=[];
 if(!Array.isArray(state.notes))state.notes=[];
 if(!Array.isArray(state.health))state.health=[];
 if(!Array.isArray(state.healthGoals))state.healthGoals=[];
 if(!Array.isArray(state.healthTrackers))state.healthTrackers=[];
 normalizeHealthData(state);
 normalizeJournalData(state);
 if(!state.healthRoutines||typeof state.healthRoutines!=="object")state.healthRoutines={};
 if(!state.healthRoutineLogs||typeof state.healthRoutineLogs!=="object"||Array.isArray(state.healthRoutineLogs))state.healthRoutineLogs={};
 if(!Array.isArray(state.attributeHistory))state.attributeHistory=[];
 if(!state.finance||typeof state.finance!=="object")state.finance={transactions:[],savings:[],completedSavings:[]};
 if(!Array.isArray(state.finance.transactions))state.finance.transactions=[];
 if(!Array.isArray(state.finance.savings))state.finance.savings=[];
 if(!Array.isArray(state.finance.completedSavings))state.finance.completedSavings=[];
 normalizeFinanceData(state.finance);
 if(!state.progression||typeof state.progression!=="object")state.progression={xp:0,cycleStart:parisCalendarDay(),events:[]};
 if(!Number.isFinite(state.progression.xp))state.progression.xp=0;
 if(!Array.isArray(state.progression.events))state.progression.events=[];
 return state;
}
async function applyCloudSnapshot(cloudData,updatedAt,expectedMutationVersion=localMutationVersion){
 const nextData=normalizeCloudState(cloudData),snapshotTime=localUpdatedAt,localSnapshot=JSON.parse(JSON.stringify(data));
 if(hasLocalMutatedSince(expectedMutationVersion))throw new Error("Des modifications locales sont intervenues pendant la récupération cloud. La version locale est conservée.");
 if(JSON.stringify(localSnapshot)!==JSON.stringify(nextData)){
  await createLocalRestorePoint("avant remplacement par version cloud",localSnapshot);
  if(hasLocalMutatedSince(expectedMutationVersion)||localUpdatedAt!==snapshotTime||JSON.stringify(data)!==JSON.stringify(localSnapshot))throw new Error("Les données locales ont changé pendant la sauvegarde de sécurité. Le remplacement cloud a été interrompu.");
 }
 if(hasLocalMutatedSince(expectedMutationVersion))throw new Error("Une modification locale est arrivée avant le remplacement cloud. La version locale est conservée.");
 localStorage.setItem(KEY,JSON.stringify(nextData));
 data=nextData;
 localUpdatedAt=Number.isFinite(Date.parse(updatedAt))?new Date(updatedAt).toISOString():new Date().toISOString();
 try{localStorage.setItem(LOCAL_UPDATED_AT_KEY,localUpdatedAt);localStorage.setItem(CLOUD_REVISION_KEY,cloudRevisionAt=localUpdatedAt)}catch(error){console.warn("INES-OS: horodatage cloud non persistant",error)}
 render();
}
function hasLocalMutatedSince(version){return localMutationVersion!==version}
function markLocalMutation(){
 localMutationVersion++;
 const previous=Date.parse(localUpdatedAt)||0;
 localUpdatedAt=new Date(Math.max(Date.now(),previous+1)).toISOString();
 try{localStorage.setItem(LOCAL_UPDATED_AT_KEY,localUpdatedAt)}catch(error){console.warn("INES-OS: horodatage non persistant; synchronisation différée",error)}
 scheduleCloudSync(1500);
}
function scheduleCloudSync(delay=1500){
 if(!accountToken())return;
 clearTimeout(cloudSyncTimer);
 cloudSyncTimer=setTimeout(()=>{pushLocalCloudState()},delay);
}
async function pushLocalCloudState(){
 if(!accountToken())return;
 if(!navigator.onLine){accountSetStatus("Hors ligne");return}
 if(cloudSyncBusy){cloudSyncQueued=true;return}
 cloudSyncBusy=true;
 const snapshotTime=localUpdatedAt;
 let snapshot;
 try{snapshot=JSON.parse(JSON.stringify(data))}catch(_){cloudSyncBusy=false;return}
 accountSetStatus("Synchronisation...");
 try{
  const {response,result}=await accountRequest("/api/account/sync",{
   method:"PUT",
   body:JSON.stringify({data:snapshot,updatedAt:snapshotTime,baseUpdatedAt:cloudRevisionAt})
  });
  if(response.status===409&&result.conflict){
   if(result.updatedAt){cloudRevisionAt=result.updatedAt;try{localStorage.setItem(CLOUD_REVISION_KEY,cloudRevisionAt)}catch(error){console.warn("INES-OS: révision cloud non persistante",error)}}
   if(localUpdatedAt===snapshotTime){
    preserveCloudConflict(snapshot,snapshotTime,result.updatedAt);
    await applyCloudSnapshot(result.data,result.updatedAt);
    accountSetStatus("Conflit résolu côté cloud. Une copie locale est exportable.");
   }else{
    cloudSyncQueued=true;
    accountSetStatus("Synchronisation...");
   }
  }else if(!response.ok||!result.ok){
   throw new Error(result.error||"Synchronisation impossible");
  }else{
   if(result.updatedAt){
    cloudRevisionAt=result.updatedAt;
    try{localStorage.setItem(CLOUD_REVISION_KEY,cloudRevisionAt)}catch(error){console.warn("INES-OS: révision cloud non persistante",error)}
    if(localUpdatedAt===snapshotTime){
     localUpdatedAt=result.updatedAt;
     try{localStorage.setItem(LOCAL_UPDATED_AT_KEY,localUpdatedAt)}catch(error){console.warn("INES-OS: accusé de synchronisation non persistant",error)}
    }
   }
   accountSetStatus("Synchronisé");
   if(localUpdatedAt!==snapshotTime)cloudSyncQueued=true;
  }
 }catch(error){
  accountSetStatus(navigator.onLine?(error.message||"Synchronisation impossible"):"Hors ligne");
 }finally{
  cloudSyncBusy=false;
  if(cloudSyncQueued){cloudSyncQueued=false;scheduleCloudSync(250)}
 }
}
async function reconcileCloudSession(expectedMutationVersion=localMutationVersion){
 if(!accountToken())return;
 if(!navigator.onLine){accountSetStatus("Hors ligne");return}
 if(cloudSyncBusy){cloudSyncQueued=true;return}
 const mutationVersionAtStart=expectedMutationVersion;
 cloudSyncBusy=true;
 accountSetStatus("Synchronisation...");
 let shouldPush=false;
 try{
  const {response,result}=await accountRequest("/api/account/sync",{method:"GET"});
  if(response.status===401){
   localStorage.removeItem(ACCOUNT_TOKEN_KEY);
   localStorage.removeItem(ACCOUNT_USERNAME_KEY);
   cloudStatusLabel="Session expirée. Reconnecte-toi.";
   accountRender();
   accountSetMessage("Session expirée. Connecte-toi à nouveau.");
   return;
  }
  if(!response.ok||!result.ok)throw new Error(result.error||"Synchronisation impossible");
  const remoteTime=Date.parse(result.updatedAt)||0;
  const localTime=Date.parse(localUpdatedAt)||0;
  if(result.updatedAt){cloudRevisionAt=result.updatedAt;try{localStorage.setItem(CLOUD_REVISION_KEY,cloudRevisionAt)}catch(error){console.warn("INES-OS: révision cloud non persistante",error)}}
  if(hasLocalMutatedSince(mutationVersionAtStart)){
   shouldPush=true;
   accountSetStatus("Modifications locales conservées. Synchronisation...");
  }else{
  const localHasData=cloudStateHasData(data),remoteHasData=cloudStateHasData(result.data);
  if(remoteHasData&&!localHasData){
   await applyCloudSnapshot(result.data,result.updatedAt,mutationVersionAtStart);
   accountSetStatus("Données cloud restaurées.");
  }else if(localHasData&&!remoteHasData){
   shouldPush=true;
  }else if(remoteHasData&&localHasData&&remoteTime>localTime){
   preserveCloudConflict(data,localUpdatedAt,result.updatedAt);
   await applyCloudSnapshot(result.data,result.updatedAt,mutationVersionAtStart);
   accountSetStatus("Version cloud plus récente. Une copie locale est exportable.");
  }else if(!remoteHasData||localTime>remoteTime){
   shouldPush=true;
  }else{
   const localJSON=JSON.stringify(data),remoteJSON=JSON.stringify(normalizeCloudState(result.data));
   if(localJSON!==remoteJSON){
    preserveCloudConflict(data,localUpdatedAt,result.updatedAt);
    await applyCloudSnapshot(result.data,result.updatedAt,mutationVersionAtStart);
    accountSetStatus("Conflit à horodatage identique. Une copie locale est exportable.");
   }else accountSetStatus("Synchronisé");
  }
  }
 }catch(error){
  if(hasLocalMutatedSince(mutationVersionAtStart)){
   shouldPush=true;
   accountSetStatus("Modifications locales conservées. Synchronisation...");
  }else accountSetStatus(navigator.onLine?(error.message||"Synchronisation impossible"):"Hors ligne");
 }finally{
  cloudSyncBusy=false;
 }
 if(shouldPush)await pushLocalCloudState();
 if(cloudSyncQueued){cloudSyncQueued=false;scheduleCloudSync(250)}
}
async function sendCloudKeepalive(){
 const token=accountToken();
 if(!token||!navigator.onLine)return;
 clearTimeout(cloudSyncTimer);
 let body;
 try{body=JSON.stringify({token,data:JSON.parse(JSON.stringify(data)),updatedAt:localUpdatedAt,baseUpdatedAt:cloudRevisionAt})}catch(_){return}
 try{
  const bytes=new TextEncoder().encode(body).byteLength;
  if(bytes<=60000&&navigator.sendBeacon){
   const blob=new Blob([body],{type:"text/plain;charset=UTF-8"});
   if(navigator.sendBeacon(ACCOUNT_API_BASE+"/api/account/sync/beacon",blob))return;
  }
  fetch(ACCOUNT_API_BASE+"/api/account/sync",{
   method:"PUT",keepalive:true,
   headers:{"authorization":"Bearer "+token,"content-type":"application/json"},
   body:JSON.stringify({data:JSON.parse(JSON.stringify(data)),updatedAt:localUpdatedAt,baseUpdatedAt:cloudRevisionAt})
  }).catch(()=>{});
 }catch(_){}
}
function initAccountUI(){
 $("accountCreateMode").onclick=()=>accountSwitchMode("register");
 $("accountLoginMode").onclick=()=>accountSwitchMode("login");
 $("accountAuthForm").onsubmit=async event=>{
  event.preventDefault();
  const username=String($("accountUsername").value||"").normalize("NFKC").trim().replace(/\s+/gu," ").toLocaleLowerCase("fr-FR");
  const password=String($("accountPassword").value||"");
  if(Array.from(username).length<2){accountSetMessage("Pseudo trop court");return}
  if(accountMode==="register"&&Array.from(password).length<12){accountSetMessage("12 caractères minimum requis pour un nouveau compte");return}
  if(accountMode==="login"&&!password){accountSetMessage("Saisis ton mot de passe");return}
  const submit=$("accountSubmit");submit.disabled=true;
  const authMutationVersion=localMutationVersion;
  accountSetMessage("");accountSetStatus("Synchronisation...");
  try{
   const path=accountMode==="register"?"/api/account/register":"/api/account/login";
   const payload=accountMode==="register"?{username,password,data,updatedAt:localUpdatedAt}:{username,password};
   const {response,result}=await accountRequest(path,{method:"POST",auth:false,body:JSON.stringify(payload)});
   if(!response.ok||!result.ok)throw new Error(result.error||"Connexion impossible");
   localStorage.setItem(ACCOUNT_TOKEN_KEY,result.token);
   localStorage.setItem(ACCOUNT_USERNAME_KEY,result.username||username);
   if(result.updatedAt){cloudRevisionAt=result.updatedAt;localStorage.setItem(CLOUD_REVISION_KEY,cloudRevisionAt)}
   if(accountMode==="login"){
    if(result.updatedAt){cloudRevisionAt=result.updatedAt;localStorage.setItem(CLOUD_REVISION_KEY,cloudRevisionAt)}
    accountRender();
    await reconcileCloudSession(authMutationVersion);
   }else{
    if(hasLocalMutatedSince(authMutationVersion)){
     accountSetStatus("Modifications locales conservées. Synchronisation...");
     await pushLocalCloudState();
    }else{
     await applyCloudSnapshot(result.data,result.updatedAt||localUpdatedAt,authMutationVersion);
     accountSetStatus("Synchronisé");
    }
    accountRender();
   }
   $("accountPassword").value="";
   accountSetMessage("");
  }catch(error){
   accountSetMessage(error.message||"Connexion impossible");
   accountSetStatus(navigator.onLine?"Hors ligne":"Hors ligne");
  }finally{submit.disabled=false;accountRender()}
 };
 $("accountSyncNow").onclick=()=>reconcileCloudSession();
 $("accountLogout").onclick=async()=>{
  const token=accountToken();if(!token)return;
  const button=$("accountLogout");button.disabled=true;
  try{
   const {response,result}=await accountRequest("/api/account/logout",{method:"POST"});
   if(!response.ok||!result.ok)throw new Error(result.error||"Déconnexion impossible");
   clearTimeout(cloudSyncTimer);
   localStorage.removeItem(ACCOUNT_TOKEN_KEY);
   localStorage.removeItem(ACCOUNT_USERNAME_KEY);
   cloudStatusLabel="Hors ligne";
   accountMode="login";accountRender();accountSetMessage("Déconnecté. Les données locales ont été conservées.");
  }catch(error){accountSetStatus(error.message||"Déconnexion impossible")}
  finally{button.disabled=false}
 };
 accountRender();
}
function restoreAccountSession(){
 if(accountToken())reconcileCloudSession();
 else accountRender();
}
window.addEventListener("online",()=>{if(accountToken())reconcileCloudSession()});
window.addEventListener("pagehide",sendCloudKeepalive);
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")sendCloudKeepalive();else if(document.visibilityState==="visible"&&applyMissedDeadlines()){save();render()}});

const save=()=>{
 if(storageWriteBlocked){alert("Écriture bloquée pour préserver les données locales brutes. Exporte les données récupérées ou vérifie le stockage du navigateur avant de continuer.");return false}
 try{
  localStorage.setItem(KEY,JSON.stringify(data));
  markLocalMutation();
  clearTimeout(telegramSyncTimer);telegramSyncTimer=setTimeout(telegramSync,1200);
  return true;
 }catch(error){
  const message="Enregistrement local impossible ("+(error&&error.name==="QuotaExceededError"?"espace de stockage insuffisant":error.message||"erreur inconnue")+"). Les modifications restent visibles en mémoire mais ne sont pas garanties après fermeture. Exporte immédiatement une sauvegarde.";
  const status=$("backupStatus");if(status)status.textContent=message;
  alert(message);
  return false;
 }
};

const safe=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function page(id){if(!id||id===currentPage)return;playSFX("nav");currentPage=id;document.body.dataset.page=id;document.querySelectorAll(".view").forEach(v=>v.classList.toggle("active",v.id===id));document.querySelectorAll("nav button").forEach(b=>b.classList.toggle("active",b.dataset.page===id));render();scrollTo(0,0)}
document.querySelectorAll("nav button").forEach(b=>b.onclick=()=>page(b.dataset.page));
$("spaceShortcut").onclick=()=>page("space");
function addTask(value,details={}){
 const text=String(value||"").trim();if(!text)return false;
 const task={id:Date.now()+Math.random(),text,done:false,createdAt:Date.now(),completedAt:null,deadline:details.deadline||null,time:details.time||null,priority:details.priority||"normal",area:details.area||"Personnel",difficulty:details.difficulty||2,importance:details.importance||2,minutes:details.minutes||30,xpAwarded:false,xpPenaltyApplied:false};
 data.tasks.unshift(task);
 if(!save()){data.tasks.shift();return false}
 render();return true;
}
function addAttributeEvent(id,domain,points,source,date=Date.now()){if(!domain||domain==="Personnel"||data.attributeHistory.some(e=>e.id===id))return;data.attributeHistory.push({id,domain,points:Math.max(0,Number(points)||0),source,date})}
function awardTask(t){if(!t||t.xpAwarded)return;const reward=taskXP(t);data.progression.xp=Math.max(0,Number(data.progression.xp)||0)+reward;t.xpAwarded=true;t.xpAwardedAmount=reward;addAttributeEvent("task-"+t.id,t.area,8+Math.max(1,Math.min(4,Number(t.difficulty)||2))*4+Math.max(1,Math.min(4,Number(t.importance)||2))*3,"task",t.completedAt||Date.now());logXP("gain",reward,"Action terminée : "+t.text)}
function taskXP(t){return Math.round(8+(Number(t.difficulty)||2)*5+(Number(t.importance)||2)*4+Math.min(12,Math.ceil((Number(t.minutes)||30)/15)*2))}
function levelInfo(totalXP){
 let xp=Math.max(0,Number(totalXP)||0),level=1,remaining=xp,cost=100;
 while(remaining>=cost&&level<100000){remaining-=cost;level++;cost=level===2?150:level===3?250:Math.round(100*level*1.25)}
 return {level,into:remaining,cost,remaining:Math.max(0,cost-remaining)};
}
function dailyCombo(){
 const today=localDay();
 const gains=(data.progression.events||[]).filter(e=>e.type==="gain"&&localDay(new Date(e.date))===today).length;
 return Math.min(1.5,1+Math.max(0,gains-1)*.1);
}
function showXPGain(amount,oldXP,newXP){
 const leveledUp=levelInfo(newXP).level>levelInfo(oldXP).level;
 playSFX(leveledUp?"level":"gain");
 const float=$("heroXpFloat"),wrap=$("heroRingWrap"),ring=$("heroRingProgress");
 if(!float||!wrap||!ring)return;
 float.textContent="+"+amount+" XP";
 float.classList.remove("show");void float.offsetWidth;float.classList.add("show");
 wrap.classList.remove("xp-pulse","level-up");void wrap.offsetWidth;
 wrap.classList.add(levelInfo(newXP).level>levelInfo(oldXP).level?"level-up":"xp-pulse");
 setTimeout(()=>{float.classList.remove("show");wrap.classList.remove("xp-pulse","level-up")},1150);
}
function logXP(type,amount,label){
 const oldXP=Math.max(0,(Number(data.progression.xp)||0)-(type==="gain"?Number(amount)||0:0));
 data.progression.events.unshift({id:Date.now()+Math.random(),type,amount,label,date:Date.now()});
 data.progression.events=data.progression.events.slice(0,12);
 if(type==="gain"&&Number(amount)>0)showXPGain(Number(amount),oldXP,Number(data.progression.xp)||0);
}
function applyMissedDeadlines(){const today=parisCalendarDay();let changed=false;data.tasks.forEach(t=>{if(!t.done&&!t.abandonedAt&&t.deadline&&t.deadline<today&&!t.xpPenaltyApplied){const loss=Math.max(3,Math.round(taskXP(t)*.2));data.progression.xp=Math.max(0,data.progression.xp-loss);t.xpPenaltyApplied=true;t.xpPenaltyAmount=loss;logXP("loss",loss,"Échéance dépassée : "+t.text);changed=true}});return changed}
function renderProgression(){renderHero()}
function dayHasCompletion(day){
 return data.habits.some(h=>Array.isArray(h.logs)&&h.logs.includes(day))||data.tasks.some(t=>t.done&&t.completedAt&&localDay(new Date(t.completedAt))===day);
}
function getCurrentStreak(){
 let cursor=localDay(),count=0;
 if(!dayHasCompletion(cursor)){const y=new Date(cursor+"T12:00:00Z");y.setUTCDate(y.getUTCDate()-1);cursor=parisCalendarDay(y);if(!dayHasCompletion(cursor))return 0}
 while(dayHasCompletion(cursor)&&count<3660){count++;const d=new Date(cursor+"T12:00:00Z");d.setUTCDate(d.getUTCDate()-1);cursor=parisCalendarDay(d)}
 return count;
}
function renderHero(){
 const xp=Math.max(0,Number(data.progression.xp)||0),info=levelInfo(xp);
 const ranks=["Initiation","Régularité","Maîtrise","Élite","Excellence"],rankIndex=Math.min(4,Math.floor((info.level-1)/5));
 $("rankName").textContent="Rang "+["I","II","III","IV","V"][rankIndex]+" · "+ranks[rankIndex];
 $("levelLabel").textContent="LVL "+String(info.level).padStart(2,"0");
 $("xpTotal").textContent=xp.toLocaleString("fr-FR");
 $("xpBar").style.transform="scaleX("+Math.min(1,info.into/info.cost)+")";
 const ring=$("heroRingProgress"),circ=2*Math.PI*94;
 ring.style.strokeDasharray=String(circ);
 ring.style.strokeDashoffset=String(circ*(1-info.into/info.cost));
 const progress=info.into/info.cost,hue=Math.round(210*(1-progress));
 ring.style.stroke="hsl("+hue+" 78% 64%)";
 $("heroPercent").textContent="LVL "+String(info.level).padStart(2,"0");
 $("heroLevelXP").textContent=info.into.toLocaleString("fr-FR")+" / "+info.cost.toLocaleString("fr-FR")+" XP";
 $("heroNextLevel").textContent="Encore "+info.remaining.toLocaleString("fr-FR")+" XP avant LVL "+String(info.level+1).padStart(2,"0");
 const streak=getCurrentStreak(),combo=dailyCombo();
 $("heroStreak").textContent="SÉRIE : "+streak+" "+(streak>1?"JOURS":"JOUR");
 $("comboBadge").textContent="COMBO ×"+combo.toFixed(1);
 $("heroComboText").textContent="COMBO DU JOUR · ×"+combo.toFixed(1);
}
function stepXP(step){return 10+(Math.max(1,Math.min(5,Number(step.difficulty)||2))-2)*5}
function toggleGoalStep(g,step,checked){if(!g||!step)return;if(checked&&!step.done){step.done=true;step.completedAt=Date.now();if(!step.xpAwarded){const reward=stepXP(step);data.progression.xp=Math.max(0,Number(data.progression.xp)||0)+reward;step.xpAwarded=true;step.xpAwardedAmount=reward;logXP("gain",reward,"Étape accomplie : "+step.text)}}else if(!checked&&step.done){step.done=false;step.completedAt=null;data.attributeHistory=data.attributeHistory.filter(e=>e.id!=="step-"+g.id+"-"+step.id);if(step.xpAwarded){const refund=Number(step.xpAwardedAmount)||stepXP(step);data.progression.xp=Math.max(0,(Number(data.progression.xp)||0)-refund);logXP("loss",refund,"Étape décochée : "+step.text);step.xpAwarded=false;step.xpAwardedAmount=0}}g.progress=Array.isArray(g.steps)&&g.steps.length?Math.round(g.steps.filter(s=>s.done).length/g.steps.length*100):0}
function completeGoal(i){const g=data.goals[i];if(!g)return;g.completedAt=Date.now();if(!g.xpAwarded){const reward=60;data.progression.xp=Math.max(0,Number(data.progression.xp)||0)+reward;g.xpAwarded=true;g.xpAwardedAmount=reward;logXP("gain",reward,"Objectif accompli : "+g.name)}data.completedGoals.unshift(g);data.goals.splice(i,1);save();render()}
$("quickExpand").onclick=()=>{const panel=$("quickDetails"),open=panel.hidden;panel.hidden=!open;$("quickExpand").setAttribute("aria-expanded",String(open));$("quickExpand").setAttribute("aria-label",open?"Masquer les paramètres de l’action":"Afficher les paramètres de l’action");$("quickExpand").textContent=open?"−":"＋";if(open)$("quickArea").focus()};
$("quick").onsubmit=e=>{e.preventDefault();const value=$("quickInput").value.trim();if(!value)return;addTask(value,{deadline:$("quickDeadline").value,time:$("quickTime").value,priority:$("quickPriority").value,area:$("quickArea").value,difficulty:Number($("quickDifficulty").value),importance:Number($("quickImportance").value),minutes:Number($("quickMinutes").value)});$("quickInput").value="";$("quickDeadline").value="";$("quickTime").value="";$("quickPriority").value="normal";$("quickArea").value="Personnel";$("quickDifficulty").value="2";$("quickImportance").value="2";$("quickMinutes").value="30";$("quickDetails").hidden=true;$("quickExpand").textContent="＋";$("quickExpand").setAttribute("aria-expanded","false")};
$("taskForm").onsubmit=e=>{e.preventDefault();addTask($("taskInput").value,{deadline:$("taskDeadline").value,time:$("taskTime").value,priority:$("taskPriority").value,area:$("taskArea").value,difficulty:Number($("taskDifficulty").value),importance:Number($("taskImportance").value),minutes:Number($("taskMinutes").value)});$("taskInput").value="";$("taskDeadline").value="";$("taskTime").value="";$("taskPriority").value="normal";$("taskArea").value="Personnel"};
$("taskFilter").onchange=()=>render();
function deadlineMetrics(startValue,deadline){
 const start=startValue?new Date(startValue):null;
 const end=new Date(deadline+"T23:59:59");
 const now=new Date();
 const today=localDay(now);
 const dueDiff=Math.ceil((new Date(deadline+"T12:00:00")-new Date(today+"T12:00:00"))/86400000);
 const label=dueDiff<0?"En retard de "+Math.abs(dueDiff)+" j":dueDiff===0?"Échéance aujourd’hui":dueDiff===1?"Demain":"Dans "+dueDiff+" jours";
 let elapsed=null;
 if(start&&!Number.isNaN(start.getTime())&&end>start)elapsed=Math.max(0,Math.min(100,Math.round((now-start)/(end-start)*100)));
 return {label,elapsed,overdue:dueDiff<0,dueDiff};
}
function deadlineBar(startValue,deadline){
 const m=deadlineMetrics(startValue,deadline);
 return '<div class="deadline-track"><span class="'+(m.overdue?'overdue':'')+'" style="width:'+(m.elapsed===null?0:m.elapsed)+'%"></span></div><div class="deadline-meta"><span>'+(m.elapsed===null?'Temps écoulé non calculable':m.elapsed+' % du temps écoulé')+'</span><span>'+m.label+'</span></div>';
}
function renderHomeDeadlines(){
 const entries=[
  ...data.goals.filter(g=>g.deadline).map(g=>({kind:"goal",id:g.id,type:"Objectif",name:g.name,deadline:g.deadline,start:g.createdAt,progress:Array.isArray(g.steps)&&g.steps.length?Math.round(g.steps.filter(s=>s.done).length/g.steps.length*100):(Number(g.progress)||0)})),
  ...data.tasks.filter(t=>!t.done&&!t.abandonedAt&&t.deadline).map(t=>({kind:"task",id:t.id,type:"Action",name:t.text,deadline:t.deadline,start:t.createdAt,progress:null}))
 ].filter(e=>{const d=deadlineMetrics(e.start,e.deadline).dueDiff;return d===0||d===1}).sort((a,b)=>a.deadline.localeCompare(b.deadline)).slice(0,5);
 const deadlineSummary=$("homeDeadlineSummary");if(deadlineSummary)deadlineSummary.textContent="";
 $("homeDeadlines").innerHTML=entries.length?entries.map(e=>{const m=deadlineMetrics(e.start,e.deadline);const label=m.dueDiff===0?"Aujourd’hui":"Demain";const checkbox=e.kind==="task"?'<input type="checkbox" data-check="'+safe(String(e.id))+'" aria-label="Terminer l’action '+safe(e.name)+'">':'<input type="checkbox" data-home-deadline-goal="'+safe(String(e.id))+'" aria-label="Marquer l’objectif '+safe(e.name)+' comme accompli">';return '<div class="deadline-item"><div class="deadline-head"><label class="deadline-title">'+checkbox+'<strong>'+safe(e.name)+'</strong></label><span class="deadline-time">'+label+'</span></div><div class="deadline-status">'+e.type+(e.progress!==null?' · '+e.progress+' % accompli':'')+'</div></div>'}).join(""):'';
 document.querySelectorAll("[data-home-deadline-goal]").forEach(box=>box.onchange=()=>{const i=data.goals.findIndex(g=>String(g.id)===box.dataset.homeDeadlineGoal);if(i>=0)completeGoal(i)});
}

/* Sélecteurs natifs iOS pour les dates et heures en édition */
function inesNativePicker(type,value,title){
 return new Promise(resolve=>{
  const overlay=document.createElement("div");
  overlay.setAttribute("role","presentation");
  Object.assign(overlay.style,{position:"fixed",inset:"0",zIndex:"10050",display:"grid",placeItems:"center",padding:"24px",background:"rgba(2,6,18,.72)",backdropFilter:"blur(8px)"});
  const panel=document.createElement("div");
  panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");panel.setAttribute("aria-label",title);
  Object.assign(panel.style,{width:"min(100%,360px)",padding:"20px",borderRadius:"22px",background:"#101a30",border:"1px solid rgba(255,255,255,.12)",boxShadow:"0 20px 60px rgba(0,0,0,.5)",color:"#f8fafc"});
  const heading=document.createElement("div");heading.textContent=title;
  Object.assign(heading.style,{fontWeight:"700",marginBottom:"16px",letterSpacing:".04em"});
  const input=document.createElement("input");input.type=type;input.value=value||"";
  Object.assign(input.style,{display:"block",width:"100%",minWidth:"0",boxSizing:"border-box",padding:"14px",borderRadius:"13px",border:"1px solid rgba(0,210,255,.3)",background:"#1b2945",color:"#fff",font:"inherit",colorScheme:"dark"});
  const actions=document.createElement("div");
  Object.assign(actions.style,{display:"flex",gap:"10px",marginTop:"18px"});
  const cancel=document.createElement("button");cancel.type="button";cancel.textContent="Annuler";
  const clear=document.createElement("button");clear.type="button";clear.textContent="Effacer";
  const confirm=document.createElement("button");confirm.type="button";confirm.textContent="Valider";
  [cancel,clear,confirm].forEach(b=>Object.assign(b.style,{flex:"1",minWidth:"0",padding:"11px 8px",borderRadius:"12px",border:"1px solid rgba(255,255,255,.12)",background:"#1b2945",color:"#f8fafc",font:"inherit",fontWeight:"650"}));
  confirm.style.background="rgba(0,210,255,.14)";confirm.style.color="#55d5f5";confirm.style.borderColor="rgba(0,210,255,.4)";
  actions.append(cancel,clear,confirm);panel.append(heading,input,actions);overlay.append(panel);document.body.append(overlay);
  let settled=false;
  const finish=result=>{if(settled)return;settled=true;overlay.remove();resolve(result)};
  cancel.onclick=()=>finish(null);clear.onclick=()=>finish("");confirm.onclick=()=>finish(input.value);
  overlay.addEventListener("click",e=>{if(e.target===overlay)finish(null)});
  input.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();finish(input.value)}if(e.key==="Escape")finish(null)});
  requestAnimationFrame(()=>{input.focus({preventScroll:true});try{input.showPicker?.()}catch(_){}});
 });
}


/* Éditeur unifié INES-OS — actions et étapes d’objectifs */
async function inesEditRecord(title,fields,options={}){
 return new Promise(resolve=>{
  const overlay=document.createElement("div");overlay.setAttribute("role","presentation");
  Object.assign(overlay.style,{position:"fixed",inset:"0",zIndex:"10060",display:"grid",placeItems:"center",padding:"18px",background:"rgba(2,6,18,.76)",backdropFilter:"blur(9px)",WebkitBackdropFilter:"blur(9px)",boxSizing:"border-box"});
  const panel=document.createElement("section");panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");panel.setAttribute("aria-label",title);
  Object.assign(panel.style,{width:"100%",minWidth:"0",maxWidth:"430px",maxHeight:"min(86dvh,760px)",overflowY:"auto",overflowX:"hidden",boxSizing:"border-box",padding:"20px",borderRadius:"22px",background:"linear-gradient(180deg,#14213a 0%,#0d1629 100%)",border:"1px solid rgba(255,255,255,.12)",boxShadow:"0 22px 65px rgba(0,0,0,.58),inset 0 1px 0 rgba(255,255,255,.08)",color:"#f8fafc",fontFamily:"-apple-system,BlinkMacSystemFont,sans-serif"});
  const heading=document.createElement("h2");heading.textContent=title;Object.assign(heading.style,{fontSize:"20px",lineHeight:"1.25",fontWeight:"750",margin:"0 0 16px",color:"#f8fafc"});
  const form=document.createElement("form");Object.assign(form.style,{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:"12px",minWidth:"0",width:"100%"});
  const controls={};
  fields.forEach(field=>{
   const wrap=document.createElement(field.type==="days"?"div":"label");Object.assign(wrap.style,{display:"grid",gap:"6px",minWidth:"0",gridColumn:field.full?"1 / -1":"auto",color:"#9eacc2",fontSize:"11px",fontWeight:"700",letterSpacing:".11em",textTransform:"uppercase"});
   const caption=document.createElement("span");caption.textContent=field.label;let control;
   if(field.type==="days"){
    control=document.createElement("div");
    Object.assign(control.style,{display:"grid",gridTemplateColumns:"repeat(4,minmax(0,1fr))",gap:"8px",width:"100%",minWidth:"0"});
    const selected=new Set((field.value||[]).map(String));
    field.options.forEach(option=>{
     const dayLabel=document.createElement("label");
     Object.assign(dayLabel.style,{display:"flex",alignItems:"center",justifyContent:"center",gap:"5px",minWidth:"0",padding:"9px 4px",borderRadius:"10px",background:"#1b2945",color:"#f8fafc",fontSize:"12px",fontWeight:"650",letterSpacing:"0",textTransform:"none"});
     const checkbox=document.createElement("input");checkbox.type="checkbox";checkbox.value=String(option.value);checkbox.checked=selected.has(checkbox.value);checkbox.setAttribute("aria-label",option.label);
     Object.assign(checkbox.style,{width:"16px",height:"16px",minWidth:"16px",margin:"0",accentColor:"#55d5f5"});
     const textNode=document.createElement("span");textNode.textContent=option.label;
     dayLabel.append(checkbox,textNode);control.append(dayLabel);
    });
   }else if(field.type==="select"){control=document.createElement("select");field.options.forEach(option=>{const o=document.createElement("option");o.value=String(option.value);o.textContent=option.label;control.append(o)})}
   else{control=document.createElement("input");control.type=field.type||"text"}
   if(field.type!=="days"){
    control.value=field.value==null?"":String(field.value);control.setAttribute("aria-label",field.label);
    if(field.inputmode)control.setAttribute("inputmode",field.inputmode);
    if(field.placeholder)control.placeholder=field.placeholder;
    Object.assign(control.style,{display:"block",width:"100%",minWidth:"0",maxWidth:"100%",height:"48px",boxSizing:"border-box",padding:"0 8px",borderRadius:"12px",border:"1px solid rgba(255,255,255,.09)",outline:"none",background:"#1b2945",color:"#f8fafc",fontSize:"16px",fontFamily:"-apple-system,BlinkMacSystemFont,sans-serif",colorScheme:"dark"});
    if(field.type==="date"||field.type==="time"){control.style.textAlign="center";control.style.webkitAppearance="none";control.style.appearance="none"}
    if(field.required)control.required=true;
   }
   controls[field.name]=control;wrap.append(caption,control);form.append(wrap);
  });
  const actions=document.createElement("div");Object.assign(actions.style,{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:"10px",marginTop:"18px",gridColumn:"1 / -1",width:"100%",minWidth:"0",boxSizing:"border-box"});if(options.compactActions){panel.dataset.editorVariant="compact-goal";Object.assign(actions.style,{display:"flex",flexWrap:"wrap",justifyContent:"flex-end",alignItems:"stretch",gap:"10px",gridColumn:"1 / -1",width:"100%",minWidth:"0",boxSizing:"border-box"});}
  const cancel=document.createElement("button");cancel.type="button";cancel.textContent="Annuler";
  const submit=document.createElement("button");submit.type="submit";submit.textContent="Enregistrer";
  [cancel,submit].forEach(b=>Object.assign(b.style,{minWidth:"0",minHeight:"48px",boxSizing:"border-box",borderRadius:"13px",padding:"10px",fontSize:"15px",fontWeight:"700",fontFamily:"inherit",border:"1px solid rgba(255,255,255,.13)",background:"#1b2945",color:"#f8fafc"}));if(options.compactActions){[cancel,submit].forEach(b=>{b.style.setProperty("flex","1 1 140px","important");b.style.setProperty("width","auto","important");b.style.setProperty("min-width","0","important");b.style.setProperty("max-width","100%","important");b.style.setProperty("min-height","44px","important");b.style.setProperty("height","44px","important");b.style.setProperty("margin","0","important");b.style.setProperty("padding","0 16px","important");b.style.setProperty("white-space","nowrap","important");b.style.setProperty("word-break","keep-all","important");b.style.setProperty("font-size","14px","important");b.style.setProperty("line-height","1","important");b.style.setProperty("border-radius","22px","important");});}
  Object.assign(submit.style,{background:"rgba(0,210,255,.13)",borderColor:"rgba(0,210,255,.42)",color:"#55d5f5"});
  actions.append(cancel,submit);form.append(actions);panel.append(heading,form);overlay.append(panel);document.body.append(overlay);
  let settled=false;const finish=value=>{if(settled)return;settled=true;overlay.remove();resolve(value)};
  cancel.onclick=()=>finish(null);overlay.addEventListener("click",e=>{if(e.target===overlay)finish(null)});
  form.onsubmit=e=>{e.preventDefault();const result={};for(const field of fields){const control=controls[field.name];const value=field.type==="days"?Array.from(control.querySelectorAll('input[type="checkbox"]:checked')).map(input=>input.value):control.value;if(field.required&&(!value||Array.isArray(value)&&!value.length||!Array.isArray(value)&&!String(value).trim())){(Array.isArray(value)?control.querySelector('input[type="checkbox"]'):control).focus();return}result[field.name]=value}finish(result)};
  form.addEventListener("keydown",e=>{if(e.key==="Escape"){e.preventDefault();finish(null)}});
  requestAnimationFrame(()=>{const first=fields.find(f=>f.type!=="date"&&f.type!=="time")||fields[0];controls[first.name]?.focus({preventScroll:true})});
 });
}
const INES_DOMAINS=["Personnel","Santé","Travail","Création","Relations","Finances","Apprentissage"];
const INES_PRIORITIES=[{value:"high",label:"Haute"},{value:"normal",label:"Normale"},{value:"low",label:"Basse"}];
const INES_DIFFICULTIES=[{value:"1",label:"Facile"},{value:"2",label:"Modérée"},{value:"3",label:"Difficile"},{value:"4",label:"Très difficile"}];
const INES_IMPORTANCE=[{value:"1",label:"Secondaire"},{value:"2",label:"Normale"},{value:"3",label:"Importante"},{value:"4",label:"Prioritaire"}];
const INES_MINUTES=[{value:"15",label:"15 minutes"},{value:"30",label:"30 minutes"},{value:"60",label:"1 heure"},{value:"90",label:"1 h 30"},{value:"120",label:"2 heures ou plus"}];
 
async function inesEditGoalStep(collection,gi,si){
 const g=collection[gi],s=g?.steps?.[si];if(!g||!s)return;
 const v=await inesEditRecord("Modifier l’étape",[
  {name:"text",label:"Intitulé",type:"text",value:s.text,required:true,full:true},
  {name:"area",label:"Domaine",type:"select",value:s.area||g.area||"Personnel",options:INES_DOMAINS.map(x=>({value:x,label:x}))},
  {name:"priority",label:"Priorité",type:"select",value:s.priority||"normal",options:INES_PRIORITIES},
  {name:"deadline",label:"Échéance",type:"date",value:s.deadline||""},
  {name:"time",label:"Heure prévue",type:"time",value:s.time||""},
  {name:"difficulty",label:"Difficulté",type:"select",value:String(s.difficulty||2),options:INES_DIFFICULTIES},
  {name:"importance",label:"Importance",type:"select",value:String(s.importance||2),options:INES_IMPORTANCE},
  {name:"minutes",label:"Temps estimé",type:"select",value:String(s.minutes||30),options:INES_MINUTES}
 ]);
 if(!v)return;
 s.text=v.text.trim();s.area=v.area;s.priority=v.priority;s.deadline=v.deadline||null;s.time=v.time||null;
 s.difficulty=Number(v.difficulty);s.importance=Number(v.importance);s.minutes=Number(v.minutes);
 save();render();
}


function taskHTML(t){
 const due=t.deadline?new Date(t.deadline+"T12:00:00").toLocaleDateString("fr-FR"):"Sans échéance";
 const late=!t.done&&!t.abandonedAt&&t.deadline&&t.deadline<localDay();
 const priority=t.priority==="high"?"Haute":t.priority==="low"?"Basse":"Normale",abandoned=!!t.abandonedAt;
 return '<div id="task-'+safe(t.id)+'" class="task '+(t.done?"done":"")+(abandoned?" abandoned":"")+'" style="align-items:flex-start"><input type="checkbox" data-check="'+t.id+'" '+(t.done?"checked":"")+(abandoned?" disabled":"")+'><div style="flex:1;min-width:0"><span>'+safe(t.text)+'</span><small style="display:block;color:'+(late?'#e5a078':'var(--muted)')+';font-size:10px;margin-top:5px">'+safe(t.area||"Personnel")+(t.time?" · "+safe(t.time):"")+' · '+priority+' · '+due+(late?' · EN RETARD':'')+(abandoned?' · ABANDONNÉE':'')+'</small>'+(t.deadline&&!t.done&&!abandoned?deadlineBar(t.createdAt,t.deadline):'')+'</div><button class="delete" data-edit="'+t.id+'" aria-label="Modifier l’action">✎</button><button class="delete" data-del="'+t.id+'" aria-label="Supprimer l’action">×</button></div>';
}
function homeTaskHTML(t){
 const m=t.deadline?deadlineMetrics(t.createdAt,t.deadline):null;
 const dateLabel=m?.dueDiff===0?"Aujourd’hui":m?.dueDiff===1?"Demain":"";
 const priority=t.priority==="high"?"Haute":t.priority==="low"?"Basse":"Normale",abandoned=!!t.abandonedAt;
 return '<div id="task-'+safe(t.id)+'" class="task '+(t.done?"done":"")+(abandoned?" abandoned":"")+'" style="align-items:flex-start"><input type="checkbox" data-check="'+t.id+'" '+(t.done?"checked":"")+(abandoned?" disabled":"")+'><div style="flex:1;min-width:0"><span>'+safe(t.text)+'</span><small style="display:block;color:var(--muted);font-size:10px;margin-top:5px">'+safe(t.area||"Personnel")+(t.time?" · "+safe(t.time):"")+' · '+priority+(dateLabel?" · "+dateLabel:"")+(abandoned?' · ABANDONNÉE':'')+'</small></div><button class="delete" data-edit="'+t.id+'" aria-label="Modifier l’action">✎</button><button class="delete" data-del="'+t.id+'" aria-label="Supprimer l’action">×</button></div>';
}
function bindTasks(){document.querySelectorAll("[data-check]").forEach(x=>x.onchange=()=>{let t=data.tasks.find(t=>t.id==x.dataset.check);if(t){if(x.checked){t.done=true;t.completedAt=Date.now();awardTask(t)}else{t.done=false;t.completedAt=null;if(t.xpAwarded){data.attributeHistory=data.attributeHistory.filter(e=>e.id!=="task-"+t.id);const refund=Number(t.xpAwardedAmount)||0;data.progression.xp=Math.max(0,(Number(data.progression.xp)||0)-refund);if(refund)logXP("loss",refund,"Action décochée : "+t.text);t.xpAwarded=false;t.xpAwardedAmount=0}}}save();render()});document.querySelectorAll("[data-del]").forEach(x=>x.onclick=()=>{data.tasks=data.tasks.filter(t=>t.id!=x.dataset.del);save();render()});document.querySelectorAll("[data-edit]").forEach(x=>x.onclick=async()=>{
 const t=data.tasks.find(t=>t.id==x.dataset.edit);if(!t)return;
 const v=await inesEditRecord("Modifier l’action",[
  {name:"text",label:"Intitulé",type:"text",value:t.text,required:true,full:true},
  {name:"area",label:"Domaine",type:"select",value:t.area||"Personnel",options:INES_DOMAINS.map(x=>({value:x,label:x}))},
  {name:"priority",label:"Priorité",type:"select",value:t.priority||"normal",options:INES_PRIORITIES},
  {name:"deadline",label:"Échéance",type:"date",value:t.deadline||""},
  {name:"time",label:"Heure prévue",type:"time",value:t.time||""},
  {name:"difficulty",label:"Difficulté",type:"select",value:String(t.difficulty||2),options:INES_DIFFICULTIES},
  {name:"importance",label:"Importance",type:"select",value:String(t.importance||2),options:INES_IMPORTANCE},
  {name:"minutes",label:"Temps estimé",type:"select",value:String(t.minutes||30),options:INES_MINUTES}
 ]);
 if(!v)return;t.text=v.text.trim();t.area=v.area;t.priority=v.priority;t.deadline=v.deadline||null;t.time=v.time||null;t.difficulty=Number(v.difficulty);t.importance=Number(v.importance);t.minutes=Number(v.minutes);save();render();
});}
$("goalForm").onsubmit=e=>{e.preventDefault();let name=$("goalInput").value.trim();if(!name)return;const steps=$("goalSteps").value.split("\n").map(s=>s.trim()).filter(Boolean).map((text,i)=>({id:Date.now()+i+Math.random(),text,done:false,difficulty:2,deadline:null}));const goal={id:Date.now()+Math.random(),name,area:$("area").value,deadline:$("goalDeadline").value||null,steps,progress:0,createdAt:Date.now()};const budgetCents=financeToCents($("goalBudget").value);if(budgetCents!==null&&budgetCents>0){const saving={id:Date.now()+Math.random(),name:"Budget — "+name,targetCents:budgetCents,currentCents:0,target:financeFromCents(budgetCents),current:0,deadline:goal.deadline,goalId:goal.id,xpEntries:[]};data.finance.savings.unshift(saving);goal.savingId=saving.id;}data.goals.unshift(goal);$("goalInput").value="";$("goalDeadline").value="";$("goalBudget").value="";$("goalSteps").value="";save();render()};
function addJournalEntry(state,body,saveEntry,now,dateText){
 if(!state||typeof state!=="object"||!Array.isArray(state.notes)||typeof saveEntry!=="function")return false;
 const content=String(body??"").trim();if(!content)return false;
 const timestamp=Number.isFinite(Number(now))?Number(now):Date.now();
 const entry={id:timestamp+Math.random(),body:content,date:String(dateText||new Date(timestamp).toLocaleString("fr-FR")),createdAt:timestamp,updatedAt:timestamp};
 state.notes.unshift(entry);
 if(saveEntry()!==true){
  const index=state.notes.indexOf(entry);if(index>=0)state.notes.splice(index,1);
  return false;
 }
 return true;
}
$("journalForm").onsubmit=e=>{
 e.preventDefault();
 const input=$("note"),body=input.value.trim();if(!body)return;
 const now=Date.now();
 if(addJournalEntry(data,body,save,now,new Date(now).toLocaleString("fr-FR"))){
  input.value="";
  render();
 }
};

let calendarMode="week",calendarSubView="calendar",calendarScope="calendar",calendarCursor=localDay(),calendarSelectedDate=localDay(),weeklyCursor=localDay();
function calendarCore(){return window.INESCalendarCore||null}
function calendarEntryMarkup(item,withMove=true){
 const dateLabel=item.startDate?(item.startDate===item.endDate?new Date(item.startDate+"T12:00:00Z").toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"}):"Du "+new Date(item.startDate+"T12:00:00Z").toLocaleDateString("fr-FR")+" au "+new Date(item.endDate+"T12:00:00Z").toLocaleDateString("fr-FR")):"Sans échéance";
 const meta=[item.type,item.time||null,dateLabel,item.context||null,item.done?"Réalisé":null,item.abandoned?"Abandonnée":null].filter(Boolean).join(" · ");
 let control="";
 if(withMove&&!item.done&&["task","goal","step"].includes(item.source))control='<div class="calendar-entry-controls"><label class="stat">Déplacer l’échéance</label><input type="date" data-calendar-move="'+safe(item.source)+'|'+safe(String(item.sourceId))+'|'+safe(String(item.stepId??""))+'" value="'+safe(item.startDate||"")+'" aria-label="Nouvelle échéance"></div>';
 if(item.source==="event")control='<div class="calendar-entry-controls"><button type="button" class="calendar-action" data-calendar-event-edit="'+safe(String(item.sourceId))+'">Modifier l’événement</button></div>';
 if(item.source==="habit")control='<div class="calendar-entry-meta">Récurrent · selon les jours définis dans Routine</div>';
 return '<div class="calendar-entry"><div class="calendar-item-head"><span class="calendar-entry-title">'+safe(item.title)+'</span><span class="stat">'+(item.done?"Fait":"")+'</span></div><div class="calendar-entry-meta">'+safe(meta)+'</div>'+control+'</div>';
}
function calendarSource(source,id,stepId){
 if(source==="task")return data.tasks.find(x=>String(x.id)===id);
 if(source==="goal")return [...data.goals,...data.completedGoals].find(x=>String(x.id)===id);
 if(source==="step"){const g=[...data.goals,...data.completedGoals].find(x=>String(x.id)===id);return g?.steps?.find(x=>String(x.id)===stepId)}
 if(source==="event")return data.calendarEvents.find(x=>String(x.id)===id);
 return null;
}
function bindCalendarMoves(){
 document.querySelectorAll("[data-calendar-move]").forEach(input=>input.onchange=()=>{
  const [source,id,stepId]=input.dataset.calendarMove.split("|"),item=calendarSource(source,id,stepId);
  if(!item)return;
  const nextDeadline=input.value||null;
  if(nextDeadline&&!calendarCore().validDay(nextDeadline))return;
  if(source==="task"){if(item.done||item.abandonedAt)return;item.deadline=nextDeadline}
  else if(source==="goal"){if(item.completedAt)return;item.deadline=nextDeadline}
  else if(source==="step"){if(item.done)return;item.deadline=nextDeadline}
  save();renderCalendarPage();
 });
 document.querySelectorAll("[data-calendar-event-edit]").forEach(button=>button.onclick=async()=>{
  const event=calendarSource("event",button.dataset.calendarEventEdit);if(!event)return;
  const values=await inesEditRecord("Modifier l’événement",[
   {name:"title",label:"Titre",type:"text",value:event.title,required:true,full:true},
   {name:"startDate",label:"Du",type:"date",value:event.startDate,required:true},
   {name:"endDate",label:"Au",type:"date",value:event.endDate||event.startDate},
   {name:"time",label:"Heure",type:"time",value:event.time||""}
  ]);
  if(!values)return;
  if(!calendarCore().moveEvent(event,values.startDate,values.endDate||values.startDate)){alert("La date de fin doit être égale ou postérieure à la date de début.");return}
  event.title=values.title.trim();event.time=values.time||null;save();renderCalendarPage();
 });
}
function renderCalendarList(items,title,withMove=true){
 return '<div class="calendar-list-section"><h3>'+safe(title)+' · '+items.length+'</h3>'+(items.length?items.map(item=>calendarEntryMarkup(item,withMove)).join(""):'<div class="calendar-empty">Aucun élément dans cette catégorie.</div>')+'</div>';
}
function calendarDotColor(item){
 const area=String(item.area||"").toLocaleLowerCase("fr-FR");
 const colors={"personnel":"#00D4FF","santé":"#36D6A0","travail":"#38BDF8","création":"#F08BB4","relations":"#A99BFF","finances":"#F5B84B","apprentissage":"#B49AFF"};
 if(colors[area])return colors[area];
 const sourceColors={goal:"#F5B84B",step:"#F08BB4",habit:"#36D6A0",event:"#A99BFF",task:"#00D4FF"};
 return sourceColors[item.source]||"#00D4FF";
}
function renderCalendarGrid(){
 const core=calendarCore();if(!core)return;
 const cursor=calendarCursor,base=calendarMode==="week"?core.weekStart(cursor):core.weekStart(cursor.slice(0,7)+"-01");
 const from=base,to=calendarMode==="week"?core.addDays(base,6):core.addDays(base,41);
 const items=core.projectCalendar(data,from,to);
 const rangeDays=core.daysBetween(from,to);
 const weekdays=["Lun","Mar","Mer","Jeu","Ven","Sam","Dim"];
 const label=calendarMode==="week"?new Date(from+"T12:00:00Z").toLocaleDateString("fr-FR",{day:"numeric",month:"long"})+" — "+new Date(to+"T12:00:00Z").toLocaleDateString("fr-FR",{day:"numeric",month:"long",year:"numeric"}):new Date(cursor+"T12:00:00Z").toLocaleDateString("fr-FR",{month:"long",year:"numeric"});
 $("calendarPeriodLabel").textContent=label;
 $("calendarWeekMode").classList.toggle("active",calendarMode==="week");$("calendarMonthMode").classList.toggle("active",calendarMode==="month");
 const header='<div class="calendar-grid">'+weekdays.map(d=>'<div class="calendar-weekday">'+d+'</div>').join("");
 const cells=rangeDays.map(day=>{
  const dayItems=items.filter(item=>item.startDate<=day&&item.endDate>=day);
  const outside=day.slice(0,7)!==cursor.slice(0,7)&&calendarMode==="month";
  return '<button type="button" class="calendar-cell '+(outside?"outside ":"")+(day===calendarSelectedDate?"selected ":"")+(day===localDay()?"today":"")+'" data-calendar-day="'+day+'"><span class="calendar-day-number">'+Number(day.slice(8,10))+'</span><span class="calendar-dots">'+dayItems.slice(0,7).map(item=>'<i class="calendar-dot" style="background:'+calendarDotColor(item)+'" aria-hidden="true"></i>').join("")+'</span></button>';
 }).join("");
 $("calendarGrid").innerHTML=header+cells+'</div>';
 $("calendarSelected").innerHTML=renderCalendarList(items.filter(item=>item.startDate<=calendarSelectedDate&&item.endDate>=calendarSelectedDate),"Le "+new Date(calendarSelectedDate+"T12:00:00Z").toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"}));
 document.querySelectorAll("[data-calendar-day]").forEach(button=>button.onclick=()=>{calendarSelectedDate=button.dataset.calendarDay;calendarCursor=calendarSelectedDate;renderCalendarGrid()});
 bindCalendarMoves();
}
function renderCalendarOrganization(){
 const core=calendarCore();if(!core)return;
 const groups=core.organization(data,localDay()),labels={today:"Aujourd’hui",thisWeek:"Cette semaine",overdue:"En retard",upcoming:"À venir",noDate:"Sans date"};
 const items=(groups[calendarScope]||[]).map(x=>({...x,startDate:x.date||"",endDate:x.date||"",time:x.time||null,done:!!x.done}));
 $("calendarPeriodLabel").textContent=labels[calendarScope]||"Organisation";
 $("calendarGrid").innerHTML="";
 $("calendarSelected").innerHTML=renderCalendarList(items,labels[calendarScope]||"Organisation",true);
 bindCalendarMoves();
}
function renderCalendarPage(){
 if(!calendarCore()){$("calendarGrid").innerHTML='<div class="calendar-empty">Chargement du calendrier…</div>';return}
 $("calendarTab").classList.toggle("active",calendarSubView==="calendar");$("weeklyResetTab").classList.toggle("active",calendarSubView==="weekly");
 $("calendarPanel").hidden=calendarSubView!=="calendar";$("weeklyResetPanel").hidden=calendarSubView!=="weekly";
 if(calendarSubView==="calendar"){
  document.querySelectorAll("[data-calendar-scope]").forEach(b=>b.classList.toggle("active",b.dataset.calendarScope===calendarScope));
  $("calendarGrid").hidden=calendarScope!=="calendar";
  $("calendarWeekMode").parentElement.hidden=calendarScope!=="calendar";
  $("calendarPrev").hidden=calendarScope!=="calendar";$("calendarNext").hidden=calendarScope!=="calendar";
  if(calendarScope==="calendar")renderCalendarGrid();else renderCalendarOrganization();
 }else renderWeeklyReset();
}
function renderWeeklyReset(){
 const core=calendarCore();if(!core)return;
 const start=core.weekStart(weeklyCursor),report=core.buildWeeklyReport(data,start,localDay());
 $("weeklyPeriodLabel").textContent=new Date(report.start+"T12:00:00Z").toLocaleDateString("fr-FR",{day:"numeric",month:"short"})+" — "+new Date(report.end+"T12:00:00Z").toLocaleDateString("fr-FR",{day:"numeric",month:"short",year:"numeric"});
 $("weeklyMetrics").innerHTML=[
  [report.completedActions.length,"Actions terminées"],
  [report.completedHabits.length,"Habitudes réalisées"],
  [report.pendingActions.length,"À reporter / arbitrer"],
  [report.activeGoals.length,"Objectifs actifs"]
 ].map(([n,label])=>'<div class="weekly-metric"><strong>'+n+'</strong><span>'+label+'</span></div>').join("");
 const completed=report.completedActions.map(t=>'<div class="weekly-action"><div class="weekly-action-title">'+safe(t.text)+'</div><div class="weekly-action-meta">Action · '+new Date(t.completedAt).toLocaleDateString("fr-FR")+'</div></div>');
 const habits=report.completedHabits.map(h=>'<div class="weekly-action"><div class="weekly-action-title">'+safe(h.name)+'</div><div class="weekly-action-meta">Habitude · '+new Date(h.day+"T12:00:00Z").toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"short"})+(h.time?" · "+safe(h.time):"")+'</div></div>');
 $("weeklyCompleted").innerHTML=completed.concat(habits).join("")||'<div class="calendar-empty">Aucune action ou habitude enregistrée comme réalisée cette semaine.</div>';
 $("weeklyPending").innerHTML=report.pendingActions.map(t=>'<div class="weekly-action"><div class="weekly-action-title">'+safe(t.text)+'</div><div class="weekly-action-meta">Action · '+(t.deadline?"Échéance : "+safe(t.deadline):"Sans échéance")+(t.deadline&&t.deadline<localDay()?" · En retard":"")+'</div><div class="weekly-action-buttons"><button type="button" data-week-next="'+safe(String(t.id))+'">Reporter semaine suivante</button><label class="stat">Nouvelle date <input type="date" data-week-date="'+safe(String(t.id))+'" value="'+safe(t.deadline||"")+'"></label><button type="button" data-week-clear="'+safe(String(t.id))+'">Sans échéance</button><button type="button" data-week-abandon="'+safe(String(t.id))+'">Abandonner</button></div></div>').join("")||'<div class="calendar-empty">Aucune action en attente.</div>';
 $("weeklySteps").innerHTML=report.unfinishedSteps.map(s=>'<div class="weekly-action"><div class="weekly-action-title">'+safe(s.text)+'</div><div class="weekly-action-meta">'+safe(s.goalName)+' · '+(s.deadline?"Échéance : "+safe(s.deadline):"Sans échéance")+'</div><div class="weekly-action-buttons"><label class="stat">Échéance <input type="date" data-week-step="'+safe(String(s.goalId))+'|'+safe(String(s.stepId))+'" value="'+safe(s.deadline||"")+'"></label></div></div>').join("")||'<div class="calendar-empty">Aucune étape inachevée.</div>';
 $("weeklyGoals").innerHTML=report.activeGoals.map(g=>{const progress=Array.isArray(g.steps)&&g.steps.length?Math.round(g.steps.filter(s=>s.done).length/g.steps.length*100):(Number(g.progress)||0);return '<div class="weekly-action"><div class="weekly-action-title">'+safe(g.name)+'</div><div class="weekly-action-meta">'+safe(g.area||"Personnel")+' · '+(g.deadline?"Échéance : "+safe(g.deadline):"Sans échéance")+' · '+progress+' % accompli</div></div>'}).join("")||'<div class="calendar-empty">Aucun objectif actif.</div>';
 $("weeklyUpcoming").innerHTML=report.upcoming.slice(0,12).map(x=>'<div class="weekly-action"><div class="weekly-action-title">'+safe(x.title)+'</div><div class="weekly-action-meta">'+safe(x.type)+' · '+safe(x.startDate)+(x.time?" · "+safe(x.time):"")+'</div></div>').join("")||'<div class="calendar-empty">Aucune échéance ou occurrence à venir sur les quatorze prochains jours.</div>';
 document.querySelectorAll("[data-week-next]").forEach(b=>b.onclick=()=>{const t=data.tasks.find(x=>String(x.id)===b.dataset.weekNext);if(!t||!core.setTaskDeadline(t,core.addDays(report.end,1)))return;save();renderWeeklyReset()});
 document.querySelectorAll("[data-week-date]").forEach(input=>input.onchange=()=>{const t=data.tasks.find(x=>String(x.id)===input.dataset.weekDate);if(!t||!core.setTaskDeadline(t,input.value||null))return;save();renderWeeklyReset()});
 document.querySelectorAll("[data-week-clear]").forEach(b=>b.onclick=()=>{const t=data.tasks.find(x=>String(x.id)===b.dataset.weekClear);if(!t||!core.setTaskDeadline(t,null))return;save();renderWeeklyReset()});
 document.querySelectorAll("[data-week-abandon]").forEach(b=>b.onclick=()=>{const t=data.tasks.find(x=>String(x.id)===b.dataset.weekAbandon);if(!t||!confirm("Abandonner explicitement cette action ? Elle sera conservée dans les données et aucun XP ne sera attribué."))return;if(!core.abandonTask(t,Date.now()))return;save();renderWeeklyReset()});
 document.querySelectorAll("[data-week-step]").forEach(input=>input.onchange=()=>{const [gid,sid]=input.dataset.weekStep.split("|"),g=data.goals.find(x=>String(x.id)===gid),step=g?.steps?.find(x=>String(x.id)===sid);if(!step||step.done)return;step.deadline=input.value||null;save();renderWeeklyReset()});
}
function moveCalendarCursor(monthDelta,dayDelta){
 const core=calendarCore();if(!core)return;
 if(monthDelta){const d=new Date(calendarCursor+"T12:00:00Z");d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+monthDelta);calendarCursor=d.toISOString().slice(0,10)}
 else calendarCursor=core.addDays(calendarCursor,dayDelta);
 calendarSelectedDate=calendarCursor;renderCalendarGrid();
}
$("calendarTab").onclick=()=>{calendarSubView="calendar";renderCalendarPage()};$("weeklyResetTab").onclick=()=>{calendarSubView="weekly";renderCalendarPage()};
$("calendarPrev").onclick=()=>moveCalendarCursor(calendarMode==="month"?-1:0,-7);
$("calendarNext").onclick=()=>moveCalendarCursor(calendarMode==="month"?1:0,7);
$("calendarWeekMode").onclick=()=>{calendarMode="week";renderCalendarPage()};$("calendarMonthMode").onclick=()=>{calendarMode="month";renderCalendarPage()};
document.querySelectorAll("[data-calendar-scope]").forEach(b=>b.onclick=()=>{calendarScope=b.dataset.calendarScope;renderCalendarPage()});
$("weeklyPrev").onclick=()=>{const core=calendarCore();weeklyCursor=core.addDays(core.weekStart(weeklyCursor),-7);renderWeeklyReset()};
$("weeklyNext").onclick=()=>{const core=calendarCore();weeklyCursor=core.addDays(core.weekStart(weeklyCursor),7);renderWeeklyReset()};
$("calendarEventForm").onsubmit=e=>{e.preventDefault();const title=$("calendarEventTitle").value.trim(),startDate=$("calendarEventStart").value,endDate=$("calendarEventEnd").value||startDate,time=$("calendarEventTime").value||null;if(!title||!calendarCore()?.validDay(startDate)||!calendarCore()?.validDay(endDate)||endDate<startDate){alert("Vérifie le titre et les dates de l’événement.");return}if(!Array.isArray(data.calendarEvents))data.calendarEvents=[];data.calendarEvents.unshift({id:Date.now()+Math.random(),title,startDate,endDate,time,createdAt:Date.now()});save();$("calendarEventTitle").value="";$("calendarEventStart").value="";$("calendarEventEnd").value="";$("calendarEventTime").value="";calendarSelectedDate=startDate;calendarCursor=startDate;calendarScope="calendar";calendarSubView="calendar";renderCalendarPage()};
window.addEventListener("ines-calendar-ready",()=>{if(currentPage==="calendar")renderCalendarPage()});

function isHomeTaskVisibleToday(task,today){
 if(!task||task.done||task.abandonedAt)return false;
 const deadline=typeof task.deadline==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(task.deadline)?task.deadline:null;
 return !deadline||deadline<=today;
}
function isHomeGoalStepVisibleToday(goal,step,today){
 if(!goal||!step||step.done)return false;
 const stepDeadline=typeof step.deadline==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(step.deadline)?step.deadline:null;
 const goalDeadline=typeof goal.deadline==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(goal.deadline)?goal.deadline:null;
 const deadline=stepDeadline||goalDeadline;
 return !!deadline&&deadline<=today;
}
function render(){
if(currentPage==="home"){renderHomeHabits();renderHomeDeadlines()}
if(currentPage==="work")renderHabits();
if(currentPage==="calendar")renderCalendarPage();
if(currentPage==="space"){renderAnnualHabitStats();renderAttributeRadar()}

renderProgression();
if(currentPage==="home"){
const today=parisCalendarDay();const openTasks=data.tasks.filter(t=>isHomeTaskVisibleToday(t,today)).sort((a,b)=>{const p={high:0,normal:1,low:2};return (p[a.priority]??1)-(p[b.priority]??1)||(a.deadline||"9999").localeCompare(b.deadline||"9999")});
const openMilestones=data.goals.flatMap((g,gi)=>(Array.isArray(g.steps)?g.steps:[]).map((s,si)=>({g,gi,s,si})).filter(x=>isHomeGoalStepVisibleToday(x.g,x.s,today)));
const taskMarkup=openTasks.map(homeTaskHTML).join("");
const milestoneMarkup=openMilestones.map(({g,gi,s,si})=>{const difficulty=Math.max(1,Math.min(5,Number(s.difficulty)||2));const stepDeadline=s.deadline||g.deadline;const remaining=stepDeadline?deadlineMetrics(s.createdAt||g.createdAt,stepDeadline).label:"Échéance non définie";const priority=s.priority==="high"?"Haute":s.priority==="low"?"Basse":"Normale";return '<div class="task"><input type="checkbox" data-home-step="'+gi+':'+si+'"><div style="flex:1;min-width:0"><small style="display:block;color:var(--blue);font-size:10px;margin-bottom:3px">'+safe(g.name)+'</small><span>'+safe(s.text)+'</span><small style="display:block;color:var(--muted);font-size:10px;margin-top:5px">Difficulté '+difficulty+'/5 · '+(s.minutes||30)+' min · '+priority+' · '+safe(remaining)+(s.time?' · '+safe(s.time):'')+'</small></div><button class="delete" type="button" data-home-step-edit="'+gi+':'+si+'" aria-label="Modifier l’étape">✎</button></div>'}).join("");
const priorityCount=$("homePriorityCount");if(priorityCount){const count=openTasks.length+openMilestones.length;priorityCount.textContent=count+" action"+(count>1?"s":"");}
$("homeTasks").innerHTML=(taskMarkup+milestoneMarkup)?'<div class="home-priority-scroll" aria-label="Toutes les actions et étapes à réaliser">'+taskMarkup+milestoneMarkup+'</div>':'<p class="muted">Aucune priorité. Ajoute une action ou une étape à un objectif.</p>';
bindTasks();
document.querySelectorAll("[data-home-step]").forEach(x=>x.onchange=()=>{const [gi,si]=x.dataset.homeStep.split(":").map(Number);const g=data.goals[gi];if(g&&g.steps&&g.steps[si]){toggleGoalStep(g,g.steps[si],x.checked);save();render()}});
document.querySelectorAll("[data-home-step-edit]").forEach(b=>b.onclick=()=>{const [gi,si]=b.dataset.homeStepEdit.split(":").map(Number);inesEditGoalStep(data.goals,gi,si)});
}
if(currentPage==="work"){
const filter=$("taskFilter")?.value||"open";const today=parisCalendarDay();let visibleTasks=data.tasks.filter(t=>filter==="all"?true:filter==="done"?t.done:filter==="abandoned"?!!t.abandonedAt:filter==="overdue"?!t.done&&!t.abandonedAt&&t.deadline&&t.deadline<today:!t.done&&!t.abandonedAt);visibleTasks.sort((a,b)=>{const p={high:0,normal:1,low:2};return (p[a.priority]??1)-(p[b.priority]??1)||(a.deadline||"9999").localeCompare(b.deadline||"9999")});$("tasks").innerHTML=visibleTasks.map(taskHTML).join("")||'<p class="muted">Aucune action dans cette vue.</p>';bindTasks();

}
if(currentPage==="work"){
 const shownGoals=goalView==="active"?data.goals:data.completedGoals;$("goalList").innerHTML=shownGoals.map((g,i)=>{const steps=Array.isArray(g.steps)?g.steps:[];const progress=steps.length?Math.round(steps.filter(s=>s.done).length/steps.length*100):(Number(g.progress)||0);const deadline=g.deadline?new Date(g.deadline+"T12:00:00").toLocaleDateString("fr-FR"):"Aucune échéance";return '<div class="card goal"><strong>'+safe(g.name)+'</strong><div class="goal-meta"><small>'+safe(g.area||"Personnel")+' · Échéance : '+deadline+'</small><b>'+progress+'%</b></div><div class="bar"><span style="width:'+progress+'%"></span></div>'+(g.deadline?'<div style="margin-top:12px"><div class="deadline-head"><span class="stat">TEMPS RESTANT</span><span class="deadline-time">'+deadlineMetrics(g.createdAt,g.deadline).label+'</span></div>'+deadlineBar(g.createdAt,g.deadline)+'</div>':'')+(steps.length?'<div class="goal-steps">'+steps.map((s,j)=>'<div class="milestone '+(s.done?'done':'')+'"><label class="milestone-main"><input type="checkbox" data-step="'+i+':'+j+'" '+(s.done?'checked':'')+'><span>'+safe(s.text)+'<small style="display:block;margin-top:4px;color:var(--muted);font-size:10px">Difficulté '+(Math.max(1,Math.min(5,Number(s.difficulty)||2)))+'/5 · '+(s.minutes||30)+' min · '+(s.deadline?deadlineMetrics(s.createdAt||g.createdAt,s.deadline).label:"Sans échéance")+(s.time?" · "+safe(s.time):"")+'</small></span></label><div class="milestone-actions"><button type="button" class="delete" data-step-edit="'+i+':'+j+'" aria-label="Modifier l’étape"><span aria-hidden="true">✎</span></button><button type="button" class="delete" data-step-del="'+i+':'+j+'" aria-label="Supprimer l’étape"><span aria-hidden="true">×</span></button></div></div>').join("")+'</div>':'<small>Objectif sans étapes mesurables.</small>')+'<div class="goal-actions">'+(goalView==="active"?'<button data-goal-budget="'+i+'">Associer un budget</button><button data-goal-complete="'+i+'">Marquer accompli</button><button data-goal-edit="'+i+'">Modifier</button><button data-step-add="'+i+'">Ajouter une étape</button><button data-goal-delete="'+i+'">Supprimer l’objectif</button>':'<button data-goal-restore="'+i+'">Réactiver</button><button data-goal-delete="'+i+'">Supprimer</button>')+'</div></div>'}).join("")||(goalView==="active"?'<p class="muted">Aucun objectif en cours.</p>':'<p class="muted">Aucun objectif accompli pour le moment.</p>');
document.querySelectorAll("[data-goal-budget]").forEach(b=>b.onclick=()=>{const g=data.goals[Number(b.dataset.goalBudget)];if(!g)return;const current=data.finance.savings.find(s=>s.id===g.savingId)||data.finance.completedSavings.find(s=>s.id===g.savingId);const targetCents=financeToCents(prompt("Budget total nécessaire (€) :",current?String(financeFromCents(savingTargetCents(current))):""));if(targetCents===null||targetCents<=0)return;let s=current;if(!s){s={id:Date.now()+Math.random(),name:"Budget — "+g.name,targetCents,currentCents:0,target:financeFromCents(targetCents),current:0,deadline:g.deadline,goalId:g.id,xpEntries:[]};data.finance.savings.unshift(s);g.savingId=s.id}else{setSavingAmounts(s,targetCents,savingCurrentCents(s));s.name="Budget — "+g.name;s.deadline=g.deadline;if(savingCurrentCents(s)>=targetCents)moveSavingToCompleted(s);else moveSavingToActive(s)}save();render()});
document.querySelectorAll("[data-goal-complete]").forEach(b=>b.onclick=()=>completeGoal(Number(b.dataset.goalComplete)));document.querySelectorAll("[data-goal-restore]").forEach(b=>b.onclick=()=>{const i=Number(b.dataset.goalRestore),g=data.completedGoals.splice(i,1)[0];if(g){delete g.completedAt;data.goals.unshift(g);save();render()}});
document.querySelectorAll("[data-step]").forEach(x=>x.onchange=()=>{const [i,j]=x.dataset.step.split(":").map(Number);const g=data.goals[i];if(g&&g.steps&&g.steps[j]){toggleGoalStep(g,g.steps[j],x.checked);save();render()}});
 document.querySelectorAll("[data-goal-edit]").forEach(b=>b.onclick=async()=>{
  const g=data.goals[Number(b.dataset.goalEdit)];if(!g)return;
  const v=await inesEditRecord("Modifier l’objectif",[
   {name:"name",label:"Nom de l’objectif",type:"text",value:g.name,required:true,full:true},
   {name:"area",label:"Domaine",type:"select",value:g.area||"Personnel",options:INES_DOMAINS.map(x=>({value:x,label:x})),full:true},
   {name:"deadline",label:"Échéance",type:"date",value:g.deadline||"",full:true}
  ],{compactActions:true});
  if(!v)return;
  g.name=v.name.trim();g.area=v.area||"Personnel";g.deadline=v.deadline||null;
  save();render();
 });
 document.querySelectorAll("[data-step-add]").forEach(b=>b.onclick=async()=>{
 const g=data.goals[Number(b.dataset.stepAdd)];if(!g)return;
 const v=await inesEditRecord("Ajouter une étape",[
  {name:"text",label:"Intitulé",type:"text",value:"",required:true,full:true},
  {name:"area",label:"Domaine",type:"select",value:g.area||"Personnel",options:INES_DOMAINS.map(x=>({value:x,label:x}))},
  {name:"priority",label:"Priorité",type:"select",value:"normal",options:INES_PRIORITIES},
  {name:"deadline",label:"Échéance",type:"date",value:""},
  {name:"time",label:"Heure prévue",type:"time",value:""},
  {name:"difficulty",label:"Difficulté",type:"select",value:"2",options:INES_DIFFICULTIES},
  {name:"importance",label:"Importance",type:"select",value:"2",options:INES_IMPORTANCE},
  {name:"minutes",label:"Temps estimé",type:"select",value:"30",options:INES_MINUTES}
 ]);
 if(!v)return;if(!Array.isArray(g.steps))g.steps=[];
 g.steps.push({id:Date.now()+Math.random(),text:v.text.trim(),done:false,area:v.area,priority:v.priority,deadline:v.deadline||null,time:v.time||null,difficulty:Number(v.difficulty),importance:Number(v.importance),minutes:Number(v.minutes),createdAt:Date.now()});
 save();render();
 });
 document.querySelectorAll("[data-step-edit]").forEach(b=>b.onclick=()=>{const [i,j]=b.dataset.stepEdit.split(":").map(Number);inesEditGoalStep(goalView==="active"?data.goals:data.completedGoals,i,j)});
 document.querySelectorAll("[data-step-deadline]").forEach(input=>input.onchange=()=>{const [i,j]=input.dataset.stepDeadline.split(":").map(Number),step=data.goals[i]?.steps?.[j];if(!step)return;step.deadline=input.value||null;save();render()});
 document.querySelectorAll("[data-step-del]").forEach(b=>b.onclick=()=>{const [i,j]=b.dataset.stepDel.split(":").map(Number);const g=data.goals[i];if(!g?.steps?.[j])return;if(confirm("Supprimer cette étape ?")){g.steps.splice(j,1);g.progress=g.steps.length?Math.round(g.steps.filter(s=>s.done).length/g.steps.length*100):0;save();render()}});
document.querySelectorAll("[data-goal-delete]").forEach(b=>b.onclick=()=>{const i=Number(b.dataset.goalDelete);if(confirm("Supprimer cet objectif et ses étapes ?")){(goalView==="active"?data.goals:data.completedGoals).splice(i,1);save();render()}});
}
if(currentPage==="health")renderHealth();
if(currentPage==="finance")renderFinance();
if(currentPage==="journal"){
const entries=data.notes.filter(n=>n&&typeof n==="object"&&!Array.isArray(n)).slice().sort((a,b)=>(Number(b.createdAt)||0)-(Number(a.createdAt)||0));
 $("notes").innerHTML=entries.map(n=>'<div class="card goal"><small>'+safe(n.date||"Date inconnue")+'</small><p class="entry">'+safe(n.body||"")+'</p><div class="goal-actions"><button type="button" data-note-edit="'+safe(String(n.id))+'" aria-label="Modifier cette entrée" title="Modifier">✎</button><button type="button" data-note-delete="'+safe(String(n.id))+'" aria-label="Supprimer cette entrée" title="Supprimer">×</button></div></div>').join("")||'<p class="muted journal-empty">Aucune entrée dans le journal.</p>';
 document.querySelectorAll("[data-note-edit]").forEach(b=>b.onclick=()=>{
  const n=data.notes.find(entry=>entry&&typeof entry==="object"&&String(entry.id)===b.dataset.noteEdit);if(!n)return;
  const body=prompt("Modifier cette entrée :",n.body);if(body===null)return;
  if(!body.trim()){alert("Une entrée ne peut pas être vide.");return}
  n.body=body.trim();n.updatedAt=Date.now();save();render();
 });
 document.querySelectorAll("[data-note-delete]").forEach(b=>b.onclick=()=>{
  const index=data.notes.findIndex(entry=>entry&&typeof entry==="object"&&String(entry.id)===b.dataset.noteDelete);if(index<0)return;
  if(confirm("Supprimer définitivement cette entrée du journal ?")){data.notes.splice(index,1);save();render()}
 });
}
}


/* INES-OS Prompt Planner — prompt assembly and safe JSON import */
const PLANNER_SCHEMA_V1=Object.freeze({
 format:"INES-OS-PLANNER",
 version:1,
 operation:"append",
 domains:["Personnel","Santé","Travail","Création","Relations","Finances","Apprentissage"],
 priorities:["high","normal","low"],
 difficulties:[1,2,3,4],
 importances:[1,2,3,4],
 minutePresets:[15,30,60,90,120],
 minuteMin:1,
 minuteMax:1440,
 maxJSONBytes:1048576,
 maxCollectionItems:200,
 maxTotalItems:500,
 collections:["goals","tasks","habits","healthGoals","healthTrackers"],
 fields:{
  project:["title"],
  goal:["name","area","deadline","steps"],
  step:["text","area","priority","deadline","time","difficulty","importance","minutes"],
  task:["text","area","priority","deadline","time","difficulty","importance","minutes"],
  habit:["name","area","time","days"],
  healthGoal:["name","category","unit","start","current","target","deadline","description"],
  healthTracker:["name","type","unit"]
 }
});
function plannerContractV1(){
 const domains=PLANNER_SCHEMA_V1.domains.join("|");
 const priorities=PLANNER_SCHEMA_V1.priorities.join("|");
 return {
  schemaVersion:PLANNER_SCHEMA_V1.version,
  format:PLANNER_SCHEMA_V1.format,
  operation:PLANNER_SCHEMA_V1.operation,
  project:{title:"string"},
  goals:[{name:"string",area:domains,deadline:"YYYY-MM-DD|null",steps:[{text:"string",area:domains,priority:priorities,deadline:"YYYY-MM-DD|null",time:"HH:MM|null",difficulty:"integer 1..4",importance:"integer 1..4",minutes:"positive integer 1..1440"}]}],
  tasks:[{text:"string",area:domains,priority:priorities,deadline:"YYYY-MM-DD|null",time:"HH:MM|null",difficulty:"integer 1..4",importance:"integer 1..4",minutes:"positive integer 1..1440"}],
  habits:[{name:"string",area:domains,time:"HH:MM|null",days:"array of unique weekday integers 0..6 (Sunday=0)"}],
  healthGoals:[{name:"string",category:"string",unit:"string|null",start:"finite number|null",current:"finite number|null",target:"finite number|null",deadline:"YYYY-MM-DD|null",description:"string|null"}],
  healthTrackers:[{name:"string",type:"number|duration|scale|text",unit:"string|null"}]
 };
}
let plannerPendingImport=null;
function plannerSelected(name){return [...document.querySelectorAll('input[name="'+name+'"]:checked')].map(x=>x.value)}
function plannerContextSnapshot(sections){
 const out={};
 if(sections.includes("goals"))out.goals=data.goals.map(g=>({name:g.name,area:g.area||"Personnel",deadline:g.deadline||null,steps:(g.steps||[]).map(s=>({text:s.text,done:!!s.done}))}));
 if(sections.includes("tasks"))out.tasks=data.tasks.filter(t=>!t.done).map(t=>({text:t.text,area:t.area||"Personnel",priority:t.priority||"normal",deadline:t.deadline||null,minutes:t.minutes||30}));
 if(sections.includes("habits"))out.habits=data.habits.map(h=>({name:h.name,area:h.area||h.domain||"Personnel",days:h.days||[],time:h.time||null}));
 if(sections.includes("progression"))out.progression={xp:Number(data.progression?.xp)||0,activeGoals:data.goals.length,openTasks:data.tasks.filter(t=>!t.done).length};
 return out;
}
$("plannerGenerate").onclick=()=>{
 const project=$("plannerProject").value.trim();
 if(!project){$("plannerProject").focus();$("plannerCopyStatus").textContent="Décris d’abord le projet à organiser.";return}
 const outputs=plannerSelected("plannerOutput");
 if(!outputs.length){$("plannerCopyStatus").textContent="Sélectionne au moins une catégorie à générer.";return}
 const context=plannerContextSnapshot(plannerSelected("plannerContext"));
 const contract=plannerContractV1();
 const prompt=[
 "Tu es un architecte de planification personnelle et de projets. Tu transformes une intention en système d'exécution concret, réaliste et cohérent pour INES-OS.",
 "PROJET : "+project,
 "CONTEXTE ET CONTRAINTES FOURNIS : "+($("plannerConstraints").value.trim()||"Aucun. Ne présume pas des informations manquantes."),
 "ÉLÉMENTS À PRODUIRE : "+outputs.join(", "),
 "CONTEXTE EXISTANT INES-OS (données sélectionnées uniquement) : "+JSON.stringify(context),
 "PROCÉDURE OBLIGATOIRE :",
 "1. Commence par identifier les informations réellement nécessaires pour concevoir un plan pertinent. Ne demande pas ce qui est déjà fourni.",
 "2. Pose les questions manquantes dans un questionnaire interactif compact, avec cases à cocher, choix multiples, dates, nombres, échelles et champs libres lorsque l'interface le permet. Regroupe les questions utiles. Les questions doivent être adaptées au domaine et aux réponses précédentes. Autorise les réponses partielles si elles ne bloquent pas la planification.",
 "3. Pour un projet complexe, clarifie notamment le résultat attendu, le niveau de départ, les ressources, le temps disponible, les contraintes, l'échéance et les critères de réussite. Pour les données physiques ou financières, demande les unités et valeurs nécessaires sans les inventer.",
 "4. Après les réponses, décompose le projet en objectifs, sous-objectifs, étapes, tâches, habitudes et indicateurs uniquement parmi les catégories demandées et pertinentes. Distingue les livrables des actions récurrentes. Ajoute des dépendances logiques dans les intitulés ou l'ordre des étapes. Évite les doublons avec le contexte existant.",
 "5. Reste réaliste sur les durées et échéances. Si une date n'est pas connue, utilise null. N'invente aucune donnée personnelle, mesure, disponibilité ou préférence.",
 "6. Avant le résultat final, présente une synthèse lisible du plan pour validation. Après validation, génère le JSON final.",
 "CONTRAT DE SORTIE OBLIGATOIRE :",
 "Le JSON final doit être un objet unique strictement conforme à RFC 8259, valide, sans commentaire, sans Markdown ni bloc de code autour. Utilise les guillemets droits ASCII pour délimiter les clés et les chaînes ; les caractères typographiques restent autorisés à l’intérieur des chaînes. N’omets aucune valeur : utilise null pour une valeur inconnue et [] pour une collection vide. Toutes les propriétés de premier niveau goals, tasks, habits, healthGoals et healthTrackers doivent toujours exister et être des tableaux, y compris les catégories non sélectionnées qui doivent être []. project.title doit être une chaîne non vide. Respecte exactement les noms et types du contrat et n’ajoute aucune propriété.",
 JSON.stringify(contract,null,2),
 "RÈGLES DE COMPATIBILITÉ :",
 "- schemaVersion doit rester 1 ; format doit être INES-OS-PLANNER ; operation doit être append.",
 "- N'utilise que les champs du contrat. Chaque collection doit être un tableau, même vide.",
 "- Les dates doivent exister réellement au calendrier et être au format YYYY-MM-DD ou null ; les heures sont au format HH:MM ou null.",
 "- days est un tableau non vide de nombres entiers uniques de 0 à 6 (dimanche=0, lundi=1, etc.).",
 "- area doit correspondre à un domaine pris en charge : Personnel, Santé, Travail, Création, Relations, Finances ou Apprentissage.",
 "- difficulty et importance sont des entiers de 1 à 4 ; minutes est un entier compris entre 1 et 1440. Privilégie les durées de l’interface : 15, 30, 60, 90 ou 120 minutes.",
 "- Pour un objectif, les sous-étapes sont dans steps. Ne duplique pas les étapes comme tâches indépendantes, sauf si elles doivent aussi exister comme actions autonomes.",
 "- N'ajoute jamais de champs techniques, d'identifiants, de progression ou de récompenses XP : INES-OS les génère.",
 "- operation append signifie ajouter sans écraser les données déjà présentes."
 ].join("\n\n");
 $("plannerPrompt").value=prompt;$("plannerPromptWrap").hidden=false;$("plannerCopyStatus").textContent="Prompt préparé. Copie-le dans ChatGPT.";
};
$("plannerCopy").onclick=async()=>{
 const value=$("plannerPrompt").value;
 try{if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(value);else{$("plannerPrompt").focus();$("plannerPrompt").select();if(!document.execCommand("copy"))throw new Error("Copie indisponible")};$("plannerCopyStatus").textContent="Prompt copié."}
 catch(_){$("plannerPrompt").focus();$("plannerPrompt").select();$("plannerCopyStatus").textContent="Sélectionne le texte puis copie-le manuellement."}
};
function plannerParseJSON(raw){
 let text=String(raw??"").trim().replace(/^\uFEFF/,"");
 if(!text)throw new Error("Colle d’abord un JSON dans le champ d’importation.");
 const inputBytes=typeof TextEncoder!=="undefined"?new TextEncoder().encode(text).length:text.length;
 if(inputBytes>PLANNER_SCHEMA_V1.maxJSONBytes)throw new Error("Le JSON dépasse la taille maximale autorisée de 1 Mo.");
 if(text.startsWith("```")){
  const match=text.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if(!match)throw new Error("Bloc Markdown incomplet. Ferme le bloc de code avant de valider le JSON.");
  text=match[1].trim();
 }
 let parsed;
 try{parsed=JSON.parse(text)}catch(error){
  const detail=error&&error.message?error.message:"syntaxe invalide";
  throw new Error("JSON invalide ("+detail+"). Le contenu n’a pas été modifié automatiquement. Corrige sa syntaxe puis réessaie.");
 }
 if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))throw new Error("Le contenu doit être un objet JSON racine.");
 return parsed;
}
function plannerValidateImport(value){
 const warnings=[];
 const isRecord=v=>!!v&&typeof v==="object"&&!Array.isArray(v);
 if(!isRecord(value))throw new Error("Le JSON doit contenir un objet.");
 let source=value;
 if(Object.prototype.hasOwnProperty.call(value,"inesOsImport")){
  if(Object.keys(value).length!==1)throw new Error("L’enveloppe inesOsImport ne peut contenir aucune autre propriété.");
  source=value.inesOsImport;
 }
 if(!isRecord(source))throw new Error("L’objet INES-OS-PLANNER est absent ou invalide.");
 const p=JSON.parse(JSON.stringify(source));
 if(p.format!==PLANNER_SCHEMA_V1.format||p.schemaVersion!==PLANNER_SCHEMA_V1.version||p.operation!==PLANNER_SCHEMA_V1.operation)throw new Error("Format INES-OS-PLANNER version 1 attendu.");
 const allowedTop=["schemaVersion","format","operation","project",...PLANNER_SCHEMA_V1.collections];
 Object.keys(p).forEach(key=>{if(!allowedTop.includes(key))throw new Error("Propriété de premier niveau non autorisée : "+key+".")});
 const checkFields=(record,allowed,label)=>{
  if(!isRecord(record))throw new Error(label+" doit être un objet.");
  Object.keys(record).forEach(key=>{if(!allowed.includes(key))throw new Error(label+" : propriété non autorisée « "+key+" ».")});
 };
 const textValue=(value,label,max=500)=>{
  if(typeof value!=="string"||!value.trim()||value.length>max)throw new Error(label+" : texte manquant ou trop long.");
  return value.trim();
 };
 const nullableText=(value,label,max=2000)=>{
  if(value===undefined||value===null)return null;
  if(typeof value!=="string"||value.length>max)throw new Error(label+" : texte invalide ou trop long.");
  return value;
 };
 const dateValue=(value,label)=>{
  if(value===undefined||value===null)return null;
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))throw new Error(label+" : date au format YYYY-MM-DD attendue.");
  const parts=value.split("-").map(Number),date=new Date(0);
  date.setUTCHours(0,0,0,0);date.setUTCFullYear(parts[0],parts[1]-1,parts[2]);
  if(date.getUTCFullYear()!==parts[0]||date.getUTCMonth()!==parts[1]-1||date.getUTCDate()!==parts[2])throw new Error(label+" : cette date n’existe pas au calendrier.");
  return value;
 };
 const timeValue=(value,label)=>{
  if(value===undefined||value===null)return null;
  if(typeof value!=="string"||!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))throw new Error(label+" : heure HH:MM invalide.");
  return value;
 };
 const numberValue=(value,label)=>{
  if(value===undefined||value===null)return null;
  let number=value;
  if(typeof number==="string"&&/^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(number.trim())){
   number=Number(number);
   warnings.push(label+" converti depuis une chaîne numérique.");
  }
  if(typeof number!=="number"||!Number.isFinite(number))throw new Error(label+" : nombre fini attendu.");
  return number;
 };
 const domainValue=(value,label)=>{
  if(value===undefined||value===null||value===""){
   warnings.push(label+" non renseigné : domaine Personnel appliqué.");
   return "Personnel";
  }
  if(typeof value!=="string"||!PLANNER_SCHEMA_V1.domains.includes(value))throw new Error(label+" : domaine INES-OS non reconnu.");
  return value;
 };
 const priorityValue=(value,label)=>{
  if(value===undefined||value===null||value===""){
   warnings.push(label+" non renseignée : priorité normale appliquée.");
   return "normal";
  }
  if(typeof value!=="string"||!PLANNER_SCHEMA_V1.priorities.includes(value))throw new Error(label+" : priorité invalide.");
  return value;
 };
 const calibratedInteger=(value,label,allowed,defaultValue)=>{
  if(value===undefined||value===null){
   warnings.push(label+" non renseigné : valeur par défaut "+defaultValue+" appliquée.");
   return defaultValue;
  }
  let number=value;
  if(typeof number==="string"&&/^\d+$/.test(number.trim())){
   number=Number(number);
   warnings.push(label+" converti depuis une chaîne numérique.");
  }
  if(typeof number!=="number"||!Number.isInteger(number)||!allowed.includes(number))throw new Error(label+" : entier autorisé attendu ("+allowed.join(", ")+").");
  return number;
 };
 const minuteValue=(value,label)=>{
  if(value===undefined||value===null){
   warnings.push(label+" non renseignée : 30 minutes appliquées.");
   return 30;
  }
  let number=value;
  if(typeof number==="string"&&/^\d+$/.test(number.trim())){
   number=Number(number);
   warnings.push(label+" convertie depuis une chaîne numérique.");
  }
  if(typeof number!=="number"||!Number.isInteger(number)||number<PLANNER_SCHEMA_V1.minuteMin||number>PLANNER_SCHEMA_V1.minuteMax)throw new Error(label+" : entier compris entre 1 et 1440 attendu.");
  if(!PLANNER_SCHEMA_V1.minutePresets.includes(number))warnings.push(label+" ("+number+" min) ne correspond pas à un choix rapide de l’interface ; la valeur exacte est conservée.");
  return number;
 };
 const normalizeCollection=(value,label)=>{
  if(Array.isArray(value))return value;
  if(isRecord(value)){
   warnings.push(label+" était un objet isolé : conversion en tableau compatible.");
   return [value];
  }
  throw new Error(label+" doit être un tableau.");
 };
 const normalizeTask=(task,label,kind="task")=>{
  checkFields(task,PLANNER_SCHEMA_V1.fields[kind],label);
  const normalized={
   text:textValue(task.text,label),
   area:domainValue(task.area,label+" — domaine"),
   priority:priorityValue(task.priority,label+" — priorité"),
   deadline:dateValue(task.deadline,label+" — échéance"),
   time:timeValue(task.time,label+" — heure"),
   difficulty:calibratedInteger(task.difficulty,label+" — difficulté",PLANNER_SCHEMA_V1.difficulties,2),
   importance:calibratedInteger(task.importance,label+" — importance",PLANNER_SCHEMA_V1.importances,2),
   minutes:minuteValue(task.minutes,label+" — durée")
  };
  return normalized;
 };
 if(!isRecord(p.project))throw new Error("project doit être un objet.");
 checkFields(p.project,PLANNER_SCHEMA_V1.fields.project,"project");
 const normalized={schemaVersion:1,format:PLANNER_SCHEMA_V1.format,operation:PLANNER_SCHEMA_V1.operation,project:{title:textValue(p.project.title,"project.title",1200)}};
 PLANNER_SCHEMA_V1.collections.forEach(key=>{
  if(!Object.prototype.hasOwnProperty.call(p,key))throw new Error("La collection "+key+" est obligatoire, même lorsqu’elle est vide.");
  normalized[key]=normalizeCollection(p[key],key);
  if(normalized[key].length>PLANNER_SCHEMA_V1.maxCollectionItems)throw new Error(key+" dépasse la limite de "+PLANNER_SCHEMA_V1.maxCollectionItems+" éléments.");
 });
 normalized.goals=normalized.goals.map((goal,index)=>{
  const label="Objectif "+(index+1);
  checkFields(goal,PLANNER_SCHEMA_V1.fields.goal,label);
  if(!Object.prototype.hasOwnProperty.call(goal,"steps"))throw new Error(label+" : collection steps obligatoire.");
  let steps=normalizeCollection(goal.steps,label+" — étapes");
  if(steps.length>PLANNER_SCHEMA_V1.maxCollectionItems)throw new Error(label+" : trop d’étapes.");
  const goalArea=domainValue(goal.area,label+" — domaine");
  const normalizedSteps=steps.map((step,j)=>normalizeTask({...step,area:step.area===undefined||step.area===null||step.area===""?goalArea:step.area},label+" — étape "+(j+1),"step"));
  return {name:textValue(goal.name,label),area:goalArea,deadline:dateValue(goal.deadline,label+" — échéance"),steps:normalizedSteps};
 });
 normalized.tasks=normalized.tasks.map((task,index)=>normalizeTask(task,"Action "+(index+1),"task"));
 normalized.habits=normalized.habits.map((habit,index)=>{
  const label="Habitude "+(index+1);
  checkFields(habit,PLANNER_SCHEMA_V1.fields.habit,label);
  let days=habit.days;
  if(Number.isInteger(days)){
   days=[days];warnings.push(label+" — jour unique converti en tableau.");
  }
  if(!Array.isArray(days)||!days.length)throw new Error(label+" : tableau de jours non vide attendu.");
  days=days.map(day=>{
   if(typeof day==="string"&&/^\d+$/.test(day.trim())){warnings.push(label+" — jour converti depuis une chaîne numérique.");day=Number(day)}
   if(!Number.isInteger(day)||day<0||day>6)throw new Error(label+" : les jours doivent être des entiers de 0 à 6.");
   return day;
  });
  const uniqueDays=[...new Set(days)];
  if(uniqueDays.length!==days.length)warnings.push(label+" : les jours répétés ont été dédupliqués.");
  return {name:textValue(habit.name,label),area:domainValue(habit.area,label+" — domaine"),time:timeValue(habit.time,label+" — heure"),days:uniqueDays};
 });
 normalized.healthGoals=normalized.healthGoals.map((goal,index)=>{
  const label="Objectif mesurable "+(index+1);
  checkFields(goal,PLANNER_SCHEMA_V1.fields.healthGoal,label);
  return {
   name:textValue(goal.name,label),
   category:nullableText(goal.category,label+" — catégorie",120),
   unit:nullableText(goal.unit,label+" — unité",80),
   start:numberValue(goal.start,label+" — valeur initiale"),
   current:numberValue(goal.current,label+" — valeur actuelle"),
   target:numberValue(goal.target,label+" — cible"),
   deadline:dateValue(goal.deadline,label+" — échéance"),
   description:nullableText(goal.description,label+" — description",2000)
  };
 });
 normalized.healthTrackers=normalized.healthTrackers.map((tracker,index)=>{
  const label="Indicateur "+(index+1);
  checkFields(tracker,PLANNER_SCHEMA_V1.fields.healthTracker,label);
  if(!["number","duration","scale","text"].includes(tracker.type))throw new Error(label+" : type invalide.");
  return {name:textValue(tracker.name,label),type:tracker.type,unit:nullableText(tracker.unit,label+" — unité",80)};
 });
 const stepCount=normalized.goals.reduce((count,goal)=>count+goal.steps.length,0);
 const totalCount=normalized.goals.length+stepCount+normalized.tasks.length+normalized.habits.length+normalized.healthGoals.length+normalized.healthTrackers.length;
 if(totalCount>PLANNER_SCHEMA_V1.maxTotalItems)throw new Error("Le plan dépasse la limite globale de "+PLANNER_SCHEMA_V1.maxTotalItems+" éléments.");
 return {payload:normalized,warnings};
}
function plannerBuildImport(payload,currentState,now){
 now=now===undefined?Date.now():now;
 const current=currentState&&typeof currentState==="object"?currentState:{};
 const collections=["goals","tasks","habits","healthGoals","healthTrackers","completedGoals","calendarEvents","notes","health"];
 const usedIds=new Set();
 collections.forEach(key=>(Array.isArray(current[key])?current[key]:[]).forEach(item=>{if(item?.id!==undefined)usedIds.add(String(item.id));(Array.isArray(item?.steps)?item.steps:[]).forEach(step=>{if(step?.id!==undefined)usedIds.add(String(step.id))})}));
 ["transactions","savings","completedSavings"].forEach(key=>(Array.isArray(current.finance?.[key])?current.finance[key]:[]).forEach(item=>{if(item?.id!==undefined)usedIds.add(String(item.id))}));
 let idAttempt=0;
 const createId=()=>{
  for(let attempt=0;attempt<PLANNER_SCHEMA_V1.maxTotalItems*3;attempt++){
   const id=now+idAttempt++;
   if(!usedIds.has(String(id))){usedIds.add(String(id));return id}
  }
  throw new Error("Impossible de générer un identifiant unique pour l’import.");
 };
 const newGoals=payload.goals.map(goal=>({
  id:createId(),
  name:goal.name,
  area:goal.area,
  deadline:goal.deadline,
  steps:goal.steps.map(step=>({
   id:createId(),text:step.text,done:false,area:step.area,priority:step.priority,
   deadline:step.deadline,time:step.time,difficulty:step.difficulty,
   importance:step.importance,minutes:step.minutes,createdAt:now
  })),
  createdAt:now,progress:0
 }));
 const newTasks=payload.tasks.map(task=>({
  id:createId(),text:task.text,done:false,createdAt:now,completedAt:null,
  deadline:task.deadline,time:task.time,priority:task.priority,area:task.area,
  difficulty:task.difficulty,importance:task.importance,minutes:task.minutes,
  xpAwarded:false,xpPenaltyApplied:false
 }));
 const newHabits=payload.habits.map(habit=>({
  id:createId(),name:habit.name,area:habit.area,time:habit.time,
  days:[...habit.days],createdAt:now,logs:[],xpAwardedDays:[]
 }));
 const newHealthGoals=payload.healthGoals.map(goal=>({
  id:createId(),name:goal.name,category:goal.category||"Personnalisé",unit:goal.unit||"",
  start:goal.start,current:goal.current,target:goal.target,deadline:goal.deadline,
  description:goal.description||"",createdAt:now,history:[]
 }));
 const newTrackers=payload.healthTrackers.map(tracker=>({
  id:createId(),name:tracker.name,type:tracker.type,unit:tracker.unit||"",
  createdAt:now,history:[]
 }));
 const nextData={
  ...current,
  goals:[...newGoals,...(Array.isArray(current.goals)?current.goals:[])],
  tasks:[...newTasks,...(Array.isArray(current.tasks)?current.tasks:[])],
  habits:[...newHabits,...(Array.isArray(current.habits)?current.habits:[])],
  healthGoals:[...newHealthGoals,...(Array.isArray(current.healthGoals)?current.healthGoals:[])],
  healthTrackers:[...newTrackers,...(Array.isArray(current.healthTrackers)?current.healthTrackers:[])]
 };
 const counts={
  goals:newGoals.length,
  steps:newGoals.reduce((count,goal)=>count+goal.steps.length,0),
  tasks:newTasks.length,
  habits:newHabits.length,
  healthGoals:newHealthGoals.length,
  healthTrackers:newTrackers.length
 };
 return {data:nextData,counts,total:Object.values(counts).reduce((sum,count)=>sum+count,0)};
}
function plannerPersistAtomically(nextData,io){
 if(!io||typeof io.getData!=="function"||typeof io.setData!=="function"||typeof io.getStorage!=="function"||typeof io.setStorage!=="function"||typeof io.removeStorage!=="function"||typeof io.save!=="function")throw new Error("Dépendances de sauvegarde incomplètes.");
 const previousData=io.getData(),previousJSON=JSON.stringify(previousData),previousTime=io.getUpdatedAt();
 const previousRaw=io.getStorage(io.key),previousUpdatedRaw=io.getStorage(io.updatedKey);
 if(io.expectedSnapshot&&(io.expectedSnapshot.localUpdatedAt!==previousTime||io.expectedSnapshot.serialized!==previousJSON))throw new Error("Les données locales ont changé pendant la préparation de l’import. Recommence la vérification.");
 let candidateJSON;
 try{candidateJSON=JSON.stringify(nextData);if(typeof candidateJSON!=="string"||!JSON.parse(candidateJSON))throw new Error("État candidat non sérialisable.")}catch(error){throw new Error("Les nouvelles données ne peuvent pas être enregistrées : "+(error.message||"sérialisation invalide"))}
 try{
  io.setData(nextData);
  if(io.save()!==true)throw new Error("L’enregistrement local a échoué.");
  if(io.getStorage(io.key)!==candidateJSON)throw new Error("La vérification après écriture a échoué.");
  return true;
 }catch(error){
  io.setData(previousData);
  io.setUpdatedAt(previousTime);
  let rollbackError=null;
  try{
   if(io.getStorage(io.key)!==previousRaw){
    if(previousRaw===null)io.removeStorage(io.key);else io.setStorage(io.key,previousRaw);
   }
   if(io.getStorage(io.updatedKey)!==previousUpdatedRaw){if(previousUpdatedRaw===null)io.removeStorage(io.updatedKey);else io.setStorage(io.updatedKey,previousUpdatedRaw)}
  }catch(restoreError){rollbackError=restoreError}
  try{if(typeof io.cancelPending==="function")io.cancelPending()}catch(_){}
  if(rollbackError)throw new Error("Import interrompu : "+(error.message||"échec de sauvegarde")+". Le retour arrière du stockage doit être vérifié : "+(rollbackError.message||"erreur inconnue"));
  throw new Error("Import interrompu : "+(error.message||"échec de sauvegarde")+". L’état précédent a été rétabli.");
 }
}
function plannerCommitImport(nextData,expectedSnapshot){
 if(storageWriteBlocked)throw new Error("L’écriture locale est bloquée pour préserver les données existantes.");
 return plannerPersistAtomically(nextData,{
  key:KEY,
  updatedKey:LOCAL_UPDATED_AT_KEY,
  getData:()=>data,
  setData:value=>{data=value},
  getStorage:key=>localStorage.getItem(key),
  setStorage:(key,value)=>localStorage.setItem(key,value),
  removeStorage:key=>localStorage.removeItem(key),
  getUpdatedAt:()=>localUpdatedAt,
  setUpdatedAt:value=>{localUpdatedAt=value},
  save:()=>save(),
  expectedSnapshot,
  cancelPending:()=>{clearTimeout(cloudSyncTimer);clearTimeout(telegramSyncTimer)}
 });
}
function plannerNormalizeDuplicateKey(value){
 return String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/\s+/g," ");
}
function plannerFindPotentialDuplicates(payload,currentState){
 const state=currentState&&typeof currentState==="object"?currentState:{},warnings=[];
 const duplicate=(label,name,seen)=>{
  const key=plannerNormalizeDuplicateKey(name);
  if(!key)return;
  if(seen.has(key))warnings.push(label+" : « "+name+" » existe déjà ou apparaît plusieurs fois.");
  else seen.add(key);
 };
 const compare=(label,incoming,existing,read)=>{
  const seen=new Set((Array.isArray(existing)?existing:[]).map(read).map(plannerNormalizeDuplicateKey).filter(Boolean));
  incoming.forEach(item=>duplicate(label,read(item),seen));
 };
 compare("Objectif",payload.goals,[...(state.goals||[]),...(state.completedGoals||[])],item=>item?.name);
 compare("Action",payload.tasks,state.tasks,item=>item?.text);
 compare("Habitude",payload.habits,state.habits,item=>item?.name);
 compare("Objectif mesurable",payload.healthGoals,state.healthGoals,item=>item?.name);
 compare("Indicateur",payload.healthTrackers,state.healthTrackers,item=>item?.name);
 const existingGoals=[...(state.goals||[]),...(state.completedGoals||[])];
 payload.goals.forEach(goal=>{
  const matching=existingGoals.find(item=>plannerNormalizeDuplicateKey(item?.name)===plannerNormalizeDuplicateKey(goal.name));
  const seen=new Set((matching?.steps||[]).map(step=>plannerNormalizeDuplicateKey(step?.text)).filter(Boolean));
  goal.steps.forEach(step=>duplicate("Étape de "+goal.name,step.text,seen));
 });
 return warnings.slice(0,20);
}
function plannerImportCounts(payload){
 return {
  goals:payload.goals.length,
  steps:payload.goals.reduce((count,goal)=>count+goal.steps.length,0),
  tasks:payload.tasks.length,
  habits:payload.habits.length,
  healthGoals:payload.healthGoals.length,
  healthTrackers:payload.healthTrackers.length
 };
}
function plannerFormatPreview(payload,normalizations,duplicates){
 const counts=plannerImportCounts(payload),total=Object.values(counts).reduce((sum,value)=>sum+value,0);
 const lines=[
  "Projet : "+payload.project.title,
  "",
  "RÉCAPITULATIF",
  counts.goals+" objectif(s) · "+counts.steps+" étape(s) · "+counts.tasks+" action(s) · "+counts.habits+" habitude(s)",
  counts.healthGoals+" objectif(s) mesurable(s) · "+counts.healthTrackers+" indicateur(s)",
  "Total : "+total+" élément(s)",
  ""
 ];
 const append=(title,items,formatter)=>{
  if(!items.length)return;
  lines.push(title);
  items.slice(0,20).forEach((item,index)=>lines.push("• "+formatter(item,index)));
  if(items.length>20)lines.push("… et "+(items.length-20)+" autre(s).");
  lines.push("");
 };
 append("OBJECTIFS ET ÉTAPES",payload.goals,(goal,index)=>{
  const label=(index+1)+". "+goal.name+" · "+goal.area+" · échéance : "+(goal.deadline||"non définie");
  return label+(goal.steps.length?"\n  "+goal.steps.map(step=>"– "+step.text+" · difficulté "+step.difficulty+"/4 · importance "+step.importance+"/4 · "+step.minutes+" min"+(step.deadline?" · "+step.deadline:"")+(step.time?" à "+step.time:"")).join("\n  "):"");
 });
 append("ACTIONS",payload.tasks,task=>task.text+" · "+task.area+" · priorité "+task.priority+" · difficulté "+task.difficulty+"/4 · importance "+task.importance+"/4 · "+task.minutes+" min"+(task.deadline?" · "+task.deadline:"")+(task.time?" à "+task.time:""));
 const dayNames=["dim.","lun.","mar.","mer.","jeu.","ven.","sam."];
 append("HABITUDES",payload.habits,habit=>habit.name+" · "+habit.area+" · "+habit.days.map(day=>dayNames[day]).join(", ")+(habit.time?" · "+habit.time:""));
 append("OBJECTIFS MESURABLES",payload.healthGoals,goal=>goal.name+(goal.category?" · "+goal.category:"")+(goal.start!==null?" · départ : "+goal.start:"")+(goal.current!==null?" · actuel : "+goal.current:"")+(goal.target!==null?" · cible : "+goal.target:"")+(goal.unit?" "+goal.unit:"")+(goal.deadline?" · "+goal.deadline:"")+(goal.description?" · "+goal.description:""));
 append("INDICATEURS",payload.healthTrackers,tracker=>tracker.name+" · "+tracker.type+(tracker.unit?" · "+tracker.unit:""));
 if(normalizations.length){
  lines.push("NORMALISATIONS DE COMPATIBILITÉ");
  normalizations.slice(0,20).forEach(warning=>lines.push("• "+warning));
  if(normalizations.length>20)lines.push("… et "+(normalizations.length-20)+" autre(s).");
  lines.push("");
 }
 if(duplicates.length){
  lines.push("DOUBLONS POTENTIELS — À VÉRIFIER");
  duplicates.forEach(warning=>lines.push("• "+warning));
  lines.push("Ces éléments ne seront pas supprimés automatiquement : l’opération reste un ajout.");
  lines.push("");
 }else{
  lines.push("Aucun doublon évident détecté.");
  lines.push("");
 }
 lines.push("Aucune donnée n’a encore été modifiée. Vérifie le contenu avant de confirmer l’import.");
 return lines.join("\n");
}
$("plannerValidate").onclick=()=>{
 const preview=$("plannerImportPreview"),apply=$("plannerApply"),status=$("plannerImportStatus");
 plannerPendingImport=null;apply.hidden=true;apply.disabled=false;preview.textContent="";status.textContent="";
 try{
  const sourceText=$("plannerJson").value;
  const parsed=plannerParseJSON(sourceText),validated=plannerValidateImport(parsed),p=validated.payload;
  const counts=plannerImportCounts(p),total=Object.values(counts).reduce((sum,value)=>sum+value,0);
  if(!total)throw new Error("Le JSON ne contient aucun élément à importer.");
  const duplicates=plannerFindPotentialDuplicates(p,data);
  plannerPendingImport={payload:p,warnings:validated.warnings,duplicates,sourceText};
  preview.textContent=plannerFormatPreview(p,validated.warnings,duplicates);
  apply.hidden=false;
  status.textContent="Validation réussie : "+total+" élément(s) prêt(s) à importer"+(validated.warnings.length?" · "+validated.warnings.length+" normalisation(s) signalée(s)":"")+(duplicates.length?" · "+duplicates.length+" doublon(s) potentiel(s)":"")+".";
 }catch(error){
  status.textContent="Import impossible : "+error.message;
 }
};

$("plannerApply").onclick=async()=>{
 const pending=plannerPendingImport,p=pending?.payload,button=$("plannerApply");
 if(!p||button.disabled)return;
 button.disabled=true;
 try{
  if(pending.sourceText!==$("plannerJson").value)throw new Error("Le JSON a changé depuis sa validation. Vérifie-le à nouveau avant l’import.");
  const validated=plannerValidateImport(p),snapshotData=JSON.parse(JSON.stringify(data));
  const snapshot={serialized:JSON.stringify(snapshotData),localUpdatedAt};
  await createLocalRestorePoint("avant importation planificateur",snapshotData);
  if(snapshot.localUpdatedAt!==localUpdatedAt||snapshot.serialized!==JSON.stringify(data))throw new Error("Les données locales ont changé pendant la création du point de restauration. Recommence l’import.");
  const built=plannerBuildImport(validated.payload,snapshotData);
  plannerCommitImport(built.data,snapshot);
  plannerPendingImport=null;button.hidden=true;
  $("plannerImportStatus").textContent="Importation réussie : "+built.total+" élément(s) ajouté(s), dont "+built.counts.steps+" étape(s).";
  $("plannerImportPreview").textContent="Les nouveaux éléments sont enregistrés. Un point de restauration a été créé avant l’import.";
  render();if(currentPage!=="space")page("space");
 }catch(error){
  $("plannerImportStatus").textContent="Importation interrompue : "+error.message;
 }finally{button.disabled=false}
};



/* User-configurable daily sleep and nutrition routines */
if(!data.healthRoutines||typeof data.healthRoutines!=="object"||Array.isArray(data.healthRoutines)){data.healthRoutines={};startupMigrationChanged=true}
if(!data.healthRoutines.sleep||typeof data.healthRoutines.sleep!=="object"||Array.isArray(data.healthRoutines.sleep)){data.healthRoutines.sleep={targetHours:8};startupMigrationChanged=true}
const configuredSleepTarget=Number(data.healthRoutines.sleep.targetHours);
const normalizedSleepTarget=Number.isFinite(configuredSleepTarget)&&configuredSleepTarget>0?Math.min(12,configuredSleepTarget):8;
if(data.healthRoutines.sleep.targetHours!==normalizedSleepTarget){data.healthRoutines.sleep.targetHours=normalizedSleepTarget;startupMigrationChanged=true}
if(!data.healthRoutines.food||typeof data.healthRoutines.food!=="object"||Array.isArray(data.healthRoutines.food)){data.healthRoutines.food={homeMealsTarget:null,fruitVegTarget:null,waterLitersTarget:null};startupMigrationChanged=true}
if(!data.healthRoutineLogs||typeof data.healthRoutineLogs!=="object"||Array.isArray(data.healthRoutineLogs)){data.healthRoutineLogs={};startupMigrationChanged=true}
let sleepDraftHours=null,sleepDraftDay="";
let sleepChartYear=Number(routineToday().slice(0,4));
function routineToday(){return parisCalendarDay(new Date())}
function routineLog(day=routineToday(),create=true){
 const existing=data.healthRoutineLogs[day];
 const l=existing?(create?existing:{...existing,sleep:existing.sleep?{...existing.sleep}:null,food:existing.food?{...existing.food}:null,xpAwards:Array.isArray(existing.xpAwards)?[...existing.xpAwards]:[]}):{sleep:{hours:null,bedtime:"",wakeTime:"",validated:false},food:{homeMeals:0,fruitVeg:0,waterLiters:0,balanced:false},xpAwards:[]};
 if(create&&!existing)data.healthRoutineLogs[day]=l;
 if(!l.sleep)l.sleep={hours:null,bedtime:"",wakeTime:"",validated:false};
 if(typeof l.sleep.validated!=="boolean")l.sleep.validated=l.sleep.hours!==null||!!(l.sleep.bedtime&&l.sleep.wakeTime);
 if(!l.food)l.food={homeMeals:0,fruitVeg:0,waterLiters:0,balanced:false};
 if(!Array.isArray(l.xpAwards))l.xpAwards=[];
 return l;
}
function routineSleepHours(log){const a=log.sleep.bedtime,b=log.sleep.wakeTime;if(a&&b){const [ah,am]=a.split(":").map(Number),[bh,bm]=b.split(":").map(Number);let mins=bh*60+bm-(ah*60+am);if(mins<=0)mins+=1440;return mins/60}const n=Number(log.sleep.hours);return Number.isFinite(n)&&log.sleep.hours!==null?n:null}
function routineSleepIsValidated(log){if(!log||!log.sleep)return false;if(typeof log.sleep.validated==="boolean")return log.sleep.validated;return log.sleep.hours!==null&&log.sleep.hours!==undefined||!!(log.sleep.bedtime&&log.sleep.wakeTime)}
function routineSleepPercent(log){if(!log.sleep.validated)return null;const target=Number(data.healthRoutines.sleep.targetHours),actual=routineSleepHours(log);return target>0&&actual!==null?Math.max(0,Math.min(100,Math.round(actual/target*100))):null}
function routineFoodPercent(log){const g=data.healthRoutines.food;const targets=[Number(g.homeMealsTarget),Number(g.fruitVegTarget),Number(g.waterLitersTarget)];if(!targets.every(n=>Number.isFinite(n)&&n>0))return null;const scores=[Math.min(100,Math.max(0,Number(log.food.homeMeals)||0)/targets[0]*100),Math.min(100,Math.max(0,Number(log.food.fruitVeg)||0)/targets[1]*100),log.food.balanced?100:0,Math.min(100,Math.max(0,Number(log.food.waterLiters)||0)/targets[2]*100)];return Math.round(scores.reduce((a,b)=>a+b,0)/4)}
function routineAwardBothXP(log){const bothId="both:100";if(routineSleepPercent(log)>=100&&routineFoodPercent(log)>=100&&!log.xpAwards.includes(bothId)){log.xpAwards.push(bothId);data.progression.xp=Math.max(0,Number(data.progression.xp)||0)+20;logXP("gain",20,"Sommeil et alimentation : bonus quotidien")}}
function routineReconcileXP(log,kind,desired){const appliedKey=kind+"XpApplied",previous=Number(log[appliedKey])||0,delta=desired-previous;let applied=0;if(delta>0){data.progression.xp=Math.max(0,Number(data.progression.xp)||0)+delta;logXP("gain",delta,kind==="food"?"Alimentation : progression quotidienne":"Sommeil : ajustement de saisie");applied=delta}else if(delta<0){const loss=Math.min(Math.max(0,Number(data.progression.xp)||0),-delta);data.progression.xp=Math.max(0,(Number(data.progression.xp)||0)-loss);if(loss>0)logXP("loss",loss,kind==="food"?"Alimentation : correction de progression":"Sommeil inférieur à l’objectif");applied=-loss}log[appliedKey]=previous+applied;log[kind+"XpDesired"]=desired}
function routineApplyFoodXP(log){const pct=routineFoodPercent(log);if(pct===null)return;const legacy=[{id:"food:50",xp:5},{id:"food:75",xp:10},{id:"food:100",xp:20}];if(!log.foodXpLegacyMigrated){const oldAward=legacy.filter(x=>log.xpAwards.includes(x.id)).reduce((sum,x)=>sum+x.xp,0);if(oldAward>0){const loss=Math.min(Math.max(0,Number(data.progression.xp)||0),oldAward);data.progression.xp=Math.max(0,(Number(data.progression.xp)||0)-loss);if(loss>0)logXP("loss",loss,"Rééquilibrage des anciens bonus Alimentation")}log.xpAwards=log.xpAwards.filter(id=>!legacy.some(x=>x.id===id));log.foodXpLegacyMigrated=true}const desired=(pct>=50?5:0)+(pct>=75?10:0)+(pct>=100?20:0);if(log.foodXpDesired!==desired)routineReconcileXP(log,"food",desired);routineAwardBothXP(log)}
function routineApplySleepXP(log,actual,target,day){if(!Number.isFinite(actual)||!Number.isFinite(target)||target<=0)return;const legacy=[{id:"sleep:50",xp:5},{id:"sleep:75",xp:10},{id:"sleep:100",xp:20}];if(!log.sleepXpLegacyMigrated){const oldAward=legacy.filter(x=>log.xpAwards.includes(x.id)).reduce((sum,x)=>sum+x.xp,0);if(oldAward>0){const loss=Math.min(Math.max(0,Number(data.progression.xp)||0),oldAward);data.progression.xp=Math.max(0,(Number(data.progression.xp)||0)-loss);if(loss>0)logXP("loss",loss,"Rééquilibrage des anciens bonus Sommeil")}log.xpAwards=log.xpAwards.filter(id=>!legacy.some(x=>x.id===id));log.sleepXpLegacyMigrated=true}const desired=actual>=target?20:-Math.max(1,Math.min(20,Math.round((target-actual)/target*20)));if(log.sleepXpDesired!==desired)routineReconcileXP(log,"sleep",desired);routineAwardBothXP(log)}
function routineSetRing(id,pct){const ring=$(id);if(!ring)return;const circumference=2*Math.PI*49;ring.style.strokeDasharray=String(circumference);ring.style.strokeDashoffset=String(circumference*(1-(pct===null?0:pct/100)));ring.classList.toggle("routine-ring-pending",pct===null)}
function formatSleepHours(hours){return Number(hours).toLocaleString("fr-FR",{minimumFractionDigits:Number(hours)%1?1:0,maximumFractionDigits:1})+" h"}
function renderSleepAnnualChart(){
 const yearSelect=$("sleepAnnualYear"),years=new Set([Number(routineToday().slice(0,4))]);
 Object.keys(data.healthRoutineLogs).forEach(day=>{if(/^\d{4}-\d{2}-\d{2}$/.test(day)){const y=Number(day.slice(0,4));if(routineSleepIsValidated(data.healthRoutineLogs[day])&&routineSleepHours(data.healthRoutineLogs[day])!==null)years.add(y)}});
 const sortedYears=[...years].sort((a,b)=>b-a);if(!sortedYears.includes(sleepChartYear))sleepChartYear=sortedYears[0];
 yearSelect.innerHTML=sortedYears.map(y=>'<option value="'+y+'">'+y+'</option>').join("");yearSelect.value=String(sleepChartYear);
 const start=new Date(Date.UTC(sleepChartYear,0,1,12)),end=new Date(Date.UTC(sleepChartYear+1,0,1,12)),days=Math.round((end-start)/86400000),today=routineToday(),goal=Number(data.healthRoutines.sleep.targetHours)||8;
 const records=[];let total=0,count=0;
 for(let i=0;i<days;i++){const d=new Date(start);d.setUTCDate(start.getUTCDate()+i);const key=parisCalendarDay(d),log=data.healthRoutineLogs[key],hours=routineSleepIsValidated(log)?routineSleepHours(log):null;const valid=Number.isFinite(hours)&&hours!==null&&hours>=0&&hours<=24?hours:null;if(valid!==null){total+=valid;count++}records.push({key,hours:valid})}
 $("sleepAnnualAverage").textContent=count?formatSleepHours(total/count):"—";
 $("sleepAnnualCount").textContent=count?count+" nuit(s) enregistrée(s) sur "+days+" jours · Objectif actuel : "+formatSleepHours(goal):"Aucune nuit enregistrée pour cette année.";
 const goalY=142-(Math.min(12,goal)/16*132);
 $("sleepAnnualBars").innerHTML='<div class="sleep-chart-goal-line" style="top:'+goalY+'px" aria-hidden="true"></div>'+records.map(r=>{const h=r.hours===null?0:Math.max(2,Math.min(16,r.hours)/16*132);return '<div class="sleep-chart-day '+(r.hours===null?"empty ":"")+(r.key===today?"today":"")+'" title="'+r.key+' : '+(r.hours===null?"aucune saisie":formatSleepHours(r.hours))+'"><span style="height:'+h+'px"></span></div>'}).join("");
 const monthWidths=Array.from({length:12},(_,m)=>new Date(sleepChartYear,m+1,0).getDate());$("sleepAnnualMonths").style.width=(days*5+4)+"px";$("sleepAnnualMonths").innerHTML=monthWidths.map((n,m)=>'<span style="flex:'+n+'">'+new Date(sleepChartYear,m,1).toLocaleDateString("fr-FR",{month:"short"}).replace(".","")+'</span>').join("");
 const chartScroll=$("sleepChartScroll");if(chartScroll.dataset.positionedYear!==String(sleepChartYear)){const monthIndex=sleepChartYear===Number(routineToday().slice(0,4))?Number(routineToday().slice(5,7))-1:0;const daysBefore=monthWidths.slice(0,monthIndex).reduce((sum,n)=>sum+n,0);chartScroll.scrollLeft=daysBefore*5;chartScroll.dataset.positionedYear=String(sleepChartYear)}
}
function renderHealthRoutines(){
 const day=routineToday(),log=routineLog(day,false),sleepPct=routineSleepPercent(log),foodPct=routineFoodPercent(log),savedHours=routineSleepHours(log),sleepTarget=Number(data.healthRoutines.sleep.targetHours),food=data.healthRoutines.food;
 if(sleepDraftDay!==day||sleepDraftHours===null){sleepDraftDay=day;sleepDraftHours=savedHours??sleepTarget}
 $("sleepRoutineValue").textContent=formatSleepHours(sleepDraftHours);
 $("sleepRoutinePercent").textContent=log.sleep.validated?"Enregistré":"À enregistrer";
 $("sleepRoutineTarget").textContent="Objectif : "+formatSleepHours(sleepTarget);
 $("sleepRoutineValidate").textContent=log.sleep.validated&&savedHours===sleepDraftHours?"Enregistré":"Enregistrer";
 $("sleepRoutineValidate").classList.toggle("is-validated",!!log.sleep.validated&&savedHours===sleepDraftHours);
 $("sleepEntryStatus").textContent=log.sleep.validated?"Durée enregistrée pour aujourd’hui":"Aucune durée enregistrée aujourd’hui";
 routineSetRing("sleepRoutineRing",sleepDraftHours>=sleepTarget?100:Math.max(0,Math.round(sleepDraftHours/sleepTarget*100)));
 $("foodRoutineValue").textContent=foodPct===null?"—":foodPct+" %";
 $("foodRoutinePercent").textContent=foodPct===null?"À configurer":"Progression";
 $("foodRoutineTarget").textContent=foodPct===null?"Définis tes objectifs":"Objectif quotidien";
 routineSetRing("foodRoutineRing",foodPct);
 $("foodHomeMealsCount").textContent=(Number(log.food.homeMeals)||0)+"/"+(food.homeMealsTarget??"—");
 $("foodFruitVegCount").textContent=(Number(log.food.fruitVeg)||0)+"/"+(food.fruitVegTarget??"—");
 $("foodWaterCount").textContent=(Number(log.food.waterLiters)||0).toLocaleString("fr-FR",{maximumFractionDigits:2})+"/"+(food.waterLitersTarget??"—")+" L";
 $("foodRoutineSummary").textContent="Équilibre alimentaire : "+(log.food.balanced?"validé":"à valider");
 $("foodRoutineBalanced").checked=!!log.food.balanced;
 const ff=$("foodRoutineForm");if(!ff.dataset.initialized){ff.elements.homeMealsTarget.value=food.homeMealsTarget??"";ff.elements.fruitVegTarget.value=food.fruitVegTarget??"";ff.elements.waterLitersTarget.value=food.waterLitersTarget??"";ff.dataset.initialized="true"}
 renderSleepAnnualChart();
}
const sleepGoalDialog=$("sleepGoalDialog"),sleepGoalInput=$("sleepGoalInput");function closeSleepGoalDialog(){sleepGoalDialog.hidden=true}$("sleepGoalEdit").onclick=()=>{sleepGoalInput.value=String(Number(data.healthRoutines.sleep.targetHours)||8);sleepGoalDialog.hidden=false;sleepGoalInput.focus()};$("sleepGoalCancel").onclick=closeSleepGoalDialog;sleepGoalDialog.addEventListener("click",e=>{if(e.target===sleepGoalDialog)closeSleepGoalDialog()});$("sleepGoalForm").onsubmit=e=>{e.preventDefault();const value=Number(String(sleepGoalInput.value).trim().replace(",","."));if(!Number.isFinite(value)||value<0.5||value>12||Math.round(value*2)!==value*2){sleepGoalInput.setCustomValidity("Choisis une valeur entre 0,5 et 12 heures, par pas de 30 minutes.");sleepGoalInput.reportValidity();return}sleepGoalInput.setCustomValidity("");data.healthRoutines.sleep.targetHours=value;save();closeSleepGoalDialog();renderHealthRoutines()};
$("foodRoutineForm").onsubmit=e=>{e.preventDefault();const f=e.currentTarget,vals=["homeMealsTarget","fruitVegTarget","waterLitersTarget"].map(k=>Number(f.elements[k].value));if(!vals.every(n=>Number.isFinite(n)&&n>0))return;data.healthRoutines.food={homeMealsTarget:vals[0],fruitVegTarget:vals[1],waterLitersTarget:vals[2]};routineApplyFoodXP(routineLog());save();f.dataset.initialized="";renderHealthRoutines();renderProgression()};
document.querySelectorAll('[data-routine-step="sleep"]').forEach(b=>b.onclick=()=>{const next=sleepDraftHours+Number(b.dataset.delta);sleepDraftHours=Math.max(0,Math.min(24,Math.round(next*2)/2));renderHealthRoutines()});
$("sleepRoutineValidate").onclick=()=>{const day=routineToday(),log=routineLog(day),target=Number(data.healthRoutines.sleep.targetHours)||8;if(!Number.isFinite(sleepDraftHours)||sleepDraftHours<0||sleepDraftHours>24)return;log.sleep.hours=sleepDraftHours;log.sleep.bedtime="";log.sleep.wakeTime="";log.sleep.validated=true;log.sleep.targetHoursAtEntry=target;routineApplySleepXP(log,sleepDraftHours,target,day);save();renderHealthRoutines();renderProgression()};
document.querySelectorAll("[data-food-action]").forEach(b=>{let pressTimer=null,suppressClick=false,longPressFired=false;const adjustFood=(direction)=>{const log=routineLog(),key=b.dataset.foodAction,step=key==="waterLiters"?.25:1,field=key==="homeMeals"?"homeMealsTarget":key==="fruitVeg"?"fruitVegTarget":"waterLitersTarget",cap=direction>0?(Number(data.healthRoutines.food[field])||Infinity):Infinity;log.food[key]=direction>0?Math.min(cap,Math.round(((Number(log.food[key])||0)+step)*100)/100):Math.max(0,Math.round(((Number(log.food[key])||0)-step)*100)/100);routineApplyFoodXP(log);save();renderHealthRoutines();renderProgression()};b.onclick=()=>{if(suppressClick){suppressClick=false;return}adjustFood(1)};b.oncontextmenu=e=>{e.preventDefault();if(longPressFired)return;if(pressTimer){clearTimeout(pressTimer);pressTimer=null}adjustFood(-1)};b.onpointerdown=()=>{longPressFired=false;pressTimer=setTimeout(()=>{longPressFired=true;suppressClick=true;adjustFood(-1);pressTimer=null},650)};["pointerup","pointerleave","pointercancel"].forEach(ev=>b.addEventListener(ev,()=>{if(pressTimer){clearTimeout(pressTimer);pressTimer=null}}))});
$("foodRoutineBalanced").onchange=e=>{const log=routineLog();log.food.balanced=e.target.checked;routineApplyFoodXP(log);save();renderHealthRoutines();renderProgression()};
$("sleepAnnualYear").onchange=e=>{sleepChartYear=Number(e.target.value)||new Date().getFullYear();renderSleepAnnualChart()};
function normalizeJournalData(state){
 if(!state||typeof state!=="object"||Array.isArray(state))return false;
 let changed=false;
 if(!Array.isArray(state.notes)){state.notes=[];return true}
 const reserved=new Set(state.notes.filter(note=>note&&typeof note==="object"&&!Array.isArray(note)&&note.id!==null&&note.id!==undefined&&String(note.id).trim()).map(note=>String(note.id).trim()));
 const used=new Set();
 state.notes.forEach((note,index)=>{
  if(!note||typeof note!=="object"||Array.isArray(note))return;
  const currentId=note.id===null||note.id===undefined?"":String(note.id).trim();
  if(!currentId||used.has(currentId)){
   let candidate="legacy-note-"+index,suffix=0;
   while(used.has(candidate)||reserved.has(candidate))candidate="legacy-note-"+index+"-"+(++suffix);
   note.id=candidate;changed=true;
  }
  used.add(String(note.id));
  if(typeof note.updatedAt!=="number"||!Number.isFinite(note.updatedAt)){
   const createdAt=Number(note.createdAt),parsedDate=Date.parse(note.date||"");
   note.updatedAt=Number.isFinite(createdAt)&&createdAt>0?createdAt:(Number.isFinite(parsedDate)?parsedDate:0);
   changed=true;
  }
 });
 return changed;
}

function healthStableValue(value){
 if(Array.isArray(value))return value.map(healthStableValue);
 if(value&&typeof value==="object"){
  const result={};
  Object.keys(value).sort().forEach(key=>{if(key!=="importedAt"&&value[key]!==undefined)result[key]=healthStableValue(value[key])});
  return result;
 }
 return value;
}
function healthRecordKey(record){return JSON.stringify(healthStableValue(record))}
function normalizeHealthRecords(records){
 const source=Array.isArray(records)?records:[],seen=new Set(),result=[];
 source.forEach(record=>{
  if(!record||typeof record!=="object"||Array.isArray(record)){result.push(record);return}
  const key=healthRecordKey(record);
  if(seen.has(key))return;
  seen.add(key);result.push(record);
 });
 return result.sort((a,b)=>String(a?.date||"").localeCompare(String(b?.date||"")));
}
function normalizeHealthData(state){
 if(!state||typeof state!=="object"||Array.isArray(state))return false;
 let changed=false;
 if(!Array.isArray(state.health)){state.health=[];changed=true}
 if(!Array.isArray(state.healthGoals)){state.healthGoals=[];changed=true}
 if(!Array.isArray(state.healthTrackers)){state.healthTrackers=[];changed=true}
 const normalized=normalizeHealthRecords(state.health);
 if(JSON.stringify(normalized)!==JSON.stringify(state.health)){state.health=normalized;changed=true}
 state.healthGoals.forEach(goal=>{
  if(!goal||typeof goal!=="object"||Array.isArray(goal))return;
  const inferred=Number.isFinite(Number(goal.start))&&goal.start!==null&&Number.isFinite(Number(goal.target))&&goal.target!==null&&Number(goal.target)<Number(goal.start)?"decrease":"increase";
  if(!["increase","decrease"].includes(goal.direction)){goal.direction=inferred;changed=true}
  if(!Array.isArray(goal.history)){goal.history=[];changed=true}
 });
 return changed;
}
function healthNumber(v){if(v===null||v===undefined||v==="")return null;const n=Number(v);return Number.isFinite(n)?n:null}
function healthGoalDirection(g){return g?.direction==="decrease"?"decrease":"increase"}
function healthGoalDirectionMatches(g){
 const start=healthNumber(g?.start),target=healthNumber(g?.target);
 if(start===null||target===null||start===target)return true;
 return healthGoalDirection(g)==="decrease"?target<start:target>start;
}
function healthGoalIsAchieved(g){
 const target=healthNumber(g?.target),current=healthNumber(g?.current);
 if(target===null||current===null||!healthGoalDirectionMatches(g))return false;
 return healthGoalDirection(g)==="decrease"?current<=target:current>=target;
}
function healthGoalProgress(g){
 const target=healthNumber(g?.target),current=healthNumber(g?.current);
 if(target===null||current===null)return null;
 const direction=healthGoalDirection(g),start=healthNumber(g?.start);
 if(start!==null){
  const span=direction==="decrease"?start-target:target-start;
  if(span<=0)return null;
  const progress=direction==="decrease"?(start-current)/span:(current-start)/span;
  return Math.max(0,Math.min(100,Math.round(progress*100)));
 }
 if(direction==="decrease")return null;
 if(target<=0)return null;
 return Math.max(0,Math.min(100,Math.round(current/target*100)));
}
function healthGoalAppliedXP(g){
 if(!g?.xpAwarded)return 0;
 const amount=Number(g.xpAwardedAmount);
 return Number.isFinite(amount)&&amount>=0?amount:60;
}
function healthGoalReconcileXP(g,reason){
 const applied=healthGoalAppliedXP(g);
 if(!g.xpAwarded&&healthGoalIsAchieved(g)){
  const reward=60;
  data.progression.xp=Math.max(0,Number(data.progression.xp)||0)+reward;
  g.xpAwarded=true;g.xpAwardedAmount=reward;g.xpAwardReversed=false;
  logXP("gain",reward,"Objectif Santé atteint : "+g.name);
  return reward;
 }
 if(applied>0&&!healthGoalIsAchieved(g)){
  const loss=Math.min(Math.max(0,Number(data.progression.xp)||0),applied);
  data.progression.xp=Math.max(0,(Number(data.progression.xp)||0)-loss);
  if(loss>0)logXP("loss",loss,reason||"Correction d’un objectif Santé : "+g.name);
  g.xpAwardedAmount=0;g.xpAwardReversed=true;
  return -loss;
 }
 return 0;
}
function healthGoalRevokeXP(g,reason){
 const applied=healthGoalAppliedXP(g);
 if(applied<=0)return 0;
 const loss=Math.min(Math.max(0,Number(data.progression.xp)||0),applied);
 data.progression.xp=Math.max(0,(Number(data.progression.xp)||0)-loss);
 if(loss>0)logXP("loss",loss,reason||"Suppression d’un objectif Santé : "+g.name);
 g.xpAwardedAmount=0;g.xpAwardReversed=true;
 return loss;
}
function healthPromptNumber(label,current){
 const raw=prompt(label,current===null||current===undefined?"":String(current));
 if(raw===null)return {cancelled:true,value:null};
 const value=raw.trim();
 if(!value)return {cancelled:false,value:null};
 const parsed=Number(value.replace(",","."));
 return {cancelled:false,value:Number.isFinite(parsed)?parsed:NaN};
}
function renderHealthGoals(){
 $("healthGoalList").innerHTML=data.healthGoals.map((g,i)=>{const pct=healthGoalProgress(g);return '<div class="card goal"><strong>'+safe(g.name)+'</strong><div class="goal-meta"><small>'+safe(g.category||"Personnalisé")+(g.unit?" · "+safe(g.unit):"")+'</small>'+(pct===null?"":'<b>'+pct+' %</b>')+'</div>'+(g.description?'<p class="muted">'+safe(g.description)+'</p>':"")+'<div class="health-goal-values"><span>Départ : '+(g.start??"—")+'</span><span>Actuel : '+(g.current??"—")+'</span><span>Cible : '+(g.target??"—")+'</span></div>'+(pct===null?"":'<div class="health-goal-progress" role="progressbar" aria-label="Progression de l’objectif" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+pct+'"><span style="width:'+pct+'%"></span></div>')+'<small class="muted">'+(g.deadline?"Échéance : "+new Date(g.deadline+"T12:00:00").toLocaleDateString("fr-FR"):"Sans échéance")+'</small><form class="health-log-form" data-health-goal-log="'+i+'"><input name="value" type="number" step="any" placeholder="Nouvelle mesure" required><button type="submit">Actualiser</button></form><div class="goal-actions"><button type="button" data-health-goal-history="'+i+'">Historique ('+(g.history||[]).length+')</button><button type="button" data-health-goal-edit="'+i+'">Modifier</button><button type="button" data-health-goal-delete="'+i+'">Supprimer</button></div></div>'}).join("")||'<p class="health-empty">Aucun objectif. Crée un objectif prédéfini ou entièrement personnalisé.</p>';
 document.querySelectorAll("[data-health-goal-log]").forEach(f=>f.onsubmit=e=>{e.preventDefault();const g=data.healthGoals[Number(f.dataset.healthGoalLog)],v=Number(new FormData(f).get("value"));if(!g||!Number.isFinite(v))return;g.current=v;if(!Array.isArray(g.history))g.history=[];g.history.push({value:v,date:Date.now()});healthGoalReconcileXP(g,"Correction d’une mesure Santé : "+g.name);save();renderHealthGoals();renderProgression()});
 document.querySelectorAll("[data-health-goal-history]").forEach(b=>b.onclick=()=>{const g=data.healthGoals[Number(b.dataset.healthGoalHistory)];if(g)alert((g.history||[]).map(x=>new Date(x.date).toLocaleDateString("fr-FR")+" : "+x.value+(g.unit?" "+g.unit:"")).join("\n")||"Aucune mesure enregistrée.")});
 document.querySelectorAll("[data-health-goal-edit]").forEach(b=>b.onclick=()=>{
  const g=data.healthGoals[Number(b.dataset.healthGoalEdit)];if(!g)return;
  const n=prompt("Nom de l’objectif :",g.name);if(n===null||!n.trim())return;
  const d=prompt("Description :",g.description||"");if(d===null)return;
  const direction=prompt("Direction : increase (augmenter) ou decrease (diminuer) :",healthGoalDirection(g));
  if(direction===null)return;
  const normalizedDirection=direction.trim().toLowerCase();
  if(!["increase","decrease","augmenter","diminuer","hausse","baisse"].includes(normalizedDirection)){alert("Direction invalide.");return}
  const start=healthPromptNumber("Valeur initiale (laisser vide pour aucune) :",g.start);
  if(start.cancelled||Number.isNaN(start.value))return;
  const target=healthPromptNumber("Valeur cible (laisser vide pour aucune) :",g.target);
  if(target.cancelled||Number.isNaN(target.value))return;
  const current=healthPromptNumber("Valeur actuelle (laisser vide pour aucune) :",g.current);
  if(current.cancelled||Number.isNaN(current.value))return;
  const nextDirection=["decrease","diminuer","baisse"].includes(normalizedDirection)?"decrease":"increase";
  if(start.value!==null&&target.value!==null&&start.value!==target.value&&((nextDirection==="increase"&&target.value<start.value)||(nextDirection==="decrease"&&target.value>start.value))){alert("La cible doit être supérieure au départ pour une progression croissante, ou inférieure pour une progression décroissante.");return}
  const previousCurrent=g.current;
  g.name=n.trim();g.description=d.trim();
  g.direction=nextDirection;
  g.start=start.value;g.target=target.value;g.current=current.value;
  if(g.current!==previousCurrent&&g.current!==null){if(!Array.isArray(g.history))g.history=[];g.history.push({value:g.current,date:Date.now(),source:"manual-edit"})}
  healthGoalReconcileXP(g,"Révision de l’objectif Santé : "+g.name);
  save();renderHealthGoals();renderProgression();
 });
 document.querySelectorAll("[data-health-goal-delete]").forEach(b=>b.onclick=()=>{
  const i=Number(b.dataset.healthGoalDelete),g=data.healthGoals[i];if(!g)return;
  if(confirm("Supprimer cet objectif et son historique ? Les XP encore attribués seront annulés.")){
   healthGoalRevokeXP(g,"Suppression d’un objectif Santé : "+g.name);
   data.healthGoals.splice(i,1);save();renderHealthGoals();renderProgression();
  }
 });
}
function renderHealthTrackers(){
 $("healthTrackerList").innerHTML=data.healthTrackers.map((t,i)=>{const last=(t.history||[])[(t.history||[]).length-1];return '<div class="card goal"><strong>'+safe(t.name)+'</strong><div class="goal-meta"><small>'+({number:"Nombre",duration:"Durée",scale:"Échelle 1–10",text:"Observation libre"}[t.type]||"Personnalisé")+(t.unit?" · "+safe(t.unit):"")+'</small><b>'+(last?safe(last.value)+(t.unit?" "+safe(t.unit):""):"Aucune saisie")+'</b></div><form class="health-log-form" data-health-tracker-log="'+i+'"><input name="value" '+(t.type==="text"?'type="text"':'type="number" step="any"')+' '+(t.type==="scale"?'min="1" max="10"':'')+' placeholder="'+(t.type==="text"?"Nouvelle observation":"Nouvelle valeur")+'" required><button type="submit">Enregistrer</button></form><div class="goal-actions"><button type="button" data-health-tracker-history="'+i+'">Historique ('+(t.history||[]).length+')</button><button type="button" data-health-tracker-edit="'+i+'">Modifier</button><button type="button" data-health-tracker-delete="'+i+'">Supprimer</button></div></div>'}).join("")||'<p class="health-empty">Aucun indicateur personnalisé. Suis une mesure, une durée, une échelle ou une observation libre.</p>';
 document.querySelectorAll("[data-health-tracker-log]").forEach(f=>f.onsubmit=e=>{e.preventDefault();const t=data.healthTrackers[Number(f.dataset.healthTrackerLog)];if(!t)return;const raw=new FormData(f).get("value"),v=t.type==="text"?String(raw).trim():Number(raw);if(v===""||(t.type!=="text"&&!Number.isFinite(v))||(t.type==="scale"&&(v<1||v>10)))return;if(!Array.isArray(t.history))t.history=[];t.history.push({value:v,date:Date.now()});save();renderHealthTrackers()});
 document.querySelectorAll("[data-health-tracker-history]").forEach(b=>b.onclick=()=>{const t=data.healthTrackers[Number(b.dataset.healthTrackerHistory)];if(t)alert((t.history||[]).map(x=>new Date(x.date).toLocaleString("fr-FR")+" : "+x.value+(t.unit?" "+t.unit:"")).join("\n")||"Aucune saisie enregistrée.")});
 document.querySelectorAll("[data-health-tracker-edit]").forEach(b=>b.onclick=()=>{const t=data.healthTrackers[Number(b.dataset.healthTrackerEdit)];if(!t)return;const n=prompt("Nom de l’indicateur :",t.name);if(n===null||!n.trim())return;const u=prompt("Unité :",t.unit||"");if(u===null)return;t.name=n.trim();t.unit=u.trim();save();renderHealthTrackers()});
 document.querySelectorAll("[data-health-tracker-delete]").forEach(b=>b.onclick=()=>{const i=Number(b.dataset.healthTrackerDelete);if(confirm("Supprimer cet indicateur et son historique ?")){data.healthTrackers.splice(i,1);save();renderHealthTrackers()}});
}
$("healthGoalForm").onsubmit=e=>{
 e.preventDefault();
 const name=$("healthGoalName").value.trim();if(!name)return;
 const start=$("healthGoalStart").value===""?null:Number($("healthGoalStart").value),target=$("healthGoalTarget").value===""?null:Number($("healthGoalTarget").value);
 if((start!==null&&!Number.isFinite(start))||(target!==null&&!Number.isFinite(target))){alert("Les valeurs initiale et cible doivent être numériques.");return}
 const direction=$("healthGoalDirection").value==="decrease"?"decrease":"increase";
 if(start!==null&&target!==null&&start!==target&&((direction==="increase"&&target<start)||(direction==="decrease"&&target>start))){alert("La cible doit être supérieure au départ pour une progression croissante, ou inférieure pour une progression décroissante.");return}
 data.healthGoals.unshift({id:Date.now()+Math.random(),name,category:$("healthGoalCategory").value,unit:$("healthGoalUnit").value.trim(),direction,start,target,current:start,deadline:$("healthGoalDeadline").value||null,description:$("healthGoalDescription").value.trim(),createdAt:Date.now(),history:start===null?[]:[{value:start,date:Date.now(),source:"baseline"}]});
 e.target.reset();save();renderHealthGoals();
};
$("healthTrackerForm").onsubmit=e=>{e.preventDefault();const name=$("healthTrackerName").value.trim();if(!name)return;data.healthTrackers.unshift({id:Date.now()+Math.random(),name,type:$("healthTrackerType").value,unit:$("healthTrackerUnit").value.trim(),createdAt:Date.now(),history:[]});e.target.reset();save();renderHealthTrackers()};
function renderHealth(){
 renderHealthRoutines();renderHealthGoals();renderHealthTrackers();
 const latest=data.health.length?data.health[data.health.length-1]:null;
 $("healthStatus").textContent=latest?"● IMPORTÉ":"● EN ATTENTE";
 $("healthUpdated").textContent=latest?"Dernière importation : "+new Date(latest.importedAt).toLocaleString("fr-FR"):"Aucune importation effectuée.";
 if(!latest){$("healthMetrics").innerHTML='<div class="card wide health-empty">Aucune donnée pour le moment. La prochaine étape sera de configurer le Raccourci iOS qui transmettra les mesures sélectionnées.</div>';return}
 const labels=[["Pas","steps","pas"],["Distance","walkingDistanceKm","km"],["Calories actives","activeCalories","kcal"],["Exercice","exerciseMinutes","min"],["Sommeil","sleepHours","h"],["FC au repos","restingHeartRate","bpm"],["Entraînements","workouts",""]];
 $("healthMetrics").innerHTML=labels.map(([label,key,unit])=>{let v=latest[key];if(key==="workouts"&&Array.isArray(v))v=v.length;const n=healthNumber(v);return '<div class="card"><span class="stat">'+label+'</span><strong class="health-value">'+(n===null?"—":(Number.isInteger(n)?n:n.toFixed(1)))+'<span class="health-unit">'+unit+'</span></strong></div>'}).join("")+'<div class="card wide health-date">Date des mesures : '+safe(latest.date||"Non précisée")+'</div>';
}
$("healthHelpToggle").onclick=()=>{const panel=$("healthGuide");const open=panel.hidden;panel.hidden=!open;$("healthHelpToggle").setAttribute("aria-expanded",String(open));$("healthHelpToggle").setAttribute("aria-label",open?"Masquer le tutoriel":"Afficher le tutoriel");};
$("healthImport").onchange=async e=>{
 const file=e.target.files&&e.target.files[0];if(!file)return;
 try{
  const parsed=JSON.parse(await file.text());
  const rows=Array.isArray(parsed)?parsed:(Array.isArray(parsed.days)?parsed.days:(parsed.data?[parsed.data]:[parsed]));
  const valid=rows.filter(r=>r&&typeof r==="object"&&["steps","walkingDistanceKm","activeCalories","exerciseMinutes","sleepHours","restingHeartRate","workouts","date"].some(k=>k in r));
  if(!valid.length)throw new Error("Format non reconnu. Le fichier doit contenir au moins une mesure prise en charge.");
  const importedAt=Date.now(),previousHealth=data.health;
  const base=normalizeHealthRecords(previousHealth);
  const merged=normalizeHealthRecords([...base,...valid.map(r=>({...r,importedAt}))]);
  const added=Math.max(0,merged.length-base.length),ignored=valid.length-added;
  data.health=merged;
  if(!save()){data.health=previousHealth;throw new Error("Le stockage local a refusé l’import. Les données précédentes ont été conservées.")}
  renderHealth();
  $("healthUpdated").textContent="Dernière importation : "+new Date(importedAt).toLocaleString("fr-FR")+" · "+added+" ajoutée(s), "+ignored+" doublon(s) ignoré(s)";
 }catch(err){alert("Import impossible : "+err.message)}
 e.target.value="";
};

const LOCAL_RESTORE_POINT_KEY=KEY+"-restore-point-v1";
const RESTORE_POINT_DB_NAME="ines-os-recovery-points-v1";
const RESTORE_POINT_LIMIT=3;
async function backupDigest(value){
 if(!globalThis.crypto?.subtle)return null;
 const bytes=new TextEncoder().encode(JSON.stringify(value));
 const hash=await globalThis.crypto.subtle.digest("SHA-256",bytes);
 return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("");
}
async function buildBackupEnvelope(snapshot){
 const digest=await backupDigest(snapshot);
 return {app:"INES-OS",schemaVersion:digest?2:1,exportedAt:new Date().toISOString(),...(digest?{integrity:{algorithm:"SHA-256",digest}}:{}),data:snapshot};
}
function downloadJSON(value,filename){
 const blob=new Blob([JSON.stringify(value,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function openRestorePointDB(){
 return new Promise((resolve,reject)=>{
  if(!window.indexedDB){reject(new Error("IndexedDB indisponible"));return}
  let request;
  try{request=window.indexedDB.open(RESTORE_POINT_DB_NAME,1)}catch(error){reject(error);return}
  request.onupgradeneeded=()=>{
   const db=request.result;
   if(!db.objectStoreNames.contains("points"))db.createObjectStore("points",{keyPath:"id"});
  };
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error||new Error("Ouverture de la base de récupération impossible"));
  request.onblocked=()=>reject(new Error("La base de récupération est bloquée par un autre onglet"));
 });
}
function sortRestorePoints(points){return points.sort((a,b)=>(Date.parse(b.createdAt)||0)-(Date.parse(a.createdAt)||0))}
async function listLocalRestorePoints(){
 try{
  const db=await openRestorePointDB();
  const points=await new Promise((resolve,reject)=>{
   const tx=db.transaction("points","readonly"),request=tx.objectStore("points").getAll();
   request.onsuccess=()=>resolve(request.result||[]);
   request.onerror=()=>reject(request.error||new Error("Lecture des points de récupération impossible"));
   tx.onabort=()=>reject(tx.error||new Error("Lecture des points de récupération interrompue"));
  });
  db.close();
  const legacy=storageGet(LOCAL_RESTORE_POINT_KEY);
  if(legacy){try{const parsed=JSON.parse(legacy),legacyPoints=Array.isArray(parsed)?parsed:[parsed];legacyPoints.forEach(point=>{if(point&&point.id&&!points.some(x=>x.id===point.id))points.push(point)})}catch(_){}}
  return sortRestorePoints(points).slice(0,RESTORE_POINT_LIMIT);
 }catch(error){
  const raw=storageGet(LOCAL_RESTORE_POINT_KEY);
  if(!raw)return [];
  try{const parsed=JSON.parse(raw);return sortRestorePoints(Array.isArray(parsed)?parsed:[parsed]).slice(0,RESTORE_POINT_LIMIT)}catch(_){return []}
 }
}
async function storeLocalRestorePoint(point){
 try{
  const db=await openRestorePointDB();
  await new Promise((resolve,reject)=>{
   const tx=db.transaction("points","readwrite"),store=tx.objectStore("points");
   store.put(point);
   const request=store.getAll();
   request.onsuccess=()=>{
    const old=sortRestorePoints(request.result||[]).slice(RESTORE_POINT_LIMIT);
    old.forEach(item=>store.delete(item.id));
   };
   request.onerror=()=>reject(request.error||new Error("Écriture du point de récupération impossible"));
   tx.oncomplete=resolve;
   tx.onerror=()=>reject(tx.error||new Error("Écriture du point de récupération impossible"));
   tx.onabort=()=>reject(tx.error||new Error("Écriture du point de récupération interrompue"));
  });
  db.close();
 }catch(error){
  try{
   const raw=storageGet(LOCAL_RESTORE_POINT_KEY),parsed=raw?JSON.parse(raw):[],points=Array.isArray(parsed)?parsed:(parsed&&parsed.id?[parsed]:[]);
   points.unshift(point);
   const ordered=sortRestorePoints(points);let stored=false,lastError=error;
   for(let count=Math.min(RESTORE_POINT_LIMIT,ordered.length);count>=1;count--){
    try{localStorage.setItem(LOCAL_RESTORE_POINT_KEY,JSON.stringify(ordered.slice(0,count)));stored=true;break}
    catch(storageError){lastError=storageError}
   }
   if(!stored)throw lastError;
  }catch(storageError){throw new Error("Impossible de créer un point de récupération local : "+(storageError.message||error.message))}
 }
}
async function refreshRestorePointUI(){
 const points=await listLocalRestorePoints(),select=$("restorePointSelect"),status=$("restorePointStatus");
 select.replaceChildren();
 points.forEach(point=>{
  const option=document.createElement("option");
  option.value=point.id;
  option.textContent=new Date(point.createdAt).toLocaleString("fr-FR")+" — "+String(point.reason||"Point automatique");
  select.appendChild(option);
 });
 const available=points.length>0;
 select.hidden=!available;
 $("exportRestorePoint").hidden=!available;
 $("restoreRestorePoint").hidden=!available;
 status.hidden=!available;
 status.textContent=available?points.length+" point(s) de récupération conservé(s), maximum "+RESTORE_POINT_LIMIT+".":"";
}
async function createLocalRestorePoint(reason,snapshotOverride){
 const raw=storageGet(KEY);
 let snapshot=snapshotOverride;
 if(snapshot===undefined){try{snapshot=raw===null?JSON.parse(JSON.stringify(data)):JSON.parse(raw)}catch(_){snapshot=JSON.parse(JSON.stringify(data))}}
 const point={id:globalThis.crypto?.randomUUID?.()||Date.now()+"-"+Math.random().toString(36).slice(2),app:"INES-OS",schemaVersion:2,kind:"local-restore-point",reason,createdAt:new Date().toISOString(),data:JSON.parse(JSON.stringify(snapshot))};
 await storeLocalRestorePoint(point);
 await refreshRestorePointUI();
 return point;
}
async function selectedLocalRestorePoint(){
 const points=await listLocalRestorePoints();
 return points.find(point=>point.id===$("restorePointSelect").value)||points[0]||null;
}
$("exportRestorePoint").onclick=async()=>{
 try{
  const point=await selectedLocalRestorePoint();
  if(!point){$("backupStatus").textContent="Aucun point de restauration local disponible.";return}
  const backup=await buildBackupEnvelope(point.data);
  downloadJSON(backup,"ines-os-restore-point-"+parisCalendarDay()+".json");
  $("backupStatus").textContent="Point de restauration exporté ("+point.reason+").";
 }catch(error){$("backupStatus").textContent="Export du point de restauration impossible : "+error.message}
};
$("restoreRestorePoint").onclick=async()=>{
 const point=await selectedLocalRestorePoint();
 if(!point){$("backupStatus").textContent="Aucun point de restauration local disponible.";return}
 if(!confirm("Restaurer le point du "+new Date(point.createdAt).toLocaleString("fr-FR")+" ? Un nouveau point sera créé avec l’état actuel avant le retour arrière."))return;
 let previous,previousData,previousTime;
 try{
  const restored=normalizeBackupPayload(point.data);
  previous=localStorage.getItem(KEY);previousData=JSON.parse(JSON.stringify(data));previousTime=localUpdatedAt;
  await createLocalRestorePoint("avant retour arrière",previousData);
  if(localUpdatedAt!==previousTime||JSON.stringify(data)!==JSON.stringify(previousData))throw new Error("Les données locales ont changé pendant la création du point de sécurité. Le retour arrière a été interrompu.");
  data=restored;
  if(!save())throw new Error("L’enregistrement local a échoué.");
  render();
  $("backupStatus").textContent="Point de restauration appliqué. L’état précédent reste conservé dans l’historique.";
 }catch(error){
  if(previousData!==undefined){
   data=previousData;localUpdatedAt=previousTime;
   try{if(previous===null)localStorage.removeItem(KEY);else localStorage.setItem(KEY,previous);localStorage.setItem(LOCAL_UPDATED_AT_KEY,previousTime)}catch(_){}
  }
  $("backupStatus").textContent="Retour arrière impossible : "+error.message;
 }
};
$("export").onclick=async()=>{
 const button=$("export");button.disabled=true;
 try{
  const snapshot=JSON.parse(JSON.stringify(data)),backup=await buildBackupEnvelope(snapshot);
  downloadJSON(backup,"ines-os-backup-"+parisCalendarDay()+".json");
  $("backupStatus").textContent="Sauvegarde complète créée : "+new Date().toLocaleString("fr-FR")+(backup.integrity?" · intégrité SHA-256 incluse":" · empreinte non disponible dans ce navigateur");
 }catch(error){$("backupStatus").textContent="Export impossible : "+error.message}
 finally{button.disabled=false}
};
refreshRestorePointUI().catch(error=>{$("restorePointStatus").hidden=false;$("restorePointStatus").textContent="Historique local indisponible : "+error.message});
setTimeout(telegramSync,2500);setInterval(telegramSync,30000);
$("telegramGenerateCode").onclick=async()=>{
 const button=$("telegramGenerateCode"),status=$("telegramLinkStatus");
 button.disabled=true;status.textContent="Génération du code…";
 try{
  const response=await fetch("https://ines-os-api.6hh7gb2bdv.workers.dev/api/telegram/pairing",{method:"POST",headers:{"content-type":"application/json"},body:"{}"});
  const result=await response.json();
  if(!response.ok||!result.ok)throw new Error(result.error||"Impossible de générer le code.");
  if(!/^[a-f0-9]{32}$/.test(result.accountId||""))throw new Error("Identifiant de synchronisation manquant. Réessaie dans quelques instants.");
  localStorage.setItem("ines-os-telegram-account-v1",result.accountId);
  status.innerHTML="";
  const code=document.createElement("strong");code.textContent=result.code;code.style.cssText="display:block;font-size:25px;letter-spacing:.16em;margin:12px 0";
  const instruction=document.createElement("div");instruction.textContent="Dans Telegram, ouvre ton bot et envoie : /start "+result.code;
  const expiry=document.createElement("div");expiry.className="muted";expiry.style.marginTop="8px";expiry.textContent="Valable jusqu’à "+new Date(result.expiresAt).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"});
  status.append(code,instruction,expiry);
  if(navigator.clipboard?.writeText)navigator.clipboard.writeText("/start "+result.code).catch(()=>{});
 }catch(error){status.textContent="Erreur : "+error.message}
 finally{button.disabled=false}
};
function normalizeBackupPayload(payload){
 if(!payload||typeof payload!=="object"||Array.isArray(payload))throw new Error("Ce fichier ne contient pas une sauvegarde INES-OS valide.");
 const restored=JSON.parse(JSON.stringify(payload));
 const arrayKeys=["tasks","goals","completedGoals","habits","calendarEvents","notes","health","healthGoals","healthTrackers","attributeHistory"];
 for(const key of arrayKeys){
  if(restored[key]===undefined)restored[key]=[];
  else if(!Array.isArray(restored[key]))throw new Error("Le contenu « "+key+" » est invalide. Aucune donnée n’a été modifiée.");
 }
 normalizeJournalData(restored);
 normalizeHealthData(restored);
 for(const key of ["progression","finance","healthRoutines","healthRoutineLogs"]){
  if(restored[key]===undefined||restored[key]===null){
   if(key==="progression")restored[key]={xp:0,cycleStart:parisCalendarDay(),events:[]};
   else if(key==="finance")restored[key]={transactions:[],savings:[],completedSavings:[]};
   else restored[key]={};
  }else if(typeof restored[key]!=="object"||Array.isArray(restored[key]))throw new Error("Le contenu « "+key+" » est invalide. Aucune donnée n’a été modifiée.");
 }
 for(const key of ["transactions","savings","completedSavings"]){
  if(restored.finance[key]===undefined)restored.finance[key]=[];
  else if(!Array.isArray(restored.finance[key]))throw new Error("Le contenu « finance."+key+" » est invalide. Aucune donnée n’a été modifiée.");
 }
 normalizeFinanceData(restored.finance);
 if(restored.progression.events===undefined)restored.progression.events=[];
 else if(!Array.isArray(restored.progression.events))throw new Error("Le contenu « progression.events » est invalide. Aucune donnée n’a été modifiée.");
 if(restored.progression.xp===undefined)restored.progression.xp=0;
 else if(!Number.isFinite(restored.progression.xp))throw new Error("La progression XP est invalide. Aucune donnée n’a été modifiée.");
 if(restored.attributeHistoryInitialized!==undefined&&typeof restored.attributeHistoryInitialized!=="boolean")throw new Error("Le marqueur d’historique des attributs est invalide.");
 return restored;
}
$("exportCloudConflict").onclick=exportCloudConflict;
if(storageGet(CLOUD_CONFLICT_KEY))$("exportCloudConflict").hidden=false;
async function readBackupEnvelope(parsed){
 if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))throw new Error("Fichier JSON invalide.");
 let payload=parsed,version=0,exportedAt=null;
 if(Object.prototype.hasOwnProperty.call(parsed,"app")){
  if(!["INES-OS","LifeOS"].includes(parsed.app))throw new Error("Cette sauvegarde ne provient pas d’INES-OS.");
  version=Number(parsed.schemaVersion);
  if(!Number.isInteger(version)||version<1||version>2)throw new Error("Version de sauvegarde non prise en charge : "+String(parsed.schemaVersion)+".");
  if(!Object.prototype.hasOwnProperty.call(parsed,"data"))throw new Error("Le contenu de la sauvegarde est absent.");
  payload=parsed.data;exportedAt=parsed.exportedAt||null;
  if(version>=2){
   if(!parsed.integrity||parsed.integrity.algorithm!=="SHA-256"||typeof parsed.integrity.digest!=="string"||! /^[a-f0-9]{64}$/i.test(parsed.integrity.digest))throw new Error("L’empreinte d’intégrité de cette sauvegarde est absente ou invalide.");
   const actual=await backupDigest(payload);
   if(!actual)throw new Error("Ce navigateur ne permet pas de vérifier l’intégrité SHA-256.");
   if(actual!==parsed.integrity.digest)throw new Error("Échec du contrôle d’intégrité : le fichier a pu être modifié ou endommagé.");
  }
 }else{
  const legacyKeys=["tasks","goals","completedGoals","habits","calendarEvents","notes","health","healthGoals","healthTrackers","healthRoutines","healthRoutineLogs","attributeHistory","finance","progression"];
  if(!legacyKeys.some(key=>Object.prototype.hasOwnProperty.call(parsed,key)))throw new Error("Ce fichier ne contient pas de données de sauvegarde INES-OS reconnues.");
 }
 return {data:normalizeBackupPayload(payload),version,exportedAt};
}
$("backupImport").onchange=async e=>{
 const file=e.target.files&&e.target.files[0];if(!file)return;
 const status=$("backupStatus"),preview=$("backupPreview");
 try{
  if(file.size>5*1024*1024)throw new Error("Le fichier dépasse la limite de 5 Mo.");
  const parsed=JSON.parse(await file.text());
  const backup=await readBackupEnvelope(parsed),restored=backup.data;
  const summary="Version "+(backup.version||"historique")+" · "+restored.tasks.length+" action(s) · "+restored.goals.length+" objectif(s) · "+restored.habits.length+" habitude(s) · "+restored.notes.length+" entrée(s) de journal · "+restored.health.length+" mesure(s) santé · "+Object.keys(restored.healthRoutineLogs).length+" jour(s) de routines · "+restored.progression.events.length+" événement(s) XP · "+restored.finance.savings.length+" épargne(s) active(s) · "+restored.finance.completedSavings.length+" épargne(s) accomplie(s) · "+restored.attributeHistory.length+" événement(s) d’attribut";
  preview.hidden=false;preview.textContent="Aperçu du fichier : "+summary+(backup.exportedAt?" · exporté le "+new Date(backup.exportedAt).toLocaleString("fr-FR"):"");
  status.textContent="Fichier vérifié. Confirme la restauration après lecture de l’aperçu.";
  if(!confirm("Aperçu de la sauvegarde\n\n"+summary+"\n\nLa restauration remplacera les données locales. Un point de restauration automatique sera créé avant l’opération. Continuer ?"))return;
  const previous=localStorage.getItem(KEY),previousData=JSON.parse(JSON.stringify(data)),previousTime=localUpdatedAt;
  await createLocalRestorePoint("avant restauration JSON",previousData);
  if(localUpdatedAt!==previousTime||JSON.stringify(data)!==JSON.stringify(previousData))throw new Error("Les données locales ont changé pendant la création du point de sécurité. La restauration a été interrompue.");
  try{
   data=restored;
   if(!save())throw new Error("L’enregistrement local a échoué.");
   render();
   status.textContent="Restauration réussie : "+summary+". Le point de restauration précédent est disponible à l’export.";
  }catch(storageError){
   data=previousData;localUpdatedAt=previousTime;
   if(previous===null)localStorage.removeItem(KEY);else localStorage.setItem(KEY,previous);
   try{localStorage.setItem(LOCAL_UPDATED_AT_KEY,previousTime)}catch(_){}
   throw new Error("La restauration a échoué. Les données précédentes ont été rétablies : "+storageError.message);
  }
 }catch(error){status.textContent="Restauration impossible : "+error.message}
 finally{e.target.value=""}
};
const recoveryButton=$("exportRecovery");
if(storageRecoveryNotice){
 $("backupStatus").textContent=storageRecoveryNotice;
 if(recoveryButton){
  recoveryButton.hidden=false;
  recoveryButton.onclick=()=>{
   let raw=storageRecoveryRaw;
   try{raw=localStorage.getItem(STORAGE_RECOVERY_KEY)||raw}catch(_){}
   if(raw===null){$("backupStatus").textContent="Aucune copie brute récupérable n’est disponible.";return}
   const blob=new Blob([raw],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");
   a.href=url;a.download="ines-os-recovery-raw.json";document.body.appendChild(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
 }
}
$("activeGoalsTab").onclick=()=>{goalView="active";$("activeGoalsTab").classList.add("active");$("completedGoalsTab").classList.remove("active");render()};$("completedGoalsTab").onclick=()=>{goalView="completed";$("completedGoalsTab").classList.add("active");$("activeGoalsTab").classList.remove("active");render()};
let taskTimestampMigrationChanged=false;
data.tasks.forEach(t=>{if(!t.createdAt){t.createdAt=Date.now();taskTimestampMigrationChanged=true}if(t.done&&!t.completedAt){t.completedAt=t.createdAt;taskTimestampMigrationChanged=true}});
const deadlineMigrationChanged=applyMissedDeadlines();
const savingsMigrationChanged=archiveCompletedSavings();
if(startupMigrationChanged||taskTimestampMigrationChanged||deadlineMigrationChanged||savingsMigrationChanged)save();
render();
(function openTelegramItem(){
 const params=new URLSearchParams(location.search);
 const taskId=params.get("openTask"),habitValue=params.get("openHabit");
 if(!taskId&&!habitValue)return;
 const habitId=habitValue?habitValue.replace(/^habit-/,"").replace(/-\d{4}-\d{2}-\d{2}$/,""):null;
 const targetPage="work";
 if(currentPage!==targetPage)page(targetPage);
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  const target=document.getElementById((taskId?"task-":"habit-")+(taskId||habitId));
  if(target){target.scrollIntoView({behavior:"smooth",block:"center"});target.style.outline="2px solid var(--blue)";target.style.outlineOffset="6px";setTimeout(()=>{target.style.outline="";target.style.outlineOffset=""},2600)}
 }));
})();
 
function financeMaxCents(){return Number.MAX_SAFE_INTEGER}
function financeToCents(value){
 if(typeof value==="number"){
  if(!Number.isFinite(value)||value<0||value>financeMaxCents()/100)return null;
  const cents=Math.round((value+Number.EPSILON)*100);
  return Number.isSafeInteger(cents)?cents:null;
 }
 const raw=String(value??"").trim().replace(",",".");
 const match=raw.match(/^(\d+)(?:\.(\d+))?$/);
 if(!match)return null;
 try{
  const fraction=(match[2]||"")+"00";
  let cents=BigInt(match[1])*100n+BigInt(fraction.slice(0,2));
  if(fraction.length>2&&Number(fraction[2])>=5)cents+=1n;
  return cents<=BigInt(financeMaxCents())?Number(cents):null;
 }catch(_){return null}
}
function financeFromCents(cents){return Number.isSafeInteger(cents)&&cents>=0?cents/100:0}
function moneyCents(cents){
 const value=financeFromCents(cents);
 return new Intl.NumberFormat("fr-FR",{style:"currency",currency:"EUR",minimumFractionDigits:2,maximumFractionDigits:2}).format(value);
}
function savingTargetCents(s){return Number.isSafeInteger(s?.targetCents)&&s.targetCents>=0?s.targetCents:(financeToCents(s?.target)??0)}
function savingCurrentCents(s){return Number.isSafeInteger(s?.currentCents)&&s.currentCents>=0?s.currentCents:(financeToCents(s?.current)??0)}
function setSavingAmounts(s,targetCents,currentCents){
 if(!Number.isSafeInteger(targetCents)||targetCents<0||!Number.isSafeInteger(currentCents)||currentCents<0)throw new Error("Montant d’épargne invalide.");
 s.targetCents=targetCents;s.currentCents=currentCents;
 // Legacy euro mirrors remain for older clients and historical exports; runtime calculations use cents only.
 s.target=financeFromCents(targetCents);s.current=financeFromCents(currentCents);
}
function normalizeFinanceData(finance){
 if(!finance||typeof finance!=="object"||Array.isArray(finance))return false;
 const before=JSON.stringify(finance);
 if(!Array.isArray(finance.transactions))finance.transactions=[];
 if(!Array.isArray(finance.savings))finance.savings=[];
 if(!Array.isArray(finance.completedSavings))finance.completedSavings=[];
 const seen=new Set();
 [...finance.savings,...finance.completedSavings].forEach((s,index)=>{
  if(!s||typeof s!=="object"||Array.isArray(s))return;
  const target=Number.isSafeInteger(s.targetCents)&&s.targetCents>=0?s.targetCents:(financeToCents(s.target)??0);
  const current=Number.isSafeInteger(s.currentCents)&&s.currentCents>=0?s.currentCents:(financeToCents(s.current)??0);
  setSavingAmounts(s,target,current);
  if(!Array.isArray(s.xpEntries))s.xpEntries=[];
  s.xpEntries=s.xpEntries.map((entry,entryIndex)=>{
   if(!entry||typeof entry!=="object"||Array.isArray(entry))entry={amount:0,xp:0};
   const amountCents=Number.isSafeInteger(entry.amountCents)&&entry.amountCents>=0?entry.amountCents:(financeToCents(entry.amount)??0);
   const xp=Number.isFinite(Number(entry.xp))?Math.max(0,Math.round(Number(entry.xp))):0;
   const date=Number.isFinite(Number(entry.date))?Number(entry.date):0;
   let id=entry.id==null||entry.id===""?"legacy-"+String(s.id??"saving")+"-"+index+"-"+entryIndex+"-"+date+"-"+amountCents+"-"+xp:String(entry.id);
   if(seen.has(id))id=id+"-"+entryIndex;
   seen.add(id);
   return {...entry,id,amountCents,amount:financeFromCents(amountCents),xp,date,reversed:entry.reversed===true};
  });
 });
 finance.dataVersion=1;
 return before!==JSON.stringify(finance);
}
function savingXPForProgress(s){
 const target=savingTargetCents(s);
 if(!target)return 0;
 const current=Math.min(target,savingCurrentCents(s));
 return Math.ceil(current/target*100);
}
function reverseSavingEntry(entry){
 if(!entry||entry.reversed)return {amountCents:0,xp:0};
 entry.reversed=true;
 return {amountCents:Number.isSafeInteger(entry.amountCents)?Math.max(0,entry.amountCents):(financeToCents(entry.amount)??0),xp:Number.isFinite(Number(entry.xp))?Math.max(0,Math.round(Number(entry.xp))):0};
}
function activeSavingEntries(s){return Array.isArray(s?.xpEntries)?s.xpEntries.filter(entry=>entry&&entry.reversed!==true):[]}
function moveSavingToCompleted(s){
 const active=data.finance.savings,completed=data.finance.completedSavings;
 const index=active.indexOf(s);if(index>=0)active.splice(index,1);
 if(!completed.includes(s))completed.unshift(s);
 s.completedAt=s.completedAt||Date.now();
}
function moveSavingToActive(s){
 const active=data.finance.savings,completed=data.finance.completedSavings;
 const index=completed.indexOf(s);if(index>=0)completed.splice(index,1);
 if(!active.includes(s))active.unshift(s);
 delete s.completedAt;
}
function archiveCompletedSavings(){
 let changed=false;
 for(let i=data.finance.savings.length-1;i>=0;i--){
  const s=data.finance.savings[i];
  if(savingTargetCents(s)>0&&savingCurrentCents(s)>=savingTargetCents(s)){
   moveSavingToCompleted(s);changed=true;
  }
 }
 return changed;
}
function renderFinance(){
 const active=data.finance.savings,completed=data.finance.completedSavings;
 const all=[...active,...completed];
 const target=all.reduce((sum,s)=>sum+savingTargetCents(s),0);
 const saved=all.reduce((sum,s)=>sum+Math.min(savingCurrentCents(s),savingTargetCents(s)),0);
 const remaining=Math.max(0,target-saved);
 const progress=target>0?Math.round(saved/target*100):0;
 $("financeSaved").textContent=moneyCents(saved);
 $("financeTarget").textContent=moneyCents(target);
 $("financeRemaining").textContent=moneyCents(remaining);
 $("financeProgress").textContent=progress+" %";
 const list=$("savingList");
 if(!document.getElementById("savingActiveTab")){
  list.insertAdjacentHTML("beforebegin",'<div class="goal-tabs saving-tabs"><button type="button" id="savingActiveTab">En cours</button><button type="button" id="savingCompletedTab">Accomplis</button></div>');
 }
 const activeTab=$("savingActiveTab"),completedTab=$("savingCompletedTab");
 activeTab.classList.toggle("active",savingView==="active");
 completedTab.classList.toggle("active",savingView==="completed");
 activeTab.onclick=()=>{savingView="active";renderFinance()};
 completedTab.onclick=()=>{savingView="completed";renderFinance()};
 const shown=savingView==="active"?active:completed;
 list.innerHTML=shown.map((s,i)=>{
  const goal=s.goalId?[...data.goals,...data.completedGoals].find(g=>g.id===s.goalId):null;
  const amount=savingCurrentCents(s),cap=savingTargetCents(s);
  const pct=cap>0?Math.min(100,Math.round(amount/cap*100)):0;
  const left=Math.max(0,cap-amount);
  const hasUndo=activeSavingEntries(s).length>0;
  const actions=savingView==="active"
   ?'<button data-saving-add="'+i+'">Actualiser l’épargne</button><button data-saving-undo="'+i+'" '+(!hasUndo?'disabled':'')+'>Annuler dernier ajout</button><button data-saving-edit="'+i+'">Modifier</button><button data-saving-delete="'+i+'">Supprimer</button>'
   :'<button data-saving-restore="'+i+'">Réactiver</button><button data-saving-undo="'+i+'" '+(!hasUndo?'disabled':'')+'>Annuler dernier ajout</button><button data-saving-edit="'+i+'">Modifier</button><button data-saving-delete="'+i+'">Supprimer</button>';
  return '<div class="card goal"><div class="goal-meta"><strong>'+safe(s.name)+'</strong><b>'+pct+'%</b></div>'+(goal?'<small class="muted">Objectif INES-OS : '+safe(goal.name)+'</small>':'')+'<div class="bar"><span style="width:'+pct+'%"></span></div><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:8px"><small>'+moneyCents(amount)+' épargnés sur '+moneyCents(cap)+'</small><small>'+moneyCents(left)+' restants</small></div>'+(s.deadline?'<small class="muted">Date cible : '+new Date(s.deadline+"T12:00:00").toLocaleDateString("fr-FR")+'</small>':'')+(s.completedAt?'<small class="muted">Accompli le : '+new Date(s.completedAt).toLocaleDateString("fr-FR")+'</small>':'')+'<div class="goal-actions">'+actions+'</div></div>';
 }).join("")||(savingView==="active"?'<p class="muted">Aucun objectif d’épargne en cours.</p>':'<p class="muted">Aucun objectif d’épargne accompli pour le moment.</p>');
 document.querySelectorAll("[data-saving-add]").forEach(b=>b.onclick=async()=>{
   const s=active[Number(b.dataset.savingAdd)];if(!s)return;
   const values=await inesEditRecord("Ajouter à l’épargne",[
    {name:"amount",label:"Montant à ajouter (€)",type:"text",inputmode:"decimal",placeholder:"Ex. : 100,00",value:"",required:true,full:true}
   ],{compactActions:true});
   if(!values)return;
   const amountCents=financeToCents(values.amount);
   if(amountCents===null||amountCents<=0){alert("Saisis un montant supérieur à 0 €.");return}
   const oldCurrent=savingCurrentCents(s),targetCents=savingTargetCents(s);
   if(oldCurrent>financeMaxCents()-amountCents){alert("Ce montant dépasse la limite autorisée.");return}
   const oldProgress=savingXPForProgress(s),newCurrent=oldCurrent+amountCents;
   setSavingAmounts(s,targetCents,newCurrent);
   const reward=Math.max(0,savingXPForProgress(s)-oldProgress);
   if(!Array.isArray(s.xpEntries))s.xpEntries=[];
   s.xpEntries.push({id:"saving-"+Date.now()+"-"+Math.random().toString(36).slice(2),amountCents,amount:financeFromCents(amountCents),xp:reward,date:Date.now(),reversed:false});
   if(reward>0){
    data.progression.xp=Math.max(0,Number(data.progression.xp)||0)+reward;
    logXP("gain",reward,"Épargne ajoutée : "+moneyCents(amountCents));
   }
   archiveCompletedSavings();
   save();renderFinance();renderProgression();
  });
 document.querySelectorAll("[data-saving-undo]").forEach(b=>b.onclick=()=>{
  const s=shown[Number(b.dataset.savingUndo)];if(!s)return;
  const entry=activeSavingEntries(s).slice(-1)[0];if(!entry)return;
  const reversed=reverseSavingEntry(entry);
  setSavingAmounts(s,savingTargetCents(s),Math.max(0,savingCurrentCents(s)-reversed.amountCents));
  if(reversed.xp){
   data.progression.xp=Math.max(0,(Number(data.progression.xp)||0)-reversed.xp);
   logXP("loss",reversed.xp,"Ajout d’épargne annulé : "+moneyCents(reversed.amountCents));
  }
  if(savingCurrentCents(s)<savingTargetCents(s)&&data.finance.completedSavings.includes(s))moveSavingToActive(s);
  save();renderFinance();renderProgression();
 });
 document.querySelectorAll("[data-saving-restore]").forEach(b=>b.onclick=()=>{
  const s=completed[Number(b.dataset.savingRestore)];if(!s)return;
  moveSavingToActive(s);
  save();renderFinance();
 });
 document.querySelectorAll("[data-saving-edit]").forEach(b=>b.onclick=async()=>{
   const s=shown[Number(b.dataset.savingEdit)];if(!s)return;
   const values=await inesEditRecord("Modifier l’épargne",[
    {name:"name",label:"Nom de l’objectif",type:"text",value:s.name,required:true,full:true},
    {name:"target",label:"Montant cible (€)",type:"text",inputmode:"decimal",placeholder:"Ex. : 15000",value:String(financeFromCents(savingTargetCents(s))),required:true,full:true},
    {name:"current",label:"Déjà épargné (€)",type:"text",inputmode:"decimal",placeholder:"Ex. : 500",value:String(financeFromCents(savingCurrentCents(s))),required:true,full:true}
   ],{compactActions:true});
   if(!values)return;
   const name=values.name.trim(),newTargetCents=financeToCents(values.target),currentCents=financeToCents(values.current);
   if(!name||newTargetCents===null||newTargetCents<=0||currentCents===null){alert("Nom ou montant cible invalide.");return}
   s.name=name;setSavingAmounts(s,newTargetCents,currentCents);
   if(currentCents>=newTargetCents)moveSavingToCompleted(s);else moveSavingToActive(s);
   save();renderFinance();
  });
 document.querySelectorAll("[data-saving-delete]").forEach(b=>b.onclick=()=>{
  const s=shown[Number(b.dataset.savingDelete)];if(!s)return;
  if(!confirm("Supprimer cet objectif d’épargne ? Les XP attribués à ses ajouts encore actifs seront annulés."))return;
  let refund=0;
  activeSavingEntries(s).forEach(entry=>{refund+=reverseSavingEntry(entry).xp});
  if(refund>0){data.progression.xp=Math.max(0,(Number(data.progression.xp)||0)-refund);logXP("loss",refund,"Suppression d’un objectif d’épargne : "+s.name)}
  shown.splice(Number(b.dataset.savingDelete),1);
  save();renderFinance();renderProgression();
 });
}
$("savingForm").onsubmit=e=>{
 e.preventDefault();
 const name=$("savingName").value.trim();
 const targetCents=financeToCents($("savingTarget").value),currentCents=financeToCents($("savingCurrent").value);
 if(!name||targetCents===null||targetCents<=0||currentCents===null){alert("Nom ou montant invalide.");return}
 const saving={id:Date.now()+Math.random(),name,targetCents,currentCents,target:financeFromCents(targetCents),current:financeFromCents(currentCents),deadline:$("savingDeadline").value||null,xpEntries:[]};
 if(currentCents>=targetCents){saving.completedAt=Date.now();data.finance.completedSavings.unshift(saving)}
 else data.finance.savings.unshift(saving);
 save();
 $("savingName").value="";$("savingTarget").value="";$("savingCurrent").value="0";$("savingDeadline").value="";
 savingView=currentCents>=targetCents?"completed":"active";
 renderFinance();
};


function localDay(d=new Date()){return parisCalendarDay(d)}
function parisCalendarDay(d=new Date()){return new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"}).format(d)}
function habitScheduledOn(habit,day){const days=Array.isArray(habit.days)?habit.days:[0,1,2,3,4,5,6];return days.includes(new Date(day+"T12:00:00Z").getUTCDay())}
function toggleHabitCompletion(habit,checked,today){if(!habitScheduledOn(habit,today)&&checked)return;if(!Array.isArray(habit.logs))habit.logs=[];if(!Array.isArray(habit.xpAwardedDays))habit.xpAwardedDays=[];const at=habit.logs.indexOf(today),eventId="habit-"+habit.id+"-"+today;if(checked){if(at<0)habit.logs.push(today);addAttributeEvent(eventId,habit.area||habit.domain,2,"habit",today);if(!habit.xpAwardedDays.includes(today)){const reward=5;data.progression.xp=Math.max(0,Number(data.progression.xp)||0)+reward;habit.xpAwardedDays.push(today);logXP("gain",reward,"Habitude réalisée : "+habit.name)}}else if(at>=0){habit.logs.splice(at,1);data.attributeHistory=data.attributeHistory.filter(e=>e.id!==eventId);const awarded=habit.xpAwardedDays.indexOf(today);if(awarded>=0){data.progression.xp=Math.max(0,(Number(data.progression.xp)||0)-5);habit.xpAwardedDays.splice(awarded,1);logXP("loss",5,"Habitude décochée : "+habit.name)}}save()}
function renderHomeHabits(){
 const sortedHabits=data.habits.map((habit,index)=>({habit,index})).sort((a,b)=>(a.habit.time||"99:99").localeCompare(b.habit.time||"99:99"));
 const today=localDay(),scheduled=sortedHabits.filter(x=>habitScheduledOn(x.habit,today));
 const completed=scheduled.filter(({habit})=>Array.isArray(habit.logs)&&habit.logs.includes(today)).length;
 const habitSummary=$("homeHabitSummary");if(habitSummary)habitSummary.textContent=completed+" / "+scheduled.length+" terminées";
 $("homeHabits").innerHTML=scheduled.length?scheduled.map(({habit,index})=>{const done=Array.isArray(habit.logs)&&habit.logs.includes(today);return '<div class="habit-row"><label><input type="checkbox" data-home-habit="'+index+'" '+(done?'checked':'')+'><span>'+safe(habit.name)+'</span></label><small>'+(habit.time?safe(habit.time)+' · ':'')+(done?'Fait':'À faire')+'</small></div>'}).join(""):'<p class="muted">Aucune habitude définie. Ajoute tes routines dans Mes actions → Routine.</p>';
 document.querySelectorAll("[data-home-habit]").forEach(box=>box.onchange=()=>{const habit=data.habits[Number(box.dataset.homeHabit)];if(!habit)return;toggleHabitCompletion(habit,box.checked,today);render()});
}
function renderAttributeRadar(prefix=""){ 
 const domains=["Santé","Travail","Création","Finances","Apprentissage","Relations"];
 const totals=domains.map(domain=>data.attributeHistory.filter(e=>e.domain===domain).reduce((sum,e)=>sum+(Number(e.points)||0),0));
 const values=totals.map(points=>Math.round(100*points/(points+120)));
 const cx=210,cy=155,r=106;
 const points=values.map((v,i)=>{const a=(-Math.PI/2)+(i*Math.PI/3),rr=r*v/100;return (cx+Math.cos(a)*rr).toFixed(1)+","+(cy+Math.sin(a)*rr).toFixed(1)}).join(" ");
 const shapeId=prefix+"radarShape",detailsId=prefix+"attributeDetails";
 $(shapeId).setAttribute("points",points);
 $(detailsId).innerHTML=domains.map((domain,i)=>'<div class="attribute-row"><div><span>'+domain+'</span><strong>'+values[i]+'</strong></div><div class="bar"><span style="width:'+values[i]+'%"></span></div><small>'+totals[i].toLocaleString("fr-FR")+' points cumulés</small></div>').join("");
}
function renderAnnualHabitStats(){
 const today=localDay(),year=Number(today.slice(0,4)),yearStart=year+"-01-01";
 const months=Array.from({length:12},(_,i)=>({label:new Date(Date.UTC(year,i,1,12)).toLocaleDateString("fr-FR",{month:"short",timeZone:"Europe/Paris"}).replace(".",""),start:parisCalendarDay(new Date(Date.UTC(year,i,1,12))),end:parisCalendarDay(new Date(Date.UTC(year,i+1,0,12)))}));
 const rates=months.map(m=>{if(m.start>today)return null;const end=m.end<today?m.end:today;let possible=0,done=0;data.habits.forEach(h=>{const created=h.createdAt?localDay(new Date(h.createdAt)):yearStart;const from=created>m.start?created:m.start;if(from>end)return;const n=Math.floor((new Date(end+"T12:00:00Z")-new Date(from+"T12:00:00Z"))/86400000)+1;possible+=n;done+=(Array.isArray(h.logs)?h.logs:[]).filter(d=>d>=from&&d<=end).length});return possible?Math.round(done/possible*100):0});
 const valid=rates.filter(v=>v!==null),avg=valid.length?Math.round(valid.reduce((a,b)=>a+b,0)/valid.length):0;
 $("habitYearAverage").textContent=valid.length?avg+" % de moyenne":"—";
 $("habitYearSummary").textContent="";
 $("habitYearChart").innerHTML=rates.map(v=>'<div class="chart-col"><span style="height:'+(v===null?0:Math.max(3,v*1.18))+'px"><i>'+(v===null?"":v+"%")+'</i></span></div>').join("");
 $("habitYearLabels").innerHTML=months.map(m=>'<span>'+m.label+'</span>').join("");
 $("habitYearDetails").innerHTML=data.habits.map(h=>{const created=h.createdAt?localDay(new Date(h.createdAt)):yearStart,from=created>yearStart?created:yearStart,days=from<=today?Math.floor((new Date(today+"T12:00:00Z")-new Date(from+"T12:00:00Z"))/86400000)+1:0,done=(Array.isArray(h.logs)?h.logs:[]).filter(d=>d>=from&&d<=today).length,rate=days?Math.round(done/days*100):0;return '<div style="padding:11px 0;border-bottom:1px solid var(--line)"><div class="chart-head"><strong>'+safe(h.name)+'</strong><b>'+rate+'%</b></div><div class="bar"><span style="width:'+Math.min(100,rate)+'%"></span></div><small class="muted">'+done+' jour(s) réalisés sur '+days+' jour(s) possibles'+(h.time?' · '+safe(h.time):'')+'</small></div>'}).join("")||'<p class="muted">Aucune habitude enregistrée.</p>';
}
function renderHabits(){
 const sortedHabits=data.habits.map((habit,index)=>({habit,index})).sort((a,b)=>(a.habit.time||"99:99").localeCompare(b.habit.time||"99:99"));
 const today=localDay(),days=Array.from({length:7},(_,i)=>{const d=new Date(today+"T12:00:00Z");d.setUTCDate(d.getUTCDate()-6+i);return parisCalendarDay(d)});
 const totals=days.map(day=>data.habits.filter(h=>habitScheduledOn(h,day)&&(h.logs||[]).includes(day)).length);
 const max=Math.max(1,data.habits.length);
 $("habitChart").innerHTML=totals.map(n=>'<div class="chart-col"><span style="height:'+Math.max(3,n/max*88)+'px"><i>'+n+'</i></span></div>').join("");
 $("habitChartLabels").innerHTML=days.map(day=>'<span>'+new Date(day+"T12:00:00Z").toLocaleDateString("fr-FR",{weekday:"short",timeZone:"Europe/Paris"}).replace(".","")+'</span>').join("");
 $("habitWeekTotal").textContent=totals.reduce((a,b)=>a+b,0)+" / "+days.reduce((sum,day)=>sum+data.habits.filter(h=>habitScheduledOn(h,day)).length,0);
 $("habitList").innerHTML=sortedHabits.map(({habit,index})=>{const logs=Array.isArray(habit.logs)?habit.logs:[],done=logs.includes(today),count=logs.filter(x=>x>=days[0]).length;return '<div id="habit-'+safe(habit.id)+'" class="habit-row"><label><input type="checkbox" data-habit-check="'+index+'" '+(done?'checked':'')+'><span>'+safe(habit.name)+'<small style="display:block;margin-top:4px">'+(habit.time?safe(habit.time)+' · ':'')+count+' réalisation(s) sur 7 jours</small></span></label><button class="delete" data-habit-edit="'+index+'" aria-label="Modifier l’habitude">✎</button><button class="delete" data-habit-delete="'+index+'" aria-label="Supprimer l’habitude">×</button></div>'}).join("")||'<p class="muted">Aucune habitude enregistrée. Ajoute ta première routine ci-dessus.</p>';
 document.querySelectorAll("[data-habit-check]").forEach(box=>box.onchange=()=>{const habit=data.habits[Number(box.dataset.habitCheck)];if(!habit)return;toggleHabitCompletion(habit,box.checked,today);renderProgression();renderHabits();renderHomeHabits()});
 document.querySelectorAll("[data-habit-edit]").forEach(btn=>btn.onclick=async()=>{
   const habit=data.habits[Number(btn.dataset.habitEdit)];if(!habit)return;
   const dayOptions=[{value:"1",label:"Lun"},{value:"2",label:"Mar"},{value:"3",label:"Mer"},{value:"4",label:"Jeu"},{value:"5",label:"Ven"},{value:"6",label:"Sam"},{value:"0",label:"Dim"}];
   const values=await inesEditRecord("Modifier l’habitude",[
    {name:"name",label:"Nom de l’habitude",type:"text",value:habit.name,required:true,full:true},
    {name:"area",label:"Attribut associé",type:"select",value:habit.area||"Santé",options:INES_DOMAINS.filter(x=>x!=="Personnel").map(x=>({value:x,label:x}))},
    {name:"time",label:"Heure prévue",type:"time",value:habit.time||""},
    {name:"days",label:"Jours de répétition",type:"days",value:(habit.days||[0,1,2,3,4,5,6]).map(String),options:dayOptions,required:true,full:true}
   ]);
   if(!values)return;
   habit.name=values.name.trim();habit.area=values.area;habit.time=values.time||null;habit.days=[...new Set(values.days.map(Number))];
   save();renderHabits();renderHomeHabits();renderAnnualHabitStats();if(currentPage==="space")renderAttributeRadar()
  });
 document.querySelectorAll("[data-habit-delete]").forEach(btn=>btn.onclick=()=>{const i=Number(btn.dataset.habitDelete);if(confirm("Supprimer cette habitude et son historique ?")){data.habits.splice(i,1);save();renderHabits()}});
}
$("habitForm").onsubmit=e=>{e.preventDefault();const name=$("habitName").value.trim();if(!name)return;const selectedDays=[...document.querySelectorAll('input[name="habitDay"]:checked')].map(x=>Number(x.value));if(!selectedDays.length){alert("Sélectionne au moins un jour.");return}data.habits.unshift({id:Date.now()+Math.random(),name,area:$("habitArea").value,time:$("habitTime").value||null,days:selectedDays,createdAt:Date.now(),logs:[],xpAwardedDays:[]});$("habitName").value="";$("habitTime").value="";save();renderHabits();renderHomeHabits();renderAnnualHabitStats()};
initAccountUI();restoreAccountSession();if(storageGet(TELEGRAM_ACCOUNT_KEY))telegramSync();
window.addEventListener("online",()=>telegramSync());
$("resetSession").onclick=async()=>{
 if(!confirm("Réinitialiser toutes les données INES-OS sur cet appareil ? Un point de restauration automatique sera créé avant l’opération."))return;
 if(prompt("Pour confirmer, écris RESET")!=="RESET")return;
 let previousData,previousTime,previousRaw;
 try{
  previousData=JSON.parse(JSON.stringify(data));previousTime=localUpdatedAt;previousRaw=localStorage.getItem(KEY);
  await createLocalRestorePoint("avant réinitialisation",previousData);
  if(localUpdatedAt!==previousTime||JSON.stringify(data)!==JSON.stringify(previousData))throw new Error("Les données locales ont changé pendant la création du point de sécurité.");
 }
 catch(error){$("resetStatus").textContent="Réinitialisation annulée : le point de restauration n’a pas pu être créé ("+error.message+").";return}
 const fresh={tasks:[],goals:[],completedGoals:[],habits:[],notes:[],health:[],healthGoals:[],healthTrackers:[],healthRoutines:{},healthRoutineLogs:{},calendarEvents:[],attributeHistory:[],attributeHistoryInitialized:true,finance:{transactions:[],savings:[],completedSavings:[]},progression:{xp:0,cycleStart:localDay(),events:[]}};
 data=fresh;
 if(!save()){
  data=previousData;localUpdatedAt=previousTime;
  try{if(previousRaw===null)localStorage.removeItem(KEY);else localStorage.setItem(KEY,previousRaw);localStorage.setItem(LOCAL_UPDATED_AT_KEY,previousTime)}catch(_){}
  render();$("resetStatus").textContent="Réinitialisation annulée : l’enregistrement local a échoué. Les données précédentes ont été rétablies.";return
 }
 render();$("resetStatus").textContent="INES-OS a été réinitialisé. Le point de restauration précédent peut être exporté.";
};

/* Startup screen: hide only after the app has rendered and initialized its controls. */
(function finishStartupScreen(){
  const splash = document.getElementById("startupSplash");
  if (!splash) return;

  const dismiss = () => {
    splash.classList.add("is-hidden");
    splash.setAttribute("aria-hidden", "true");
    splash.removeAttribute("aria-busy");
    window.setTimeout(() => splash.remove(), 360);
  };

  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    splash.remove();
    return;
  }

  window.requestAnimationFrame(() => window.requestAnimationFrame(dismiss));
})();
