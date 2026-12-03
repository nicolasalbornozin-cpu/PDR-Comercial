import {searchName, SheetRecord, SheetMetrics} from '../services/individualSheetParser';

interface ScopeWorker {id:string;rut?:string|null;active?:boolean;name:string;display_name?:string|null;aliases?:string[];role:string;team_name?:string|null}
interface UploadRow {worker_id:string;source_row:number;metrics:SheetMetrics}

export function matchHomeTotal(row: SheetRecord, workers: ScopeWorker[]): ScopeWorker[] {
  const key = (name:unknown) => searchName(name).replace(/^manuelo\b/, 'manuel').replace(/\bguissela\b/g,'guisela');
  const tokens = key(row.name).split(' ');
  if (tokens.length < 2) return [];
  // The Jefes summary can include the channel director/commercial manager.
  // Match against their existing roster identity; never assign a role from Excel.
  const roles = row.role === 'sales_manager' ? ['sales_manager','sales_director','commercial_manager'] : [row.role];
  const current = workers.filter(w => roles.includes(w.role) && [w.name,w.display_name,...(w.aliases??[])].some(name => {
    const words = new Set(key(name).split(' '));
    return tokens.every(token => words.has(token));
  }));
  // Once the roster includes a coordinator, an archived team placeholder
  // without a RUT must not take precedence over that person's roster identity.
  if (current.length > 1) {
    const rosterMatches = current.filter(w => w.rut || w.active !== false);
    if (rosterMatches.length === 1) return rosterMatches;
  }
  if (current.length !== 1 && row.role === 'coordinator' && row.teamName) {
    const teams = workers.filter(w => key(w.team_name) === key(row.teamName));
    if (teams.length === 1) return teams;
  }
  // A historical coordinator may now be a seller. Retain the labelled metric
  // against an exact identity without ever changing their current roster role.
  return current.length ? current : workers.filter(w => row.role==='coordinator' && [w.name,...(w.aliases??[])].some(name=>key(name)===key(row.name)));
}

export function mergeHomeTotals(records: UploadRow[], totals: SheetRecord[] | undefined, workers: ScopeWorker[], skipped?:string[]): UploadRow[] {
  const merged = new Map(records.map(row => [row.worker_id,{...row,metrics:{...row.metrics}}]));
  const seen = new Map<string, SheetRecord>();
  for (const row of totals??[]) {
    const found = matchHomeTotal(row, workers);
    if (found.length===0 && skipped) { skipped.push(row.name); continue; }
    if (found.length !== 1) throw Error(`Totales de Inicio: no hay una identidad única en dotación para ${row.name}.`);
    const id = found[0].id;
    const earlier = seen.get(id);
    // A manager can also appear under their historical role in the same report.
    if (earlier && earlier.role!==row.role && earlier.role==='sales_manager') continue;
    if (earlier?.role === row.role) {
      // The BASE ANUAL lookup can contain extra aliases with no sales.
      if (row.summaryFallback && Object.values(row.values).every(value=>value===0)) continue;
      if (!earlier.summaryFallback || !Object.values(earlier.values).every(value=>value===0)) {
        throw Error(`Totales de Inicio: dos filas corresponden a ${row.name}.`);
      }
    }
    seen.set(id,row);
    const previous = merged.get(id);
    const rankingTeamName = row.role==='coordinator' && !row.summaryFallback ? row.teamName : undefined;
    merged.set(id,{worker_id:id,source_row:previous?.source_row??row.row,metrics:{
      ...previous?.metrics,...row.values,...(rankingTeamName ? {rankingTeamName} : {}),
    }});
  }
  return [...merged.values()];
}
