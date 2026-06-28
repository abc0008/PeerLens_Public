"use client";

import { useState } from "react";
import type { TargetSummary } from "@/lib/api";
import { formatUsd000 } from "@/lib/metrics";
import { Eyebrow } from "./Eyebrow";

export interface Scope {
  count: number;
  band_low: number;
  band_high: number;
  include_certs: string[];
  exclude_certs: string[];
}

export function ScopeControls({
  target,
  scope,
  onChange,
  onBuild,
  building,
}: {
  target: TargetSummary;
  scope: Scope;
  onChange: (s: Scope) => void;
  onBuild: () => void;
  building: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="pl-card pl-reveal">
      <Eyebrow op="OP_02">Confirm scope</Eyebrow>
      <div style={{ marginTop: 12, display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 16 }}>
        <div>
          <div style={{ fontSize: 22, fontWeight: 600, letterSpacing: "-0.02em" }}>{target.name}</div>
          <div className="pl-mono pl-muted" style={{ fontSize: 12, marginTop: 4 }}>
            CERT {target.cert} · {formatUsd000(target["assets_$000"])} ·{" "}
            {target.specialization ?? "—"} · Fed {target.fed_district ?? "—"}
            {target.fed_district_name ? ` (${target.fed_district_name})` : ""}
          </div>
        </div>
      </div>

      <div className="pl-control-row" style={{ marginTop: 18 }}>
        <div className="pl-field">
          <label>Peer count</label>
          <div className="pl-step">
            <button type="button" onClick={() => onChange({ ...scope, count: Math.max(2, scope.count - 1) })}>
              −
            </button>
            <span className="val">{scope.count}</span>
            <button type="button" onClick={() => onChange({ ...scope, count: Math.min(20, scope.count + 1) })}>
              +
            </button>
          </div>
        </div>
        <button
          className="ace-button-primary"
          style={{ height: 38, alignSelf: "end", minWidth: 150 }}
          onClick={onBuild}
          disabled={building}
        >
          {building ? <span className="pl-spinner" /> : "Build peer set →"}
        </button>
      </div>

      <details className="pl-disclosure" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
        <summary>{open ? "− advanced" : "+ advanced (asset band)"}</summary>
        <div className="pl-control-row" style={{ marginTop: 12 }}>
          <div className="pl-field">
            <label>Band low (× assets)</label>
            <input
              className="ace-input"
              style={{ width: 110 }}
              type="number"
              step="0.1"
              min="0.1"
              value={scope.band_low}
              onChange={(e) => onChange({ ...scope, band_low: Number(e.target.value) || 0.5 })}
            />
          </div>
          <div className="pl-field">
            <label>Band high (× assets)</label>
            <input
              className="ace-input"
              style={{ width: 110 }}
              type="number"
              step="0.1"
              min="0.2"
              value={scope.band_high}
              onChange={(e) => onChange({ ...scope, band_high: Number(e.target.value) || 2.0 })}
            />
          </div>
          <div className="pl-muted" style={{ fontSize: 12, maxWidth: 280, alignSelf: "end" }}>
            Candidates are screened to {scope.band_low}×–{scope.band_high}× the target&apos;s assets, then
            ranked by business-model + region + proximity.
          </div>
        </div>
      </details>
    </div>
  );
}
