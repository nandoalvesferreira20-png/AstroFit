
import {useState} from "react";
import {activePlan, categories, daily, difference, fmt, foodItem, goals, id, kinds, matchesPlannedLog, nutrients, per100, plannedFor, plannedLog, resize, shift, suggestions, sum, time, unit, validFood, weekday, weekdays} from "../services/nutrition";
import {Totals} from "./Tracking";
import Sheet from "./Sheet";
import MealCard from "./MealCard";
import {registerConsumption} from "./logActions";

const search = (name, query) => {
  const normalize = value => value.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
  return normalize(name).includes(normalize(query.trim()));
};
const usable = data => data.foods.filter(food => !food.archived && validFood(food));
const mealKinds = kinds.slice(0,4);
const metricLabels={calories:"kcal",carbs:"Carb.",protein:"Prot.",fat:"Gord."};
function FoodForm({editing,commit,onClose}) {
  return <Sheet onClose={onClose} title={editing.id ? "Editar alimento" : "Novo alimento"}>
    <form className="form-grid" onSubmit={event=>{
      event.preventDefault();
      const fields=Object.fromEntries(new FormData(event.currentTarget));
      const food={...editing,...fields,id:editing.id ?? id(),createdAt:editing.createdAt ?? new Date().toISOString(),quantity:Number(fields.quantity)};
      for (const key of Object.keys(nutrients)) food[key]=Number(fields[key]);
      if (commit(current=>{
        if (!validFood(food)) throw new Error("Verifique os dados e unidades das porções existentes.");
        return {...current,foods:editing.id ? current.foods.map(entry=>entry.id===food.id ? food : entry) : [...current.foods,food]};
      })) onClose();
    }}>
      <label>Nome<input name="name" required defaultValue={editing.name}/></label>
      <label>Categoria<select name="category" defaultValue={editing.category ?? "Outros"}>{categories.map(value=><option key={value}>{value}</option>)}</select></label>
      <label>Unidade<select name="unit" defaultValue={editing.unit}>{["g","ml","un","porção"].map(value=><option key={value}>{value}</option>)}</select></label>
      <label>Quantidade de referência<input name="quantity" type="number" min="0.01" step="any" required defaultValue={editing.quantity ?? 100}/></label>
      {Object.entries(nutrients).map(([key,label])=><label key={key}>{label} ({unit(key)})<input name={key} type="number" required min="0" step="any" defaultValue={editing[key]}/></label>)}
      <details className="wide"><summary>Dados opcionais</summary><div className="form-grid">{Object.entries({brand:"Marca",description:"Descrição",measure:"Medida caseira",source:"Fonte nutricional"}).map(([key,label])=><label key={key}>{label}<input name={key} defaultValue={editing[key] ?? (key==="source" ? "Cadastro manual" : "")}/></label>)}</div></details>
      <div className="wide"><button className="primary">Salvar alimento</button></div>
    </form>
  </Sheet>;
}
export function Foods({data,commit,openQuick}) {
  const [query,setQuery]=useState("");
  const [category,setCategory]=useState("");
  const [sort,setSort]=useState("name");
  const [editing,setEditing]=useState(null);
  const [selected,setSelected]=useState(null);
  const [archived,setArchived]=useState(false);
  const [favorites,setFavorites]=useState(false);
  const food=data.foods.find(entry=>entry.id===selected);
  const list=data.foods.filter(food=>!!food.archived===archived && (!favorites || food.favorite) && search(food.name,query) && (!category || (food.category ?? "Outros")===category))
    .sort((a,b)=>sort==="name" ? a.name.localeCompare(b.name,"pt-BR") : Number(b[sort])-Number(a[sort]));
  function update(food,values) {
    return commit(current=>({...current,foods:current.foods.map(entry=>entry.id===food.id ? {...entry,...values} : entry)}));
  }
  return <div className="stack">
    <section className="panel">
      <div className="actions">
        <label>Pesquisar<input type="search" value={query} onChange={event=>setQuery(event.target.value)}/></label>
        <label>Categoria<select aria-label="Categoria" value={category} onChange={event=>setCategory(event.target.value)}><option value="">Todas</option>{categories.map(value=><option key={value}>{value}</option>)}</select></label>
      </div>
      <div className="split"><details><summary>Mais filtros</summary><div className="actions">
        <label>Ordenar por<select value={sort} onChange={event=>setSort(event.target.value)}><option value="name">Nome</option><option value="calories">Calorias por porção</option><option value="protein">Proteínas por porção</option></select></label>
        <label className="check"><input type="checkbox" checked={favorites} onChange={event=>setFavorites(event.target.checked)}/>Favoritos</label>
        <label className="check"><input type="checkbox" checked={archived} onChange={event=>setArchived(event.target.checked)}/>Arquivados</label>
      </div></details><button onClick={()=>setEditing({})}>Cadastrar alimento</button></div>
    </section>
    <section className="panel compact-list" aria-label="Alimentos">
      {!list.length && <p className="muted">Nenhum alimento encontrado.</p>}
      {list.map(item=><article className="compact-row" key={item.id}>
        <button className="row-link" onClick={()=>setSelected(item.id)}><strong>{item.name}</strong><small>{fmt(item.quantity)} {item.unit} · {fmt(item.calories)} kcal</small></button>
        {!item.archived && validFood(item) && <button aria-label={"Adicionar "+item.name} onClick={()=>openQuick(item)}>Adicionar</button>}
      </article>)}
    </section>
    {food && !editing && <Sheet title={food.name} onClose={()=>setSelected(null)}>
      <p className="muted">{food.category ?? "Outros"} {food.brand && "· " + food.brand}</p>{food.description && <p>{food.description}</p>}
      <p>{fmt(food.quantity)} {food.unit} {food.measure && "· " + food.measure}</p><Totals values={sum([food])}/>
      <details><summary>Porções e fonte</summary>{["g","ml"].includes(food.unit) && validFood(food) && <><p>Valor proporcional por 100 {food.unit}</p><Totals values={per100(food)}/></>}
        {(food.portions ?? []).map((portion,index)=><div className="entry" key={index}>{fmt(portion.quantity)} {portion.unit} · {portion.measure || "Sem medida caseira"}<Totals values={portion}/></div>)}<p>{food.source ?? "Cadastro anterior"}</p></details>
      <div className="actions">
        {!food.archived && validFood(food) && <button className="primary" onClick={()=>{setSelected(null);openQuick(food);}}>Adicionar</button>}
        <button aria-pressed={!!food.favorite} onClick={()=>update(food,{favorite:!food.favorite})}>{food.favorite ? "Remover favorito" : "Favoritar alimento"}</button>
        <button onClick={()=>setEditing(food)}>Editar</button><button onClick={()=>update(food,{archived:!food.archived})}>{food.archived ? "Reativar" : "Arquivar"}</button>
      </div>
    </Sheet>}
    {editing && <FoodForm {...{editing,commit}} onClose={()=>setEditing(null)}/>}
  </div>;
}
export function QuickFood({data,date,commit,initialFood,onClose,onBuild}) {
  const [query,setQuery]=useState("");
  const [foodId,setFoodId]=useState(initialFood?.id ?? "");
  const [type,setType]=useState("Lanche extra");
  const [requestId]=useState(id);
  const foods=usable(data);
  const food=foods.find(entry=>entry.id===foodId);
  return <Sheet title="Adicionar consumo" onClose={onClose}>
    <form className="stack" onSubmit={event=>{
      event.preventDefault();
      if(!food)return;
      const item=foodItem(food,new FormData(event.currentTarget).get("quantity"));
      if(registerConsumption(commit,{id:requestId,date,time:time(),type,name:food.name,items:[item],origin:"Personalizada",createdAt:new Date().toISOString()},"Consumo registrado."))onClose();
    }}>
      {!food && <><label>Buscar alimento<input type="search" value={query} onChange={event=>setQuery(event.target.value)}/></label>
        <div className="quick-results" aria-label="Resultados da busca">{foods.filter(entry=>search(entry.name,query)).slice(0,12).map(entry=><button type="button" className="row-link" key={entry.id} onClick={()=>setFoodId(entry.id)}><strong>{entry.name}</strong><small>{fmt(entry.quantity)} {entry.unit} · {fmt(entry.calories)} kcal</small></button>)}
          {!foods.some(entry=>search(entry.name,query)) && <p className="muted">Nenhum alimento encontrado.</p>}
        </div></>}
      {food && <><div className="split"><strong>{food.name}</strong><button type="button" onClick={()=>setFoodId("")}>Trocar</button></div><div className="form-grid">
        <label>Quantidade ({food.unit})<input key={food.id} name="quantity" type="number" min="0.01" step="any" required defaultValue={food.quantity}/></label>
        <label>Refeição<select aria-label="Refeição" value={type} onChange={event=>setType(event.target.value)}>{kinds.map(kind=><option key={kind}>{kind}</option>)}</select></label>
      </div></>}
      <div className="actions">{food && <button className="primary">Registrar consumo</button>}
        <button type="button" onClick={event=>{
          const quantity=new FormData(event.currentTarget.form).get("quantity");
          onBuild(food ? foodItem(food,Number(quantity)>0 ? quantity : food.quantity) : null,type);
        }}>Montar refeição</button></div>
    </form>
  </Sheet>;
}
function changedQuantity(item,value,foods) {
  if (Number(value)===item.quantity) return item;
  const food=foods?.find(entry=>entry.id===item.foodId && entry.unit===item.unit);
  const exact=food?.portions?.find(portion=>Number(portion.quantity)===Number(value));
  return food ? {...foodItem(food,value,exact),name:item.name} : resize(item,value);
}
export function ItemTable({items,onChange,foods,editMeasures = false}) {
  function setAmount(index,value) {onChange(items.map((item,i)=>i===index ? changedQuantity(item,value,foods) : item));}
  return <div className="table-wrap"><table className="ingredients-table"><thead><tr><th>Alimento</th><th>Quantidade</th><th>Medida caseira</th>{Object.entries(nutrients).map(([key,label]) => <th key={key}>{label} ({unit(key)})</th>)}{onChange && <th>Ações</th>}</tr></thead>
    <tbody>{items.map((item,index) => <tr key={item.foodId + ":" + index}><td>{item.name}</td><td>{onChange ? <input type="number" aria-label={"Quantidade de " + item.name} min="0.01" step="any" defaultValue={item.quantity} onChange={event => {if (event.target.validity.valid && Number(event.target.value) > 0) setAmount(index,event.target.value);}} onBlur={event => {if (!event.target.validity.valid || !Number(event.target.value)) event.target.value = item.quantity;}} onKeyDown={event => {if (event.key === "Enter") event.currentTarget.blur();}}/> : item.originalQuantity ?? fmt(item.quantity) + " " + item.unit}{onChange && " " + item.unit}</td>
      <td>{editMeasures ? <input aria-label={"Medida caseira de " + item.name} value={item.measure ?? ""} onChange={event => onChange(items.map((entry,i) => i === index ? {...entry,measure:event.target.value} : entry))}/> : item.measure || "—"}</td>{Object.keys(nutrients).map(key => <td key={key} data-label={metricLabels[key]}>{fmt(item[key])}{key!=="calories" && " g"}</td>)}{onChange && <td><button type="button" onClick={() => onChange(items.filter((_,i) => i !== index))}>Remover</button></td>}</tr>)}</tbody></table></div>;
}
export function FoodPicker({foods,onAdd,compact=false}) {
  const [query,setQuery] = useState("");
  const [foodId,setFoodId] = useState("");
  const [portionIndex,setPortionIndex] = useState("");
  const food = foods.find(entry => entry.id === foodId);
  const portion = food?.portions?.[portionIndex];
  return <form className="actions" onSubmit={event => {event.preventDefault();if (food) {onAdd(foodItem(food,new FormData(event.currentTarget).get("quantity"),portion)); if (compact) {setFoodId("");setPortionIndex("");setQuery("");}}}}>
    <label>Buscar alimento<input type="search" value={query} onChange={event => {setQuery(event.target.value);setFoodId("");setPortionIndex("");}}/></label>
    {compact ? (!food && query.trim() && <div className="quick-results wide">{foods.filter(entry=>search(entry.name,query)).slice(0,8).map(entry=><button type="button" className="row-link" key={entry.id} onClick={()=>{setFoodId(entry.id);setPortionIndex("");}}>{entry.name}</button>)}
      {!foods.some(entry=>search(entry.name,query)) && <p className="muted">Nenhum alimento encontrado.</p>}</div>) : <label>Alimento<select required value={foodId} onChange={event => {setFoodId(event.target.value);setPortionIndex("");}}><option value="">Selecione</option>{foods.filter(entry => search(entry.name,query)).map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select></label>}
    {food && <>{compact && <strong className="wide">{food.name}</strong>}<label>Porção<select value={portionIndex} onChange={event => setPortionIndex(event.target.value)}><option value="">{food.measure || "Referência"} · {food.quantity} {food.unit}</option>{(food.portions ?? []).map((entry,index) => <option key={index} value={index}>{entry.measure || "Porção"} · {entry.quantity} {entry.unit}</option>)}</select></label>
    <label>Quantidade ({food.unit})<input name="quantity" required type="number" min="0.01" step="any" defaultValue={portion?.quantity ?? food.quantity} key={foodId+":"+portionIndex}/></label></>}
    {(!compact || food) && <button disabled={!food}>Adicionar ao prato</button>}
  </form>;
}
function MealDetails({meal,data,date,commit,build,onClose}) {
  const [otherDate,setOtherDate]=useState(date);
  const [replacement,setReplacement]=useState("");
  const saved=data.savedMeals.some(entry=>entry.sourceMealId===meal.id);
  const log=data.logs.find(entry=>matchesPlannedLog(data,entry,date,meal.type,meal.id));
  const options=plannedFor(data,otherDate);
  const destination=options.find(entry=>entry.id===replacement);
  const original=meal.original ?? sum(meal.items);
  function register(record) {if(registerConsumption(commit,record))onClose();}
  return <Sheet title={meal.name} onClose={onClose}>
    <p className="muted">{meal.type} · {date.split("-").reverse().join("/")}</p>
    <Totals values={original}/>
    <div className="actions">
      {log ? <button className="primary" onClick={()=>build({log,items:log.items,type:log.type})}>Editar registro</button> :
      <><button className="primary" onClick={()=>register(plannedLog(meal,date))}>Registrar</button>
        <button onClick={()=>build({meal,destination:meal,date,items:meal.items,type:meal.type})}>Ajustar e registrar</button>
        <button onClick={()=>build({destination:meal,date,type:meal.type,items:[]})}>Substituir</button></>}
    </div>
    <h3>Ingredientes e fechamento nutricional</h3><ItemTable items={meal.items}/>
    <details><summary>Conferir totais e fonte</summary>
      {meal.original && <><h3>Total pelos ingredientes</h3><Totals values={sum(meal.items)}/>{meal.delta && Object.values(meal.delta).some(value=>Math.abs(value)>0.000001) && <><p>Diferença entre o total original e os ingredientes</p><Totals values={meal.delta}/></>}</>}
      <p className="muted">{meal.source}</p>
    </details>
    <details><summary>Usar em outra data</summary><form className="actions" onSubmit={event=>{
      event.preventDefault();
      if(otherDate===date)return;
      const record=destination ? plannedLog(meal,otherDate,destination) : {...plannedLog(meal,otherDate),planMealId:null,sourceMealId:meal.id,origin:"Cardápio de outro dia"};
      register(record);
    }}>
      <label>Data de consumo<input type="date" required value={otherDate} onChange={event=>{setOtherDate(event.target.value || date);setReplacement("");}}/></label>
      {!!options.length && <label>Refeição a substituir<select aria-label="Refeição a substituir" value={replacement} onChange={event=>setReplacement(event.target.value)}><option value="">Nenhuma</option>{options.map(entry=><option key={entry.id} value={entry.id}>{entry.type}</option>)}</select></label>}
      <button disabled={otherDate===date}>Registrar na outra data</button>
      <button type="button" disabled={otherDate===date} onClick={()=>build({meal,destination,date:otherDate,items:meal.items,type:destination?.type ?? meal.type})}>Ajustar antes de registrar</button>
    </form></details>
    <div><button aria-pressed={saved} onClick={()=>commit(current=>({...current,savedMeals:saved ? current.savedMeals.filter(entry=>entry.sourceMealId!==meal.id) : [...current.savedMeals,{id:id(),name:meal.name,type:meal.type,items:meal.items,sourceMealId:meal.id}]}))}>{saved ? "Remover favorito" : "Favoritar"}</button></div>
  </Sheet>;
}
export function Menu({data,date,setDate,commit,build,focusedMeal}) {
  const [details,setDetails]=useState(focusedMeal);
  const selected=weekday(date);
  const plan=activePlan(data);
  const meals=plannedFor(data,date);
  const active=meals.find(meal=>meal.id===details);
  const totals=plan?.dayTotals?.[selected];
  const slots=[...mealKinds.map(type=>[type,meals.find(meal=>meal.type===type)]),
    ...meals.filter(meal=>!mealKinds.includes(meal.type) || meals.find(entry=>entry.type===meal.type)!==meal).map(meal=>[meal.type,meal])];
  return <div className="stack">
    <section className="panel">
      <div className="weekday-control" aria-label="Dia do cardápio">{weekdays.map((label,index)=><button key={label} aria-label={label} aria-pressed={selected===index} className={selected===index ? "primary" : ""} onClick={()=>{setDetails(null);setDate(shift(date,index-selected));}}>{label.slice(0,3)}</button>)}</div>
      <div className="split"><strong>{plan?.name ?? "Planejamento semanal"}</strong><button onClick={()=>build()}>Montar refeição</button></div>
      {totals && <details><summary>Fechamento do dia</summary><Totals values={totals.original}/>{totals.computed && <><p>Soma dos ingredientes</p><Totals values={totals.computed}/><p>Diferença em relação ao total original</p><Totals values={totals.delta}/>{totals.declaredMeals && <><p>Soma dos totais declarados das refeições</p><Totals values={totals.declaredMeals}/></>}</>}</details>}
    </section>
    <div className="dashboard-grid">{slots.map(([type,meal])=>{
      const log=data.logs.find(entry=>meal && (matchesPlannedLog(data,entry,date,type,meal.id) ||
        (entry.date===date && entry.sourceMealId===meal.id && entry.type===type)));
      return <MealCard key={meal?.id ?? type} {...{type,meal,log}} onDetails={()=>setDetails(meal.id)} onRegister={()=>registerConsumption(commit,plannedLog(meal,date))}/>;
    })}</div>
    {active && <MealDetails key={active.id} meal={active} {...{data,date,commit,build}} onClose={()=>setDetails(null)}/>}
  </div>;
}
export function Guidelines({data}) {
  return <section className="panel">{data.guidelines.length ? data.guidelines.map((entry,index)=><details key={index}><summary>{entry.category}</summary><p className="original-text">{entry.text}</p></details>) : <p className="muted">Aguardando importação das orientações originais.</p>}</section>;
}

function Comparison({original, total, accumulated, targets}) {
  const rows = [["Planejado",original],["Personalizada",total],["Diferença",original && difference(total,original)],["Meta diária",targets],["Consumo acumulado",accumulated],["Projeção após registro",sum([accumulated,total])]];
  return <div className="table-wrap"><table className="comparison-table"><thead><tr><th>Comparação</th>{Object.entries(nutrients).map(([key,label]) => <th key={key}>{label} ({unit(key)})</th>)}</tr></thead><tbody>{rows.map(([label,row]) => <tr key={label}><th>{label}</th>{Object.keys(nutrients).map(key => <td key={key} data-label={metricLabels[key]}>{row ? fmt(row[key])+(key!=="calories" ? " g" : "") : "—"}</td>)}</tr>)}</tbody></table></div>;
}
function Assistant({foods,target,apply}) {
  const [results,setResults] = useState(null);
  return <div className="stack"><p className="muted">Sugestões matemáticas usando as porções cadastradas.</p>
    <form onSubmit={event => {event.preventDefault();const form=new FormData(event.currentTarget); const excluded=form.getAll("excluded"), required=form.getAll("required"), available=form.getAll("available"); const eligible=foods.filter(food => available.includes(food.id) && !excluded.includes(food.id));
      setResults(suggestions(eligible,required,{...target,calories:Number(form.get("calories")),protein:Number(form.get("protein"))}));}}>
      <div className="form-grid">{[["available","Disponíveis"],["required","Obrigatórios"],["excluded","Excluir"]].map(([key,label]) => <label key={key}>{label}<select name={key} multiple size="5">{foods.map(food => <option key={food.id} value={food.id}>{food.name}</option>)}</select></label>)}</div>
      <div className="actions"><label>Meta aproximada (kcal)<input key={target.calories} name="calories" type="number" min="0" step="any" required defaultValue={Math.max(0,target.calories)}/></label>
        <label>Meta de proteínas (g)<input key={target.protein} name="protein" type="number" min="0" step="any" required defaultValue={Math.max(0,target.protein)}/></label><button>Gerar alternativas</button></div>
    </form>
    {results && (results.length ? results.map((items,index) => <div key={index} className="entry"><p>{items.map(item => item.name + " · " + fmt(item.quantity) + " " + item.unit).join(" / ")}</p><Totals values={sum(items)}/><button onClick={() => apply(items)}>Usar combinação</button></div>) : <p>Selecione alimentos disponíveis e revise os itens obrigatórios e excluídos.</p>)}
  </div>;
}
export function Builder({data,date,setDate,draft,commit,navigate}) {
  const [items,setItems]=useState(draft?.items ?? []);
  const [type,setType]=useState(draft?.type ?? mealKinds[0]);
  const [requestId]=useState(id);
  const [itemsVersion,setItemsVersion]=useState(0);
  const [assistant,setAssistant]=useState(false);
  const [name,setName]=useState(draft?.log?.name ?? draft?.meal?.name ?? "");
  const foods=usable(data);
  const existing=draft?.log;
  const logDate=existing?.date ?? draft?.date ?? date;
  const original=draft?.destination ?? plannedFor(data,logDate).find(entry=>entry.type===type);
  const target=existing?.planned ?? (original ? original.original ?? sum(original.items) : undefined);
  const accumulated=sum(daily(data,logDate).logs.filter(log=>log.id!==existing?.id).flatMap(log=>log.items));
  const intent=draft?.destination ? draft.meal?.id===draft.destination.id ? "Alterada" : "Substituída" : "Personalizada";
  const totals=sum(items);
  const locked=!!draft?.destination || !!existing?.planMealId;
  function replaceItems(value) {setItems(value);setItemsVersion(version=>version+1);}
  function save(event) {
    event.preventDefault();
    const fields=new FormData(event.currentTarget);
    const record={...existing,id:existing?.id ?? requestId,date:logDate,time:fields.get("time") || time(),name:name.trim(),type,items,unresolved:false,
      origin:existing ? existing.origin==="Cardápio" ? "Alterada" : existing.origin : intent,
      planMealId:existing?.planMealId ?? draft?.destination?.id ?? null,
      sourceMealId:existing?.sourceMealId ?? (!draft?.destination && draft?.meal ? draft.meal.id : null),
      planned:existing?.planned ?? target,notes:fields.get("notes"),createdAt:existing?.createdAt ?? new Date().toISOString()};
    const saved=existing ? commit(current=>({...current,logs:current.logs.map(entry=>entry.id===existing.id ? record : entry)}),"Consumo salvo.") :
      registerConsumption(commit,record,"Consumo registrado.");
    if(saved){setDate(logDate);navigate("journal");}
  }
  function saveFavorite() {
    commit(current=>{
      const title=name.trim() || type;
      const same=current.savedMeals.some(entry=>entry.name===title && entry.type===type && JSON.stringify(entry.items)===JSON.stringify(items));
      return same ? current : {...current,savedMeals:[...current.savedMeals,{id:id(),name:title,type,items}]};
    },"Combinação favorita salva.");
  }
  return <div className="stack builder-page">
    <section className="panel"><div className="split"><h2>Alimentos</h2><button onClick={()=>setAssistant(true)}>Assistente de combinações</button></div>
      <FoodPicker foods={foods} compact onAdd={item=>setItems(current=>[...current,item])}/>
      {!foods.length && <button onClick={()=>navigate("foods")}>Cadastrar alimentos</button>}
    </section>
    <section className="panel"><h2>{existing ? "Editar registro" : "Alimentos adicionados"}</h2>
      {items.length ? <div key={itemsVersion} className="compact-list">{items.map((item,index)=><div className="builder-item" key={item.foodId+":"+index}>
        <div><strong>{item.name}</strong><p className="muted">{fmt(item.calories)} kcal</p></div>
        <label>{item.unit}<input type="number" aria-label={"Quantidade de "+item.name} min="0.01" step="any" defaultValue={item.quantity}
          onChange={event=>{const {validity,value}=event.target;if(validity.valid && Number(value)>0)setItems(current=>current.map((row,i)=>i===index ? changedQuantity(row,value,existing ? undefined : foods) : row));}}
          onBlur={event=>{if(!event.target.validity.valid || !Number(event.target.value))event.target.value=item.quantity;}}/></label>
        <button type="button" onClick={()=>replaceItems(items.filter((_,i)=>i!==index))}>Remover</button>
      </div>)}</div> : <p className="muted">Nenhum alimento adicionado.</p>}
    </section>
    <section className="panel"><h2>Resumo nutricional</h2><Totals values={totals}/>
      <details><summary>Comparar com o cardápio e as metas</summary><Comparison original={target} total={totals} accumulated={accumulated} targets={goals(data.settings)}/></details>
      <form className="stack" onSubmit={save}>
        <label>Tipo de refeição<select aria-label="Tipo de refeição" value={type} disabled={locked} onChange={event=>setType(event.target.value)}>{[...new Set([...kinds,type])].map(value=><option key={value}>{value}</option>)}</select></label>
        <details><summary>Mais opções do registro</summary>
          <div className="form-grid">
            <label>Nome da refeição<input value={name} onChange={event=>setName(event.target.value)}/></label>
            <label>Horário<input name="time" type="time" defaultValue={existing?.time || time()}/></label>
            <label>Observações<input name="notes" defaultValue={existing?.notes}/></label>
            {!!data.savedMeals.length && <label>Usar combinação favorita<select value="" onChange={event=>{const saved=data.savedMeals.find(entry=>entry.id===event.target.value);if(saved){replaceItems(saved.items);setName(saved.name);if(!locked)setType(saved.type);}}}><option value="">Selecione</option>{data.savedMeals.map(entry=><option key={entry.id} value={entry.id}>{entry.name}</option>)}</select></label>}
          </div><button type="button" disabled={!items.length} onClick={saveFavorite}>Salvar como favorita</button>
        </details>
        <div className="builder-submit"><strong>{fmt(totals.calories)} kcal</strong><button className="primary" disabled={!items.length}>{existing ? "Salvar registro" : "Registrar consumo"}</button></div>
      </form>
    </section>
    {assistant && <Sheet title="Assistente de combinações" onClose={()=>setAssistant(false)}>
      <Assistant foods={foods} target={target ?? Object.fromEntries(Object.entries(difference(goals(data.settings),accumulated)).map(([key,value])=>[key,Math.max(0,value)/4]))}
        apply={items=>{replaceItems(items);setAssistant(false);}}/>
    </Sheet>}
  </div>;
}

