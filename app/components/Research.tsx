import Link from "next/link";
import { Section } from "./ui";
import { research } from "../lib/site";

// The work in three themes, each with the papers that belong to it.
export default function Research() {
  return (
    <Section id="research" title="Research" wide>
      <ul className="grid gap-4 sm:grid-cols-3">
        {research.map((r, i) => (
          <li key={r.title} className="flex flex-col rounded-lg border border-slate-200 p-5 dark:border-slate-800">
            <span aria-hidden="true" className="text-xs font-semibold tabular-nums text-accent-700 dark:text-accent-400">
              0{i + 1}
            </span>
            <h3 className="mt-1 text-lg font-semibold leading-snug">{r.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{r.text}</p>
            <ul className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-sm dark:border-slate-800">
              {r.papers.map((p) => (
                <li key={p.label}>
                  {p.to.startsWith("/") ? (
                    <Link href={p.to} className="link-underline">
                      {p.label}
                    </Link>
                  ) : (
                    <a href={p.to} target="_blank" rel="noopener noreferrer" className="link-underline">
                      {p.label}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </Section>
  );
}
