import Shell from "@/components/Shell";
import NewEntry from "@/components/NewEntry";
import { requireCtx } from "@/lib/session";
import { OPS } from "@/lib/engine/ops";
export default async function Page() {
  const ctx = await requireCtx();
  const ops = OPS.map(({ kind, family, title, description, fields }) => ({ kind, family, title, description, fields }));
  return <Shell ctx={ctx}><NewEntry ops={ops} canValidate={ctx.role === "ADMIN" || ctx.role === "ACCOUNTANT"} /></Shell>;
}
