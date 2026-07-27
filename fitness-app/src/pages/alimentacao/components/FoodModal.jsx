function FoodModal({
  form,
  editingId,
  onChange,
  onSubmit,
  onClose,
}) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <p>{editingId ? "Atualizar alimento" : "Novo alimento"}</p>

            <h2>
              {editingId ? "Editar alimento" : "Cadastrar alimento"}
            </h2>
          </div>

          <button
            type="button"
            className="close-button"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <form className="food-form" onSubmit={onSubmit}>
          <label>
            Nome do alimento

            <input
              type="text"
              name="name"
              value={form.name}
              onChange={onChange}
              placeholder="Ex.: Frango grelhado"
              autoFocus
            />
          </label>

          <div className="form-row">
            <label>
              Quantidade

              <input
                type="number"
                name="quantity"
                value={form.quantity}
                onChange={onChange}
                min="0.1"
                step="0.1"
              />
            </label>

            <label>
              Unidade

              <select
                name="unit"
                value={form.unit}
                onChange={onChange}
              >
                <option value="g">g</option>
                <option value="ml">ml</option>
                <option value="un">un</option>
                <option value="porção">porção</option>
              </select>
            </label>
          </div>

          <label>
            Calorias

            <input
              type="number"
              name="calories"
              value={form.calories}
              onChange={onChange}
              placeholder="Ex.: 165"
              min="0"
              step="0.1"
            />
          </label>

          <div className="form-row form-row-three">
            <label>
              Proteínas

              <input
                type="number"
                name="protein"
                value={form.protein}
                onChange={onChange}
                placeholder="0"
                min="0"
                step="0.1"
              />
            </label>

            <label>
              Carboidratos

              <input
                type="number"
                name="carbs"
                value={form.carbs}
                onChange={onChange}
                placeholder="0"
                min="0"
                step="0.1"
              />
            </label>

            <label>
              Gorduras

              <input
                type="number"
                name="fat"
                value={form.fat}
                onChange={onChange}
                placeholder="0"
                min="0"
                step="0.1"
              />
            </label>
          </div>

          <div className="form-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={onClose}
            >
              Cancelar
            </button>

            <button type="submit" className="primary-button">
              {editingId ? "Salvar alterações" : "Salvar alimento"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default FoodModal;