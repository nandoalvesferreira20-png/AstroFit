
import { addLog } from "../services/nutrition";

export function registerConsumption(commit,record,message="Refeição registrada.") {
  return commit(current=>addLog(current,record),message,
    current=>({...current,logs:current.logs.filter(entry=>entry.id!==record.id)}));
}

