import Shell from "@/components/Shell";
import Coach from "@/components/Coach";
import { requireCtx } from "@/lib/session";
export default async function Page() { const ctx = await requireCtx(); return <Shell ctx={ctx}><Coach /></Shell>; }
