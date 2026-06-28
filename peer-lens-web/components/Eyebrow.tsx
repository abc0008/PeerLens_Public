export function Eyebrow({ op, children }: { op?: string; children: React.ReactNode }) {
  return (
    <span className="pl-eyebrow">
      {op ? <span className="op">{op}</span> : null}
      <span>{children}</span>
    </span>
  );
}
