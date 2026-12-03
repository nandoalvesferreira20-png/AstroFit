import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { customDay, customMealsFor, importOriginalDay, mealLibrary, planTotals, putDays, slots, snapshot, suggestMenus, weekDates } from "../src/services/customPlans.js";
import { addLog, daily, migrate, plannedFor, plannedLog, resize, validateBackup } from "../src/services/nutrition.js";
import { applyImport, prepareImport } from "../src/services/planImport.js";
import { createBatch, createList, planningMeals } from "../src/services/shopping.js";

const original = JSON.parse(readFileSync(new URL("../src/nutrition/original-plan.json",import.meta.url),"utf8"));
const monday = "2026-11-30";
const thursday = "2026-12-03";
const setup = () => applyImport(migrate({foods:[],waterRecords:[]}),prepareImport(original,[]));

test("biblioteca reúne versões, favoritos e refeições salvas sem duplicar ingredientes idênticos",()=>{
  const data = setup();
  const meals = plannedFor(data,monday);
  const favorite = {...meals[0],id:"favorite",sourceMealId:meals[0].id};
  const custom = {...meals[1],id:"user",items:[resize(meals[1].items[0],200)]};
  const imported = {...meals[2],id:"new",type:"Lanche extra",name:"Ceia"};
  const duplicate = {...meals[0],id:"repeated",items:[...meals[0].items].reverse()};
  const updated = {...data,savedMeals:[favorite,custom],plans:[...data.plans,{id:"new-plan",name:"Nova versão",days:{3:[duplicate,imported]}}]};
  const library = mealLibrary(updated);
  assert.equal(mealLibrary(data).length,12);
  assert.equal(library.length,14);
  const first = library.find(meal=>meal.name===favorite.name);
  assert.equal(first.id,mealLibrary(data)[0].id);
  assert.deepEqual(first.origins,["original"]);
  assert.equal(first.favorite,true);
  assert.ok(library.some(meal=>meal.origins.includes("custom")));
  assert.equal(library.find(meal=>meal.name==="Ceia").category,"Refeições extras");
  assert.equal(mealLibrary({...updated,mealFavorites:{[first.id]:false}}).find(meal=>meal.id===first.id).favorite,false);
});

test("importa e copia dias e semanas com snapshots, complementos e restauração sem alterar o original",()=>{
  const data = setup();
  const source = importOriginalDay(data,monday);
  const old = structuredClone(data.plans);
  const copied = putDays(data,[monday,thursday],[source,source]);
  assert.equal(plannedFor(data,thursday).length,0);
  assert.equal(customDay(copied,thursday).length,4);
  const meal = customDay(copied,thursday)[0];
  const item = meal.items[0];
  const edited = {...meal,items:[resize(item,item.quantity*2),...meal.items.slice(1)],complements:[item]};
  const changed = putDays(copied,[thursday],[[edited]]);
  assert.equal(planTotals([edited]).calories-planTotals([meal]).calories,2*item.calories);
  assert.equal(customDay(changed,monday)[0].items[0].quantity,item.quantity);
  assert.deepEqual(changed.plans,old);

  const dates = weekDates(thursday);
  const nextWeek = weekDates("2026-12-10");
  const template = {id:"model",name:"Semana",mode:"week",createdAt:"2026-12-02T10:00:00Z",
    days:dates.map(date=>customDay(changed,date) ?? null)};
  const withTemplate = {...changed,mealPlanTemplates:[template],mealFavorites:{[meal.libraryId]:true}};
  const restored = validateBackup(JSON.parse(JSON.stringify({format:"astrofit-backup",data:withTemplate})));
  assert.deepEqual(restored,JSON.parse(JSON.stringify(withTemplate)));
  assert.deepEqual(validateBackup({format:"astrofit-backup",data:{...data,customMealPlanDays:undefined}}).customMealPlanDays,{});
  assert.throws(()=>validateBackup({format:"astrofit-backup",data:{...changed,customMealPlanDays:{"2026-02-30":[edited]}}}));
  const next = putDays(restored,nextWeek,restored.mealPlanTemplates[0].days.map(day=>day ?? undefined));
  assert.deepEqual(customDay(next,nextWeek[3]),customDay(restored,thursday));
  assert.equal(customDay(next,nextWeek[1]),undefined);
  assert.deepEqual(customDay(putDays(next,[thursday],[[]]),thursday),[]);
  assert.equal(customDay(putDays(next,[thursday],[undefined]),thursday),undefined);
});

test("sugestões determinísticas mantêm horários fixados e filtram itens disponíveis e restritos",()=>{
  const data = setup();
  const library = mealLibrary(data);
  const lunch = {...snapshot(library.find(meal=>meal.name.includes("Strogonoff"))),pinned:true};
  const result = suggestMenus(library,[lunch],data.settings);
  assert.deepEqual(result,suggestMenus([...library].reverse(),[lunch],data.settings));
  assert.equal(result.options.length,3);
  for(const option of result.options) {
    assert.deepEqual(option.meals.map(meal=>meal.type),slots.filter(type=>type!=="Almoço"));
    const combined = planTotals([lunch,...option.meals]);
    for (const key of Object.keys(combined)) assert.ok(Math.abs(combined[key]-option.totals[key])<1e-8);
  }
  const only = [lunch,...result.options[0].meals].flatMap(meal=>meal.items.map(item=>item.name)).join(",");
  assert.ok(suggestMenus(library,[lunch],data.settings,{available:only}).options.length);
  assert.equal(suggestMenus(library,[lunch],data.settings,{restricted:lunch.items[0].name}).conflict,true);
  assert.equal(suggestMenus(library,[],data.settings,{available:"sem correspondência"}).options.length,0);
});

test("dashboard registra as quantidades planejadas no diário e bloqueia a duplicação ao alternar a origem",()=>{
  const data = setup();
  const originalMeal = plannedFor(data,monday)[1];
  const selected = snapshot(originalMeal);
  selected.complements = [resize(selected.items[0],33)];
  const planned = putDays(data,[monday],[[selected]]);
  assert.equal(daily(planned,monday).logs.length,0);
  const meal = customMealsFor(planned,monday)[0];
  const consumed = addLog(planned,plannedLog(meal,monday));
  assert.equal(daily(consumed,monday).logs[0].items.at(-1).quantity,33);
  assert.equal(daily(consumed,monday).logs[0].origin,"Cardápio personalizado");
  assert.throws(()=>addLog(consumed,plannedLog(originalMeal,monday)),/já foi registrada/);
  assert.throws(()=>addLog(addLog(planned,plannedLog(originalMeal,monday)),plannedLog(meal,monday)),/já foi registrada/);
  assert.equal(daily(putDays(consumed,[monday],[[]]),monday).logs.length,1);
});

test("compras e marmitas usam as escolhas do período, com complementos e quantidades ajustadas",()=>{
  const data = setup();
  const lunch = snapshot(plannedFor(data,monday)[1]);
  const first = lunch.items[0];
  lunch.items = [resize(first,123)];
  lunch.complements = [resize(first,20)];
  const breakfast = snapshot(plannedFor(data,monday)[0]);
  const planned = putDays(data,[thursday],[[lunch,breakfast]]);
  const period = {dates:[thursday],label:"Quinta",source:"custom"};
  assert.equal(planningMeals(planned,period).length,0);
  const choices = planningMeals(planned,period,false,"custom");
  assert.equal(choices.length,2);
  const list = createList(planned,period,choices.map(choice=>({...choice,count:1})),"Compras");
  assert.equal(list.consumption.find(item=>item.foodId===first.foodId).needed,143);
  const batchChoices = planningMeals(planned,period,true,"custom");
  const batch = createBatch(planned,period,batchChoices.map(choice=>({...choice,count:2})),"Marmitas");
  assert.equal(batch.meals.length,1);
  assert.equal(batch.meals[0].prepared.length,2);
  assert.equal(batch.preparations[0].needed,286);
  assert.equal(planned.logs.length,0);
});
