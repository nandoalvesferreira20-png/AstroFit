
import { useState } from "react";
import MealCard from "./MealCard";
import Sheet from "./Sheet";
import {registerConsumption} from "./logActions";
import { addLog, daily, fmt, goals, id, kinds, matchesPlannedLog, nutrients, plannedFor, plannedLog, shift, sum, time, unit } from "../services/nutrition";
import { customDay, customMealsFor } from "../services/customPlans";
export function Totals({values}) {
  return <div className="totals">{Object.entries(nutrients).map(([key, label]) => <span key={key} className={key}>{label} <strong>{fmt(values[key])} {unit(key)}</strong></span>)}</div>;
}
function Meter({label, value, goal, type, suffix}) {
  const percent = Math.round(100 * value / goal);
  return <div className={"meter " + type}><div className="split"><strong>{label}</strong><span>{percent}%</span></div>
    <progress aria-label={label} value={value} max={goal}/>
    <div className="split muted"><span>{fmt(value)} / {fmt(goal)} {suffix}</span><span>{value > goal ? "+" : "Restam "}{fmt(Math.abs(goal-value))} {suffix}</span></div></div>;
}
export function Dashboard({data,date,commit,navigate,openQuick}) {
  const [source,setSource] = useState({});
  const {logs,total,ml}=daily(data,date);
  const targets=goals(data.settings);
  const remaining=targets.calories-total.calories;
  const hasCustom = customDay(data,date)!==undefined;
  const useCustom = hasCustom && source[date]!=="original";
  const meals = useCustom ? customMealsFor(data,date) : plannedFor(data,date);
  const cards = kinds.slice(0,4).map(type=>[type,meals.find(meal=>meal.type===type && (!useCustom || meal.main))]);
  if (useCustom) cards.push(...meals.filter(meal=>!meal.main).map(meal=>[meal.type,meal]));
  const quickWater=data.settings.shortcuts[0];
  return <div className="stack">
    <section className="panel daily-summary" aria-label="Resumo nutricional">
      <div className="daily-energy split">
        <div><strong>{fmt(total.calories)}</strong><span> kcal consumidas</span></div>
        <p className="muted">{fmt(Math.abs(remaining))} kcal {remaining < 0 ? "acima da meta" : "restantes"}</p>
      </div>
      <div className="daily-macros">{["carbs","protein","fat"].map(key=><div className={"meter "+key} key={key}>
        <span>{nutrients[key]}</span><strong>{fmt(total[key])} g</strong><progress aria-label={nutrients[key]} value={total[key]} max={targets[key]}/>
      </div>)}</div>
    </section>
    <section className="panel water-quick">
      <div className="meter hydration">
        <button className="row-link" onClick={()=>navigate("water")}><strong>Hidratação</strong> <span className="muted">{fmt(ml)} / {fmt(data.settings.waterGoal)} ml</span></button>
        <progress aria-label="Hidratação" value={ml} max={data.settings.waterGoal}/>
      </div>
      <button onClick={()=>{const recordId=id();commit(current=>recordWater(current,date,quickWater,time(),null,recordId),"Água registrada.",
        current=>({...current,waterRecords:current.waterRecords.filter(entry=>entry.id!==recordId)}));}}>+ {fmt(quickWater)} ml</button>
    </section>
    <div className="split"><h2>Refeições do dia</h2><button className="primary" onClick={()=>openQuick()}>Adicionar consumo</button></div>
    {hasCustom && <label>Planejamento ativo<select aria-label="Planejamento ativo" value={useCustom ? "custom" : "original"}
      onChange={event=>setSource({...source,[date]:event.target.value})}>
      <option value="custom">Cardápio personalizado</option><option value="original">Cardápio original</option>
    </select></label>}
    <div className="dashboard-grid">{cards.map(([type,meal])=>{
      const log=logs.find(entry=>matchesPlannedLog(data,entry,date,type,meal?.id));
      return <MealCard key={meal?.id ?? type} {...{type,meal,log}} scheduled={data.settings.times[type]}
        onDetails={()=>navigate("menu",meal.id)} onRegister={()=>registerConsumption(commit,plannedLog(meal,date))}/>;
    })}</div>
  </div>;
}
export function Journal({data,date,commit,build,openQuick}) {
  const {logs,total} = daily(data,date);
  const [copy,setCopy] = useState(null);
  function duplicate(log, destination) {
    const entry = {...log, id: id(), date: destination, planMealId: null, sourceMealId: null, origin: "Cópia"};
    if (commit(current => entry.items.length ? addLog(current,entry) : {...current, logs: [...current.logs,entry]},"Registro copiado.")) setCopy(null);
  }
  return <section className="panel"><div className="split"><h2>Consumo registrado</h2><div className="actions"><button className="primary" onClick={()=>openQuick()}>Novo registro</button><button onClick={()=>build()}>Montar refeição</button></div></div><Totals values={total}/>
    {!!logs.length && <details><summary>Calorias por refeição</summary>{[...new Set(logs.map(log=>log.type))].map(type=><div className="split" key={type}><span>{type}</span><strong>{fmt(sum(logs.filter(log=>log.type===type).flatMap(log=>log.items)).calories)} kcal</strong></div>)}</details>}
    {!logs.length && <p className="muted">Nenhum consumo registrado nesta data.</p>}
    {[...logs].sort((a,b) => (a.time ?? "").localeCompare(b.time ?? "")).map(log => <article className="entry" key={log.id}>
      <div className="split"><h3>{log.name || log.type}</h3><span>{log.time} · {fmt(sum(log.items).calories)} kcal</span></div><details><summary>Detalhes do registro</summary><p className="muted">{log.type} · {log.origin}</p>
      {log.items.map((item,index) => <p key={index}>{item.name} · {fmt(item.quantity)} {item.unit}</p>)}
      {log.unresolved && <p>O alimento original está indisponível no histórico anterior.</p>}
      <Totals values={sum(log.items)}/>{log.notes && <p>{log.notes}</p>}
      <div className="actions"><button onClick={() => build({log, items: log.items, type: log.type})}>Editar</button><button onClick={() => duplicate(log,date)}>Duplicar</button><button onClick={() => setCopy(log.id)}>Copiar para outra data</button><button onClick={() => window.confirm("Excluir este registro?") && commit(current => ({...current, logs: current.logs.filter(entry => entry.id !== log.id)}))}>Excluir</button></div>
      {copy === log.id && <form className="actions" onSubmit={event => {event.preventDefault();duplicate(log,new FormData(event.currentTarget).get("destination"));}}><label>Data de destino<input type="date" name="destination" required defaultValue={date}/></label><button>Copiar</button></form>}
    </details></article>)}
  </section>;
}
function recordWater(current,date,amount,at = time(),existingId,newId=id()) {
  if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) throw new Error("Informe um volume positivo.");
  const record = {id: existingId ?? newId, date, amount: Number(amount), time: at, createdAt: new Date().toISOString()};
  return {...current,waterRecords: existingId ? current.waterRecords.map(entry => entry.id === existingId ? {...entry, amount:record.amount,time:at} : entry) : [...current.waterRecords,record]};
}
export function Water({data,date,commit,navigate}) {
  const {water,ml} = daily(data,date);
  const [editing,setEditing] = useState(null);
  const [custom,setCustom] = useState(false);
  const values = Array.from({length:7},(_,index) => daily(data,shift(date,-index))).filter(day => day.water.length);
  const mean = values.length ? values.reduce((total,day) => total + day.ml,0)/values.length : null;
  function remove(record) {commit(current => ({...current,waterRecords:current.waterRecords.filter(entry => entry.id !== record.id)}));}
  return <div className="stack"><section className="panel"><h2>Consumo de água</h2><Meter label="Hidratação" type="hydration" value={ml} goal={data.settings.waterGoal} suffix="ml"/>
    <p className="muted">Referência diária de {fmt(data.settings.waterMin)} a {fmt(data.settings.waterMax)} ml · Média dos dias com registro na última semana: {mean === null ? "sem registros" : fmt(mean) + " ml"}</p>
    <div className="actions">{data.settings.shortcuts.map(amount => <button key={amount} onClick={() => commit(current => recordWater(current,date,amount),"Água registrada.")}>+ {fmt(amount)} ml</button>)}</div>
    <div className="actions"><button onClick={()=>setCustom(true)}>Quantidade personalizada</button><button onClick={()=>navigate("settings","water")}>Configurar atalhos</button></div>
    {(custom || editing) && <Sheet title={editing ? "Editar hidratação" : "Registrar água"} onClose={()=>{setEditing(null);setCustom(false);}}><form className="actions" key={editing?.id ?? date} onSubmit={event => {event.preventDefault(); const form = new FormData(event.currentTarget); if (commit(current => recordWater(current,date,form.get("volume"),form.get("time"),editing?.id),"Água registrada.")) {setEditing(null);setCustom(false);}}}>
      <label>Quantidade (ml)<input name="volume" type="number" min="1" required defaultValue={editing?.amount}/></label>
      <label>Horário<input name="time" type="time" required defaultValue={editing?.time ?? (editing?.createdAt ? time(new Date(editing.createdAt)) : time())}/></label>
      <button className="primary">{editing ? "Salvar edição" : "Registrar quantidade"}</button>
    </form></Sheet>}</section><section className="panel"><div className="split"><h2>Registros do dia</h2><button disabled={!water.length} onClick={() => remove(water.at(-1))}>Desfazer último</button></div>
    {!water.length && <p className="muted">Nenhum lançamento nesta data.</p>}
    {[...water].reverse().map(record => <div className="entry split" key={record.id}><span>{fmt(record.amount)} ml · {record.time ?? (record.createdAt ? time(new Date(record.createdAt)) : "Horário não informado")}</span><div className="actions"><button onClick={() => setEditing(record)}>Editar</button><button onClick={() => remove(record)}>Excluir</button></div></div>)}</section></div>;
}
function Chart({rows,label,suffix}) {
  const valid = rows.map(row => row.value).filter(value => value != null);
  if (!valid.length) return <p className="muted">Sem registros no período.</p>;
  const max = Math.max(1,...valid);
  return <div className="chart" role="img" aria-label={label}>{rows.map(({date,value},index) => <div className="chart-column" key={date + index} title={date + " · " + (value == null ? "Sem registro" : fmt(value) + " " + suffix)}><i className={value == null ? "missing" : ""} style={{height: value == null ? "4%" : Math.max(2, 100*value/max)+"%"}}/></div>)}</div>;
}
export function Evolution({data,date,commit}) {
  const [period,setPeriod] = useState("7");
  const [indicator,setIndicator]=useState("calories");
  const [start,setStart] = useState(shift(date,-6));
  const [end,setEnd] = useState(date);
  const from = period === "custom" ? start : shift(date,1-Number(period));
  const until = period === "custom" ? end : date;
  const rows = [];
  const rangeValid = from && until && from <= until && (Date.parse(until) - Date.parse(from)) / 86400000 <= 3660;
  if (rangeValid) for (let day = from; day <= until; day = shift(day,1)) rows.push({date:day,...daily(data,day)});
  const logged = rows.filter(row => row.logs.length);
  const hydrated = rows.filter(row => row.water.length);
  const weights = data.weightLogs.filter(item => item.date >= from && item.date <= until).sort((a,b) => a.date.localeCompare(b.date));
  const comparable = logged.flatMap(row => row.logs.filter(log => log.planned));
  const labels={...nutrients,water:"Água"};
  const get=(row,key)=>key==="water" ? row.ml : row.total[key];
  const suffix=key=>key==="water" ? "ml" : unit(key);
  function average(key) {
    const records=key==="water" ? hydrated : logged;
    return records.length ? fmt(records.reduce((total,row)=>total+get(row,key),0)/records.length)+" "+suffix(key) : "—";
  }
  const series=rows.map(row=>({date:row.date,value:(indicator==="water" ? row.water.length : row.logs.length) ? get(row,indicator) : null}));
  return <div className="stack"><section className="panel"><div className="actions"><label>Período<select value={period} onChange={event => setPeriod(event.target.value)}>{[7,15,30,90].map(days => <option key={days}>{days}</option>)}<option value="custom">Personalizado</option></select></label>{period === "custom" && <><label>De<input type="date" value={start} onChange={event => setStart(event.target.value)}/></label><label>Até<input type="date" min={start} value={end} onChange={event => setEnd(event.target.value)}/></label></>}</div></section>
    {!rangeValid && <p role="alert">Selecione um período válido de até 3.661 dias.</p>}
    <section className="panel" aria-label="Médias no período"><div className="daily-macros">{["calories","protein","water"].map(key=><div key={key}><span className="muted">{labels[key]}</span><br/><strong>{average(key)}</strong></div>)}</div></section>
    <details className="panel"><summary>Indicadores e planejamento</summary>
      <label>Indicador<select value={indicator} onChange={event=>setIndicator(event.target.value)}>{Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
      <p>Média no período · {average(indicator)}</p><Chart rows={series} label={labels[indicator]+" por dia"} suffix={suffix(indicator)}/>
      <h3>Frequência e planejamento</h3><p>Alimentação em {logged.length} de {rows.length} dias · Hidratação em {hydrated.length} de {rows.length} dias</p>
      {comparable.length ? <><h3>Planejado</h3><Totals values={sum(comparable.map(log=>log.planned))}/><h3>Consumido</h3><Totals values={sum(comparable.flatMap(log=>log.items))}/></> : <p className="muted">Nenhum consumo vinculado ao cardápio.</p>}
    </details>
    <section className="panel"><h2>Peso</h2><details><summary>Registrar peso</summary><form className="actions" onSubmit={event => {event.preventDefault();const form=new FormData(event.currentTarget);if (commit(current => ({...current,weightLogs:[...current.weightLogs,{id:id(),date:form.get("date"),weight:Number(form.get("weight")),notes:form.get("notes")}]}))) event.currentTarget.reset();}}><label>Peso (kg)<input type="number" name="weight" min="0.01" step="any" required/></label><label>Data<input type="date" name="date" required defaultValue={date} key={date}/></label><label>Observações<input name="notes"/></label><button className="primary">Salvar peso</button></form></details>
      <Chart rows={weights.map(record => ({...record,value:record.weight}))} label="Histórico de peso" suffix="kg"/>
      {weights.length > 1 && <p>Variação no período: {fmt(weights.at(-1).weight-weights[0].weight)} kg</p>}
      {!!weights.length && <details><summary>Histórico de medições</summary>{weights.map(record => <p key={record.id}>{record.date} · {fmt(record.weight)} kg {record.notes && "· " + record.notes}</p>)}</details>}
    </section>
  </div>;
}

