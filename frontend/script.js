// ===== 1. API KEY & SMART MODELS =====
let API_KEY = localStorage.getItem('jarvis_key');
if (!API_KEY) {
  API_KEY = prompt('Enter your Gemini API Key:');
  if (API_KEY) localStorage.setItem('jarvis_key', API_KEY);
}

const MODELS = ["gemini-3.5-flash", "gemini-3.1-flash-lite", "gemini-flash-latest"];
const RETRY_REGEX = /high demand|temporar|quota|rate|unavailable|deprecated|not found|not supported/i;

// ===== 2. MEMORY SYSTEM =====
let MEMORY = JSON.parse(localStorage.getItem('jarvis_memory') || '[]');
function saveMemory() {
  localStorage.setItem('jarvis_memory', JSON.stringify(MEMORY));
}

const chat = document.getElementById('chat');
const input = document.getElementById('msg');
const micBtn = document.getElementById('mic-btn');
const clearBtn = document.getElementById('clear-btn');
const camBtn = document.getElementById('cam-btn');
const imgInput = document.getElementById('img-input');
const sendBtn = document.getElementById('send');

function add(t, w) {
  const d = document.createElement('div');
  d.className = 'msg ' + w;
  d.innerText = t;
  chat.appendChild(d);
  chat.scrollTop = chat.scrollHeight;
  return d;
}

MEMORY.forEach(m => add((m.role === 'user' ? 'YOU: ' : 'J.A.R.V.I.S: ') + m.text, m.role === 'user' ? 'user' : 'ai'));

// ===== 3. GEMINI CORE (shared by text and vision) =====
async function requestGemini(contents) {
  let lastErr = new Error('No model responded');
  for (const m of MODELS) {
    try {
      const res = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/' + m + ':generateContent',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': API_KEY
          },
          body: JSON.stringify({ contents: contents })
        }
      );
      const data = await res.json();
      if (data.error) {
        lastErr = new Error(data.error.message);
        if (RETRY_REGEX.test(data.error.message)) continue;
        throw lastErr;
      }
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) {
        const reason = data.promptFeedback?.blockReason || data.candidates?.[0]?.finishReason || 'empty response';
        lastErr = new Error('No reply: ' + reason);
        continue;
      }
      return text;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

async function callGemini(p) {
  const contents = MEMORY.slice(-12).map(m => ({ role: m.role, parts: [{ text: m.text }] }));
  contents.push({ role: 'user', parts: [{ text: p }] });
  return requestGemini(contents);
}

async function askGemini(p) {
  const bubble = add('J.A.R.V.I.S: Thinking...', 'ai');
  try {
    const reply = await callGemini(p);
    MEMORY.push({ role: 'user', text: p });
    MEMORY.push({ role: 'model', text: reply });
    saveMemory();
    bubble.innerText = 'J.A.R.V.I.S: ' + reply;
    speak(reply);
  } catch (e) {
    bubble.innerText = 'J.A.R.V.I.S: ERROR - ' + e.message;
  }
}

// ===== 4. VISION ENGINE (EYES) =====
if (camBtn && imgInput) {
  camBtn.onclick = () => imgInput.click();
  imgInput.onchange = () => {
    const file = imgInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = reader.result.split(',')[1];
      const q = input.value.trim() || 'What do you see? Describe briefly.';
      add('YOU: [IMAGE] ' + q, 'user');
      input.value = '';
      imgInput.value = '';
      askVision(base64, file.type, q);
    };
    reader.readAsDataURL(file);
  };
}

async function askVision(base64, mime, q) {
  const bubble = add('J.A.R.V.I.S: Analyzing image...', 'ai');
  try {
    const reply = await requestGemini([
      { role: 'user', parts: [{ text: q }, { inline_data: { mime_type: mime, data: base64 } }] }
    ]);
    bubble.innerText = 'J.A.R.V.I.S: ' + reply;
    speak(reply);
  } catch (e) {
    bubble.innerText = 'J.A.R.V.I.S: ERROR - ' + e.message;
  }
}

// ===== 5. VOICE & UTILS =====
const VOICE_LANG = 'te-IN'; // ఇంగ్లీష్ కావాలంటే 'en-US' పెట్టండి

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SR && micBtn) {
  const rec = new SR();
  rec.lang = VOICE_LANG;
  let listening = false;

  rec.onresult = (e) => {
    const t = e.results[0][0].transcript;
    add('YOU: ' + t, 'user');
    askGemini(t);
  };
  rec.onerror = () => { listening = false; micBtn.innerText = '🎙'; };
  rec.onend = () => { listening = false; micBtn.innerText = '🎙'; };

  micBtn.onclick = () => {
    if (listening) { rec.stop(); return; }
    try {
      rec.start();
      listening = true;
      micBtn.innerText = 'LISTENING...';
    } catch (e) {
      listening = false;
    }
  };
}

let voices = [];
function loadVoices() { voices = speechSynthesis.getVoices(); }
loadVoices();
speechSynthesis.onvoiceschanged = loadVoices;

function speak(t) {
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(t);
  u.lang = VOICE_LANG;
  u.rate = 1.05;
  u.pitch = 0.85;
  const base = VOICE_LANG.split('-')[0];
  const v = voices.find(v => v.lang.startsWith(base));
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}

if (sendBtn) {
  sendBtn.onclick = () => {
    const t = input.value.trim();
    if (!t) return;
    add('YOU: ' + t, 'user');
    input.value = '';
    askGemini(t);
  };
}

if (input) {
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); sendBtn && sendBtn.click(); }
  });
}

if (clearBtn) {
  clearBtn.onclick = () => {
    MEMORY = [];
    saveMemory();
    chat.innerHTML = '';
    add('SYSTEM: Memory cleared.', 'ai');
  };
}
