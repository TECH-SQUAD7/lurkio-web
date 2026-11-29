// Runs inside the page the user is looking at (via chrome.scripting.executeScript).
// Must be self-contained: no imports, no outer variables.
export function extractFromPage() {
  const clean = (s) => String(s || "").replace(/ /g, " ").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  const NOISE = /^(library id|see ad details|see summary details|active|inactive|platforms|sponsored|this ad has multiple versions|open dropdown|learn more|shop now|sign up|ad details|·)\b/i;
  const host = location.hostname.replace(/^www\./, "");
  const ads = [];
  const seen = new Set();

  function daysSince(text) {
    const m = text.match(/Started running on ([A-Z][a-z]{2,8} \d{1,2},? \d{4})/i) || text.match(/(\d{1,2} [A-Z][a-z]{2,8} \d{4})/);
    if (!m) return null;
    const d = new Date(m[1]);
    return isNaN(d) ? null : Math.max(0, Math.round((Date.now() - d.getTime()) / 864e5));
  }
  function add(raw, extra) {
    const days = daysSince(raw);
    const body = clean(raw.split("\n").filter((l) => !NOISE.test(l.trim()) && !/Started running on|Library ID/i.test(l)).join("\n"));
    const key = body.slice(0, 160);
    if (body.length < 25 || seen.has(key)) return;
    seen.add(key);
    ads.push({ id: "ad" + ads.length, text: body.slice(0, 4000), days, ...extra });
  }
  // Climb from a marker to the largest ancestor that still holds only this one ad (one marker inside).
  function card(el, count) {
    let best = null, n = el;
    for (let i = 0; i < 14 && n.parentElement; i++) {
      n = n.parentElement;
      if (count(n) > 1 || (n.innerText || "").length > 6000) break;
      best = n;
    }
    return best;
  }
  const textCount = (re) => (n) => ((n.innerText || "").match(re) || []).length;

  // Meta Ad Library: every ad card shows "Library ID".
  if (/facebook\.com$/.test(host) && location.pathname.includes("/ads/library")) {
    for (const el of document.querySelectorAll("span, div")) {
      if (el.childElementCount === 0 && /^Library ID/i.test(el.textContent.trim())) {
        const c = card(el, textCount(/Library ID/gi)); if (c) add(c.innerText, { where: "Meta Ad Library" });
      }
      if (ads.length >= 30) break;
    }
  }
  // LinkedIn Ad Library: cards link to /ad-library/detail/.
  if (/linkedin\.com$/.test(host) && location.pathname.includes("/ad-library")) {
    for (const a of document.querySelectorAll('a[href*="/ad-library/detail/"]')) {
      const c = card(a, (n) => n.querySelectorAll('a[href*="/ad-library/detail/"]').length); if (c) add(c.innerText, { where: "LinkedIn Ad Library" });
      if (ads.length >= 30) break;
    }
  }
  // Google Ads Transparency Center: creative previews.
  if (/adstransparency\.google\.com$/.test(host)) {
    for (const el of document.querySelectorAll("creative-preview, [class*='creative']")) {
      if (el.innerText && el.innerText.length > 30) add(el.innerText, { where: "Google Ads Transparency" });
      if (ads.length >= 30) break;
    }
  }

  if (ads.length) {
    const brand = clean(document.querySelector('input[type="search"]')?.value || new URLSearchParams(location.search).get("q") || "");
    return { mode: "ads", host, url: location.href, title: document.title, brand, ads };
  }

  // Any other page: treat it as the competitor's landing page.
  const pick = (sel, n) => [...document.querySelectorAll(sel)].map((e) => clean(e.innerText)).filter((t) => t && t.length < 200).slice(0, n);
  const metaDesc = document.querySelector('meta[name="description"], meta[property="og:description"]')?.content || "";
  const main = document.querySelector("main") || document.body;
  const page = [
    `Page title: ${document.title}`,
    metaDesc && `Description: ${metaDesc}`,
    `Headlines: ${pick("h1, h2", 12).join(" | ")}`,
    `Buttons: ${[...new Set(pick("a[class*='btn'], a[class*='button'], button", 12))].join(" | ")}`,
    `Price mentions: ${(main.innerText.match(/[$€£₹]\s?\d[\d,.]*(?:\s?\/\s?(?:mo|month|yr|year))?/gi) || []).slice(0, 8).join(", ")}`,
    `Copy:\n${clean(main.innerText).slice(0, 5000)}`,
  ].filter(Boolean).join("\n");
  add(page, { where: "Landing page", landing: true });
  const brand = clean((document.querySelector('meta[property="og:site_name"]')?.content) || host.split(".")[0]);
  return { mode: "page", host, url: location.href, title: document.title, brand, ads };
}
