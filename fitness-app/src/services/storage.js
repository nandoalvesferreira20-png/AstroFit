const STORAGE_KEY = "fitness-app-data";

const initialData = {
  settings: {
    calorieGoal: 2200,
    waterGoal: 2500,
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
      return { ...initialData };
    }

    const parsedData = JSON.parse(savedData);

    return {
      ...initialData,
      ...parsedData,
      foods: parsedData.foods ?? [],
    };
  } catch (error) {
    console.error("Erro ao carregar dados:", error);
    return { ...initialData };
  }
}

export function saveAppData(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch (error) {
    console.error("Erro ao salvar dados:", error);
    return false;
  }
}

export function getFoods() {
  const data = getAppData();
  return data.foods;
}

export function saveFoods(foods) {
  const data = getAppData();

  return saveAppData({
    ...data,
    foods,
  });
}