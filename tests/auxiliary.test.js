
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import original from "../src/nutrition/original-plan.json" with {type:"json"};
import { prepareFileImport } from "../src/services/auxiliaryImport.js";
import { addLog, defaults, foodItem, migrate, nutrients, per100, plannedLog, resize, suggestions, validFood, validateBackup } from "../src/services/nutrition.js";
import { applyImport, parseCsv, prepareImport } from "../src/services/planImport.js";

const fixture = name => readFileSync(new URL("./fixtures/auxiliary/" + name,import.meta.url),"utf8");
const json = fixture("cardapio_app.json");
const foods = fixture("alimentos_cardapio.csv");
const portions = fixture("porcoes_cardapio.csv");
const meals = fixture("refeicoes_cardapio.csv");
const empty = () => migrate({foods:[],meals:[],waterRecords:[],bodyRecords:[],exercises:[],workouts:[]});
const seeded = () => applyImport(empty(),prepareImport(original,[]));
const files = (filename,source = fixture(filename)) => ({filename,source,foodCsv:foods,portionCsv:portions});
const keys = Object.keys(nutrients);
const nativeFields = ["kcal","carboidratos_g","proteinas_g","gorduras_g"];
const readValues = (entry, fields) => fields.map(key => Number(entry[key]));

for (const name of ["cardapio_app.json","refeicoes_cardapio.csv"]) {
  test(name + " e CSVs de alimentos e porções reconciliam as 12 refeições", () => {
    const data = seeded();
    const preview = prepareFileImport(files(name),data,original);
    assert.deepEqual(preview.sourceCounts,{foods:35,portions:59,meals:12,items:73});
    assert.equal(preview.foods.length,36);
    assert.equal(preview.foods.flatMap(food => food.portions).length,60);
    assert.equal(preview.plan.discrepancies.length,15);
    assert.equal(preview.plan.portionDifferences.length,9);
    assert.equal(preview.plan.measureNotes.length,6);
    assert.equal(preview.plan.id,original.id);
    assert.deepEqual(preview.plan.days,data.plans[0].days);
    assert.deepEqual(preview.plan.dayTotals,data.plans[0].dayTotals);
    assert.equal(preview.review.length,name.endsWith(".json") ? 14 : 7);
    assert.ok(preview.review.every(entry => /reúne usos de azeite|Base por 100 diferente/.test(entry.message)));
    assert.equal(applyImport(data,preview),data);
    assert.equal(applyImport(empty(),preview).plans.length,1);
  });
}

test("todas as linhas JSON e CSV de refeições correspondem aos valores e medidas do DOCX", () => {
  const parsed=JSON.parse(json);
  const jsonItems=parsed.refeicoes.flatMap(meal => meal.itens);
  const csvItems=parseCsv(meals);
  const originalItems=original.meals.flatMap(meal => meal.items);
  assert.equal(jsonItems.length,73);
  assert.equal(csvItems.length,73);
  for (const [i,item] of originalItems.entries()) {
    for (const row of [jsonItems[i],csvItems[i]]) {
      assert.deepEqual([row.nome_original.trim(),row.quantidade_original.trim(),Number(row.quantidade),row.unidade.toLowerCase(),row.medida_caseira.trim()],
        [item.name,item.originalQuantity,item.quantity,item.unit,item.measure]);
      assert.deepEqual(readValues(row,nativeFields),readValues(item,keys));
    }
  }
  for (const [index,meal] of parsed.refeicoes.entries()) {
    assert.deepEqual(readValues(meal.total_documento,nativeFields),readValues(original.meals[index].original,keys));
  }
  assert.deepEqual(parsed.dias.map(day => readValues(day.total_documento,nativeFields)),
    Object.values(original.dayTotals).map(day => readValues(day,keys)));
  assert.deepEqual(parsed.metas,{kcal:defaults.calorieGoal,carboidratos_g:defaults.carbs,proteinas_g:defaults.protein,gorduras_g:defaults.fat,agua_ml:defaults.waterGoal,agua_faixa_ml:[defaults.waterMin,defaults.waterMax]});
});

test("reconciliação sinaliza os valores auxiliares divergentes e preserva os valores oficiais", () => {
  const changed=JSON.parse(json);
  changed.refeicoes[0].itens[0].kcal=999;
  changed.refeicoes[0].total_documento.kcal=999;
  changed.alimentos[0].por_100.kcal=999;
  changed.metas.kcal=1800;
  const preview=prepareFileImport(files("cardapio_app.json",JSON.stringify(changed)),seeded(),original);
  assert.ok(preview.review.some(entry => entry.source==="JSON de metas"));
  assert.ok(preview.review.some(entry => entry.record==="M01" && entry.message.includes("Total declarado")));
  assert.ok(preview.review.some(entry => entry.record==="M01" && entry.message.includes("nutrientes divergentes")));
  assert.ok(preview.review.some(entry => entry.record==="A001" && entry.message.includes("por 100 divergentes")));
  assert.equal(preview.plan.days[0][0].original.calories,454);
  assert.equal(preview.plan.days[0][0].items[0].calories,68);
});

test("linhas repetidas são sinalizadas sem gerar cadastros duplicados", () => {
  const duplicatePortions=portions.trimEnd()+"\n"+portions.split(/\r?\n/)[1];
  const duplicateMeals=meals.trimEnd()+"\n"+meals.split(/\r?\n/)[1];
  const data=seeded();
  const preview=prepareFileImport({...files("refeicoes_cardapio.csv",duplicateMeals),portionCsv:duplicatePortions},data,original);
  assert.equal(preview.sourceCounts.items,73);
  assert.equal(preview.sourceCounts.portions,59);
  assert.equal(preview.review.filter(entry => /repetida/.test(entry.message)).length,2);
  assert.equal(applyImport(data,preview),data);
});

test("catálogo completo: original exato, quantidade personalizada, unidade e assistente", () => {
  const data=seeded();
  for (const food of data.foods) {
    assert.ok(validFood(food));
    assert.ok(food.category && food.source===original.source);
    const calculated=per100(food);
    assert.deepEqual(readValues(calculated,keys),keys.map(key=>food[key]*100/food.quantity));
    for (const part of food.portions) {
      const item=foodItem(food,part.quantity,part);
      assert.deepEqual(readValues(item,keys),readValues(part,keys));
      assert.equal(item.measure,part.measure);
    }
  }
  const rice=data.foods.find(food=>food.id==="arroz-integral-temperado");
  const milk=data.foods.find(food=>food.id==="leite-desnatado");
  assert.equal(foodItem(rice,150).calories,199);
  assert.equal(foodItem(rice,151.25).calories,172*151.25/130);
  assert.equal(foodItem(milk,100).unit,"ml");
  assert.equal(foodItem(milk,100).protein,3.3);
  assert.equal(resize(foodItem(milk,100),125).protein,3.3*125/100);
  const required=[rice.id,milk.id];
  const results=suggestions([rice,milk],required,{calories:300,carbs:45,protein:10,fat:3});
  assert.ok(results.length>0 && results.length<=3);
  assert.ok(results.every(items=>required.every(foodId=>items.some(item=>item.foodId===foodId))));
  assert.ok(results.every(items=>items.find(item=>item.foodId===milk.id).unit==="ml"));
});

test("complemento de quinta preserva histórico, backups e preferências", () => {
  const base=seeded();
  const withLog=addLog(base,plannedLog(base.plans[0].days[0][0],"2026-11-30"));
  const prior={...withLog,originalPlanInstalled:true,
    waterRecords:[{id:"water",date:"2026-11-30",amount:250}],
    weightLogs:[{id:"weight",date:"2026-11-30",weight:100}],
    savedMeals:[{id:"favorite",items:withLog.logs[0].items}],
    settings:{...withLog.settings,calorieGoal:2100,waterGoal:3250,theme:"dark"}};
  const restored=validateBackup(JSON.parse(JSON.stringify({format:"astrofit-backup",data:prior})));
  const header=meals.split(/\r?\n/)[0];
  const source=header+"\nM13;Quinta-feira;Almoço;Arroz da quinta;A011;Arroz integral temperado;150 g;150;g;6 colheres de sopa cheias;200;40.2;3.9;2.5";
  const preview=prepareFileImport({...files("refeicoes_cardapio.csv",source),identifier:"novo",version:"Segunda a quinta"},restored,original);
  assert.equal(preview.additionalMeals,1);
  assert.equal(preview.plan.days[3][0].items[0].foodId,"arroz-integral-temperado");
  assert.equal(preview.plan.days[3][0].items[0].calories,199);
  assert.equal(preview.plan.days[0][0].source,original.source);
  const updated=applyImport(restored,preview);
  assert.equal(updated.plans.length,2);
  assert.deepEqual(updated.foods,restored.foods);
  for (const key of ["logs","waterRecords","weightLogs","savedMeals","settings","guidelines"]) assert.deepEqual(updated[key],restored[key]);
  assert.equal(applyImport(updated,preview),updated);
  assert.ok(validateBackup({format:"astrofit-backup",data:updated}));
});

