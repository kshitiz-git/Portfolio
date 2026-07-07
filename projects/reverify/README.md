# Reverify — AI Authenticity Scorer

A single-page web app that fact-checks a claim or piece of text using Google's Gemini API (with Google-grounded web search) and returns an authenticity score from 0-100, a verdict, factor breakdown, reasons, and supporting evidence links. Results are visualized with Chart.js.

No backend, no build step — it's plain HTML, CSS, and JavaScript.

## Features

- Sends the input text to the Gemini API and asks it to evaluate accuracy against web search results.
- Returns a structured score (0-100), verdict (Genuine / Mixed / False, etc.), 3-4 factor scores, reasons, suggestions, and 2-3 evidence sources with links.
- Visualizes the overall score as a doughnut chart and factor breakdown as a bar chart (Chart.js).
- Lets you pick a Gemini model, or auto-detect which models your API key has access to.
- API key is entered by the user through the Settings panel and stored only in the browser's `localStorage` — it is never hardcoded in the source.

## Tech stack

- HTML5, CSS3, vanilla JavaScript (no framework)
- [Chart.js](https://www.chartjs.org/) (via CDN) for the score and factor charts
- [Google Gemini API](https://ai.google.dev/) (`generateContent` REST endpoint, v1beta) for the fact-checking logic

## How to run

No build tools needed.

1. Open `index.html` directly in a browser, or serve the folder with any static server, e.g.:

   ```bash
   npx serve .
   ```

2. Click **Settings** in the header.
3. Paste your own Gemini API key and click **Save API Key**.
   - Get a free key from [Google AI Studio](https://aistudio.google.com/app/apikey).
   - The key is stored only in your browser's `localStorage` — it is not sent anywhere except directly to Google's Gemini API.
4. Type or paste the claim/text you want to check into the input box and click **Analyze**.

There is no `.env` or config file to edit — the key is entered at runtime through the UI, so nothing sensitive needs to be committed to the repository.

## Security note

This app calls the Gemini API directly from the browser using a user-supplied key, which is fine for a personal demo/portfolio project but is **not** how you'd want to ship a real product — anyone with browser dev tools could read the key out of `localStorage` while it's in use. For production use, put the Gemini calls behind a small server-side proxy so the key never reaches the client.

## Troubleshooting

- **CORS / network errors**: the Gemini endpoint supports CORS; check for corporate network/firewall blocks if requests fail.
- **"Model returned an unexpected format"**: the model occasionally wraps its JSON in extra text or markdown fences — the app already tries to extract/repair the JSON automatically. If it still fails, try again or disable web search.
- **404 on a model name**: click "Detect models" to list the models your API key actually has access to.
