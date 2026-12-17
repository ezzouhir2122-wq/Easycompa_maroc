import Shell from "@/components/Shell";
import Assistant from "@/components/Assistant";
import { requireCtx } from "@/lib/session";
export default async function Page() { const ctx = await requireCtx(); return <Shell ctx={ctx}><Assistant canValidate={ctx.role === "ADMIN" || ctx.role === "ACCOUNTANT"} /></Shell>; }
