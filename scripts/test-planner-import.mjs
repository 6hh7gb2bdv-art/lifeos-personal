import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source=readFileSync(new URL("../mobile-app/app.js",import.meta.url),"utf8");
function extractFunction(name){
 const match=source.match(new RegExp("function\\s+"+name+"\\s*\\([^)]*\\)\\s*\\{[\\s\\S]*?\\n\\}"));
 assert.ok(match, `La fonction ${name} doit exister dans app.js`);
 return match[0];
}
const schema=source.match(/const PLANNER_SCHEMA_V1=Object\.freeze\(\{[\s\S]*?\n\}\);/);
assert.ok(schema,"Le contrat Planner v1 doit être centralisé");
const sandbox={};
runInNewContext([
 schema[0],
 extractFunction("plannerContractV1"),
 extractFunction("plannerParseJSON"),
 extractFunction("plannerValidateImport"),
 extractFunction("plannerBuildImport"),
 extractFunction("plannerPersistAtomically"),
 extractFunction("plannerNormalizeDuplicateKey"),
 extractFunction("plannerFindPotentialDuplicates"),
 extractFunction("plannerImportCounts"),
 extractFunction("plannerFormatPreview"),
 "globalThis.contract=plannerContractV1;globalThis.parse=plannerParseJSON;globalThis.validate=plannerValidateImport;globalThis.build=plannerBuildImport;globalThis.persist=plannerPersistAtomically;globalThis.findDuplicates=plannerFindPotentialDuplicates;globalThis.formatPreview=plannerFormatPreview;"
].join("\n"),sandbox);
const contract=sandbox.contract();
const parse=sandbox.parse;
const validate=sandbox.validate;

function basePayload(overrides={}){
 return {
  schemaVersion:1,
  format:"INES-OS-PLANNER",
  operation:"append",
  project:{title:"Projet de test"},
  goals:[],
  tasks:[],
  habits:[],
  healthGoals:[],
  healthTrackers:[],
  ...overrides
 };
}
function validatePayload(payload){return validate(payload)}

test("le contrat généré conserve le format v1 et les collections requises",()=>{
 assert.equal(contract.schemaVersion,1);
 assert.equal(contract.format,"INES-OS-PLANNER");
 assert.deepEqual(Object.keys(contract).sort(),["format","goals","habits","healthGoals","healthTrackers","operation","project","schemaVersion","tasks"].sort());
});

test("le parseur préserve les guillemets, virgules, crochets et accents à l’intérieur des chaînes",()=>{
 const value='Intitulé avec “guillemets”, virgule ,} et [crochets] — été';
 const parsed=parse(JSON.stringify(basePayload({tasks:[{text:value}]})));
 assert.equal(parsed.tasks[0].text,value);
});

test("le parseur accepte un BOM et un bloc Markdown JSON complet",()=>{
 const json=JSON.stringify(basePayload());
 assert.equal(parse("\uFEFF"+json).format,"INES-OS-PLANNER");
 assert.equal(parse("```json\n"+json+"\n```").format,"INES-OS-PLANNER");
});

test("le parseur rejette proprement le JSON vide, tronqué et les racines tableau",()=>{
 assert.throws(()=>parse(""),/Colle d’abord/);
 assert.throws(()=>parse('{"format":'),/JSON invalide/);
 assert.throws(()=>parse("[]"),/objet JSON racine/);
});

test("le parsing n’effectue aucune réparation silencieuse des guillemets typographiques",()=>{
 const raw='{"format":"INES-OS-PLANNER","project":{"title":"“Projet”"}}';
 assert.equal(parse(raw).project.title,"“Projet”");
 const invalid='{“format”:“INES-OS-PLANNER”}';
 assert.throws(()=>parse(invalid),/JSON invalide/);
});

test("une collection singleton au format objet reste compatible avec un avertissement",()=>{
 const result=validatePayload(basePayload({
  goals:{name:"Objectif",steps:{text:"Étape",difficulty:3,importance:4,minutes:60}}
 }));
 assert.equal(result.payload.goals.length,1);
 assert.equal(result.payload.goals[0].steps.length,1);
 assert.ok(result.warnings.some(w=>w.includes("conversion en tableau")));
});

test("les étapes héritent du domaine de leur objectif lorsqu’il est omis",()=>{
 const payload=basePayload({goals:[{name:"Objectif santé",area:"Santé",steps:[{text:"Étape sans domaine"}]}]});
 const result=validatePayload(payload);
 assert.equal(result.payload.goals[0].area,"Santé");
 assert.equal(result.payload.goals[0].steps[0].area,"Santé");
});
test("les calibrages numériques sous forme de chaînes sont normalisés et signalés",()=>{
 const result=validatePayload(basePayload({tasks:[{text:"Action",difficulty:"3",importance:"4",minutes:"45"}]}));
 assert.equal(result.payload.tasks[0].difficulty,3);
 assert.equal(result.payload.tasks[0].importance,4);
 assert.equal(result.payload.tasks[0].minutes,45);
 assert.ok(result.warnings.some(w=>w.includes("chaîne numérique")));
 assert.ok(result.warnings.some(w=>w.includes("choix rapide")));
});

test("les valeurs facultatives manquantes reçoivent des défauts explicites",()=>{
 const result=validatePayload(basePayload({tasks:[{text:"Action"}]}));
 assert.equal(result.payload.tasks[0].difficulty,2);
 assert.equal(result.payload.tasks[0].importance,2);
 assert.equal(result.payload.tasks[0].minutes,30);
 assert.ok(result.warnings.length>=3);
});

test("les calibrages hors limites, décimaux et les durées déraisonnables sont rejetés",()=>{
 for(const value of [0,5,1.5,"x"]) assert.throws(()=>validatePayload(basePayload({tasks:[{text:"Action",difficulty:value}]})),/difficulté/);
 for(const value of [0,5,2.5,"x"]) assert.throws(()=>validatePayload(basePayload({tasks:[{text:"Action",importance:value}]})),/importance/);
 for(const value of [0,12.5,1441,"x"]) assert.throws(()=>validatePayload(basePayload({tasks:[{text:"Action",minutes:value}]})),/durée/);
});

test("les dates impossibles et heures hors plage sont rejetées",()=>{
 assert.throws(()=>validatePayload(basePayload({tasks:[{text:"Action",deadline:"2026-02-31"}]})),/n’existe pas/);
 assert.throws(()=>validatePayload(basePayload({tasks:[{text:"Action",time:"24:00"}]})),/heure/);
});

test("les domaines, priorités et propriétés inconnues sont contrôlés à tous les niveaux",()=>{
 assert.throws(()=>validatePayload(basePayload({tasks:[{text:"Action",area:"Autre"}]})),/domaine/);
 assert.throws(()=>validatePayload(basePayload({tasks:[{text:"Action",priority:"urgent"}]})),/priorité/);
 assert.throws(()=>validatePayload(basePayload({tasks:[{text:"Action",id:"inventé"}]})),/propriété non autorisée/);
 assert.throws(()=>validatePayload(basePayload({goals:[{name:"Objectif",steps:[],internalId:1}]})),/propriété non autorisée/);
});

test("les jours d’habitude sont convertis sans ambiguïté et dédupliqués",()=>{
 const result=validatePayload(basePayload({habits:[{name:"Habitude",days:[0,"1",1,6]}]}));
 assert.deepEqual(Array.from(result.payload.habits[0].days),[0,1,6]);
 assert.ok(result.warnings.some(w=>w.includes("dédupliqués")));
 assert.throws(()=>validatePayload(basePayload({habits:[{name:"Habitude",days:[7]}]})),/jours/);
});

test("les valeurs mesurables acceptent les nombres finis et refusent les chaînes vides",()=>{
 const result=validatePayload(basePayload({healthGoals:[{name:"Mesure",start:"1.5",current:2,target:null}]}));
 assert.equal(result.payload.healthGoals[0].start,1.5);
 assert.throws(()=>validatePayload(basePayload({healthGoals:[{name:"Mesure",start:""}]})),/nombre fini/);
});

test("les wrappers et collections de premier niveau sont vérifiés",()=>{
 assert.equal(validatePayload({inesOsImport:basePayload()}).payload.format,"INES-OS-PLANNER");
 assert.throws(()=>validatePayload({...basePayload(),extra:true}),/premier niveau/);
 const converted=validatePayload(basePayload({tasks:{text:"Action"}}));
 assert.equal(converted.payload.tasks.length,1);
 assert.ok(converted.warnings.some(w=>w.includes("conversion en tableau")));
 assert.throws(()=>validatePayload(basePayload({tasks:"Action"})),/doit être un tableau/);
});

test("la construction de l’import préserve les données existantes et compte les étapes",()=>{
 const current={tasks:[{id:"old-task"}],goals:[{id:"old-goal"}],habits:[],healthGoals:[],healthTrackers:[],futureModule:{kept:true}};
 const payload=basePayload({goals:[{name:"Objectif",steps:[{text:"Étape",difficulty:3,importance:4,minutes:60}]}],tasks:[{text:"Action"}]});
 const normalized=validatePayload(payload).payload;
 let sequence=0;
 const built=sandbox.build(normalized,current,1000,()=>++sequence/1000);
 assert.equal(built.counts.goals,1);
 assert.equal(built.counts.steps,1);
 assert.equal(built.counts.tasks,1);
 assert.equal(built.total,3);
 assert.equal(built.data.goals.length,2);
 assert.equal(built.data.tasks.length,2);
 assert.equal(built.data.futureModule.kept,true);
 assert.equal(current.goals.length,1,"la source ne doit pas être mutée");
 const ids=[built.data.goals[0].id,built.data.goals[0].steps[0].id,built.data.tasks[0].id].map(String);
 assert.equal(new Set(ids).size,ids.length);
});

function memoryIO(initial,options={}){
 const storage={data:JSON.stringify(initial),updated:"before"};
 const state={data:initial,updatedAt:"before",cancelled:false};
 return {
  state,storage,
  io:{
   key:"data",updatedKey:"updated",
   getData:()=>state.data,setData:value=>{state.data=value},
   getStorage:key=>storage[key]??null,
   setStorage:(key,value)=>{storage[key]=value},
   removeStorage:key=>{delete storage[key]},
   getUpdatedAt:()=>state.updatedAt,setUpdatedAt:value=>{state.updatedAt=value},
   save:options.save||(()=>{storage.data=JSON.stringify(state.data);storage.updated="after";state.updatedAt="after";return true}),
   cancelPending:()=>{state.cancelled=true}
  }
}
}

test("l’import transactionnel persiste l’état candidat et vérifie l’écriture",()=>{
 const initial={tasks:[{id:"old"}]},candidate={tasks:[{id:"new"},{id:"old"}]};
 const memory=memoryIO(initial);
 assert.equal(sandbox.persist(candidate,memory.io),true);
 assert.equal(memory.state.data,candidate);
 assert.equal(memory.storage.data,JSON.stringify(candidate));
 assert.equal(memory.state.updatedAt,"after");
});

test("un échec de sauvegarde restaure les données, le stockage et l’horodatage",()=>{
 const initial={tasks:[{id:"old"}]},candidate={tasks:[{id:"new"}]};
 const memory=memoryIO(initial,{save:()=>{
  memory.storage.data=JSON.stringify(candidate);
  memory.storage.updated="after";
  memory.state.updatedAt="after";
  return false;
 }});
 assert.throws(()=>sandbox.persist(candidate,memory.io),/état précédent a été rétabli/);
 assert.equal(memory.state.data,initial);
 assert.equal(memory.storage.data,JSON.stringify(initial));
 assert.equal(memory.storage.updated,"before");
 assert.equal(memory.state.updatedAt,"before");
 assert.equal(memory.state.cancelled,true);
});

test("un état candidat non sérialisable est rejeté avant toute mutation",()=>{
 const initial={tasks:[]},memory=memoryIO(initial),candidate={};candidate.self=candidate;
 assert.throws(()=>sandbox.persist(candidate,memory.io),/ne peuvent pas être enregistrées/);
 assert.equal(memory.state.data,initial);
 assert.equal(memory.storage.data,JSON.stringify(initial));
});

test("une modification concurrente après le point de restauration interrompt l’import",()=>{
 const initial={tasks:[{id:"old"}]},memory=memoryIO(initial);
 const snapshot={serialized:JSON.stringify(initial),localUpdatedAt:"old"};
 memory.state.data={tasks:[{id:"concurrent"}]};
 assert.throws(()=>sandbox.persist({tasks:[{id:"new"}]},{...memory.io,expectedSnapshot:snapshot}),/ont changé/);
});


test("les doublons existants sont détectés sans être supprimés",()=>{
 const payload=validatePayload(basePayload({tasks:[{text:"Préparer le plan"}]})).payload;
 const duplicates=sandbox.findDuplicates(payload,{tasks:[{text:"  preparer le plan  "}]});
 assert.equal(duplicates.length,1);
 assert.ok(duplicates[0].includes("existe déjà"));
});

test("l’aperçu détaille le calibrage et rappelle qu’aucune donnée n’est encore modifiée",()=>{
 const payload=validatePayload(basePayload({tasks:[{text:"Réviser",difficulty:3,importance:4,minutes:60}]})).payload;
 const preview=sandbox.formatPreview(payload,[],[]);
 assert.match(preview,/Réviser/);
 assert.match(preview,/difficulté 3\/4/);
 assert.match(preview,/importance 4\/4/);
 assert.match(preview,/60 min/);
 assert.match(preview,/Aucune donnée n’a encore été modifiée/);
});


test("l’aperçu refuse les JSON trop volumineux avant parsing",()=>{
 assert.throws(()=>parse("x".repeat(1048577)),/taille maximale/);
});

test("une écriture non confirmée par relecture est annulée",()=>{
 const initial={tasks:[{id:"old"}]},candidate={tasks:[{id:"new"}]};
 const memory=memoryIO(initial,{save:()=>true});
 assert.throws(()=>sandbox.persist(candidate,memory.io),/vérification après écriture/);
 assert.equal(memory.state.data,initial);
 assert.equal(memory.storage.data,JSON.stringify(initial));
 assert.equal(memory.state.updatedAt,"before");
});

test("le bouton Importer crée un point de restauration et utilise l’écriture atomique",()=>{
 assert.match(source,/await createLocalRestorePoint\("avant importation planificateur",snapshotData\)/);
 assert.match(source,/plannerCommitImport\(built\.data,snapshot\)/);
 assert.match(source,/pending\.sourceText!==\$\("plannerJson"\)\.value/);
 const plannerSource=source.slice(source.indexOf("/* INES-OS Prompt Planner"),source.indexOf("/* User-configurable daily sleep"));
 assert.ok(plannerSource.length>0);
 assert.doesNotMatch(plannerSource,/Number\(s\.difficulty\)\|\|2/);
 assert.doesNotMatch(plannerSource,/Number\(s\.importance\)\|\|2/);
 assert.doesNotMatch(plannerSource,/Number\(s\.minutes\)\|\|30/);
 assert.doesNotMatch(plannerSource,/function plannerNormalizeObjectCollections/);
});

console.log("Planner import tests: parsing non destructif, contrat v1, validation et compatibilité.");
