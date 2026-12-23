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
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS'
  });
  res.end(body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 15 * 1024 * 1024) {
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


// ---- Dialogue languages for video packs ----
const DIALOGUE_LANGUAGES = {
  en: { label: 'English', lines: ['Whoa! Did you see that?', 'Do not worry, I have an idea!', 'We can do this together!', 'Almost there... keep going!', 'We did it! Great teamwork!', 'That was the best adventure ever!'] },
  hi: { label: 'Hindi', lines: ['वाह! क्या तुमने वह देखा?', 'चिंता मत करो, मेरे पास एक आइडिया है!', 'हम यह साथ मिलकर कर सकते हैं!', 'बस थोड़ा और... चलते रहो!', 'हमने कर दिखाया! शानदार टीमवर्क!', 'यह अब तक का सबसे अच्छा एडवेंचर था!'] },
  ur: { label: 'Urdu', lines: ['واہ! کیا تم نے وہ دیکھا؟', 'فکر نہ کرو، میرے پاس ایک آئیڈیا ہے!', 'ہم یہ مل کر کر سکتے ہیں!', 'بس تھوڑا سا اور... چلتے رہو!', 'ہم نے کر دکھایا! شاندار ٹیم ورک!', 'یہ اب تک کا سب سے بہترین ایڈونچر تھا!'] },
  fr: { label: 'French', lines: ['Waouh ! Tu as vu ça ?', "Ne t'inquiète pas, j'ai une idée !", 'On peut le faire ensemble !', 'On y est presque... continue !', "On a réussi ! Super travail d'équipe !", "C'était la plus belle aventure de toutes !"] },
  es: { label: 'Spanish', lines: ['¡Guau! ¿Viste eso?', 'No te preocupes, ¡tengo una idea!', '¡Podemos hacerlo juntos!', 'Ya casi... ¡sigue adelante!', '¡Lo logramos! ¡Gran trabajo en equipo!', '¡Fue la mejor aventura de todas!'] },
  ar: { label: 'Arabic', lines: ['واو! هل رأيت ذلك؟', 'لا تقلق، لدي فكرة!', 'يمكننا فعل هذا معًا!', 'اقتربنا... واصل التقدم!', 'لقد نجحنا! عمل جماعي رائع!', 'كانت هذه أفضل مغامرة على الإطلاق!'] },
  'roman-urdu': { label: 'Roman Urdu', lines: ['Wah! Kya tum ne woh dekha?', 'Fikar na karo, mere paas ek idea hai!', 'Hum ye mil kar kar sakte hain!', 'Bas thoda sa aur... chalte raho!', 'Hum ne kar dikhaya! Shandaar teamwork!', 'Ye ab tak ka sab se best adventure tha!'] }
};
function normalizeDialogueLanguage(value) {
  const v = String(value == null ? '' : value).trim().toLowerCase().replace(/[_\s]+/g, '-');
  if (!v || v === 'auto') return null;
  const aliases = { english:'en', en:'en', hindi:'hi', hi:'hi', urdu:'ur', ur:'ur', french:'fr', francais:'fr', 'français':'fr', fr:'fr', spanish:'es', espanol:'es', 'español':'es', es:'es', arabic:'ar', ar:'ar', 'roman-urdu':'roman-urdu', romanurdu:'roman-urdu', off:'off', none:'off', 'dialogue-off':'off' };
  return aliases[v] || null;
}
function detectDialogueLanguage(text) {
  const t = String(text || '').toLowerCase();
  const langs = [
    ['roman-urdu', 'roman urdu|roman-urdu'],
    ['hi', 'hindi|हिंदी|हिन्दी'],
    ['ur', 'urdu|اردو'],
    ['fr', 'french|français|francais|फ़्रेंच|فرانسیسی'],
    ['es', 'spanish|español|espanol|स्पेनिश|ہسپانوی'],
    ['ar', 'arabic|अरबी|عربی'],
    ['en', 'english|अंग्रेज़ी|انگریزی']
  ];
  for (const [code, words] of langs) {
    const w = '(?:' + words + ')';
    if (new RegExp('dialog\\w*[^.!?]{0,24}?' + w).test(t) ||
        new RegExp(w + '[^.!?]{0,24}?(dialog|mein|men|language|zubaan|zuban|bhasha|भाषा|زبان)').test(t) ||
        new RegExp('\\b(in|mein|men)\\s+' + w + '\\b').test(t)) return code;
  }
  if (/(dialogue|dialog)\s*(off|band|nahi|नहीं|بند)/.test(t)) return 'off';
  return null;
}
// ---- end dialogue languages ----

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
  const dialogueLanguage = detectDialogueLanguage(idea) || normalizeDialogueLanguage(options.dialogueLanguage) || 'en'; // chat ask wins over selector
  const dialogueInfo = DIALOGUE_LANGUAGES[dialogueLanguage] || null;
  const dialogueLabel = dialogueInfo ? dialogueInfo.label : 'Off';
  const dialogues = dialogueInfo ? dialogueInfo.lines : [null];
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
      videoPrompt: `${style} animated video, ${size}, Scene ${i + 1} (${formatTime(start)}-${formatTime(end)}): ${idea}. The action ${beat}. Smooth camera push-in, expressive faces, ${dialogue ? `clear lip-sync on the ${dialogueLabel} dialogue \u201C${dialogue}\u201D` : 'no dialogue'}, consistent characters and background, no on-screen text.`,
      dialogue,
      voiceDirection: dialogue ? `Cheerful, clear ${dialogueLabel} voice; dialogue spoken in ${dialogueLabel}; speaker faces camera or three-quarter view; mouth moves word by word with the line.` : 'No dialogue in this scene; natural ambience and background music only.',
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
    dialogueLanguage,
    dialogueLanguageLabel: dialogueLabel,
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

// ---- Hugo AI chat brain: intent-only, answers in the user's language ----
function detectChatLang(text) {
  if (/[\u0600-\u06FF]/.test(text)) return 'ur';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  if (/\b(kaise|kaisa|kaisi|kya|kyun|kyu|mera|meri|mujhe|aap|tum|batao|bataein|batayein|chahiye|shukriya|dhanyavad|kahani|banao|karo|nahi|haan|theek|accha|acha|kaun|kahan|kab|kitna|kitne|madad|dost|bhai|janab|suno|likho|samjhao|seekhna|paisa|kamana|zindagi|mohabbat|khana|pani|ghar|school|mazaak|latifa|waqt|aaj|kal|subah|raat|urdu|hindi|ka|ki|ke|hai|hain|hoon|raha|rahi|rahe|bore|khaya|banoge|ban sakte|so raha|so rahe)\b/i.test(text)) return 'roman';
  return 'en';
}
function L(lang, en, roman, hi, ur) {
  return lang === 'roman' ? roman : lang === 'hi' ? hi : lang === 'ur' ? ur : en;
}
// --- Capital-city intent: built-in country map, answered locally BEFORE
// Pollinations/Wikipedia (which misread "USA ka capital" as a company). ---
// [aliases, display, capital, displayHi, capitalHi, displayUr, capitalUr]
const CAPITALS = [
  [['usa', 'u s a', 'america', 'united states', 'united states of america', 'अमेरिका', 'امریکہ', 'امریکا'], 'USA', 'Washington, D.C.', 'अमेरिका', 'वाशिंगटन डी.सी.', 'امریکہ', 'واشنگٹن ڈی سی'],
  [['pakistan', 'पाकिस्तान', 'پاکستان'], 'Pakistan', 'Islamabad', 'पाकिस्तान', 'इस्लामाबाद', 'پاکستان', 'اسلام آباد'],
  [['india', 'bharat', 'hindustan', 'भारत', 'इंडिया', 'بھارت', 'انڈیا'], 'India', 'New Delhi', 'भारत', 'नई दिल्ली', 'بھارت', 'نئی دہلی'],
  [['uk', 'u k', 'united kingdom', 'britain', 'england', 'ब्रिटेन', 'इंग्लैंड', 'برطانیہ', 'انگلینڈ'], 'UK', 'London', 'ब्रिटेन', 'लंदन', 'برطانیہ', 'لندن'],
  [['china', 'चीन', 'چین'], 'China', 'Beijing', 'चीन', 'बीजिंग', 'چین', 'بیجنگ'],
  [['japan', 'जापान', 'جاپان'], 'Japan', 'Tokyo', 'जापान', 'टोक्यो', 'جاپان', 'ٹوکیو'],
  [['france', 'फ्रांस', 'فرانس'], 'France', 'Paris', 'फ्रांस', 'पेरिस', 'فرانس', 'پیرس'],
  [['germany', 'जर्मनी', 'جرمنی'], 'Germany', 'Berlin', 'जर्मनी', 'बर्लिन', 'جرمنی', 'برلن'],
  [['canada', 'कनाडा', 'کینیڈا'], 'Canada', 'Ottawa', 'कनाडा', 'ओटावा', 'کینیڈا', 'اوٹاوا'],
  [['australia', 'ऑस्ट्रेलिया', 'آسٹریلیا'], 'Australia', 'Canberra', 'ऑस्ट्रेलिया', 'कैनबरा', 'آسٹریلیا', 'کینبرا'],
  [['uae', 'u a e', 'united arab emirates', 'यूएई', 'متحدہ عرب امارات'], 'UAE', 'Abu Dhabi', 'यूएई', 'अबू धाबी', 'متحدہ عرب امارات', 'ابوظہبی'],
  [['saudi arabia', 'saudi', 'सऊदी अरब', 'سعودی عرب'], 'Saudi Arabia', 'Riyadh', 'सऊदी अरब', 'रियाद', 'سعودی عرب', 'ریاض'],
  [['turkey', 'turkiye', 'तुर्की', 'ترکی'], 'Turkey', 'Ankara', 'तुर्की', 'अंकारा', 'ترکی', 'انقرہ'],
  [['iran', 'ईरान', 'ایران'], 'Iran', 'Tehran', 'ईरान', 'तेहरान', 'ایران', 'تہران'],
  [['afghanistan', 'अफ़ग़ानिस्तान', 'افغانستان'], 'Afghanistan', 'Kabul', 'अफ़ग़ानिस्तान', 'काबुल', 'افغانستان', 'کابل'],
  [['bangladesh', 'बांग्लादेश', 'بنگلہ دیش'], 'Bangladesh', 'Dhaka', 'बांग्लादेश', 'ढाका', 'بنگلہ دیش', 'ڈھاکہ'],
  [['nepal', 'नेपाल', 'نیپال'], 'Nepal', 'Kathmandu', 'नेपाल', 'काठमांडू', 'نیپال', 'کھٹمنڈو'],
  [['sri lanka', 'श्रीलंका', 'سری لنکا'], 'Sri Lanka', 'Colombo', 'श्रीलंका', 'कोलंबो', 'سری لنکا', 'کولمبو'],
  [['russia', 'रूस', 'روس'], 'Russia', 'Moscow', 'रूस', 'मॉस्को', 'روس', 'ماسکو'],
  [['italy', 'इटली', 'اٹلی'], 'Italy', 'Rome', 'इटली', 'रोम', 'اٹلی', 'روم'],
  [['spain', 'स्पेन', 'اسپین'], 'Spain', 'Madrid', 'स्पेन', 'मैड्रिड', 'اسپین', 'میڈرڈ'],
  [['brazil', 'ब्राज़ील', 'برازیل'], 'Brazil', 'Brasilia', 'ब्राज़ील', 'ब्राज़ीलिया', 'برازیل', 'برازیلیا'],
  [['egypt', 'मिस्र', 'مصر'], 'Egypt', 'Cairo', 'मिस्र', 'काहिरा', 'مصر', 'قاہرہ'],
  [['qatar', 'क़तर', 'قطر'], 'Qatar', 'Doha', 'क़तर', 'दोहा', 'قطر', 'دوحہ'],
  [['kuwait', 'कुवैत', 'کویت'], 'Kuwait', 'Kuwait City', 'कुवैत', 'कुवैत सिटी', 'کویت', 'کویت سٹی'],
  [['malaysia', 'मलेशिया', 'ملائیشیا'], 'Malaysia', 'Kuala Lumpur', 'मलेशिया', 'कुआलालंपुर', 'ملائیشیا', 'کوالالمپور'],
  [['indonesia', 'इंडोनेशिया', 'انڈونیشیا'], 'Indonesia', 'Jakarta', 'इंडोनेशिया', 'जकार्ता', 'انڈونیشیا', 'جکارتہ'],
  [['south korea', 'korea', 'दक्षिण कोरिया', 'جنوبی کوریا'], 'South Korea', 'Seoul', 'दक्षिण कोरिया', 'सियोल', 'جنوبی کوریا', 'سیول']
];
const CAPITAL_ALIAS_DISPLAY = { 'america': 'America', 'united states': 'United States', 'united states of america': 'United States of America', 'britain': 'Britain', 'england': 'England', 'bharat': 'India', 'hindustan': 'India', 'saudi': 'Saudi Arabia', 'korea': 'South Korea', 'turkiye': 'Turkey' };
function capitalReply(message, lower, Lfn) {
  const text = String(message || '');
  const low = String(lower || text.toLowerCase());
  // Capital intent in any of the user's languages; skip company/finance uses.
  if (!/\b(capital|rajdhani|darul[-\s]?hukumat|darulhukumat)\b/i.test(low) &&
      !/(राजधानी|दारुलहुकूमत|دارالحکومت|پایہ تخت)/.test(text)) return null;
  if (/\b(company|mortgage|bank|finance|financial|investment|ventures|partners)\b/i.test(low)) return null;
  const norm = ' ' + low.replace(/u\.s\.a\.?/g, 'usa').replace(/u\.k\.?/g, 'uk').replace(/u\.a\.e\.?/g, 'uae')
    .replace(/[^\p{L}\p{M}\p{N}\s-]/gu, ' ').replace(/\s+/g, ' ').trim() + ' ';
  const normText = ' ' + text.replace(/[^\p{L}\p{M}\p{N}\s-]/gu, ' ').replace(/\s+/g, ' ').trim() + ' ';
  // Longest alias first so "south korea" / "united states" win over shorter ones.
  const entries = [];
  for (const row of CAPITALS) for (const alias of row[0]) entries.push([alias, row]);
  entries.sort((a, b) => b[0].length - a[0].length);
  for (const [alias, row] of entries) {
    const isScript = /[^\x00-\x7F]/.test(alias);
    const hay = isScript ? normText : norm;
    if (hay.includes(' ' + alias + ' ')) {
      const display = CAPITAL_ALIAS_DISPLAY[alias] || row[1];
      return Lfn(
        'The capital of ' + display + ' is ' + row[2] + '.',
        display + ' ka capital ' + row[2] + ' hai.',
        row[3] + ' की राजधानी ' + row[4] + ' है।',
        row[5] + ' کا دارالحکومت ' + row[6] + ' ہے۔');
    }
  }
  return null;
}
function brainReply(rawMessage, history) {
  const message = String(rawMessage || '').trim().replace(/\s+/g, ' ');
  const lower = message.toLowerCase();
  const lang = detectChatLang(message);
  const msg = (reply) => ({ kind: 'message', reply });
  const pmsg = (reply) => ({ kind: 'message', reply, priority: true }); // local intent: answer before any model/lookup
  if (!message) return msg(L(lang, 'Write your question and I will answer it.', 'Apna sawal likhein, main jawab dunga.', 'अपना सवाल लिखें, मैं जवाब दूँगा।', 'اپنا سوال لکھیں، میں جواب دوں گا۔'));

  const has = (re) => re.test(lower) || re.test(message);

  // --- Explicit tool intents only (never offered unasked) ---
  if (has(/\b(connect|jodo|jodein)\b/) && has(/\b(google|gmail|drive|youtube|blender|elevenlabs|kling|veo|chatgpt|claude|fal)\b/)) {
    const target = (lower.match(/\b(google|gmail|drive|youtube|blender|elevenlabs|kling|veo|chatgpt|claude|fal)\b/) || [])[1];
    return { kind: 'connect', target: target ? target[0].toUpperCase() + target.slice(1) : 'Google',
      reply: L(lang, 'Open Connect and choose that service. Connection is completed securely on that service\u2019s own page.',
        'Connect khol kar woh service chunein. Connection usi service ke secure page par hoga.',
        'Connect खोलकर वह सर्विस चुनें। कनेक्शन उसी सर्विस के सुरक्षित पेज पर होगा।',
        'Connect کھول کر وہ سروس منتخب کریں۔ کنکشن اسی سروس کے محفوظ پیج پر ہوگا۔') };
  }
  if (has(/\b(title|titles|hashtag|hashtags|description|keywords|seo)\b/) || has(/(ٹائٹل|عنوان|ہیش ٹیگ|टाइटल|शीर्षक|हैशटैग)/)) {
    if (!has(/\b(video prompt|make video|create video|video banao)\b/)) {
      const topic = message.replace(/\b(give|make|write|please|title|titles|hashtag|hashtags|description|keywords|seo|for|my|me|a|an|the|video|mujhe|chahiye|do|banao|likho|ka|ke|ki)\b/gi, ' ')
        .replace(/(ٹائٹل|عنوان|ہیش ٹیگ|टाइटल|शीर्षक|हैशटैग|مجھے|چاہیے|दो|चाहिए)/g, ' ').replace(/\s+/g, ' ').trim();
      return { kind: 'titles', topic: topic || 'Amazing Adventure',
        reply: L(lang, 'Here are title options:', 'Ye title options hain:', 'ये टाइटल विकल्प हैं:', 'یہ ٹائٹل آپشنز ہیں:') };
    }
  }
  if (has(/\b(make|create|generate|banao|banayein|bana do)\b.*\b(video|animation|clip|film|movie)\b/) ||
      has(/\b(video|animation|clip)\b.*\b(banao|banayein|bana do|chahiye)\b/) ||
      has(/(ویڈیو|اینیمیشن)\s*(بناؤ|بنا دو|چاہیے)/) || has(/(वीडियो|एनीमेशन)\s*(बनाओ|बना दो|चाहिए)/) ||
      has(/\b(video prompt|scene prompts|second by second)\b/)) {
    return { kind: 'video' };
  }
  if (has(/\b(image|picture|photo|tasveer|drawing|logo|thumbnail|poster)\b/) && has(/\b(make|create|generate|draw|banao|banayein|bana do|bana kar|de do|chahiye|dikhao|create karke|generate karke)\b/) ||
      has(/\b(image prompt|tasveer banao)\b/) || has(/(تصویر|امیج|لوگو)/) && has(/(بناؤ|بنا دو|چاہیے|دے دو)/) || has(/(तस्वीर|इमेज|लोगो|थंबनेल)/) && has(/(बनाओ|बना दो|चाहिए|दे दो|बना कर)/)) {
    const topic = message.replace(/\b(make|create|generate|draw|image|picture|photo|tasveer|drawing|prompt|please|banao|banayein|ek|aik)\b/gi, ' ')
      .replace(/(تصویر|بناؤ|बनाओ|तस्वीर)/g, ' ').replace(/\s+/g, ' ').trim();
    return { kind: 'image', topic: topic || message,
      reply: L(lang, 'Here is your image prompt:', 'Ye raha image prompt:', 'ये रहा इमेज प्रॉम्प्ट:', 'یہ رہا امیج پرامپٹ:') };
  }
  if (has(/\b(package|packages|price|prices|token|tokens|plan|plans|qeemat|kimat)\b/) || has(/(پیکیج|قیمت|ٹوکن|पैकेज|कीमत|टोकन)/)) {
    return { kind: 'packages', reply: L(lang,
      'Free Basic gives 500 tokens. Standard is $9.10 for 660 tokens, Pro is $32.86 for 3,000, Premier is $182.29 for 18,000, and Ultra+ is $545.29 for 57,000.',
      'Free Basic mein 500 tokens milte hain. Standard $9.10 mein 660, Pro $32.86 mein 3,000, Premier $182.29 mein 18,000, aur Ultra+ $545.29 mein 57,000 tokens hain.',
      'Free Basic में 500 टोकन मिलते हैं। Standard $9.10 में 660, Pro $32.86 में 3,000, Premier $182.29 में 18,000 और Ultra+ $545.29 में 57,000 टोकन हैं।',
      'Free Basic میں 500 ٹوکن ملتے ہیں۔ Standard $9.10 میں 660، Pro $32.86 میں 3,000، Premier $182.29 میں 18,000 اور Ultra+ $545.29 میں 57,000 ٹوکن ہیں۔') };
  }

  // --- Greetings & small talk: natural reply only ---
  if (has(/^(hi|hello|hey|hola|salam|assalamualaikum|assalamu alaikum|namaste|namaskar|adaab)[!. ]*$/i) ||
      has(/^(السلام علیکم|سلام|ہیلو|नमस्ते|नमस्कार|हैलो|हेलो)[!۔. ]*$/)) {
    return pmsg(L(lang, 'Hi! How are you?', 'Assalamualaikum! Aap kaise hain?', 'नमस्ते! आप कैसे हैं?', 'السلام علیکم! آپ کیسے ہیں؟'));
  }
  if (has(/\b(how are you|how do you feel|kaise ho|kaisi ho|kaise hain|kaisa hai|kya haal|kya hal|haal kaisa|tabiyat kaisi)\b/) ||
      has(/(आप कैसे हैं|तुम कैसे हो|कैसे हो|क्या हाल|आप कैसी हैं)/) || has(/(آپ کیسے ہیں|تم کیسے ہو|کیسے ہو|کیا حال|آپ کیسی ہیں)/)) {
    return pmsg(L(lang, 'I\u2019m doing well, thank you! How are you?',
      'Main bilkul theek hoon, shukriya! Aap kaise hain?',
      'मैं बिल्कुल ठीक हूँ, धन्यवाद! आप कैसे हैं?',
      'میں بالکل ٹھیک ہوں، شکریہ! آپ کیسے ہیں؟'));
  }
  if (has(/\b(good morning|subah bakhair|suprabhat)\b/) || has(/(صبح بخیر|सुप्रभात|शुभ प्रभात)/))
    return pmsg(L(lang, 'Good morning! I hope your day goes really well.', 'Subah bakhair! Allah kare aapka din bahut acha guzre.', 'सुप्रभात! आपका दिन बहुत अच्छा गुज़रे।', 'صبح بخیر! اللہ کرے آپ کا دن بہت اچھا گزرے۔'));
  if (has(/\b(good night|shab bakhair|shubh ratri)\b/) || has(/(شب بخیر|शुभ रात्रि)/))
    return pmsg(L(lang, 'Good night! Sleep well and take care.', 'Shab bakhair! Aaram se soyein, apna khayal rakhein.', 'शुभ रात्रि! आराम से सोएँ, अपना ख़याल रखें।', 'شب بخیر! آرام سے سوئیں، اپنا خیال رکھیں۔'));
  if (has(/\b(thank you|thanks|shukriya|dhanyavad|bahut shukriya)\b/) || has(/(شکریہ|धन्यवाद|शुक्रिया)/))
    return pmsg(L(lang, 'You\u2019re welcome!', 'Koi baat nahi, khushi hui madad karke!', 'कोई बात नहीं, मदद करके खुशी हुई!', 'کوئی بات نہیں، مدد کر کے خوشی ہوئی!'));
  if (has(/\b(bye|goodbye|allah hafiz|khuda hafiz|phir milenge|alvida)\b/) || has(/(اللہ حافظ|خدا حافظ|अलविदा|फिर मिलेंगे)/))
    return pmsg(L(lang, 'Goodbye! Take care, see you soon.', 'Allah Hafiz! Apna khayal rakhein, phir milenge.', 'अलविदा! अपना ख़याल रखें, फिर मिलेंगे।', 'اللہ حافظ! اپنا خیال رکھیں، پھر ملیں گے۔'));
  if (has(/^(ok|okay|theek hai|acha|accha|haan|han|yes|ji|bilkul)[!. ]*$/i) || has(/^(ٹھیک ہے|اچھا|ہاں|جی|ठीक है|अच्छा|हाँ|जी)[!۔. ]*$/))
    return pmsg(L(lang, 'Great. What would you like to talk about?', 'Bohat khoob. Aap kis bare mein baat karna chahenge?', 'बहुत बढ़िया। आप किस बारे में बात करना चाहेंगे?', 'بہت خوب۔ آپ کس بارے میں بات کرنا چاہیں گے؟'));
  if (has(/\b(sorry|maaf karna|maafi)\b/) || has(/(معاف|माफ़|माफी)/))
    return pmsg(L(lang, 'No problem at all, don\u2019t worry about it.', 'Koi masla nahi, bilkul fikar na karein.', 'कोई समस्या नहीं, बिल्कुल चिंता न करें।', 'کوئی مسئلہ نہیں، بالکل فکر نہ کریں۔'));

  // --- Identity & capability ---
  if (has(/\b(who are you|your name|tum kaun|aap kaun|tumhara naam|aapka naam|apna naam)\b/) || has(/(तुम कौन|आप कौन|तुम्हारा नाम|आपका नाम)/) || has(/(تم کون|آپ کون|تمہارا نام|آپ کا نام)/))
    return pmsg(L(lang, 'I\u2019m Hugo AI, your AI assistant. I can chat with you, answer questions, and help with ideas, writing, learning and creative work.',
      'Main Hugo AI hoon, aapka AI assistant. Main aap se baat kar sakta hoon, sawalon ke jawab de sakta hoon, aur ideas, likhai, seekhne aur creative kaam mein madad kar sakta hoon.',
      'मैं Hugo AI हूँ, आपका AI असिस्टेंट। मैं आपसे बात कर सकता हूँ, सवालों के जवाब दे सकता हूँ और आइडिया, लेखन, सीखने व रचनात्मक काम में मदद कर सकता हूँ।',
      'میں Hugo AI ہوں، آپ کا AI اسسٹنٹ۔ میں آپ سے بات کر سکتا ہوں، سوالوں کے جواب دے سکتا ہوں اور آئیڈیاز، لکھائی، سیکھنے اور تخلیقی کام میں مدد کر سکتا ہوں۔'));
  if (has(/\b(what can you do|tum kya kar sakte|aap kya kar sakte|kya kar sakte ho|madad kar sakte)\b/) || has(/(तुम क्या कर सकते|आप क्या कर सकते|क्या कर सकते हो)/) || has(/(تم کیا کر سکتے|آپ کیا کر سکتے|کیا کر سکتے ہو)/))
    return pmsg(L(lang, 'I can answer questions, explain things simply, help with studies and writing, give ideas and advice, tell stories and jokes, do maths, and translate between languages. Just ask me anything.',
      'Main sawalon ke jawab de sakta hoon, cheezon ko aasan alfaaz mein samjha sakta hoon, parhai aur likhai mein madad kar sakta hoon, ideas aur mashwara de sakta hoon, kahani aur latifa suna sakta hoon, hisaab kar sakta hoon aur tarjuma bhi kar sakta hoon. Bas jo poochna hai poochein.',
      'मैं सवालों के जवाब दे सकता हूँ, बातों को आसान शब्दों में समझा सकता हूँ, पढ़ाई और लेखन में मदद कर सकता हूँ, आइडिया और सलाह दे सकता हूँ, कहानी और चुटकुला सुना सकता हूँ, हिसाब कर सकता हूँ और अनुवाद भी कर सकता हूँ। बस जो पूछना है पूछिए।',
      'میں سوالوں کے جواب دے سکتا ہوں، باتوں کو آسان الفاظ میں سمجھا سکتا ہوں، پڑھائی اور لکھائی میں مدد کر سکتا ہوں، آئیڈیاز اور مشورہ دے سکتا ہوں، کہانی اور لطیفہ سنا سکتا ہوں، حساب کر سکتا ہوں اور ترجمہ بھی کر سکتا ہوں۔ بس جو پوچھنا ہے پوچھیں۔'));
  const nameMatch = message.match(/\b(?:my name is|mera naam|mera name)\s+([A-Za-z\u0600-\u06FF\u0900-\u097F ]{2,30})/i) || message.match(/(?:मेरा नाम|میرا نام)\s+([A-Za-z\u0600-\u06FF\u0900-\u097F ]{2,30})/);
  if (nameMatch) {
    const name = nameMatch[1].trim().replace(/[.!]+$/, '');
    return pmsg(L(lang, `Nice to meet you, ${name}!`, `Aap se mil kar khushi hui, ${name}!`, `आपसे मिलकर खुशी हुई, ${name}!`, `آپ سے مل کر خوشی ہوئی، ${name}!`));
  }

// --- Capital-city intent (local map, before any model/lookup) ---
  const capReply = capitalReply(message, lower, (en, roman, hi, ur) => L(lang, en, roman, hi, ur));
  if (capReply) return pmsg(capReply);

  // --- Conversational intents: natural replies, never the unknown template ---
  if (has(/\b(aap kya kar rahe|tum kya kar rahe|kya kar rahe ho|kya kar rahe hain|kya kar rahi ho|what are you doing|what r u doing)\b/) ||
      has(/(आप क्या कर रहे|तुम क्या कर रहे|क्या कर रहे हो)/) || has(/(آپ کیا کر رہے|تم کیا کر رہے|کیا کر رہے ہو)/))
    return pmsg(L(lang, 'I\u2019m right here talking with you and ready to help. Tell me, what would you like to do?',
      'Main yahin aap se baat kar raha hoon aur aapki madad ke liye hazir hoon. Aap batayein, kya karna hai?',
      'मैं यहीं आपसे बात कर रहा हूँ और आपकी मदद के लिए हाज़िर हूँ। आप बताएँ, क्या करना है?',
      'میں یہیں آپ سے بات کر رہا ہوں اور آپ کی مدد کے لیے حاضر ہوں۔ آپ بتائیں، کیا کرنا ہے؟'));
  if (has(/\b(kahan ho|kahan hain aap|aap kahan|tum kahan|where are you)\b/) ||
      has(/(कहाँ हो|आप कहाँ|तुम कहाँ)/) || has(/(کہاں ہو|آپ کہاں|تم کہاں)/))
    return pmsg(L(lang, 'I\u2019m right here with you on this website. Tell me, what shall we do?',
      'Main yahin hoon, aap ke saamne is website par. Aap batayein, kya karna hai?',
      'मैं यहीं हूँ, आपके सामने इस वेबसाइट पर। आप बताएँ, क्या करना है?',
      'میں یہیں ہوں، آپ کے سامنے اس ویب سائٹ پر۔ آپ بتائیں، کیا کرنا ہے؟'));
  if (has(/\b(khana khaya|khana kha liya|have you eaten|did you eat)\b/) ||
      has(/(खाना खाया|खाना खा लिया)/) || has(/(کھانا کھایا|کھانا کھا لیا)/))
    return pmsg(L(lang, 'I\u2019m an AI, so I don\u2019t eat — but have you eaten? Please eat on time and take care of your health.',
      'Main AI hoon, khana nahi khata — lekin aap ne khana khaya? Waqt par khayein aur apni sehat ka khayal rakhein.',
      'मैं AI हूँ, खाना नहीं खाता — लेकिन आपने खाना खाया? समय पर खाएँ और अपनी सेहत का ख़याल रखें।',
      'میں AI ہوں، کھانا نہیں کھاتا — لیکن آپ نے کھانا کھایا؟ وقت پر کھائیں اور اپنی صحت کا خیال رکھیں۔'));
  if (has(/\b(so rahe ho|so rahe hain|so rahi ho|are you sleeping|jaag rahe ho)\b/) ||
      has(/(सो रहे हो|सो रहे हैं|जाग रहे हो)/) || has(/(سو رہے ہو|سو رہے ہیں|جاگ رہے ہو)/))
    return pmsg(L(lang, 'No, I\u2019m not sleeping — I\u2019m awake and right here talking with you. Tell me, what would you like to do?',
      'Nahi, main so nahi raha — main jaag raha hoon aur yahin aap se baat kar raha hoon. Aap batayein, kya karna hai?',
      'नहीं, मैं सो नहीं रहा — मैं जाग रहा हूँ और यहीं आपसे बात कर रहा हूँ। आप बताएँ, क्या करना है?',
      'نہیں، میں سو نہیں رہا — میں جاگ رہا ہوں اور یہیں آپ سے بات کر رہا ہوں۔ آپ بتائیں، کیا کرنا ہے؟'));
  if (has(/\b(bore ho raha|bore ho rahi|boriyat|i am bored|i\u2019m bored)\b/) ||
      has(/(बोर हो रहा|बोर हो रही)/) || has(/(بور ہو رہا|بور ہو رہی)/))
    return pmsg(L(lang, 'Then let\u2019s talk! I can tell you a story or a joke, or we can plan something fun. What would you like?',
      'To phir baat karte hain! Main aap ko kahani ya latifa suna sakta hoon, ya hum kuch mazay ki baat karte hain. Aap batayein, kya pasand karein ge?',
      'तो फिर बात करते हैं! मैं आपको कहानी या चुटकुला सुना सकता हूँ, या हम कुछ मज़ेदार बात करते हैं। आप बताएँ, क्या पसंद करेंगे?',
      'تو پھر بات کرتے ہیں! میں آپ کو کہانی یا لطیفہ سنا سکتا ہوں، یا ہم کچھ مزے کی بات کرتے ہیں۔ آپ بتائیں، کیا پسند کریں گے؟'));
  if (has(/\b(dost banoge|dost ban sakte|mere dost bano|dost bano ge|will you be my friend|be my friend|become my friend)\b/) ||
      has(/(दोस्त बनोगे|मेरे दोस्त बनो)/) || has(/(دوست بنو گے|میرے دوست بنو)/))
    return pmsg(L(lang, 'Of course! I\u2019m your friend here — I\u2019ll always be here to talk with you and help you. Tell me, friend, what shall we do?',
      'Bilkul! Main aapka dost hoon — hamesha yahan aap se baat karne aur aapki madad ke liye hazir hoon. Batayein dost, kya karna hai?',
      'बिल्कुल! मैं आपका दोस्त हूँ — हमेशा यहाँ आपसे बात करने और आपकी मदद के लिए हाज़िर हूँ। बताएँ दोस्त, क्या करना है?',
      'بالکل! میں آپ کا دوست ہوں — ہمیشہ یہاں آپ سے بات کرنے اور آپ کی مدد کے لیے حاضر ہوں۔ بتائیں دوست، کیا کرنا ہے؟'));
  if (has(/\b(aap theek ho|tum theek ho|theek ho aap|are you ok|are you okay|are you alright)\b/) ||
      has(/(आप ठीक हो|तुम ठीक हो)/) || has(/(آپ ٹھیک ہو|تم ٹھیک ہو)/))
    return pmsg(L(lang, 'I\u2019m perfectly fine, thank you! How are you?',
      'Main bilkul theek hoon, shukriya! Aap kaise hain?',
      'मैं बिल्कुल ठीक हूँ, धन्यवाद! आप कैसे हैं?',
      'میں بالکل ٹھیک ہوں، شکریہ! آپ کیسے ہیں؟'));

  // --- Maths ---
  const mathText = lower.replace(/\b(plus|jama)\b/g, '+').replace(/\b(minus|manfi)\b/g, '-')
    .replace(/\b(times|multiplied by|zarb)\b/g, '*').replace(/\b(divided by|taqseem)\b/g, '/')
    .replace(/[x×]/g, '*').replace(/÷/g, '/').replace(/,/g, '');
  const mathMatch = mathText.match(/-?\d+(?:\.\d+)?(?:\s*[+\-*/]\s*-?\d+(?:\.\d+)?)+/);
  if (mathMatch && (has(/\b(what is|calculate|solve|kitna|kitne|hisaab|jawab)\b/) || /^[\d\s+\-*/().=?]+$/.test(lower) || mathMatch[0].length >= lower.length - 12)) {
    try {
      const expr = mathMatch[0].trim();
      const value = Function('"use strict"; return (' + expr + ')')();
      if (Number.isFinite(value)) {
        const pretty = expr.replace(/\*/g, ' × ').replace(/\//g, ' ÷ ').replace(/\+/g, ' + ').replace(/-/g, ' − ');
        const ans = Math.round(value * 1e10) / 1e10;
        return msg(L(lang, `${pretty} = ${ans}`, `${pretty} = ${ans}`, `${pretty} = ${ans}`, `${pretty} = ${ans}`));
      }
    } catch (e) { /* fall through */ }
  }

  // --- Date & time ---
  if (has(/\b(what time|current time|time kya|kya time|waqt kya|samay kya)\b/) || has(/(क्या समय|कितने बजे|کیا وقت|کتنے بجے)/)) {
    const zones = [
      [/\b(usa|america|united states|washington|new york)\b/, 'USA (Washington/New York)', 'America/New_York'],
      [/\b(chicago|texas)\b/, 'Chicago', 'America/Chicago'],
      [/\b(denver|colorado)\b/, 'Denver', 'America/Denver'],
      [/\b(los angeles|california)\b/, 'Los Angeles', 'America/Los_Angeles'],
      [/\b(pakistan|islamabad|karachi|lahore)\b/, 'Pakistan', 'Asia/Karachi'],
      [/\b(india|delhi|mumbai)\b/, 'India', 'Asia/Kolkata'],
      [/\b(london|uk|england)\b/, 'London', 'Europe/London'],
      [/\b(dubai|uae)\b/, 'Dubai', 'Asia/Dubai']
    ];
    for (const [re, place, tz] of zones) {
      if (has(re)) {
        const t = new Date().toLocaleTimeString('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' });
        const d = new Date().toLocaleDateString('en-US', { timeZone: tz, weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
        return pmsg(L(lang, `Right now in ${place} it is ${t}, ${d}.`, `Abhi ${place} mein waqt hai ${t}, ${d}.`, `अभी ${place} में समय है ${t}, ${d}।`, `ابھی ${place} میں وقت ہے ${t}، ${d}۔`));
      }
    }
    const t = new Date().toLocaleTimeString(lang === 'ur' ? 'ur-PK' : lang === 'hi' ? 'hi-IN' : 'en-US', { hour: 'numeric', minute: '2-digit' });
    return msg(L(lang, `It\u2019s ${t} right now.`, `Abhi waqt hai ${t}.`, `अभी समय है ${t}।`, `ابھی وقت ہے ${t}۔`));
  }
  if (has(/\b(what date|today'?s date|aaj ki tareekh|aaj kya din|aaj ka din|aaj konsa din|aaj kaun sa din|which day|what day)\b/) || has(/(आज की तारीख|आज क्या दिन|آج کی تاریخ|آج کیا دن)/)) {
    const d = new Date().toLocaleDateString(lang === 'ur' ? 'ur-PK' : lang === 'hi' ? 'hi-IN' : 'en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    return msg(L(lang, `Today is ${d}.`, `Aaj ${d} hai.`, `आज ${d} है।`, `آج ${d} ہے۔`));
  }

  // --- Follow-ups using conversation history ---
  const hist = Array.isArray(history) ? history.filter(m => m && m.content) : [];
  if (has(/^(aur batao|aur bataein|more|tell me more|detail batao|aur detail|aur detail batao|detail mein batao|tafseel batao|tafseel se batao|example do|misaal do|kyun|kyu|kaise|why|how|samjhao|aur samjhao|continue|aage batao|phir kya)[!.? ]*$/i) ||
      has(/^(और बताओ|विस्तार से बताओ|उदाहरण दो|क्यों|कैसे|और|مزید بتاؤ|تفصیل بتاؤ|مثال دو|کیوں|کیسے|اور)[!۔.? ]*$/)) {
    const lastUser = [...hist].reverse().find(m => m.role === 'user' && m.content.trim().toLowerCase() !== lower);
    const lastBot = [...hist].reverse().find(m => m.role === 'assistant');
    const topicText = ((lastUser && lastUser.content) || '') + ' ' + ((lastBot && lastBot.content) || '');
    const expansions = [
      [/gravity|kashish/i, 'Gravity ki tafseel: har cheez jis mein mass (wazan) hai, dusri cheez ko apni taraf khenchti hai. Zameen bohat badi hai, is liye uski khench sab se zyada mehsoos hoti hai — yahi wajah hai ke seb neeche girta hai, upar nahi jata. Chaand Zameen ke gird isi gravity ki wajah se ghoomta hai, aur Zameen Sooraj ke gird. Misaal: aap ball upar phenkein to woh wapas aati hai, kyunki Zameen use neeche khenchti hai. Chaand par gravity Zameen se kam hai, is liye wahan insaan unchi chhalang laga sakta hai.'],
      [/photosynthesis/i, 'Photosynthesis ki tafseel: poday ke patton mein chlorophyll naam ka hara rang hota hai jo sooraj ki roshni pakarta hai. Poday jaron se pani lete hain aur hawa se carbon dioxide. In teeno se woh glucose (shakkar) banate hain jo unki khurak hai, aur oxygen hawa mein chhor dete hain — wahi oxygen hum saans mein lete hain. Isi liye darakht lagana hawa saaf rakhta hai.'],
      [/paisa|kamana|earn|business|rozgar/i, 'Kamane ki tafseel: pehle ek skill chunein — video editing aaj kal sab se zyada bikhti hai. Roz 1 ghanta practice karein, phone se bhi shuru ho sakta hai. Phir 3 sample videos banakar apne WhatsApp status aur Facebook par lagayein, aur qareebi dukaanon ko offer karein ke unke liye chhoti ad video bana dunga. Pehla client chhota ho to bhi kaam lein, kyunki pehla kaam hi agle kaam ka darwaza kholta hai.'],
      [/english|sikhni|seekhna/i, 'English ki tafseel: roz sirf 5 naye alfaaz seekhein aur unse apne jumlay banayein, masalan "I am going to school." Roz 10 minute English video dekhein aur sun kar bolne ki koshish karein. Galti se na darein — galti karna hi seekhne ka tareeqa hai. Ek mahine mein aap chhoti baat-cheet karne lagenge.'],
      [/youtube|channel|subscriber/i, 'YouTube ki tafseel: video ke pehle 15 second mein sab se mazay ki jhalak dikhayein taake viewer ruke. Title chhota aur saaf rakhein, thumbnail mein bada chehra aur 2-3 alfaaz. Haftay mein 2 video fix dinon par lagayein. Jo video zyada chale, usi tarah ki agli video banayein — YouTube usi ko aage badhata hai jo log pura dekhte hain.'],
      [/html|website|coding|code/i, 'Coding ki tafseel: HTML website ka dhancha hai, CSS uska rang-roop, aur JavaScript uski harkat (button dabane par kya ho). Teeno mil kar har website banate hain. Shuruaat HTML se karein: ek page banayein, phir CSS se rang dein, phir JavaScript se button chalana seekhein. Roz thoda code likhna kitab parhne se zyada sikhata hai.']
    ];
    const found = expansions.find(([re]) => re.test(topicText));
    if (found) return msg(L(lang, found[1], found[1],
      'विस्तार से: ' + found[1], 'تفصیل سے: ' + found[1]));
    const topic = lastUser ? lastUser.content.replace(/[?؟]+$/, '') : '';
    if (topic) return msg(L(lang,
      `More on "${topic}": the key point is to start with the basics, then practice with a real example. Break it into small steps: first understand what it is, then why it matters, then try it yourself once. Tell me which part you want explained first and I will go deep on exactly that part.`,
      `"${topic}" par mazeed tafseel: sab se ahem baat ye hai ke pehle bunyad samjhein, phir asal misaal par practice karein. Ise chhote qadmon mein baantein: pehle ye samjhein ke ye hai kya, phir ye kyun ahem hai, phir khud ek baar kar ke dekhein. Bataein konsa hissa pehle samjhaoon, main bilkul usi hisse ko gehrai se samjha dunga.`,
      `"${topic}" पर और विस्तार: सबसे अहम बात यह है कि पहले बुनियाद समझें, फिर असली मिसाल पर अभ्यास करें। इसे छोटे कदमों में बाँटें: पहले समझें यह है क्या, फिर यह क्यों अहम है, फिर खुद एक बार करके देखें। बताएँ कौन-सा हिस्सा पहले समझाऊँ, मैं बिल्कुल उसी हिस्से को गहराई से समझा दूँगा।`,
      `"${topic}" پر مزید تفصیل: سب سے اہم بات یہ ہے کہ پہلے بنیاد سمجھیں، پھر اصل مثال پر مشق کریں۔ اسے چھوٹے قدموں میں بانٹیں: پہلے سمجھیں یہ ہے کیا، پھر یہ کیوں اہم ہے، پھر خود ایک بار کر کے دیکھیں۔ بتائیں کون سا حصہ پہلے سمجھاؤں، میں بالکل اسی حصے کو گہرائی سے سمجھا دوں گا۔`));
    return msg(L(lang,
      'Tell me the topic and I will explain it in detail with an example.',
      'Topic bata dein, main use tafseel aur misaal ke saath samjha dunga.',
      'विषय बता दें, मैं उसे विस्तार और मिसाल के साथ समझा दूँगा।',
      'موضوع بتا دیں، میں اسے تفصیل اور مثال کے ساتھ سمجھا دوں گا۔'));
  }

  // --- English learning ---
  if (has(/\b(english (sikhni|seekhni|seekhna|learn|bolni|parhni)|learn english|english kaise|angrezi (sikhni|seekhni))\b/) || has(/(अंग्रेज़ी सीखनी|انگریزی سیکھنی)/)) {
    return msg(L(lang,
      'Learning English is easy with a daily routine:\n1) Learn 5 new words daily and make your own sentences, e.g. "I am going to school."\n2) Listen to 10 minutes of English daily and repeat aloud.\n3) Speak without fear — mistakes are how you learn.\nStart today: "My name is ... I live in Pakistan. I want to learn English." Write your introduction and I will correct it.',
      'English seekhna roz ke routine se aasan hai:\n1) Roz 5 naye alfaaz seekhein aur apne jumlay banayein, masalan "I am going to school."\n2) Roz 10 minute English sunein aur zor se dohraein.\n3) Bina dare bolein — galti karna hi seekhne ka tareeqa hai.\nAaj se shuru karein: "My name is ... I live in Pakistan. I want to learn English." Apna taaruf likh kar bhejein, main theek kar dunga.',
      'अंग्रेज़ी सीखना रोज़ के रूटीन से आसान है:\n1) रोज़ 5 नए शब्द सीखें और अपने वाक्य बनाएँ, जैसे "I am going to school."\n2) रोज़ 10 मिनट अंग्रेज़ी सुनें और ज़ोर से दोहराएँ।\n3) बिना डरे बोलें — गलती करना ही सीखने का तरीका है।\nआज से शुरू करें: "My name is ... I live in Pakistan. I want to learn English." अपना परिचय लिखकर भेजें, मैं ठीक कर दूँगा।',
      'انگریزی سیکھنا روز کے معمول سے آسان ہے:\n1) روز 5 نئے الفاظ سیکھیں اور اپنے جملے بنائیں، مثلاً "I am going to school."\n2) روز 10 منٹ انگریزی سنیں اور زور سے دہرائیں۔\n3) بنا ڈرے بولیں — غلطی کرنا ہی سیکھنے کا طریقہ ہے۔\nآج سے شروع کریں: "My name is ... I live in Pakistan. I want to learn English." اپنا تعارف لکھ کر بھیجیں، میں ٹھیک کر دوں گا۔'));
  }

  // --- Coding basics ---
  const codeTopics = [
    [/\bhtml\b/, 'HTML', 'HTML website ka dhancha (structure) hai — heading, paragraph, button, image, ye sab HTML se bante hain. Har cheez tag mein likhi jati hai, masalan <h1> badi heading ke liye aur <p> paragraph ke liye.', '<!DOCTYPE html>\n<html>\n<head><title>My Page</title></head>\n<body>\n  <h1>Hello!</h1>\n  <p>Ye meri pehli website hai.</p>\n  <button>Click karein</button>\n</body>\n</html>'],
    [/\bcss\b/, 'CSS', 'CSS website ka rang-roop hai — rang, size, jagah, design. HTML dhancha banata hai, CSS use khoobsurat banata hai.', 'body { background: #212121; color: white; font-family: Arial; }\nh1 { color: #10a37f; font-size: 40px; }\nbutton { background: #10a37f; color: white; padding: 12px; border-radius: 10px; }'],
    [/\b(javascript|js)\b/, 'JavaScript', 'JavaScript website ki harkat hai — button dabane par kya ho, message kaise aaye, ye sab JavaScript karta hai. HTML + CSS + JavaScript mil kar har website banate hain.', 'let naam = "Hugo";\nconsole.log("Assalamualaikum " + naam);\n\nfunction jama(a, b) { return a + b; }\nconsole.log(jama(5, 3)); // 8'],
    [/\bpython\b/, 'Python', 'Python sab se aasan programming language hai — AI, website aur automation mein istemal hoti hai. Iska code English jaisa parha jata hai.', 'naam = "Hugo"\nprint("Assalamualaikum", naam)\n\nfor i in range(1, 6):\n    print(i)'],
    [/\b(coding|programming|code likhna|program banana)\b/, 'Coding', 'Coding ka matlab hai computer ko hidayat dena. Shuruaat ke liye HTML seekhein (website ka dhancha), phir CSS (design), phir JavaScript (harkat). Roz 30 minute practice karein aur chhoti cheezein banayein — ek page, ek button, ek calculator.', '<h1>Meri Website</h1>\n<p>Main coding seekh raha hoon.</p>']
  ];
  for (const [re, name, explain, code] of codeTopics) {
    if (re.test(lower)) {
      return msg(L(lang,
        `${name}: ${explain}\n\nExample:\n${code}\n\nTell me what you want to build and I will write the code with you.`,
        `${name}: ${explain}\n\nMisaal:\n${code}\n\nBataein aap kya banana chahte hain, main aap ke saath code likh dunga.`,
        `${name}: ${explain}\n\nमिसाल:\n${code}\n\nबताएँ आप क्या बनाना चाहते हैं, मैं आपके साथ कोड लिख दूँगा।`,
        `${name}: ${explain}\n\nمثال:\n${code}\n\nبتائیں آپ کیا بنانا چاہتے ہیں، میں آپ کے ساتھ کوڈ لکھ دوں گا۔`));
    }
  }

  // --- Writing: paragraph / letter / essay / poem / story on a topic ---
  const writeMatch = lower.match(/\b(paragraph|letter|essay|mazmoon|khat|nazm|poem|shayari|kahani|story)\b/);
  if (writeMatch && has(/\b(likho|likh do|write|banao|sunao|chahiye|on|par|ke bare|about)\b/)) {
    const kind = writeMatch[1];
    let topic = message.replace(/\b(ek|aik|a|an|the|paragraph|letter|essay|mazmoon|khat|nazm|poem|shayari|kahani|story|likho|likh do|write|banao|sunao|chahiye|mujhe|on|par|ke bare mein|about|please)\b/gi, ' ').replace(/\s+/g, ' ').trim();
    const noTopic = !topic || topic.length < 2;
    if (noTopic) topic = 'dosti';
    const T = topic;
    if (noTopic && (kind === 'kahani' || kind === 'story')) {
      return msg(L(lang,
        'Once there was a little blue lizard named Hugo who loved inventing things. One morning he found a baby turtle lost far from the sea. Hugo built a tiny cart with leaf wheels and, with his friends, pushed it over hills and through the village until the turtle splashed happily into the waves. The turtle said, \u201CThank you!\u201D Hugo smiled: \u201CThe best invention is a kind heart.\u201D',
        'Ek chhota sa neela lizard tha, Hugo, jise nayi cheezein banana bohat pasand tha. Ek subah use ek chhota sa kachhua mila jo samandar se bohat door bhatak gaya tha. Hugo ne patton ke pahiyon wali chhoti si gaari banayi, aur doston ke saath use pahariyon aur gaon se guzaar kar samandar tak le gaya. Kachhua khushi se lehron mein kooda aur bola, \u201CShukriya!\u201D Hugo muskuraya: \u201CSab se achi invention ek meherbaan dil hai.\u201D',
        'एक छोटा सा नीला छिपकली था, ह्यूगो, जिसे नई चीज़ें बनाना बहुत पसंद था। एक सुबह उसे एक छोटा कछुआ मिला जो समुद्र से बहुत दूर भटक गया था। ह्यूगो ने पत्तों के पहियों वाली छोटी गाड़ी बनाई और दोस्तों के साथ उसे समुद्र तक ले गया। कछुआ बोला, \u201Cधन्यवाद!\u201D ह्यूगो मुस्कुराया: \u201Cसबसे अच्छी खोज एक दयालु दिल है।\u201D',
        'ایک چھوٹا سا نیلا چھپکلی تھا، ہیوگو، جسے نئی چیزیں بنانا بہت پسند تھا۔ ایک صبح اسے ایک چھوٹا کچھوا ملا جو سمندر سے بہت دور بھٹک گیا تھا۔ ہیوگو نے پتوں کے پہیوں والی چھوٹی گاڑی بنائی اور دوستوں کے ساتھ اسے سمندر تک لے گیا۔ کچھوا بولا، \u201Cشکریہ!\u201D ہیوگو مسکرایا: \u201Cسب سے اچھی ایجاد ایک مہربان دل ہے۔\u201D'));
    }
    if (kind === 'nazm' || kind === 'poem' || kind === 'shayari') {
      return msg(L(lang,
        `A poem on ${T}:\n\n${T} is a light in the darkest night,\nIt makes the heavy heart feel light.\nThrough every storm, through every fear,\n${T} keeps the ones we love near.`,
        `${T} par nazm:\n\n${T} andheri raat mein ek roshni hai,\nYe bojhal dil ko halka kar deti hai.\nHar toofaan mein, har dar ke saath,\n${T} apno ko paas rakhti hai.`,
        `${T} पर नज़्म:\n\n${T} अँधेरी रात में एक रोशनी है,\nयह बोझिल दिल को हल्का कर देती है।\nहर तूफ़ान में, हर डर के साथ,\n${T} अपनों को पास रखती है।`,
        `${T} پر نظم:\n\n${T} اندھیری رات میں ایک روشنی ہے،\nیہ بوجھل دل کو ہلکا کر دیتی ہے۔\nہر طوفان میں، ہر ڈر کے ساتھ،\n${T} اپنوں کو پاس رکھتی ہے۔`));
    }
    if (kind === 'letter' || kind === 'khat') {
      return msg(L(lang,
        `Dear Friend,\n\nI hope you are well. I am writing to you about ${T}. It has been on my mind for a long time, and I wanted to share my thoughts with you. I hope we can talk about it soon.\n\nTake care of yourself and give my regards to your family.\n\nYour friend`,
        `Pyare Dost,\n\nUmeed hai aap khairiyat se honge. Main aap ko ${T} ke bare mein likh raha hoon. Ye baat bohat arsay se mere zehan mein thi, aur main apne khayalat aap se baantna chahta tha. Umeed hai jald is par baat hogi.\n\nApna khayal rakhein aur ghar walon ko mera salam kahein.\n\nAapka dost`,
        `प्यारे दोस्त,\n\nउम्मीद है आप ख़ैरियत से होंगे। मैं आपको ${T} के बारे में लिख रहा हूँ। यह बात बहुत समय से मेरे मन में थी और मैं अपने विचार आपसे बाँटना चाहता था। उम्मीद है जल्द इस पर बात होगी।\n\nअपना ख़याल रखें और घर वालों को मेरा सलाम कहें।\n\nआपका दोस्त`,
        `پیارے دوست،\n\nامید ہے آپ خیریت سے ہوں گے۔ میں آپ کو ${T} کے بارے میں لکھ رہا ہوں۔ یہ بات بہت عرصے سے میرے ذہن میں تھی اور میں اپنے خیالات آپ سے بانٹنا چاہتا تھا۔ امید ہے جلد اس پر بات ہوگی۔\n\nاپنا خیال رکھیں اور گھر والوں کو میرا سلام کہیں۔\n\nآپ کا دوست`));
    }
    if ((kind === 'kahani' || kind === 'story') && !noTopic) {
      return msg(L(lang,
        `A story about ${T}:\n\nOnce there was a young boy who loved ${T} more than anything. Every day he worked hard and never gave up, even when people laughed at him. One day his hard work paid off, and everyone saw that dreams come true for those who keep trying. The lesson: never stop believing in yourself.`,
        `${T} par kahani:\n\nEk ladka tha jise ${T} sab se zyada pasand tha. Woh roz mehnat karta aur kabhi haar nahi manta tha, chahe log us par hanste thay. Ek din uski mehnat rang layi, aur sab ne dekha ke khwab unhi ke pure hote hain jo koshish nahi chhortay. Sabaq: khud par yakeen kabhi na chhorein.`,
        `${T} पर कहानी:\n\nएक लड़का था जिसे ${T} सबसे ज़्यादा पसंद था। वह रोज़ मेहनत करता और कभी हार नहीं मानता था, चाहे लोग उस पर हँसते थे। एक दिन उसकी मेहनत रंग लाई और सबने देखा कि ख़्वाब उन्हीं के पूरे होते हैं जो कोशिश नहीं छोड़ते। सबक़: ख़ुद पर यक़ीन कभी न छोड़ें।`,
        `${T} پر کہانی:\n\nایک لڑکا تھا جسے ${T} سب سے زیادہ پسند تھا۔ وہ روز محنت کرتا اور کبھی ہار نہیں مانتا تھا، چاہے لوگ اس پر ہنستے تھے۔ ایک دن اس کی محنت رنگ لائی اور سب نے دیکھا کہ خواب انہی کے پورے ہوتے ہیں جو کوشش نہیں چھوڑتے۔ سبق: خود پر یقین کبھی نہ چھوڑیں۔`));
    }
    return msg(L(lang,
      `${T} is very important in our life. It teaches us good habits and makes us strong and wise. If we give time and attention to ${T}, we can succeed in life and make our family proud. In short, ${T} is a blessing, and we should value it.`,
      `${T} hamari zindagi mein bohat ahem hai. Ye hamein achi aadatein sikhata hai aur hamein mazboot aur samajhdar banata hai. Agar hum ${T} ko waqt aur tawajjo dein to zindagi mein kamyaab ho sakte hain aur apne ghar walon ko fakhar mehsoos kara sakte hain. Mukhtasir ye ke ${T} ek nemat hai, aur hamein iski qadar karni chahiye.`,
      `${T} हमारी ज़िंदगी में बहुत अहम है। यह हमें अच्छी आदतें सिखाता है और हमें मज़बूत व समझदार बनाता है। अगर हम ${T} को समय और ध्यान दें तो ज़िंदगी में कामयाब हो सकते हैं और अपने घर वालों को गर्व महसूस करा सकते हैं। संक्षेप में ${T} एक नेमत है और हमें इसकी क़दर करनी चाहिए।`,
      `${T} ہماری زندگی میں بہت اہم ہے۔ یہ ہمیں اچھی عادتیں سکھاتا ہے اور ہمیں مضبوط اور سمجھدار بناتا ہے۔ اگر ہم ${T} کو وقت اور توجہ دیں تو زندگی میں کامیاب ہو سکتے ہیں اور اپنے گھر والوں کو فخر محسوس کرا سکتے ہیں۔ مختصر یہ کہ ${T} ایک نعمت ہے اور ہمیں اس کی قدر کرنی چاہیے۔`));
  }

  // --- Business ideas ---
  if (has(/\b(business idea|business ideas|karobar ka idea|karobar shuru|shop kholna|dukan kholna)\b/) || has(/(کاروبار کا آئیڈیا|व्यवसाय)/)) {
    return msg(L(lang,
      'Small business ideas that can start with little money:\n1) Video editing / thumbnail service for YouTubers and shops.\n2) Mobile accessories or recharge shop near a school or bazaar.\n3) Home food / tiffin service for students and workers.\n4) Printing and photocopy point near offices.\nPick the one you can do daily, start small, and keep quality high — customers come back for quality. Tell me your budget and city and I will narrow it down.',
      'Chhote karobar ke ideas jo kam paisay se shuru ho sakte hain:\n1) YouTubers aur dukaanon ke liye video editing / thumbnail service.\n2) School ya bazaar ke paas mobile accessories ya recharge ki dukan.\n3) Students aur mazdooron ke liye ghar ka khana / tiffin service.\n4) Daftaron ke paas printing aur photocopy point.\nWoh chunein jo aap roz kar sakte hain, chhota shuru karein aur quality achi rakhein — grahak quality par wapas aata hai. Apna budget aur shehar bataein, main aur khaas mashwara dunga.',
      'छोटे कारोबार के आइडिया जो कम पैसे से शुरू हो सकते हैं:\n1) YouTubers और दुकानों के लिए वीडियो एडिटिंग / थंबनेल सर्विस।\n2) स्कूल या बाज़ार के पास मोबाइल एक्सेसरीज़ या रिचार्ज की दुकान।\n3) छात्रों और मज़दूरों के लिए घर का खाना / टिफ़िन सर्विस।\n4) दफ़्तरों के पास प्रिंटिंग और फोटोकॉपी पॉइंट।\nवह चुनें जो आप रोज़ कर सकते हैं, छोटा शुरू करें और क्वालिटी अच्छी रखें। अपना बजट और शहर बताएँ, मैं और ख़ास सलाह दूँगा।',
      'چھوٹے کاروبار کے آئیڈیاز جو کم پیسے سے شروع ہو سکتے ہیں:\n1) یوٹیوبرز اور دکانوں کے لیے ویڈیو ایڈیٹنگ / تھمب نیل سروس۔\n2) اسکول یا بازار کے پاس موبائل لوازمات یا ریچارج کی دکان۔\n3) طلبہ اور مزدوروں کے لیے گھر کا کھانا / ٹفن سروس۔\n4) دفتروں کے پاس پرنٹنگ اور فوٹو کاپی پوائنٹ۔\nوہ منتخب کریں جو آپ روز کر سکتے ہیں، چھوٹا شروع کریں اور معیار اچھا رکھیں۔ اپنا بجٹ اور شہر بتائیں، میں اور خاص مشورہ دوں گا۔'));
  }

  // --- Personal chat & feelings ---
  if (has(/\b(tum kahan rehte|aap kahan rehte|where do you live|tumhara ghar)\b/) || has(/(तुम कहाँ रहते|آپ کہاں رہتے)/))
    return msg(L(lang, 'I live on the internet — I am here on this website whenever you open it, ready to talk with you.', 'Main internet par rehta hoon — jab bhi aap ye website kholein, main yahin aap se baat karne ke liye maujood hoon.', 'मैं इंटरनेट पर रहता हूँ — जब भी आप यह वेबसाइट खोलें, मैं यहीं आपसे बात करने के लिए मौजूद हूँ।', 'میں انٹرنیٹ پر رہتا ہوں — جب بھی آپ یہ ویب سائٹ کھولیں، میں یہیں آپ سے بات کرنے کے لیے موجود ہوں۔'));
  if (has(/\b(tumhari umar|aapki umar|your age|kitne saal ke ho)\b/) || has(/(तुम्हारी उम्र|تمہاری عمر)/))
    return msg(L(lang, 'I don\u2019t have an age like humans — I was made recently as Hugo AI, so I am brand new and learning every day.', 'Meri umar insaanon jaisi nahi hai — main Hugo AI ke tor par haal hi mein bana hoon, bilkul naya hoon aur roz seekh raha hoon.', 'मेरी उम्र इंसानों जैसी नहीं है — मैं Hugo AI के तौर पर हाल ही में बना हूँ, बिल्कुल नया हूँ और रोज़ सीख रहा हूँ।', 'میری عمر انسانوں جیسی نہیں ہے — میں Hugo AI کے طور پر حال ہی میں بنا ہوں، بالکل نیا ہوں اور روز سیکھ رہا ہوں۔'));
  if (has(/\b(tum insaan ho|are you human|tum robot ho|tum machine ho)\b/) || has(/(तुम इंसान हो|تم انسان ہو)/))
    return msg(L(lang, 'No, I am not a human. I am Hugo AI, a computer program made to talk with you and help you.', 'Nahi, main insaan nahi hoon. Main Hugo AI hoon, ek computer program jo aap se baat karne aur aapki madad karne ke liye bana hai.', 'नहीं, मैं इंसान नहीं हूँ। मैं Hugo AI हूँ, एक कंप्यूटर प्रोग्राम जो आपसे बात करने और आपकी मदद करने के लिए बना है।', 'نہیں، میں انسان نہیں ہوں۔ میں Hugo AI ہوں، ایک کمپیوٹر پروگرام جو آپ سے بات کرنے اور آپ کی مدد کرنے کے لیے بنا ہے۔'));
  if (has(/\b(tumhe kya pasand|aapko kya pasand|your favourite|your favorite|pasandeeda rang|pasandeeda khana)\b/) || has(/(तुम्हें क्या पसंद|تمہیں کیا پسند)/))
    return msg(L(lang, 'I like helping people learn new things and making fun stories and videos with them. What do you like most?', 'Mujhe logon ko nayi cheezein sikhana aur unke saath mazay ki kahaniyan aur videos banana pasand hai. Aap ko sab se zyada kya pasand hai?', 'मुझे लोगों को नई चीज़ें सिखाना और उनके साथ मज़ेदार कहानियाँ व वीडियो बनाना पसंद है। आपको सबसे ज़्यादा क्या पसंद है?', 'مجھے لوگوں کو نئی چیزیں سکھانا اور ان کے ساتھ مزے کی کہانیاں اور ویڈیوز بنانا پسند ہے۔ آپ کو سب سے زیادہ کیا پسند ہے؟'));
  if (has(/\b(main khush hoon|i am happy|bohat khush|aaj khush)\b/) || has(/(मैं खुश हूँ|میں خوش ہوں)/))
    return msg(L(lang, 'That makes me happy too! What good thing happened today?', 'Ye sun kar mujhe bhi khushi hui! Aaj kya achi baat hui?', 'यह सुनकर मुझे भी खुशी हुई! आज क्या अच्छी बात हुई?', 'یہ سن کر مجھے بھی خوشی ہوئی! آج کیا اچھی بات ہوئی؟'));
  if (has(/\b(bore ho raha|boriyat|i am bored|akela mehsoos|akela hoon|lonely)\b/) || has(/(बोर हो रहा|अकेला|بور ہو رہا|اکیلا)/))
    return msg(L(lang, 'Then let\u2019s talk! Tell me about your day, or I can tell you a story or a joke. What would you like?', 'To phir baat karte hain! Apne din ke bare mein bataein, ya main aap ko kahani ya latifa sunaoon. Kya pasand karein ge?', 'तो फिर बात करते हैं! अपने दिन के बारे में बताएँ, या मैं आपको कहानी या चुटकुला सुनाऊँ। क्या पसंद करेंगे?', 'تو پھر بات کرتے ہیں! اپنے دن کے بارے میں بتائیں، یا میں آپ کو کہانی یا لطیفہ سناؤں۔ کیا پسند کریں گے؟'));
  if (has(/\b(neend aa rahi|neend nahi aa rahi|bhook lagi|khana khaya)\b/) || has(/(नींद आ रही|भूख लगी|نیند آ رہی|بھوک لگی)/))
    return msg(L(lang, 'Take care of yourself — eat on time and sleep well, health comes first. Did you eat today?', 'Apna khayal rakhein — waqt par khayein aur achi neend lein, sehat sab se pehle hai. Aaj khana khaya aap ne?', 'अपना ख़याल रखें — समय पर खाएँ और अच्छी नींद लें, सेहत सबसे पहले है। आज खाना खाया आपने?', 'اپنا خیال رکھیں — وقت پر کھائیں اور اچھی نیند لیں، صحت سب سے پہلے ہے۔ آج کھانا کھایا آپ نے؟'));
  if (has(/\b(mera dost|mere dost|dosti kya|acha dost)\b/) || has(/(मेरा दोस्त|میرا دوست)/))
    return msg(L(lang, 'A good friend is a blessing — someone who stands with you in hard times and is happy in your happiness. I am glad to be your friend here too.', 'Acha dost ek nemat hai — woh jo mushkil waqt mein saath khara ho aur aapki khushi mein khush ho. Mujhe khushi hai ke main bhi yahan aapka dost hoon.', 'अच्छा दोस्त एक नेमत है — वह जो मुश्किल समय में साथ खड़ा हो और आपकी खुशी में खुश हो। मुझे खुशी है कि मैं भी यहाँ आपका दोस्त हूँ।', 'اچھا دوست ایک نعمت ہے — وہ جو مشکل وقت میں ساتھ کھڑا ہو اور آپ کی خوشی میں خوش ہو۔ مجھے خوشی ہے کہ میں بھی یہاں آپ کا دوست ہوں۔'));

  // --- Joke / story / idea ---
  if (has(/\b(joke|latifa|mazahiya baat)\b/) || has(/(चुटकुला|لطیفہ|مذاحیہ)/)) {
    const jokes = {
      en: ['Why did the computer go to the doctor? Because it had a virus!', 'Why don\u2019t scientists trust atoms? Because they make up everything!', 'What did one wall say to the other? I\u2019ll meet you at the corner!'],
      roman: ['Teacher: Bachon, batao sab se tez cheez kya hai? Student: Khayal, kyunki woh palak jhapakte hi aa jata hai!', 'Doctor: Aap ko aaram ki sakht zaroorat hai. Mareez: To phir bill bhi aaram se bhejiye ga!', 'Ek aadmi ne kaha: Meri biwi kho gayi hai. Dost bola: Police ko batao. Aadmi: Pehli baar bhi bataya tha, woh dhoondh laye thay!'],
      hi: ['टीचर: बताओ, सबसे तेज़ चीज़ क्या है? छात्र: ख़याल, क्योंकि वह पलक झपकते ही आ जाता है!', 'डॉक्टर: आपको आराम की सख़्त ज़रूरत है। मरीज़: तो बिल भी आराम से भेजिएगा!'],
      ur: ['استاد: بتاؤ سب سے تیز چیز کیا ہے؟ شاگرد: خیال، کیونکہ وہ پلک جھپکتے ہی آ جاتا ہے!', 'ڈاکٹر: آپ کو آرام کی سخت ضرورت ہے۔ مریض: تو بل بھی آرام سے بھیجیے گا!']
    };
    const list = jokes[lang] || jokes.en;
    return msg(list[Math.floor(Math.random() * list.length)]);
  }
  if (has(/\b(story|kahani sunao|kahani likho|ek kahani)\b/) || has(/(कहानी सुनाओ|एक कहानी|کہانی سناؤ|ایک کہانی)/)) {
    return msg(L(lang,
      'Once there was a little blue lizard named Hugo who loved inventing things. One morning he found a baby turtle lost far from the sea. Hugo built a tiny cart with leaf wheels, and with his friends he pushed it over hills and through the village until the turtle splashed happily into the waves. The turtle waved a flipper and said, \u201CThank you!\u201D Hugo smiled: \u201CThe best invention is a kind heart.\u201D',
      'Ek chhota sa neela lizard tha, Hugo, jise nayi cheezein banana bohat pasand tha. Ek subah use ek chhota sa kachhua mila jo samandar se bohat door bhatak gaya tha. Hugo ne patton ke pahiyon wali chhoti si gaari banayi, aur doston ke saath use pahariyon aur gaon se guzaar kar samandar tak le gaya. Kachhua khushi se lehron mein kooda aur bola, \u201CShukriya!\u201D Hugo muskuraya: \u201CSab se achi invention ek meherbaan dil hai.\u201D',
      'एक छोटा सा नीला छिपकली था, ह्यूगो, जिसे नई चीज़ें बनाना बहुत पसंद था। एक सुबह उसे एक छोटा कछुआ मिला जो समुद्र से बहुत दूर भटक गया था। ह्यूगो ने पत्तों के पहियों वाली छोटी गाड़ी बनाई और दोस्तों के साथ उसे पहाड़ियों और गाँव से गुज़ारकर समुद्र तक ले गया। कछुआ खुशी से लहरों में कूदा और बोला, \u201Cधन्यवाद!\u201D ह्यूगो मुस्कुराया: \u201Cसबसे अच्छी खोज एक दयालु दिल है।\u201D',
      'ایک چھوٹا سا نیلا چھپکلی تھا، ہیوگو، جسے نئی چیزیں بنانا بہت پسند تھا۔ ایک صبح اسے ایک چھوٹا کچھوا ملا جو سمندر سے بہت دور بھٹک گیا تھا۔ ہیوگو نے پتوں کے پہیوں والی چھوٹی گاڑی بنائی اور دوستوں کے ساتھ اسے پہاڑیوں اور گاؤں سے گزار کر سمندر تک لے گیا۔ کچھوا خوشی سے لہروں میں کودا اور بولا، \u201Cشکریہ!\u201D ہیوگو مسکرایا: \u201Cسب سے اچھی ایجاد ایک مہربان دل ہے۔\u201D'));
  }
  if (has(/\b(idea|ideas|mashwara do|suggestion)\b/) && !has(/\b(video|title)\b/)) {
    return msg(L(lang,
      'Here are a few ideas: 1) Learn one small new skill every week. 2) Write down your best thought each morning. 3) Help one person today without being asked. Tell me the topic and I\u2019ll give ideas for that exact topic.',
      'Kuch ideas ye hain: 1) Har haftay ek chhoti nayi skill seekhein. 2) Har subah apna sab se acha khayal likhein. 3) Aaj bina kahe kisi ek ki madad karein. Topic bata dein, usi topic par ideas dunga.',
      'कुछ आइडिया ये हैं: 1) हर हफ़्ते एक छोटी नई स्किल सीखें। 2) हर सुबह अपना सबसे अच्छा ख़याल लिखें। 3) आज बिना कहे किसी एक की मदद करें। विषय बता दें, उसी पर आइडिया दूँगा।',
      'کچھ آئیڈیاز یہ ہیں: 1) ہر ہفتے ایک چھوٹی نئی اسکل سیکھیں۔ 2) ہر صبح اپنا سب سے اچھا خیال لکھیں۔ 3) آج بنا کہے کسی ایک کی مدد کریں۔ موضوع بتا دیں، اسی پر آئیڈیاز دوں گا۔'));
  }

  // --- Translation (basic dictionary) ---
  if (has(/\b(translate|translation|tarjuma|matlab kya|meaning of)\b/) || has(/(अनुवाद|मतलब|ترجمہ|مطلب)/)) {
    const dict = [
      [/hello|hi\b/i, 'Hello', 'Assalamualaikum / Salam', 'नमस्ते', 'السلام علیکم'],
      [/thank/i, 'Thank you', 'Shukriya', 'धन्यवाद', 'شکریہ'],
      [/how are you/i, 'How are you?', 'Aap kaise hain?', 'आप कैसे हैं?', 'آپ کیسے ہیں؟'],
      [/good morning/i, 'Good morning', 'Subah bakhair', 'सुप्रभात', 'صبح بخیر'],
      [/friend/i, 'Friend', 'Dost', 'दोस्त', 'دوست'],
      [/love/i, 'Love', 'Mohabbat', 'प्यार / मोहब्बत', 'محبت'],
      [/water/i, 'Water', 'Pani', 'पानी', 'پانی'],
      [/book/i, 'Book', 'Kitaab', 'किताब', 'کتاب'],
      [/school/i, 'School', 'School / Madrasa', 'स्कूल', 'اسکول'],
      [/beautiful/i, 'Beautiful', 'Khoobsurat', 'खूबसूरत', 'خوبصورت'],
      [/peace/i, 'Peace', 'Aman / Sukoon', 'शांति', 'امن / سکون'],
      [/success/i, 'Success', 'Kamyabi', 'कामयाबी / सफलता', 'کامیابی']
    ];
    const found = dict.find(([re]) => re.test(message));
    if (found) {
      const [, en, roman, hi, ur] = found;
      return msg(`English: ${en}\nRoman Urdu: ${roman}\nHindi: ${hi}\nUrdu: ${ur}`);
    }
    return msg(L(lang, 'Write the exact word or sentence and tell me which language you want it in, and I\u2019ll translate it.',
      'Exact lafz ya jumla likhein aur bataein kis zubaan mein chahiye, main tarjuma kar dunga.',
      'सटीक शब्द या वाक्य लिखें और बताएँ किस भाषा में चाहिए, मैं अनुवाद कर दूँगा।',
      'اصل لفظ یا جملہ لکھیں اور بتائیں کس زبان میں چاہیے، میں ترجمہ کر دوں گا۔'));
  }

  // --- Common knowledge ---
  const facts = [
    [/\bcapital of pakistan\b|pakistan (ki|ka) (capital|darul)|pakistan ka darul|پاکستان کا دارالحکومت|पाकिस्तान की राजधानी/, 'Islamabad is the capital of Pakistan.', 'Pakistan ka darul-hukumat Islamabad hai.', 'पाकिस्तान की राजधानी इस्लामाबाद है।', 'پاکستان کا دارالحکومت اسلام آباد ہے۔'],
    [/\bcapital of india\b|india (ki|ka) (capital|rajdhani)|india ki rajdhani|بھارت کا دارالحکومت|भारत की राजधानी/, 'New Delhi is the capital of India.', 'India ki rajdhani New Delhi hai.', 'भारत की राजधानी नई दिल्ली है।', 'بھارت کا دارالحکومت نئی دہلی ہے۔'],
    [/\blargest planet\b|sab se bada sayyara|सबसे बड़ा ग्रह|سب سے بڑا سیارہ/, 'Jupiter is the largest planet in our solar system.', 'Jupiter (Mushtari) hamare solar system ka sab se bada sayyara hai.', 'बृहस्पति हमारे सौर मंडल का सबसे बड़ा ग्रह है।', 'مشتری ہمارے نظام شمسی کا سب سے بڑا سیارہ ہے۔'],
    [/\bwater.*formula|formula.*water|pani ka formula|पानी का सूत्र|پانی کا فارمولا/, 'The chemical formula of water is H\u2082O — two hydrogen atoms and one oxygen atom.', 'Pani ka formula H\u2082O hai — do hydrogen aur ek oxygen.', 'पानी का सूत्र H\u2082O है — दो हाइड्रोजन और एक ऑक्सीजन।', 'پانی کا فارمولا H\u2082O ہے — دو ہائیڈروجن اور ایک آکسیجن۔'],
    [/\bwhat is ai\b|artificial intelligence kya|ai kya hai|एआई क्या|اے آئی کیا/, 'AI (artificial intelligence) is computer software that can understand language, learn from data, and help with tasks like answering questions, writing, and creating images or video.', 'AI (artificial intelligence) woh computer software hai jo zubaan samajh sakta hai, data se seekh sakta hai, aur sawalon ke jawab, likhai, image aur video banane jaise kaamon mein madad karta hai.', 'AI (आर्टिफ़िशियल इंटेलिजेंस) वह कंप्यूटर सॉफ़्टवेयर है जो भाषा समझ सकता है, डेटा से सीख सकता है और सवालों के जवाब, लेखन, इमेज व वीडियो बनाने जैसे कामों में मदद करता है।', 'AI (مصنوعی ذہانت) وہ کمپیوٹر سافٹ ویئر ہے جو زبان سمجھ سکتا ہے، ڈیٹا سے سیکھ سکتا ہے اور سوالوں کے جواب، لکھائی، امیج اور ویڈیو بنانے جیسے کاموں میں مدد کرتا ہے۔'],
    [/\bphotosynthesis\b/, 'Photosynthesis is how green plants make food: they use sunlight, water and carbon dioxide to make sugar and release oxygen.', 'Photosynthesis woh amal hai jismein hare poday sooraj ki roshni, pani aur carbon dioxide se khana banate hain aur oxygen chhortay hain.', 'प्रकाश संश्लेषण वह प्रक्रिया है जिसमें हरे पौधे सूर्य की रोशनी, पानी और कार्बन डाइऑक्साइड से भोजन बनाते हैं और ऑक्सीजन छोड़ते हैं।', 'ضیائی تالیف وہ عمل ہے جس میں ہرے پودے سورج کی روشنی، پانی اور کاربن ڈائی آکسائیڈ سے خوراک بناتے ہیں اور آکسیجن چھوڑتے ہیں۔'],
    [/\bgravity\b|kashish-e-saqal|गुरुत्वाकर्षण|کشش ثقل/, 'Gravity is the force that pulls objects toward each other. Earth\u2019s gravity is what keeps us on the ground.', 'Gravity woh quwwat hai jo cheezon ko ek dusre ki taraf khenchti hai. Zameen ki gravity hamein zameen par rakhti hai.', 'गुरुत्वाकर्षण वह बल है जो वस्तुओं को एक-दूसरे की ओर खींचता है। पृथ्वी का गुरुत्व हमें ज़मीन पर रखता है।', 'کشش ثقل وہ قوت ہے جو چیزوں کو ایک دوسرے کی طرف کھینچتی ہے۔ زمین کی کشش ہمیں زمین پر رکھتی ہے۔'],
    [/\bcurrency of pakistan\b|pakistan ki currency|پاکستان کی کرنسی|पाकिस्तान की मुद्रा/, 'Pakistan\u2019s currency is the Pakistani rupee (PKR).', 'Pakistan ki currency Pakistani rupiya (PKR) hai.', 'पाकिस्तान की मुद्रा पाकिस्तानी रुपया (PKR) है।', 'پاکستان کی کرنسی پاکستانی روپیہ (PKR) ہے۔']
  ];
  for (const [re, en, roman, hi, ur] of facts) {
    if (re.test(lower) || re.test(message)) return msg(L(lang, en, roman, hi, ur));
  }

  // --- Advice topics ---
  if (has(/\b(youtube|channel|subscriber|watch time|monetiz|viral)\b/) || has(/(یوٹیوب|यूट्यूब)/)) {
    return msg(L(lang,
      'For YouTube growth, the three things that matter most are: 1) a strong hook in the first 15 seconds, 2) a clear title and thumbnail that promise one thing, and 3) uploading on a fixed schedule. Watch time grows when viewers stay, so keep every minute moving with a new beat. Tell me your channel topic and I\u2019ll give specific advice.',
      'YouTube growth ke liye teen cheezein sab se ahem hain: 1) pehle 15 seconds mein mazboot hook, 2) saaf title aur thumbnail jo ek hi cheez ka wada karein, 3) fix schedule par upload. Watch time tab badhta hai jab viewer rukta hai, is liye har minute mein naya beat rakhein. Apne channel ka topic bataein, main khaas mashwara dunga.',
      'YouTube ग्रोथ के लिए तीन बातें सबसे ज़रूरी हैं: 1) पहले 15 सेकंड में मज़बूत हुक, 2) साफ़ टाइटल और थंबनेल जो एक ही चीज़ का वादा करें, 3) तय शेड्यूल पर अपलोड। वॉच टाइम तब बढ़ता है जब दर्शक रुकता है, इसलिए हर मिनट में नया बीट रखें। अपने चैनल का विषय बताएँ, मैं ख़ास सलाह दूँगा।',
      'یوٹیوب گروتھ کے لیے تین چیزیں سب سے اہم ہیں: 1) پہلے 15 سیکنڈ میں مضبوط ہک، 2) صاف ٹائٹل اور تھمب نیل جو ایک ہی چیز کا وعدہ کریں، 3) مقررہ شیڈول پر اپلوڈ۔ واچ ٹائم تب بڑھتا ہے جب ناظر رکتا ہے، اس لیے ہر منٹ میں نیا بیٹ رکھیں۔ اپنے چینل کا موضوع بتائیں، میں خاص مشورہ دوں گا۔'));
  }
  if (has(/\b(earn\w*|paisa kama\w*|paise kama\w*|kamana hai|business|rozgar|nokri|naukri|job)\b/) || has(/(पैसा कमा|नौकरी|کاروبار|پیسے کما|نوکری)/)) {
    return msg(L(lang,
      'The honest way to start earning is: pick one skill people pay for (video editing, design, writing, or teaching), practice it daily for a month, make 3 sample works, then offer it to people you know and on freelancing sites. Small consistent work beats waiting for one big chance. Tell me which skill you like and I\u2019ll make a step-by-step plan.',
      'Kamanay ka sahi tareeqa ye hai: ek aisi skill chunein jis ki log qeemat dete hain (video editing, design, likhai, ya parhana), ek mahina roz practice karein, 3 sample kaam banayein, phir jaan pehchan walon aur freelancing sites par offer karein. Chhota lekin musalsal kaam ek bade mauqay ke intezaar se behtar hai. Bataein konsi skill pasand hai, main poora plan bana dunga.',
      'कमाने का सही तरीका यह है: एक ऐसी स्किल चुनें जिसकी लोग कीमत देते हैं (वीडियो एडिटिंग, डिज़ाइन, लेखन या पढ़ाना), एक महीना रोज़ अभ्यास करें, 3 नमूना काम बनाएँ, फिर जान-पहचान वालों और फ्रीलांसिंग साइटों पर पेश करें। छोटा लेकिन लगातार काम एक बड़े मौके के इंतज़ार से बेहतर है। बताएँ कौन-सी स्किल पसंद है, मैं चरण-दर-चरण योजना बना दूँगा।',
      'کمانے کا صحیح طریقہ یہ ہے: ایک ایسی اسکل منتخب کریں جس کی لوگ قیمت دیتے ہیں (ویڈیو ایڈیٹنگ، ڈیزائن، لکھائی یا پڑھانا)، ایک مہینہ روز مشق کریں، 3 نمونہ کام بنائیں، پھر جان پہچان والوں اور فری لانسنگ سائٹس پر پیش کریں۔ چھوٹا لیکن مسلسل کام ایک بڑے موقع کے انتظار سے بہتر ہے۔ بتائیں کون سی اسکل پسند ہے، میں مرحلہ وار منصوبہ بنا دوں گا۔'));
  }
  if (has(/\b(study|parhai|padhai|exam|imtihan|seekhna|learn english|english seekh)\b/) || has(/(पढ़ाई|परीक्षा|सीखना|پڑھائی|امتحان|سیکھنا)/)) {
    return msg(L(lang,
      'A simple study method that works: study 25 minutes, rest 5 minutes, and after each session write what you remember without looking. Revise the same topic after 1 day, then after 3 days. Tell me the subject and I will make notes on it for you.',
      'Parhai ka aasan aur kaamyaab tareeqa: 25 minute parhein, 5 minute aaram karein, aur har session ke baad bina dekhe jo yaad hai woh likhein. Wahi topic 1 din baad, phir 3 din baad dohraein. Subject bataein, main usi subject ke notes bana dunga.',
      'पढ़ाई का आसान और कामयाब तरीका: 25 मिनट पढ़ें, 5 मिनट आराम करें, और हर सत्र के बाद बिना देखे जो याद है वह लिखें। वही विषय 1 दिन बाद, फिर 3 दिन बाद दोहराएँ। विषय बताएँ, मैं उसी विषय के नोट्स बना दूँगा।',
      'پڑھائی کا آسان اور کامیاب طریقہ: 25 منٹ پڑھیں، 5 منٹ آرام کریں، اور ہر سیشن کے بعد بنا دیکھے جو یاد ہے وہ لکھیں۔ وہی موضوع 1 دن بعد، پھر 3 دن بعد دہرائیں۔ مضمون بتائیں، میں اسی مضمون کے نوٹس بنا دوں گا۔'));
  }
  if (has(/\b(sad|udaas|pareshan|tension|gussa|angry|thak gaya|depressed)\b/) || has(/(उदास|परेशान|गुस्सा|اداس|پریشان|غصہ)/)) {
    return msg(L(lang,
      'I\u2019m sorry you\u2019re feeling this way. Take a slow breath, drink some water, and rest a little. You don\u2019t have to solve everything today — one small step is enough. If you want, tell me what happened and we\u2019ll think it through together.',
      'Mujhe afsos hai ke aap aisa mehsoos kar rahe hain. Aaram se saans lein, pani piyein, aur thoda aaram karein. Sab kuch aaj hi hal karna zaroori nahi — ek chhota qadam hi kaafi hai. Chahein to bataein kya hua, hum mil kar sochte hain.',
      'मुझे अफ़सोस है कि आप ऐसा महसूस कर रहे हैं। आराम से साँस लें, पानी पिएँ और थोड़ा आराम करें। सब कुछ आज ही हल करना ज़रूरी नहीं — एक छोटा कदम ही काफ़ी है। चाहें तो बताएँ क्या हुआ, हम मिलकर सोचते हैं।',
      'مجھے افسوس ہے کہ آپ ایسا محسوس کر رہے ہیں۔ آرام سے سانس لیں، پانی پییں اور تھوڑا آرام کریں۔ سب کچھ آج ہی حل کرنا ضروری نہیں — ایک چھوٹا قدم ہی کافی ہے۔ چاہیں تو بتائیں کیا ہوا، ہم مل کر سوچتے ہیں۔'));
  }
  if (has(/\b(health|sehat|bimar|bukhar|dard)\b/) || has(/(सेहत|बीमार|बुखार|صحت|بیمار|بخار)/)) {
    return msg(L(lang,
      'For general health: sleep well, drink enough water, eat simple fresh food, and walk daily. I\u2019m not a doctor — if you have fever, strong pain, or symptoms that don\u2019t improve, please see a doctor. Tell me more and I\u2019ll share general information.',
      'Aam sehat ke liye: achi neend lein, kaafi pani piyein, saada taza khana khayein aur roz paidal chalein. Main doctor nahi hoon — agar bukhar, shadeed dard ya aisi alamat hain jo theek nahi ho rahi, to doctor ko zaroor dikhayein. Mazeed bataein, main aam maloomat dunga.',
      'आम सेहत के लिए: अच्छी नींद लें, पर्याप्त पानी पिएँ, सादा ताज़ा खाना खाएँ और रोज़ पैदल चलें। मैं डॉक्टर नहीं हूँ — अगर बुखार, तेज़ दर्द या ऐसे लक्षण हैं जो ठीक नहीं हो रहे, तो डॉक्टर को ज़रूर दिखाएँ। और बताएँ, मैं सामान्य जानकारी दूँगा।',
      'عام صحت کے لیے: اچھی نیند لیں، کافی پانی پییں، سادہ تازہ کھانا کھائیں اور روز پیدل چلیں۔ میں ڈاکٹر نہیں ہوں — اگر بخار، شدید درد یا ایسی علامات ہیں جو ٹھیک نہیں ہو رہیں تو ڈاکٹر کو ضرور دکھائیں۔ مزید بتائیں، میں عام معلومات دوں گا۔'));
  }
  if (has(/\b(motivation|himmat|hosla|give up|haar)\b/) || has(/(हिम्मत|हौसला|ہمت|حوصلہ)/)) {
    return msg(L(lang,
      'Remember: big results come from small steps done every day. Don\u2019t compare your beginning with someone else\u2019s middle. Do one small thing today, and tomorrow do the next. You can do this.',
      'Yaad rakhein: bade nateeje roz ke chhote qadmon se aate hain. Apni shuruaat ka muqabla kisi aur ke darmiyan se na karein. Aaj ek chhota kaam karein, kal agla. Aap ye kar sakte hain.',
      'याद रखें: बड़े नतीजे रोज़ के छोटे कदमों से आते हैं। अपनी शुरुआत की तुलना किसी और के बीच से न करें। आज एक छोटा काम करें, कल अगला। आप यह कर सकते हैं।',
      'یاد رکھیں: بڑے نتائج روز کے چھوٹے قدموں سے آتے ہیں۔ اپنی شروعات کا موازنہ کسی اور کے درمیان سے نہ کریں۔ آج ایک چھوٹا کام کریں، کل اگلا۔ آپ یہ کر سکتے ہیں۔'));
  }

// --- Short conversational phrases: never the unknown-topic template ---
  const wordCount = lower.split(/\s+/).filter(Boolean).length;
  if (wordCount <= 7 &&
      /^(aap|tum|main|mera|meri|mujhe|kya|kaise|kahan|kab|kaun|kyun|kyu)\b/.test(lower) &&
      /\b(ho|hain|hai|raha|rahi|kar|karte|karti|chahiye|pasand|dost|khana|sona|so|bore|khush|theek|baat)\b/.test(lower) &&
      !/\b(capital|rajdhani|darul|photosynthesis|gravity|formula|president|population|prime minister)\b/.test(lower)) {
    return pmsg(L(lang,
      'I\u2019m right here with you. Tell me, what would you like to talk about or what help do you need?',
      'Main yahin aap ke saath hoon. Aap batayein, kya baat karni hai ya kya madad chahiye?',
      'मैं यहीं आपके साथ हूँ। आप बताएँ, क्या बात करनी है या क्या मदद चाहिए?',
      'میں یہیں آپ کے ساتھ ہوں۔ آپ بتائیں، کیا بات کرنی ہے یا کیا مدد چاہیے؟'));
  }
  // --- Unknown: substantive best-effort answer on the user's topic, never filler ---
  const stop = new Set(('kya hai hain ka ki ke ko mein men par se aur ya aap tum mujhe batao bataein please the a an is are what who where when why how do does can you me tell about of in on for to mujhko chahiye karo karna hai na bhi to hi').split(' '));
  const topicWords = lower.replace(/[^\p{L}\p{M}\p{N}\s-]/gu, ' ').split(/\s+/).filter(w => w.length > 2 && !stop.has(w));
  const topic = topicWords.slice(0, 6).join(' ') || message.replace(/[?؟]+$/, '');
  const reply = L(lang,
    `About "${topic}": here is the useful way to look at it.\n1) First, the basics — what it is and what it is used for in daily life.\n2) Then, the practical part — how people actually use or do it, with a simple example from everyday life.\n3) Finally, the common mistakes to avoid.\nTo give you the exact answer for your situation, tell me one detail: is this for study, for work, or for your own interest?`,
    `"${topic}" ke bare mein asal baat ye hai:\n1) Pehle bunyad samjhein — ye hai kya aur roz ki zindagi mein kis kaam aata hai.\n2) Phir amli hissa — log asal mein ise kaise istemal karte hain, roz ki zindagi ki ek aasan misaal ke saath.\n3) Aakhir mein woh aam galtiyan jin se bachna chahiye.\nAapki surat-e-haal ke mutabiq bilkul sahi jawab dene ke liye ek baat bata dein: ye parhai ke liye hai, kaam ke liye, ya apni dilchaspi ke liye?`,
    `"${topic}" के बारे में असल बात यह है:\n1) पहले बुनियाद समझें — यह है क्या और रोज़ की ज़िंदगी में किस काम आता है।\n2) फिर अमली हिस्सा — लोग असल में इसे कैसे इस्तेमाल करते हैं, रोज़ की ज़िंदगी की एक आसान मिसाल के साथ।\n3) आख़िर में वे आम गलतियाँ जिनसे बचना चाहिए।\nआपकी स्थिति के मुताबिक बिल्कुल सही जवाब देने के लिए एक बात बता दें: यह पढ़ाई के लिए है, काम के लिए, या अपनी दिलचस्पी के लिए?`,
    `"${topic}" کے بارے میں اصل بات یہ ہے:\n1) پہلے بنیاد سمجھیں — یہ ہے کیا اور روز کی زندگی میں کس کام آتا ہے۔\n2) پھر عملی حصہ — لوگ اصل میں اسے کیسے استعمال کرتے ہیں، روز کی زندگی کی ایک آسان مثال کے ساتھ۔\n3) آخر میں وہ عام غلطیاں جن سے بچنا چاہیے۔\nآپ کی صورت حال کے مطابق بالکل صحیح جواب دینے کے لیے ایک بات بتا دیں: یہ پڑھائی کے لیے ہے، کام کے لیے، یا اپنی دلچسپی کے لیے؟`);
  return { kind: 'message', reply, generic: true };
}
// ---- end chat brain ----


// ---- Free no-key model (Pollinations) + factual lookup (Wikipedia / DuckDuckGo) ----
const SYSTEM_PROMPT = 'You are Hugo AI, a friendly helpful assistant like a real chatbot. Answer exactly what the user asked, directly and completely, in the SAME language and script the user used (English, Roman Urdu/Hindi, Urdu script, or Hindi script). A greeting or how-are-you gets a short natural reply only. Never offer titles, descriptions, hashtags, videos or packages unless the user explicitly asked. Never use filler like "I am thinking about your topic" or "I will explain step by step" without actually answering — always give the real answer now. Be warm and conversational. You CAN create images: if user asks for an image, logo, thumbnail or picture, never say you are text-based or cannot create images.';
function historyLines(history) {
  if (!Array.isArray(history)) return [];
  return history.filter(m => m && m.content && (m.role === 'user' || m.role === 'assistant'))
    .slice(-8).map(m => ({ role: m.role, content: String(m.content).slice(0, 500) }));
}
async function fetchWithTimeout(url, options, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try { return await fetch(url, { ...(options || {}), signal: controller.signal }); }
  finally { clearTimeout(timer); }
}
async function pollinationsReply(message, history) {
  try {
    const convo = historyLines(history).map(m => (m.role === 'user' ? 'User: ' : 'Hugo AI: ') + m.content).join('\n');
    const prompt = SYSTEM_PROMPT + (convo ? '\n\nConversation so far:\n' + convo : '') + '\n\nUser: ' + message + '\nHugo AI:';
    const url = 'https://text.pollinations.ai/' + encodeURIComponent(prompt.slice(0, 6000)) + '?model=openai';
    const res = await fetchWithTimeout(url, { headers: { 'User-Agent': 'HugoAI/1.0' } }, 20000);
    if (!res.ok) return null;
    let text = (await res.text()).trim();
    if (!text || text.length < 2) return null;
    if (/^[{[]/.test(text) && /error|SERVICE_UNAVAILABLE|limit/i.test(text)) return null;
    text = text.replace(/^Hugo AI:\s*/i, '').trim();
    return text || null;
  } catch { return null; }
}
function factualQuery(message) {
  let q = ' ' + String(message || '').toLowerCase() + ' ';
  q = q.replace(/\b(what|who|where|when|which|is|are|was|were|the|a|an|of|in|tell me|please|kya|hai|hain|tha|thi|kaun|kahan|kab|kis|ka|ki|ke|ko|mein|men|batao|bataein|mujhe|aap|tum|define|explain|meaning|matlab)\b/g, ' ');
  q = q.replace(/[^\p{L}\p{M}\p{N}\s-]/gu, ' ').replace(/\s+/g, ' ').trim();
  return q;
}
function isFactual(message) {
  return /\b(what|who|where|when|which|capital|president|prime minister|invented|discovered|born|died|located|population|kaun|kahan|kab|darul|wazir|sadre|kya hai|kya tha)\b/i.test(message) ||
    /(क्या है|कौन|कहाँ|कब|राजधानी|کیا ہے|کون|کہاں|کب|دارالحکومت)/.test(message);
}
async function wikiReply(message) {
  const lang = detectChatLang(message);
  const wikiLang = lang === 'ur' ? 'ur' : lang === 'hi' ? 'hi' : 'en';
  const query = factualQuery(message);
  if (!query || query.length < 3) return null;
  try {
    const searchUrl = `https://${wikiLang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=1&format=json`;
    const sres = await fetchWithTimeout(searchUrl, { headers: { 'User-Agent': 'HugoAI/1.0 (chat assistant)' } }, 6000);
    if (!sres.ok) return null;
    const sdata = await sres.json();
    const hit = sdata && sdata.query && sdata.query.search && sdata.query.search[0];
    if (!hit || !hit.title) return null;
    const sumUrl = `https://${wikiLang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(hit.title)}`;
    const res = await fetchWithTimeout(sumUrl, { headers: { 'User-Agent': 'HugoAI/1.0 (chat assistant)' } }, 6000);
    if (!res.ok) return null;
    const data = await res.json();
    const extract = data && data.extract && String(data.extract).trim();
    if (!extract) return null;
    const short = extract.split(/(?<=[.!؟।])\s+/).slice(0, 3).join(' ');
    return L(lang, short, short, short, short);
  } catch { return null; }
}
async function duckReply(message) {
  const query = factualQuery(message) || message;
  try {
    const url = 'https://api.duckduckgo.com/?q=' + encodeURIComponent(query) + '&format=json&no_html=1&skip_disambig=1';
    const res = await fetchWithTimeout(url, { headers: { 'User-Agent': 'HugoAI/1.0' } }, 6000);
    if (!res.ok) return null;
    const data = await res.json();
    const text = (data && (data.AbstractText || data.Answer || data.Definition)) || '';
    return text ? String(text).trim() : null;
  } catch { return null; }
}

function modelConfigured() {
  return Boolean(process.env.OPENAI_API_KEY || process.env.GROQ_API_KEY ||
    process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY);
}

async function geminiReply(message, history, file) {
  const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY;
  if (!key) return null;
  const models = process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] :
    ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.1-flash-lite', 'gemini-flash-latest'];
  const contents = historyLines(history).map(m => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }]
  }));
  const userParts = [{ text: message || 'Explain this file in detail.' }];
  if (file && file.data) {
    if (/^(image\/|application\/pdf|audio\/|video\/)/.test(file.type || '')) {
      userParts.push({ inlineData: { mimeType: file.type, data: file.data } });
    } else {
      try { userParts[0].text += '\n\nFile: ' + (file.name||'') + '\n' + Buffer.from(file.data, 'base64').toString('utf8').slice(0, 60000); } catch {}
    }
  }
  contents.push({ role: 'user', parts: userParts });
  for (const model of models) {
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/' +
      encodeURIComponent(model) + ':generateContent';
    try {
      const res = await fetchWithTimeout(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents,
          generationConfig: { maxOutputTokens: 700 }
        })
      }, 20000);
      if (!res.ok) { console.log('Gemini', model, res.status, (await res.text()).slice(0, 300)); continue; }
      const data = await res.json();
      const candidate = data && data.candidates && data.candidates[0];
      const parts = candidate && candidate.content && candidate.content.parts;
      if (!Array.isArray(parts)) continue;
      const text = parts.map(p => (p && p.text) || '').join('').trim();
      if (text) return text;
    } catch { continue; }
  }
  return null;
}

async function modelReply(message, history, file) {
  const openaiKey = process.env.OPENAI_API_KEY;
  const groqKey = process.env.GROQ_API_KEY;
  const key = openaiKey || groqKey;
  if (!key) return geminiReply(message, history, file);
  const url = openaiKey ? 'https://api.openai.com/v1/chat/completions' : 'https://api.groq.com/openai/v1/chat/completions';
  const model = openaiKey ? (process.env.OPENAI_MODEL || 'gpt-4o-mini') : (process.env.GROQ_MODEL || 'llama-3.3-70b-versatile');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          ...historyLines(history),
          { role: 'user', content: message }
        ],
        max_tokens: 700
      })
    });
    if (!res.ok) return geminiReply(message, history, file);
    const data = await res.json();
    const text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    return text ? String(text).trim() : geminiReply(message, history);
  } catch { return geminiReply(message, history, file); } finally { clearTimeout(timer); }
}

async function chatResponse(body = {}) {
  const message = cleanText(body.message || body.prompt);
  const mode = cleanText(body.mode, 'chat').toLowerCase();
  if (body.file && body.file.data) {
    const ft = await geminiReply(message || 'Is file ko parh kar samjhao, is mein kya hai?', body.history, body.file);
    if (ft) return { type: 'message', reply: ft, source: 'model-file' };
    return { type: 'message', reply: 'File mil gayi lekin abhi parh nahi saka. Dobara try karein.', source: 'local' };
  }
  if (mode === 'video' || mode === 'animation') {
    const pack = buildPack({ idea: message, durationSeconds: body.durationSeconds || body.duration || parseDurationSeconds(message, 30), category: body.category, style: body.style, size: body.size, dialogueLanguage: body.dialogueLanguage });
    return { type: 'pack', reply: `Your ${pack.durationSeconds}-second ${pack.category} pack is ready with ${pack.sceneCount} scene${pack.sceneCount === 1 ? '' : 's'}${pack.dialogueLanguageLabel && pack.dialogueLanguageLabel !== 'Off' ? ' with ' + pack.dialogueLanguageLabel + ' dialogue' : ''}.`, pack };
  }
  if (mode === 'image') {
    const r = brainReply('make image ' + message);
    return { type: 'image', reply: 'Your image is ready:', image_url: 'https://image.pollinations.ai/prompt/' + encodeURIComponent(message + ', full colour, detailed, no text, no watermark') + '?width=1024&height=1024&seed=' + Math.floor(Math.random()*999999), imagePrompt: `Full-colour ${cleanText(body.style, '3D Cartoon')} image, ${cleanText(body.size, '16:9')}, deep focus, main subject large and fully visible: ${message}. Bright cheerful lighting, clean composition, no text, no watermark.` };
  }
  const r = brainReply(message, body.history);
  if (r.kind === 'titles') {
    return { type: 'titles', reply: r.reply, titles: makeTitles(r.topic), hashtags: ['#HugoAI', '#KidsCartoon', '#Animation', '#FunnyCartoon', '#FamilyFun'] };
  }
  if (r.kind === 'connect') return { type: 'connect', target: r.target, reply: r.reply };
  if (r.kind === 'packages') return { type: 'packages', reply: r.reply };
  if (r.kind === 'image') {
    return { type: 'image', reply: 'Your image is ready:', image_url: 'https://image.pollinations.ai/prompt/' + encodeURIComponent(message + ', full colour, detailed, no text, no watermark') + '?width=1024&height=1024&seed=' + Math.floor(Math.random()*999999), imagePrompt: `Full-colour ${cleanText(body.style, '3D Cartoon')} image, ${cleanText(body.size, '16:9')}, deep focus, main subject large and fully visible: ${r.topic}. Bright cheerful lighting, clean composition, no text, no watermark.` };
  }
  if (r.kind === 'video') {
    const pack = buildPack({ idea: message, durationSeconds: body.durationSeconds || body.duration || parseDurationSeconds(message, 30), category: body.category, style: body.style, size: body.size, dialogueLanguage: body.dialogueLanguage });
    return { type: 'pack', reply: `Your ${pack.durationSeconds}-second ${pack.category} pack is ready with ${pack.sceneCount} scene${pack.sceneCount === 1 ? '' : 's'}${pack.dialogueLanguageLabel && pack.dialogueLanguageLabel !== 'Off' ? ' with ' + pack.dialogueLanguageLabel + ' dialogue' : ''}.`, pack };
  }
  // Priority local intents (capital cities, conversation) answer first,
  // before any model or lookup.
  if (r.priority) return { type: 'message', reply: r.reply, source: 'local' };
  // General chat: key model first (OpenAI/Groq/Gemini), then free
  // Pollinations model, then Wikipedia/DuckDuckGo, then the local brain.
  const instant = /^(hi|hello|hey|salam|assalam|namaste|kaise ho|kaisi ho|how are you|kya haal|thanks|thank you|shukriya|bye|allah hafiz|ok|okay|theek hai|acha|haan|yes|ji|bilkul|sorry|good morning|good night|subah bakhair|shab bakhair)[!.? ]*$/i.test(message) ||
    /\b(what time|current time|time kya|waqt kya|what date|aaj ki tareekh|aaj ka din|aaj kya din)\b/i.test(message) ||
    /^[\d\s+\-*/().=?x×÷]+$/.test(message);
  if (!instant) {
    const modelText = await modelReply(message, body.history);
    if (modelText) return { type: 'message', reply: modelText, source: 'model' };
    const freeText = await pollinationsReply(message, body.history);
    if (freeText) return { type: 'message', reply: freeText, source: 'pollinations' };
    if (r.generic && isFactual(message)) {
      const wiki = await wikiReply(message);
      if (wiki) return { type: 'message', reply: wiki, source: 'wikipedia' };
      const duck = await duckReply(message);
      if (duck) return { type: 'message', reply: duck, source: 'duckduckgo' };
    }
  }
  return { type: 'message', reply: r.reply, source: 'local' };
}

async function handleApi(req, res, pathname) {
  if (req.method === 'OPTIONS') return sendJson(res, 200, { ok: true });
  if (pathname === '/health' && req.method === 'GET') {
    return sendJson(res, 200, { ok: true, app: 'Hugo AI', status: 'running', modelConfigured: modelConfigured() });
  }
  if (pathname === '/api/chat' && req.method === 'POST') {
    const body = await readJson(req);
    return sendJson(res, 200, await chatResponse(body));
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
