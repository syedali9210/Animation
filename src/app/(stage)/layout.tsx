import type { ReactNode } from "react";
import { Studio } from "@/components/playground/Studio";

/** One room for every piece. The pages under it only carry the address and the title. */
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <>
      <Studio />
      {children}
    </>
  );
}
