export type StageKey = "target" | "scope" | "peers" | "comparison" | "analysis";
export type StageState = "todo" | "active" | "done";

const STEPS: { key: StageKey; label: string }[] = [
  { key: "target", label: "Target" },
  { key: "scope", label: "Scope" },
  { key: "peers", label: "Peer set" },
  { key: "comparison", label: "Comparison" },
  { key: "analysis", label: "Takeaways" },
];

export function StageRail({ states }: { states: Record<StageKey, StageState> }) {
  return (
    <div className="pl-rail">
      {STEPS.map((s, i) => (
        <span key={s.key} style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <span className="pl-rail-step" data-state={states[s.key]}>
            <span className="n">{i + 1}</span>
            {s.label}
          </span>
          {i < STEPS.length - 1 ? <span className="pl-rail-sep">/</span> : null}
        </span>
      ))}
    </div>
  );
}
