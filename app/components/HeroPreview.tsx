"use client";

import { useEffect, useRef, useState } from "react";
import { heroBlock } from "../lib/site";

const READINGS = heroBlock.readings;
const HOLD_MS = 2800;

// The home page shows stills of the street, one per reading, fading from one to the next; the
// viewer itself is a page of its own. Only the first still comes with the page: the others are
// asked for once the figure has been in view.
export default function HeroPreview() {
  const box = useRef<HTMLAnchorElement>(null);
  const [at, setAt] = useState(0);
  const [rest, setRest] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer = 0;
    const io = new IntersectionObserver(([e]) => {
      window.clearInterval(timer);
      if (!e.isIntersecting) return;
      setRest(true);
      timer = window.setInterval(() => { if (!document.hidden) setAt((i) => (i + 1) % READINGS.length); }, HOLD_MS);
    });
    io.observe(el);
    return () => { io.disconnect(); window.clearInterval(timer); };
  }, []);

  return (
    <>
      {/* a plain link: the browser then carries the picture over into the page it opens (see globals.css) */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a
        ref={box}
        href="/street"
        aria-label="Open the street full screen"
        className="group relative block overflow-hidden rounded-lg bg-[#0b0f12] [view-transition-name:street]"
      >
        {READINGS.map((r, i) =>
          i === 0 || rest ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={r.name}
              src={heroBlock.previews[i]}
              alt={i === 0 ? heroBlock.label : ""}
              width={heroBlock.previewSize[0]}
              height={heroBlock.previewSize[1]}
              className={`${i ? "absolute inset-0 h-full" : "block aspect-[4/3] h-auto sm:aspect-[1696/640]"} w-full object-cover transition-[opacity,transform] duration-1000 group-hover:scale-[1.03] ${at === i ? "opacity-100" : "opacity-0"}`}
            />
          ) : null,
        )}
        <span className="absolute inset-0 bg-[radial-gradient(closest-side,rgba(11,15,18,.5),transparent)]" />
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white">
          <span className="grid h-16 w-16 place-items-center rounded-full bg-[radial-gradient(circle_at_50%_40%,rgba(94,234,212,.25),rgba(6,12,24,.6)_62%)] ring-1 ring-white/40 backdrop-blur transition-transform duration-300 group-hover:scale-110">
            <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </span>
          <span className="text-xs uppercase tracking-[0.25em] [text-shadow:0_1px_8px_rgba(0,0,0,.95)]">Open the street</span>
        </span>
        <span aria-hidden="true" className="absolute bottom-3 left-3 flex items-center gap-2 text-white [text-shadow:0_1px_8px_rgba(0,0,0,.95)] sm:bottom-4 sm:left-5">
          <span className="flex gap-1">
            {READINGS.map((r, i) => (
              <span key={r.name} className={`h-1 w-4 rounded-full transition-colors duration-500 ${at === i ? "bg-accent-300" : "bg-white/30"}`} />
            ))}
          </span>
          <span className="text-[11px] uppercase tracking-[0.2em] text-white/90">{READINGS[at].name}</span>
        </span>
      </a>
      <figcaption className="mt-3 text-sm text-slate-500 dark:text-slate-400">
        {heroBlock.caption} Opens full screen: turn it, drive it, and switch between the five readings.
      </figcaption>
    </>
  );
}
