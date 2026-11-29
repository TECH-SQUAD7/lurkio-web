// Copy this file to src/config.js and fill it in (see README → Setup).
// These values are safe to ship in a client app; App Check protects the Gemini API.
export const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT.firebaseapp.com",
  projectId: "YOUR_PROJECT",
  appId: "YOUR_APP_ID",
};

// App Check debug token (Firebase console → App Check → Apps → ⋮ → Manage debug tokens).
// Chrome extensions can't run reCAPTCHA, so the extension uses a registered debug token.
export const appCheckDebugToken = "YOUR_DEBUG_TOKEN";

// Cloud model used for fallback and for the cross-ad battle plan.
export const cloudModel = "gemini-2.5-flash";
