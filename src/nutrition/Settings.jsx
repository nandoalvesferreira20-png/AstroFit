
import {useState} from "react";
import {defaults, id, kinds, nutrients, sum, validFood, weekdays} from "../services/nutrition";
import {applyImport, csvCell} from "../services/planImport";
import {prepareFileImport} from "../services/auxiliaryImport";
import originalPlan from "./original-plan.json";
import {validateBackup} from "../services/nutrition";
import {FoodPicker, ItemTable} from "./Meals";
import {Totals} from "./Tracking";

const goalFields={calorieGoal:"Calorias (kcal)",carbs:"Carboidratos (g)",protein:"Proteínas (g)",fat:"Gorduras (g)",carbsPercent:"Carboidratos (%)",proteinPercent:"Proteínas (%)",fatPercent:"Gorduras (%)"};
const waterFields={waterGoal:"Água (ml)",waterMin:"Limite inferior de referência (ml)",waterMax:"Limite superior de referência (ml)"};
function download(name,body,type) {
  const url = URL.createObjectURL(new Blob([body],{type}));
  const link = document.createElement("a");
  link.href=url;link.download=name;link.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
}
function exportCsv(data) {
  const keys = Object.keys(nutrients);
  const rows = [["tipo","registro","data","horário","refeição","origem","alimento","quantidade","unidade",...keys,"observações"]];
  for (const log of data.logs) for (const item of log.items.length ? log.items : [{}]) rows.push(["Alimentação",log.id,log.date,log.time,log.type,log.origin,item.name,item.quantity,item.unit,...keys.map(key => item[key]),log.notes]);
  for (const water of data.waterRecords) rows.push(["Água",water.id,water.date,water.time,"","","",water.amount,"ml"]);
  for (const weight of data.weightLogs) rows.push(["Peso",weight.id,weight.date,"","","","",weight.weight,"kg","","","","",weight.notes]);
  download("astrofit-historico.csv","\uFEFF"+rows.map(row => row.map(csvCell).join(";")).join("\r\n"),"text/csv;charset=utf-8");
}
function saveSettings(commit,update) {
  return commit(current=>({...current,settings:{...current.settings,...update(current.settings)}}));
}
function targetInputs(fields,settings) {
  return Object.entries(fields).map(([key,label])=><label key={key}>{label}<input name={key} type="number" required min="0.01" max={key.endsWith("Percent") ? 100 : undefined} step="any" defaultValue={settings[key] ?? defaults[key]}/></label>);
}
function GoalsSettings({data,commit}) {
  return <form className="form-grid" onSubmit={event=>{
    event.preventDefault();const fields=new FormData(event.currentTarget);
    const updated=Object.fromEntries(Object.keys(goalFields).map(key=>[key,Number(fields.get(key))]));
    saveSettings(commit,()=>{
      if(Math.abs(updated.carbsPercent+updated.proteinPercent+updated.fatPercent-100)>0.00001)throw new Error("A distribuição dos macronutrientes deve somar 100%.");
      return updated;
    });
  }}>{targetInputs(goalFields,data.settings)}<div><button className="primary">Salvar metas</button></div></form>;
}
function Preferences({data,commit,navigate}) {
  const settings=data.settings;
  return <><form className="form-grid" onSubmit={event=>{
    event.preventDefault();const fields=new FormData(event.currentTarget);
    saveSettings(commit,()=>({times:Object.fromEntries(kinds.slice(0,4).map(type=>[type,fields.get(type)])),theme:fields.get("theme")}));
  }}>
    {kinds.slice(0,4).map(type=><label key={type}>{type}<input type="time" name={type} defaultValue={settings.times[type]}/></label>)}
    <label>Tema<select aria-label="Tema" name="theme" defaultValue={settings.theme}><option value="light">Claro</option><option value="dark">Escuro</option></select></label>
    <div><button className="primary">Salvar preferências</button></div>
  </form><div><button onClick={()=>navigate("training")}>Treinos</button></div></>;
}
function WaterSettings({data,commit}) {
  const settings=data.settings;
  return <form className="form-grid" onSubmit={event=>{
    event.preventDefault();const fields=new FormData(event.currentTarget);
    const updated=Object.fromEntries(Object.keys(waterFields).map(key=>[key,Number(fields.get(key))]));
    const shortcuts=[...new Set(String(fields.get("shortcuts")).split(/[\s,;]+/).filter(Boolean).map(Number))];
    saveSettings(commit,()=>{
      if(!shortcuts.length || !shortcuts.every(value=>Number.isSafeInteger(value) && value>0))throw new Error("Informe os atalhos como volumes inteiros positivos.");
      if(updated.waterMin>updated.waterMax)throw new Error("Revise os limites da faixa de hidratação.");
      return {...updated,shortcuts,waterReminder:fields.get("waterReminder")};
    });
  }}>{targetInputs(waterFields,settings)}
    <label>Atalhos de água separados por vírgula<input name="shortcuts" defaultValue={settings.shortcuts.join(", ")} required/><small>O primeiro volume aparece no Início.</small></label>
    <label>Lembrete de água com o app aberto<input type="time" name="waterReminder" defaultValue={settings.waterReminder ?? ""}/></label>
    <div><button className="primary">Salvar hidratação</button></div>
  </form>;
}
function PlanEditor({data,commit}) {
  const [selected,setSelected]=useState(data.settings.planId ?? "");
  const [day,setDay]=useState(0);
  const [editing,setEditing]=useState(null);
  const [items,setItems]=useState([]);
  const plan=data.plans.find(entry => entry.id === selected);
  const locked=!!plan?.activated || plan?.id === data.settings.planId;
  const meals=plan?.days[day] ?? [];
  function create(name,source) {
    const planId=id();
    const version=source ? {...structuredClone(source),id:planId,name,activated:false,
      days:Object.fromEntries(Object.entries(source.days).map(([key,list]) => [key,list.map(meal => ({...meal,id:id()}))]))} : {id:planId,name,days:{},dayTotals:{},discrepancies:[],source:"Cadastro manual"};
    if (commit(current => ({...current,plans:[...current.plans,version]}))) {setSelected(planId);setEditing(null);}
  }
  function updateDay(list) {
    return commit(current => ({...current,plans:current.plans.map(entry => {
      if (entry.id !== selected) return entry;
      if (entry.activated || current.settings.planId === entry.id) throw new Error("Crie uma versão editável deste cardápio.");
      const dayTotals={...entry.dayTotals};
      delete dayTotals[day];
      return {...entry,days:{...entry.days,[day]:list},dayTotals};
    })}));
  }
  function edit(meal) {setEditing(meal);setItems(meal.items ?? []);}
  return <section className="panel"><h2>Gerenciar cardápios</h2>
    <form className="actions" onSubmit={event => {event.preventDefault();const name=new FormData(event.currentTarget).get("name").trim();if(name){create(name,event.nativeEvent.submitter?.value === "copy" ? plan : null);event.currentTarget.reset();}}}>
      <label>Nome da nova versão<input name="name" required/></label><button value="new">Criar cardápio</button><button value="copy" disabled={!plan}>Duplicar versão selecionada</button>
    </form>
    <div className="actions"><label>Versões disponíveis<select value={selected} onChange={event => {setSelected(event.target.value);setEditing(null);}}><option value="">Selecione</option>{data.plans.map(entry => <option key={entry.id} value={entry.id}>{entry.name}{entry.id === data.settings.planId ? " (ativo)" : ""}</option>)}</select></label>
    <button disabled={!plan || data.settings.planId === plan.id} onClick={() => {if(commit(current => ({...current,settings:{...current.settings,planId:plan.id},plans:current.plans.map(entry => entry.id === plan.id || entry.id === current.settings.planId ? {...entry,activated:true} : entry)})))setEditing(null);}}>Ativar versão</button></div>
    {plan && <><div className="week">{weekdays.map((label,index) => <button key={label} className={day === index ? "primary" : ""} onClick={() => {setDay(index);setEditing(null);}}>{label}</button>)}</div>
    {!meals.length && <p className="muted">Aguardando cadastro.</p>}
    {meals.map(meal => <div className="entry" key={meal.id}><div className="split"><h3>{meal.type} · {meal.name}</h3>{!locked && <div className="actions"><button onClick={() => edit(meal)}>Editar</button><button onClick={() => edit({...meal,id:null,name:meal.name + " (cópia)"})}>Duplicar</button></div>}</div>
      <Totals values={meal.original ?? sum(meal.items)}/><details><summary>Ingredientes</summary><ItemTable items={meal.items}/></details></div>)}
    {locked ? <p className="muted">Duplique a versão para editar as refeições e preservar este planejamento.</p> : <div className="actions"><button onClick={() => edit({})}>Criar refeição</button><label>Copiar refeições de<select value="" onChange={event => {
      const source=plan.days[event.target.value];if(source) updateDay([...meals,...source.map(meal => ({...meal,id:id()}))]);}}>
      <option value="">Selecione o dia</option>{weekdays.map((label,index) => index !== day && plan.days[index]?.length ? <option key={label} value={index}>{label}</option> : null)}</select></label></div>}
    {!locked && editing && <div className="entry" key={editing.id ?? editing.name ?? "new"}><h3>{editing.id ? "Editar refeição" : "Nova refeição"}</h3>
      <FoodPicker foods={data.foods.filter(food => !food.archived && validFood(food))} onAdd={item => setItems([...items,item])}/>
      <ItemTable items={items} onChange={setItems} editMeasures/><Totals values={sum(items)}/>
      <form className="actions" onSubmit={event => {event.preventDefault();const fields=new FormData(event.currentTarget);
        const name=fields.get("name").trim();if(!name || !items.length)return;
        const meal={...editing,id:editing.id ?? id(),name,type:fields.get("kind"),items,original:null,computed:sum(items),delta:null,source:"Cadastro manual"};
        if(updateDay(editing.id ? meals.map(entry => entry.id === meal.id ? meal : entry) : [...meals,meal]))setEditing(null);}}>
        <label>Nome<input name="name" defaultValue={editing.name} required/></label><label>Tipo<select name="kind" defaultValue={editing.type}>{kinds.map(type => <option key={type}>{type}</option>)}</select></label>
        <button className="primary" disabled={!items.length}>Salvar refeição</button><button type="button" onClick={() => setEditing(null)}>Cancelar</button>
        {editing.id && <button type="button" onClick={() => {if(window.confirm("Excluir esta refeição da versão em edição?") && updateDay(meals.filter(meal => meal.id !== editing.id)))setEditing(null);}}>Excluir</button>}
      </form>
    </div>}
    {!!plan.measureNotes?.length && <details><summary>Medidas caseiras para revisão ({plan.measureNotes.length})</summary>{plan.measureNotes.map((entry,index) => <p key={index}>{entry.name} · {entry.text}</p>)}</details>}
    {!!plan.portionDifferences?.length && <details><summary>Porções com diferença proporcional ({plan.portionDifferences.length})</summary>{plan.portionDifferences.map((entry,index) => <div className="entry" key={index}><h3>{entry.name}</h3><p>Valor da porção original</p><Totals values={entry.original}/><p>Estimativa pela referência</p><Totals values={entry.computed}/><p>Diferença</p><Totals values={entry.delta}/></div>)}</details>}
    {!!plan.discrepancies?.length && <details><summary>Divergências da importação ({plan.discrepancies.length})</summary>{plan.discrepancies.map((entry,index) => <div key={index} className="entry"><h3>{entry.name}</h3><p>Original</p><Totals values={entry.original}/><p>Calculado</p><Totals values={entry.computed}/><p>Diferença</p><Totals values={entry.delta}/></div>)}</details>}
    </>}
  </section>;
}
function Importer({data,commit}) {
  const [preview,setPreview]=useState(null);
  const [error,setError]=useState("");
  async function load(event) {
    event.preventDefault();setPreview(null);setError("");const fields=new FormData(event.currentTarget);
    const file=fields.get("plan");
    try {
      const source=await file.text();
      const foodFile=fields.get("foods"), portionsFile=fields.get("portions");
      const [foodCsv,portionCsv]=await Promise.all([foodFile.text(),portionsFile.text()]);
      setPreview(prepareFileImport({source,filename:file.name,foodCsv,portionCsv,
        identifier:fields.get("identifier").trim(),version:fields.get("version").trim()},data,originalPlan));
    } catch(problem) {setError(problem.message);}
  }
  return <section className="panel"><h2>Importar planejamento</h2><form className="form-grid" onSubmit={load}>
    <label>Cardápio JSON ou CSV<input name="plan" type="file" accept=".json,.csv" required/></label>
    <label>Alimentos (CSV complementar)<input name="foods" type="file" accept=".csv"/></label><label>Porções (CSV complementar)<input name="portions" type="file" accept=".csv"/></label>
    <label>ID da versão (para CSV ou complemento)<input name="identifier"/></label><label>Nome da versão (para CSV ou complemento)<input name="version"/></label><div className="actions"><button>Pré-visualizar</button></div>
  </form>{error && <p role="alert">{error}</p>}{preview && <div className="entry"><h3>{preview.plan.name}</h3><p>{preview.foods.length} alimentos na prévia · {Object.values(preview.plan.days).flat().length} refeições · {preview.plan.discrepancies.length} divergências de fechamento · {preview.plan.portionDifferences.length} diferenças de porções · {preview.plan.measureNotes.length} medidas para revisão</p>
    {preview.sourceCounts && <p>Dados recebidos: {preview.sourceCounts.foods} alimentos, {preview.sourceCounts.portions} porções, {preview.sourceCounts.items} itens e {preview.sourceCounts.meals} refeições. {data.plans.some(plan => plan.id === preview.plan.id) ? "Versão já cadastrada, sem alterações." : preview.additionalMeals ? preview.additionalMeals + " refeições novas em uma versão complementar." : "Conferência da versão original."}</p>}
    {!!preview.review?.length && <details open><summary>Conferência dos arquivos ({preview.review.length})</summary><ul>{preview.review.map(({source,record,message},index) => <li key={index}>{source} · {record} · {message}</li>)}</ul></details>}
    {Object.entries(preview.plan.days).map(([day,meals]) => <details key={day}><summary>{weekdays[day]} · {meals.length} refeições</summary>{meals.map(meal => <div key={meal.id}><h3>{meal.name}</h3><ItemTable items={meal.items}/></div>)}</details>)}
    {preview.plan.discrepancies.map((entry,index) => <div key={index}><p>{entry.name}</p><Totals values={entry.delta}/></div>)}
    <div className="actions"><button className="primary" onClick={() => {if(commit(current => applyImport(current,preview),"Importação confirmada."))setPreview(null);}}>Confirmar importação</button><button onClick={() => setPreview(null)}>Cancelar</button></div>
  </div>}</section>;
}
function Backup({data,commit}) {
  const [pending,setPending]=useState(null);
  const [error,setError]=useState("");
  return <section className="panel"><h2>Backup e exportação</h2><div className="actions">
    <button onClick={() => download("astrofit-backup.json",JSON.stringify({format:"astrofit-backup",data},null,2),"application/json")}>Baixar backup JSON</button>
    <label>Selecionar backup para restaurar<input type="file" accept=".json" onChange={async event => {const file=event.target.files[0];setPending(null);setError("");if(file)try{setPending(validateBackup(JSON.parse(await file.text())));}catch(problem){setError(problem.message);}}}/></label>
  </div>{error && <p role="alert">{error}</p>}{pending && <div className="entry"><p>Backup válido com {pending.logs.length} registros alimentares, {pending.waterRecords.length} lançamentos de água e {pending.plans.length} cardápios. A restauração substitui os dados atuais.</p><div className="actions"><button onClick={() => {if(window.confirm("Sobrescrever os dados atuais com este backup?") && commit(() => pending,"Backup restaurado."))setPending(null);}}>Restaurar backup</button><button onClick={() => setPending(null)}>Cancelar</button></div></div>}</section>;
}
function ImportExport(props) {
  return <div className="stack"><Importer {...props}/><div><button onClick={()=>exportCsv(props.data)}>Exportar histórico CSV</button></div></div>;
}
const sections=[
  ["goals","Metas nutricionais",GoalsSettings],
  ["preferences","Preferências",Preferences],
  ["plans","Gerenciamento de cardápios",PlanEditor],
  ["water","Hidratação",WaterSettings],
  ["files","Importação e exportação",ImportExport],
  ["backup","Backup e restauração",Backup],
];
export function Settings(props) {
  const settingsKey=JSON.stringify(props.data.settings);
  return <div className="stack settings-sections">{sections.map(([id,title,Content])=><details className="panel" key={id} open={props.focusSection===id || undefined}>
    <summary>{title}</summary><Content key={["goals","preferences","water"].includes(id) ? settingsKey : id} {...props}/>
  </details>)}</div>;
}

