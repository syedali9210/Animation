import type { Metadata } from "next";
import { AI } from "@/lib/features";
import { RulesPage } from "@/components/RulesPage";

export const metadata: Metadata = {
  title: "Rules",
  description: AI ? "Six rules every piece follows, and the same six the agent is given." : "Six rules every piece follows.",
};

export default function Page() {
  return <RulesPage />;
}
