import { goals, id, kinds, nutrients, plannedFor, shift, sum, weekday } from "./nutrition.js";

export const slots = kinds.slice(0, 4);
export const extras = "Refeições extras";
export const mealCategory = type => slots.includes(type) ? type : extras;
export const normalize = value => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLowerCase();
const metrics = Object.keys(nutrients);

function libraryKey(meal) {
  const items = meal.items.map(item => JSON.stringify([
    normalize(item.name), item.unit, Number(item.quantity), ...metrics.map(key => Number(item[key] ?? 0)),
  ])).sort();
  const signature = JSON.stringify([mealCategory(meal.type), items]);
  let hash = 0xcbf29ce484222325n;
  for (const character of signature) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(character.codePointAt(0))) * 0x100000001b3n);
  }
  return hash.toString(36);
}

export function mealLibrary(data) {
  const entries = new Map();
  function include(meal, origin, source, favorite) {
    if (!meal.items.length) return;
    const key = libraryKey(meal);
    const existing = entries.get(key);
    if (existing) {
      existing.origins = [...new Set([...existing.origins, origin])];
      existing.sources = [...new Set([...existing.sources, source])];
      existing.favorite ||= favorite;
      return;
    }
    entries.set(key, {...meal, id:key, category:mealCategory(meal.type), origins:[origin], sources:[source],
      favorite, totals:sum(meal.items)});
  }
  for (const plan of data.plans) {
    for (const meals of Object.values(plan.days)) {
      for (const meal of meals) include(meal, "original", plan.name, false);
    }
  }
  for (const meal of data.savedMeals) {
    include(meal, meal.sourceMealId ? "original" : "custom", meal.sourceMealId ? "Cardápio salvo" : "Montador de refeições", true);
  }
  return [...entries.values()].map(meal => ({...meal, favorite:data.mealFavorites?.[meal.id] ?? meal.favorite}));
}

export const customDay = (data, date) => data.customMealPlanDays?.[date];
export const mealItems = meal => [...meal.items, ...(meal.complements ?? [])];
export const planTotals = meals => sum(meals.flatMap(mealItems));
export const weekDates = date => Array.from({length:7}, (_, index) => shift(date, index - weekday(date)));
export const customSlotId = type => "custom-slot:" + slots.indexOf(type);

export function snapshot(meal, main = slots.includes(meal.type)) {
  return {
    id:main ? customSlotId(meal.type) : "custom-extra:" + id(),
    libraryId:meal.category ? meal.id : libraryKey(meal),
    name:meal.name, type:meal.type, main, pinned:false, items:structuredClone(meal.items), complements:[],
  };
}

export function importOriginalDay(data, date) {
  const seen = new Set();
  return plannedFor(data, date).map(meal => {
    const main = slots.includes(meal.type) && !seen.has(meal.type);
    seen.add(meal.type);
    return snapshot(meal, main);
  });
}

export function putDays(data, dates, plans) {
  const customMealPlanDays = {...data.customMealPlanDays};
  dates.forEach((date, index) => {
    if (plans[index] === undefined) delete customMealPlanDays[date];
    else customMealPlanDays[date] = structuredClone(plans[index]);
  });
  return {...data, customMealPlanDays};
}

export function customMealsFor(data, date) {
  return (customDay(data,date) ?? []).map(meal => ({...meal, items:mealItems(meal)}));
}

const terms = value => normalize(value).split(/[,;\n]+/).map(part => part.trim()).filter(Boolean);
const ranked = (left, right) => Number(right.exact) - Number(left.exact) || left.score - right.score ||
  (left.key < right.key ? -1 : left.key > right.key ? 1 : 0);

export function suggestMenus(library, day, settings, {available="", restricted=""} = {}) {
  const target = goals(settings);
  const pantry = terms(available);
  const exclusions = terms(restricted);
  const allowed = meal => {
    const ingredients = mealItems(meal).map(item => normalize(item.name));
    const descriptions = [normalize(meal.name), ...ingredients];
    return !exclusions.some(term => descriptions.some(name => name.includes(term))) &&
      (!pantry.length || ingredients.every(name => pantry.some(term => name.includes(term))));
  };
  const fixed = day.filter(meal => !meal.main || meal.pinned);
  if (!fixed.every(allowed)) return {options:[], conflict:true};
  const availableMeals = library.filter(allowed).sort((left,right)=>left.id.localeCompare(right.id));
  const open = slots.filter(type => !fixed.some(meal => meal.main && meal.type === type));
  const groups = open.map(type => availableMeals.filter(meal => meal.category === type));
  if (!groups.length || groups.some(group => !group.length)) return {options:[], conflict:false};

  // Bound partial combinations for large libraries, using the remaining slots' reachable ranges.
  const bounds = groups.map((_, index) => Object.fromEntries(metrics.map(key => [
    key, groups.slice(index + 1).reduce(([low, high], group) => [
      low + group.reduce((min, meal) => Math.min(min, meal.totals[key]), Infinity),
      high + group.reduce((max, meal) => Math.max(max, meal.totals[key]), 0),
    ], [0, 0]),
  ])));
  const exhaustive = groups.reduce((count,group)=>count*group.length,1) <= 50_000;
  let candidates = [{meals:[], totals:planTotals(fixed), favorites:0, key:""}];
  groups.forEach((group,index) => {
    const next = [];
    for (const candidate of candidates) {
      for (const meal of group) {
        const totals = sum([candidate.totals,meal.totals]);
        const favorites = candidate.favorites + Number(meal.favorite);
        const deviation = metrics.reduce((score,key) => {
          const [low, high] = bounds[index][key];
          const distance = Math.max(0, totals[key] + low - target[key], target[key] - totals[key] - high);
          return score + (distance / target[key]) ** 2;
        }, 0);
        next.push({meals:[...candidate.meals,meal], totals, favorites, key:candidate.key + ":" + meal.id,
          exact:index===groups.length-1 && deviation<1e-20,
          score:deviation - .002 * favorites});
      }
    }
    candidates = exhaustive && index<groups.length-1 ? next : next.sort(ranked).slice(0,256);
  });
  return {options:candidates.slice(0,3), conflict:false};
}
