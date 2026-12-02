
import {withShopping, validateShopping} from "./shoppingStorage.js";

export const nutrients = { calories: "Calorias", carbs: "Carboidratos", protein: "Proteínas", fat: "Gorduras" };
export const kinds = ["Café da manhã", "Almoço", "Café da tarde", "Jantar", "Lanche extra", "Bebida"];
export const weekdays = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];
export const categories = ["Carnes e proteínas", "Cereais e carboidratos", "Leguminosas", "Frutas", "Verduras e legumes", "Laticínios", "Suplementos", "Gorduras e óleos", "Bebidas", "Preparações completas", "Outros"];
export const defaults = { calorieGoal: 2000, carbs: 225, protein: 150, fat: 55.6, waterGoal: 3000, waterMin: 3000, waterMax: 3500, carbsPercent: 45, proteinPercent: 30, fatPercent: 25, shortcuts: [200, 250, 300, 500, 750, 1000], times: {}, theme: "light" };
const zone = "America/Sao_Paulo";
const dateFormat = new Intl.DateTimeFormat("en-CA", {timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit"});
const timeFormat = new Intl.DateTimeFormat("pt-BR", {timeZone: zone, hour: "2-digit", minute: "2-digit"});
export const today = () => dateFormat.format(new Date());
export const time = (date = new Date()) => timeFormat.format(date);
export const shift = (date, days) => {
  const value = new Date(date + "T12:00:00Z");
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
};
export const weekday = date => (new Date(date + "T12:00:00Z").getUTCDay() + 6) % 7;
export const id = () => globalThis.crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");
export const fmt = value => Number(value).toLocaleString("pt-BR", {maximumFractionDigits: 2});
export const unit = key => key === "calories" ? "kcal" : "g";
const metrics = Object.keys(nutrients);
const convert = callback => Object.fromEntries(metrics.map(key => [key, callback(key)]));
const scaled = (reference, quantity) => Number(reference.quantity) === Number(quantity)
  ? convert(key => Number(reference[key]))
  : convert(key => Number(reference[key]) * Number(quantity) / Number(reference.quantity));
export const per100 = food => scaled(food, 100);
export const sum = items => convert(key => items.reduce((total, item) => total + Number(item[key] ?? 0), 0));
export const difference = (left, right) => convert(key => left[key] - right[key]);
export const goals = settings => ({calories: settings.calorieGoal, carbs: settings.carbs, protein: settings.protein, fat: settings.fat});
const positive = value => Number.isFinite(Number(value)) && Number(value) > 0;
const numeric = value => value != null && value !== "" && Number.isFinite(Number(value)) && Number(value) >= 0;
const hasMetrics = entry => metrics.every(key => numeric(entry[key]));
export function foodItem(food, amount = food.quantity, selectedPortion) {
  if (!positive(amount)) throw new Error("Informe uma quantidade positiva.");
  const compatible = (food.portions ?? []).filter(portion => portion.unit === food.unit && positive(portion.quantity) && hasMetrics(portion));
  const base = selectedPortion && compatible.includes(selectedPortion) && Number(selectedPortion.quantity) === Number(amount)
    ? selectedPortion : compatible.find(portion => Number(portion.quantity) === Number(amount)) ?? food;
  if (!positive(base.quantity) || !hasMetrics(base)) throw new Error("A referência nutricional está incompleta.");
  return { foodId: food.id, name: food.name, unit: food.unit, quantity: Number(amount),
    measure: Number(amount) === Number(base.quantity) ? base.measure ?? "" : "",
    reference: { ...convert(key => Number(base[key])), quantity: Number(base.quantity), unit: food.unit, measure: base.measure ?? "" },
    ...scaled(base, amount) };
}
export function resize(item, quantity) {
  if (!positive(quantity)) return item;
  const base = item.reference ?? item;
  return { ...item, originalQuantity: undefined, reference: base === item ? {...base} : base, quantity: Number(quantity), measure: Number(quantity) === Number(base.quantity) ? base.measure ?? "" : "",
    ...scaled(base, quantity) };
}
export function migrate(data) {
  if (data.nutritionVersion === 1) return withShopping(data);
  return withShopping({...data, nutritionVersion: 1, settings: {...defaults, ...data.settings},
    plans: [], savedMeals: [], guidelines: [], weightLogs: [],
    logs: (data.meals ?? []).map(meal => {
      const food = (data.foods ?? []).find(entry => entry.id === meal.foodId);
      let items = [];
      try { if (food) items = [foodItem(food, meal.quantity)]; } catch { /* Keep the original entry for recovery. */ }
      return {...meal, type: meal.mealType, time: Number.isFinite(Date.parse(meal.createdAt)) ? time(new Date(meal.createdAt)) : "",
        items, origin: "Histórico anterior", unresolved: items.length === 0};
    })});
}
export const activePlan = data => data.plans.find(plan => plan.id === data.settings.planId);
export const plannedFor = (data, date) => activePlan(data)?.days?.[weekday(date)] ?? [];
export function daily(data, date) {
  const logs = data.logs.filter(entry => entry.date === date);
  const water = data.waterRecords.filter(entry => entry.date === date);
  return {logs, water, total: sum(logs.flatMap(entry => entry.items)), ml: water.reduce((total, entry) => total + Number(entry.amount), 0)};
}
export function plannedLog(meal, date, destination = meal) {
  return { id: id(), date, time: time(), type: destination.type, name: meal.name, items: meal.items,
    origin: meal.id === destination.id ? "Cardápio" : "Substituída", planMealId: destination.id,
    planned: destination.original ?? sum(destination.items), createdAt: new Date().toISOString() };
}
export function addLog(data, entry) {
  if (!entry.items.length || !entry.items.every(item => positive(item.quantity) && hasMetrics(item))) throw new Error("Adicione alimentos com quantidades válidas.");
  const duplicate = data.logs.some(log => log.id === entry.id || (
    (entry.planMealId || entry.sourceMealId) && log.date === entry.date && ((entry.planMealId && log.planMealId === entry.planMealId) || (entry.sourceMealId && log.sourceMealId === entry.sourceMealId)) && log.type === entry.type
  ));
  if (duplicate) throw new Error("Esta refeição já foi registrada. Você pode ajustá-la no diário.");
  return {...data, logs: [...data.logs, structuredClone(entry)]};
}
export function validFood(food) {
  return !!(food && typeof food.id === "string" && food.id && typeof food.name === "string" && food.name.trim() &&
    ["g", "ml", "un", "porção"].includes(food.unit) && positive(food.quantity) && hasMetrics(food) &&
    (food.portions === undefined || Array.isArray(food.portions) && food.portions.every(portion => portion && portion.unit === food.unit && positive(portion.quantity) && hasMetrics(portion))));
}
export function validateBackup(value) {
  const data = value?.data;
  const unique = entries => Array.isArray(entries) && entries.every(entry => entry && typeof entry.id === "string" && entry.id) && new Set(entries.map(entry => entry.id)).size === entries.length;
  const validItems = items => Array.isArray(items) && items.every(item => item && typeof item.name === "string" &&
    ["g", "ml", "un", "porção"].includes(item.unit) && positive(item.quantity) && hasMetrics(item) &&
    (!item.reference || positive(item.reference.quantity) && item.reference.unit === item.unit && hasMetrics(item.reference)));
  const validDate = entry => typeof entry.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(entry.date) &&
    Number.isFinite(Date.parse(entry.date)) && new Date(entry.date).toISOString().slice(0, 10) === entry.date;
  const validPlan = plan => plan.days && Object.entries(plan.days).every(([day, meals]) => /^[0-6]$/.test(day) && unique(meals) && meals.every(meal => validItems(meal.items)));
  if (value?.format !== "astrofit-backup" || data?.nutritionVersion !== 1 || !data.settings ||
    !Object.keys(defaults).filter(key => typeof defaults[key] === "number").every(key => positive(data.settings[key])) ||
    !Array.isArray(data.settings.shortcuts) || !data.settings.shortcuts.length || !data.settings.shortcuts.every(positive) ||
    !["light","dark"].includes(data.settings.theme) || !data.settings.times || typeof data.settings.times !== "object" ||
    !["foods", "logs", "waterRecords", "plans", "savedMeals", "weightLogs"].every(key => unique(data[key])) ||
    (data.settings.planId && !data.plans.some(plan => plan.id === data.settings.planId)) ||
    !data.foods.every(validFood) || !data.plans.every(validPlan) || !data.savedMeals.every(entry => validItems(entry.items)) ||
    !data.logs.every(entry => validDate(entry) && validItems(entry.items)) ||
    !data.waterRecords.every(entry => validDate(entry) && positive(entry.amount)) ||
    !data.weightLogs.every(entry => validDate(entry) && positive(entry.weight)) || !Array.isArray(data.guidelines)) {
    throw new Error("Backup incompatível ou com dados inválidos.");
  }
  return structuredClone({...data,shopping:validateShopping(data)});
}
export function suggestions(foods, required, target) {
  if (!foods.length || required.some(foodId => !foods.some(food => food.id === foodId))) return [];
  const order = [...foods].sort((a,b) => Number(required.includes(b.id)) - Number(required.includes(a.id)) || a.id.localeCompare(b.id));
  const score = items => {
    const totals = sum(items);
    return metrics.reduce((cost, key) => cost + (key === "calories" || key === "protein" ? 2 : 1) *
      Math.abs(totals[key] - target[key]) / Math.max(target[key], key === "calories" ? 100 : 10), 0);
  };
  let beam = [[]];
  for (const food of order) {
    const quantities = [...new Set([0.5, 1, 1.5, 2].map(factor => Math.max(0.5, Math.round(Number(food.quantity) * factor * 2) / 2)))];
    const options = quantities.map(quantity => foodItem(food, quantity));
    beam = beam.flatMap(items => [
      ...(required.includes(food.id) ? [] : [items]),
      ...options.map(item => [...items, item]),
    ]).sort((a,b) => score(a) - score(b)).slice(0, 40);
  }
  return beam.filter(items => items.length).slice(0, 3);
}

