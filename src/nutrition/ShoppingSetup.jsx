
import { useState } from "react";
import { fmt } from "../services/nutrition";
import { ruleKey, stockKey } from "../services/shopping";
import { shoppingUnits, stockStates } from "../services/shoppingStorage";

const modes = ["factor","recipe"];
const stateName = value => value === "cru" ? "Cru" : "Preparado";
const size = (form,key,allowZero=false) => {
  const raw=form.get(key);
  const value=Number(raw);
  if (!raw || !Number.isFinite(value) || value<0 || (!allowZero && value===0)) throw new Error("Informe uma quantidade válida.");
  return value;
};
const options = foods => foods.map(food => <option key={food.id} value={food.id}>{food.name}</option>);
const activeFoods = data => data.foods.filter(food => !food.archived);
const unitOptions = shoppingUnits.map(unit => <option key={unit}>{unit}</option>);
const stateOptions = stockStates.map(state => <option key={state} value={state}>{stateName(state)}</option>);
function material(foods,form) {
  const food=foods.find(entry => entry.id === form.get("foodId"));
  if (!food) throw new Error("Selecione um alimento.");
  return {foodId:food.id,unit:form.get("unit"),state:form.get("state"),quantity:size(form,"quantity",true)};
}
export function StockPanel({data,commit}) {
  const [foodId,setFoodId]=useState("");
  const [editing,setEditing]=useState(null);
  const food=data.foods.find(entry => entry.id === foodId);
  const stock=data.shopping.stock;
  return <section className="panel"><h2>Tenho em casa</h2>
    <form className="form-grid" key={editing ? stockKey(editing) : "new"} onSubmit={event => {
      event.preventDefault();
      const form=new FormData(event.currentTarget);
      if(commit(current=>{
        const item=material(current.foods,form);
        return {...current,shopping:{...current.shopping,stock:[...current.shopping.stock.filter(row=>stockKey(row)!==stockKey(item) && (!editing || stockKey(row)!==stockKey(editing))),item]}};
      },"Estoque atualizado.")){setEditing(null);setFoodId("");event.currentTarget.reset();}
    }}>
      <label>Alimento<select aria-label="Alimento" name="foodId" required value={foodId} onChange={event => setFoodId(event.target.value)}>
        <option value="">Selecione</option>{options(data.foods.filter(entry => !entry.archived || entry.id===foodId))}
      </select></label>
      <label>Quantidade disponível<input name="quantity" type="number" min="0" step="any" required defaultValue={editing?.quantity}/></label>
      <label>Unidade<select name="unit" key={foodId} defaultValue={editing?.foodId===foodId ? editing.unit : food?.unit ?? "g"}>{unitOptions}</select></label>
      <label>Estado<select name="state" defaultValue={editing?.state ?? "cru"}>{stateOptions}</select></label>
      <div className="actions"><button className="primary">Salvar estoque</button>{editing && <button type="button" onClick={()=>{setEditing(null);setFoodId("");}}>Cancelar</button>}</div>
    </form>
    {!stock.length && <p className="muted">Nenhum alimento informado.</p>}
    {stock.map(item => <div key={stockKey(item)} className="entry split"><span>{data.foods.find(food => food.id===item.foodId)?.name ?? item.foodId} · {fmt(item.quantity)} {item.unit} · {stateName(item.state)}</span>
      <div className="actions"><button onClick={()=>{setEditing(item);setFoodId(item.foodId);}}>Editar</button><button onClick={()=>commit(current=>({...current,shopping:{...current.shopping,stock:current.shopping.stock.filter(row=>stockKey(row)!==stockKey(item))}}))}>Remover</button></div></div>)}
  </section>;
}
function IngredientForm({foods,onAdd}) {
  const [foodId,setFoodId]=useState("");
  const food=foods.find(entry=>entry.id===foodId);
  return <form className="form-grid" onSubmit={event=>{
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    const entry=material(foods,form);
    if(entry.quantity>0){onAdd(entry);event.currentTarget.reset();setFoodId("");}
  }}>
    <label>Ingrediente<select aria-label="Ingrediente" name="foodId" required value={foodId} onChange={event=>setFoodId(event.target.value)}><option value="">Selecione</option>{options(foods)}</select></label>
    <label>Quantidade do ingrediente<input name="quantity" type="number" min="0.000001" step="any" required/></label>
    <label>Unidade do ingrediente<select name="unit" key={foodId} defaultValue={food?.unit ?? "g"}>{unitOptions}</select></label>
    <label>Estado do ingrediente<select name="state">{stateOptions}</select></label>
    <div><button>Adicionar ingrediente</button></div>
  </form>;
}
function RuleForm({data,commit,editing,close}) {
  const [foodId,setFoodId]=useState(editing?.foodId ?? "");
  const [mode,setMode]=useState(editing?.type ?? "factor");
  const [ingredients,setIngredients]=useState(editing?.ingredients ?? []);
  const foods=data.foods.filter(food=>!food.archived || food.id===foodId);
  const food=foods.find(entry=>entry.id===foodId);
  return <div className="stack">
    <form id="shopping-rule" className="form-grid" onSubmit={event=>{
      event.preventDefault();
      const form=new FormData(event.currentTarget);
      if(commit(current=>{
        if (!food || !modes.includes(mode)) throw new Error("Selecione o alimento e o tipo de rendimento.");
        const base={foodId:food.id,unit:food.unit,type:mode,output:size(form,"output")};
        if(mode==="recipe" && !ingredients.length) throw new Error("Adicione os ingredientes da receita.");
        const rule=mode==="recipe" ? {...base,ingredients} : {...base,input:size(form,"input"),inputUnit:form.get("inputUnit"),inputState:form.get("inputState")};
        return {...current,shopping:{...current.shopping,rules:[...current.shopping.rules.filter(entry=>ruleKey(entry)!==ruleKey(rule) && (!editing || ruleKey(entry)!==ruleKey(editing))),rule]}};
      },"Rendimento salvo."))close();
    }}>
      <label>Alimento ou preparação<select aria-label="Alimento ou preparação" required value={foodId} onChange={event=>setFoodId(event.target.value)}><option value="">Selecione</option>{options(foods)}</select></label>
      <label>Tipo de rendimento<select aria-label="Tipo de rendimento" value={mode} onChange={event=>setMode(event.target.value)}><option value="factor">Conversão de compra</option><option value="recipe">Receita com ingredientes</option></select></label>
      <label>Rendimento preparado {food && "(" + food.unit + ")"}<input name="output" type="number" min="0.000001" step="any" required defaultValue={editing?.output}/></label>
      {mode==="factor" && <><label>Quantidade de compra correspondente<input name="input" type="number" min="0.000001" step="any" required defaultValue={editing?.input}/></label>
        <label>Unidade de compra<select name="inputUnit" key={foodId} defaultValue={editing?.inputUnit ?? food?.unit ?? "g"}>{unitOptions}</select></label>
        <label>Estado da compra<select name="inputState" defaultValue={editing?.inputState ?? "cru"}>{stateOptions}</select></label></>}
    </form>
    {mode==="recipe" && <><IngredientForm foods={activeFoods(data)} onAdd={ingredient=>setIngredients(current=>[...current,ingredient])}/>
      {ingredients.map((ingredient,index)=><div key={index} className="split">
        <span>{data.foods.find(food=>food.id===ingredient.foodId)?.name ?? ingredient.foodId} · {fmt(ingredient.quantity)} {ingredient.unit} · {stateName(ingredient.state)}</span>
        <button onClick={()=>setIngredients(current=>current.filter((_,i)=>i!==index))}>Remover ingrediente</button></div>)}</>}
    <div className="actions"><button form="shopping-rule" className="primary">Salvar rendimento</button><button onClick={close}>Cancelar</button></div>
  </div>;
}
export function RulesPanel({data,commit}) {
  const [editing,setEditing]=useState(null);
  const rules=data.shopping.rules;
  return <section className="panel"><div className="split"><h2>Rendimentos e receitas</h2><button className="primary" onClick={()=>setEditing({})}>Cadastrar rendimento</button></div>
    <p className="muted">Informe quanto a compra rende no prato. Se costuma comprar a porção pronta, cadastre uma equivalência de compra como preparada. Para receitas, indique o rendimento final e os ingredientes que usa.</p>
    {editing && <RuleForm key={editing.foodId ? ruleKey(editing) : "new"} {...{data,commit,editing}} close={()=>setEditing(null)}/>}
    {!rules.length && <p className="muted">Nenhum rendimento cadastrado.</p>}
    {rules.map(rule=><div key={ruleKey(rule)} className="entry split"><div><strong>{data.foods.find(food=>food.id===rule.foodId)?.name ?? rule.foodId}</strong>
      <p>{fmt(rule.output)} {rule.unit} preparados · {rule.type==="recipe" ? rule.ingredients.length+" "+(rule.ingredients.length===1 ? "ingrediente" : "ingredientes") : fmt(rule.input)+" "+rule.inputUnit+" na compra ("+stateName(rule.inputState)+")"}</p></div>
      <div className="actions"><button onClick={()=>setEditing(rule)}>Editar</button><button onClick={()=>commit(current=>({...current,shopping:{...current.shopping,rules:current.shopping.rules.filter(entry=>ruleKey(entry)!==ruleKey(rule))}}))}>Remover</button></div></div>)}
  </section>;
}

