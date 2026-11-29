import { ANGLES, battlePlan, deviceStatus, enableDevice, tagAd } from "./ai.js";
import { extractFromPage } from "./extract.js";

const $ = (id) => document.getElementById(id);
const COLORS = { Pain: "#EF4444", Gain: "#2FB561", "Social proof": "#8B5CFF", Urgency: "#F59E0B", Price: "#0EA5E9", Authority: "#6366F1", Curiosity: "#EC4899", Comparison: "#14B8A6", Feature: "#A1A0B4" };
const inExtension = typeof chrome !== "undefined" && !!chrome.scripting;
const state = { brand: "", where: "", ads: [], busy: false };

function toast(t) { const el = $("toast"); el.textContent = t; el.className = "toast show"; setTimeout(() => (el.className = "toast"), 2000); }
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

/* ---------- On-device status ---------- */
async function refreshDevice() {
  const s = await deviceStatus();
  const b = $("device");
  b.className = "status " + (s === "ready" ? "ready" : "cloud");
  b.textContent = s === "ready" ? "On-device AI ready" : s === "downloadable" ? "Enable on-device AI" : "Cloud AI (no local model)";
  b.disabled = s === "ready" || s === "unavailable";
}
$("device").onclick = async () => {
  const b = $("device");
  b.textContent = "Downloading model…";
  const s = await enableDevice((p) => (b.textContent = `Downloading model ${Math.round(p * 100)}%`));
  toast(s === "ready" ? "Gemini Nano is ready on this device" : "On-device model unavailable: using the cloud");
  refreshDevice();
};

/* ---------- Getting ads ---------- */
async function scan() {
  if (!inExtension) { toast("Open Lurkio Lens from the Chrome toolbar to scan a page"); return; }
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || /^(chrome|edge|about):/.test(tab.url || "")) { toast("Open a competitor's ad library or website first"); return; }
  $("scan").disabled = true; $("scan").textContent = "Scanning…";
  try {
    const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: extractFromPage });
    if (!result?.ads?.length) { toast("No ads found here. Try the Meta Ad Library page of a competitor."); return; }
    load(result.brand || result.host, result.mode === "ads" ? `${result.ads[0].where} · ${result.host}` : `Landing page · ${result.host}`, result.ads);
  } catch (e) {
    toast("Couldn't read this page: " + (e.message || e).toString().slice(0, 80));
  } finally { $("scan").disabled = false; $("scan").textContent = "Scan this page"; }
}
function pasted() {
  const text = $("pasteText").value.trim();
  if (text.length < 20) { toast("Paste at least one ad"); return; }
  const parts = text.split(/\n\s*---+\s*\n|\n{3,}/).map((t) => t.trim()).filter((t) => t.length > 15).slice(0, 30);
  load($("brand").value.trim() || "Competitor", "Pasted ad copy", parts.map((t, i) => ({ id: "p" + i, text: t, days: null })));
}
function load(brand, where, ads) {
  Object.assign(state, { brand, where, ads: ads.map((a) => ({ ...a, tags: null, source: null })) });
  $("start").hidden = true; $("results").hidden = false; $("planBox").hidden = true; $("plan").disabled = true;
  $("brandName").textContent = brand; $("where").textContent = where;
  render();
}

/* ---------- Rendering ---------- */
function render() {
  const done = state.ads.filter((a) => a.tags);
  const dev = done.filter((a) => a.source === "on_device").length;
  const longest = Math.max(0, ...state.ads.map((a) => a.days || 0));
  const stats = $("stats"); stats.innerHTML = "";
  [[state.ads.length, "ads found"], [done.length, "broken down"], [longest ? longest + "d" : "–", "longest running"]].forEach(([v, l]) => {
    const s = el("div", "stat"); s.appendChild(el("b", null, String(v))); s.appendChild(el("span", null, l)); stats.appendChild(s);
  });
  const counts = {}; done.forEach((a) => (counts[a.tags.angle] = (counts[a.tags.angle] || 0) + 1));
  const sp = $("spectrum"); sp.innerHTML = "";
  Object.keys(counts).sort((x, y) => counts[y] - counts[x]).forEach((k) => { const s = el("span"); s.style.flexGrow = counts[k]; s.style.background = COLORS[k]; s.title = `${k}: ${counts[k]}`; sp.appendChild(s); });
  $("privacy").textContent = done.length ? `${dev} of ${done.length} broken down on your device: that copy never left your browser.` : "";
  $("plan").disabled = done.length < 2 || state.busy;
  const list = $("list"); list.innerHTML = "";
  // Longest-running first: those are usually the competitor's winners.
  [...state.ads].sort((a, b) => (b.days || 0) - (a.days || 0)).forEach((a) => list.appendChild(card(a)));
}
function card(a) {
  const c = el("article", "card");
  c.style.setProperty("--rail", a.tags ? COLORS[a.tags.angle] : "var(--line)");
  const meta = el("div", "meta");
  if (a.days != null) meta.appendChild(el("span", "pill", `Running ${a.days} days`)).style.cssText = "background:#F0EAFF;color:#5B34D6";
  if (a.landing) meta.appendChild(el("span", "pill", "Landing page")).style.cssText = "background:#F0EAFF;color:#5B34D6";
  meta.appendChild(el("span", "grow"));
  if (a.tags) {
    const ang = el("span", "pill", a.tags.angle); ang.style.background = COLORS[a.tags.angle] + "22"; ang.style.color = COLORS[a.tags.angle]; meta.appendChild(ang);
    meta.appendChild(el("span", "pill " + (a.source === "on_device" ? "src-dev" : "src-cloud"), (a.source === "on_device" ? "On-device" : "Cloud") + ` · ${a.ms} ms`));
  }
  c.appendChild(meta);
  if (a.tags) {
    c.appendChild(el("p", "hook", a.tags.hook));
    const dl = el("dl");
    [["Offer", a.tags.offer], ["Promise", a.tags.promise], ["Audience", a.tags.audience], ["CTA", a.tags.cta], ["Emotion", a.tags.emotion]].forEach(([k, v]) => {
      if (!v) return; dl.appendChild(el("dt", null, k)); dl.appendChild(el("dd", null, v));
    });
    c.appendChild(dl);
    if (a.tags.weakness) c.appendChild(el("div", "weak", "Gap: " + a.tags.weakness));
    if (a.routed) c.appendChild(el("div", "pending", a.routed));
  }
  const copy = el("p", "copy", a.text); copy.title = "Show full ad"; copy.onclick = () => c.classList.toggle("open");
  c.appendChild(copy);
  if (a.error) c.appendChild(el("div", "pending", a.error));
  else if (!a.tags && a.working) c.appendChild(el("div", "pending", "Breaking down…"));
  return c;
}

/* ---------- Actions ---------- */
async function analyzeAll() {
  if (state.busy) return;
  state.busy = true; $("analyze").disabled = true;
  const todo = state.ads.filter((a) => !a.tags);
  let i = 0;
  for (const a of todo) {
    i++; $("analyze").textContent = `Breaking down ${i} of ${todo.length}…`;
    a.working = true; a.error = null; render();
    try { Object.assign(a, await tagAd(a.text, state.brand)); }
    catch (e) { a.error = "Couldn't break this one down: " + String(e.message || e).slice(0, 90); }
    a.working = false; render();
  }
  state.busy = false; $("analyze").disabled = false; $("analyze").textContent = "Break down all ads";
  render();
}
function md(text) {
  // Tiny, safe Markdown renderer for the plan (headings, lists, bold). Everything is escaped first.
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
  let html = "", list = null;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    const item = line.match(/^(?:[-*]|\d+\.)\s+(.*)$/);
    if (item) { if (!list) { list = "ul"; html += "<ul>"; } html += `<li>${inline(item[1])}</li>`; continue; }
    if (list) { html += `</${list}>`; list = null; }
    if (/^#{1,4}\s/.test(line)) html += `<h3>${inline(line.replace(/^#+\s*/, ""))}</h3>`;
    else if (line) html += `<p>${inline(line)}</p>`;
  }
  if (list) html += `</${list}>`;
  return html;
}
async function plan() {
  const done = state.ads.filter((a) => a.tags);
  if (done.length < 2) { toast("Break down at least 2 ads first"); return; }
  const box = $("planBox"); box.hidden = false; box.innerHTML = "<p class='sub'>Writing the battle plan…</p>";
  $("plan").disabled = true;
  try {
    const r = await battlePlan(state.brand, done.sort((a, b) => (b.days || 0) - (a.days || 0)), (t) => (box.innerHTML = md(t)));
    box.innerHTML = md(r.text);
    const bar = el("div", "bar");
    bar.appendChild(el("span", "pill " + (r.source === "on_device" ? "src-dev" : "src-cloud"), (r.source === "on_device" ? "On-device (offline)" : "Cloud") + ` · ${(r.ms / 1000).toFixed(1)} s`));
    const copyBtn = el("button", "btn ghost", "Copy as Markdown"); copyBtn.type = "button";
    copyBtn.onclick = () => navigator.clipboard.writeText(`# Battle plan vs ${state.brand}\n\n${r.text}`).then(() => toast("Copied"));
    bar.appendChild(copyBtn); box.appendChild(bar);
  } catch (e) {
    box.innerHTML = ""; box.appendChild(el("p", "sub", "Couldn't write the plan: " + String(e.message || e).slice(0, 120)));
  } finally { $("plan").disabled = false; }
}

$("scan").onclick = scan;
$("pasteToggle").onclick = () => { $("paste").hidden = !$("paste").hidden; if (!$("paste").hidden) $("brand").focus(); };
$("pasteGo").onclick = pasted;
$("analyze").onclick = analyzeAll;
$("plan").onclick = plan;
$("reset").onclick = () => { $("results").hidden = true; $("start").hidden = false; };
if (!inExtension) { $("scan").hidden = true; $("paste").hidden = false; }
refreshDevice();
void ANGLES;
