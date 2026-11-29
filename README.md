# Lurkio Lens — competitor ad teardown in your browser

Open a competitor's ads in the **Meta Ad Library**, **LinkedIn Ad Library** or **Google Ads Transparency Center** (or just their landing page), click Lurkio Lens, and get:

1. **Every ad broken down**: hook, offer, promise, audience, call to action, angle, emotion, and one gap you can exploit. This runs **on your device with Gemini Nano** when it can, so a client's competitive research never leaves the browser.
2. **A battle plan**: their playbook, the gaps they leave, 3 ads to beat them and the first test to run. This needs a bigger model, so it runs **in the cloud** and falls back to on-device when you're offline.

Built for agencies and founders who check competitors' ads every week by hand. It's the free, open-source companion to [Lurkio](https://spyu.crevu.in), which watches competitors and mentions every day.

## How it uses Firebase AI Logic hybrid inference

All AI calls go through the Firebase AI Logic Web SDK (`firebase/ai`), in [`src/ai.js`](src/ai.js):

| Task | Mode | Why |
|---|---|---|
| Tag one ad | `InferenceMode.PREFER_ON_DEVICE` with a JSON `responseConstraint` for the Prompt API and a `responseSchema` for the cloud | Short, structured, repeated many times: on-device is instant, free and private. Falls back to the cloud on Chrome without Gemini Nano. |
| Tag a very long ad or landing page | `InferenceMode.ONLY_IN_CLOUD` | Inputs over the on-device budget (3,500 characters) are routed to the cloud on purpose, and the panel says so. |
| Battle plan across all ads | `InferenceMode.PREFER_IN_CLOUD`, streamed | Needs reasoning across many ads, so the cloud model goes first; offline, it still runs on-device. |

Every result shows where it ran (`response.inferenceSource`: **On-device** or **Cloud**) and how long it took, and the panel counts how many ads were analyzed without leaving the browser. The on-device model is downloaded on a user click (`initializeDeviceModel`, with progress), as Chrome requires.

Firebase **App Check** protects the Gemini API. Chrome extensions can't run reCAPTCHA, so the extension uses a registered App Check debug token.

## Setup (about 10 minutes)

**Requirements:** Chrome 139+ on desktop, Node 20+.

1. **Firebase project**
   1. Go to the [Firebase console](https://console.firebase.google.com), create a project, and add a **Web app**. Copy its config.
   2. Open **AI Services → AI Logic** → **Get started** → choose the **Gemini Developer API**. This also turns on App Check for AI Logic.
   3. Open **App Check → Apps**, pick your web app, **⋮ → Manage debug tokens → Add debug token**, and copy the token.
2. **Configure and build**
   ```bash
   npm install
   cp src/config.example.js src/config.js   # paste your Firebase config and the debug token
   npm run build
   ```
3. **Load it in Chrome:** open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose the `dist` folder. Pin **Lurkio Lens** and click it to open the side panel.
4. **On-device AI (optional but recommended):** click **Enable on-device AI** in the panel header to download Gemini Nano. Chrome's [hardware requirements](https://developer.chrome.com/docs/ai/get-started) apply; without them, everything still works in the cloud.

## Try it

- Meta Ad Library: `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&q=notion` → **Scan this page** → **Break down all ads** → **Battle plan**.
- Any competitor's homepage works too, and **Paste ad copy** works on any page.

## Privacy

The extension reads a page only when you press **Scan**, and only the tab you're on. On-device analysis never leaves your browser. Cloud calls send the ad text to the Gemini API through Firebase AI Logic. Nothing is stored on a server.

## Project layout

- `src/ai.js`: Firebase AI Logic setup, hybrid routing and prompts
- `src/extract.js`: reads ads from ad libraries and landing pages (runs in the page)
- `src/panel.js`, `static/panel.html`, `static/panel.css`: the side panel
- `build.mjs`: bundles everything into `dist/` with esbuild

## License

[Apache 2.0](LICENSE)
