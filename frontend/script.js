// ===== 1. API KEY =====
let API_KEY = localStorage.getItem('jarvis_key');
if (!API_KEY) {
  API_KEY = prompt('Enter your Gemini API Key:');
  if (API_KEY) localStorage.setItem('jarvis_key', API_KEY);
}

// ===== 2. MODELS =====
const MODELS = ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-flash-latest"];
const chat = document.getElementById('chat');
const input = document.getElementById('msg');
const micBtn = document.getElementById('mic');
const sendBtn = document.getElementById('send');

// యూజర్ ఏ భాషలో అడిగితే ఆ భాషలోనే జవాబు
const SYSTEM_PROMPT = "You are J.A.R.V.I.S, a helpful assistant. Reply in the same language the user used. If the user writes or speaks fully in English, reply in English. If the user uses Telugu, or a mix of Telugu and English, reply in simple spoken Telugu using Telugu script. Keep answers short and clear. Do not use markdown, bullets or symbols.";

// ===== 3. GEMINI BRAIN =====
async function callGemini(p) {
  let lastErr;
  for (const m of MODELS) {
    try {
      const res = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/" + m + ":generateContent?key=" + API_KEY,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
            contents: [{ parts: [{ text: p }] }]
          })
        });
      const data = await res.json();
      if (data.error) throw new Error(data.error.message);
      return data.candidates[0].content.parts[0].text;
    } catch (e) {
      lastErr = e;
    }
  }
  if (/api key/i.test(lastErr.message)) localStorage.removeItem('jarvis_key');
  throw lastErr;
}

async function askGemini(p) {
  const box = add('J.A.R.V.I.S: Thinking...', 'ai');
  try {
    const reply = await callGemini(p);
    box.innerText = 'J.A.R.V.I.S: ' + reply;
    speak(reply);
  } catch (e) {
    box.innerText = 'J.A.R.V.I.S: ERROR - ' + e.message;
  }
}

// ===== 4. SEND (button + Enter) =====
function sendText() {
  const t = input.value.trim();
  if (!t) return;
  add('YOU: ' + t, 'user');
  input.value = '';
  askGemini(t);
}
sendBtn.onclick = sendText;
input.onkeydown = (e) => { if (e.key === 'Enter') sendText(); };

// ===== 5. SPEECH RECOGNITION (తెలుగు + English) =====
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SR) {
  const rec = new SR();
  let micLang = 'te-IN';
  let listening = false;
  rec.lang = micLang;

  micBtn.onclick = () => { listening ? rec.stop() : rec.start(); };

  // మైక్ బటన్ ఎక్కువసేపు నొక్కితే భాష మారుతుంది
  let pressTimer;
  micBtn.addEventListener('touchstart', () => {
    pressTimer = setTimeout(() => {
      micLang = (micLang === 'te-IN') ? 'en-IN' : 'te-IN';
      rec.lang = micLang;
      alert('Mic language: ' + (micLang === 'te-IN' ? 'Telugu' : 'English'));
    }, 800);
  });
  micBtn.addEventListener('touchend', () => clearTimeout(pressTimer));

  rec.onstart = () => { listening = true; micBtn.innerText = '🔴'; };
  rec.onend = () => { listening = false; micBtn.innerText = '🎤'; };
  rec.onerror = (e) => alert('Mic error: ' + e.error);
  rec.onresult = (e) => {
    input.value = e.results[0][0].transcript;
    sendText();
  };
} else {
  micBtn.onclick = () => alert('Voice input కోసం Chrome వాడండి.');
}

// ===== 6. TEXT-TO-SPEECH =====
let voices = [];
function loadVoices() { voices = speechSynthesis.getVoices(); }
if (window.speechSynthesis) {
  loadVoices();
  speechSynthesis.onvoiceschanged = loadVoices;
}

function speak(t) {
  if (!window.speechSynthesis) return;
  speechSynthesis.cancel();
  const isTelugu = /[\u0C00-\u0C7F]/.test(t);
  const u = new SpeechSynthesisUtterance(t);
  u.rate = 1;
  u.pitch = 1;
  if (isTelugu) {
    u.lang = 'te-IN';
    const v = voices.find(v => v.lang === 'te-IN') ||
              voices.find(v => v.lang.startsWith('te'));
    if (v) u.voice = v;
  } else {
    u.lang = 'en-IN';
    const v = voices.find(v => v.lang === 'en-IN') ||
              voices.find(v => v.lang.startsWith('en'));
    if (v) u.voice = v;
  }
  speechSynthesis.speak(u);
}

function add(t, w) {
  const d = document.createElement('div');
  d.className = 'msg ' + w;
  d.innerText = t;
  chat.appendChild(d);
  chat.scrollTop = chat.scrollHeight;
  return d;
}
