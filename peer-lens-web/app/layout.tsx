import type { Metadata } from "next";
import "./globals.css";
import "./ace-brand.css";
import "./peer-lens.css";

export const metadata: Metadata = {
  title: "Peer Lens — Bank peer analysis",
  description:
    "Pick a U.S. bank, build a defensible peer set from FDIC regulatory data, and read CFO-grade analytical takeaways.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // Cove (dark) is the default app theme; the toggle flips data-direction.
  return (
    <html lang="en" className="ace-hub-theme" data-direction="B" suppressHydrationWarning>
      <body className="ace-hub-theme" data-direction="B" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
