// Reverify — Authenticity Scorer using Gemini + Chart.js
// Pure HTML/CSS/JS. No backend. For production, put Gemini calls behind a secure proxy.

// Wait for Chart.js to load
if (typeof Chart === 'undefined') {
  console.error('Chart.js is not loaded! Check your script tags.');
}

const els = {
  input: document.getElementById('inputText'),
  analyze: document.getElementById('analyzeBtn'),
  clear: document.getElementById('clearBtn'),
  status: document.getElementById('status'),
  model: document.getElementById('modelSelect'),
  useSearch: document.getElementById('useSearch'),
  verdict: document.getElementById('verdict'),
  reasons: document.getElementById('reasonsList'),
  evidence: document.getElementById('evidenceList'),
  scoreCanvas: document.getElementById('scoreChart'),
  factorCanvas: document.getElementById('factorChart'),
  loadingOverlay: document.getElementById('loadingOverlay'),
  // settings
  openSettings: document.getElementById('openSettingsBtn'),
  closeSettings: document.getElementById('closeSettingsBtn'),
  settingsModal: document.getElementById('settingsModal'),
  apiKey: document.getElementById('apiKey'),
  saveKey: document.getElementById('saveKeyBtn'),
  removeKey: document.getElementById('removeKeyBtn'),
  detectModelsBtn: document.getElementById('detectModelsBtn'),
};

const STORAGE_KEYS = {
  apiKey: 'reverify.gemini.apiKey',
  model: 'reverify.model',
  useSearch: 'reverify.useSearch',
  modelsCache: 'reverify.modelsCache',
};

let charts = { score: null, factor: null };

function loadFromStorage() {
  const key = localStorage.getItem(STORAGE_KEYS.apiKey) || '';
  let model = localStorage.getItem(STORAGE_KEYS.model) || '';
  const useSearch = localStorage.getItem(STORAGE_KEYS.useSearch) !== 'false';
  els.apiKey.value = key;
  els.useSearch.checked = useSearch;

  // Populate model selector from cache if available
  try {
    const cached = JSON.parse(localStorage.getItem(STORAGE_KEYS.modelsCache) || '[]');
    if (Array.isArray(cached) && cached.length) {
      setModelOptions(cached, model);
    } else {
      els.model.value = model;
    }
  } catch {
    els.model.value = model;
  }
}

function saveApiKey() {
  const key = els.apiKey.value.trim();
  if (!key) {
    els.status.textContent = 'No API key saved.';
    return;
  }
  localStorage.setItem(STORAGE_KEYS.apiKey, key);
  els.status.textContent = 'API key saved locally.';
}

function removeApiKey() {
  localStorage.removeItem(STORAGE_KEYS.apiKey);
  els.apiKey.value = '';
  els.status.textContent = 'API key removed.';
}

function setStatus(msg) { els.status.textContent = msg || ''; }
function getApiKey() { return localStorage.getItem(STORAGE_KEYS.apiKey) || ''; }

function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }
function colorForScore(score) {
  // red (0) -> yellow (50) -> green (100)
  const r = score < 50 ? 255 : Math.round(255 - (score - 50) * 5.1);
  const g = score < 50 ? Math.round(score * 5.1) : 255;
  const b = 92;
  return `rgb(${r}, ${g}, ${b})`;
}

function formatDate(ts) {
  const d = new Date(ts);
  return d.toLocaleString();
}

function summarizeText(t, n = 80) {
  const s = t.replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n) + '…' : s;
}

async function analyzeText(text) {
  localStorage.setItem(STORAGE_KEYS.model, els.model.value);
  localStorage.setItem(STORAGE_KEYS.useSearch, String(els.useSearch.checked));

  const key = getApiKey();
  if (!key) throw new Error('Missing Gemini API key. Open Settings and save your key.');

  return await callGemini(text, {
    apiKey: key,
    model: els.model.value,
    temperature: 0.2,
    useSearch: els.useSearch.checked,
  });
}

function sleep(ms) { return new Promise(res => setTimeout(res, ms)); }

function mockAssessment(text) {
  // Deterministic-ish hash to keep results stable per input
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  const score = clamp((h % 101), 5, 98);
  const factors = [
    { name: 'Evidence', score: clamp((score + (h % 13)) % 101, 0, 100) },
    { name: 'Consistency', score: clamp((score + (h % 29)) % 101, 0, 100) },
    { name: 'Specificity', score: clamp((score + (h % 47)) % 101, 0, 100) },
    { name: 'Source Credibility', score: clamp((score + (h % 7)) % 101, 0, 100) },
  ];
  const verdict = score >= 70 ? 'Likely genuine' : score <= 30 ? 'Likely false' : 'Uncertain';
  return {
    score,
    verdict,
    factors,
    reasons: [
      'Mock mode: This is a simulated analysis.',
      'Provide a Gemini API key in Settings to get real results.',
    ],
    suggestions: [
      'Cite sources or evidence.',
      'Add verifiable data points or references.',
    ],
    model: 'mock',
  };
}

async function callGemini(userText, { apiKey, model, temperature = 0.2, useSearch = true }) {

  const systemPrompt = `You are a fact-checking assistant. Evaluate if a claim is ACCURATE by searching the web.

Return ONLY valid JSON in this exact schema (NO markdown, NO code blocks):
{
  "score": number,            // 0-100: How accurate is THE CLAIM? 100 = completely accurate, 0 = completely false
  "verdict": string,          // "Genuine" | "Mostly Genuine" | "Mixed" | "Mostly False" | "False"
  "factors": [                // 3-4 key factors only, each with 0-100 score
    { "name": string, "score": number }
  ],
  "reasons": string[],        // 2-4 specific reasons for your score
  "suggestions": string[],    // 1-2 verification suggestions
  "evidence": [               // EXACTLY 2-3 most relevant web sources ONLY (no more than 3)
    { "title": string, "url": string, "snippet": string, "supports_claim": boolean }
  ]
}

SCORING INSTRUCTIONS - FOLLOW EXACTLY:
Step 1: Understand what the claim asserts
Step 2: Check if evidence confirms or denies that assertion
Step 3: Score based on accuracy of THE CLAIM TEXT

EXAMPLE - Claim: "Person X's death is genuine"
→ If you find news confirming Person X died: score = 100, verdict = "Genuine", supports_claim = true
→ If you find Person X is alive: score = 0, verdict = "False", supports_claim = false

EXAMPLE - Claim: "Person Y is alive"  
→ If you find news confirming Person Y is alive: score = 100, verdict = "Genuine", supports_claim = true
→ If you find Person Y died: score = 0, verdict = "False", supports_claim = false

KEY RULES:
- Score = accuracy of the claim (not whether event is positive/negative)
- supports_claim true = this evidence proves the claim is correct
- supports_claim false = this evidence proves the claim is wrong
- ALL factor scores must align with overall score (if score=100, all factors should be 90-100)
- Use only numbers 0-100, no text or percentages
- Return ONLY the JSON object - NO markdown code blocks, NO backticks, NO extra text
- IMPORTANT: Include EXACTLY 2-3 evidence sources, NO MORE (prioritize the most credible and relevant)
`;

  const body = {
    contents: [
      { role: 'user', parts: [ { text: systemPrompt + `\n\nInput to assess:\n"""\n${userText}\n"""` } ] }
    ],
    generationConfig: {
      temperature,
      topK: 40,
      topP: 0.95,
      maxOutputTokens: 2048,  // Reduced to prevent excessive data - sufficient for concise responses
      // response_mime_type incompatible with tools, so only use it when search is OFF
      ...(useSearch ? {} : { response_mime_type: 'application/json' }),
    },
    ...(useSearch ? { tools: [ { googleSearch: {} } ] } : {}),
  };

  const { data, usedModel } = await fetchWithModelFallback({ apiKey, model, body });
  const parts = data?.candidates?.[0]?.content?.parts || [];
  
  // Handle duplicate parts (API sometimes returns identical text multiple times)
  const uniqueTexts = new Set();
  const validParts = parts.filter(p => {
    const text = p.text || p;
    if (uniqueTexts.has(text)) return false;
    uniqueTexts.add(text);
    return true;
  });
  
  // Join all parts, but also keep the first part for fallback
  const text = validParts.map(p => p.text || p).join('');
  const firstPartText = parts[0]?.text || text;

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    // Try to extract JSON block if extra text, markdown fences, or truncation exist
    const patterns = [
      /```json\s*([\s\S]*?)\s*```/i,  // ```json ... ```
      /```\s*([\s\S]*?)\s*```/,        // ``` ... ```
      /\{[\s\S]*\}/                     // naked { ... }
    ];
    
    // Try to parse the full text first, then fall back to first part only
    const textsToTry = [text, firstPartText];
    
    for (const textToTry of textsToTry) {
      for (const pat of patterns) {
        const m = textToTry.match(pat);
        if (m) {
          let jsonStr = m[1] || m[0];
          // If truncated (no closing brace), try to repair by closing arrays/objects
          if (!jsonStr.trim().endsWith('}')) {
            // Remove incomplete trailing string if it ends mid-value
            jsonStr = jsonStr.replace(/,?\s*"[^"]*$/, '');  // Remove incomplete string at end
            jsonStr = jsonStr.replace(/,?\s*$/, '');        // Remove trailing comma
            
            const openBraces = (jsonStr.match(/\{/g) || []).length;
            const closeBraces = (jsonStr.match(/\}/g) || []).length;
            const openBrackets = (jsonStr.match(/\[/g) || []).length;
            const closeBrackets = (jsonStr.match(/\]/g) || []).length;
            
            // Add missing closing brackets and braces
            jsonStr += ']'.repeat(Math.max(0, openBrackets - closeBrackets));
            jsonStr += '}'.repeat(Math.max(0, openBraces - closeBraces));
          }
          try {
            parsed = JSON.parse(jsonStr);
            if (parsed && typeof parsed.score === 'number') break;
          } catch {}
        }
      }
      if (parsed && typeof parsed.score === 'number') break;
    }
  }

  if (!parsed || typeof parsed.score !== 'number') {
    console.error('Failed to parse model response. Text preview:', text.substring(0, 500));
    console.error('First part preview:', firstPartText.substring(0, 500));
    console.error('Parsed result:', parsed);
    console.error('Finish reason:', data?.candidates?.[0]?.finishReason);
    throw new Error('Model returned an unexpected format. Expected JSON with a score field. Try again or disable web search.');
  }

  parsed.score = clamp(Math.round(parsed.score), 0, 100);
  parsed.factors = Array.isArray(parsed.factors) ? parsed.factors.map(f => ({
    name: String(f.name || 'Factor'),
    score: clamp(Math.round(Number(f.score) || 0), 0, 100),
  })) : [];
  parsed.reasons = Array.isArray(parsed.reasons) ? parsed.reasons.slice(0, 6) : [];
  parsed.suggestions = Array.isArray(parsed.suggestions) ? parsed.suggestions.slice(0, 6) : [];
  parsed.evidence = Array.isArray(parsed.evidence) ? parsed.evidence.map(ev => {
    // Handle both old 'stance' and new 'supports_claim' formats
    let stance = 'unclear';
    if (typeof ev.supports_claim === 'boolean') {
      stance = ev.supports_claim ? 'supports' : 'refutes';
    } else if (ev.stance) {
      stance = ['supports','refutes','unclear'].includes((ev.stance||'').toLowerCase()) ? (ev.stance||'').toLowerCase() : 'unclear';
    }
    return {
      title: String(ev.title || 'Source'),
      url: String(ev.url || ''),
      snippet: String(ev.snippet || ''),
      stance,
    };
  }).slice(0, 8) : [];
  parsed.model = usedModel || model;
  return parsed;
}

// Try API versions/model identifiers to avoid 404s.
async function fetchWithModelFallback({ apiKey, model, body }) {
  const ver = 'v1beta';
  const mid = String(model).replace(/^models\//, '');
  const url = `https://generativelanguage.googleapis.com/${ver}/models/${mid}:generateContent?key=${encodeURIComponent(apiKey)}`;
  
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    if (res.status === 404) {
      throw new Error(`Model "${mid}" not found. Click "Detect models" button to find available models for your API key.`);
    }
    throw new Error(`Gemini API error ${res.status}: ${txt}`);
  }
  
  const data = await res.json();
  return { data, usedModel: mid, usedVersion: ver };
}

function updateUI(result, inputText) {
  // Verdict
  els.verdict.textContent = result.verdict || '';

  // Reasons
  els.reasons.innerHTML = '';
  for (const r of result.reasons || []) {
    const li = document.createElement('li');
    li.textContent = r;
    els.reasons.appendChild(li);
  }
  if ((result.suggestions || []).length) {
    const li = document.createElement('li');
    li.innerHTML = `<strong>Suggestions:</strong> ${(result.suggestions || []).join(' • ')}`;
    els.reasons.appendChild(li);
  }

  // Evidence
  els.evidence.innerHTML = '';
  for (const ev of result.evidence || []) {
    const li = document.createElement('li');
    const stanceClass = ev.stance === 'supports' ? 'supports' : ev.stance === 'refutes' ? 'refutes' : 'unclear';
    li.innerHTML = `<a href="${ev.url}" target="_blank" rel="noreferrer">${escapeHtml(ev.title)}</a>
      <span class="badge ${stanceClass}">${ev.stance}</span>
      <div style="color: var(--muted); font-size: 12px; margin-top: 4px;">${escapeHtml(ev.snippet)}</div>`;
    els.evidence.appendChild(li);
  }

  // Charts
  renderScoreChart(result.score);
  renderFactorChart(result.factors || []);
}

function renderScoreChart(score) {
  if (typeof Chart === 'undefined') {
    console.error('Chart.js is not loaded');
    return;
  }
  // Destroy existing chart first
  if (charts.score) {
    charts.score.destroy();
    charts.score = null;
  }
  const ctx = els.scoreCanvas.getContext('2d');
  const color = colorForScore(score);
  
  // Plugin to draw text in center
  const centerTextPlugin = {
    id: 'centerText',
    afterDraw: (chart) => {
      const ctx = chart.ctx;
      const centerX = chart.chartArea.left + (chart.chartArea.right - chart.chartArea.left) / 2;
      const centerY = chart.chartArea.top + (chart.chartArea.bottom - chart.chartArea.top) / 2;
      
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 48px Inter, sans-serif';
      ctx.fillStyle = color;
      ctx.fillText(Math.round(score), centerX, centerY);
      ctx.restore();
    }
  };
  
  charts.score = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: ['Score', 'Remainder'],
      datasets: [{
        data: [score, 100 - score],
        backgroundColor: [color, 'rgba(255,255,255,0.08)'],
        borderWidth: 0,
        hoverOffset: 4,
        cutout: '75%',
      }],
    },
    options: {
      plugins: { legend: { display: false } },
    },
    plugins: [centerTextPlugin]
  });
}

function renderFactorChart(factors) {
  if (typeof Chart === 'undefined') {
    console.error('Chart.js is not loaded');
    return;
  }
  // Destroy existing chart first
  if (charts.factor) {
    charts.factor.destroy();
    charts.factor = null;
  }
  const ctx = els.factorCanvas.getContext('2d');
  const labels = factors.map(f => f.name);
  const data = factors.map(f => f.score);
  const colors = data.map(s => colorForScore(s));
  charts.factor = new Chart(ctx, {
    type: 'bar',
    data: { labels, datasets: [{ label: 'Factor score', data, backgroundColor: colors, borderRadius: 8 }] },
    options: {
      scales: { y: { min: 0, max: 100, ticks: { stepSize: 20 } } },
      plugins: { legend: { display: false } },
    },
  });
}

function hookUI() {
  els.analyze.addEventListener('click', async () => {
    const text = (els.input.value || '').trim();
    if (!text) { setStatus('Please enter some text to analyze.'); return; }

    try {
      setStatus('Analyzing…');
      els.analyze.disabled = true;
      els.loadingOverlay.classList.remove('hidden');
      const result = await analyzeText(text);
      updateUI(result, text);
      setStatus('');
    } catch (err) {
      console.error(err);
      setStatus(err.message || String(err));
    } finally {
      els.analyze.disabled = false;
      els.loadingOverlay.classList.add('hidden');
    }
  });

  els.clear.addEventListener('click', () => {
    els.input.value = '';
    setStatus('');
  });

  // Settings modal
  els.openSettings.addEventListener('click', () => els.settingsModal.classList.remove('hidden'));
  els.closeSettings.addEventListener('click', () => els.settingsModal.classList.add('hidden'));
  els.saveKey.addEventListener('click', () => { saveApiKey(); els.settingsModal.classList.add('hidden'); });
  els.removeKey.addEventListener('click', () => { removeApiKey(); });

  // Persist model select
  els.model.addEventListener('change', () => localStorage.setItem(STORAGE_KEYS.model, els.model.value));
  els.useSearch.addEventListener('change', () => localStorage.setItem(STORAGE_KEYS.useSearch, String(els.useSearch.checked)));

  // Detect models
  if (els.detectModelsBtn) {
    els.detectModelsBtn.addEventListener('click', async () => {
      const key = getApiKey();
      if (!key) { setStatus('Add your API key in Settings to detect models.'); return; }
      try {
        setStatus('Detecting available models…');
        els.detectModelsBtn.disabled = true;
        const models = await detectAvailableModels(key);
        if (!models.length) { setStatus('No compatible models found for v1beta.'); return; }
        localStorage.setItem(STORAGE_KEYS.modelsCache, JSON.stringify(models));
        setModelOptions(models);
        if (!models.includes(els.model.value)) {
          els.model.value = models[0];
          localStorage.setItem(STORAGE_KEYS.model, models[0]);
        }
        setStatus(`Detected ${models.length} models.`);
      } catch (e) {
        console.error(e);
        setStatus(e.message || 'Failed to detect models.');
      } finally {
        els.detectModelsBtn.disabled = false;
      }
    });
  }
}

function init() {
  loadFromStorage();
  hookUI();
  
  // Auto-detect models if API key exists and no models cached yet
  const key = getApiKey();
  const cached = localStorage.getItem(STORAGE_KEYS.modelsCache);
  if (key && !cached) {
    detectAvailableModels(key).then(models => {
      if (Array.isArray(models) && models.length) {
        localStorage.setItem(STORAGE_KEYS.modelsCache, JSON.stringify(models));
        setModelOptions(models);
        els.model.value = models[0];
        localStorage.setItem(STORAGE_KEYS.model, models[0]);
      }
    }).catch(() => {});
  }
}

init();

// Utilities
function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, s => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[s]));
}

// Model utilities and detection
function setModelOptions(modelIds, current) {
  try {
    const sel = els.model;
    const prev = current || sel.value;
    sel.innerHTML = '';
    
    // Add a helpful first option
    if (!modelIds.length) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'No models detected - click Detect models';
      sel.appendChild(opt);
      return;
    }
    
    for (const id of modelIds) {
      const opt = document.createElement('option');
      const clean = String(id).replace(/^models\//, '');
      opt.value = clean;
      // Short labels: gemini-2.5-flash -> 2.5 Flash
      opt.textContent = clean
        .replace(/^gemini-/, '')
        .replace(/-latest$/, ' (latest)')
        .replace(/-preview.*/, ' (preview)')
        .replace(/-exp.*/, ' (exp)')
        .replace(/^(\d\.\d)/, 'v$1');
      sel.appendChild(opt);
    }
    const values = modelIds.map(x => String(x).replace(/^models\//, ''));
    if (values.includes(prev)) sel.value = prev; 
    else sel.value = values[0] || prev;
  } catch {}
}

async function detectAvailableModels(apiKey) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url);
  if (!res.ok) {
    const t = await res.text().catch(() => '');
    throw new Error(`ListModels failed: ${res.status} ${t}`);
  }
  const json = await res.json();
  const list = Array.isArray(json.models) ? json.models : [];
  const models = list
    .map(m => ({ 
      name: (m.name || '').replace(/^models\//, ''), 
      methods: m.supportedGenerationMethods || [],
      display: m.displayName || ''
    }))
    .filter(m => m.name && m.methods.includes('generateContent'))
    .filter(m => /^gemini-(2\.|flash-latest|pro-latest)/.test(m.name)) // Gemini 2.x and latest aliases
    .map(m => ({ id: m.name, label: m.display || m.name }));
  
  // Sort: 2.5 flash > 2.0 flash > 2.5 pro > 2.0 pro, stable > preview > exp
  const sorted = models.sort((a,b) => {
    const score = s => {
      let val = 0;
      if (s.includes('2.5')) val += 0;
      else if (s.includes('2.0')) val += 10;
      else val += 20;
      
      if (s.includes('flash')) val += 0;
      else if (s.includes('pro')) val += 5;
      
      if (s.includes('-exp')) val += 2;
      else if (s.includes('-preview')) val += 1;
      
      if (s.includes('lite')) val += 0.5;
      return val;
    };
    return score(a.id) - score(b.id);
  });
  
  return Array.from(new Set(sorted.map(m => m.id)));
}
