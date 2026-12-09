import type { Metadata } from "next";
import { Manifesto } from "@/components/Manifesto";

export const metadata: Metadata = {
  title: "Keyframes",
  description: "How I make an animation: fourteen decisions, in the order I make them.",
};

export default function Page() {
  return <Manifesto />;
}
