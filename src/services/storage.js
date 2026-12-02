import { defaults } from "./nutrition.js";

const STORAGE_KEY = "fitness-app";

const initialData = {
  settings: {
    calorieGoal: defaults.calorieGoal,
    waterGoal: defaults.waterGoal,
  },
  foods: [],
  meals: [],
  waterRecords: [],
  exercises: [],
  workouts: [],
  bodyRecords: [],
};

export function getAppData() {
  try {
    const savedData = localStorage.getItem(STORAGE_KEY);

    if (!savedData) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initialData));
      return structuredClone(initialData);
    }

    const parsedData = JSON.parse(savedData);

    return {
      ...initialData,
      ...parsedData,
      settings: {
        ...initialData.settings,
        ...(parsedData.settings ?? {}),
      },
      foods: parsedData.foods ?? [],
      meals: parsedData.meals ?? [],
      waterRecords: parsedData.waterRecords ?? [],
      exercises: parsedData.exercises ?? [],
      workouts: parsedData.workouts ?? [],
      bodyRecords: parsedData.bodyRecords ?? [],
    };
  } catch (error) {
    console.error("Erro ao carregar os dados:", error);
    return structuredClone(initialData);
  }
}

export function saveAppData(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch (error) {
    console.error("Erro ao salvar os dados:", error);
    return false;
  }
}

export function getFoods() {
  return getAppData().foods;
}

export function saveFoods(foods) {
  const data = getAppData();

  return saveAppData({
    ...data,
    foods,
  });
}

export function getMeals() {
  return getAppData().meals;
}

export function saveMeals(meals) {
  const data = getAppData();

  return saveAppData({
    ...data,
    meals,
  });
}

export function getSettings() {
  return getAppData().settings;
}

/* NOVA FUNÇÃO */
export function saveSettings(settings) {
  const data = getAppData();

  return saveAppData({
    ...data,
    settings,
  });
}
export function getWaterRecords() {
  return getAppData().waterRecords;
}

export function saveWaterRecords(waterRecords) {
  const data = getAppData();

  return saveAppData({
    ...data,
    waterRecords,
  });
}