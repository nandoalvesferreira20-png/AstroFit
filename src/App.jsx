
import { useEffect, useState } from "react";
import { getAppData, saveAppData } from "./services/storage";
import { migrate, shift, time, today } from "./services/nutrition";
import { Dashboard, Journal, Water, Evolution } from "./nutrition/Tracking";
import { Builder, Foods, Guidelines, QuickFood } from "./nutrition/Meals";
import { MenuPage } from "./nutrition/CustomMenu";
import { Shopping } from "./nutrition/Shopping";
import Sheet from "./nutrition/Sheet";
import Notice from "./nutrition/Notice";
import {NoticeContext} from "./nutrition/noticeContext";
import { Settings } from "./nutrition/Settings";
import originalPlan from "./nutrition/original-plan.json";
import { applyImport, prepareImport } from "./services/planImport";
import Treinos from "./pages/treinos";
import "./nutrition/interface.css";
import "./nutrition/daily.css";

const pages = [
  ["Início", "home"], ["Cardápio", "menu"], ["Diário", "journal"], ["Compras", "shopping"],
  ["Banco de alimentos", "foods"], ["Montador de refeições", "builder"], ["Hidratação", "water"],
  ["Evolução", "evolution"], ["Marmitas", "batches"], ["Orientações da nutri", "guidelines"],
  ["Configurações", "settings"], ["Treinos", "training"],
];
const pageTitles = {menu:"Meu cardápio",journal:"Diário alimentar",shopping:"Lista de compras"};
const datedPages = ["home","menu","journal","water","evolution","builder"];
const paths = {
  home: "M3 10l9-7 9 7v10H3z M9 20v-7h6v7", menu: "M4 5h16v15H4z M4 10h16 M8 3v4 M16 3v4",
  journal: "M6 3h13v18H6z M9 8h7 M9 12h7 M9 16h5", water: "M12 3C9 8 5 12 5 16a7 7 0 0 0 14 0c0-4-4-8-7-13z",
  foods: "M4 12h16a8 8 0 0 1-16 0z M8 9c0-2 1-3 3-4 M13 9c0-2 1-3 3-4",
  builder: "M12 4v16 M4 12h16", evolution: "M4 4v16h16 M7 15l4-5 4 2 5-6",
  settings: "M4 7h16 M4 12h16 M4 17h16 M8 5v4 M15 10v4 M10 15v4",
  shopping: "M3 4h2l3 11h11l2-8H6 M9 20h.01 M18 20h.01",
  batches: "M4 7h16v13H4z M3 7V4h18v3 M9 11h6", guidelines: "M4 5h6l2 2 2-2h6v14h-6l-2 2-2-2H4z M12 7v14",
  training: "M3 9v6 M7 6v12 M17 6v12 M21 9v6 M7 12h10",
};
function Icon({name}) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>;
}
function loadData() {
  const data = migrate(getAppData());
  if (data.originalPlanInstalled) return data;
  const imported = applyImport(data, prepareImport(originalPlan, data.foods));
  return {...imported, originalPlanInstalled: true};
}
export default function App() {
  const [data, setData] = useState(loadData);
  const [page, setPage] = useState("home");
  const [focusedMeal, setFocusedMeal] = useState(null);
  const [more, setMore] = useState(false);
  const [date, setDate] = useState(today);
  const [draft, setDraft] = useState(null);
  const [draftKey, setDraftKey] = useState(0);
  const [notice, setNotice] = useState(null);
  const [quick, setQuick] = useState(null);
  useEffect(() => {if (!notice) return; const timer = setTimeout(() => setNotice(null), notice.undo ? 15000 : 6000); return () => clearTimeout(timer);},[notice]);
  useEffect(() => {window.scrollTo(0,0);},[page]);
  const reminderAt = data.settings.waterReminder;
  useEffect(() => {
    if (!reminderAt) return;
    function checkReminder() {
      if (document.visibilityState !== "visible" || time() !== reminderAt) return;
      const key = "astrofit-water-reminder";
      const marker = today() + " " + reminderAt;
      if (sessionStorage.getItem(key) === marker) return;
      sessionStorage.setItem(key, marker);
      setNotice({message:"Lembrete de hidratação."});
    }
    const timer = setInterval(checkReminder, 15000);
    return () => clearInterval(timer);
  }, [reminderAt]);
  function commit(change, message = "Alterações salvas.", undo) {
    try {
      const latest = loadData();
      const next = change(latest);
      if (!saveAppData(next)) throw new Error("Não foi possível salvar neste navegador.");
      setData(next);
      setNotice({message,undo});
      return true;
    } catch (error) {
      setNotice({message:error.message});
      return false;
    }
  }
  function navigate(next, mealId = null) {
    setFocusedMeal(mealId);
    setMore(false);
    setPage(next);
  }
  function build(value = null) {
    setDraft(value);
    setDraftKey(key => key + 1);
    navigate("builder");
  }
  const common = {data, date, setDate, commit, navigate, build, openQuick:(food=null)=>setQuick({food})};
  const renderNav = (list) => list.map(([label, key]) =>
    <button key={key} className={key === page ? "selected" : ""} aria-current={key === page ? "page" : undefined} onClick={() => key === "builder" ? build() : navigate(key)}><Icon name={key}/><span>{label}</span></button>);
  const screens = {
    home: <Dashboard {...common}/>, menu: <MenuPage key={focusedMeal ?? "menu"} {...common} focusedMeal={focusedMeal}/>, journal: <Journal {...common}/>,
    shopping: <Shopping {...common}/>, batches: <Shopping {...common} initialTab="batches"/>, guidelines: <Guidelines data={data}/>, water: <Water {...common}/>, foods: <Foods {...common}/>, builder: <Builder key={draftKey} {...common} draft={draft}/>,
    evolution: <Evolution {...common}/>, settings: <Settings key={focusedMeal ?? "base"} {...common} focusSection={focusedMeal}/>, training: <Treinos/>,
  };
  return <NoticeContext.Provider value={{notice,undo:()=>commit(notice.undo,"Registro desfeito."),dismiss:()=>setNotice(null)}}><div className="nutrition-app" data-theme={data.settings.theme}>
    <aside className="sidebar"><div className="brand"><span className="brand-symbol"><Icon name="foods"/></span><span>AstroFit<small>Diário de nutrição</small></span></div><nav aria-label="Menu principal">{renderNav(pages)}</nav></aside>
    <main className="workspace">
      <header className="top"><h1>{pageTitles[page] ?? pages.find(([, key]) => key === page)[0]}</h1>
        {datedPages.includes(page) && <div className="date-control"><button aria-label="Dia anterior" onClick={() => setDate(shift(date,-1))}>‹</button><input aria-label="Data selecionada" type="date" value={date} onChange={event => event.target.value && setDate(event.target.value)}/><button aria-label="Próximo dia" onClick={() => setDate(shift(date,1))}>›</button></div>}
      </header>
      <div key={page} data-page={page}>{screens[page]}</div>
    </main>
    {more && <Sheet title="Mais" onClose={()=>setMore(false)}><nav className="more-links" aria-label="Mais páginas">{renderNav(pages.slice(4,-1))}</nav></Sheet>}
    <nav className="mobile-nav" aria-label="Menu móvel">{renderNav(pages.slice(0,4))}<button className={pages.slice(4).some(([,key])=>key===page) ? "selected" : ""} onClick={() => setMore(true)} aria-haspopup="dialog" aria-expanded={more}><Icon name="settings"/><span>Mais</span></button></nav>
    {quick && <QuickFood data={data} date={date} commit={commit} initialFood={quick.food} onClose={()=>setQuick(null)} onBuild={(item,type)=>{setQuick(null);build(item ? {items:[item],type} : null);}}/>}
    <div className={"toast-slot"+(page==="builder" ? " above-builder" : "")}><Notice/></div>
  </div></NoticeContext.Provider>;
}
