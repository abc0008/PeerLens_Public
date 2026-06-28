"use client";

import type { PeerSetResponse, PeerBank, DroppedOutlier } from "@/lib/api";
import { formatUsd000 } from "@/lib/metrics";
import { Eyebrow } from "./Eyebrow";

function ProximityBar({ score }: { score: number | null | undefined }) {
  // Lower proximity_score = closer. Map to a 0..100% fill (closer = fuller).
  if (score === null || score === undefined) return <span className="pl-mono pl-muted">—</span>;
  const fill = Math.max(6, Math.min(100, 100 - Math.min(score, 1) * 100));
  return (
    <span className="pl-prox" title={`proximity ${score.toFixed(3)} (lower = closer)`}>
      <span className="bar">
        <i style={{ width: `${fill}%` }} />
      </span>
      {score.toFixed(3)}
    </span>
  );
}

export function PeerSetReview({
  peerSet,
  busy,
  onRemovePeer,
  onAddOutlier,
  onRun,
}: {
  peerSet: PeerSetResponse;
  busy: boolean;
  onRemovePeer: (cert: string) => void;
  onAddOutlier: (cert: string) => void;
  onRun: () => void;
}) {
  const peers: PeerBank[] = peerSet.peers;
  const dropped: DroppedOutlier[] = peerSet.dropped_outliers ?? [];

  return (
    <div className="pl-section pl-reveal">
      <div className="pl-section-head">
        <div>
          <Eyebrow op="OP_03">Proposed peer set</Eyebrow>
          <h2>{peers.length} peers around {peerSet.target.name}</h2>
          <div className="sub">
            Each member is screened by asset band and business model, then ranked by Fed-region and
            proximity. Drop a member to backfill the next-closest bank, or pull a screened-out bank back in.
          </div>
        </div>
        <button className="ace-button-primary" style={{ minWidth: 190 }} onClick={onRun} disabled={busy}>
          {busy ? <span className="pl-spinner" /> : `Run comparison · ${peers.length + 1} banks →`}
        </button>
      </div>

      <div className="pl-card flush">
        <div className="pl-peers">
          <div className="pl-peer is-target">
            <div className="nm">
              <span className="tagt">Target</span>
              {peerSet.target.name}
            </div>
            <div className="reason pl-mono">
              CERT {peerSet.target.cert} · {peerSet.target.specialization ?? "—"} · Fed{" "}
              {peerSet.target.fed_district ?? "—"}
            </div>
            <div className="stat-cell">
              <span className="assets">{formatUsd000(peerSet.target["assets_$000"])}</span>
              <span style={{ width: 28 }} />
            </div>
          </div>

          {peers.map((p) => (
            <div className="pl-peer" key={p.cert}>
              <div className="nm">
                {p.name}
                {p.forced_by_user ? <span className="tagt" style={{ background: "var(--ace-warning)" }}>Forced</span> : null}
              </div>
              <div className="reason">{p.selection_reason ?? "—"}</div>
              <div className="stat-cell">
                <ProximityBar score={p.proximity_score} />
                <span className="assets">{formatUsd000(p["assets_$000"])}</span>
                <button
                  className="pl-iconbtn"
                  title="Remove (backfills next-closest peer)"
                  onClick={() => onRemovePeer(p.cert)}
                  disabled={busy}
                >
                  ×
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {dropped.length > 0 ? (
        <div className="pl-tray">
          <h4>Screened out · {dropped.length}</h4>
          {dropped.map((d) => (
            <div className="pl-peer" key={d.cert}>
              <div className="nm">{d.name}</div>
              <div className="reason">{d.dropped_reason ?? "atypical business model"}</div>
              <div className="stat-cell">
                <span className="assets">{formatUsd000(d["assets_$000"])}</span>
                <button
                  className="pl-iconbtn add"
                  title="Pull back into the peer set"
                  onClick={() => onAddOutlier(d.cert)}
                  disabled={busy}
                >
                  +
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
