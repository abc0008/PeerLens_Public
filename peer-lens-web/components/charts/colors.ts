// Chart colors. Gold is the target; peers are neutral slate. Grid/axis adapt to
// Cove (dark) vs Meadow (light). Hex values mirror tokens/dataviz.css.

export interface ChartColors {
  target: string;
  targetSoft: string;
  peer: string;
  peerSoft: string;
  good: string;
  bad: string;
  grid: string;
  axis: string;
  median: string;
  text: string;
}

export function chartColors(dark: boolean): ChartColors {
  return {
    target: "#ffac03",
    targetSoft: "rgba(255,172,3,0.22)",
    peer: dark ? "#8ea3bd" : "#6b7c93",
    peerSoft: dark ? "rgba(142,163,189,0.45)" : "rgba(107,124,147,0.40)",
    good: "#2f9e6e",
    bad: "#d9534f",
    grid: dark ? "rgba(235,235,235,0.12)" : "rgba(17,17,17,0.10)",
    axis: dark ? "rgba(235,235,235,0.45)" : "rgba(17,17,17,0.45)",
    median: dark ? "rgba(235,235,235,0.55)" : "rgba(17,17,17,0.42)",
    text: dark ? "#ebebeb" : "#111111",
  };
}
