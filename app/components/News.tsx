"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Section } from "./ui";
import { news } from "../lib/site";

function NewsText({ text, url }: { text: string; url?: string }) {
  if (!url) return <span>{text}</span>;
  const internal = url.startsWith("#");
  return (
    <Link
      href={url}
      {...(internal ? {} : { target: "_blank", rel: "noopener noreferrer" })}
      className="hover:text-accent-700 dark:hover:text-accent-400"
    >
      {text}
    </Link>
  );
}

// The list sits in a fixed-height box that scrolls once it fills up. The box's edges fade
// out while there is more news past them, since many browsers hide the scrollbar.
export default function News() {
  const boxRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  // Before hydration, assume the list overflows so the static HTML already shows the fade.
  const [edges, setEdges] = useState({ overflow: true, above: false, below: true });

  useEffect(() => {
    const box = boxRef.current;
    const list = listRef.current;
    if (!box || !list) return;
    const update = () => {
      const overflow = box.scrollHeight > box.clientHeight + 1;
      setEdges({
        overflow,
        above: box.scrollTop > 1,
        below: overflow && box.scrollTop + box.clientHeight < box.scrollHeight - 1,
      });
    };
    update();
    box.addEventListener("scroll", update, { passive: true });
    // Watch both: the box resizes with the viewport, the list when text rewraps or fonts load.
    const ro = new ResizeObserver(update);
    ro.observe(box);
    ro.observe(list);
    return () => {
      box.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, []);

  const fade = `linear-gradient(to bottom, ${edges.above ? "transparent" : "black"}, black 1.5rem, black calc(100% - 3rem), ${edges.below ? "transparent" : "black"})`;

  return (
    <Section id="news" title="News">
      {/* The fade mask would clip a focus ring drawn on the box itself, so this wrapper draws it. */}
      <div className="rounded-sm ring-accent-500 ring-offset-4 ring-offset-white has-[>div:focus-visible]:ring-2 dark:ring-offset-slate-950">
        <div
          ref={boxRef}
          role="region"
          aria-label="News, newest first"
          tabIndex={edges.overflow ? 0 : undefined}
          className="max-h-[19rem] overflow-y-auto pr-3 [scrollbar-color:theme(colors.slate.300)_transparent] [scrollbar-width:thin] focus-visible:ring-0 dark:[scrollbar-color:theme(colors.slate.700)_transparent]"
          style={{ maskImage: fade, WebkitMaskImage: fade }}
        >
          <ul ref={listRef} className="space-y-3 pb-1">
            {news.map((n, i) => (
              <li key={i} className="flex gap-4 text-sm">
                <time className="w-20 shrink-0 font-medium tabular-nums text-slate-500 dark:text-slate-400">
                  {n.date}
                </time>
                <span className="text-slate-600 dark:text-slate-400">
                  <NewsText text={n.text} url={n.url} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Section>
  );
}
