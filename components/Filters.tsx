import PrintBtn from "./PrintBtn";
export function Filters({ action, v, fields }: { action: string; v: Record<string, string | undefined>; fields: ("from" | "to" | "journal" | "account" | "q" | "status")[] }) {
  const L: Record<string, string> = { from: "Du", to: "Au", journal: "Journal", account: "Compte (préfixe)", q: "Pièce / libellé", status: "Statut" };
  return (
    <form action={action} className="card flex flex-wrap gap-2 items-end no-print">
      {fields.map((f) => (
        <div key={f}><label className="lbl" htmlFor={f}>{L[f]}</label>
          {f === "journal" ? <select id={f} name={f} className="input" defaultValue={v[f] ?? ""}><option value="">Tous</option>{[["ACH", "Achats"], ["VTE", "Ventes"], ["BQ", "Banque"], ["CAI", "Caisse"], ["OD", "Opérations diverses"]].map(([c, l]) => <option key={c} value={c}>{c} — {l}</option>)}</select>
            : f === "status" ? <select id={f} name={f} className="input" defaultValue={v[f] ?? "ALL"}><option value="ALL">Tous</option><option value="VALIDATED">Validées</option><option value="DRAFT">Provisoires</option></select>
              : <input id={f} name={f} className="input" type={f === "from" || f === "to" ? "date" : "text"} defaultValue={v[f] ?? ""} />}</div>
      ))}
      <button className="btn btn-primary">Filtrer</button>
    </form>
  );
}
export function ExportLinks({ kind, qs }: { kind: string; qs: string }) {
  return <div className="flex gap-2 no-print">{["xlsx", "pdf", "csv"].map((f) => <a key={f} className="btn" href={`/api/export/${kind}?format=${f}&${qs}`}>Exporter {f.toUpperCase()}</a>)}<PrintBtn /></div>;
}
