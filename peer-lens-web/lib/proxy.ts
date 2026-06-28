// Server-only proxy helper used by the /api/* route handlers. Keeps the backend
// origin and any secrets server-side; the browser only ever calls same-origin.

const BASE = process.env.PEER_LENS_API_URL || "http://localhost:8000";

export async function proxy(path: string, req: Request): Promise<Response> {
  let body = "{}";
  try {
    body = await req.text();
  } catch {
    /* empty body */
  }
  try {
    const upstream = await fetch(`${BASE}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      cache: "no-store",
    });
    const text = await upstream.text();
    return new Response(text, {
      status: upstream.status,
      headers: { "content-type": "application/json" },
    });
  } catch (e) {
    return new Response(
      JSON.stringify({ error: "backend_unreachable", detail: String(e), base: BASE }),
      { status: 503, headers: { "content-type": "application/json" } },
    );
  }
}
