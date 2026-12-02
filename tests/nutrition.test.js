
import assert from "node:assert/strict";
import test from "node:test";
import original from "../src/nutrition/original-plan.json" with {type:"json"};
import {addLog,daily,defaults,foodItem,goals,migrate,plannedFor,plannedLog,resize,shift,suggestions,sum,validFood,validateBackup,weekday} from "../src/services/nutrition.js";
import {applyImport,mealsFromCsv,parseCsv,prepareImport} from "../src/services/planImport.js";

const fresh = () => migrate({foods:[],meals:[],waterRecords:[],workouts:[]});
const monday = "2026-11-30";
const seeded = () => applyImport(fresh(),prepareImport(original,[]));
const manual = {id:"manual",name:"Alimento de teste",quantity:130,unit:"g",calories:172,carbs:34.9,protein:3.4,fat:2.1};
const declared = [454,625,334,588,467,646,331,571,488,618,325,575];
const computed = [455,624,335,587,467,647,332,570,488,617,326,575];
const expectedMacros = [
  [58.5,30,11.1],[66.4,45.9,19.7],[45.5,30.6,3.3],[54.8,44.6,21.2],
  [54.6,30.1,14.3],[75.5,47.4,17.2],[37.3,36,4.2],[56.7,37,21.8],
  [58.3,32.5,14],[64.5,46.2,19.4],[41,31.4,4],[60.7,42.7,18],
];
for (const [index,meal] of original.meals.entries()) {
  test("DOCX · " + meal.name, () => {
    const data=seeded();
    const date=shift(monday,meal.day);
    const stored=plannedFor(data,date).find(entry => entry.id === meal.id);
    assert.equal(stored.original.calories,declared[index]);
    assert.equal(stored.computed.calories,computed[index]);
    const macro = [stored.computed.carbs,stored.computed.protein,stored.computed.fat].map(value => Number(value.toFixed(1)));
    assert.deepEqual(macro,expectedMacros[index]);
    assert.deepEqual(stored.items.map(({foodId,quantity,unit,measure,originalQuantity}) => ({foodId,quantity,unit,measure,originalQuantity})),meal.items.map(({foodId,quantity,unit,measure,originalQuantity}) => ({foodId,quantity,unit,measure,originalQuantity})));
    assert.equal(daily(data,date).total.calories,0);
    const next=addLog(data,plannedLog(stored,date));
    assert.equal(daily(next,date).total.calories,computed[index]);
    assert.throws(() => addLog(next,plannedLog(stored,date)),/já foi registrada/);
  });
}
test("importação idempotente e fechamento sem refeições detalhadas", () => {
  const data=seeded();
  assert.equal(data.foods.length,36);
  assert.equal(data.foods.flatMap(food => food.portions).length,60);
  assert.equal(data.plans[0].discrepancies.length,15);
  assert.equal(data.plans[0].measureNotes.length,6);
  assert.equal(data.plans[0].portionDifferences.length,9);
  assert.equal(data.guidelines.length,8);
  assert.equal(data.guidelines.flatMap(entry => entry.text.split("\n")).length,46);
  assert.equal(applyImport(data,prepareImport(original,data.foods)),data);
  assert.deepEqual(plannedFor(data,shift(monday,3)),[]);
  assert.equal(data.plans[0].dayTotals[3].original.calories,2004);
  assert.equal(data.plans[0].dayTotals[3].computed,null);
});
test("alimento manual, valores proporcionais e preferência pela porção exata", () => {
  assert.ok(validFood(manual));
  assert.ok(!validFood({...manual,quantity:0}));
  assert.ok(!validFood({...manual,protein:-2}));
  const scaled=foodItem(manual,150);
  assert.equal(scaled.calories,172*150/130);
  assert.equal(scaled.carbs,34.9*150/130);
  assert.equal(scaled.protein,3.4*150/130);
  assert.equal(scaled.fat,2.1*150/130);
  const rice=seeded().foods.find(food => food.id==="arroz-integral-temperado");
  assert.equal(foodItem(rice,150).calories,199);
  assert.equal(foodItem(rice,150).measure,"6 colheres de sopa cheias");
  assert.ok(!validFood({...manual,portions:[{...manual,unit:"ml"}]}));
  assert.equal(resize(scaled,130).calories,172);
});
test("histórico anterior e snapshots independentes do banco de alimentos", () => {
  const history={id:"old",foodId:manual.id,quantity:65,date:monday,mealType:"Almoço",createdAt:"2026-11-30T14:00:00Z"};
  const base=migrate({foods:[manual],meals:[history],waterRecords:[],workouts:[{id:"training"}],settings:{calorieGoal:2200}});
  assert.equal(base.logs[0].time,"11:00");
  assert.equal(base.settings.calorieGoal,2200);
  assert.equal(base.settings.waterGoal,3000);
  assert.deepEqual(base.meals,[history]);
  assert.deepEqual(base.workouts,[{id:"training"}]);
  const changed={...base,foods:[{...manual,calories:1000,archived:true}]};
  assert.equal(daily(changed,monday).total.calories,86);
  const missing=migrate({foods:[],meals:[history],waterRecords:[]});
  assert.equal(missing.logs[0].unresolved,true);
});
test("registro personalizado, somas por dia e alterações independentes de metas", () => {
  const base=seeded();
  const record={id:"personal",type:"Almoço",date:monday,items:[foodItem(manual,130)],origin:"Personalizada"};
  const withLog=addLog(base,record);
  record.items[0].calories=0;
  assert.equal(daily(withLog,monday).total.calories,172);
  assert.throws(() => addLog(withLog,record),/já foi registrada/);
  const next={...withLog,logs:[{...withLog.logs[0],items:[foodItem(manual,65)]}],waterRecords:[{id:"w",amount:3500,date:monday}],settings:{...defaults,calorieGoal:2100}};
  assert.equal(daily(next,monday).total.calories,86);
  assert.equal(daily(next,monday).ml,3500);
  assert.equal(goals(next.settings).calories,2100);
  assert.equal(weekday(shift(monday,-1)),6);
  assert.deepEqual(daily(next,shift(monday,1)).total,sum([]));
  assert.deepEqual(daily({...next,logs:[]},monday).logs,[]);
});
test("novo dia via CSV e rejeição de unidade incompatível", () => {
  const data={...seeded(),foods:[...seeded().foods,manual]};
  const csv='mealId;day;type;name;foodId;unit;quantity;measure\nq;3;Almoço;"Novo; almoço";manual;g;75;"½ porção"';
  const payload={id:"novo",name:"Novo",meals:mealsFromCsv(csv)};
  const prepared=prepareImport(payload,data.foods);
  assert.equal(prepared.plan.days[3][0].name,"Novo; almoço");
  assert.equal(prepared.plan.days[3][0].items[0].calories,172*75/130);
  assert.equal(applyImport(data,prepared).plans.length,2);
  assert.throws(() => prepareImport({...payload,meals:mealsFromCsv(csv.replace(";g;",";ml;"))},data.foods),/unidade inválida/);
  assert.throws(() => parseCsv('nome;valor\n"aberto'),/aspas/);
});
test("validação e restauração de backup JSON", () => {
  const data=seeded();
  const envelope={format:"astrofit-backup",data};
  assert.deepEqual(validateBackup(JSON.parse(JSON.stringify(envelope))).plans[0].days[0][0].original,data.plans[0].days[0][0].original);
  assert.throws(() => validateBackup({...envelope,data:{...data,settings:{...data.settings,waterGoal:-1}}}),/Backup incompatível/);
  assert.throws(() => validateBackup({...envelope,data:{...data,waterRecords:[{id:"bad",date:"2026-02-30",amount:200}]}}),/Backup incompatível/);
});
test("assistente determinístico preserva itens obrigatórios", () => {
  const foods=[manual,{...manual,id:"b",name:"Segundo alimento"}];
  const target={calories:258,protein:5.1,carbs:52.35,fat:3.15};
  const first=suggestions(foods,["manual"],target);
  assert.ok(first.length && first.length<=3);
  assert.deepEqual(suggestions(foods,["manual"],target),first);
  assert.ok(first.every(items => items.some(item => item.foodId==="manual")));
  assert.deepEqual(suggestions(foods,["ausente"],target),[]);
});

