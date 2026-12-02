
import {useContext} from "react";
import {NoticeContext} from "./noticeContext";

export default function Notice() {
  const state=useContext(NoticeContext);
  if (!state?.notice) return null;
  const {notice,undo,dismiss}=state;
  return <div className="notice" aria-live="polite">
    <span role="status">{notice.message}</span>
    {notice.undo && <button onClick={undo}>Desfazer</button>}
    <button aria-label="Fechar mensagem" onClick={dismiss}>×</button>
  </div>;
}

