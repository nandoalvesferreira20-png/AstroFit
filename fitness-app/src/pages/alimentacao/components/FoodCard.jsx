function FoodCard({ food, onEdit, onDelete }) {
  return (
    <article className="food-card">
      <div className="food-main-info">
        <div className="food-icon">🍽️</div>

        <div>
          <h3>{food.name}</h3>

          <p>
            {food.quantity} {food.unit} · {food.calories} kcal
          </p>
        </div>
      </div>

      <div className="macro-list">
        <span>P {food.protein} g</span>
        <span>C {food.carbs} g</span>
        <span>G {food.fat} g</span>
      </div>

      <div className="food-actions">
        <button
          type="button"
          className="secondary-button"
          onClick={() => onEdit(food)}
        >
          Editar
        </button>

        <button
          type="button"
          className="danger-button"
          onClick={() => onDelete(food.id)}
        >
          Excluir
        </button>
      </div>
    </article>
  );
}

export default FoodCard;