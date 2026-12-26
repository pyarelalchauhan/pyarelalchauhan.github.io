import Image from "next/image";
import { profile } from "../lib/site";
import { socials } from "./socials";
import HeroPreview from "./HeroPreview";

export default function Hero() {
  return (
    <section id="top" className="mx-auto max-w-4xl px-6 pb-8 pt-10 sm:pt-12">
      <div className="flex items-center gap-4 sm:gap-6">
        <Image
          src={profile.photo}
          alt={profile.name}
          width={112}
          height={112}
          priority
          className="h-16 w-16 shrink-0 rounded-full object-cover object-top ring-1 ring-slate-200 sm:h-28 sm:w-28 dark:ring-slate-700"
        />
        <div>
          <h1 className="text-[2.125rem] font-semibold leading-[1.1] tracking-tight sm:text-5xl">
            {profile.name}
          </h1>
          <p className="mt-2 text-sm text-slate-600 sm:text-base dark:text-slate-400">
            {profile.role}
          </p>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{profile.base}</p>
        </div>
      </div>

      <p className="mt-6 max-w-3xl font-serif text-xl leading-normal text-slate-800 sm:text-[1.5rem] dark:text-slate-200">
        {profile.tagline}
      </p>

      <a
        href={`mailto:${profile.email}`}
        className="mt-5 inline-flex items-center gap-2 rounded-full border border-accent-200 bg-accent-50 px-3 py-1 text-sm font-medium text-accent-800 hover:border-accent-400 dark:border-accent-800 dark:bg-accent-900/30 dark:text-accent-200"
      >
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-accent-500" />
        {profile.seeking}
      </a>

      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
        <a
          href={profile.resume}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-md bg-accent-700 px-5 py-2 text-sm font-medium text-white hover:bg-accent-800"
        >
          View CV
        </a>
        <a
          href={profile.resumeWithMetrics}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm text-slate-600 underline-offset-4 hover:text-accent-700 hover:underline dark:text-slate-400 dark:hover:text-accent-400"
        >
          CV with citation metrics
        </a>
        <ul className="-ml-2 flex items-center">
          {socials.map(({ href, label, Icon }) => (
            <li key={label}>
              <a
                href={href}
                aria-label={label}
                title={label}
                target="_blank"
                rel="noopener noreferrer"
                className="block rounded-md p-2 text-slate-500 hover:text-accent-700 dark:text-slate-400 dark:hover:text-accent-400"
              >
                <Icon size="1.15rem" />
              </a>
            </li>
          ))}
        </ul>
      </div>

      <figure className="mt-7 sm:mt-8">
        <HeroPreview />
      </figure>
    </section>
  );
}
