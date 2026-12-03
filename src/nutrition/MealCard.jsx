
import {fmt,sum} from "../services/nutrition";

export default function MealCard({type,meal,log,scheduled,onDetails,onRegister}) {
  const status = log ? log.origin === "Substituída" ? "Substituída" : ["Cardápio","Cardápio personalizado"].includes(log.origin) ? "Registrada" : "Registrada com ajustes" : "Pendente";
  return <article className="panel meal-card">
    {meal ? <>
      <button className="row-link" type="button" onClick={onDetails} aria-label={"Detalhes de " + meal.name}>
        <span className="muted">{type}{scheduled && " · " + scheduled}</span>
        <strong>{meal.name}</strong>
        <small>{fmt((meal.original ?? sum(meal.items)).calories)} kcal · {status}</small>
      </button>
      <button type="button" className={log ? "" : "primary"} disabled={!!log} onClick={onRegister}>{log ? "Registrada" : "Registrar"}</button>
    </> : <div><h3>{type}</h3><p className="muted">Sem planejamento</p></div>}
  </article>;
}

