"use client";

import type { AnalyticalTakeaways } from "@/lib/api";
import { Eyebrow } from "./Eyebrow";

function Headline({ text }: { text: string }) {
  // Brand pattern: the emotional beat after the last em-dash renders as the
  // Fraunces italic accent phrase.
  const idx = text.lastIndexOf("—");
  if (idx > 0 && idx < text.length - 2) {
    return (
      <div className="pl-headline">
        {text.slice(0, idx + 1)} <span className="em">{text.slice(idx + 1).trim()}</span>
      </div>
    );
  }
  return <div className="pl-headline">{text}</div>;
}

export function TakeawaysPanel({
  takeaways,
  loading,
  error,
  demo,
}: {
  takeaways: AnalyticalTakeaways | null;
  loading: boolean;
  error: string | null;
  demo?: boolean;
}) {
  return (
    <div className="pl-card pl-reveal">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <Eyebrow op="OP_05">Analytical takeaways</Eyebrow>
        {demo && takeaways ? <span className="pl-pill warn"><span className="tag">Illustrative</span></span> : null}
      </div>

      {loading ? (
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 18 }}>
          <span className="pl-spinner" />
          <span className="pl-muted">
            Synthesizing CFO-grade takeaways from the computed stats — Sonnet executor, ~30–60s…
          </span>
        </div>
      ) : null}

      {error && !loading ? (
        <div className="pl-error" style={{ marginTop: 16 }}>
          Couldn&apos;t generate takeaways: {error}
          <div className="pl-muted" style={{ marginTop: 4, fontSize: 12 }}>
            The charts below are driven entirely by the computed FDIC comparison and remain valid.
          </div>
        </div>
      ) : null}

      {takeaways && !loading ? (
        <div className="pl-takeaways" style={{ marginTop: 16 }}>
          <Headline text={takeaways.headline} />

          <div>
            {takeaways.findings.map((f, i) => (
              <div className="pl-finding" key={i}>
                <div className="claim">{f.claim}</div>
                <div className="mech">{f.mechanism}</div>
                <div className="pl-figs">
                  {f.figures.map((fig, j) => (
                    <span className="pl-fig" key={j}>
                      {fig}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {takeaways.watch_items.length > 0 ? (
            <div>
              <Eyebrow>Watch items</Eyebrow>
              <div className="pl-watch" style={{ marginTop: 10 }}>
                {takeaways.watch_items.map((w, i) => (
                  <div className="pl-watch-item" key={i}>
                    <div className="lbl">{w.label}</div>
                    <div className="rat">{w.rationale}</div>
                    <div className="pl-figs">
                      {w.figures.map((fig, j) => (
                        <span className="pl-fig" key={j}>
                          {fig}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {takeaways.caveats.length > 0 ? (
            <div>
              <Eyebrow>Caveats</Eyebrow>
              <ul className="pl-caveats" style={{ marginTop: 10 }}>
                {takeaways.caveats.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
