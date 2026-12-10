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
const sandbox={};
runInNewContext([
 extractFunction("isHomeTaskVisibleToday"),
 extractFunction("isHomeGoalStepVisibleToday"),
 "globalThis.taskVisible=isHomeTaskVisibleToday;globalThis.stepVisible=isHomeGoalStepVisibleToday;"
].join(String.fromCharCode(10)),sandbox);
const {taskVisible,stepVisible}=sandbox;

test("les actions sans échéance restent visibles comme actions non planifiées",()=>{
 assert.equal(taskVisible({text:"Action libre"}, "2026-12-10"),true);
});
test("les actions prévues aujourd’hui ou en retard restent visibles",()=>{
 assert.equal(taskVisible({deadline:"2026-12-10"}, "2026-12-10"),true);
 assert.equal(taskVisible({deadline:"2026-12-08"}, "2026-12-10"),true);
});
test("les actions dont l’échéance est future sont retirées des priorités du jour",()=>{
 assert.equal(taskVisible({deadline:"2026-12-11"}, "2026-12-10"),false);
 assert.equal(taskVisible({deadline:"2027-01-15"}, "2026-12-10"),false);
});
test("les actions terminées ou abandonnées ne réapparaissent pas",()=>{
 assert.equal(taskVisible({deadline:"2026-12-10",done:true}, "2026-12-10"),false);
 assert.equal(taskVisible({deadline:null,abandonedAt:123}, "2026-12-10"),false);
});
test("une étape d’objectif avec sa propre échéance apparaît le jour prévu et après",()=>{
 const goal={deadline:"2027-01-01"};
 assert.equal(stepVisible(goal,{deadline:"2026-12-10"}, "2026-12-10"),true);
 assert.equal(stepVisible(goal,{deadline:"2026-12-08"}, "2026-12-10"),true);
});
test("une étape datée dans le futur reste hors des priorités du jour",()=>{
 assert.equal(stepVisible({deadline:"2026-12-10"},{deadline:"2026-12-12"}, "2026-12-10"),false);
});
test("sans échéance propre, une étape hérite de l’échéance de son objectif",()=>{
 assert.equal(stepVisible({deadline:"2026-12-11"},{deadline:null}, "2026-12-10"),false);
 assert.equal(stepVisible({deadline:"2026-12-10"},{deadline:null}, "2026-12-10"),true);
 assert.equal(stepVisible({deadline:"2026-12-08"},{deadline:null}, "2026-12-10"),true);
});
test("une étape d’objectif sans aucune échéance reste dans le projet, pas dans le jour",()=>{
 assert.equal(stepVisible({deadline:null},{deadline:null}, "2026-12-10"),false);
 assert.equal(stepVisible({},{}, "2026-12-10"),false);
});
test("les étapes terminées restent masquées même lorsque leur échéance arrive",()=>{
 assert.equal(stepVisible({deadline:"2026-12-10"},{deadline:null,done:true}, "2026-12-10"),false);
});
