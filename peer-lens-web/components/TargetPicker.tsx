"use client";

import { useEffect, useRef, useState } from "react";
import { resolveTarget, type TargetSummary } from "@/lib/api";
import { formatUsd000 } from "@/lib/metrics";

export function TargetPicker({
  onResolved,
  onError,
}: {
  onResolved: (t: TargetSummary) => void;
  onError?: (msg: string) => void;
}) {
  const [q, setQ] = useState("");
  const [suggestions, setSuggestions] = useState<TargetSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [resolving, setResolving] = useState(false);
  const cache = useRef<Map<string, TargetSummary[]>>(new Map());
  const seq = useRef(0);

  const isCert = /^\d+$/.test(q.trim());

  useEffect(() => {
    const term = q.trim();
    if (term.length < 3 || isCert) {
      setSuggestions([]);
      setOpen(isCert && term.length > 0);
      return;
    }
    if (cache.current.has(term.toLowerCase())) {
      setSuggestions(cache.current.get(term.toLowerCase())!);
      setOpen(true);
      return;
    }
    const id = ++seq.current;
    const t = setTimeout(async () => {
      setLoading(true);
      setNote(null);
      try {
        const res = await resolveTarget({ name: term });
        if (id !== seq.current) return;
        if (res.kind === "ok") {
          cache.current.set(term.toLowerCase(), [res.target]);
          setSuggestions([res.target]);
        } else if (res.kind === "ambiguous") {
          cache.current.set(term.toLowerCase(), res.candidates);
          setSuggestions(res.candidates);
        } else {
          setSuggestions([]);
          setNote(res.status === 404 ? "No active institution matches that name." : res.message);
        }
        setActive(0);
        setOpen(true);
      } catch {
        if (id === seq.current) {
          setNote("Backend unreachable — start the API or use the demo.");
          onError?.("backend_unreachable");
        }
      } finally {
        if (id === seq.current) setLoading(false);
      }
    }, 420);
    return () => clearTimeout(t);
  }, [q, isCert, onError]);

  async function resolveByCert(cert: string) {
    setResolving(true);
    setNote(null);
    try {
      const res = await resolveTarget({ cert });
      if (res.kind === "ok") {
        setOpen(false);
        onResolved(res.target);
      } else if (res.kind === "error") {
        setNote(res.message);
      }
    } catch {
      setNote("Backend unreachable — start the API or use the demo.");
      onError?.("backend_unreachable");
    } finally {
      setResolving(false);
    }
  }

  function pick(t: TargetSummary) {
    setQ(t.name ?? "");
    resolveByCert(t.cert);
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const term = q.trim();
    if (!term) return;
    if (isCert) return resolveByCert(term);
    if (suggestions.length > 0) return pick(suggestions[Math.min(active, suggestions.length - 1)]);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!open || suggestions.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, suggestions.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <form className="pl-search" onSubmit={onSubmit} autoComplete="off">
      <div className="pl-suggest">
        <input
          className="ace-input"
          placeholder="Search a U.S. bank by name, or enter an FDIC CERT…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={onKeyDown}
          onFocus={() => suggestions.length > 0 && setOpen(true)}
          aria-label="Target bank"
        />
        {open && (isCert || suggestions.length > 0 || note) ? (
          <div className="pl-suggest-list">
            {isCert ? (
              <div className="pl-suggest-item" onMouseDown={() => resolveByCert(q.trim())}>
                <span className="nm">Resolve CERT {q.trim()}</span>
                <span className="meta">↵</span>
              </div>
            ) : null}
            {suggestions.map((s, i) => (
              <div
                key={s.cert}
                className="pl-suggest-item"
                data-active={i === active}
                onMouseDown={() => pick(s)}
                onMouseEnter={() => setActive(i)}
              >
                <span className="nm">{s.name}</span>
                <span className="meta">
                  {s.state ?? "—"} · CERT {s.cert} · {formatUsd000(s["assets_$000"])}
                </span>
              </div>
            ))}
            {!isCert && suggestions.length === 0 && note ? (
              <div className="pl-suggest-item" style={{ cursor: "default" }}>
                <span className="meta">{note}</span>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
      <button className="ace-button-primary" type="submit" disabled={resolving} style={{ minWidth: 104 }}>
        {resolving || loading ? <span className="pl-spinner" /> : "Resolve →"}
      </button>
    </form>
  );
}
