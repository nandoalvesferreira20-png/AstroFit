
import { defaults, nutrients, sum, weekdays } from "./nutrition.js";
import { mealsFromCsv, parseCsv, prepareImport } from "./planImport.js";

const keys = Object.keys(nutrients);
const fields = ["kcal", "carboidratos_g", "proteinas_g", "gorduras_g"];
const number = value => value == null || String(value).trim() === "" ? undefined : Number(String(value).replace(",", "."));
const normalized = value => String(value ?? "").trim().replace(/\s+/g, " ").normalize("NFC");
const unit = value => normalized(value).toLowerCase();
const totals = row => Object.fromEntries(keys.map((key, index) => [key, number(row?.[fields[index]])]));
const portion = row => ({quantity:number(row.quantidade),unit:unit(row.unidade),measure:normalized(row.medida_caseira),...totals(row)});
const nutritionEqual = (a,b,tolerance=0.000001) => keys.every(key => Math.abs(a[key]-b[key]) <= tolerance);
const exactPortion = (a,b) => a.quantity === b.quantity && a.unit === b.unit && normalized(a.measure) === normalized(b.measure) && nutritionEqual(a,b);
const dayIndex = value => {
  const name = normalized(value).toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu,"").replace(/-feira$/,"");
  return weekdays.findIndex(day => day.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu,"") === name);
};
const mealType = value => normalized(value).replace(/\s*\/\s*lanche$/i,"");
const mealKey = meal => meal.day + "|" + meal.type;
const foodItemRow = row => ({foodId:normalized(row.alimento_id),name:normalized(row.nome_original),
  originalQuantity:normalized(row.quantidade_original),...portion(row)});
function nativeMeal(row, items) {
  return {id:normalized(row.id ?? row.refeicao_id),day:dayIndex(row.dia),type:mealType(row.refeicao),name:normalized(row.titulo),
    items,original:row.total_documento == null ? null : totals(row.total_documento),
    suppliedSum:row.total_calculado == null ? null : totals(row.total_calculado)};
}
function nativeMealsFromCsv(rows, report) {
  const groups = new Map();
  for (const row of rows) {
    const meal = nativeMeal(row,[]);
    if (!groups.has(meal.id)) groups.set(meal.id,meal);
    const saved = groups.get(meal.id);
    if (mealKey(meal) !== mealKey(saved) || meal.name !== saved.name) throw new Error("Cabeçalhos incompatíveis na refeição " + meal.id);
    const item = foodItemRow(row);
    if (saved.items.some(old => old.foodId === item.foodId && old.name === item.name && exactPortion(old,item))) {
      report("CSV de refeições", meal.id, "Linha de ingrediente idêntica repetida; mantida uma ocorrência.");
    } else saved.items.push(item);
  }
  return [...groups.values()];
}
function indexed(rows, id, source, report) {
  const result = new Map();
  for (const row of rows) {
    const key = normalized(row[id]);
    if (!key) throw new Error("Identificador ausente em " + source);
    if (result.has(key)) {
      if (JSON.stringify(result.get(key)) !== JSON.stringify(row)) throw new Error("Identificador com registros conflitantes: " + key);
      report(source,key,"Registro idêntico repetido; mantida uma ocorrência.");
    } else result.set(key,row);
  }
  return result;
}
function compareItems(actual, expected, source, context, report, catalogName) {
  const remaining = [...expected];
  for (const item of actual) {
    const match = remaining.findIndex(old => old.name === item.name && old.quantity === item.quantity && old.unit === item.unit);
    if (match < 0) {
      report(source, context, "Ingrediente, quantidade ou unidade sem correspondência: " + item.name + " · " + item.quantity + " " + item.unit);
      continue;
    }
    const [official] = remaining.splice(match,1);
    if (!exactPortion(item,official) || item.originalQuantity !== official.originalQuantity) {
      report(source, context, item.name + " · medida, quantidade original ou nutrientes divergentes da fonte comparada.");
    }
    const suppliedName = catalogName?.(item.foodId);
    if (suppliedName && suppliedName !== item.name &&
      !(suppliedName === "Azeite de oliva" && /^Azeite(?: de oliva)? \(/.test(item.name)) &&
      !(suppliedName === "Leite desnatado" && item.name === "Leite desnatado (massa da panqueca)")) {
      report(source, context, "O ID " + item.foodId + " aponta para " + suppliedName + " e foi usado para " + item.name + ".");
    }
  }
  for (const item of remaining) report(source,context,"Ingrediente da fonte comparada ausente: " + item.name);
}
function compareMeals(actual, expected, source, report, catalogName) {
  const bySlot = new Map(expected.map(meal => [mealKey(meal),meal]));
  for (const meal of actual) {
    const official = bySlot.get(mealKey(meal));
    if (!official) continue;
    if (meal.name !== official.name) report(source,meal.id,"Título divergente do DOCX.");
    if (meal.original && official.original && !nutritionEqual(meal.original,official.original)) report(source,meal.id,"Total declarado divergente do DOCX.");
    if (meal.suppliedSum && !nutritionEqual(meal.suppliedSum,sum(meal.items))) report(source,meal.id,"Total calculado divergente da soma dos itens.");
    compareItems(meal.items,official.items,source,meal.id,report,catalogName);
  }
}
function catalogCandidates(name, catalog) {
  if (name === "Azeite de oliva") return catalog.filter(food => /^Azeite(?: de oliva)? \(/.test(food.name));
  return catalog.filter(food => normalized(food.name) === name);
}
function checkReference(row, reference, source, report) {
  if (!reference || reference.quantity <= 0 || reference.unit !== row.display.unit || row.display.quantity !== 100) {
    report(source,row.id,"Referência por 100 g ou ml sem porção original compatível.");
    return;
  }
  const proportional = Object.fromEntries(keys.map(key => [key,reference[key]*100/reference.quantity]));
  if (!nutritionEqual(proportional,row.display,0.000050001)) report(source,row.id,"Valores por 100 divergentes da porção de referência.");
}
function reviewCatalog(entries, official, source, report) {
  for (const entry of entries) {
    const candidates = catalogCandidates(entry.name,official);
    if (!candidates.length) continue;
    const expected = candidates.flatMap(food => food.portions);
    if (candidates.length > 1) report(source,entry.id,"Catálogo auxiliar reúne usos de azeite. Os dois cadastros e as medidas do DOCX foram preservados.");
    for (const part of entry.portions) {
      if (!expected.some(old => exactPortion(old,part))) report(source,entry.id,"Porção divergente do DOCX: " + part.quantity + " " + part.unit + " · " + part.measure);
    }
    if (entry.portions.length) {
      const unique = expected.filter((old,index) => expected.findIndex(other => exactPortion(old,other)) === index);
      for (const part of unique) {
        if (!entry.portions.some(old => exactPortion(old,part))) report(source,entry.id,"Porção do DOCX ausente: " + part.quantity + " " + part.unit + " · " + part.measure);
      }
    }
    if (entry.reference && !expected.some(old => exactPortion(old,entry.reference))) report(source,entry.id,"Porção de referência divergente do DOCX.");
    if (candidates.length === 1 && entry.referenceQuantity != null && entry.referenceQuantity !== candidates[0].quantity) {
      report(source,entry.id,"Base por 100 diferente do AstroFit: " + entry.referenceQuantity + " " + entry.referenceUnit + " no arquivo, " + candidates[0].quantity + " " + candidates[0].unit + " no cadastro.");
    }
    if (entry.display) {
      const reference = entry.reference ?? expected.find(part => part.quantity === entry.referenceQuantity && part.unit === entry.referenceUnit);
      checkReference(entry,reference,source,report);
    }
  }
}
function sourceCatalog(json, foodRows, portionRows, report) {
  const jsonFoods = indexed(json?.alimentos ?? [],"id","JSON de alimentos",report);
  const csvFoods = indexed(foodRows,"alimento_id","CSV de alimentos",report);
  const portionsById = new Map();
  const namesById = new Map();
  for (const row of portionRows) {
    const id = normalized(row.alimento_id);
    if (!id) throw new Error("Porção sem identificador de alimento.");
    const parts = portionsById.get(id) ?? [];
    const part = portion(row);
    if (parts.some(old => exactPortion(old,part))) report("CSV de porções",id,"Porção idêntica repetida; mantida uma ocorrência.");
    else parts.push(part);
    portionsById.set(id,parts);
    if (namesById.has(id) && namesById.get(id) !== normalized(row.nome)) report("CSV de porções",id,"Nomes distintos associados ao mesmo ID.");
    namesById.set(id,normalized(row.nome));
  }
  const jsonEntries = [...jsonFoods].map(([id,row]) => {
    const parts = [];
    for (const value of row.porcoes_originais ?? []) {
      const part = portion(value);
      if (parts.some(old => exactPortion(old,part))) report("JSON de alimentos",id,"Porção idêntica repetida; mantida uma ocorrência.");
      else parts.push(part);
    }
    return {id,name:normalized(row.nome),reference:row.referencia && portion(row.referencia),referenceQuantity:number(row.referencia?.quantidade),referenceUnit:unit(row.referencia?.unidade),display:row.por_100 && portion(row.por_100),portions:parts};
  });
  const csvEntries = [...new Set([...csvFoods.keys(),...portionsById.keys()])].map(id => {
    const row = csvFoods.get(id);
    const parts = portionsById.get(id) ?? [];
    const name = normalized(row?.nome ?? namesById.get(id));
    if (row && namesById.has(id) && name !== namesById.get(id)) report("CSV de porções",id,"Nome divergente do catálogo CSV.");
    const referenceQuantity = number(row?.referencia_quantidade);
    const referenceUnit = unit(row?.referencia_unidade);
    return {id,name,portions:parts,referenceQuantity,referenceUnit,
      reference:parts.find(part => part.quantity === referenceQuantity && part.unit === referenceUnit),
      display:row && portion(row)};
  });
  return {jsonEntries,csvEntries};
}
function futureItem(item, names, catalog, report) {
  const name = names.get(item.foodId) || item.name;
  const official = catalog.find(food => food.id === item.foodId) ??
    catalogCandidates(item.name,catalog).find(food => food.unit === item.unit) ??
    catalogCandidates(name,catalog).find(food => food.unit === item.unit && (!/^Azeite(?: de oliva)? \(/.test(food.name) ||
      food.portions?.some(part => exactPortion(part,item))));
  if (!official) return item;
  const matching = (official.portions ?? []).filter(part => part.quantity === item.quantity && part.unit === item.unit);
  const exact = matching.find(part => normalized(part.measure) === item.measure) ?? matching[0];
  if (exact && keys.some(key => item[key] !== undefined) && !nutritionEqual(exact,item)) {
    report("Complemento",item.name,"Nutrientes divergentes para uma porção exata. Valores do cadastro preservados.");
    return {...item,...Object.fromEntries(keys.map(key => [key,exact[key]])),foodId:official.id};
  }
  return {...item,foodId:official.id};
}
export function prepareFileImport({source, filename, foodCsv="", portionCsv="", identifier="", version=""}, data, official) {
  const json = /\.json$/i.test(filename) ? JSON.parse(source.replace(/^\uFEFF/,"")) : null;
  const foodRows = foodCsv ? parseCsv(foodCsv) : [];
  const portionRows = portionCsv ? parseCsv(portionCsv) : [];
  const csvMeals = json ? [] : parseCsv(source);
  const native = json && (Array.isArray(json.refeicoes) || Array.isArray(json.alimentos)) ||
    csvMeals.some(row => Object.hasOwn(row,"refeicao_id"));
  if (!native) {
    if (json) return prepareImport(json,data.foods);
    const foods = foodRows.map(food => ({...food,portions:[]}));
    const map = new Map(foods.map(food => [food.id,food]));
    for (const part of portionRows) {
      if (!map.has(part.foodId)) throw new Error("Porção sem alimento no CSV: " + part.foodId);
      map.get(part.foodId).portions.push(part);
    }
    return prepareImport({id:identifier,name:version,source:filename,foods,meals:mealsFromCsv(source)},data.foods);
  }

  const review = [];
  const report = (source,record,message) => review.push({source,record,message});
  const {jsonEntries,csvEntries} = sourceCatalog(json,foodRows,portionRows,report);
  reviewCatalog(jsonEntries,official.foods,"JSON de alimentos",report);
  reviewCatalog(csvEntries,official.foods,"CSV de alimentos e porções",report);
  const entries = new Map([...csvEntries,...jsonEntries].map(entry => [entry.id,entry]));
  const byCsvId = new Map(csvEntries.map(entry => [entry.id,entry]));
  for (const entry of jsonEntries) {
    const csv = byCsvId.get(entry.id);
    if (!csv) {
      if (foodRows.length) report("CSV de alimentos",entry.id,"Alimento presente no JSON e ausente no CSV.");
      continue;
    }
    if (entry.name !== csv.name || (entry.display && csv.display && (!nutritionEqual(entry.display,csv.display) || entry.display.unit !== csv.display.unit || entry.display.quantity !== csv.display.quantity))) {
      report("JSON e CSV de alimentos",entry.id,"Nome, unidade ou valores por 100 diferentes entre os arquivos.");
    }
    if (entry.reference && csv.referenceQuantity != null && (entry.reference.quantity !== csv.referenceQuantity || entry.reference.unit !== csv.referenceUnit)) report("JSON e CSV de alimentos",entry.id,"Referência diferente entre os arquivos.");
    if (portionRows.length && (entry.portions.length !== csv.portions.length || entry.portions.some(part => !csv.portions.some(old => exactPortion(old,part))))) report("JSON e CSV de porções",entry.id,"Porções diferentes entre os arquivos.");
  }
  if (jsonEntries.length) for (const csv of csvEntries) {
    if (!jsonEntries.some(entry => entry.id === csv.id)) report("CSV de alimentos e porções",csv.id,"Alimento presente no CSV e ausente no JSON.");
  }
  const meals = json ? (json.refeicoes ?? []).map(row => nativeMeal(row,row.itens.map(foodItemRow))) : nativeMealsFromCsv(csvMeals,report);
  if (new Set(meals.map(meal => mealKey(meal))).size !== meals.length || new Set(meals.map(meal => meal.id)).size !== meals.length ||
    meals.some(meal => meal.day < 0 || !meal.id || !meal.items.length)) throw new Error("Refeição sem identificação, dia inválido ou horário de refeição duplicado.");
  compareMeals(meals,official.meals,json ? "JSON de refeições" : "CSV de refeições",report,id => entries.get(id)?.name);
  const dayTotals = {...official.dayTotals};
  const detailedDays = new Set(official.meals.map(meal => meal.day));
  for (const day of json?.dias ?? []) {
    const index = dayIndex(day.dia);
    if (index < 0) throw new Error("Dia desconhecido: " + day.dia);
    if (day.total_documento != null) {
      const total = totals(day.total_documento);
      if (detailedDays.has(index) && !nutritionEqual(total,official.dayTotals[index])) report("JSON de dias",day.dia,"Fechamento diário divergente do DOCX.");
      if (!detailedDays.has(index) && meals.some(meal => meal.day === index)) dayTotals[index] = total;
      else if (!nutritionEqual(total,official.dayTotals[index]) && !detailedDays.has(index)) report("JSON de dias",day.dia,"Fechamento diário divergente do DOCX.");
    }
  }
  if (json?.metas) {
    const baseline = {kcal:defaults.calorieGoal,carboidratos_g:defaults.carbs,proteinas_g:defaults.protein,gorduras_g:defaults.fat,
      agua_ml:defaults.waterGoal,agua_faixa_ml:[defaults.waterMin,defaults.waterMax]};
    for (const [key,value] of Object.entries(baseline)) {
      if (JSON.stringify(json.metas[key]) !== JSON.stringify(value)) report("JSON de metas",key,"Valor diferente da referência; preferências pessoais preservadas.");
    }
  }

  const future = meals.filter(meal => !detailedDays.has(meal.day));
  const sourceCounts = {foods:entries.size,portions:[...entries.values()].reduce((n,entry) => n+entry.portions.length,0),
    meals:meals.length,items:meals.reduce((n,meal) => n+meal.items.length,0)};
  if (!future.length) {
    for (const meal of official.meals) {
      if (!meals.some(other => mealKey(other) === mealKey(meal))) report("Refeições auxiliares",meal.name,"Refeição do DOCX ausente no arquivo recebido.");
    }
    return {...prepareImport(official,[]),review,sourceCounts,additionalMeals:0};
  }

  const catalog = [...official.foods,...data.foods.filter(food => !official.foods.some(original => original.id === food.id))];
  const names = new Map([...entries].map(([id,entry]) => [id,entry.name]));
  const newFoods = [];
  for (const entry of entries.values()) {
    if (!future.some(meal => meal.items.some(item => item.foodId === entry.id))) continue;
    if (catalog.some(food => food.id === entry.id) || catalogCandidates(entry.name,catalog).length) continue;
    const reference = entry.reference ?? entry.portions[0] ?? entry.display;
    if (!reference) throw new Error("Referência ausente para " + entry.name);
    newFoods.push({...reference,id:entry.id,name:entry.name,portions:entry.portions,source:filename,category:"Outros"});
  }
  const additions = future.map(meal => ({...meal,id:"complemento-" + meal.id,items:meal.items.map(item => futureItem(item,names,[...catalog,...newFoods],report))}));
  const planId = identifier || json?.id;
  if (planId === official.id) throw new Error("Use um novo identificador para o complemento do cardápio.");
  const payload = {id:planId,name:version || json?.nome || json?.name,source:filename,
    foods:newFoods,meals:[...official.meals.map(meal => ({...meal,source:official.source})),...additions],dayTotals};
  const existingIds = new Set(data.foods.map(food => food.id));
  payload.foods.push(...official.foods.filter(food => !existingIds.has(food.id)));
  return {...prepareImport(payload,data.foods),review,sourceCounts,additionalMeals:future.length};
}

