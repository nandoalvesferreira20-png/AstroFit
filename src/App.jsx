import { useState } from "react";

import Home from "./pages/homes";
import Alimentacao from "./pages/alimentacao/alimentacao";
import Agua from "./pages/agua";
import Treinos from "./pages/treinos";
import Evolucao from "./pages/evolucao";

const pages = {
  inicio: Home,
  alimentacao: Alimentacao,
  agua: Agua,
  treinos: Treinos,
  evolucao: Evolucao,
};

function App() {
  const [activePage, setActivePage] = useState("inicio");

  const CurrentPage = pages[activePage];

  return (
    <div className="app">
      <main className="page-content">
        <CurrentPage />
      </main>

      <nav className="bottom-navigation">
        <button
          type="button"
          onClick={() => setActivePage("inicio")}
        >
          <span>🏠</span>
          Início
        </button>

        <button
          type="button"
          onClick={() => setActivePage("alimentacao")}
        >
          <span>🍽️</span>
          Alimentação
        </button>

        <button
          type="button"
          onClick={() => setActivePage("agua")}
        >
          <span>💧</span>
          Água
        </button>

        <button
          type="button"
          onClick={() => setActivePage("treinos")}
        >
          <span>🏋️</span>
          Treinos
        </button>

        <button
          type="button"
          onClick={() => setActivePage("evolucao")}
        >
          <span>📈</span>
          Evolução
        </button>
      </nav>
    </div>
  );
}

export default App;