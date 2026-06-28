"use client";

export function ThemeToggle({
  dir,
  onChange,
}: {
  dir: "B" | "A";
  onChange: (d: "B" | "A") => void;
}) {
  return (
    <div className="pl-theme-toggle" role="group" aria-label="Theme">
      <button className={dir === "B" ? "on" : ""} onClick={() => onChange("B")} type="button">
        Cove
      </button>
      <button className={dir === "A" ? "on" : ""} onClick={() => onChange("A")} type="button">
        Meadow
      </button>
    </div>
  );
}
