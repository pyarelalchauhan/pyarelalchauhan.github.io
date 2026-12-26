import { FaGithub, FaLinkedin } from "react-icons/fa";
import { SiGooglescholar } from "react-icons/si";
import { HiOutlineMail } from "react-icons/hi";
import { Section } from "./ui";
import Locations from "./Locations";
import { profile } from "../lib/site";

export default function Contact() {
  const items = [
    {
      Icon: HiOutlineMail,
      label: profile.email,
      href: `mailto:${profile.email}`,
    },
    {
      Icon: SiGooglescholar,
      label: "Google Scholar",
      href: profile.socials.googleScholar,
    },
    { Icon: FaLinkedin, label: "LinkedIn", href: profile.socials.linkedin },
    { Icon: FaGithub, label: "GitHub", href: profile.socials.github },
  ];

  return (
    <Section id="contact" title="Get in Touch">
      <p className="text-slate-600 dark:text-slate-400">
        <span className="font-medium text-slate-800 dark:text-slate-200">{profile.seeking}.</span>{" "}
        I am also glad to talk about research, collaborations and datasets. Email is the quickest way to reach me.
      </p>

      <Locations className="mt-6" />

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {items.map(({ Icon, label, href }) => (
          <a
            key={label}
            href={href}
            target={href.startsWith("http") ? "_blank" : undefined}
            rel="noopener noreferrer"
            className="flex items-center gap-3 rounded-lg border border-slate-200 px-4 py-3 text-sm text-slate-700 hover:border-accent-500 hover:text-accent-700 dark:border-slate-800 dark:text-slate-300 dark:hover:text-accent-400"
          >
            <Icon size="1.15rem" className="shrink-0 text-accent-700 dark:text-accent-400" />
            <span className="truncate">{label}</span>
          </a>
        ))}
      </div>
    </Section>
  );
}
