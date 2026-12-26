import { Section } from "./ui";
import { education } from "../lib/site";

// Three lines: the years, the degree, where, and the grade.
export default function Education() {
  return (
    <Section id="education" title="Education">
      <ul className="space-y-4">
        {education.map((e) => (
          <li key={e.degree} className="flex gap-4">
            <span className="mt-0.5 w-28 shrink-0 whitespace-nowrap text-sm font-medium tabular-nums text-slate-500 dark:text-slate-400">
              {e.period}
            </span>
            <div>
              <h3 className="font-medium text-slate-900 dark:text-white">
                {e.degree} in {e.field}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {e.institute}, {e.location} · {e.grade}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}
