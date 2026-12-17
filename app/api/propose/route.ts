import { handle } from "@/lib/api";
import { apiCtx } from "@/lib/session";
import { enrich, toParams, propose } from "@/lib/proposal";
export const POST = (req: Request) => handle(async () => { await apiCtx(); const { params } = await req.json(); return enrich(propose(toParams(params))); });
