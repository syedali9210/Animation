import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AI } from "@/lib/features";
import { SPECS, specById } from "@/specs";

interface Props { params: Promise<{ id: string }> }

export const dynamicParams = false;
export const generateStaticParams = () => SPECS.map((s) => ({ id: s.id }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const spec = specById((await params).id);
  return spec ? { title: spec.name, description: `${spec.tagline}. ${AI ? "Tune it by hand or ask the agent." : "Tune it and take it apart."}` } : {};
}

export default async function Page({ params }: Props) {
  if (!specById((await params).id)) notFound();
  return null;
}
