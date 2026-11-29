# Devpost submission: Lurkio Lens

**Platform:** Web (Chrome) — Chrome extension

**Tagline:** Tear down any competitor's ads in seconds, privately on your device, with a cloud battle plan when you need one.

## Inspiration
Agencies and founders check competitors' ads every week by hand: scrolling the Meta Ad Library, copying ads into docs, guessing what's working. It's slow, and it's sensitive: it's a client's competitive strategy, so many teams don't want to paste it into a chatbot. We build Lurkio, a tool that watches competitors and mentions, and wanted the ad teardown to happen right where the ads are.

## What it does
Lurkio Lens is a Chrome side panel. Open a competitor in the Meta Ad Library, LinkedIn Ad Library or Google Ads Transparency Center (or their landing page) and press **Scan**:
- It pulls every ad on the page, with how many days each has been running, because long-running ads are usually the winners.
- **Break down** tags each ad with its hook, offer, promise, audience, call to action, angle, emotion and one exploitable gap, on-device with Gemini Nano.
- A colour bar shows their mix of angles (pain, social proof, urgency…).
- **Battle plan** writes their playbook, the gaps they leave, 3 ads to beat them and the first test to run, streamed from the cloud model.
- Copy it as Markdown for a client deck.

## How we used Firebase AI Logic
Every AI call goes through the Firebase AI Logic Web SDK with hybrid inference:
- **Per-ad tagging:** `InferenceMode.PREFER_ON_DEVICE`, with a JSON Schema `responseConstraint` for Chrome's Prompt API and a matching `responseSchema` for the cloud, so the output is structured either way. It's fast, free and private, and falls back to the cloud on machines without Gemini Nano.
- **Smart routing:** inputs bigger than the on-device budget (long landing pages) are sent with `ONLY_IN_CLOUD`, and the panel explains why.
- **Battle plan:** `PREFER_IN_CLOUD` with streaming, because cross-ad reasoning needs the bigger model; offline, it still runs on-device.
- Every result shows `inferenceSource` (On-device or Cloud) and latency, and the panel counts how many ads never left the browser.
- `initializeDeviceModel` downloads Gemini Nano on a user click, with progress in the header.
- **App Check** protects the Gemini API (debug token, since extensions can't run reCAPTCHA).

## Challenges
- Ad libraries don't have a clean structure, so the extractor finds each ad by its "Library ID" marker and climbs to the largest container that holds exactly one ad.
- Gemini Nano has a small context window. Instead of failing on long pages, we route by size and show the user where each call ran.
- Getting identical structured output from two very different models (JSON Schema for the Prompt API, Schema objects for the cloud).

## What we learned
On-device AI changes what's acceptable to automate: teams will run competitive research through a model if it never leaves their machine. Hybrid makes that the default without leaving anyone out.

## What's next
- Save teardowns to Lurkio and track how a competitor's ads change week to week.
- Batch-compare two competitors side by side.
- A shareable, white-label PDF for agencies.

## Built with
Firebase AI Logic (hybrid inference), Gemini Nano (Chrome Prompt API), Gemini API, Firebase App Check, Chrome Extensions (Manifest V3, Side Panel), JavaScript, esbuild.
