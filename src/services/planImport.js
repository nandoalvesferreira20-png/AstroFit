
import { difference, foodItem, sum, validFood } from "./nutrition.js";

export function parseCsv(input) {
  const source = input.replace(/^\uFEFF/, "").trim();
  const delimiter = source.split(/\r?\n/, 1)[0].includes(";") ? ";" : ",";
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let index = 0; index < source.length; index++) {
    const character = source[index];
    if (character === '"') {
      if (quoted && source[index + 1] === '"') { field += '"'; index++; }
      else quoted = !quoted;
    } else if (!quoted && (character === delimiter || character === "\n")) {
      row.push(field.trim()); field = "";
      if (character === "\n") { rows.push(row); row = []; }
    } else field += character;
  }
  if (quoted) throw new Error("CSV com aspas abertas.");
  rows.push([...row, field.trim()]);
  const headers = rows.shift();
  return rows.filter(columns => columns.some(Boolean)).map(columns => {
    if (columns.length !== headers.length) throw new Error("Linha CSV com número incorreto de colunas.");
    return Object.fromEntries(headers.map((key, index) => [key, columns[index]]));
  });
}

const numeric = value => value === "" || value == null ? undefined : Number(String(value).replace(",", "."));
const metrics = ["calories", "carbs", "protein", "fat"];
const normalize = value => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
const values = row => Object.fromEntries(metrics.map(key => [key, numeric(row[key])]));
const validTotals = totals => totals && metrics.every(key => Number.isFinite(totals[key]) && totals[key] >= 0);
export function prepareImport(payload, existingFoods) {
  if (typeof payload?.id !== "string" || !payload.id.trim() || typeof payload.name !== "string" || !payload.name.trim() || !Array.isArray(payload.meals)) {
    throw new Error("Informe id, name e a lista meals para identificar a versão.");
  }
  const foods = (payload.foods ?? []).map(food => ({...food, quantity: numeric(food.quantity), ...values(food),
    portions: (food.portions ?? []).map(portion => ({...portion, quantity: numeric(portion.quantity), ...values(portion)})),
    source: food.source ?? payload.source ?? "Arquivo importado", createdAt: food.createdAt ?? new Date().toISOString(),
  }));
  if (new Set(foods.map(food => food.id)).size !== foods.length || !foods.every(validFood)) throw new Error("Alimentos repetidos ou com dados nutricionais incompletos.");
  const byId = new Map([...existingFoods, ...foods].map(food => [food.id, food]));
  const plan = {id: payload.id, name: payload.name, source: payload.source ?? "Arquivo importado", days: {}, dayTotals: {}, discrepancies: [], measureNotes: [], portionDifferences: []};
  for (const food of foods) {
    const portions = food.portions ?? [];
    for (const portion of portions) {
      const proportional = Object.fromEntries(metrics.map(key => [key, food[key] * portion.quantity / food.quantity]));
      const original = values(portion);
      const delta = difference(original, proportional);
      if (metrics.some(key => Math.abs(delta[key]) > (key === "calories" ? 0.500001 : 0.050001))) {
        plan.portionDifferences.push({name: food.name + " · " + portion.quantity + " " + portion.unit, original, computed: proportional, delta});
      }
    }
    for (const [index, a] of portions.entries()) {
      for (const b of portions.slice(index + 1)) {
        if (a.measure && b.measure && a.measure !== "Livre" && b.measure !== "Livre" &&
          ((normalize(a.measure) === normalize(b.measure) && a.quantity !== b.quantity) || (a.quantity === b.quantity && normalize(a.measure) !== normalize(b.measure)))) {
          plan.measureNotes.push({name: food.name, text: a.quantity + " " + a.unit + " · " + a.measure + " / " + b.quantity + " " + b.unit + " · " + b.measure});
        }
      }
    }
  }
  const identifiers = new Set();
  for (const meal of payload.meals) {
    const day = Number(meal.day);
    if (meal.day == null || meal.day === "" || !Number.isInteger(day) || day < 0 || day > 6 ||
      !meal.id || identifiers.has(meal.id) || !meal.name || !meal.type || !Array.isArray(meal.items) || !meal.items.length) {
      throw new Error("Refeição inválida ou duplicada.");
    }
    identifiers.add(meal.id);
    const items = meal.items.map(item => {
      const food = byId.get(item.foodId);
      if (!food || (item.unit && item.unit !== food.unit)) throw new Error("Referência de alimento ou unidade inválida: " + item.foodId);
      const quantity = numeric(item.quantity);
      if (!(quantity > 0)) throw new Error("Quantidade ausente ou inválida: " + item.foodId);
      const matching = food.portions?.find(portion => portion.quantity === quantity && portion.measure === item.measure);
      const snapshot = {...foodItem(food, quantity, matching), name: item.name ?? food.name, originalQuantity: item.originalQuantity};
      const original = values(item);
      if (metrics.some(key => original[key] !== undefined)) {
        if (!validTotals(original)) throw new Error("Valores originais incompletos: " + item.foodId);
        const delta = difference(original, snapshot);
        if (Object.values(delta).some(value => Math.abs(value) > 0.000001)) {
          plan.discrepancies.push({name: meal.name + " / " + food.name, original, computed: values(snapshot), delta});
        }
        return {...snapshot, ...original, measure: item.measure ?? snapshot.measure, reference: {...original, quantity, unit: food.unit, measure: item.measure ?? snapshot.measure}};
      }
      return {...snapshot, measure: item.measure ?? snapshot.measure};
    });
    const computed = sum(items);
    const original = meal.original == null ? null : values(meal.original);
    if (original && !validTotals(original)) throw new Error("Total declarado inválido: " + meal.name);
    const delta = original ? difference(original, computed) : null;
    if (delta && Object.values(delta).some(value => Math.abs(value) > 0.000001)) plan.discrepancies.push({name: meal.name, original, computed, delta});
    (plan.days[day] ??= []).push({id: meal.id, name: meal.name, type: meal.type, items, original, computed, delta, source: meal.source ?? plan.source});
  }
  for (const [day, totals] of Object.entries(payload.dayTotals ?? {})) {
    const original = values(totals);
    if (!/^[0-6]$/.test(day) || !validTotals(original)) throw new Error("Total diário inválido.");
    const computed = plan.days[day]?.length ? sum(plan.days[day].flatMap(meal => meal.items)) : null;
    const delta = computed ? difference(original, computed) : null;
    const meals = plan.days[day] ?? [];
    const declaredMeals = meals.length && meals.every(meal => meal.original) ? sum(meals.map(meal => meal.original)) : null;
    plan.dayTotals[day] = {original, computed, delta, declaredMeals, declaredDelta: declaredMeals ? difference(original, declaredMeals) : null};
    if (delta && Object.values(delta).some(value => Math.abs(value) > 0.000001)) plan.discrepancies.push({name: "Dia " + day, original, computed, delta});
  }
  const guidelines = payload.guidelines ?? [];
  if (!Array.isArray(guidelines) || !guidelines.every(entry => typeof entry?.category === "string" && typeof entry.text === "string")) {
    throw new Error("Orientações precisam de categoria e texto.");
  }
  return {foods, plan, guidelines};
}
export function applyImport(data, preview) {
  if (data.plans.some(plan => plan.id === preview.plan.id)) return data;
  const foods = new Map(data.foods.map(food => [food.id, food]));
  for (const food of preview.foods) {
    const previous = foods.get(food.id);
    if (!previous) foods.set(food.id, food);
    else {
      if (food.unit !== previous.unit || food.name !== previous.name) throw new Error("ID de alimento em conflito: " + food.id);
      const portions = [...(previous.portions ?? [])];
      for (const portion of [food, ...food.portions]) {
        const reference = {unit: portion.unit, quantity: portion.quantity, measure: portion.measure, ...values(portion)};
        if (![previous, ...portions].some(old => Number(old.quantity) === reference.quantity && (old.measure ?? "") === (reference.measure ?? "") && metrics.every(key => Number(old[key]) === reference[key]))) portions.push(reference);
      }
      foods.set(food.id, {...previous, portions});
    }
  }
  return {...data, foods: [...foods.values()], plans: [...data.plans, preview.plan],
    guidelines: [...data.guidelines, ...preview.guidelines.filter(entry => !data.guidelines.some(previous => previous.category === entry.category && previous.text === entry.text))],
    settings: {...data.settings, planId: data.settings.planId ?? preview.plan.id}};
}
export function mealsFromCsv(source) {
  const meals = new Map();
  for (const row of parseCsv(source)) {
    if (!meals.has(row.mealId)) {
      const original = values(Object.fromEntries(metrics.map(key => [key, row["total_" + key]])));
      meals.set(row.mealId, {id: row.mealId, day: row.day, type: row.type, name: row.name, items: [],
        original: metrics.some(key => original[key] !== undefined) ? original : null});
    }
    meals.get(row.mealId).items.push({foodId: row.foodId, quantity: row.quantity, unit: row.unit, ...(row.measure ? {measure: row.measure} : {}), ...values(row)});
  }
  return [...meals.values()];
}
export function csvCell(value) {
  const raw = String(value ?? "");
  const escaped = /^[=+@\t\r]|^-[^\d]/.test(raw) ? "'" + raw : raw;
  return '"' + escaped.replaceAll('"', '""') + '"';
}

