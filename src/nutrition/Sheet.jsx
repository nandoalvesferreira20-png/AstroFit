
import { useEffect, useId, useRef } from "react";
import Notice from "./Notice";

export default function Sheet({title,onClose,children}) {
  const dialog = useRef(null);
  const headingId = useId();
  useEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement;
    element.showModal();
    return () => {
      element.close();
      if (trigger?.isConnected) trigger.focus({preventScroll:true});
    };
  },[]);
  return <dialog ref={dialog} className="sheet" aria-labelledby={headingId}
    onCancel={event=>{event.preventDefault();onClose();}}
    onClick={event=>{if(event.target===event.currentTarget)onClose();}}>
    <div className="sheet-body stack">
      <header className="split"><h2 id={headingId}>{title}</h2><button type="button" aria-label="Fechar" onClick={onClose}>×</button></header>
      <Notice/>
      {children}
    </div>
  </dialog>;
}

