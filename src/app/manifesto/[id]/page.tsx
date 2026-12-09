import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Manifesto } from "@/components/Manifesto";
import { ENTRIES, entryById } from "@/lib/manifesto";

interface Props { params: Promise<{ id: string }> }

export const dynamicParams = false;
export const generateStaticParams = () => ENTRIES.map((e) => ({ id: e.id }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const entry = entryById((await params).id);
  return entry ? { title: `${entry.title} · Manifesto`, description: entry.body[0] } : {};
}

/** The same page, already scrolled to one decision. */
export default async function Page({ params }: Props) {
  const { id } = await params;
  if (!entryById(id)) notFound();
  return <Manifesto initial={id} />;
}
