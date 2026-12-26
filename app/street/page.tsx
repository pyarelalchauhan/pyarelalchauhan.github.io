import type { Metadata } from "next";
import { preload } from "react-dom";
import HeroBlock from "../components/HeroBlock";
import { heroBlock } from "../lib/site";

export const metadata: Metadata = {
  title: "A street in Azad Market, read five ways",
  description: heroBlock.label,
  alternates: { canonical: "/street" },
};

export default function Page() {
  // the points are asked for with the page, before its script has run
  preload(heroBlock.data, { as: "fetch", crossOrigin: "anonymous" });
  return <HeroBlock />;
}
