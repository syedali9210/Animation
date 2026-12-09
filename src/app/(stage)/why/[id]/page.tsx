import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SPECS, specById } from "@/specs";

interface Props { params: Promise<{ id: string }> }

export const dynamicParams = false;
export const generateStaticParams = () => SPECS.map((s) => ({ id: s.id }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const spec = specById((await params).id);
  return spec ? { title: `Why · ${spec.name}`, description: spec.explainer.story?.moment ?? spec.explainer.what } : {};
}

export default async function Page({ params }: Props) {
  if (!specById((await params).id)) notFound();
  return null;
}
