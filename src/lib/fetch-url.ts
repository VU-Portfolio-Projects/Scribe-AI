import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/**
 * Imports a web page as a source. The server fetches a URL a user typed,
 * so it refuses anything that would reach inside the network it runs on
 * (localhost, private ranges, cloud metadata): checked after DNS resolution
 * and again on every redirect.
 */

export class ImportError extends Error {}

export function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v === "::1" || v === "::") return true;
    if (v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80")) return true;
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    return mapped ? isPrivateAddress(mapped[1]!) : false;
  }
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some((n) => Number.isNaN(n))) return true;
  const [a, b] = p as [number, number, number, number];
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

async function assertPublic(url: URL): Promise<void> {
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new ImportError("Only http and https links can be imported.");
  if (url.username || url.password) throw new ImportError("Links with a username or password can't be imported.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addrs = isIP(host) ? [host] : (await lookup(host, { all: true }).catch(() => [])).map((a) => a.address);
  if (!addrs.length) throw new ImportError("That address couldn't be found.");
  if (addrs.some(isPrivateAddress)) throw new ImportError("That address points inside a private network, so it can't be imported.");
}

const MAX_BYTES = 2_000_000;

export async function importUrl(raw: string, fetcher: typeof fetch = fetch): Promise<{ title: string; text: string; url: string }> {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new ImportError("That doesn't look like a web address.");
  }
  let res: Response | null = null;
  for (let hop = 0; hop < 4; hop++) {
    await assertPublic(url);
    res = await fetcher(url, { redirect: "manual", signal: AbortSignal.timeout(8000), headers: { accept: "text/html,text/plain;q=0.9" } }).catch(() => {
      throw new ImportError("That page couldn't be reached.");
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      url = new URL(res.headers.get("location")!, url);
      continue;
    }
    break;
  }
  if (!res || res.status >= 300) throw new ImportError(`That page returned an error (${res?.status ?? "no response"}).`);
  const type = res.headers.get("content-type") ?? "";
  if (!/text\/(html|plain)/.test(type)) throw new ImportError("Only web pages and plain text can be imported. For a PDF, copy its text and paste it.");
  const body = await res.text();
  if (body.length > MAX_BYTES) throw new ImportError("That page is too large to import.");
  return type.includes("html") ? { ...htmlToText(body), url: url.toString() } : { title: url.hostname, text: body, url: url.toString() };
}

/** Readable text from HTML: the <article> or <main> if there is one, paragraphs kept apart. */
export function htmlToText(html: string): { title: string; text: string } {
  const title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").trim() || "Imported page";
  let body = html.replace(/<(script|style|noscript|svg|nav|footer|header|aside|form)[\s\S]*?<\/\1>/gi, " ");
  body = body.match(/<article[\s\S]*?<\/article>/i)?.[0] ?? body.match(/<main[\s\S]*?<\/main>/i)?.[0] ?? body;
  const text = decode(
    body
      .replace(/<\/(p|h[1-6]|li|blockquote|div|section|tr)>/gi, "\n\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter((p) => p.length > 1)
    .join("\n\n");
  return { title, text };
}

function decode(s: string): string {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&rsquo;|&lsquo;/g, "'")
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/&mdash;/g, "—")
    .replace(/&ndash;/g, "–")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)));
}
