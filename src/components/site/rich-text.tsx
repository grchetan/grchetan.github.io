import type { ClipboardEvent } from "react";
import { cn } from "@/lib/utils";

/**
 * Safely converts clipboard HTML (from Google Docs, ChatGPT, Notion, Word, web pages)
 * into clean, structured plain text preserving numbered lists, bullets, headings,
 * bold/italic emphasis, inline code, and paragraph breaks.
 */
export function htmlToStructuredText(html: string): string {
  if (!html || typeof window === "undefined" || typeof DOMParser === "undefined") {
    return "";
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");

  const walk = (node: Node, listCtx?: { type: "ol" | "ul"; index: number }): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return (node.textContent ?? "").replace(/\u00a0/g, " ");
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return "";

    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (tag === "script" || tag === "style" || tag === "meta" || tag === "noscript") {
      return "";
    }
    if (tag === "br") return "\n";

    if (tag === "ol" || tag === "ul") {
      const items: string[] = [];
      let idx = 1;
      for (const child of Array.from(el.children)) {
        if (child.tagName.toLowerCase() === "li") {
          const inner = walkChildren(child).trim().replace(/\n{3,}/g, "\n\n");
          if (inner) {
            const prefix = tag === "ol" ? `${idx}. ` : "- ";
            // Indent continuation lines inside multi-line list items
            const formatted = inner
              .split("\n")
              .map((line, i) => (i === 0 ? `${prefix}${line}` : `   ${line}`))
              .join("\n");
            items.push(formatted);
            idx += 1;
          }
        }
      }
      return items.length ? `\n\n${items.join("\n")}\n\n` : "";
    }

    if (tag === "li") {
      const prefix = listCtx?.type === "ol" ? `${listCtx.index}. ` : "- ";
      const inner = walkChildren(el).trim();
      return inner ? `${prefix}${inner}\n` : "";
    }

    if (tag === "h1" || tag === "h2" || tag === "h3" || tag === "h4") {
      const inner = walkChildren(el).replace(/\s+/g, " ").trim();
      return inner ? `\n\n### ${inner}\n\n` : "";
    }

    if (tag === "strong" || tag === "b") {
      const inner = walkChildren(el);
      const trimmed = inner.trim();
      if (!trimmed) return inner;
      const lead = inner.match(/^\s*/)?.[0] ?? "";
      const trail = inner.match(/\s*$/)?.[0] ?? "";
      return `${lead}**${trimmed}**${trail}`;
    }

    if (tag === "em" || tag === "i") {
      const inner = walkChildren(el);
      const trimmed = inner.trim();
      if (!trimmed) return inner;
      const lead = inner.match(/^\s*/)?.[0] ?? "";
      const trail = inner.match(/\s*$/)?.[0] ?? "";
      return `${lead}*${trimmed}*${trail}`;
    }

    if (tag === "code" && el.parentElement?.tagName.toLowerCase() !== "pre") {
      const inner = (el.textContent ?? "").trim();
      return inner ? `\`${inner}\`` : "";
    }

    if (tag === "pre") {
      const inner = (el.textContent ?? "").trim();
      return inner ? `\n\n${inner}\n\n` : "";
    }

    if (tag === "p" || tag === "div" || tag === "blockquote" || tag === "section") {
      const inner = walkChildren(el).trim();
      if (!inner) return "";
      if (tag === "blockquote") {
        return `\n\n> ${inner.replace(/\n+/g, "\n> ")}\n\n`;
      }
      return `\n\n${inner}\n\n`;
    }

    return walkChildren(el);
  };

  const walkChildren = (parent: Node): string => {
    let out = "";
    for (const child of Array.from(parent.childNodes)) {
      out += walk(child);
    }
    return out;
  };

  return walk(doc.body)
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Drop-in textarea onPaste handler that preserves HTML lists, numbering, headings
 * and bold/italic formatting as clean structured text inserted at the cursor.
 */
export function handleStructuredPaste(
  e: ClipboardEvent<HTMLTextAreaElement>,
  currentValue: string,
  onChange: (nextValue: string) => void,
) {
  const html = e.clipboardData?.getData("text/html") ?? "";
  if (!html) return;

  const hasRichStructure = /<(?:ol|ul|li|h[1-4]|strong|b|em|i|blockquote|p|br)\b/i.test(
    html,
  );
  if (!hasRichStructure) return;

  const converted = htmlToStructuredText(html);
  if (!converted) return;

  // Keep native plain paste only if the clipboard already has identical plain numbering
  const plain = (e.clipboardData?.getData("text/plain") ?? "").replace(/\r\n/g, "\n").trim();
  const plainHasStructure =
    /(?:^|\n)\s*(?:\d+[.)]|[-*•])\s+/m.test(plain) &&
    !/<(?:strong|b|h[1-4])\b/i.test(html);
  if (plainHasStructure && plain.length >= converted.length * 0.9) return;

  e.preventDefault();
  const target = e.currentTarget;
  const start = target.selectionStart ?? currentValue.length;
  const end = target.selectionEnd ?? currentValue.length;
  const before = currentValue.slice(0, start);
  const after = currentValue.slice(end);
  const next = `${before}${converted}${after}`;
  onChange(next);

  const caret = start + converted.length;
  window.requestAnimationFrame(() => {
    try {
      target.selectionStart = caret;
      target.selectionEnd = caret;
    } catch {
      // ignore
    }
  });
}

const INLINE_RE =
  /(\*\*[^*\n]+\*\*|__[^_\n]+__|`[^`\n]+`|\*(?!\s)[^*\n]+(?<!\s)\*|https?:\/\/[^\s)>,]+)/g;

function renderInline(text: string, prefix: string) {
  const parts = text.split(INLINE_RE);
  return parts.map((part, idx) => {
    if (!part) return null;
    const key = `${prefix}-${idx}`;

    if (
      (part.startsWith("**") && part.endsWith("**")) ||
      (part.startsWith("__") && part.endsWith("__"))
    ) {
      return (
        <strong key={key} className="font-semibold text-ink">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={key} className="italic text-ink/90">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={key}
          className="rounded-md border border-ink/12 bg-ink/[0.05] px-1.5 py-0.5 font-mono text-[0.82em] text-ink"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (/^https?:\/\//i.test(part)) {
      const cleanUrl = part.replace(/[.,;!?]+$/, "");
      const trailing = part.slice(cleanUrl.length);
      return (
        <span key={key}>
          <a
            href={cleanUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-chrome-2 underline decoration-chrome-2/40 underline-offset-2 hover:opacity-80"
          >
            {cleanUrl.replace(/^https?:\/\/(www\.)?/i, "")}
          </a>
          {trailing}
        </span>
      );
    }
    return <span key={key}>{part}</span>;
  });
}

type Block =
  | { type: "h"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: Array<{ num: string; text: string }> }
  | { type: "quote"; lines: string[] }
  | { type: "p"; lines: string[] };

/**
 * XSS-safe structured text renderer for project About / Problem / Solution / Outcome.
 * Preserves numbered lists, bullets, headings, blockquotes, line breaks, bold & italic.
 */
export function StructuredText({
  text,
  className,
  tone = "soft",
}: {
  text: string;
  className?: string;
  tone?: "soft" | "ink";
}) {
  const rawLines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      // Force a fresh paragraph break after empty line
      const prev = blocks[blocks.length - 1];
      if (prev && prev.type === "p") {
        blocks.push({ type: "p", lines: [] });
      }
      continue;
    }

    const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch?.[1]) {
      blocks.push({ type: "h", text: headingMatch[1] });
      continue;
    }

    const quoteMatch = trimmed.match(/^>\s?(.*)$/);
    if (quoteMatch?.[1] !== undefined) {
      const prev = blocks[blocks.length - 1];
      if (prev && prev.type === "quote") {
        prev.lines.push(quoteMatch[1]);
      } else {
        blocks.push({ type: "quote", lines: [quoteMatch[1]] });
      }
      continue;
    }

    const olMatch = trimmed.match(/^(\d+)[.)]\s+(.+)$/);
    if (olMatch?.[1] && olMatch?.[2]) {
      const prev = blocks[blocks.length - 1];
      if (prev && prev.type === "ol") {
        prev.items.push({ num: olMatch[1], text: olMatch[2] });
      } else {
        blocks.push({ type: "ol", items: [{ num: olMatch[1], text: olMatch[2] }] });
      }
      continue;
    }

    const ulMatch = trimmed.match(/^(?:•|\*|-)\s+(.+)$/);
    if (ulMatch?.[1]) {
      const prev = blocks[blocks.length - 1];
      if (prev && prev.type === "ul") {
        prev.items.push(ulMatch[1]);
      } else {
        blocks.push({ type: "ul", items: [ulMatch[1]] });
      }
      continue;
    }

    const prev = blocks[blocks.length - 1];
    if (prev && prev.type === "p") {
      prev.lines.push(trimmed);
    } else {
      blocks.push({ type: "p", lines: [trimmed] });
    }
  }

  const cleanBlocks = blocks.filter((b) =>
    b.type === "p" ? b.lines.length > 0 : true,
  );

  if (!cleanBlocks.length) return null;

  return (
    <div
      className={cn(
        "space-y-4 text-[0.98rem] leading-[1.85]",
        tone === "ink" ? "text-ink" : "text-ink-soft",
        className,
      )}
    >
      {cleanBlocks.map((block, bIdx) => {
        if (block.type === "h") {
          return (
            <h4
              key={`b-${bIdx}`}
              className="pt-1 text-[1.06rem] font-semibold leading-snug tracking-tight text-ink"
            >
              {renderInline(block.text, `h-${bIdx}`)}
            </h4>
          );
        }

        if (block.type === "quote") {
          return (
            <blockquote
              key={`b-${bIdx}`}
              className="border-l-2 border-chrome-2/50 bg-ink/[0.03] py-2.5 pl-4 pr-3 text-[0.94rem] italic text-ink/85"
            >
              {block.lines.map((l, lIdx) => (
                <span key={`q-${bIdx}-${lIdx}`}>
                  {lIdx > 0 ? <br /> : null}
                  {renderInline(l, `q-${bIdx}-${lIdx}`)}
                </span>
              ))}
            </blockquote>
          );
        }

        if (block.type === "ol") {
          return (
            <ol key={`b-${bIdx}`} className="space-y-2.5">
              {block.items.map((item, iIdx) => (
                <li
                  key={`ol-${bIdx}-${iIdx}`}
                  className="flex items-start gap-3"
                >
                  <span className="mt-1 grid min-w-[1.5rem] h-6 shrink-0 place-items-center rounded-md border border-chrome-2/25 bg-chrome-2/10 px-1.5 font-mono text-[0.72rem] font-bold text-chrome-2">
                    {item.num}
                  </span>
                  <span className="min-w-0 flex-1 break-words">
                    {renderInline(item.text, `ol-${bIdx}-${iIdx}`)}
                  </span>
                </li>
              ))}
            </ol>
          );
        }

        if (block.type === "ul") {
          return (
            <ul key={`b-${bIdx}`} className="space-y-2">
              {block.items.map((item, iIdx) => (
                <li
                  key={`ul-${bIdx}-${iIdx}`}
                  className="flex items-start gap-3"
                >
                  <span
                    aria-hidden="true"
                    className="mt-[0.72rem] size-1.5 shrink-0 rounded-full bg-gradient-to-br from-chrome-2 to-chrome-3"
                  />
                  <span className="min-w-0 flex-1 break-words">
                    {renderInline(item, `ul-${bIdx}-${iIdx}`)}
                  </span>
                </li>
              ))}
            </ul>
          );
        }

        return (
          <p key={`b-${bIdx}`} className="break-words">
            {block.lines.map((l, lIdx) => (
              <span key={`p-${bIdx}-${lIdx}`}>
                {lIdx > 0 ? <br /> : null}
                {renderInline(l, `p-${bIdx}-${lIdx}`)}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}
