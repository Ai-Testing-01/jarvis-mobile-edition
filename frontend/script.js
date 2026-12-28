// ===== 1. API KEY & MODELS =====
let API_KEY = localStorage.getItem('jarvis_key');
function askKey() {
  API_KEY = prompt('Enter your Gemini API Key:');
  if (API_KEY) localStorage.setItem('jarvis_key', API_KEY.trim());
}
if (!API_KEY) askKey();

const MODELS = ["gemini-3.5-flash", "gemini-3.1-flash-lite", "gemini-flash-latest"];

const SYSTEM_PROMPT = "You are J.A.R.V.I.S, a personal AI assistant. Always reply in simple, natural Telugu using Telugu script, even if the user writes in English. Keep replies short and clear. Use English only for technical words that have no common Telugu word.";

// ===== 2. MEMORY =====
let MEMORY = [];
try { MEMORY = JSON.parse(localStorage.getItem('jarvis_memory') || '[]'); } catch (e) {}
function saveMemory() {
  localStorage.setItem('jarvis_memory', JSON.stringify(MEMORY));
}

const $ = id => document.getElementById(id);
const chat = $('chat'), input = $('msg'), micBtn = $('mic-btn');
const clearBtn = $('clear-btn'), camBtn = $('cam-btn'), imgInput = $('img-input');

function add(t, w) {
  const d = document.createElement('div');
  d.className = 'msg ' + w;
  d.innerText = t;
  chat.appendChild(d);
  chat.scrollTop = chat.scrollHeight;
  return d;
}
MEMORY.forEach(m => add((m.role === 'user' ? 'YOU: ' : 'J.A.R.V.I.S: ') + m.text,
                        m.role === 'user' ? 'user' : 'ai'));

// ===== 3. GEMINI =====
async function generate(contents) {
  if (!API_KEY) askKey();
  if (!API_KEY) throw new Error('API key missing');
  let lastErr;
  for (const m of MODELS) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": API_KEY.trim() },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
            contents
          })
        });
      const data = await res.json();
      if (data.error) throw new Error(data.error.message);
      const text = data.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('');
      if (!text) throw new Error('Empty response');
      return text;
    } catch (e) {
      lastErr = e;
      if (/api key/i.test(e.message)) {
        localStorage.removeItem('jarvis_key');
        API_KEY = null;
        break;
      }
    }
  }
  throw lastErr;
}

async function respond(contents, userText, waitText) {
  const box = add('J.A.R.V.I.S: ' + waitText, 'ai');
  try {
    const reply = await generate(contents);
    MEMORY.push({ role: 'user', text: userText }, { role: 'model', text: reply });
    saveMemory();
    box.innerText = 'J.A.R.V.I.S: ' + reply;
    speak(reply);
  } catch (e) {
    box.innerText = 'J.A.R.V.I.S: లోపం - ' + e.message;
  }
  chat.scrollTop = chat.scrollHeight;
}

function askGemini(p) {
  const contents = MEMORY.slice(-12).map(m => ({ role: m.role, parts: [{ text: m.text }] }));
  contents.push({ role: 'user', parts: [{ text: p }] });
  respond(contents, p, 'ఆలోచిస్తున్నాను...');
}

// ===== 4. VISION =====
if (camBtn && imgInput) {
  camBtn.onclick = () => imgInput.click();
  imgInput.onchange = () => {
    const file = imgInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const data = reader.result.split(',')[1];
      const q = input.value.trim() || 'ఈ ఫోటోలో ఏముందో క్లుప్తంగా చెప్పు.';
      add('YOU: [IMAGE] ' + q, 'user');
      input.value = '';
      respond([{ role: 'user', parts: [{ text: q }, { inline_data: { mime_type: file.type, data } }] }],
              '[IMAGE] ' + q, 'ఫోటో చూస్తున్నాను...');
      imgInput.value = '';
    };
    reader.readAsDataURL(file);
  };
}

// ===== 5. VOICE & UTILS =====
function send(t) {
  add('YOU: ' + t, 'user');
  askGemini(t);
}

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const stateEl = $('state');
function setState(t) { if (stateEl) stateEl.innerText = t; }

if (SR && micBtn) {
  const rec = new SR();
  rec.lang = 'te-IN';
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  rec.continuous = false;
  let listening = false;

  rec.onstart = () => {
    listening = true;
    micBtn.classList.add('listening');
    setState('వింటున్నాను... తెలుగులో చెప్పండి');
  };
  rec.onresult = e => {
    const text = e.results[0][0].transcript;
    if (text && text.trim()) send(text.trim());
  };
  rec.onerror = e => {
    let msg = e.error;
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') msg = 'మైక్ అనుమతి ఇవ్వలేదు. బ్రౌజర్ సెట్టింగ్స్‌లో మైక్ Allow చెయ్యండి.';
    else if (e.error === 'no-speech') msg = 'ఏమీ వినబడలేదు, మళ్ళీ ప్రయత్నించండి.';
    else if (e.error === 'language-not-supported') msg = 'ఈ ఫోన్‌లో తెలుగు వాయిస్ సపోర్ట్ లేదు. Google వాయిస్ టైపింగ్‌లో తెలుగు డౌన్‌లోడ్ చెయ్యండి.';
    else if (e.error === 'network') msg = 'ఇంటర్నెట్ సమస్య, మళ్ళీ ప్రయత్నించండి.';
    add('SYSTEM: ' + msg, 'ai');
  };
  rec.onend = () => {
    listening = false;
    micBtn.classList.remove('listening');
    setState('సిద్ధంగా ఉంది');
  };
  micBtn.onclick = () => {
    if (listening) { rec.stop(); return; }
    speechSynthesis.cancel();
    try {
      rec.lang = 'te-IN';
      rec.start();
    } catch (e) {
      add('SYSTEM: మైక్ ప్రారంభం కాలేదు - ' + e.message, 'ai');
    }
  };
} else if (micBtn) {
  micBtn.onclick = () => add('SYSTEM: ఈ బ్రౌజర్‌లో వాయిస్ ఇన్‌పుట్ లేదు. Chrome ఉపయోగించండి.', 'ai');
}

let voices = [];
function loadVoices() { voices = speechSynthesis.getVoices(); }
if (window.speechSynthesis) {
  loadVoices();
  speechSynthesis.onvoiceschanged = loadVoices;
}

function speak(t) {
  if (!window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(t);
  const isTelugu = /[\u0C00-\u0C7F]/.test(t);
  u.lang = isTelugu ? 'te-IN' : 'en-US';
  u.rate = 1;
  u.pitch = 1;
  const v = voices.find(v => v.lang.replace('_', '-').startsWith(isTelugu ? 'te' : 'en'));
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}

function sendTyped() {
  const t = input.value.trim();
  if (!t) return;
  input.value = '';
  send(t);
}
$('send').onclick = sendTyped;
input.onkeydown = e => { if (e.key === 'Enter') sendTyped(); };

if (clearBtn) {
  clearBtn.onclick = () => {
    MEMORY = [];
    saveMemory();
    chat.innerHTML = '';
    add('SYSTEM: మెమరీ క్లియర్ అయింది.', 'ai');
  };
}
