import { useEffect, useState } from "react";
import FoodCard from "../../components/FoodCard";
import FoodModal from "../../components/FoodModal";
import { getFoods, saveFoods } from "../../services/storage";

const emptyForm = {
  name: "",
  quantity: 100,
  unit: "g",
  calories: "",
  protein: "",
  carbs: "",
  fat: "",
};

function Alimentacao() {
  const [foods, setFoods] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);

  useEffect(() => {
    setFoods(getFoods());
  }, []);

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((currentForm) => ({
      ...currentForm,
      [name]: value,
    }));
  }

  function handleSubmit(event) {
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
    closeForm();
  }

  function handleEdit(food) {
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
    setShowForm(true);
  }

  function handleDelete(id) {
    const shouldDelete = window.confirm(
      "Tem certeza que deseja excluir este alimento?",
    );

    if (!shouldDelete) {
      return;
    }

    const updatedFoods = foods.filter((food) => food.id !== id);
    const saved = saveFoods(updatedFoods);

    if (!saved) {
      alert("Não foi possível excluir o alimento.");
      return;
    }

    setFoods(updatedFoods);
  }

  function openNewFoodForm() {
    setEditingId(null);
    setForm(emptyForm);
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
  }

  return (
    <div className="page">
      <header className="section-header">
        <div>
          <p>Controle nutricional</p>
          <h1>Alimentação</h1>
        </div>

        <button
          type="button"
          className="primary-button"
          onClick={openNewFoodForm}
        >
          + Alimento
        </button>
      </header>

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
              Cadastre os alimentos que você consome para adicioná-los às
              refeições.
            </p>

            <button
              type="button"
              className="primary-button"
              onClick={openNewFoodForm}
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
                onEdit={handleEdit}
                onDelete={handleDelete}
              />
            ))}
          </div>
        )}
      </section>

      {showForm && (
        <FoodModal
          form={form}
          editingId={editingId}
          onChange={handleChange}
          onSubmit={handleSubmit}
          onClose={closeForm}
        />
      )}
    </div>
  );
}

export default Alimentacao;