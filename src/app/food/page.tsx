import type { Metadata } from "next";
import { Header } from "@/components/Header";
import { FoodRewind } from "@/food/FoodRewind";

export const metadata: Metadata = {
  title: "Food rewind",
  description: "A year of food orders, told as a story you swipe through.",
};

export default function Page() {
  return (
    <>
      <Header />
      <main className="px-4 pb-24 pt-4 sm:px-10">
        <FoodRewind />
      </main>
    </>
  );
}
