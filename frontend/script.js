// ===== 1. API KEY & MODELS =====
let API_KEY = localStorage.getItem('jarvis_key');
function askKey() {
  API_KEY = prompt('Enter your Gemini API Key:');
  if (API_KEY) localStorage.setItem('jarvis_key', API_KEY.trim());
}
if (!API_KEY) askKey();

const MODELS = ["gemini-3.5-flash", "gemini-3.1-flash-lite", "gemini-flash-latest"];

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
          body: JSON.stringify({ contents })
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
    box.innerText = 'J.A.R.V.I.S: ERROR - ' + e.message;
  }
  chat.scrollTop = chat.scrollHeight;
}

function askGemini(p) {
  const contents = MEMORY.slice(-12).map(m => ({ role: m.role, parts: [{ text: m.text }] }));
  contents.push({ role: 'user', parts: [{ text: p }] });
  respond(contents, p, 'Thinking...');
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
      const q = input.value.trim() || 'What do you see? Describe briefly.';
      add('YOU: [IMAGE] ' + q, 'user');
      input.value = '';
      respond([{ role: 'user', parts: [{ text: q }, { inline_data: { mime_type: file.type, data } }] }],
              '[IMAGE] ' + q, 'Analyzing image...');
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
if (SR && micBtn) {
  const rec = new SR();
  rec.lang = 'en-US';
  rec.onresult = e => send(e.results[0][0].transcript);
  rec.onerror = e => add('SYSTEM: Mic error - ' + e.error, 'ai');
  rec.onend = () => { micBtn.innerText = '🎙️'; };
  micBtn.onclick = () => {
    try { rec.start(); micBtn.innerText = 'LISTENING...'; } catch (e) {}
  };
}

function speak(t) {
  if (!window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(t);
  u.rate = 1.05;
  u.pitch = 0.85;
  const v = speechSynthesis.getVoices().find(v => v.lang.startsWith('en'));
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
    add('SYSTEM: Memory cleared.', 'ai');
  };
}
