
export const shoppingUnits = ["g", "ml", "un", "porção"];
export const stockStates = ["cru", "preparado"];
export const shoppingCategories = ["Carnes e proteínas","Cereais e grãos","Leguminosas","Frutas","Verduras e legumes","Laticínios","Suplementos","Pães","Óleos e temperos","Bebidas","Outros"];
export const priceBases = { unit:"Por unidade do item", kg:"Por kg", liter:"Por litro", pack:"Por embalagem" };

const blank = () => ({version:1,stock:[],rules:[],lists:[],batches:[]});
export const withShopping = data => data.shopping == null ? {...data,shopping:blank()} : data;
const string = value => typeof value === "string";
const finite = value => typeof value === "number" && Number.isFinite(value);
const nonnegative = value => finite(value) && value >= 0;
const positive = value => finite(value) && value > 0;
const nullable = (value,check) => value === null || check(value);
const rows = (values,check) => Array.isArray(values) && values.every(entry => entry && check(entry));
const unique = (values,key) => new Set(values.map(key)).size === values.length;
const unit = value => shoppingUnits.includes(value);
const state = value => stockStates.includes(value);
const category = value => shoppingCategories.includes(value);
const date = value => string(value) && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().slice(0,10) === value;
const period = value => value && rows(value.dates,date) && !!value.dates.length && string(value.label);
const identity = item => string(item.foodId) && !!item.foodId && unit(item.unit) && state(item.state);
const named = item => string(item.name) && !!item.name.trim();
const snapshot = item => named(item) && nonnegative(item.needed) && category(item.category);
const component = item => identity(item) && positive(item.quantity);
const rule = item => string(item.foodId) && !!item.foodId && unit(item.unit) && positive(item.output) &&
  (item.type === "recipe" ? rows(item.ingredients,component) && !!item.ingredients.length :
    item.type === "factor" && unit(item.inputUnit) && state(item.inputState) && positive(item.input));
const listItem = item => string(item.id) && snapshot(item) && unit(item.unit) &&
  ["cru","preparado","indefinido"].includes(item.state) && nonnegative(item.available) &&
  nullable(item.toBuy,nonnegative) && nullable(item.override,nonnegative) &&
  typeof item.checked === "boolean" && string(item.notes) && nullable(item.price,nonnegative) &&
  nullable(item.paid,nonnegative) && Object.hasOwn(priceBases,item.priceBasis) && positive(item.packSize);
const entry = item => string(item.id) && string(item.createdAt) && named(item) && string(item.notes) &&
  (item.period === null || period(item.period));
const preparation = item => snapshot(item) && unit(item.unit) && string(item.foodId);
const batchMeal = meal => string(meal.name) && date(meal.date) && string(meal.type) && meal.totals &&
  ["calories","carbs","protein","fat"].every(key => nonnegative(meal.totals[key])) &&
  Array.isArray(meal.prepared) && meal.prepared.every(value => typeof value === "boolean") && !!meal.prepared.length;
export function validateShopping(data) {
  const shopping = withShopping(data).shopping;
  if (shopping.version !== 1 || !rows(shopping.stock,item => identity(item) && nonnegative(item.quantity)) ||
    !unique(shopping.stock,item => JSON.stringify([item.foodId,item.unit,item.state])) ||
    !rows(shopping.rules,rule) || !unique(shopping.rules,item => JSON.stringify([item.foodId,item.unit])) ||
    !rows(shopping.lists,list => entry(list) && rows(list.consumption,item => preparation(item) && nonnegative(item.available)) && rows(list.items,listItem) && unique(list.items,item => item.id)) ||
    !unique(shopping.lists,list => list.id) || !rows(shopping.batches,batch => entry(batch) && !!batch.period &&
      rows(batch.meals,batchMeal) && rows(batch.preparations,preparation) && rows(batch.ingredients,item => identity(item) && snapshot(item))) ||
    !unique(shopping.batches,batch => batch.id)) throw new Error("Dados de compras no backup estão inválidos.");
  return shopping;
}

