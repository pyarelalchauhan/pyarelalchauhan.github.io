import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isValidElement, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { FiArrowLeft } from "react-icons/fi";
import { getAllPosts, getPost, formatDate } from "../../lib/blog";

// Headings get an id made from their text, so a post can link to its own sections.
function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement(node)) return textOf(node.props.children);
  return "";
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// A link written as "file.html?download" is served as a download of that file.
function Anchor({ href = "", children }: { href?: string; children?: ReactNode }) {
  if (href.endsWith("?download")) {
    return (
      <a href={href.slice(0, -"?download".length)} download>
        {children}
      </a>
    );
  }
  return <a href={href}>{children}</a>;
}

// A nested list item that starts with "Wrong:" or "Right:" is shown as a marked example,
// and one that holds only a picture loses its bullet.
function Item({ children }: { children?: ReactNode }) {
  const text = textOf(children).trim();
  const kind = text.startsWith("Wrong:") ? "Wrong" : text.startsWith("Right:") ? "Right" : null;
  if (!kind) {
    return text === "" ? <li className="!my-3 list-none !pl-0">{children}</li> : <li>{children}</li>;
  }
  let cut = false;
  const rest = (Array.isArray(children) ? children : [children]).map((c) => {
    if (!cut && typeof c === "string" && c.trim().startsWith(kind + ":")) {
      cut = true;
      return c.trim().slice(kind.length + 1);
    }
    return c;
  });
  const tone =
    kind === "Wrong"
      ? "border-red-600 bg-red-50 dark:bg-red-950/40"
      : "border-accent-600 bg-accent-50 dark:bg-accent-900/30";
  const mark = kind === "Wrong" ? "text-red-700 dark:text-red-400" : "text-accent-700 dark:text-accent-400";
  return (
    <li className={`!my-1.5 list-none rounded-r border-l-[3px] !pl-3 py-1.5 pr-3 text-[0.94em] ${tone}`}>
      <strong className={mark}>{kind === "Wrong" ? "✗ Wrong" : "✓ Right"}</strong>
      {rest}
    </li>
  );
}

const headings = {
  a: Anchor,
  li: Item,
  img: ({ src, alt }: { src?: string; alt?: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <span className="my-2 block max-w-xl overflow-x-auto">
      <img src={src} alt={alt} loading="lazy" className="!my-0 w-full min-w-[600px] rounded-lg border border-slate-200 dark:border-slate-700" />
    </span>
  ),
  h2: ({ children }: { children?: ReactNode }) => (
    <h2 id={slugify(textOf(children))} className="scroll-mt-24">
      {children}
    </h2>
  ),
  h3: ({ children }: { children?: ReactNode }) => (
    <h3 id={slugify(textOf(children))} className="scroll-mt-24">
      {children}
    </h3>
  ),
};

export function generateStaticParams() {
  return getAllPosts().map((p) => ({ slug: p.slug }));
}

export function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Metadata {
  try {
    const post = getPost(params.slug);
    return { title: post.title, description: post.excerpt };
  } catch {
    return {};
  }
}

export default function BlogPost({ params }: { params: { slug: string } }) {
  let post;
  try {
    post = getPost(params.slug);
  } catch {
    notFound();
  }

  return (
    <div className="mx-auto max-w-4xl px-6 py-16">
      <Link
        href="/blog"
        className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-accent-700 dark:hover:text-accent-400"
      >
        <FiArrowLeft size="0.9rem" /> All posts
      </Link>

      <article className="mt-6 max-w-[42rem]">
        <time className="text-sm text-slate-500">{formatDate(post.date)}</time>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">{post.title}</h1>

        <div className="prose prose-slate mt-8 max-w-none !text-[17px] !leading-[1.75] dark:prose-invert prose-headings:font-serif prose-a:text-accent-700 dark:prose-a:text-accent-400">
          <ReactMarkdown remarkPlugins={[remarkGfm]} components={headings}>
            {post.content}
          </ReactMarkdown>
        </div>
      </article>
    </div>
  );
}
