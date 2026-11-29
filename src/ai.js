// Hybrid inference with Firebase AI Logic.
// Per-ad tagging runs on-device (Gemini Nano via Chrome's Prompt API) when it's available: private, free, instant.
// Big inputs and the cross-ad battle plan go to the cloud (Gemini via Firebase AI Logic), and every call falls back
// the other way when one side isn't available, so the extension works on any Chrome.
import { initializeApp } from "firebase/app";
import { initializeAppCheck, CustomProvider } from "firebase/app-check";
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode, Schema } from "firebase/ai";
import { firebaseConfig, appCheckDebugToken, cloudModel } from "./config.js";

// Chrome extensions can't run reCAPTCHA, so App Check uses a registered debug token (allowed for this contest).
if (appCheckDebugToken && appCheckDebugToken !== "YOUR_DEBUG_TOKEN") self.FIREBASE_APPCHECK_DEBUG_TOKEN = appCheckDebugToken;

const app = initializeApp(firebaseConfig);
initializeAppCheck(app, {
  provider: new CustomProvider({ getToken: async () => { throw new Error("App Check runs with a debug token in the extension."); } }),
  isTokenAutoRefreshEnabled: true,
});
const ai = getAI(app, { backend: new GoogleAIBackend() });

// On-device budget: Gemini Nano has a small context window, so long inputs are routed to the cloud on purpose.
export const ON_DEVICE_CHAR_BUDGET = 3500;

export const ANGLES = ["Pain", "Gain", "Social proof", "Urgency", "Price", "Authority", "Curiosity", "Comparison", "Feature"];

const TAG_SCHEMA = Schema.object({
  properties: {
    hook: Schema.string({ description: "The opening line or idea that grabs attention, quoted or closely paraphrased" }),
    offer: Schema.string({ description: "What they give or sell, including any discount, trial or bonus; empty if none" }),
    promise: Schema.string({ description: "The outcome they promise the buyer, one short sentence" }),
    audience: Schema.string({ description: "Who the ad speaks to, a few words" }),
    cta: Schema.string({ description: "The call to action, a few words" }),
    angle: Schema.enumString({ enum: ANGLES }),
    emotion: Schema.string({ description: "The main feeling the ad plays on, one word" }),
    weakness: Schema.string({ description: "One weakness or gap in this ad a competitor could exploit" }),
  },
});

// The same shape as a JSON Schema for Chrome's Prompt API (responseConstraint).
const TAG_JSON_SCHEMA = {
  type: "object",
  properties: {
    hook: { type: "string" }, offer: { type: "string" }, promise: { type: "string" }, audience: { type: "string" },
    cta: { type: "string" }, angle: { type: "string", enum: ANGLES }, emotion: { type: "string" }, weakness: { type: "string" },
  },
  required: ["hook", "offer", "promise", "audience", "cta", "angle", "emotion", "weakness"],
};

const LANG = { createOptions: { expectedInputs: [{ type: "text", languages: ["en"] }], expectedOutputs: [{ type: "text", languages: ["en"] }] } };

// Per-ad tagger: on-device first.
const tagger = getGenerativeModel(ai, {
  mode: InferenceMode.PREFER_ON_DEVICE,
  onDeviceParams: { ...LANG, promptOptions: { responseConstraint: TAG_JSON_SCHEMA } },
  inCloudParams: { model: cloudModel, generationConfig: { responseMimeType: "application/json", responseSchema: TAG_SCHEMA, temperature: 0.2 } },
});
// Same task forced to the cloud, for inputs too big for the on-device model.
const cloudTagger = getGenerativeModel(ai, {
  mode: InferenceMode.ONLY_IN_CLOUD,
  inCloudParams: { model: cloudModel, generationConfig: { responseMimeType: "application/json", responseSchema: TAG_SCHEMA, temperature: 0.2 } },
});
// Battle plan across many ads: needs the bigger model, so cloud first, on-device if offline.
const planner = getGenerativeModel(ai, {
  mode: InferenceMode.PREFER_IN_CLOUD,
  onDeviceParams: LANG,
  inCloudParams: { model: cloudModel, generationConfig: { temperature: 0.5 } },
});

let deviceState = "unknown"; // unknown | ready | downloading | unavailable

export async function deviceStatus() {
  try {
    if (typeof self.LanguageModel === "undefined") return (deviceState = "unavailable");
    const a = await self.LanguageModel.availability(LANG.createOptions);
    deviceState = a === "available" ? "ready" : a === "unavailable" ? "unavailable" : "downloadable";
  } catch { deviceState = "unavailable"; }
  return deviceState;
}

// Must run on a user gesture (a click): may download Gemini Nano the first time.
export async function enableDevice(onProgress) {
  deviceState = "downloading";
  try { await tagger.initializeDeviceModel((p) => onProgress?.(p)); deviceState = "ready"; }
  catch { deviceState = "unavailable"; }
  return deviceState;
}

function parseJson(text) {
  const t = String(text ?? "").trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try { return JSON.parse(t); } catch {
    const m = t.match(/\{[\s\S]*\}/);
    if (m) { try { return JSON.parse(m[0]); } catch { /* fall through */ } }
  }
  return null;
}

const tagPrompt = (ad, brand) => `You are a performance-marketing analyst. Break down this ad${brand ? ` from ${brand}` : ""}.
Answer in JSON with: hook, offer, promise, audience, cta, angle (one of ${ANGLES.join(", ")}), emotion, weakness.
Be specific and short. Use only what the ad says.

AD:
${ad}`;

// Returns { tags, source: "on_device" | "in_cloud", ms, routed }.
export async function tagAd(adText, brand) {
  const text = adText.slice(0, 9000);
  const big = text.length > ON_DEVICE_CHAR_BUDGET;
  const model = big ? cloudTagger : tagger;
  const started = performance.now();
  const res = await model.generateContent(tagPrompt(text, brand));
  const r = res.response;
  const tags = parseJson(r.text());
  if (!tags) throw new Error("The model's answer wasn't readable. Try again.");
  if (!ANGLES.includes(tags.angle)) tags.angle = "Feature";
  return { tags, source: r.inferenceSource ?? (big ? "in_cloud" : "on_device"), ms: Math.round(performance.now() - started), routed: big ? "Long ad: sent to the cloud model" : null };
}

// Cross-ad battle plan in Markdown. Streams so the panel can show it as it's written.
export async function battlePlan(brand, ads, onText) {
  const lines = ads.map((a, i) => `${i + 1}. [${a.tags.angle}${a.days ? `, running ${a.days} days` : ""}] Hook: ${a.tags.hook} | Offer: ${a.tags.offer || "-"} | Promise: ${a.tags.promise} | CTA: ${a.tags.cta} | Weakness: ${a.tags.weakness}`).join("\n");
  const prompt = `You are a senior strategist at a performance agency. Here are ${ads.length} ads from ${brand || "a competitor"}, already broken down.
Longer-running ads are usually their winners.

${lines}

Write a battle plan in Markdown with these sections, short and specific, using only this evidence:
## Their playbook
3 bullets: the angles and offers they lean on most, and what that says about their strategy.
## Gaps to exploit
3 bullets: what they never say, who they ignore, and weak promises.
## 3 ads to beat them
For each: a name, the angle, a hook line, 1-2 lines of body copy and a CTA.
## Test first
The single cheapest test to run this week and how to judge it.`;
  const started = performance.now();
  const stream = await planner.generateContentStream(prompt);
  let text = "";
  for await (const chunk of stream.stream) { text += chunk.text(); onText?.(text); }
  const final = await stream.response;
  return { text, source: final.inferenceSource ?? "in_cloud", ms: Math.round(performance.now() - started) };
}
