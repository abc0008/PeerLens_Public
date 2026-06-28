// Typed API client. Shapes come from the generated OpenAPI types (lib/types.ts);
// we only alias them here so components never hand-write the backend contract.
//
// All calls go through the Next.js route handlers under /api/* (same-origin),
// which proxy to the FastAPI backend server-side. The browser never talks to the
// backend, FDIC, or Anthropic directly.

import type { components } from "./types";

export type TargetSummary = components["schemas"]["TargetSummary"];
export type PeerBank = components["schemas"]["PeerBank"];
export type DroppedOutlier = components["schemas"]["DroppedOutlier"];
export type PeerSetResponse = components["schemas"]["PeerSetResponse"];
export type MetricStat = components["schemas"]["MetricStat"];
export type BankRecord = components["schemas"]["BankRecord"];
export type ComparisonResponse = components["schemas"]["ComparisonResponse"];
export type TrendPoint = components["schemas"]["TrendPoint"];
export type AnalyticalTakeaways = components["schemas"]["AnalyticalTakeaways"];
export type Finding = components["schemas"]["Finding"];
export type WatchItem = components["schemas"]["WatchItem"];
export type ChartSpec = components["schemas"]["ChartSpec"];
export type PeerSetRequest = components["schemas"]["PeerSetRequest"];
export type ComparisonRequest = components["schemas"]["ComparisonRequest"];
export type SynthesizeRequest = components["schemas"]["SynthesizeRequest"];

// 409 disambiguation payload is an HTTPException detail, not a response_model, so
// it isn't in the generated schema. Define it from the pieces that are.
export interface AmbiguousTarget {
  detail: "ambiguous_target";
  name: string;
  candidates: TargetSummary[];
}

export class BackendUnreachable extends Error {
  constructor(msg = "backend_unreachable") {
    super(msg);
    this.name = "BackendUnreachable";
  }
}

async function postProxy<T>(path: string, body: unknown): Promise<{ status: number; data: T }> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch (e) {
    throw new BackendUnreachable(String(e));
  }
  let data: unknown = null;
  const text = await res.text();
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: "bad_json", raw: text };
  }
  if (res.status === 503 && (data as { error?: string })?.error === "backend_unreachable") {
    throw new BackendUnreachable();
  }
  return { status: res.status, data: data as T };
}

// ---- Stage A: resolve target ----------------------------------------------

export type ResolveResult =
  | { kind: "ok"; target: TargetSummary }
  | { kind: "ambiguous"; name: string; candidates: TargetSummary[] }
  | { kind: "error"; status: number; message: string };

export async function resolveTarget(req: {
  cert?: string;
  name?: string;
  auto_pick_largest?: boolean;
}): Promise<ResolveResult> {
  const { status, data } = await postProxy<TargetSummary | { detail: AmbiguousTarget | string }>(
    "/api/resolve-target",
    req,
  );
  if (status === 200) return { kind: "ok", target: data as TargetSummary };
  if (status === 409) {
    const detail = (data as { detail: AmbiguousTarget }).detail;
    return { kind: "ambiguous", name: detail.name, candidates: detail.candidates };
  }
  const message = readDetail(data) ?? `Resolve failed (HTTP ${status})`;
  return { kind: "error", status, message };
}

export async function buildPeerSet(req: PeerSetRequest): Promise<PeerSetResponse> {
  const { status, data } = await postProxy<PeerSetResponse>("/api/peer-set", req);
  if (status !== 200) throw new Error(readDetail(data) ?? `Peer set failed (HTTP ${status})`);
  return data;
}

export async function runComparison(req: ComparisonRequest): Promise<ComparisonResponse> {
  const { status, data } = await postProxy<ComparisonResponse>("/api/comparison", req);
  if (status !== 200) throw new Error(readDetail(data) ?? `Comparison failed (HTTP ${status})`);
  return data;
}

export async function synthesize(req: SynthesizeRequest): Promise<AnalyticalTakeaways> {
  const { status, data } = await postProxy<AnalyticalTakeaways>("/api/synthesize", req);
  if (status !== 200) throw new Error(readDetail(data) ?? `Synthesis failed (HTTP ${status})`);
  return data;
}

function readDetail(data: unknown): string | null {
  const d = (data as { detail?: unknown; error?: string })?.detail;
  if (typeof d === "string") return d;
  if (typeof (data as { error?: string })?.error === "string") {
    return (data as { error: string }).error;
  }
  return null;
}

// Convenience accessors for alias keys (so components don't repeat the bracket form).
export const assetsOf = (b: { "assets_$000": number }): number => b["assets_$000"];
export const percentileOf = (s: MetricStat): number | null =>
  s.target_percentile_vs_peers ?? null;
