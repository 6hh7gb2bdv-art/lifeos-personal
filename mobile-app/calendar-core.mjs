function validDay(value){if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const date=new Date(value+"T12:00:00Z");return !Number.isNaN(date.getTime())&&date.toISOString().slice(0,10)===value}
function addDays(day,amount){if(!validDay(day))throw new TypeError("Invalid calendar day");const d=new Date(day+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+Number(amount||0));return d.toISOString().slice(0,10)}
function weekday(day){return new Date(day+"T12:00:00Z").getUTCDay()}
function weekStart(day){return addDays(day,-((weekday(day)+6)%7))}
function daysBetween(start,end){const out=[];for(let d=start;d<=end;d=addDays(d,1))out.push(d);return out}
function list(value){return Array.isArray(value)?value:[]}
function overlaps(start,end,from,to){return start<=to&&end>=from}
function parisDay(timestamp){
 if(timestamp===null||timestamp===undefined||timestamp==="")return null;
 const value=Number(timestamp);if(!Number.isFinite(value))return null;
 const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(value));
 const fields=Object.fromEntries(parts.filter(part=>part.type!=="literal").map(part=>[part.type,part.value]));
 return fields.year&&fields.month&&fields.day?fields.year+"-"+fields.month+"-"+fields.day:null;
}
function projectCalendar(data,from,to){
 if(!validDay(from)||!validDay(to)||from>to)throw new TypeError("Invalid calendar range");
 const items=[];
 list(data.tasks).forEach(task=>{if(!task.abandonedAt&&task.deadline&&validDay(task.deadline)&&task.deadline>=from&&task.deadline<=to)items.push({id:"task:"+task.id,source:"task",sourceId:task.id,type:"Action",title:task.text,area:task.area||"Personnel",startDate:task.deadline,endDate:task.deadline,time:task.time||null,priority:task.priority||"normal",done:!!task.done,abandoned:!!task.abandonedAt})});
 [...list(data.goals),...list(data.completedGoals)].forEach(goal=>{
  if(goal.deadline&&validDay(goal.deadline)&&goal.deadline>=from&&goal.deadline<=to)items.push({id:"goal:"+goal.id,source:"goal",sourceId:goal.id,type:"Objectif",title:goal.name,area:goal.area||"Personnel",startDate:goal.deadline,endDate:goal.deadline,time:null,done:!!goal.completedAt});
  list(goal.steps).forEach(step=>{if(step.deadline&&validDay(step.deadline)&&step.deadline>=from&&step.deadline<=to)items.push({id:"step:"+goal.id+":"+step.id,source:"step",sourceId:goal.id,stepId:step.id,type:"Étape",title:step.text,area:step.area||goal.area||"Personnel",context:goal.name,startDate:step.deadline,endDate:step.deadline,time:step.time||null,done:!!step.done})});
 });
 list(data.habits).forEach(habit=>{
  const days=Array.isArray(habit.days)?habit.days:[0,1,2,3,4,5,6];
  daysBetween(from,to).forEach(day=>{if(days.includes(weekday(day)))items.push({id:"habit:"+habit.id+":"+day,source:"habit",sourceId:habit.id,type:"Habitude",title:habit.name,area:habit.area||habit.domain||"Personnel",startDate:day,endDate:day,time:habit.time||null,done:list(habit.logs).includes(day),recurring:true})});
 });
 list(data.calendarEvents).forEach(event=>{
  const start=validDay(event.startDate)?event.startDate:null,end=event.endDate==null||event.endDate===""?start:validDay(event.endDate)?event.endDate:null;
  if(start&&end&&start<=end&&overlaps(start,end,from,to))items.push({id:"event:"+event.id,source:"event",sourceId:event.id,type:"Événement",title:event.title,startDate:start,endDate:end,time:event.time||null,done:false,multiDay:start!==end});
 });
 return items.sort((a,b)=>a.startDate.localeCompare(b.startDate)||(a.time||"").localeCompare(b.time||"")||a.title.localeCompare(b.title,"fr"));
}
function organization(data,today){
 const tasks=list(data.tasks).filter(t=>!t.done&&!t.abandonedAt);
 const goals=list(data.goals).filter(g=>!g.completedAt);
 const entries=[
  ...tasks.map(t=>({source:"task",sourceId:t.id,type:"Action",title:t.text,date:t.deadline||null,time:t.time||null})),
  ...goals.filter(g=>g.deadline).map(g=>({source:"goal",sourceId:g.id,type:"Objectif",title:g.name,date:g.deadline,time:null})),
  ...goals.flatMap(g=>list(g.steps).filter(s=>!s.done).map(s=>({source:"step",sourceId:g.id,stepId:s.id,type:"Étape",title:s.text,context:g.name,date:s.deadline||null,time:s.time||null})))
 ];
 const overdue=entries.filter(x=>x.date&&x.date<today);
 const projectedUpcoming=projectCalendar(data,today,addDays(today,14)).filter(x=>(x.source==="habit"||x.source==="event")&&!x.done).map(x=>({source:x.source,sourceId:x.sourceId,type:x.type,title:x.title,date:x.startDate,time:x.time||null}));
 const upcoming=entries.filter(x=>x.date&&x.date>=today).concat(projectedUpcoming).sort((a,b)=>a.date.localeCompare(b.date)||(a.time||"").localeCompare(b.time||""));
 const noDate=tasks.filter(t=>!t.deadline).map(t=>({source:"task",sourceId:t.id,type:"Action",title:t.text,date:null,time:t.time||null})).concat(goals.flatMap(g=>list(g.steps).filter(s=>!s.done&&!s.deadline).map(s=>({source:"step",sourceId:g.id,stepId:s.id,type:"Étape",title:s.text,context:g.name,date:null,time:s.time||null}))));
 const weekEnd=addDays(weekStart(today),6);
 const projectedToday=projectCalendar(data,today,today);
 const projectedWeek=projectCalendar(data,weekStart(today),weekEnd);
 const todayItems=entries.filter(x=>x.date===today).concat(projectedToday.filter(x=>x.source==="habit"||x.source==="event"));
 const thisWeek=entries.filter(x=>x.date&&x.date>=weekStart(today)&&x.date<=weekEnd).concat(projectedWeek.filter(x=>x.source==="habit"||x.source==="event"));
 return {today:todayItems,thisWeek,overdue,upcoming,noDate};
}
function buildWeeklyReport(data,start,today=start){
 const end=addDays(start,6);
 const tasks=list(data.tasks),habits=list(data.habits),goals=list(data.goals);
 const completedActions=tasks.filter(t=>{if(!t.done||t.completedAt===null||t.completedAt===undefined||!Number.isFinite(Number(t.completedAt))||t.abandonedAt||(t.createdAt!==null&&t.createdAt!==undefined&&Number(t.completedAt)===Number(t.createdAt)))return false;const day=parisDay(t.completedAt);return !!day&&day>=start&&day<=end});
 const completedHabits=habits.flatMap(h=>list(h.logs).filter(day=>validDay(day)&&day>=start&&day<=end).map(day=>({habitId:h.id,name:h.name,day,time:h.time||null}))).sort((a,b)=>a.day.localeCompare(b.day)||(a.time||"").localeCompare(b.time||""));
 const pendingActions=tasks.filter(t=>!t.done&&!t.abandonedAt);
 const overdueActions=pendingActions.filter(t=>t.deadline&&t.deadline<today);
 const unfinishedSteps=goals.flatMap(g=>list(g.steps).filter(s=>!s.done).map(s=>({goalId:g.id,goalName:g.name,stepId:s.id,text:s.text,deadline:s.deadline||null,time:s.time||null})));
 const activeGoals=goals.filter(g=>!g.completedAt);
 const upcoming=projectCalendar(data,today,addDays(today,14)).filter(x=>!x.done&&(x.source!=="habit"||x.startDate>=today)).sort((a,b)=>{
  const rank={high:0,normal:1,low:2},aRank=a.source==="task"?(rank[a.priority]??1):1,bRank=b.source==="task"?(rank[b.priority]??1):1;
  return aRank-bRank||a.startDate.localeCompare(b.startDate)||(a.time||"").localeCompare(b.time||"");
 });
 return {start,end,completedActions,completedHabits,pendingActions,overdueActions,unfinishedSteps,activeGoals,upcoming};
}
function setTaskDeadline(task,deadline){if(!task||task.done||task.abandonedAt)return false;if(deadline!==null&&deadline!==""&&!validDay(deadline))return false;task.deadline=deadline||null;return true}
function abandonTask(task,at){if(!task||task.done||task.abandonedAt)return false;task.abandonedAt=Number.isFinite(Number(at))?Number(at):Date.now();return true}
function moveEvent(event,startDate,endDate){if(!event||!validDay(startDate)||!validDay(endDate)||endDate<startDate)return false;event.startDate=startDate;event.endDate=endDate;return true}
export {validDay,addDays,weekday,weekStart,daysBetween,parisDay,projectCalendar,organization,buildWeeklyReport,setTaskDeadline,abandonTask,moveEvent};
