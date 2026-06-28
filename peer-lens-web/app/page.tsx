"use client";

import { useCallback, useEffect, useState } from "react";
import {
  buildPeerSet,
  runComparison,
  synthesize,
  BackendUnreachable,
  type TargetSummary,
  type PeerSetResponse,
  type ComparisonResponse,
  type AnalyticalTakeaways,
} from "@/lib/api";
import { demoTarget, demoPeerSet, demoComparison, demoTakeaways } from "@/lib/fixtures";
import { Eyebrow } from "@/components/Eyebrow";
import { ThemeToggle } from "@/components/ThemeToggle";
import { StageRail, type StageKey, type StageState } from "@/components/StageRail";
import { TargetPicker } from "@/components/TargetPicker";
import { ScopeControls, type Scope } from "@/components/ScopeControls";
import { PeerSetReview } from "@/components/PeerSetReview";
import { Dashboard } from "@/components/Dashboard";
import { formatUsd000 } from "@/lib/metrics";

const INITIAL_SCOPE: Scope = {
  count: 11,
  band_low: 0.5,
  band_high: 2.0,
  include_certs: [],
  exclude_certs: [],
};

export default function Page() {
  const [dir, setDir] = useState<"B" | "A">("B");
  const [target, setTarget] = useState<TargetSummary | null>(null);
  const [scope, setScope] = useState<Scope>(INITIAL_SCOPE);
  const [peerSet, setPeerSet] = useState<PeerSetResponse | null>(null);
  const [comparison, setComparison] = useState<ComparisonResponse | null>(null);
  const [takeaways, setTakeaways] = useState<AnalyticalTakeaways | null>(null);

  const [buildingPeers, setBuildingPeers] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [synthLoading, setSynthLoading] = useState(false);

  const [peerError, setPeerError] = useState<string | null>(null);
  const [compError, setCompError] = useState<string | null>(null);
  const [synthError, setSynthError] = useState<string | null>(null);
  const [demo, setDemo] = useState(false);

  // apply theme
  useEffect(() => {
    const d = dir === "B" ? "B" : "A";
    document.documentElement.dataset.direction = d;
    document.body.dataset.direction = d;
  }, [dir]);

  const enterDemo = useCallback(() => {
    setDemo(true);
    setTarget(demoTarget);
    setPeerSet(demoPeerSet);
    setComparison(demoComparison);
    setTakeaways(demoTakeaways);
    setSynthLoading(false);
    setPeerError(null);
    setCompError(null);
    setSynthError(null);
  }, []);

  const doBuildPeers = useCallback(
    async (t: TargetSummary, s: Scope) => {
      setBuildingPeers(true);
      setPeerError(null);
      try {
        const ps = await buildPeerSet({
          target_cert: t.cert,
          count: s.count,
          band_low: s.band_low,
          band_high: s.band_high,
          include_certs: s.include_certs,
          exclude_certs: s.exclude_certs,
        });
        setPeerSet(ps);
        setComparison(null);
        setTakeaways(null);
      } catch (e) {
        if (e instanceof BackendUnreachable) {
          enterDemo();
        } else {
          setPeerError(e instanceof Error ? e.message : String(e));
        }
      } finally {
        setBuildingPeers(false);
      }
    },
    [enterDemo],
  );

  const onResolved = useCallback(
    (t: TargetSummary) => {
      setTarget(t);
      setScope(INITIAL_SCOPE);
      setPeerSet(null);
      setComparison(null);
      setTakeaways(null);
      setDemo(false);
      void doBuildPeers(t, INITIAL_SCOPE);
    },
    [doBuildPeers],
  );

  const runSynthesis = useCallback(
    async (t: TargetSummary, comp: ComparisonResponse, peerNames: string[]) => {
      setSynthLoading(true);
      setSynthError(null);
      setTakeaways(null);
      try {
        const out = await synthesize({
          target: t,
          stats: comp.stats,
          peer_names: peerNames,
          as_of: comp.as_of ?? undefined,
        });
        setTakeaways(out);
      } catch (e) {
        if (e instanceof BackendUnreachable) {
          setTakeaways(demoTakeaways);
          setDemo(true);
        } else {
          setSynthError(e instanceof Error ? e.message : String(e));
        }
      } finally {
        setSynthLoading(false);
      }
    },
    [],
  );

  const onRunComparison = useCallback(async () => {
    if (!target || !peerSet) return;
    setComparing(true);
    setCompError(null);
    try {
      const certs = peerSet.peers.map((p) => p.cert);
      const comp = await runComparison({ target_cert: target.cert, peer_certs: certs });
      setComparison(comp);
      window.scrollTo({ top: 0, behavior: "smooth" });
      // peer names for synthesis: prefer computed records, fall back to the peer set.
      const recNames = (comp.records ?? []).filter((r) => !r.is_target).map((r) => r.name ?? r.cert);
      const peerNames = recNames.length ? recNames : peerSet.peers.map((p) => p.name ?? p.cert);
      void runSynthesis(target, comp, peerNames);
    } catch (e) {
      if (e instanceof BackendUnreachable) {
        enterDemo();
      } else {
        setCompError(e instanceof Error ? e.message : String(e));
      }
    } finally {
      setComparing(false);
    }
  }, [target, peerSet, runSynthesis, enterDemo]);

  const onRemovePeer = useCallback(
    (cert: string) => {
      if (!target) return;
      const s: Scope = {
        ...scope,
        exclude_certs: Array.from(new Set([...scope.exclude_certs, cert])),
        include_certs: scope.include_certs.filter((c) => c !== cert),
      };
      setScope(s);
      void doBuildPeers(target, s);
    },
    [target, scope, doBuildPeers],
  );

  const onAddOutlier = useCallback(
    (cert: string) => {
      if (!target) return;
      const s: Scope = {
        ...scope,
        include_certs: Array.from(new Set([...scope.include_certs, cert])),
        exclude_certs: scope.exclude_certs.filter((c) => c !== cert),
      };
      setScope(s);
      void doBuildPeers(target, s);
    },
    [target, scope, doBuildPeers],
  );

  const reset = useCallback(() => {
    setTarget(null);
    setScope(INITIAL_SCOPE);
    setPeerSet(null);
    setComparison(null);
    setTakeaways(null);
    setDemo(false);
    setPeerError(null);
    setCompError(null);
    setSynthError(null);
  }, []);

  const stageStates: Record<StageKey, StageState> = {
    target: target ? "done" : "active",
    scope: !target ? "todo" : peerSet ? "done" : "active",
    peers: !peerSet ? "todo" : comparison ? "done" : "active",
    comparison: comparison ? "done" : peerSet ? "active" : "todo",
    analysis: takeaways ? "done" : comparison ? "active" : "todo",
  };

  return (
    <div className="pl-app">
      <header className="pl-header">
        <div className="pl-wrap pl-header-row">
          <div className="pl-brand">
            <div className="pl-brand-mark">◆</div>
            <div>
              <div className="pl-brand-title">
                Peer Lens<span className="pl-serif" style={{ fontSize: 15, marginLeft: 6 }}>.</span>
              </div>
              <div className="pl-brand-sub">FDIC peer analysis</div>
            </div>
          </div>
          <div className="pl-header-controls">
            <span className={`pl-pill ${demo ? "warn" : ""}`}>
              <span className="pl-dotlive" />
              {demo ? "Demo data" : "Live · FDIC"}
            </span>
            <ThemeToggle dir={dir} onChange={setDir} />
          </div>
        </div>
      </header>

      <main className="pl-main">
        <div className="pl-wrap">
          <StageRail states={stageStates} />

          {!comparison ? (
            <>
              {!target ? (
                <section className="pl-hero">
                  <Eyebrow op="OP_01">Financial intelligence · benchmarked</Eyebrow>
                  <h1>
                    Read a bank against <span className="pl-serif">a fair peer set.</span>
                  </h1>
                  <p className="lede">
                    Pick a U.S. bank. Peer Lens builds a defensible ~11-bank peer group from FDIC regulatory
                    data, compares it across 44 metrics, and writes CFO-grade takeaways — every number traces
                    back to the Call Report.
                  </p>
                  <TargetPicker onResolved={onResolved} onError={() => enterDemo()} />
                  <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
                    <button className="ace-button-secondary" onClick={enterDemo}>
                      Or explore the demo · Arvest Bank →
                    </button>
                    <span className="pl-muted" style={{ fontSize: 12.5 }}>
                      Examples: Arvest, Renasant, Simmons, Cadence (CERT 8728)
                    </span>
                  </div>
                </section>
              ) : (
                <div style={{ marginTop: 22, display: "grid", gap: 18 }}>
                  <ScopeControls
                    target={target}
                    scope={scope}
                    onChange={setScope}
                    onBuild={() => doBuildPeers(target, scope)}
                    building={buildingPeers}
                  />
                  {peerError ? <div className="pl-error">{peerError}</div> : null}
                  {peerSet ? (
                    <PeerSetReview
                      peerSet={peerSet}
                      busy={buildingPeers || comparing}
                      onRemovePeer={onRemovePeer}
                      onAddOutlier={onAddOutlier}
                      onRun={onRunComparison}
                    />
                  ) : buildingPeers ? (
                    <div className="pl-card" style={{ display: "flex", gap: 12, alignItems: "center" }}>
                      <span className="pl-spinner" /> <span className="pl-muted">Building peer set from FDIC…</span>
                    </div>
                  ) : null}
                  {compError ? <div className="pl-error">{compError}</div> : null}
                  <div>
                    <button className="ace-button-secondary" onClick={reset}>
                      ← Start over
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div style={{ marginTop: 16 }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 12,
                  marginBottom: 8,
                }}
              >
                <span className="pl-mono pl-muted" style={{ fontSize: 12 }}>
                  {target?.name} · CERT {target?.cert} ·{" "}
                  {target ? formatUsd000(target["assets_$000"]) : ""}
                </span>
                <button className="ace-button-secondary" onClick={reset}>
                  ← New analysis
                </button>
              </div>
              <Dashboard
                comparison={comparison}
                takeaways={takeaways}
                takeawaysLoading={synthLoading}
                takeawaysError={synthError}
                demo={demo}
                dark={dir === "B"}
              />
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
