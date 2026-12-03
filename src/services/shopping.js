
import { fmt, id, plannedFor, shift, sum, weekday } from "./nutrition.js";
import { customMealsFor } from "./customPlans.js";
import { csvCell } from "./planImport.js";
import { shoppingCategories } from "./shoppingStorage.js";

export const stockKey = item => JSON.stringify([item.foodId,item.unit,item.state]);
export const ruleKey = item => JSON.stringify([item.foodId,item.unit]);
export const dateLabel = value => value.split("-").reverse().join("/");
const validDate = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
export function selectionPeriod({mode,anchor,start,end,days}) {
  if (!validDate(anchor)) throw new Error("Data inválida.");
  if (mode === "today" || mode === "tomorrow") {
    const date = mode === "today" ? anchor : shift(anchor,1);
    return { dates:[date],label:dateLabel(date) };
  }
  const monday = shift(anchor,-weekday(anchor));
  const from = mode === "custom" ? start : monday;
  const through = mode === "custom" ? end : shift(monday,6);
  const duration = (Date.parse(through)-Date.parse(from))/86400000;
  if (!validDate(from) || !validDate(through) || duration < 0 || duration >= 366) {
    throw new Error("Selecione um período de até 366 dias.");
  }
  const dates = Array.from({length:duration+1},(_,index) => shift(from,index))
    .filter(value => mode !== "days" || days.includes(weekday(value)));
  if (!dates.length) throw new Error("Selecione ao menos um dia da semana.");
  return { dates,label:mode === "days" ? dates.map(dateLabel).join(", ") : dateLabel(from)+" a "+dateLabel(through) };
}
export function planningMeals(data, period, onlyBatch = false, source = "original") {
  return period.dates.flatMap(date => (source==="custom" ? customMealsFor(data,date) : plannedFor(data,date))
    .filter(meal => !onlyBatch || ["Almoço","Jantar"].includes(meal.type))
    .map(meal => ({date,meal,key:JSON.stringify([date,meal.id])})));
}
function categoryFor(food) {
  if (/\bp[aã]o\b|\bp[aã]es\b/i.test(food?.name ?? "")) return "Pães";
  const aliases = {"Gorduras e óleos":"Óleos e temperos","Cereais e carboidratos":"Cereais e grãos","Preparações completas":"Outros"};
  return shoppingCategories.includes(food?.category) ? food.category : aliases[food?.category] ?? "Outros";
}
function add(byKey,key,item,amount) {
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("Revise as quantidades e os rendimentos selecionados.");
  const needed = (byKey.get(key)?.needed ?? 0)+amount;
  if (!Number.isFinite(needed)) throw new Error("Quantidade fora do limite.");
  byKey.set(key,{...item,needed});
}
function preparations(selected,catalog) {
  const output = new Map();
  for (const {meal,count} of selected) {
    if (!Number.isInteger(count) || count < 1 || count > 99) throw new Error("Use de 1 a 99 porções por refeição.");
    for (const item of meal.items) {
      const food=catalog.get(item.foodId);
      add(output,ruleKey(item),{foodId:item.foodId,name:food?.name ?? item.name,unit:item.unit,category:categoryFor(food)},item.quantity*count);
    }
  }
  return [...output.values()];
}
function ingredientRows(preparation,rule,quantity,catalog) {
  if (rule.type === "factor") return [{...preparation,state:rule.inputState,unit:rule.inputUnit,quantity:quantity*rule.input/rule.output}];
  return rule.ingredients.map(item => {
    const food=catalog.get(item.foodId);
    if (!food) throw new Error("Ingrediente da receita está indisponível.");
    return {...item,name:food.name,category:categoryFor(food),quantity:item.quantity*quantity/rule.output};
  });
}
function availableFrom(stock,item,needed) {
  const key = stockKey(item);
  const available = Math.min(needed,stock.get(key) ?? 0);
  stock.set(key,(stock.get(key) ?? 0)-available);
  return available;
}
export const newListItem = item => ({id:id(),state:"indefinido",checked:false,override:null,price:null,priceBasis:item.unit==="g" ? "kg" : item.unit==="ml" ? "liter" : "unit",packSize:1,paid:null,notes:"",...item});
const entry = (name,period) => ({id:id(),name:name.trim(),period,notes:"",createdAt:new Date().toISOString()});
export function createList(data,period,selected,name) {
  if (!name.trim()) throw new Error("Informe um nome para a lista.");
  if (period && !selected.length) throw new Error("Selecione ao menos uma refeição.");
  const catalog = new Map(data.foods.map(food => [food.id,food]));
  const rules = new Map(data.shopping.rules.map(rule => [ruleKey(rule),rule]));
  const stock = new Map(data.shopping.stock.map(item => [stockKey(item),item.quantity]));
  const demands = new Map();
  const pending = [];
  const consumption = preparations(selected,catalog).map(preparation => {
    const asPrepared={...preparation,state:"preparado"};
    const available = availableFrom(stock,asPrepared,preparation.needed);
    const remaining = preparation.needed-available;
    const rule=rules.get(ruleKey(preparation));
    if (remaining > 0 && rule) {
      for (const {quantity,...item} of ingredientRows(preparation,rule,remaining,catalog)) add(demands,stockKey(item),item,quantity);
    } else if (remaining > 0) {
      pending.push(newListItem({...asPrepared,available,toBuy:null,unresolved:true}));
    }
    return {...preparation,available};
  });
  const items = [...demands.values()].map(item => {
    const available=availableFrom(stock,item,item.needed);
    return newListItem({...item,available,toBuy:item.needed-available});
  });
  return {...entry(name,period),items:[...items,...pending],consumption};
}
export function createBatch(data,period,selected,name) {
  if (!selected.length || !name.trim()) throw new Error("Informe o nome e selecione almoços ou jantares.");
  const catalog = new Map(data.foods.map(food => [food.id,food]));
  const totals = preparations(selected,catalog);
  const rules = new Map(data.shopping.rules.map(rule => [ruleKey(rule),rule]));
  const ingredients = new Map();
  for (const preparation of totals) {
    const rule = rules.get(ruleKey(preparation));
    if (rule?.type === "recipe") for (const {quantity,...item} of ingredientRows(preparation,rule,preparation.needed,catalog)) {
      add(ingredients,stockKey(item),item,quantity);
    }
  }
  const meals = selected.map(({meal,date,count}) => ({name:meal.name,type:meal.type,date,totals:sum(meal.items),prepared:Array(count).fill(false)}));
  return {...entry(name,period),meals,preparations:totals,ingredients:[...ingredients.values()]};
}
export const buyAmount = item => item.override ?? item.toBuy;
export function estimate(item) {
  const quantity = buyAmount(item);
  if (quantity === 0) return 0;
  if (item.price == null || quantity == null) return null;
  if (item.priceBasis === "kg") return item.unit === "g" ? quantity*item.price/1000 : null;
  if (item.priceBasis === "liter") return item.unit === "ml" ? quantity*item.price/1000 : null;
  if (item.priceBasis === "pack") {
    const packages = quantity/item.packSize;
    const whole = Math.round(packages);
    const count = Math.abs(packages-whole) <= 4*Number.EPSILON*Math.max(1,packages) ? Math.max(1,whole) : Math.ceil(packages);
    return count*item.price;
  }
  return item.unit === "un" || item.unit === "porção" ? quantity*item.price : null;
}
export function grouped(items) {
  const groups = new Map(shoppingCategories.map(category => [category,[]]));
  for (const item of items) (groups.get(item.category) ?? groups.get("Outros")).push(item);
  return [...groups].filter(([,rows]) => rows.length);
}
export function budget(items) {
  const estimated = items.reduce((total,item) => total+(estimate(item) ?? 0),0);
  const paid = items.reduce((total,item) => total+(item.paid ?? 0),0);
  return {estimated,paid,difference:paid-estimated};
}
export const currency = value => value.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export function shoppingText(list) {
  const lines = grouped(list.items).flatMap(([category,items]) => [
    "",category,...items.map(item => {
      const buy = buyAmount(item);
      const quantity = buy == null ? "compra a definir" : "comprar "+fmt(buy)+" "+item.unit;
      return (item.checked ? "[x] " : "[ ] ")+item.name+" — "+quantity+" (necessário: "+fmt(item.needed)+" "+item.unit+", "+item.state+")"+(item.notes ? " · "+item.notes : "");
    }),
  ]);
  return [list.name,list.period?.label,list.notes,...lines].filter(line => line != null).join("\n");
}
export function shoppingCsv(list) {
  const header = ["Categoria","Alimento","Estado","Unidade","Necessário","Em casa","A comprar","Comprado","Preço informado","Base do preço","Tamanho da embalagem","Estimado","Pago","Observações"];
  const rows = grouped(list.items).flatMap(([,items]) => items.map(item => [
    item.category,item.name,item.state,item.unit,item.needed,item.available,buyAmount(item),item.checked ? "Sim" : "Não",item.price,item.priceBasis,item.packSize,estimate(item),item.paid,item.notes,
  ]));
  return "\uFEFF"+[header,...rows].map(row => row.map(csvCell).join(";")).join("\r\n");
}

