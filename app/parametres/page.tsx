import Shell from "@/components/Shell";
import { requireCtx } from "@/lib/session";
import { aiEnabled } from "@/lib/ai";
import PedagoForm from "@/components/PedagoForm";
import OrgForm from "@/components/OrgForm";

export default async function Page() {
  const ctx = await requireCtx();
  const Row = ({ k, v }: { k: string; v: string }) => <tr><td className="text-mute">{k}</td><td>{v}</td></tr>;
  return (
    <Shell ctx={ctx}>
      <h1 className="h1 mb-3">Paramètres</h1>
      <div className="card mb-3">
        <div className="h2">Mes entreprises d'entraînement</div>
        <p className="text-sm text-mute mb-2">Créez votre propre entreprise pour pratiquer : les 5 journaux (achats, ventes, banque, caisse, opérations diverses) et l'exercice sont créés automatiquement, avec le plan comptable complet. Vous en êtes l'administrateur.</p>
        <div className="grid md:grid-cols-2 gap-3">
          <OrgForm />
          <div>
            <div className="lbl">Vos entreprises ({ctx.orgs.length})</div>
            <ul className="text-sm space-y-1">{ctx.orgs.map((o) => <li key={o.id}>{o.name}{o.id === ctx.orgId && <span className="badge b-ok ml-2">sélectionnée</span>}</li>)}</ul>
            <p className="text-xs text-mute mt-2">Pour changer d'entreprise, utilisez la liste en haut de l'écran.</p>
          </div>
        </div>
        {(ctx.shared || ctx.guest) && <p className="text-xs text-warn mt-2">{ctx.shared
          ? "Vous utilisez le compte démo commun. En créant une entreprise, un espace personnel est créé pour ce navigateur : vous seul verrez vos entreprises."
          : "Espace personnel sans mot de passe, lié à ce navigateur. Utilisez toujours le même navigateur, n'effacez pas ses cookies et n'utilisez pas « Quitter », sinon vous perdrez l'accès à vos entreprises."}</p>}
      </div>
      <div className="grid md:grid-cols-2 gap-3">
        <div className="card"><div className="h2">Entreprise</div><table className="tbl"><tbody>
          <Row k="Nom" v={ctx.orgName} /><Row k="Votre rôle" v={ctx.role} /><Row k="Utilisateur" v={`${ctx.userName} (${ctx.email})`} />
          {Object.entries(ctx.settings).map(([k, v]) => <Row key={k} k={k} v={String(v)} />)}
        </tbody></table></div>
        {(ctx.role === "ADMIN" || ctx.role === "TRAINER") && <div className="card"><div className="h2">Coordonnées pédagogiques</div><PedagoForm init={{ filiere: ctx.settings.filiere ?? "", efp: ctx.settings.efp ?? "", annee: ctx.settings.annee ?? "" }} /></div>}
        <div className="card"><div className="h2">Exercices</div><ul className="text-sm space-y-1">{ctx.fiscalYears.map((f) => <li key={f.id}>{f.label} <span className={`badge ${f.status === "OPEN" ? "b-ok" : "b-warn"}`}>{f.status === "OPEN" ? "ouvert" : "clôturé"}</span></li>)}</ul></div>
        <div className="card"><div className="h2">Intelligence artificielle</div>
          <p className="text-sm">{aiEnabled() ? "Active (clé API présente et partage de données autorisé)." : "Désactivée : le moteur déterministe, le journal et le plan comptable restent disponibles."}</p>
          <p className="text-xs text-mute mt-1">Configuration via .env : ANTHROPIC_API_KEY, AI_ALLOW_DATA_SHARING.</p></div>
      </div>
    </Shell>
  );
}
