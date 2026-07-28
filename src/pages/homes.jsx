function Home() {
  return (
    <div className="page">
      <header className="page-header">
        <p>Olá, Fernando 👋</p>
        <h1>Seu dia fitness</h1>
      </header>

      <section className="summary-grid">
        <article className="summary-card">
          <span>🔥 Calorias</span>
          <strong>0 / 2.200 kcal</strong>
          <progress value="0" max="2200" />
        </article>

        <article className="summary-card">
          <span>💧 Água</span>
          <strong>0 / 2.500 ml</strong>
          <progress value="0" max="2500" />
        </article>

        <article className="summary-card">
          <span>🏋️ Treino</span>
          <strong>Nenhum treino hoje</strong>
          <button>Começar treino</button>
        </article>

        <article className="summary-card">
          <span>⚖️ Peso atual</span>
          <strong>Não registrado</strong>
          <button>Registrar peso</button>
        </article>
      </section>
    </div>
  );
}

export default Home;