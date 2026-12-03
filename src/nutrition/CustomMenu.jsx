import { useMemo, useState } from "react";
import { customDay, extras, importOriginalDay, mealLibrary, mealItems, normalize, planTotals, putDays, slots, snapshot, suggestMenus, weekDates } from "../services/customPlans";
import { difference, fmt, goals, id, nutrients, plannedFor, unit, weekdays } from "../services/nutrition";
import { FoodPicker, ItemTable, Menu } from "./Meals";
import { Totals } from "./Tracking";
import Sheet from "./Sheet";
import "./custom-menu.css";

const shortDate = date => date.slice(5).split("-").reverse().join("/");
const empty = [];
const dragType = "application/x-astrofit-meal";

export function MenuPage(props) {
  const [view,setView] = useState(props.focusedMeal?.startsWith("custom-") ? "custom" : "original");
  return <div className="stack">
    <div className="actions" role="group" aria-label="Cardápios">
      <button aria-pressed={view==="original"} onClick={()=>setView("original")}>Cardápio original</button>
      <button aria-pressed={view==="custom"} onClick={()=>setView("custom")}>Meu cardápio</button>
    </div>
    {view==="original" ? <Menu {...props}/> : <CustomMenu {...props}/>}
  </div>;
}

function Library({library, category, onChoose, onFavorite, draggable=false}) {
  const [query,setQuery] = useState("");
  const [filter,setFilter] = useState(category ?? "");
  const [origin,setOrigin] = useState("");
  const [favorites,setFavorites] = useState(false);
  const [detail,setDetail] = useState(null);
  const meals = library.filter(meal => (!filter || meal.category===filter) && (!origin || meal.origins.includes(origin)) &&
    (!favorites || meal.favorite) && normalize(meal.name).includes(normalize(query)));
  return <div className="stack">
    <div className="custom-filters">
      <label>Buscar refeição<input type="search" value={query} onChange={event=>setQuery(event.target.value)}/></label>
      {!category && <label>Categoria<select value={filter} onChange={event=>setFilter(event.target.value)}>
        <option value="">Todas</option>{[...slots,extras].map(type=><option key={type}>{type}</option>)}
      </select></label>}
      <label>Origem<select value={origin} onChange={event=>setOrigin(event.target.value)}>
        <option value="">Todas</option><option value="original">Originais</option><option value="custom">Personalizadas</option>
      </select></label>
      <label className="custom-check"><input type="checkbox" checked={favorites} onChange={event=>setFavorites(event.target.checked)}/> Favoritas</label>
    </div>
    {!meals.length && <p className="muted">Nenhuma refeição encontrada.</p>}
    <div className="custom-library">{meals.map(meal=><article className="entry" key={meal.id} draggable={draggable}
      onDragStart={draggable ? event=>{event.dataTransfer.setData(dragType,meal.id);event.dataTransfer.effectAllowed="copy";} : undefined}>
      <div className="custom-library-row">
        <button type="button" className="row-link" onClick={()=>onChoose(meal)} aria-label={"Selecionar " + meal.name}>
          <strong>{meal.name}</strong><small>{fmt(meal.totals.calories)} kcal · {fmt(meal.totals.protein)} g de proteínas</small>
        </button>
        <button type="button" aria-label={"Favorito: " + meal.name} aria-pressed={meal.favorite} onClick={()=>onFavorite(meal)}>{meal.favorite ? "★" : "☆"}</button>
      </div>
      <details open={detail===meal.id} onToggle={event=>{
        if(event.currentTarget.open) setDetail(meal.id);
        else setDetail(current=>current===meal.id ? null : current);
      }}>
        <summary>Detalhes</summary><Totals values={meal.totals}/>
        <p className="muted">{meal.sources.join(" · ")}</p><ItemTable items={meal.items}/>
      </details>
    </article>)}</div>
  </div>;
}

function PlanSummary({meals,settings}) {
  const total = planTotals(meals);
  const target = goals(settings);
  return <section className="panel custom-summary" aria-label="Resumo do planejamento">
    <details><summary><strong>{fmt(total.calories)} / {fmt(target.calories)} kcal planejadas</strong></summary>
      <p className="muted">Diferença em relação às metas diárias</p><Totals values={difference(total,target)}/>
    </details>
    <div className="daily-macros">{["carbs","protein","fat"].map(key=><div className={"meter " + key} key={key}>
      <span>{nutrients[key]}</span><strong>{fmt(total[key])} / {fmt(target[key])} g</strong>
      <progress aria-label={nutrients[key] + " planejados"} value={total[key]} max={target[key]}/>
    </div>)}</div>
  </section>;
}

function Week({data,dates,date,setDate}) {
  return <div className="custom-week" aria-label="Planejamento semanal">{dates.map((day,index)=>{
    const meals = customDay(data,day) ?? empty;
    const filled = meals.filter(meal=>meal.main).length;
    return <button type="button" key={day} aria-pressed={day===date} onClick={()=>setDate(day)}>
      <strong>{weekdays[index]} <span>{shortDate(day)}</span></strong>
      <small>{fmt(planTotals(meals).calories)} kcal · {filled}/4</small>
      <span className="custom-week-meals">{meals.map(meal=><small key={meal.id}>{meal.name}</small>)}</span>
    </button>;
  })}</div>;
}

function EditMeal({meal,foods,onChange,onRemove,onClose}) {
  function change(field,items) {
    if (!items.length && !meal[field==="items" ? "complements" : "items"].length) return;
    onChange({...meal,[field]:items});
  }
  return <Sheet title={meal.name} onClose={onClose}>
    <Totals values={planTotals([meal])}/>
    {meal.main && <button type="button" aria-pressed={meal.pinned} onClick={()=>onChange({...meal,pinned:!meal.pinned})}>
      {meal.pinned ? "Desafixar refeição" : "Fixar para sugestões"}
    </button>}
    <details open><summary>Ingredientes</summary>
      <ItemTable items={meal.items} onChange={items=>change("items",items)}/>
      <FoodPicker compact foods={foods} onAdd={item=>change("items",[...meal.items,item])}/>
    </details>
    <details><summary>Complementos</summary>
      {!!meal.complements.length && <ItemTable items={meal.complements} onChange={items=>change("complements",items)}/>}
      <FoodPicker compact foods={foods} onAdd={item=>change("complements",[...meal.complements,item])}/>
    </details>
    <div><button onClick={onRemove}>Remover do dia</button></div>
  </Sheet>;
}

function Suggestions({data,meals,library,onApply,onClose}) {
  const [available,setAvailable] = useState("");
  const [restricted,setRestricted] = useState("");
  const [result,setResult] = useState(null);
  const target = goals(data.settings);
  const allPinned = slots.every(type=>meals.some(meal=>meal.main && meal.type===type && meal.pinned));
  return <Sheet title="Sugerir meu cardápio" onClose={onClose}>
    <p className="muted">As sugestões consideram as refeições fixadas e os extras do dia. Siga as orientações do seu profissional de nutrição.</p>
    <form className="stack" onSubmit={event=>{event.preventDefault();setResult(suggestMenus(library,meals,data.settings,{available,restricted}));}}>
      <label>Alimentos disponíveis<input value={available} placeholder="Separe os alimentos por vírgulas" onChange={event=>{setAvailable(event.target.value);setResult(null);}}/></label>
      <label>Alimentos a evitar<input value={restricted} placeholder="Separe os alimentos por vírgulas" onChange={event=>{setRestricted(event.target.value);setResult(null);}}/></label>
      <div><button className="primary" disabled={allPinned}>Calcular combinações</button></div>
    </form>
    {allPinned && <p>Os quatro horários já estão fixados.</p>}
    {result && !result.options.length && <p role="status">{result.conflict ?
      "Uma refeição fixada ou extra contém ingredientes incompatíveis com os filtros." :
      "A biblioteca não tem opções compatíveis para todos os horários livres."}</p>}
    {result?.options.map((option,index)=><article className="entry stack" key={option.key}>
      <strong>Combinação {index+1} · {fmt(option.totals.calories)} kcal</strong>
      <ul>{option.meals.map(meal=><li key={meal.id}>{meal.type} · {meal.name}</li>)}</ul>
      <details><summary>Diferenças em relação às metas</summary>{Object.entries(difference(option.totals,target)).map(([key,value])=>
        <p key={key}>{nutrients[key]} <strong>{value>0 && "+"}{fmt(value)} {unit(key)}</strong></p>)}</details>
      <div><button onClick={()=>onApply(option.meals)}>Aplicar combinação {index+1}</button></div>
    </article>)}
  </Sheet>;
}

function PlanActions({data,date,dates,commit,onClose}) {
  const [destination,setDestination] = useState("");
  const [confirm,setConfirm] = useState(null);
  function apply(label,targets,getPlans) {
    const perform = ()=>{if(commit(current=>putDays(current,targets,getPlans(current)),label))onClose();};
    if (targets.some(day=>customDay(data,day)!==undefined)) setConfirm(()=>perform);
    else perform();
  }
  const monday = destination ? weekDates(destination)[0] : "";
  return <Sheet title="Gerenciar planejamento" onClose={onClose}>
    {confirm ? <div className="stack">
      <p>Substituir o planejamento existente no destino?</p>
      <div className="actions"><button className="primary" onClick={confirm}>Confirmar substituição</button><button onClick={()=>setConfirm(null)}>Voltar</button></div>
    </div> : <>
      <div className="actions">
        <button onClick={()=>apply("Planejamento criado.",[date],()=>[[]])}>Novo planejamento</button>
        <button disabled={!plannedFor(data,date).length} onClick={()=>apply("Dia importado.",[date],current=>[importOriginalDay(current,date)])}>Importar dia original</button>
        <button disabled={!dates.some(day=>plannedFor(data,day).length)} onClick={()=>{
          const sourceDates = dates.filter(day=>plannedFor(data,day).length);
          apply("Semana importada.",sourceDates,current=>sourceDates.map(day=>importOriginalDay(current,day)));
        }}>Importar semana original</button>
        <button disabled={!customDay(data,date)?.length} onClick={()=>apply("Dia limpo.",[date],()=>[[]])}>Limpar dia</button>
        <button disabled={customDay(data,date)===undefined} onClick={()=>apply("Planejamento personalizado removido.",[date],()=>[undefined])}>Voltar ao cardápio original</button>
      </div>
      <label>Data de destino<input type="date" value={destination} onChange={event=>setDestination(event.target.value)}/></label>
      <div className="actions">
        <button disabled={!destination || destination===date || customDay(data,date)===undefined}
          onClick={()=>apply("Dia copiado.",[destination],current=>[customDay(current,date)])}>Copiar dia</button>
        <button disabled={!monday || monday===dates[0] || !dates.some(day=>customDay(data,day)!==undefined)}
          onClick={()=>apply("Semana duplicada.",weekDates(destination),current=>dates.map(day=>customDay(current,day)))}>Duplicar semana</button>
      </div>
    </>}
  </Sheet>;
}

function Templates({data,date,dates,mode,commit,onClose}) {
  const [selected,setSelected] = useState("");
  const [name,setName] = useState("");
  const [scope,setScope] = useState(mode);
  const [replace,setReplace] = useState(false);
  const [confirm,setConfirm] = useState("");
  const template = data.mealPlanTemplates.find(entry=>entry.id===selected);
  const targets = template?.mode==="week" ? dates : [date];
  const capture = scope==="week" ? dates : [date];
  const update = (transform,message)=>commit(current=>({...current,mealPlanTemplates:transform(current.mealPlanTemplates,current)}),message);
  function save(event) {
    event.preventDefault();
    if (!name.trim()) return;
    const saved = update((entries,current)=>{
      const existing = entries.find(entry=>entry.id===selected);
      const fields = !existing || replace ? {mode:scope,days:capture.map(day=>structuredClone(customDay(current,day) ?? null))} : {};
      return existing ? entries.map(entry=>entry.id===selected ? {...entry,name:name.trim(),...fields} : entry)
        : [...entries,{id:id(),name:name.trim(),createdAt:new Date().toISOString(),...fields}];
    },"Modelo salvo.");
    if (saved && !selected) setName("");
  }
  function select(value) {
    setSelected(value);
    setName(data.mealPlanTemplates.find(entry=>entry.id===value)?.name ?? "");
    setReplace(false);
    setConfirm("");
  }
  function apply() {
    if (commit(current=>{
      const latest = current.mealPlanTemplates.find(entry=>entry.id===selected);
      if (!latest) throw new Error("Este modelo foi excluído.");
      return putDays(current,targets,latest.days.map(day=>day ?? undefined));
    },"Modelo aplicado.")) onClose();
  }
  function remove() {
    if (update(entries=>entries.filter(entry=>entry.id!==selected),"Modelo excluído.")) select("");
  }
  return <Sheet title="Modelos de cardápio" onClose={onClose}>
    <label>Modelo<select aria-label="Modelo" value={selected} onChange={event=>select(event.target.value)}>
      <option value="">Novo modelo</option>
      {data.mealPlanTemplates.map(entry=><option key={entry.id} value={entry.id}>{entry.name}</option>)}
    </select></label>
    {template && <>
      <p className="muted">{template.mode==="week" ? "Semanal" : "Diário"} · Criado em {new Date(template.createdAt).toLocaleDateString("pt-BR")}</p>
      <details><summary>Refeições e totais do modelo</summary><Totals values={planTotals(template.days.flatMap(day=>day ?? []))}/>
        {template.days.map((day,index)=>day?.length ? <div className="entry" key={index}>
          {template.mode==="week" && <strong>{weekdays[index]}</strong>}
          {day.map(meal=><details key={meal.id}><summary>{meal.name}</summary><ItemTable items={mealItems(meal)}/></details>)}
        </div> : null)}
      </details>
      {confirm ? <div className="stack">
        <p>{confirm==="apply" ? "Substituir o planejamento existente no destino?" : "Excluir este modelo?"}</p>
        <div className="actions"><button className="primary" onClick={confirm==="apply" ? apply : remove}>Confirmar</button><button onClick={()=>setConfirm("")}>Cancelar</button></div>
      </div> : <div className="actions">
        <button onClick={()=>targets.some(day=>customDay(data,day)!==undefined) ? setConfirm("apply") : apply()}>Aplicar modelo</button>
        <button onClick={()=>update(entries=>{
          const source = entries.find(entry=>entry.id===selected);
          return source ? [...entries,{...structuredClone(source),id:id(),name:source.name+" (cópia)",createdAt:new Date().toISOString()}] : entries;
        },"Modelo duplicado.")}>Duplicar modelo</button>
        <button onClick={()=>setConfirm("remove")}>Excluir modelo</button>
      </div>}
    </>}
    <form className="stack" onSubmit={save}>
      <label>Nome do modelo<input required value={name} onChange={event=>setName(event.target.value)}/></label>
      {template && <label className="custom-check"><input type="checkbox" checked={replace} onChange={event=>setReplace(event.target.checked)}/> Atualizar refeições com o planejamento atual</label>}
      {(!template || replace) && <label>Período do modelo<select value={scope} onChange={event=>setScope(event.target.value)}>
        <option value="day">Dia selecionado</option><option value="week">Semana selecionada</option>
      </select></label>}
      <div><button className="primary" disabled={(!template || replace) && !capture.some(day=>customDay(data,day)?.length)}>Salvar modelo</button></div>
    </form>
  </Sheet>;
}

function CustomMenu({data,date,setDate,commit,focusedMeal}) {
  const [mode,setMode] = useState("day");
  const [panel,setPanel] = useState(focusedMeal?.startsWith("custom-") ? {kind:"edit",id:focusedMeal,date} : null);
  const [drop,setDrop] = useState(null);
  const library = useMemo(()=>mealLibrary(data),[data]);
  const meals = customDay(data,date) ?? empty;
  const dates = weekDates(date);
  const active = panel?.date===date ? panel : null;
  const selected = meals.find(meal=>meal.id===active?.id);
  function open(kind,fields={}) {setPanel({kind,date,...fields});}
  function close() {setPanel(null);}
  function save(transform,message) {
    return commit(current=>putDays(current,[date],[transform(customDay(current,date) ?? empty)]),message);
  }
  function choose(meal) {
    const entry = snapshot(meal);
    if (save(current=>[...current.filter(value=>value.id!==entry.id),entry],"Refeição planejada.")) close();
  }
  function favorite(meal) {
    commit(current=>({...current,mealFavorites:{...current.mealFavorites,[meal.id]:!meal.favorite}}));
  }
  function dragProps(category) {
    return {
      "data-drop":drop===category,
      onDragOver:event=>{
        if (!event.dataTransfer.types.includes(dragType)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect="copy";
        setDrop(category);
      },
      onDragLeave:event=>{if(!event.currentTarget.contains(event.relatedTarget))setDrop(null);},
      onDrop:event=>{
        event.preventDefault();
        setDrop(null);
        const meal = library.find(entry=>entry.id===event.dataTransfer.getData(dragType));
        if (meal?.category===category) choose(meal);
      },
    };
  }
  return <div className="stack custom-menu">
    <div className="split">
      <div className="actions" role="group" aria-label="Visualização do planejamento">
        <button aria-pressed={mode==="day"} onClick={()=>setMode("day")}>Diário</button>
        <button aria-pressed={mode==="week"} onClick={()=>setMode("week")}>Semanal</button>
      </div>
      <div className="actions">
        <button onClick={()=>open("actions")}>Gerenciar planejamento</button>
        <button onClick={()=>open("templates")}>Modelos</button>
      </div>
    </div>
    {mode==="week" && <Week {...{data,dates,date,setDate}}/>}
    <PlanSummary meals={meals} settings={data.settings}/>
    <div className="custom-board">
      <div className="custom-slots">{slots.map(type=>{
        const meal = meals.find(entry=>entry.main && entry.type===type);
        return <section className="panel custom-slot" key={type} aria-label={type} {...dragProps(type)}>
          <h3>{type}</h3>
          {meal ? <button className="row-link" onClick={()=>open("edit",{id:meal.id})}>
            <strong>{meal.name}</strong><small>{fmt(planTotals([meal]).calories)} kcal{meal.pinned && " · Fixada"}</small>
          </button> : <small className="muted">Sem refeição planejada</small>}
          <button aria-label={(meal ? "Substituir " : "Selecionar ") + type} onClick={()=>open("library",{category:type})}>{meal ? "Substituir" : "Selecionar"}</button>
        </section>;
      })}</div>
      <section className="panel stack" aria-label={extras} {...dragProps(extras)}>
        <div className="split"><h3>{extras}</h3><button onClick={()=>open("library",{category:extras})}>Adicionar extra</button></div>
        {meals.filter(meal=>!meal.main).map(meal=><button key={meal.id} className="row-link" onClick={()=>open("edit",{id:meal.id})}>
          <strong>{meal.name}</strong><small>{fmt(planTotals([meal]).calories)} kcal</small>
        </button>)}
      </section>
    </div>
    <div className="actions"><button className="primary" onClick={()=>open("suggest")}>Sugerir meu cardápio</button>
      <button className="custom-mobile-library" onClick={()=>open("library")}>Biblioteca de refeições</button>
    </div>
    <details className="panel custom-desktop-library"><summary>Biblioteca de refeições</summary>
      <Library library={library} onChoose={choose} onFavorite={favorite} draggable/>
    </details>
    {active?.kind==="library" && <Sheet title={active.category ?? "Biblioteca de refeições"} onClose={close}>
      <Library library={library} category={active.category} onChoose={choose} onFavorite={favorite}/>
    </Sheet>}
    {active?.kind==="edit" && selected && <EditMeal key={selected.id} meal={selected} foods={data.foods} onClose={close}
      onChange={meal=>save(current=>current.map(entry=>entry.id===meal.id ? meal : entry),"Refeição atualizada.")}
      onRemove={()=>{if(save(current=>current.filter(meal=>meal.id!==selected.id),"Refeição removida."))close();}}/>}
    {active?.kind==="actions" && <PlanActions {...{data,date,dates,commit}} onClose={close}/>}
    {active?.kind==="templates" && <Templates {...{data,date,dates,mode,commit}} onClose={close}/>}
    {active?.kind==="suggest" && <Suggestions {...{data,meals,library}} onClose={close} onApply={options=>{
      if(save(current=>[...current.filter(meal=>!meal.main || meal.pinned),...options.map(meal=>snapshot(meal))],"Combinação aplicada."))close();
    }}/>}
  </div>;
}
