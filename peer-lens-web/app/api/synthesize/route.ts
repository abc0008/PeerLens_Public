import { proxy } from "@/lib/proxy";

// Synthesis can take 30-60s under load; allow a long server-side budget.
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(req: Request): Promise<Response> {
  return proxy("/synthesize", req);
}
