'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const PORT = process.env.PORT || 3000;
const HOST = '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon'
};

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1024 * 1024) {
        reject(new Error('Request body too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!body.trim()) return resolve({});
      try { resolve(JSON.parse(body)); }
      catch { reject(new Error('Invalid JSON')); }
    });
    req.on('error', reject);
  });
}

function cleanText(value, fallback = '') {
  const text = String(value == null ? '' : value).trim().replace(/\s+/g, ' ');
  return text || fallback;
}

function detectLanguage(text) {
  if (/[\u0600-\u06FF]/.test(text)) return 'ur';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  if (/\b(mera|meri|mujhe|karo|banao|chahiye|video banao|kahani)\b/i.test(text)) return 'roman-urdu';
  return 'en';
}

function titleCase(text) {
  return text.replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
}

function makeTitles(topic) {
  const base = titleCase(cleanText(topic, 'Amazing Adventure').replace(/^(give|make|write|title|for|a|an|the)\s+/gi, '').slice(0, 70));
  return [
    `${base}!`,
    `The Amazing ${base}`,
    `${base} - A Fun New Adventure`,
    `What Happens in ${base}?`,
    `${base} | Hugo AI`
  ];
}

function parseDurationSeconds(input, fallback = 30) {
  if (typeof input === 'number' && Number.isFinite(input)) return clampDuration(input);
  const text = cleanText(input).toLowerCase();
  if (!text) return fallback;
  const minute = text.match(/(\d+(?:\.\d+)?)\s*(min|minute|minutes)/);
  if (minute) return clampDuration(Math.round(parseFloat(minute[1]) * 60));
  const second = text.match(/(\d+(?:\.\d+)?)\s*(sec|second|seconds|s\b)/);
  if (second) return clampDuration(Math.round(parseFloat(second[1])));
  const number = Number(text);
  return Number.isFinite(number) ? clampDuration(number) : fallback;
}

function clampDuration(seconds) {
  return Math.max(10, Math.min(600, Math.round(seconds || 30)));
}

function categoryLabel(category) {
  const map = {
    film: 'Film Story',
    kids: 'Kids',
    cartoon3d: '3D Cartoon',
    music: 'Music Video',
    funny: 'Funny Clip'
  };
  return map[category] || cleanText(category, '3D Cartoon');
}

function buildPack(options = {}) {
  const idea = cleanText(options.idea || options.prompt || options.message, 'Hugo and the Flying Umbrella Rescue');
  const durationSeconds = parseDurationSeconds(options.durationSeconds || options.duration, 30);
  const category = cleanText(options.category, 'cartoon3d');
  const style = cleanText(options.style, '3D Cartoon');
  const size = cleanText(options.size, '16:9');
  const sceneCount = Math.ceil(durationSeconds / 10);
  const beats = [
    'opens with a bright mystery hook and the main character noticing something surprising',
    'the character makes a funny first attempt and the problem grows',
    'a friend arrives with a clever clue and teamwork begins',
    'the plan almost works, then a playful twist changes everything',
    'the characters solve the problem together with kindness and courage',
    'a warm celebration ending with a clear happy payoff'
  ];
  const dialogues = [
    'Whoa! Did you see that?',
    'Do not worry, I have an idea!',
    'We can do this together!',
    'Almost there... keep going!',
    'We did it! Great teamwork!',
    'That was the best adventure ever!'
  ];
  const scenes = Array.from({ length: sceneCount }, (_, i) => {
    const start = i * 10;
    const end = Math.min(durationSeconds, start + 10);
    const beat = beats[Math.min(beats.length - 1, Math.floor(i / Math.max(1, Math.ceil(sceneCount / beats.length))))];
    const dialogue = dialogues[i % dialogues.length];
    return {
      scene: i + 1,
      time: `${formatTime(start)}-${formatTime(end)}`,
      durationSeconds: end - start,
      imagePrompt: `${style} scene, ${size}, full colour, deep focus, characters large and fully visible: ${idea}. Scene ${i + 1}: the story ${beat}. Bright cheerful lighting, clean composition, no text, no watermark.`,
      videoPrompt: `${style} animated video, ${size}, Scene ${i + 1} (${formatTime(start)}-${formatTime(end)}): ${idea}. The action ${beat}. Smooth camera push-in, expressive faces, clear lip-sync on the dialogue, consistent characters and background, no on-screen text.`,
      dialogue,
      voiceDirection: 'Cheerful, clear voice; speaker faces camera or three-quarter view; mouth moves word by word with the line.',
      music: i === 0
        ? 'Bright playful orchestral music starts strong and clear, then dips under dialogue.'
        : 'Continuous cheerful background music, strong and clear, dipping under dialogue.',
      camera: i % 3 === 0 ? 'Wide establishing shot, slow push-in.' : i % 3 === 1 ? 'Medium shot, gentle pan following the action.' : 'Hero shot, character large in frame, steady camera.'
    };
  });
  return {
    title: titleCase(idea.slice(0, 80)),
    idea,
    category: categoryLabel(category),
    style,
    size,
    durationSeconds,
    sceneCount,
    parts: Math.ceil(sceneCount / 6),
    scenes
  };
}

function formatTime(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function chatResponse(body = {}) {
  const message = cleanText(body.message || body.prompt);
  const mode = cleanText(body.mode, 'chat').toLowerCase();
  const lower = message.toLowerCase();
  const lang = detectLanguage(message);

  if (!message) {
    return { type: 'message', reply: 'Write your idea and I will help you.' };
  }

  if (/^(hi|hello|hey|assalamualaikum|salam|namaste)[!. ]*$/i.test(message)) {
    const reply = lang === 'hi'
      ? 'नमस्ते! मैं ठीक हूँ, आप कैसे हैं?'
      : lang === 'ur'
        ? 'السلام علیکم! میں ٹھیک ہوں، آپ کیسے ہیں؟'
        : lang === 'roman-urdu'
          ? 'Assalamualaikum! Main theek hoon, aap kaise hain?'
          : 'Hi! I am fine, how are you?';
    return { type: 'message', reply };
  }

  if (/\b(title|titles|hashtag|hashtags|description|keywords|seo)\b/.test(lower) && !/\b(video prompt|image prompt|make video|create video)\b/.test(lower)) {
    const topic = message
      .replace(/\b(give|make|write|please|title|titles|hashtag|hashtags|description|keywords|seo|for|my|video)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim() || 'Amazing Adventure';
    return {
      type: 'titles',
      reply: 'Here are title options:',
      titles: makeTitles(topic),
      hashtags: ['#HugoAI', '#KidsCartoon', '#Animation', '#FunnyCartoon', '#FamilyFun']
    };
  }

  if (/\bconnect\b.*\bgoogle\b|\bgoogle\b.*\bconnect\b/.test(lower)) {
    return { type: 'connect', target: 'Google', reply: 'Open Connect and choose Google. Google sign-in is completed securely on Google\'s own page.' };
  }
  if (/\bconnect\b.*\bblender\b|\bblender\b.*\bconnect\b/.test(lower)) {
    return { type: 'connect', target: 'Blender', reply: 'Open Connect and choose Blender. Blender connects through the bridge running on your own computer.' };
  }

  if (mode === 'image' || /\b(image prompt|make image|create image|generate image|picture)\b/.test(lower)) {
    const idea = message.replace(/\b(make|create|generate|image|picture|prompt|please)\b/gi, ' ').replace(/\s+/g, ' ').trim() || message;
    return {
      type: 'image-prompt',
      reply: 'Here is your image prompt:',
      imagePrompt: `Full-colour ${cleanText(body.style, '3D Cartoon')} image, ${cleanText(body.size, '16:9')}, deep focus, main subject large and fully visible: ${idea}. Bright cheerful lighting, clean composition, no text, no watermark.`
    };
  }

  const wantsVideo = mode === 'video' || mode === 'animation' || /\b(make|create|generate)\b.*\b(video|animation|clip|story)\b/.test(lower) || /\b(video prompt|scene prompts|second by second)\b/.test(lower);
  if (wantsVideo) {
    const pack = buildPack({
      idea: message,
      durationSeconds: body.durationSeconds || body.duration || parseDurationSeconds(message, 30),
      category: body.category,
      style: body.style,
      size: body.size
    });
    return {
      type: 'pack',
      reply: `Your ${pack.durationSeconds}-second ${pack.category} pack is ready with ${pack.sceneCount} scene${pack.sceneCount === 1 ? '' : 's'}.`,
      pack
    };
  }

  if (/\b(price|package|packages|token|tokens|plan|plans)\b/.test(lower)) {
    return {
      type: 'packages',
      reply: 'Free Basic gives 500 tokens. Standard is $9.10 for 660 tokens, Pro is $32.86 for 3,000, Premier is $182.29 for 18,000, and Ultra+ is $545.29 for 57,000.'
    };
  }

  const reply = lang === 'hi'
    ? `समझ गया। आपने कहा: “${message}”। अगर आप वीडियो, इमेज या टाइटल चाहते हैं तो बस बता दीजिए।`
    : lang === 'roman-urdu'
      ? `Samajh gaya. Aap ne kaha: “${message}”. Agar video, image ya title chahiye to bata dein.`
      : `Got it. You said: “${message}”. Tell me if you would like a video, an image, or titles for it.`;
  return { type: 'message', reply };
}

async function handleApi(req, res, pathname) {
  if (pathname === '/health' && req.method === 'GET') {
    return sendJson(res, 200, { ok: true, app: 'Hugo AI', status: 'running' });
  }
  if (pathname === '/api/chat' && req.method === 'POST') {
    const body = await readJson(req);
    return sendJson(res, 200, chatResponse(body));
  }
  if (pathname === '/api/pack' && req.method === 'POST') {
    const body = await readJson(req);
    return sendJson(res, 200, { ok: true, pack: buildPack(body) });
  }
  if (pathname === '/api/packages' && req.method === 'GET') {
    return sendJson(res, 200, {
      packages: [
        { name: 'Free Basic', priceUsd: 0, tokens: 500 },
        { name: 'Standard', priceUsd: 9.10, tokens: 660 },
        { name: 'Pro', priceUsd: 32.86, tokens: 3000 },
        { name: 'Premier', priceUsd: 182.29, tokens: 18000 },
        { name: 'Ultra+', priceUsd: 545.29, tokens: 57000 }
      ],
      paymentMethods: [
        { name: 'Easypaisa', status: 'ON' },
        { name: 'Meezan Bank', status: 'ON' },
        { name: 'HBL', status: 'ON' },
        { name: 'International Card', status: 'Gateway pending' }
      ]
    });
  }
  return sendJson(res, 404, { ok: false, error: 'Not found' });
}

function serveStatic(req, res, pathname) {
  let filePath = pathname === '/' ? path.join(PUBLIC_DIR, 'index.html') : path.join(PUBLIC_DIR, pathname);
  const normalized = path.normalize(filePath);
  if (!normalized.startsWith(PUBLIC_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Forbidden');
  }
  fs.stat(normalized, (err, stats) => {
    const target = !err && stats.isFile() ? normalized : path.join(PUBLIC_DIR, 'index.html');
    fs.readFile(target, (readErr, data) => {
      if (readErr) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Server error');
      }
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(target).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': target.endsWith('index.html') ? 'no-cache' : 'public, max-age=3600'
      });
      res.end(req.method === 'HEAD' ? undefined : data);
    });
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (url.pathname === '/health' || url.pathname.startsWith('/api/')) {
      return await handleApi(req, res, url.pathname);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    }
    return serveStatic(req, res, decodeURIComponent(url.pathname));
  } catch (error) {
    return sendJson(res, 400, { ok: false, error: error.message || 'Bad request' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Hugo AI running on http://${HOST}:${PORT}`);
});
