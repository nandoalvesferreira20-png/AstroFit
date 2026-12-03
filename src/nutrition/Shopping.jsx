
import { useState } from "react";
import { fmt, id, today, weekdays } from "../services/nutrition";
import { budget, buyAmount, createBatch, createList, currency, dateLabel, estimate, grouped, newListItem, planningMeals, selectionPeriod, shoppingCsv, shoppingText } from "../services/shopping";
import { priceBases, shoppingCategories, shoppingUnits } from "../services/shoppingStorage";
import { Totals } from "./Tracking";
import Sheet from "./Sheet";
import { RulesPanel, StockPanel } from "./ShoppingSetup";
import "./shopping.css";

const modes = {today:"Dia atual",tomorrow:"Próximo dia",days:"Dias da semana",week:"Semana completa",custom:"Período personalizado"};
const tabs = {lists:"Compras",batches:"Marmitas",stock:"Tenho em casa",rules:"Rendimentos e receitas"};
const numericInput = {type:"number",min:"0",step:"any",inputMode:"decimal"};
const options = values => values.map(value=><option key={value}>{value}</option>);
const countValue = value => Number.isInteger(Number(value)) && Number(value)>=1 && Number(value)<=99;
const optionalNumber = (form,key) => {
  const raw = form.get(key);
  if (raw == null || raw === "") return null;
  const value=Number(raw);
  if (!Number.isFinite(value) || value<0) throw new Error("Informe um valor numérico válido.");
  return value;
};
function updateShopping(commit,field,transform,message) {
  return commit(current=>({...current,shopping:{...current.shopping,[field]:transform(current.shopping[field],current)}}),message);
}
function changeEntry(commit,field,entryId,transform,message) {
  return updateShopping(commit,field,entries=>entries.map(item=>item.id===entryId ? transform(item) : item),message);
}
function PlanSelection({data,modeType,onCreate}) {
  const anchor=today();
  const [mode,setMode]=useState("week");
  const [start,setStart]=useState(anchor);
  const [end,setEnd]=useState(anchor);
  const [days,setDays]=useState([0,1,2,3,4,5,6]);
  const [settings,setSettings]=useState({});
  const [source,setSource]=useState("original");
  let period,error;
  try {period=selectionPeriod({mode,anchor,start,end,days});} catch(problem) {error=problem.message;}
  const batches=modeType==="batches";
  const choices=period ? planningMeals(data,period,batches,source) : [];
  const chosen=choices.filter(choice=>settings[choice.key]?.included!==false);
  const ready=chosen.length>0 && chosen.every(choice=>countValue(settings[choice.key]?.count ?? 1));
  function change(key,values) {setSettings(current=>({...current,[key]:{...current[key],...values}}));}
  return <details className="panel"><summary>{batches ? "Planejar marmitas" : "Gerar lista pelo cardápio"}</summary>
    <form className="stack" onSubmit={event=>{
      event.preventDefault();
      const name=new FormData(event.currentTarget).get("name").trim();
      if(ready && name) onCreate(name,{...period,source},chosen.map(choice=>({...choice,count:Number(settings[choice.key]?.count ?? 1)})));
    }}>
      <div className="form-grid">
        <label>Origem do planejamento<select aria-label="Origem do planejamento" value={source} onChange={event=>{setSource(event.target.value);setSettings({});}}>
          <option value="original">Cardápio original</option><option value="custom">Cardápio personalizado</option>
        </select></label>
        <label>Período<select aria-label="Período" value={mode} onChange={event=>setMode(event.target.value)}>{Object.entries(modes).map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></label>
        {mode==="custom" && <><label>De<input type="date" value={start} onChange={event=>setStart(event.target.value)}/></label><label>Até<input type="date" min={start} value={end} onChange={event=>setEnd(event.target.value)}/></label></>}
        <label>Nome {batches ? "do preparo" : "da lista"}<input name="name" required defaultValue={batches ? "Marmitas da semana" : "Compras da semana"}/></label>
      </div>
      {mode==="days" && <fieldset className="shopping-days"><legend>Dias da semana</legend>{weekdays.map((day,index)=><label key={day} className="shopping-check">
        <input type="checkbox" checked={days.includes(index)} onChange={event=>setDays(current=>event.target.checked ? [...current,index] : current.filter(value=>value!==index))}/>{day}
      </label>)}</fieldset>}
      {error && <p role="alert">{error}</p>}
      {period && choices.length===0 && <p className="muted">O cardápio ativo não tem refeições elegíveis no período.</p>}
      {choices.length>0 && <div>
        <div className="split"><strong>Refeições de {period.label}</strong><div className="actions">
          <button type="button" onClick={()=>setSettings(current=>({...current,...Object.fromEntries(choices.map(({key})=>[key,{...current[key],included:true}]))}))}>Selecionar todas</button>
          <button type="button" onClick={()=>setSettings(current=>({...current,...Object.fromEntries(choices.map(({key})=>[key,{...current[key],included:false}]))}))}>Desmarcar todas</button>
        </div></div>
        <div className="meal-selection">{choices.map(({date,meal,key})=><div key={key} className="split entry">
          <label className="shopping-check"><input type="checkbox" checked={settings[key]?.included!==false} onChange={event=>change(key,{included:event.target.checked})}/>
            <span><strong>{meal.type} · {dateLabel(date)}</strong><br/>{meal.name}</span></label>
          <label>Vezes<input aria-label={"Vezes de "+meal.name+" em "+dateLabel(date)} type="number" min="1" max="99" value={settings[key]?.count ?? 1}
            disabled={settings[key]?.included===false} onChange={event=>change(key,{count:event.target.value})}/></label>
        </div>)}</div>
      </div>}
      <div><button className="primary" disabled={!ready}>{batches ? "Salvar planejamento" : "Gerar lista"}</button></div>
    </form>
  </details>;
}
function DownloadActions({list}) {
  const [message,setMessage]=useState("");
  const content=shoppingText(list);
  async function copy() {
    try {await navigator.clipboard.writeText(content);setMessage("Lista copiada.");}
    catch {setMessage("A cópia automática está indisponível. Selecione o texto da lista abaixo.");}
  }
  async function share() {
    try {await navigator.share({title:list.name,text:content});}
    catch(error) {if(error.name!=="AbortError")setMessage("O compartilhamento não pôde ser aberto.");}
  }
  function download() {
    const url=URL.createObjectURL(new Blob([shoppingCsv(list)],{type:"text/csv;charset=utf-8"}));
    const link=document.createElement("a");
    link.href=url;link.download="astrofit-compras.csv";link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <div className="shopping-share">
    <div className="actions"><button onClick={copy}>Copiar texto</button>
      <a href={"https://wa.me/?text="+encodeURIComponent(content)} target="_blank" rel="noopener noreferrer">WhatsApp</a>
      {typeof navigator.share==="function" && <button onClick={share}>Compartilhar</button>}
      <button onClick={download}>Exportar CSV</button><button onClick={()=>window.print()}>Imprimir</button></div>
    {message && <p role="status">{message}</p>}
    <details><summary>Ver texto da lista</summary><pre>{content}</pre></details>
  </div>;
}
function ManualItem({add}) {
  const [open,setOpen]=useState(false);
  return <details open={open} onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary>Adicionar item manual</summary>
    <form className="form-grid" onSubmit={event=>{
      event.preventDefault();
      const form=new FormData(event.currentTarget);
      const name=form.get("name").trim();
      if(!name)return;
      const quantity=optionalNumber(form,"quantity");
      if(quantity==null || quantity<=0)return;
      add(newListItem({name,category:form.get("category"),unit:form.get("unit"),state:form.get("state"),needed:quantity,available:0,toBuy:quantity}));
      event.currentTarget.reset();setOpen(false);
    }}>
      <label>Nome do item<input name="name" required/></label>
      <label>Quantidade necessária<input name="quantity" {...numericInput} min="0.000001" required/></label>
      <label>Unidade<select name="unit" defaultValue="un">{options(shoppingUnits)}</select></label>
      <label>Estado<select name="state"><option value="indefinido">Não especificado</option><option value="cru">Cru</option><option value="preparado">Preparado</option></select></label>
      <label>Categoria<select name="category" defaultValue="Outros">{options(shoppingCategories)}</select></label>
      <div><button className="primary">Adicionar item</button></div>
    </form>
  </details>;
}
function ItemEditor({item,save,remove}) {
  const [basis,setBasis]=useState(item.priceBasis);
  return <details><summary>Editar {item.name}</summary>
    <form className="form-grid" onSubmit={event=>{
      event.preventDefault();
      const form=new FormData(event.currentTarget);
      save(current=>{
        const needed=optionalNumber(form,"needed");
        const available=Math.min(needed,current.available);
        const packSize=basis==="pack" ? optionalNumber(form,"packSize") : 1;
        if(needed===null || !packSize) throw new Error("Revise as quantidades.");
        return {...current,needed,available,override:optionalNumber(form,"override"),
          toBuy:current.unresolved && needed>available ? null : needed-available,
          price:optionalNumber(form,"price"),priceBasis:basis,packSize,paid:optionalNumber(form,"paid"),notes:form.get("notes")};
      });
    }}>
      <label>Quantidade necessária ({item.unit})<input name="needed" {...numericInput} required defaultValue={item.needed}/></label>
      <label>Quantidade a comprar ({item.unit})<input name="override" {...numericInput} defaultValue={item.override ?? ""} placeholder="Automática"/></label>
      <label>Preço estimado (R$)<input name="price" {...numericInput} defaultValue={item.price ?? ""}/></label>
      <label>Base do preço<select value={basis} onChange={event=>setBasis(event.target.value)}>
        <option value="unit" disabled={!["un","porção"].includes(item.unit)}>{priceBases.unit}</option>
        {item.unit==="g" && <option value="kg">{priceBases.kg}</option>}{item.unit==="ml" && <option value="liter">{priceBases.liter}</option>}<option value="pack">{priceBases.pack}</option></select></label>
      {basis==="pack" && <label>Tamanho da embalagem ({item.unit})<input name="packSize" {...numericInput} min="0.000001" required defaultValue={item.packSize}/></label>}
      <label>Valor pago (R$)<input name="paid" {...numericInput} defaultValue={item.paid ?? ""}/></label>
      <label>Observações do item<input name="notes" defaultValue={item.notes}/></label>
      <div className="actions"><button className="primary">Salvar item</button><button type="button" onClick={remove}>Remover item</button></div>
    </form>
  </details>;
}
function MetaEditor({entry,save}) {
  return <details><summary>Editar nome e observações</summary>
    <form className="form-grid" onSubmit={event=>{
      event.preventDefault();const fields=new FormData(event.currentTarget);
      const name=fields.get("name").trim();
      if(name)save({name,notes:fields.get("notes")});
    }}><label>Nome<input name="name" required defaultValue={entry.name}/></label><label>Observações<input name="notes" defaultValue={entry.notes}/></label><div><button>Salvar detalhes</button></div></form>
  </details>;
}
function ListDetails({list,commit,controls}) {
  const [hide,setHide]=useState(false);
  const [selected,setSelected]=useState(null);
  const update=(transform,message)=>changeEntry(commit,"lists",list.id,transform,message);
  const itemsUpdate=(transform,message)=>update(current=>({...current,items:transform(current.items)}),message);
  const changeItem=(itemId,transform)=>itemsUpdate(items=>items.map(item=>item.id===itemId ? transform(item) : item));
  const active=list.items.find(item=>item.id===selected);
  const checked=list.items.filter(item=>item.checked).length;
  const finances=budget(list.items);
  return <section className="panel">
    <h2>{list.name}</h2>
    <div className="meter"><label htmlFor="shopping-progress">{checked} de {list.items.length} itens marcados · {list.items.length ? Math.round(100*checked/list.items.length) : 0}%</label>
      <progress id="shopping-progress" value={checked} max={list.items.length || 1}/></div>
    <details><summary>Opções da lista</summary>
      <details><summary>Gerenciar listas</summary>{controls}</details>
      <p className="muted">{list.period?.label ?? "Lista manual"} · Criada em {new Date(list.createdAt).toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"})}</p>
      {list.notes && <p>{list.notes}</p>}
      <MetaEditor entry={list} save={fields=>update(current=>({...current,...fields}))}/>
      {list.consumption.length>0 && <details><summary>Consumo planejado e estoque preparado</summary>
        <ul>{list.consumption.map(item=><li key={JSON.stringify([item.foodId,item.unit])}>{item.name} · {fmt(item.needed)} {item.unit} previstos · {fmt(item.available)} {item.unit} em casa</li>)}</ul>
      </details>}
      <details><summary>Orçamento</summary><div className="shopping-budget"><div>Estimativa informada<strong>{currency(finances.estimated)}</strong></div><div>Valor pago<strong>{currency(finances.paid)}</strong></div><div>Pago menos estimado<strong>{currency(finances.difference)}</strong></div></div>
        {grouped(list.items).map(([category,items])=>{const total=budget(items);return <p key={category}>{category} · {currency(total.estimated)} estimados · {currency(total.paid)} pagos</p>;})}</details>
      <div className="actions"><label className="shopping-check"><input type="checkbox" checked={hide} onChange={event=>setHide(event.target.checked)}/>Ocultar comprados</label>
        <button disabled={!checked} onClick={()=>itemsUpdate(items=>items.map(item=>({...item,checked:false})),"Marcações limpas.")}>Limpar marcações</button></div>
      <ManualItem add={item=>itemsUpdate(items=>[...items,item],"Item adicionado.")}/>
      <DownloadActions list={list}/>
    </details>
    {!list.items.length && <p className="muted">Nenhum item a conferir nesta lista.</p>}
    {hide && Boolean(list.items.length) && checked===list.items.length && <p className="muted">Todos os itens estão marcados.</p>}
    {grouped(list.items).map(([category,items])=>{
      const openItems=hide ? items.filter(item=>!item.checked) : items;
      if(!openItems.length)return null;
      const marked=items.every(item=>item.checked);
      return <details open className="shopping-category" key={category}><summary>{category} · {items.filter(item=>item.checked).length}/{items.length}</summary>
        {openItems.map(item=>{
          const buy=buyAmount(item);
          return <article className="shopping-row" key={item.id}>
            <label className="shopping-check"><input aria-label={item.name} type="checkbox" checked={item.checked} onChange={event=>{const value=event.target.checked;changeItem(item.id,row=>({...row,checked:value}));}}/></label>
            <button className="row-link" aria-label={"Detalhes de "+item.name} onClick={()=>setSelected(item.id)}>
              <strong>{item.name}</strong><small>{buy===null ? "Quantidade a definir" : fmt(buy)+" "+item.unit+" a comprar"}</small>
            </button>
          </article>;
        })}
        <details><summary>Opções da categoria</summary><button onClick={()=>itemsUpdate(rows=>rows.map(item=>item.category===category ? {...item,checked:!marked} : item))}>{marked ? "Desmarcar categoria" : "Marcar categoria"}</button></details>
      </details>;
    })}
    {active && <Sheet title={active.name} onClose={()=>setSelected(null)}>
      <p>{fmt(active.needed)} {active.unit} necessários · {fmt(active.available)} {active.unit} em casa{active.state!=="indefinido" && " · "+active.state}</p>
      <p><strong>{buyAmount(active)===null ? "Quantidade de compra a definir" : fmt(buyAmount(active))+" "+active.unit+" a comprar"}</strong></p>
      {buyAmount(active)===null && <p className="muted">Cadastre um rendimento ou ajuste a quantidade a comprar.</p>}
      {estimate(active)!==null && <p>{currency(estimate(active))} estimados{active.paid!==null && " · "+currency(active.paid)+" pagos"}</p>}
      {estimate(active)===null && active.paid!==null && <p>{currency(active.paid)} pagos</p>}
      {active.notes && <p>{active.notes}</p>}
      <ItemEditor item={active} save={transform=>changeItem(active.id,transform)} remove={()=>{if(itemsUpdate(items=>items.filter(row=>row.id!==active.id),"Item removido."))setSelected(null);}}/>
    </Sheet>}
    <pre className="shopping-print">{shoppingText(list)}</pre>
  </section>;
}
function BatchDetails({batch,commit}) {
  const update=transform=>changeEntry(commit,"batches",batch.id,transform);
  const markers=batch.meals.flatMap(meal=>meal.prepared);
  const done=markers.filter(Boolean).length;
  return <section className="panel"><h2>{batch.name}</h2><p>{batch.period.label} · {markers.length} marmitas</p>
    {batch.notes && <p>{batch.notes}</p>}
    <MetaEditor entry={batch} save={fields=>update(current=>({...current,...fields}))}/>
    <div className="meter"><label htmlFor="batch-progress">{done} de {markers.length} marmitas preparadas</label><progress id="batch-progress" value={done} max={markers.length || 1}/></div>
    <h3>Checklist de preparo</h3>
    {batch.meals.map((meal,mealIndex)=><article key={mealIndex} className="entry">
      <h3>{meal.type} · {dateLabel(meal.date)}</h3><p>{meal.name}</p><p className="muted">Nutrição por marmita</p><Totals values={meal.totals}/>
      <div className="actions">{meal.prepared.map((prepared,index)=><label className="shopping-check" key={index}>
        <input type="checkbox" checked={prepared} onChange={event=>{const value=event.target.checked;update(current=>({...current,meals:current.meals.map((row,i)=>i===mealIndex ? {...row,prepared:row.prepared.map((previous,j)=>j===index ? value : previous)} : row)}));}}/>Marmita {index+1}</label>)}</div>
    </article>)}
    <details><summary>Total de cada preparação</summary><ul>{batch.preparations.map(item=><li key={JSON.stringify([item.foodId,item.unit])}>{item.name} · {fmt(item.needed)} {item.unit}</li>)}</ul></details>
    <details><summary>Ingredientes das receitas cadastradas</summary>
      {batch.ingredients.length ? <ul>{batch.ingredients.map(item=><li key={JSON.stringify([item.foodId,item.unit,item.state])}>{item.name} · {fmt(item.needed)} {item.unit} · {item.state}</li>)}</ul> : <p className="muted">Nenhuma receita cadastrada para estas preparações.</p>}
    </details>
  </section>;
}
function SavedPlans({data,commit,kind}) {
  const entries=data.shopping[kind];
  const [selected,setSelected]=useState("");
  const entry=entries.find(item=>item.id===selected) ?? entries.at(-1);
  const batches=kind==="batches";
  const save=value=>updateShopping(commit,kind,items=>[...items,value],batches ? "Planejamento salvo." : "Lista salva.");
  function create(name,period=null,choices=[]) {
    let created;
    const ok=updateShopping(commit,kind,(items,current)=>{
      created=batches ? createBatch(current,period,choices,name) : createList(current,period,choices,name);
      return [...items,created];
    },batches ? "Planejamento salvo." : "Lista salva.");
    if(ok)setSelected(created.id);
  }
  const controls=<><PlanSelection data={data} modeType={kind} onCreate={create}/>
    <section className="panel"><div className="split"><h2>{batches ? "Planejamentos salvos" : "Histórico de listas"}</h2>{!batches && <button onClick={()=>create("Nova lista")}>Criar lista manual</button>}</div>
      {entry ? <div className="actions"><label>Selecionar {batches ? "planejamento" : "lista"}<select value={entry.id} onChange={event=>setSelected(event.target.value)}>
        {[...entries].reverse().map(item=><option value={item.id} key={item.id}>{item.name}{item.period ? " · "+item.period.label : ""}</option>)}
      </select></label>
      <button onClick={()=>{const duplicate={...structuredClone(entry),id:id(),name:entry.name+" (cópia)",createdAt:new Date().toISOString()};if(save(duplicate))setSelected(duplicate.id);}}>Duplicar</button>
      <button onClick={()=>{if(window.confirm("Excluir "+entry.name+"?"))updateShopping(commit,kind,items=>items.filter(item=>item.id!==entry.id),"Registro excluído.");}}>Excluir</button></div> :
        <p className="muted">{batches ? "Nenhuma marmita planejada." : "Nenhuma lista salva."}</p>}
    </section></>;
  return <div className="stack">
    {!entry && controls}
    {entry && (batches ? <><details className="panel"><summary>Gerenciar planejamentos</summary>{controls}</details><BatchDetails key={entry.id} batch={entry} commit={commit}/></> : <ListDetails key={entry.id} list={entry} commit={commit} controls={controls}/>)}
  </div>;
}
export function Shopping({data,commit,initialTab="lists"}) {
  const [tab,setTab]=useState(initialTab);
  const [options,setOptions]=useState(false);
  return <div className="stack shopping-page">
    <div className="split shopping-tabs">{tab!=="lists" && tab!=="batches" && <strong>{tabs[tab]}</strong>}<button aria-haspopup="dialog" onClick={()=>setOptions(true)}>Opções de compras</button></div>
    {options && <Sheet title="Opções de compras" onClose={()=>setOptions(false)}>
      <nav className="more-links" aria-label="Seções de compras">{Object.entries(tabs).map(([key,label])=><button key={key} aria-current={key===tab ? "page" : undefined}
        onClick={()=>{setTab(key);setOptions(false);}}>{label}</button>)}</nav>
    </Sheet>}
    {tab==="stock" ? <StockPanel {...{data,commit}}/> : tab==="rules" ? <RulesPanel {...{data,commit}}/> :
      <SavedPlans key={tab} {...{data,commit}} kind={tab}/>}
  </div>;
}

