import { FiArrowRight, FiExternalLink } from "react-icons/fi";
import { Section } from "./ui";
import { teaching } from "../lib/site";

export default function Teaching() {
  return (
    <Section id="teaching" title="Teaching">
      <p className="text-sm text-slate-600 dark:text-slate-400">
        {teaching.role}:{" "}
        {teaching.courses.map((c, i) => (
          <span key={c.name}>
            {c.url ? (
              <a
                href={c.url}
                target="_blank"
                rel="noopener noreferrer"
                className="link-underline"
              >
                {c.name}
              </a>
            ) : (
              c.name
            )}
            {i < teaching.courses.length - 1 ? ", " : "."}
          </span>
        ))}
      </p>

      <h3 className="mt-8 text-lg font-semibold">Lectures</h3>
      <ul className="mt-3 space-y-4">
        {teaching.lectures.map((l) => (
          <li
            key={l.url}
            className="rounded-lg border border-slate-200 p-4 dark:border-slate-800"
          >
            <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-baseline">
              <h4 className="font-medium text-slate-900 dark:text-white">
                <a
                  href={l.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-accent-700 dark:hover:text-accent-400"
                >
                  {l.title}
                  <FiExternalLink className="text-slate-400" size="0.8rem" />
                </a>
              </h4>
              <span className="shrink-0 text-sm text-slate-500">{l.when}</span>
            </div>
            <p className="text-sm text-accent-700 dark:text-accent-400">{l.course}</p>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              {l.summary}
            </p>
            <ul className="mt-3 space-y-1.5 text-sm">
              {l.parts.map((p) => (
                <li key={p.label} className="flex flex-col gap-x-3 sm:flex-row">
                  <span className="shrink-0 font-medium text-slate-700 dark:text-slate-300 sm:w-24">
                    {p.label}
                  </span>
                  <span className="text-slate-600 dark:text-slate-400">
                    {p.title}
                    {" · "}
                    {p.links.map((k, i) => (
                      <span key={k.href}>
                        {i > 0 && " · "}
                        <a
                          href={k.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="link-underline"
                        >
                          {k.label}
                        </a>
                      </span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
            <a
              href={l.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-accent-700 hover:underline dark:text-accent-400"
            >
              Everything for the lectures <FiArrowRight size="0.85rem" />
            </a>
          </li>
        ))}
      </ul>

      <h3 className="mt-8 text-lg font-semibold">Workshops</h3>
      {teaching.workshops.map((w) => (
        <p key={w} className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          {w}
        </p>
      ))}
    </Section>
  );
}
