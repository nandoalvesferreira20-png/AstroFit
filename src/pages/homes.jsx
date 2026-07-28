import { useEffect, useMemo, useState } from "react";

import {
  getFoods,
  getMeals,
  getSettings,
} from "../services/storage";

function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function Home() {
  const [settings, setSettings] = useState({
    calorieGoal: 2200,
    waterGoal: 2500,
  });

  const [foods, setFoods] = useState([]);
  const [meals, setMeals] = useState([]);

  useEffect(() => {
    setSettings(getSettings());
    setFoods(getFoods());
    setMeals(getMeals());
  }, []);

  const today = getLocalDateKey();

  const todayMeals = useMemo(() => {
    return meals.filter((meal) => meal.date === today);
  }, [meals, today]);

  const totalCalories = useMemo(() => {
    return todayMeals.reduce((total, meal) => {
      const food = foods.find(
        (item) => item.id === meal.foodId,
      );

      if (!food || !Number(food.quantity)) {
        return total;
      }

      const calories =
        (Number(food.calories) / Number(food.quantity)) *
        Number(meal.quantity);

      return total + calories;
    }, 0);
  }, [todayMeals, foods]);

  const calorieGoal =
    Number(settings.calorieGoal) || 2200;

  const waterGoal =
    Number(settings.waterGoal) || 2500;

  const calorieProgress = Math.min(
    totalCalories,
    calorieGoal,
  );

  return (
    <div className="page">
      <header className="page-header">
        <p>Olá, Fernando 👋</p>
        <h1>Seu dia fitness</h1>
      </header>

      <section className="summary-grid">
        <article className="summary-card">
          <span>🔥 Calorias</span>

          <strong>
            {Math.round(totalCalories).toLocaleString("pt-BR")}
            {" / "}
            {calorieGoal.toLocaleString("pt-BR")} kcal
          </strong>

          <progress
            value={calorieProgress}
            max={calorieGoal}
          />
        </article>

        <article className="summary-card">
          <span>💧 Água</span>

          <strong>
            0 / {waterGoal.toLocaleString("pt-BR")} ml
          </strong>

          <progress
            value="0"
            max={waterGoal}
          />
        </article>

        <article className="summary-card">
          <span>🏋️ Treino</span>
          <strong>Nenhum treino hoje</strong>
          <button type="button">
            Começar treino
          </button>
        </article>

        <article className="summary-card">
          <span>⚖️ Peso atual</span>
          <strong>Não registrado</strong>
          <button type="button">
            Registrar peso
          </button>
        </article>
      </section>
    </div>
  );
}

export default Home;