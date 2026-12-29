import { useEffect } from "react";

export interface SeoHeadOptions {
  title: string;
  description: string;
  keywords?: string[];
  robots?: string;
  canonicalPath?: string | null;
  ogType?: "website" | "product" | "article";
  ogImage?: string;
}

const AI_REFERRER_DOMAINS = [
  { host: "chatgpt.com", source: "chatgpt" },
  { host: "chat.openai.com", source: "chatgpt" },
  { host: "perplexity.ai", source: "perplexity" },
  { host: "gemini.google.com", source: "gemini" },
  { host: "copilot.microsoft.com", source: "copilot" },
  { host: "claude.ai", source: "claude" },
  { host: "bing.com", source: "bing_ai" },
];

function upsertMeta(attr: "name" | "property", key: string, content: string) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

/**
 * Keep client-side navigation document title & meta tags synchronized with SSR output.
 */
export function useSeoHead(opts: SeoHeadOptions) {
  useEffect(() => {
    document.title = opts.title;
    upsertMeta("name", "description", opts.description);
    if (opts.robots) upsertMeta("name", "robots", opts.robots);
    if (opts.keywords && opts.keywords.length > 0) {
      upsertMeta("name", "keywords", opts.keywords.slice(0, 8).join(", "));
    }
    upsertMeta("property", "og:title", opts.title);
    upsertMeta("property", "og:description", opts.description);
    if (opts.ogType) upsertMeta("property", "og:type", opts.ogType);
    if (opts.ogImage) {
      upsertMeta("property", "og:image", opts.ogImage);
      upsertMeta("name", "twitter:image", opts.ogImage);
    }
    upsertMeta("name", "twitter:title", opts.title);
    upsertMeta("name", "twitter:description", opts.description);

    const existingCanonical = document.head.querySelector(
      'link[rel="canonical"]'
    ) as HTMLLinkElement | null;
    const isLocalHost = /^(localhost|127\.0\.0\.1|0\.0\.0\.0)$/i.test(window.location.hostname);

    if (opts.canonicalPath && !isLocalHost) {
      const href = `${window.location.origin}${opts.canonicalPath}`;
      if (existingCanonical) {
        existingCanonical.href = href;
      } else {
        const link = document.createElement("link");
        link.rel = "canonical";
        link.href = href;
        document.head.appendChild(link);
      }
      upsertMeta("property", "og:url", href);
    } else if (opts.canonicalPath === null && existingCanonical) {
      existingCanonical.remove();
    }
  }, [
    opts.title,
    opts.description,
    opts.robots,
    opts.canonicalPath,
    opts.ogType,
    opts.ogImage,
    opts.keywords?.join(","),
  ]);
}

/**
 * Detect AI search referrers (ChatGPT, Perplexity, Gemini, Copilot, Claude)
 * and forward an event to GA4 (`window.gtag`) when configured.
 */
export function trackAiReferrerOnce() {
  if (typeof window === "undefined") return;
  const key = "okoboji_ai_ref_tracked";
  if (sessionStorage.getItem(key)) return;
  const ref = document.referrer || "";
  if (!ref) return;
  try {
    const refHost = new URL(ref).hostname.toLowerCase();
    const matched = AI_REFERRER_DOMAINS.find(
      d => refHost === d.host || refHost.endsWith(`.${d.host}`)
    );
    if (!matched) return;
    sessionStorage.setItem(key, matched.source);
    const w = window as unknown as { gtag?: (...args: unknown[]) => void };
    if (typeof w.gtag === "function") {
      w.gtag("event", "ai_search_referral", {
        ai_source: matched.source,
        referrer_host: refHost,
        landing_path: window.location.pathname,
      });
    }
  } catch {
    /* ignore malformed referrer */
  }
}
