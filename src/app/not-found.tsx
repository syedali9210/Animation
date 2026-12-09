import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">There’s no piece here</h1>
        <p className="mt-2 text-soft">It may have been renamed. The gallery has all of them.</p>
        <Link href="/" className="press mt-6 inline-grid h-11 place-items-center rounded-xl bg-ink px-5 font-medium text-bg">Go to the gallery</Link>
      </div>
    </main>
  );
}
