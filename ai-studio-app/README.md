# UM EcoBox web GUI

React interface for the existing Java backend. See `../SETUP-MULTI-KK.txt` for the current startup, migration, credentials and testing instructions.

```sh
npm install
npm run dev
npm run build
```

Start Java first. The development proxy uses http://localhost:8765; `ECOBOX_API` can override it. The Java launcher serves the included production build in `dist/`.

When Java is running, registration, borrowing, return verification, email, stock and KK reports use Java APIs. In the Vercel Preview, accounts, transactions, stock, committee functions and email notifications use the explicitly labelled browser demo. Return photos use the real server-side Gemini endpoint at `/api/container-check`; they are never accepted using mock detection. A service error leaves the loan and inventory unchanged. The old serverless chat/email proxies remain disabled.

Keep Gmail and Gemini credentials only in the backend environment or the ignored project-root `.env`. Never use `VITE_` variables for these secrets. OpenStreetMap and calendar links/downloads work without keys.

The existing homepage, menus, student dashboard, committee console, points, chat, history and photo gallery remain. New components include HubPicker, CalendarActions, CollegeSettings and HubStockEditor.

## Vercel demonstration

Deploy only `ai-studio-app` to the existing `um-ecobox` project. Set `GEMINI_API_KEY` and `GEMINI_MODEL` (currently `gemini-3.5-flash-lite`) as server-side **Preview** environment variables. Do not prefix them with `VITE_`. Redeploy a Preview after changing variables. The Gemini account must permit image requests and have sufficient quota. Detection returns only **Yes** or **No**; an unavailable service does not approve a photo.

This demonstration uses the key-free OpenStreetMap campus map and Google Maps walking-navigation links. Leave browser Maps keys unset. Eleven hubs participate: KK1–KK8 and KK10–KK12. KK9/KK13 residents can register and use other hubs. Calendar links and `.ics` downloads use the saved exact loan deadline in Malaysia time; WhatsApp links address `+6011-63108100` with a pre-filled message. No Maps, Calendar or WhatsApp API key is required for these links.

Demo data is stored only in the current browser on the current Preview URL; it is not shared between devices. Real email and the Java backend are not hosted by this Preview. Demo tokens are not secure account authentication. Keep Vercel Preview access protection enabled and use Gemini account quotas; the endpoint's per-instance request limit is only a supplementary limit.

Run focused integration tests with Node 24 or later: `node --test tests/preview-integrations.test.mjs`. These unit tests stub provider responses to test error handling; the deployed endpoint must also be checked with real container and non-container images before the demonstration.
