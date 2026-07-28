const mealTypes = [
  {
    name: "Café da manhã",
    icon: "☀️",
  },
  {
    name: "Almoço",
    icon: "🍛",
  },
  {
    name: "Lanche",
    icon: "🍌",
  },
  {
    name: "Jantar",
    icon: "🌙",
  },
];

function calculateMealCalories(food, consumedQuantity) {
  if (!food || !food.quantity) {
    return 0;
  }

  return (
    (food.calories / food.quantity) *
    consumedQuantity
  );
}

function MealsTab({
  foods,
  meals,
  calorieGoal,
  totalCalories,
  onOpenMeal,
  onDeleteMeal,
}) {
  const progress = calorieGoal > 0
    ? Math.min((totalCalories / calorieGoal) * 100, 100)
    : 0;

  return (
    <div className="meals-tab">
      <section className="daily-calorie-card">
        <div className="daily-calorie-header">
          <div>
            <span>🔥 Energia consumida</span>

            <strong>
              {totalCalories.toFixed(0)} / {calorieGoal} kcal
            </strong>
          </div>

          <small>{progress.toFixed(0)}%</small>
        </div>

        <div className="custom-progress">
          <div style={{ width: `${progress}%` }} />
        </div>

        <p>
          {totalCalories <= calorieGoal
            ? `Restam ${(calorieGoal - totalCalories).toFixed(0)} kcal para hoje.`
            : `Você ultrapassou a meta em ${(totalCalories - calorieGoal).toFixed(0)} kcal.`}
        </p>
      </section>

      <div className="meal-sections">
        {mealTypes.map((mealType) => {
          const currentMeals = meals.filter(
            (meal) => meal.mealType === mealType.name,
          );

          const mealCalories = currentMeals.reduce((total, meal) => {
            const food = foods.find(
              (item) => item.id === meal.foodId,
            );

            return total + calculateMealCalories(
              food,
              meal.quantity,
            );
          }, 0);

          return (
            <section className="meal-card" key={mealType.name}>
              <div className="meal-card-header">
                <div>
                  <span className="meal-icon">{mealType.icon}</span>

                  <div>
                    <h3>{mealType.name}</h3>
                    <small>{mealCalories.toFixed(0)} kcal</small>
                  </div>
                </div>

                <button
                  type="button"
                  className="small-primary-button"
                  onClick={() => onOpenMeal(mealType.name)}
                >
                  + Adicionar
                </button>
              </div>

              {currentMeals.length === 0 ? (
                <p className="meal-empty">
                  Nenhum alimento registrado.
                </p>
              ) : (
                <div className="meal-items">
                  {currentMeals.map((meal) => {
                    const food = foods.find(
                      (item) => item.id === meal.foodId,
                    );

                    if (!food) {
                      return null;
                    }

                    const calories = calculateMealCalories(
                      food,
                      meal.quantity,
                    );

                    return (
                      <article className="meal-item" key={meal.id}>
                        <div>
                          <strong>{food.name}</strong>

                          <span>
                            {meal.quantity} {food.unit} ·{" "}
                            {calories.toFixed(0)} kcal
                          </span>
                        </div>

                        <button
                          type="button"
                          className="icon-danger-button"
                          aria-label={`Remover ${food.name}`}
                          onClick={() => onDeleteMeal(meal.id)}
                        >
                          ✕
                        </button>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

export default MealsTab;