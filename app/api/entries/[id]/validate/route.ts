import { handle } from "@/lib/api";
import { apiCtx } from "@/lib/session";
import { validateEntry, deleteDraft } from "@/lib/ledger";
export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) => handle(async () => { const ctx = await apiCtx(); const { id } = await params; const b = await req.json().catch(() => ({})); return validateEntry(ctx, id, { allowDuplicate: !!b.allowDuplicate }); });
export const DELETE = (_: Request, { params }: { params: Promise<{ id: string }> }) => handle(async () => { const ctx = await apiCtx(); await deleteDraft(ctx, (await params).id); return { ok: true }; });
