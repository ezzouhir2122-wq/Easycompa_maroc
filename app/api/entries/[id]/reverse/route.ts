import { z } from "zod";
import { handle } from "@/lib/api";
import { apiCtx } from "@/lib/session";
import { reverseEntry } from "@/lib/ledger";
export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) => handle(async () => { const ctx = await apiCtx(); const b = z.object({ reason: z.string().min(1), date: z.string().optional() }).parse(await req.json()); return { id: await reverseEntry(ctx, (await params).id, b.reason, b.date) }; });
