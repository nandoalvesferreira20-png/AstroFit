import { useEffect, useMemo, useState } from "react";

function AddMealModal({
  foods,
  mealType,
  onAdd,
  onClose,
}) {
  const [foodId, setFoodId] = useState("");
  const [quantity, setQuantity] = useState("");

  useEffect(() => {
    if (foods.length > 0) {
      const firstFood = foods[0];

      setFoodId(firstFood.id);
      setQuantity(firstFood.quantity);
    }
  }, [foods]);

  const selectedFood = useMemo(
    () => foods.find((food) => food.id === foodId),
    [foods, foodId],
  );

  const calculatedCalories = selectedFood && Number(quantity) > 0
    ? (
        (selectedFood.calories / selectedFood.quantity) *
        Number(quantity)
      ).toFixed(1)
    : "0";

  function handleFoodChange(event) {
    const selectedId = event.target.value;
    const food = foods.find((item) => item.id === selectedId);

    setFoodId(selectedId);
    setQuantity(food?.quantity ?? "");
  }

  function handleSubmit(event) {
    event.preventDefault();

    if (!foodId) {
      alert("Selecione um alimento.");
      return;
    }

    if (!quantity || Number(quantity) <= 0) {
      alert("Informe uma quantidade válida.");
      return;
    }

    onAdd({
      foodId,
      quantity: Number(quantity),
      mealType,
    });
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <p>Registrar consumo</p>
            <h2>{mealType}</h2>
          </div>

          <button
            type="button"
            className="close-button"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        {foods.length === 0 ? (
          <div className="empty-state">
            <span>🍎</span>
            <h3>Nenhum alimento disponível</h3>

            <p>
              Cadastre pelo menos um alimento antes de registrar uma refeição.
            </p>

            <button
              type="button"
              className="secondary-button"
              onClick={onClose}
            >
              Voltar
            </button>
          </div>
        ) : (
          <form className="food-form" onSubmit={handleSubmit}>
            <label>
              Alimento

              <select value={foodId} onChange={handleFoodChange}>
                {foods.map((food) => (
                  <option key={food.id} value={food.id}>
                    {food.name} — {food.calories} kcal
                  </option>
                ))}
              </select>
            </label>

            <label>
              Quantidade consumida

              <div className="quantity-input">
                <input
                  type="number"
                  value={quantity}
                  onChange={(event) => setQuantity(event.target.value)}
                  min="0.1"
                  step="0.1"
                />

                <span>{selectedFood?.unit ?? ""}</span>
              </div>
            </label>

            {selectedFood && (
              <div className="calorie-preview">
                <span>Calorias estimadas</span>
                <strong>{calculatedCalories} kcal</strong>
              </div>
            )}

            <div className="form-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={onClose}
              >
                Cancelar
              </button>

              <button type="submit" className="primary-button">
                Adicionar
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export default AddMealModal;