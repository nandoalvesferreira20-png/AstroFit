
import assert from "node:assert/strict";
import test from "node:test";
import original from "../src/nutrition/original-plan.json" with {type:"json"};
import { migrate, validateBackup } from "../src/services/nutrition.js";
import { applyImport, parseCsv, prepareImport } from "../src/services/planImport.js";
import { budget, buyAmount, createBatch, createList, estimate, newListItem, planningMeals, selectionPeriod, shoppingCsv, shoppingText } from "../src/services/shopping.js";

const anchor="2026-11-30";
const week=selectionPeriod({mode:"week",anchor});
const monday=selectionPeriod({mode:"today",anchor});
const foodId="arroz-integral-temperado";
const makeData=()=>applyImport(migrate({foods:[],meals:[],waterRecords:[],bodyRecords:[],exercises:[],workouts:[]}),prepareImport(original,[]));
const selected=(data,period=week,batch=false)=>planningMeals(data,period,batch).map(choice=>({...choice,count:1}));
const budgetItem=patch=>newListItem({name:"Arroz",category:"Cereais e grãos",unit:"g",state:"cru",needed:500,available:200,toBuy:300,...patch});
const quantity=(food,amount,unit=food.unit)=>({...food,quantity:amount,unit});

test("seleção de períodos inclui só refeições existentes e incorpora novos dias ativos",()=>{
  const data=makeData();
  assert.deepEqual(selectionPeriod({mode:"tomorrow",anchor}).dates,["2026-12-01"]);
  assert.deepEqual(selectionPeriod({mode:"days",anchor,days:[0,2,3]}).dates,["2026-11-30","2026-12-02","2026-12-03"]);
  assert.deepEqual(selectionPeriod({mode:"custom",anchor,start:"2026-12-01",end:"2026-12-04"}).dates,["2026-12-01","2026-12-02","2026-12-03","2026-12-04"]);
  assert.throws(()=>selectionPeriod({mode:"custom",anchor,start:"2026-02-30",end:"2026-03-05"}),/período/);
  assert.equal(planningMeals(data,week).length,12);
  const plan=data.plans[0];
  const added={...plan,id:"quinta",days:{...plan.days,3:[{...plan.days[0][1],id:"almoço-quinta"}]}};
  const updated={...data,plans:[...data.plans,added],settings:{...data.settings,planId:added.id}};
  assert.equal(planningMeals(updated,week).length,13);
  assert.ok(planningMeals(updated,week).some(choice=>choice.date==="2026-12-03"));
});

test("consolida 630 g de arroz e multiplica por número de preparos",()=>{
  const data=makeData();
  const choices=selected(data);
  const list=createList(data,week,choices,"Semana");
  const rice=list.consumption.find(item=>item.foodId===foodId);
  assert.equal(rice.needed,630);
  assert.equal(rice.category,"Cereais e grãos");
  assert.equal(list.items.find(item=>item.foodId===foodId).toBuy,null);
  assert.equal(list.consumption.filter(item=>item.name.startsWith("Azeite")).length,2);
  assert.equal(list.consumption.find(item=>item.name.startsWith("Pão")).category,"Pães");
  const changed=choices.map(choice=>choice.date===anchor && choice.meal.type==="Almoço" ? {...choice,count:2} : choice);
  assert.equal(createList(data,week,changed,"Duas porções").consumption.find(item=>item.foodId===foodId).needed,760);
});

test("separa preparações e unidades, e só abate estoques de estado compatível",()=>{
  const data=makeData();
  const rice=data.foods.find(food=>food.id===foodId);
  const riceItem={...quantity(rice,500),foodId};
  const otherUnit={...quantity(rice,160,"ml"),foodId};
  const menu=[{date:anchor,count:1,meal:{items:[riceItem,otherUnit]}}];
  data.shopping.stock=[
    {foodId,unit:"g",state:"cru",quantity:200},
    {foodId,unit:"ml",state:"preparado",quantity:40},
  ];
  const pending=createList(data,monday,menu,"Compatibilidade");
  assert.equal(pending.items.find(item=>item.unit==="g").available,0);
  assert.equal(pending.items.find(item=>item.unit==="ml").available,40);
  data.shopping.rules=[{foodId,unit:"g",type:"factor",output:500,input:500,inputUnit:"g",inputState:"cru"}];
  const list=createList(data,monday,menu,"Compatibilidade");
  const raw=list.items.find(item=>item.state==="cru");
  assert.deepEqual([raw.unit,raw.needed,raw.available,buyAmount(raw)],["g",500,200,300]);
  assert.equal(buyAmount(list.items.find(item=>item.unit==="ml")),null);
});

test("aplica estoque preparado antes do rendimento e compartilha estoque cru entre receitas",()=>{
  const data=makeData();
  const [main,other]=data.foods.filter(food=>food.category==="Preparações completas");
  const rice=data.foods.find(food=>food.id===foodId);
  const riceRule={foodId,unit:"g",type:"factor",output:500,input:200,inputUnit:"g",inputState:"cru"};
  const ingredients=[{foodId,unit:"g",state:"cru",quantity:120}];
  data.shopping.rules=[riceRule,...[main,other].map(food=>({foodId:food.id,unit:"g",type:"recipe",output:300,ingredients}))];
  data.shopping.stock=[
    {foodId,unit:"g",state:"preparado",quantity:250},
    {foodId,unit:"g",state:"cru",quantity:200},
  ];
  const items=[quantity(rice,500),quantity(main,300),quantity(other,300)].map(food=>({...food,foodId:food.id}));
  const list=createList(data,monday,[{date:anchor,meal:{items},count:1}],"Conversão");
  const [raw]=list.items;
  assert.equal(list.items.length,1);
  assert.equal(list.consumption.find(item=>item.foodId===foodId).available,250);
  assert.equal(raw.needed,340);
  assert.equal(raw.available,200);
  assert.equal(raw.toBuy,140);
  assert.equal(data.shopping.stock[1].quantity,200);
});

test("orçamento por kg, litro, unidade e embalagem com arredondamento de embalagens",()=>{
  const byKg=budgetItem({price:20,priceBasis:"kg",paid:5});
  const byLiter=budgetItem({unit:"ml",toBuy:750,price:8,priceBasis:"liter",paid:7});
  const byUnit=budgetItem({unit:"un",toBuy:3,price:2,priceBasis:"unit"});
  const byPack=budgetItem({toBuy:300,price:4,priceBasis:"pack",packSize:250,paid:8});
  assert.deepEqual([byKg,byLiter,byUnit,byPack].map(estimate),[6,6,6,8]);
  assert.equal(estimate({...byKg,unit:"ml"}),null);
  assert.equal(estimate({...byPack,toBuy:0.1+0.2,packSize:0.3}),4);
  assert.equal(estimate({...byKg,override:0}),0);
  assert.equal(estimate({...byKg,toBuy:null}),null);
  assert.deepEqual(budget([byKg,byLiter,byUnit,byPack]),{estimated:26,paid:20,difference:-6});
});

test("exporta texto por categoria, quantidades, marcações e CSV seguro",()=>{
  const item=budgetItem({checked:true,price:20,notes:"=1+2"});
  const list={name:"Mercado",period:monday,items:[item],notes:"Fim de semana"};
  const text=shoppingText(list);
  assert.match(text,/Cereais e grãos/);
  assert.match(text,/\[x\] Arroz .*comprar 300 g.*necessário: 500 g/);
  const [row]=parseCsv(shoppingCsv(list));
  assert.equal(row["A comprar"],"300");
  assert.equal(row.Comprado,"Sim");
  assert.equal(row.Observações,"'=1+2");
});

test("marmitas consolidam receitas, preservam nutrientes por porção e não registram consumo",()=>{
  const data=makeData();
  const choices=selected(data,monday,true).map(choice=>({...choice,count:2}));
  const {meal}=choices[0];
  const preparation=meal.items[0];
  data.shopping.rules=[{foodId:preparation.foodId,unit:preparation.unit,type:"recipe",output:200,ingredients:[{foodId,unit:"g",state:"cru",quantity:50}]}];
  const batch=createBatch(data,monday,choices,"Almoço e jantar");
  assert.deepEqual(batch.meals.map(row=>row.type),["Almoço","Jantar"]);
  assert.equal(batch.meals.flatMap(row=>row.prepared).length,4);
  assert.equal(batch.meals[0].totals.calories,624);
  assert.equal(batch.ingredients[0].needed,100);
  assert.equal(batch.preparations.find(row=>row.foodId===preparation.foodId).needed,400);
  batch.meals[0].prepared[0]=true;
  assert.deepEqual(data.logs,[]);
});

test("backup restaura listas, estoque, checklist e marmitas e preserva backups prévios",()=>{
  const data=makeData();
  const {shopping:discarded,...old}=data;
  assert.equal(discarded.version,1);
  const previous=validateBackup({format:"astrofit-backup",data:old});
  assert.deepEqual(previous.shopping,{version:1,stock:[],rules:[],lists:[],batches:[]});
  data.shopping.stock=[{foodId,unit:"g",state:"cru",quantity:50}];
  data.shopping.rules=[{foodId,unit:"g",type:"factor",output:100,input:50,inputUnit:"g",inputState:"cru"}];
  const list=createList(data,monday,selected(data,monday),"Mercado");
  list.items[0].checked=true;
  data.shopping.lists=[list];
  const batch=createBatch(data,monday,selected(data,monday,true),"Preparo");
  batch.meals[0].prepared[0]=true;
  data.shopping.batches=[batch];
  const backup=JSON.parse(JSON.stringify({format:"astrofit-backup",data}));
  assert.deepEqual(validateBackup(backup).shopping,backup.data.shopping);
  assert.equal(backup.data.shopping.lists[0].items[0].checked,true);
  assert.equal(backup.data.shopping.batches[0].meals[0].prepared[0],true);
  backup.data.shopping.stock[0].quantity=-1;
  assert.throws(()=>validateBackup(backup),/compras no backup/);
});

test("alterações posteriores no cardápio e estoque não alteram a lista salva",()=>{
  const data=makeData();
  const list=createList(data,monday,selected(data,monday),"Histórico");
  const saved=structuredClone(list);
  const rice=data.plans[0].days[0][1].items.find(item=>item.foodId===foodId);
  rice.quantity=999;
  data.foods.find(food=>food.id===foodId).name="Arroz renomeado";
  data.shopping.stock=[{foodId,unit:"g",state:"preparado",quantity:1000}];
  assert.deepEqual(list,saved);
});

