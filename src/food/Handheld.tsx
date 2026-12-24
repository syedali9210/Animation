import type { ReactNode } from "react";

/** A phone with a film on its screen. The film already has the clock and the island in it. It's as tall as what it's put in. */
export function Handheld({ children }: { children: ReactNode }) {
  return (
    <div className="relative aspect-[384/807] h-full max-w-full rounded-[17.5%/8.3%] bg-[#08070a] p-[3.1%] shadow-[inset_0_0_0_1.5px_#77747e,inset_0_0_0_3px_#2c2a30]">
      <div className="size-full overflow-hidden rounded-[15.3%/7%] bg-[#a80f1c]">{children}</div>
    </div>
  );
}
