// Demo fallback data captured from a live run (target = Arvest Bank, CERT 8728).
// Used only when the backend is unreachable or synthesis is unavailable; the UI
// labels it clearly as illustrative. The live endpoints remain the primary path.

import resolveJson from "./demo/resolve.json";
import peersetJson from "./demo/peerset.json";
import comparisonJson from "./demo/comparison.json";
import takeawaysJson from "./demo/takeaways.json";
import type {
  TargetSummary,
  PeerSetResponse,
  ComparisonResponse,
  AnalyticalTakeaways,
} from "./api";

export const demoTarget = resolveJson as unknown as TargetSummary;
export const demoPeerSet = peersetJson as unknown as PeerSetResponse;
export const demoComparison = comparisonJson as unknown as ComparisonResponse;
export const demoTakeaways = takeawaysJson as unknown as AnalyticalTakeaways;
