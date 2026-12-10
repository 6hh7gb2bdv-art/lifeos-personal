import test from "node:test";
import assert from "node:assert/strict";
import * as c from "../mobile-app/calendar-core.mjs";
import { readFileSync } from "node:fs";
const html=readFileSync(new URL("../mobile-app/index.html",import.meta.url),"utf8")+"\n"+readFileSync(new URL("../mobile-app/app.js",import.meta.url),"utf8");
assert.match(html, /abandonedAt:t\.abandonedAt\|\|null/, "task abandonment must be serialized for bidirectional synchronization");
assert.match(html, /status:t\.abandonedAt\?"CANCELLED"/, "abandoned tasks must not be sent as pending tasks");
assert.match(html, /Object\.prototype\.hasOwnProperty\.call\(item\.payload\|\|\{\},"abandonedAt"\)/, "incoming task abandonment metadata must be reconciled");
assert.match(html, /const nextDeadline=input\.value\|\|null/, "calendar must allow clearing a source deadline");
assert.match(html, /display:"flex",flexWrap:"wrap",justifyContent:"flex-end"/, "compact editor actions must wrap and remain inside the dialog");
assert.match(html, /setProperty\("flex","1 1 140px","important"\)/, "compact action buttons must share the available row width without fixed overflow");
assert.match(html, /setProperty\("width","auto","important"\)/, "compact action buttons must not force a full parent width");

assert.match(html, /const hasLocalRecords=\[[^\]]*data\.calendarEvents/, "calendar events must count as local account data");
assert.match(html, /const arrays=\["tasks","goals","completedGoals","habits","calendarEvents"/, "cloud snapshots must recognize calendar events");
assert.match(html, /if\(!Array\.isArray\(state\.calendarEvents\)\)state\.calendarEvents=\[\]/, "cloud snapshots must normalize the calendar event collection");
assert.match(html, /const arrayKeys=\["tasks","goals","completedGoals","habits","calendarEvents"/, "backup restoration must validate and retain calendar events");
assert.match(html, /const legacyKeys=\["tasks","goals","completedGoals","habits","calendarEvents"/, "event-only legacy backups must be recognized");
assert.match(html, /const hasAbandonment=Object\.prototype\.hasOwnProperty\.call\(item\.payload\|\|\{\},"abandonedAt"\)/, "incoming task abandonment metadata must be reconciled");
assert.match(html, /task\.abandonedAt=abandonedAt/, "a remotely abandoned task must remain abandoned in local data");
assert.match(html, /delete task\.abandonedAt/, "an explicit remote un-abandon marker must clear the local abandonment marker");
const data={
 tasks:[
  {id:"a",text:"Action datée",deadline:"2026-12-01",time:"09:00",done:false},
  {id:"b",text:"Sans date",deadline:null,done:false},
  {id:"c",text:"Terminée",deadline:"2026-12-02",done:true,completedAt:Date.parse("2026-12-02T10:00:00Z")},
  {id:"d",text:"Abandonnée",deadline:"2026-12-03",done:false,abandonedAt:1}
 ],
 goals:[{id:"g",name:"Projet",deadline:"2026-12-04",steps:[{id:"s",text:"Étape",deadline:"2026-12-05",done:false},{id:"s2",text:"Étape terminée",deadline:"2026-12-06",done:true}]}],
 completedGoals:[],
 habits:[{id:"h",name:"Lecture",time:"08:00",days:[1,3,5],logs:["2026-11-30","2026-12-02"]}],
 calendarEvents:[{id:"e",title:"Événement multi-jours",startDate:"2026-12-01",endDate:"2026-12-03",time:"14:00"}],
 progression:{xp:100}
};
test("calendar dates reject impossible Gregorian dates",()=>{assert.equal(c.validDay("2026-02-31"),false);assert.equal(c.validDay("2026-02-28"),true);assert.equal(c.validDay("2026-13-01"),false)});
test("an explicitly empty habit schedule stays empty like the Routine module",()=>{const source={tasks:[],goals:[],habits:[{id:"empty",name:"No days",days:[],logs:[]}],calendarEvents:[]};assert.equal(c.projectCalendar(source,"2026-12-01","2026-12-07").filter(x=>x.source==="habit").length,0)});
test("undated unfinished goal steps appear in the undated organization list",()=>{const source={tasks:[],goals:[{id:"g",name:"Goal",steps:[{id:"s",text:"Step",done:false,deadline:null}]}],habits:[],calendarEvents:[]};assert.ok(c.organization(source,"2026-12-05").noDate.some(x=>x.source==="step"&&x.stepId==="s"))});
test("legacy completion timestamps equal to creation are not misreported as verified completions",()=>{const source={tasks:[{id:"legacy",text:"Old task",done:true,createdAt:1000,completedAt:1000}],habits:[],goals:[],calendarEvents:[]};assert.equal(c.buildWeeklyReport(source,"1970-01-01","1970-01-01").completedActions.length,0)});
test("organization keeps completed habit occurrences visibly completed",()=>{const source={tasks:[],goals:[],habits:[{id:"h",name:"Habit",days:[6],logs:["2026-12-05"]}],calendarEvents:[]};assert.equal(c.organization(source,"2026-12-05").today.find(x=>x.source==="habit").done,true)});
test("week boundaries use Monday as first day",()=>{assert.equal(c.weekStart("2026-12-05"),"2026-11-30");assert.equal(c.addDays("2026-12-31",1),"2027-01-01")});
test("calendar projects source objects once and expands recurring habits by scheduled day",()=>{
 const items=c.projectCalendar(data,"2026-11-30","2026-12-06");
 assert.equal(items.filter(x=>x.id==="task:a").length,1);
 assert.equal(items.filter(x=>x.source==="habit").length,3);
 assert.equal(items.filter(x=>x.id==="event:e").length,1);
 assert.ok(items.some(x=>x.source==="step"&&x.stepId==="s"));
 assert.ok(!items.some(x=>x.source==="task"&&x.sourceId==="b"));
});
test("organization exposes today, this week, overdue, upcoming and undated tasks",()=>{
 const o=c.organization(data,"2026-12-05");
 assert.ok(o.today.some(x=>x.source==="step"&&x.stepId==="s"));
 assert.ok(o.overdue.some(x=>x.source==="task"&&x.sourceId==="a"));
 assert.ok(o.noDate.some(x=>x.sourceId==="b"));
 assert.ok(o.thisWeek.some(x=>x.source==="goal"));
});
test("weekly report uses recorded completion timestamps and habit logs without mutating data",()=>{
 const before=JSON.stringify(data);
 const report=c.buildWeeklyReport(data,"2026-11-30","2026-12-05");
 assert.equal(report.completedActions.length,1);
 assert.equal(report.completedHabits.length,2);
 assert.equal(report.pendingActions.length,2);
 assert.equal(report.overdueActions.length,1);
 assert.equal(report.unfinishedSteps.length,1);
 assert.equal(report.activeGoals.length,1);
 assert.ok(!report.upcoming.some(x=>x.source==="task"&&x.sourceId==="c"),"completed actions must not appear in upcoming priorities");
 assert.equal(JSON.stringify(data),before);
});
test("postponing or clearing a deadline does not award XP or mark an action complete",()=>{
 const task={id:"x",done:false,deadline:"2026-11-01"};
 const xp=data.progression.xp;
 assert.equal(c.setTaskDeadline(task,"2026-12-07"),true);
 assert.equal(task.done,false);assert.equal(data.progression.xp,xp);
 assert.equal(c.setTaskDeadline(task,null),true);assert.equal(task.deadline,null);
});
test("abandonment is explicit and preserves the task record without XP",()=>{
 const task={id:"keep",text:"À conserver",done:false};
 const xp=data.progression.xp;
 assert.equal(c.abandonTask(task,1234),true);
 assert.equal(task.abandonedAt,1234);assert.equal(task.text,"À conserver");
 assert.equal(c.abandonTask(task,9999),false);assert.equal(data.progression.xp,xp);
});
test("multi-day event moves as one source record",()=>{
 const event={id:"e",startDate:"2026-12-01",endDate:"2026-12-03"};
 assert.equal(c.moveEvent(event,"2026-12-08","2026-12-10"),true);
 assert.equal(event.startDate,"2026-12-08");assert.equal(event.endDate,"2026-12-10");
 assert.equal(c.moveEvent(event,"2026-12-10","2026-12-08"),false);
});

test("Paris calendar days are derived independently of browser locale formatting",()=>{
 assert.equal(c.parisDay(Date.parse("2026-12-05T22:59:59Z")),"2026-12-05");
 assert.equal(c.parisDay(Date.parse("2026-12-05T23:00:00Z")),"2026-12-06");
 assert.equal(c.parisDay(Date.parse("2026-03-29T01:00:00Z")),"2026-03-29","DST transition must not shift the Paris calendar date");
 assert.equal(c.parisDay(null),null);
});
test("weekly completion attribution respects the Europe/Paris Monday boundary",()=>{
 const source={tasks:[
  {id:"before",text:"Dimanche soir",done:true,createdAt:1,completedAt:Date.parse("2026-12-06T22:59:59Z")},
  {id:"after",text:"Lundi minuit",done:true,createdAt:2,completedAt:Date.parse("2026-12-06T23:00:00Z")}
 ],habits:[],goals:[],calendarEvents:[]};
 const report=c.buildWeeklyReport(source,"2026-12-07","2026-12-07");
 assert.deepEqual(report.completedActions.map(task=>task.id),["after"]);
});
test("weekly preparation prioritizes high-priority actions before earlier normal-priority dates",()=>{
 const source={tasks:[
  {id:"normal",text:"Normal demain",done:false,priority:"normal",deadline:"2026-12-06"},
  {id:"high",text:"Prioritaire plus tard",done:false,priority:"high",deadline:"2026-12-12"},
  {id:"low",text:"Faible",done:false,priority:"low",deadline:"2026-12-07"}
 ],habits:[],goals:[],calendarEvents:[]};
 const report=c.buildWeeklyReport(source,"2026-12-05","2026-12-05");
 assert.deepEqual(report.upcoming.map(item=>item.sourceId),["high","normal","low"]);
});
