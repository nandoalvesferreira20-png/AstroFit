import { useEffect, useMemo, useState } from "react";

import FoodCard from "./components/FoodCard";
import FoodModal from "./components/FoodModal";
import MealsTab from "./components/MealsTab";
import AddMealModal from "./components/AddMealModal";
import WeekCalendar from "./components/WeekCalendar";

import {
  getFoods,
  getMeals,
  getSettings,
  saveFoods,
  saveMeals,
  saveSettings,
} from "../../services/storage";

const emptyForm = {
  name: "",
  quantity: 100,
  unit: "g",
  calories: "",
  protein: "",
  carbs: "",
  fat: "",
};

function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function Alimentacao() {
  const [activeTab, setActiveTab] = useState("foods");

  const [foods, setFoods] = useState([]);
  const [meals, setMeals] = useState([]);

  const [calorieGoal, setCalorieGoal] = useState(2200);
  const [calorieGoalInput, setCalorieGoalInput] =
    useState("2200");

  const [form, setForm] = useState(emptyForm);
  const [showFoodModal, setShowFoodModal] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const [selectedMealType, setSelectedMealType] =
    useState(null);

  const [selectedDate, setSelectedDate] = useState(
    getLocalDateKey,
  );

  useEffect(() => {
    setFoods(getFoods());
    setMeals(getMeals());

    const settings = getSettings();
    const savedCalorieGoal =
      Number(settings.calorieGoal) || 2200;

    setCalorieGoal(savedCalorieGoal);
    setCalorieGoalInput(String(savedCalorieGoal));
  }, []);

  const selectedDateMeals = useMemo(() => {
    return meals.filter(
      (meal) => meal.date === selectedDate,
    );
  }, [meals, selectedDate]);

  const totalCalories = useMemo(() => {
    return selectedDateMeals.reduce((total, meal) => {
      const food = foods.find(
        (item) => item.id === meal.foodId,
      );

      if (!food || !food.quantity) {
        return total;
      }

      const calories =
        (Number(food.calories) / Number(food.quantity)) *
        Number(meal.quantity);

      return total + calories;
    }, 0);
  }, [selectedDateMeals, foods]);

  function changeWeek(numberOfDays) {
    const date = new Date(`${selectedDate}T12:00:00`);

    date.setDate(date.getDate() + numberOfDays);

    setSelectedDate(getLocalDateKey(date));
  }

  function goToPreviousWeek() {
    changeWeek(-7);
  }

  function goToNextWeek() {
    changeWeek(7);
  }

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((currentForm) => ({
      ...currentForm,
      [name]: value,
    }));
  }

  function handleFoodSubmit(event) {
    event.preventDefault();

    const name = form.name.trim();
    const quantity = Number(form.quantity);
    const calories = Number(form.calories);

    if (!name) {
      alert("Digite o nome do alimento.");
      return;
    }

    if (!quantity || quantity <= 0) {
      alert("Informe uma quantidade válida.");
      return;
    }

    if (form.calories === "" || calories < 0) {
      alert("Informe uma quantidade válida de calorias.");
      return;
    }

    const foodData = {
      id: editingId || `${Date.now()}-${Math.random()}`,
      name,
      quantity,
      unit: form.unit,
      calories,
      protein: Number(form.protein) || 0,
      carbs: Number(form.carbs) || 0,
      fat: Number(form.fat) || 0,
    };

    const updatedFoods = editingId
      ? foods.map((food) =>
          food.id === editingId ? foodData : food,
        )
      : [...foods, foodData];

    const saved = saveFoods(updatedFoods);

    if (!saved) {
      alert("Não foi possível salvar o alimento.");
      return;
    }

    setFoods(updatedFoods);
    closeFoodModal();
  }

  function handleEditFood(food) {
    setForm({
      name: food.name,
      quantity: food.quantity,
      unit: food.unit,
      calories: food.calories,
      protein: food.protein,
      carbs: food.carbs,
      fat: food.fat,
    });

    setEditingId(food.id);
    setShowFoodModal(true);
  }

  function handleDeleteFood(id) {
    const foodIsUsed = meals.some(
      (meal) => meal.foodId === id,
    );

    if (foodIsUsed) {
      alert(
        "Esse alimento está sendo usado em uma refeição. Remova-o das refeições antes de excluir.",
      );
      return;
    }

    const shouldDelete = window.confirm(
      "Tem certeza que deseja excluir este alimento?",
    );

    if (!shouldDelete) {
      return;
    }

    const updatedFoods = foods.filter(
      (food) => food.id !== id,
    );

    if (!saveFoods(updatedFoods)) {
      alert("Não foi possível excluir o alimento.");
      return;
    }

    setFoods(updatedFoods);
  }

  function handleAddMeal(mealData) {
    const newMeal = {
      id: `${Date.now()}-${Math.random()}`,
      foodId: mealData.foodId,
      quantity: Number(mealData.quantity),
      mealType: mealData.mealType,
      date: selectedDate,
      createdAt: new Date().toISOString(),
    };

    const updatedMeals = [...meals, newMeal];

    if (!saveMeals(updatedMeals)) {
      alert("Não foi possível registrar a refeição.");
      return;
    }

    setMeals(updatedMeals);
    setSelectedMealType(null);
  }

  function handleDeleteMeal(id) {
    const shouldDelete = window.confirm(
      "Remover este alimento da refeição?",
    );

    if (!shouldDelete) {
      return;
    }

    const updatedMeals = meals.filter(
      (meal) => meal.id !== id,
    );

    if (!saveMeals(updatedMeals)) {
      alert("Não foi possível remover o alimento.");
      return;
    }

    setMeals(updatedMeals);
  }

  function handleSaveCalorieGoal(event) {
    event.preventDefault();

    const newCalorieGoal = Number(calorieGoalInput);

    if (!newCalorieGoal || newCalorieGoal <= 0) {
      alert("Informe uma meta de calorias válida.");
      return;
    }

    const currentSettings = getSettings();

    const updatedSettings = {
      ...currentSettings,
      calorieGoal: newCalorieGoal,
    };

    if (!saveSettings(updatedSettings)) {
      alert("Não foi possível salvar a meta.");
      return;
    }

    setCalorieGoal(newCalorieGoal);
    setCalorieGoalInput(String(newCalorieGoal));

    alert("Meta de calorias atualizada!");
  }

  function openNewFoodModal() {
    setEditingId(null);
    setForm(emptyForm);
    setShowFoodModal(true);
  }

  function closeFoodModal() {
    setShowFoodModal(false);
    setEditingId(null);
    setForm(emptyForm);
  }

  return (
    <div className="page">
      <header className="section-header">
        <div>
          <p>Diário de bordo</p>
          <h1>Alimentação</h1>
        </div>

        {activeTab === "foods" && (
          <button
            type="button"
            className="primary-button"
            onClick={openNewFoodModal}
          >
            + Alimento
          </button>
        )}
      </header>

      <div className="tabs">
        <button
          type="button"
          className={activeTab === "foods" ? "active" : ""}
          onClick={() => setActiveTab("foods")}
        >
          🍎 Meus alimentos
        </button>

        <button
          type="button"
          className={activeTab === "meals" ? "active" : ""}
          onClick={() => setActiveTab("meals")}
        >
          🍽️ Diário alimentar
        </button>
      </div>

      {activeTab === "foods" ? (
        <section className="section-block">
          <div className="section-title">
            <div>
              <span>🍎</span>
              <h2>Meus alimentos</h2>
            </div>

            <small>{foods.length} cadastrados</small>
          </div>

          {foods.length === 0 ? (
            <div className="empty-state">
              <span>🥗</span>

              <h3>Nenhum alimento cadastrado</h3>

              <p>
                Cadastre os alimentos que você consome para
                adicioná-los às refeições.
              </p>

              <button
                type="button"
                className="primary-button"
                onClick={openNewFoodModal}
              >
                Cadastrar primeiro alimento
              </button>
            </div>
          ) : (
            <div className="food-list">
              {foods.map((food) => (
                <FoodCard
                  key={food.id}
                  food={food}
                  onEdit={handleEditFood}
                  onDelete={handleDeleteFood}
                />
              ))}
            </div>
          )}
        </section>
      ) : (
        <div className="meals-view">
          <WeekCalendar
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            onPreviousWeek={goToPreviousWeek}
            onNextWeek={goToNextWeek}
          />

          <form
            className="calorie-goal-form"
            onSubmit={handleSaveCalorieGoal}
          >
            <div className="calorie-goal-info">
              <label htmlFor="calorieGoal">
                Meta diária de calorias
              </label>

              <span>
                Meta atual: {calorieGoal} kcal
              </span>
            </div>

            <div className="calorie-goal-actions">
              <input
                id="calorieGoal"
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                value={calorieGoalInput}
                onChange={(event) =>
                  setCalorieGoalInput(event.target.value)
                }
                aria-label="Meta diária de calorias"
              />

              <button
                type="submit"
                className="primary-button"
              >
                Salvar
              </button>
            </div>
          </form>

          <MealsTab
            foods={foods}
            meals={selectedDateMeals}
            calorieGoal={calorieGoal}
            totalCalories={totalCalories}
            onOpenMeal={setSelectedMealType}
            onDeleteMeal={handleDeleteMeal}
          />
        </div>
      )}

      {showFoodModal && (
        <FoodModal
          form={form}
          editingId={editingId}
          onChange={handleChange}
          onSubmit={handleFoodSubmit}
          onClose={closeFoodModal}
        />
      )}

      {selectedMealType && (
        <AddMealModal
          foods={foods}
          mealType={selectedMealType}
          onAdd={handleAddMeal}
          onClose={() => setSelectedMealType(null)}
        />
      )}
    </div>
  );
}

export default Alimentacao;