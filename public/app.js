'use strict';

const state = {
  mode: 'chat',
  category: 'cartoon3d',
  recent: JSON.parse(localStorage.getItem('hugo-ai-recent') || '[]'),
  library: JSON.parse(localStorage.getItem('hugo-ai-library') || '[]'),
  voiceOn: localStorage.getItem('hugo-ai-voice-on') !== '0',
  voiceCall: false,
  recognition: null,
  listening: false
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

const packages = [
  { name: 'Free Basic', price: '$0', tokens: '500 tokens', note: 'On sign-up, once per device/network + 100 weekly' },
  { name: 'Standard', price: '$9.10', tokens: '660 tokens', note: 'Per month' },
  { name: 'Pro', price: '$32.86', tokens: '3,000 tokens', note: 'Per month' },
  { name: 'Premier', price: '$182.29', tokens: '18,000 tokens', note: 'Per month' },
  { name: 'Ultra+', price: '$545.29', tokens: '57,000 tokens', note: 'Per month' }
];

const connectors = [
  ['Google', 'Sign-in and account connection'],
  ['Gmail', 'Read and send email with permission'],
  ['Google Drive', 'Send files to Drive'],
  ['YouTube', 'Upload and manage video details'],
  ['ElevenLabs', 'Voiceover and voice features'],
  ['Claude', 'Chat model connection'],
  ['ChatGPT', 'Chat model connection'],
  ['Veo 3', 'Video generation'],
  ['Kling', 'Video generation'],
  ['fal.ai', 'Video rendering'],
  ['Blender', '3D bridge on your computer']
];

const ideas = [
  'Hugo and the Lost Baby Turtle',
  'Hugo and the Snow Holiday',
  'The Flying Umbrella Rescue',
  'A Funny 10-Second Snowball Surprise',
  'Hugo Builds a Rainbow Bridge',
  'The Singing Lighthouse'
];

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
}

function showView(name) {
  $$('.view').forEach((view) => view.classList.toggle('active', view.id === `view-${name}`));
  $$('#mainNav button').forEach((button) => button.classList.toggle('active', button.dataset.view === name));
  const labels = {
    chat: 'Chat', research: 'Research', feed: 'Feed', ideas: 'Ideas', goals: 'Goals',
    network: 'Hugo Network', library: 'Library', space: 'Create a Space', chrome: 'Add to Chrome',
    settings: 'Settings', connect: 'Connect', packages: 'Packages', owner: 'Owner Setup', support: 'Support'
  };
  $('#viewSubtitle').textContent = labels[name] || 'Hugo AI';
  $('#sidebar').classList.remove('open');
  $('#scrim').classList.remove('show');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function addRecent(text) {
  const clean = text.trim().slice(0, 64);
  if (!clean) return;
  state.recent = [clean, ...state.recent.filter((item) => item !== clean)].slice(0, 12);
  localStorage.setItem('hugo-ai-recent', JSON.stringify(state.recent));
  renderRecent();
}

function renderRecent() {
  const box = $('#recentChats');
  box.innerHTML = state.recent.length
    ? state.recent.map((item) => `<button title="${escapeHtml(item)}">${escapeHtml(item)}</button>`).join('')
    : '<button>No recent chats yet</button>';
  [...box.querySelectorAll('button')].forEach((button) => {
    button.addEventListener('click', () => {
      if (button.textContent !== 'No recent chats yet') {
        $('#promptInput').value = button.textContent;
        showView('chat');
        $('#promptInput').focus();
      }
    });
  });
}

function addMessage(role, html) {
  const div = document.createElement('div');
  div.className = `msg ${role}`;
  div.innerHTML = html;
  $('#messages').appendChild(div);
  div.scrollIntoView({ behavior: 'smooth', block: 'end' });
  return div;
}

function packHtml(pack) {
  const scenes = pack.scenes.map((scene) => `
    <div class="scene">
      <h4>Scene ${scene.scene} · ${escapeHtml(scene.time)}</h4>
      <p><strong>Image prompt:</strong> ${escapeHtml(scene.imagePrompt)}</p>
      <p><strong>Video prompt:</strong> ${escapeHtml(scene.videoPrompt)}</p>
      <p><strong>Dialogue:</strong> “${escapeHtml(scene.dialogue)}”</p>
      <p><strong>Voice:</strong> ${escapeHtml(scene.voiceDirection)}</p>
      <p><strong>Music:</strong> ${escapeHtml(scene.music)}</p>
      <p><strong>Camera:</strong> ${escapeHtml(scene.camera)}</p>
    </div>`).join('');
  return `<h3>${escapeHtml(pack.title)}</h3>
    <p>${pack.durationSeconds} seconds · ${escapeHtml(pack.category)} · ${escapeHtml(pack.style)} · ${escapeHtml(pack.size)} · ${pack.sceneCount} scene${pack.sceneCount === 1 ? '' : 's'}${pack.dialogueLanguageLabel ? ' · Dialogue: ' + escapeHtml(pack.dialogueLanguageLabel) : ''}</p>
    ${scenes}
    <button class="copy-btn" data-copy-pack>Copy Full Pack</button>`;
}


// ---- Hugo AI chat brain: intent-only, answers in the user's language ----
function detectChatLang(text) {
  if (/[\u0600-\u06FF]/.test(text)) return 'ur';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  if (/\b(kaise|kaisa|kaisi|kya|kyun|kyu|mera|meri|mujhe|aap|tum|batao|bataein|batayein|chahiye|shukriya|dhanyavad|kahani|banao|karo|nahi|haan|theek|accha|acha|kaun|kahan|kab|kitna|kitne|madad|dost|bhai|janab|suno|likho|samjhao|seekhna|paisa|kamana|zindagi|mohabbat|khana|pani|ghar|school|mazaak|latifa|waqt|aaj|kal|subah|raat|urdu|hindi)\b/i.test(text)) return 'roman';
  return 'en';
}
function L(lang, en, roman, hi, ur) {
  return lang === 'roman' ? roman : lang === 'hi' ? hi : lang === 'ur' ? ur : en;
}
function brainReply(rawMessage) {
  const message = String(rawMessage || '').trim().replace(/\s+/g, ' ');
  const lower = message.toLowerCase();
  const lang = detectChatLang(message);
  const msg = (reply) => ({ kind: 'message', reply });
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
  if (has(/\b(make|create|generate|draw|banao|banayein)\b.*\b(image|picture|photo|tasveer|drawing)\b/) ||
      has(/\b(image prompt|tasveer banao)\b/) || has(/(تصویر)\s*(بناؤ|بنا دو|چاہیے)/) || has(/(तस्वीर|इमेज)\s*(बनाओ|बना दो|चाहिए)/)) {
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
    return msg(L(lang, 'Hi! How are you?', 'Assalamualaikum! Aap kaise hain?', 'नमस्ते! आप कैसे हैं?', 'السلام علیکم! آپ کیسے ہیں؟'));
  }
  if (has(/\b(how are you|how do you feel|kaise ho|kaisi ho|kaise hain|kaisa hai|kya haal|kya hal|haal kaisa|tabiyat kaisi)\b/) ||
      has(/(आप कैसे हैं|तुम कैसे हो|कैसे हो|क्या हाल|आप कैसी हैं)/) || has(/(آپ کیسے ہیں|تم کیسے ہو|کیسے ہو|کیا حال|آپ کیسی ہیں)/)) {
    return msg(L(lang, 'I\u2019m doing well, thank you! How are you?',
      'Main bilkul theek hoon, shukriya! Aap kaise hain?',
      'मैं बिल्कुल ठीक हूँ, धन्यवाद! आप कैसे हैं?',
      'میں بالکل ٹھیک ہوں، شکریہ! آپ کیسے ہیں؟'));
  }
  if (has(/\b(good morning|subah bakhair|suprabhat)\b/) || has(/(صبح بخیر|सुप्रभात|शुभ प्रभात)/))
    return msg(L(lang, 'Good morning! I hope your day goes really well.', 'Subah bakhair! Allah kare aapka din bahut acha guzre.', 'सुप्रभात! आपका दिन बहुत अच्छा गुज़रे।', 'صبح بخیر! اللہ کرے آپ کا دن بہت اچھا گزرے۔'));
  if (has(/\b(good night|shab bakhair|shubh ratri)\b/) || has(/(شب بخیر|शुभ रात्रि)/))
    return msg(L(lang, 'Good night! Sleep well and take care.', 'Shab bakhair! Aaram se soyein, apna khayal rakhein.', 'शुभ रात्रि! आराम से सोएँ, अपना ख़याल रखें।', 'شب بخیر! آرام سے سوئیں، اپنا خیال رکھیں۔'));
  if (has(/\b(thank you|thanks|shukriya|dhanyavad|bahut shukriya)\b/) || has(/(شکریہ|धन्यवाद|शुक्रिया)/))
    return msg(L(lang, 'You\u2019re welcome!', 'Koi baat nahi, khushi hui madad karke!', 'कोई बात नहीं, मदद करके खुशी हुई!', 'کوئی بات نہیں، مدد کر کے خوشی ہوئی!'));
  if (has(/\b(bye|goodbye|allah hafiz|khuda hafiz|phir milenge|alvida)\b/) || has(/(اللہ حافظ|خدا حافظ|अलविदा|फिर मिलेंगे)/))
    return msg(L(lang, 'Goodbye! Take care, see you soon.', 'Allah Hafiz! Apna khayal rakhein, phir milenge.', 'अलविदा! अपना ख़याल रखें, फिर मिलेंगे।', 'اللہ حافظ! اپنا خیال رکھیں، پھر ملیں گے۔'));
  if (has(/^(ok|okay|theek hai|acha|accha|haan|han|yes|ji|bilkul)[!. ]*$/i) || has(/^(ٹھیک ہے|اچھا|ہاں|جی|ठीक है|अच्छा|हाँ|जी)[!۔. ]*$/))
    return msg(L(lang, 'Great. What would you like to talk about?', 'Bohat khoob. Aap kis bare mein baat karna chahenge?', 'बहुत बढ़िया। आप किस बारे में बात करना चाहेंगे?', 'بہت خوب۔ آپ کس بارے میں بات کرنا چاہیں گے؟'));
  if (has(/\b(sorry|maaf karna|maafi)\b/) || has(/(معاف|माफ़|माफी)/))
    return msg(L(lang, 'No problem at all, don\u2019t worry about it.', 'Koi masla nahi, bilkul fikar na karein.', 'कोई समस्या नहीं, बिल्कुल चिंता न करें।', 'کوئی مسئلہ نہیں، بالکل فکر نہ کریں۔'));

  // --- Identity & capability ---
  if (has(/\b(who are you|your name|tum kaun|aap kaun|tumhara naam|aapka naam|apna naam)\b/) || has(/(तुम कौन|आप कौन|तुम्हारा नाम|आपका नाम)/) || has(/(تم کون|آپ کون|تمہارا نام|آپ کا نام)/))
    return msg(L(lang, 'I\u2019m Hugo AI, your AI assistant. I can chat with you, answer questions, and help with ideas, writing, learning and creative work.',
      'Main Hugo AI hoon, aapka AI assistant. Main aap se baat kar sakta hoon, sawalon ke jawab de sakta hoon, aur ideas, likhai, seekhne aur creative kaam mein madad kar sakta hoon.',
      'मैं Hugo AI हूँ, आपका AI असिस्टेंट। मैं आपसे बात कर सकता हूँ, सवालों के जवाब दे सकता हूँ और आइडिया, लेखन, सीखने व रचनात्मक काम में मदद कर सकता हूँ।',
      'میں Hugo AI ہوں، آپ کا AI اسسٹنٹ۔ میں آپ سے بات کر سکتا ہوں، سوالوں کے جواب دے سکتا ہوں اور آئیڈیاز، لکھائی، سیکھنے اور تخلیقی کام میں مدد کر سکتا ہوں۔'));
  if (has(/\b(what can you do|tum kya kar sakte|aap kya kar sakte|kya kar sakte ho|madad kar sakte)\b/) || has(/(तुम क्या कर सकते|आप क्या कर सकते|क्या कर सकते हो)/) || has(/(تم کیا کر سکتے|آپ کیا کر سکتے|کیا کر سکتے ہو)/))
    return msg(L(lang, 'I can answer questions, explain things simply, help with studies and writing, give ideas and advice, tell stories and jokes, do maths, and translate between languages. Just ask me anything.',
      'Main sawalon ke jawab de sakta hoon, cheezon ko aasan alfaaz mein samjha sakta hoon, parhai aur likhai mein madad kar sakta hoon, ideas aur mashwara de sakta hoon, kahani aur latifa suna sakta hoon, hisaab kar sakta hoon aur tarjuma bhi kar sakta hoon. Bas jo poochna hai poochein.',
      'मैं सवालों के जवाब दे सकता हूँ, बातों को आसान शब्दों में समझा सकता हूँ, पढ़ाई और लेखन में मदद कर सकता हूँ, आइडिया और सलाह दे सकता हूँ, कहानी और चुटकुला सुना सकता हूँ, हिसाब कर सकता हूँ और अनुवाद भी कर सकता हूँ। बस जो पूछना है पूछिए।',
      'میں سوالوں کے جواب دے سکتا ہوں، باتوں کو آسان الفاظ میں سمجھا سکتا ہوں، پڑھائی اور لکھائی میں مدد کر سکتا ہوں، آئیڈیاز اور مشورہ دے سکتا ہوں، کہانی اور لطیفہ سنا سکتا ہوں، حساب کر سکتا ہوں اور ترجمہ بھی کر سکتا ہوں۔ بس جو پوچھنا ہے پوچھیں۔'));
  const nameMatch = message.match(/\b(?:my name is|mera naam|mera name)\s+([A-Za-z\u0600-\u06FF\u0900-\u097F ]{2,30})/i) || message.match(/(?:मेरा नाम|میرا نام)\s+([A-Za-z\u0600-\u06FF\u0900-\u097F ]{2,30})/);
  if (nameMatch) {
    const name = nameMatch[1].trim().replace(/[.!]+$/, '');
    return msg(L(lang, `Nice to meet you, ${name}!`, `Aap se mil kar khushi hui, ${name}!`, `आपसे मिलकर खुशी हुई, ${name}!`, `آپ سے مل کر خوشی ہوئی، ${name}!`));
  }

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
  if (has(/\b(what time|current time|time kya|waqt kya|samay kya)\b/) || has(/(क्या समय|कितने बजे|کیا وقت|کتنے بجے)/)) {
    const t = new Date().toLocaleTimeString(lang === 'ur' ? 'ur-PK' : lang === 'hi' ? 'hi-IN' : 'en-US', { hour: 'numeric', minute: '2-digit' });
    return msg(L(lang, `It\u2019s ${t} right now.`, `Abhi waqt hai ${t}.`, `अभी समय है ${t}।`, `ابھی وقت ہے ${t}۔`));
  }
  if (has(/\b(what date|today'?s date|aaj ki tareekh|aaj kya din|which day)\b/) || has(/(आज की तारीख|आज क्या दिन|آج کی تاریخ|آج کیا دن)/)) {
    const d = new Date().toLocaleDateString(lang === 'ur' ? 'ur-PK' : lang === 'hi' ? 'hi-IN' : 'en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    return msg(L(lang, `Today is ${d}.`, `Aaj ${d} hai.`, `आज ${d} है।`, `آج ${d} ہے۔`));
  }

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
    [/\bcapital of pakistan\b|pakistan ka darul|پاکستان کا دارالحکومت|पाकिस्तान की राजधानी/, 'Islamabad is the capital of Pakistan.', 'Pakistan ka darul-hukumat Islamabad hai.', 'पाकिस्तान की राजधानी इस्लामाबाद है।', 'پاکستان کا دارالحکومت اسلام آباد ہے۔'],
    [/\bcapital of india\b|india ki rajdhani|بھارت کا دارالحکومت|भारत की राजधानी/, 'New Delhi is the capital of India.', 'India ki rajdhani New Delhi hai.', 'भारत की राजधानी नई दिल्ली है।', 'بھارت کا دارالحکومت نئی دہلی ہے۔'],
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
  if (has(/\b(earn|earning|paisa kama|paise kama|business|rozgar|nokri|naukri|job)\b/) || has(/(पैसा कमा|नौकरी|کاروبار|پیسے کما|نوکری)/)) {
    return msg(L(lang,
      'The honest way to start earning is: pick one skill people pay for (video editing, design, writing, or teaching), practice it daily for a month, make 3 sample works, then offer it to people you know and on freelancing sites. Small consistent work beats waiting for one big chance. Tell me which skill you like and I\u2019ll make a step-by-step plan.',
      'Kamanay ka sahi tareeqa ye hai: ek aisi skill chunein jis ki log qeemat dete hain (video editing, design, likhai, ya parhana), ek mahina roz practice karein, 3 sample kaam banayein, phir jaan pehchan walon aur freelancing sites par offer karein. Chhota lekin musalsal kaam ek bade mauqay ke intezaar se behtar hai. Bataein konsi skill pasand hai, main step-by-step plan bana dunga.',
      'कमाने का सही तरीका यह है: एक ऐसी स्किल चुनें जिसकी लोग कीमत देते हैं (वीडियो एडिटिंग, डिज़ाइन, लेखन या पढ़ाना), एक महीना रोज़ अभ्यास करें, 3 नमूना काम बनाएँ, फिर जान-पहचान वालों और फ्रीलांसिंग साइटों पर पेश करें। छोटा लेकिन लगातार काम एक बड़े मौके के इंतज़ार से बेहतर है। बताएँ कौन-सी स्किल पसंद है, मैं चरण-दर-चरण योजना बना दूँगा।',
      'کمانے کا صحیح طریقہ یہ ہے: ایک ایسی اسکل منتخب کریں جس کی لوگ قیمت دیتے ہیں (ویڈیو ایڈیٹنگ، ڈیزائن، لکھائی یا پڑھانا)، ایک مہینہ روز مشق کریں، 3 نمونہ کام بنائیں، پھر جان پہچان والوں اور فری لانسنگ سائٹس پر پیش کریں۔ چھوٹا لیکن مسلسل کام ایک بڑے موقع کے انتظار سے بہتر ہے۔ بتائیں کون سی اسکل پسند ہے، میں مرحلہ وار منصوبہ بنا دوں گا۔'));
  }
  if (has(/\b(study|parhai|padhai|exam|imtihan|seekhna|learn english|english seekh)\b/) || has(/(पढ़ाई|परीक्षा|सीखना|پڑھائی|امتحان|سیکھنا)/)) {
    return msg(L(lang,
      'A simple study method that works: study 25 minutes, rest 5 minutes, and after each session write what you remember without looking. Revise the same topic after 1 day, then after 3 days. Tell me the subject and I\u2019ll explain it step by step.',
      'Parhai ka aasan aur kaamyaab tareeqa: 25 minute parhein, 5 minute aaram karein, aur har session ke baad bina dekhe jo yaad hai woh likhein. Wahi topic 1 din baad, phir 3 din baad dohraein. Subject bataein, main step-by-step samjha dunga.',
      'पढ़ाई का आसान और कामयाब तरीका: 25 मिनट पढ़ें, 5 मिनट आराम करें, और हर सत्र के बाद बिना देखे जो याद है वह लिखें। वही विषय 1 दिन बाद, फिर 3 दिन बाद दोहराएँ। विषय बताएँ, मैं चरण-दर-चरण समझा दूँगा।',
      'پڑھائی کا آسان اور کامیاب طریقہ: 25 منٹ پڑھیں، 5 منٹ آرام کریں، اور ہر سیشن کے بعد بنا دیکھے جو یاد ہے وہ لکھیں۔ وہی موضوع 1 دن بعد، پھر 3 دن بعد دہرائیں۔ مضمون بتائیں، میں مرحلہ وار سمجھا دوں گا۔'));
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

  // --- Fallback: honest, specific, no filler offers ---
  if (has(/\b(why|kyun|kyu|kaise|how|kya|what|kab|when|kahan|where|kaun|who)\b/) || has(/(क्यों|कैसे|क्या|कब|कहाँ|कौन|کیوں|کیسے|کیا|کب|کہاں|کون)/) || message.includes('?') || message.includes('؟')) {
    return msg(L(lang,
      'Good question. To answer it properly, tell me a little more — for example the topic or an example — and I\u2019ll explain it step by step in simple words.',
      'Acha sawal hai. Sahi jawab ke liye thoda aur bataein — masalan topic ya koi misaal — phir main aasan alfaaz mein step-by-step samjha dunga.',
      'अच्छा सवाल है। सही जवाब के लिए थोड़ा और बताएँ — उदाहरण के लिए विषय या कोई मिसाल — फिर मैं आसान शब्दों में चरण-दर-चरण समझा दूँगा।',
      'اچھا سوال ہے۔ صحیح جواب کے لیے تھوڑا اور بتائیں — مثلاً موضوع یا کوئی مثال — پھر میں آسان الفاظ میں مرحلہ وار سمجھا دوں گا۔'));
  }
  return msg(L(lang,
    'I understand. Tell me a little more about what you need, and I\u2019ll help with exactly that.',
    'Samajh gaya. Thoda aur bataein ke aap ko kya chahiye, main bilkul usi mein madad karunga.',
    'समझ गया। थोड़ा और बताएँ कि आपको क्या चाहिए, मैं बिल्कुल उसी में मदद करूँगा।',
    'سمجھ گیا۔ تھوڑا اور بتائیں کہ آپ کو کیا چاہیے، میں بالکل اسی میں مدد کروں گا۔'));
}
// ---- end chat brain ----

function localReply(message) {
  const r = brainReply(message);
  if (r.kind === 'titles') {
    const t = r.topic;
    return { type: 'titles', reply: r.reply, titles: [t + '!', 'The Amazing ' + t, t + ' - A Fun New Adventure', 'What Happens in ' + t + '?', t + ' | Hugo AI'], hashtags: ['#HugoAI', '#KidsCartoon', '#Animation', '#FunnyCartoon', '#FamilyFun'] };
  }
  if (r.kind === 'connect') return { type: 'connect', reply: r.reply };
  if (r.kind === 'packages') return { reply: r.reply };
  if (r.kind === 'image') return { type: 'image-prompt', reply: r.reply, imagePrompt: 'Bright full-colour 3D cartoon scene, ' + r.topic + ', hero character large and clear, deep focus, no background blur, no text, 16:9.' };
  if (r.kind === 'video') return localPack(message);
  return { reply: r.reply };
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

function selectedDialogueLanguage(message) {
  const detected = detectDialogueLanguage(message);
  const sel = $('#dialogueLangSelect');
  if (detected && sel) sel.value = detected;
  return detected || (sel ? sel.value : 'en') || 'en';
}
function localPack(message) {
  const duration = Number($('#durationSelect').value) || 30;
  const count = Math.max(1, Math.round(duration/10));
  const dialogueLanguage = selectedDialogueLanguage(message);
  const dialogueInfo = DIALOGUE_LANGUAGES[dialogueLanguage] || null;
  const dialogueLabel = dialogueInfo ? dialogueInfo.label : 'Off';
  const scenes = Array.from({length:count}, (_,i)=>{
    const dialogue = dialogueInfo ? dialogueInfo.lines[i % dialogueInfo.lines.length] : null;
    return {
    scene:i+1, time:(i*10)+'-'+((i+1)*10)+'s',
    imagePrompt:'Bright full-colour 3D cartoon, '+message+', scene '+(i+1)+', hero large and clear, deep focus, no text, 16:9.',
    videoPrompt:'10-second animated clip: '+message+', clear action, smooth camera move, '+(dialogue ? 'character faces camera for the '+dialogueLabel+' dialogue \u201C'+dialogue+'\u201D, lip-sync word by word.' : 'no dialogue.'),
    dialogue,
    voiceDirection:dialogue ? 'Small high cheerful '+dialogueLabel+' voice; dialogue spoken in '+dialogueLabel+'; clear and loud over music.' : 'No dialogue in this scene; natural ambience and background music only.',
    music:'Cheerful background music, strong and clear, quieter under dialogue.',
    camera:'Wide hero shot, character half frame height or more, everything sharp.'
    };
  });
  return { reply:'Your video pack is ready'+(dialogueInfo ? ' with '+dialogueLabel+' dialogue.' : '.'), pack:{ title:message.slice(0,80), durationSeconds:duration, dialogueLanguage, dialogueLanguageLabel:dialogueLabel, category:state.category, style:$('#styleSelect').value, size:$('#sizeSelect').value, sceneCount:count, scenes } };
}


/* ---------- Voice system: mic input, spoken replies, voice call ---------- */
function setVoiceStatus(text, kind) {
  const el = $('#voiceStatus');
  if (!el) return;
  el.textContent = text;
  el.className = 'voice-status' + (kind ? ' ' + kind : '');
}
function recognitionLang() {
  const sel = $('#voiceLangSelect');
  const v = sel ? sel.value : 'auto';
  return v === 'auto' ? 'ur-PK' : v; // Auto: Urdu first for this audience, Hindi/English selectable
}
function detectSpeechLang(text) {
  const t = String(text || '');
  if (/[\u0600-\u06FF]/.test(t)) return 'ur-PK';       // Urdu script
  if (/[\u0900-\u097F]/.test(t)) return 'hi-IN';       // Hindi script
  if (/\b(main|aap|kaise|theek|shukriya|mera|meri|mujhe|karo|banao|chahiye|nahi|hai|hoon|kya|kyun|batao|samajh|gaya|video banao|kahani)\b/i.test(t)) return 'hi-IN'; // Roman Urdu/Hindi reads best with Hindi voice
  return 'en-US';
}
function pickVoice(lang) {
  try {
    const voices = window.speechSynthesis.getVoices() || [];
    return voices.find((v) => v.lang && v.lang.toLowerCase() === lang.toLowerCase())
      || voices.find((v) => v.lang && v.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()))
      || null;
  } catch { return null; }
}
function speakText(text) {
  return new Promise((resolve) => {
    const clean = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 1200);
    if (!clean || !('speechSynthesis' in window)) return resolve();
    window.speechSynthesis.cancel();
    const lang = detectSpeechLang(clean);
    const chunks = clean.match(/[^.!?।]+[.!?।]*/g) || [clean];
    let i = 0;
    setVoiceStatus(state.voiceCall ? 'Hugo AI is speaking… then I will listen again.' : 'Hugo AI is speaking…', 'speaking');
    const next = () => {
      if (i >= chunks.length) {
        if (!state.voiceCall) setVoiceStatus('Voice ready. Tap the mic to speak, or start a Voice Call.');
        return resolve();
      }
      const u = new SpeechSynthesisUtterance(chunks[i++].trim());
      u.lang = lang;
      const v = pickVoice(lang);
      if (v) u.voice = v;
      u.rate = 1;
      u.onend = next;
      u.onerror = next;
      window.speechSynthesis.speak(u);
    };
    next();
  });
}
const MIC_DENIED = 'Microphone permission is blocked. In Chrome, tap the lock / tune icon in the address bar, open Site settings, set Microphone to Allow, then reload this page and tap the mic again. You can also keep typing.';
function listenOnce() {
  return new Promise((resolve) => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      setVoiceStatus('Voice input is not available in this browser. Please use Chrome, or type your message.', 'error');
      return resolve('');
    }
    if (state.listening) return resolve('');
    const start = (lang, retried) => {
      const rec = new Recognition();
      state.recognition = rec;
      state.listening = true;
      rec.lang = lang;
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;
      let finalText = '';
      let settled = false;
      const done = (text) => {
        if (settled) return;
        settled = true;
        state.listening = false;
        state.recognition = null;
        const mic = $('#micBtn'); if (mic) mic.classList.remove('listening');
        resolve(text || '');
      };
      const mic = $('#micBtn'); if (mic) mic.classList.add('listening');
      setVoiceStatus('Listening… speak now.', 'listening');
      rec.onresult = (event) => {
        let interim = '';
        for (const r of event.results) {
          if (r.isFinal) finalText += r[0].transcript;
          else interim += r[0].transcript;
        }
        $('#promptInput').value = (finalText + interim).trim();
      };
      rec.onerror = (event) => {
        const err = event && event.error;
        if (err === 'language-not-supported' && !retried) {
          state.listening = false;
          return start('en-US', true);
        }
        if (err === 'not-allowed' || err === 'service-not-allowed') {
          setVoiceStatus(MIC_DENIED, 'error');
          addMessage('assistant', escapeHtml(MIC_DENIED));
          stopVoiceCall(false);
        } else if (err === 'no-speech') {
          setVoiceStatus(state.voiceCall ? 'I did not hear anything. Listening again…' : 'I did not hear anything. Tap the mic and try again.', state.voiceCall ? 'listening' : '');
        } else if (err !== 'aborted') {
          setVoiceStatus('Voice input stopped (' + (err || 'error') + '). Tap the mic to try again, or type your message.', 'error');
        }
        done(finalText.trim());
      };
      rec.onend = () => done(finalText.trim());
      try { rec.start(); } catch { done(''); }
    };
    start(recognitionLang(), false);
  });
}
async function micTap() {
  if (state.listening) { try { state.recognition && state.recognition.abort(); } catch {} return; }
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  const text = await listenOnce();
  if (text) {
    $('#promptInput').value = text;
    await sendMessage(text);
  }
}
function updateVoiceButtons() {
  const t = $('#voiceToggleBtn');
  if (t) { t.textContent = state.voiceOn ? '🔊 Voice On' : '🔇 Voice Off'; t.setAttribute('aria-pressed', String(state.voiceOn)); }
  const c = $('#voiceCallBtn');
  if (c) { c.textContent = state.voiceCall ? '📞 In Voice Call…' : '📞 Voice Call'; c.classList.toggle('active', state.voiceCall); }
  const stop = $('#voiceStopBtn');
  if (stop) stop.hidden = !state.voiceCall;
}
function stopVoiceCall(announce = true) {
  const was = state.voiceCall;
  state.voiceCall = false;
  try { state.recognition && state.recognition.abort(); } catch {}
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  updateVoiceButtons();
  if (was && announce) setVoiceStatus('Voice call ended. Tap Voice Call to start again, or type your message.');
}
async function startVoiceCall() {
  if (state.voiceCall) return;
  state.voiceOn = true;
  localStorage.setItem('hugo-ai-voice-on', '1');
  state.voiceCall = true;
  updateVoiceButtons();
  showView('chat');
  setVoiceStatus('Voice call started. Listening… speak now.', 'listening');
  let silentRounds = 0;
  while (state.voiceCall) {
    const text = await listenOnce();
    if (!state.voiceCall) break;
    if (!text) {
      silentRounds += 1;
      if (silentRounds >= 4) { setVoiceStatus('Voice call paused because nothing was heard. Tap Voice Call to start again.', 'error'); stopVoiceCall(false); break; }
      continue;
    }
    silentRounds = 0;
    if (/^(stop|band karo|call band|bye|goodbye|allah hafiz|khuda hafiz)[!. ]*$/i.test(text.trim())) {
      addMessage('user', escapeHtml(text));
      await speakText('Theek hai, call band kar raha hoon. Allah Hafiz!');
      stopVoiceCall(false);
      setVoiceStatus('Voice call ended. Tap Voice Call to start again.');
      break;
    }
    $('#promptInput').value = text;
    await sendMessage(text); // speaks the reply, then loop listens again
  }
  updateVoiceButtons();
}

async function sendPrompt(event) {
  event.preventDefault();
  const message = $('#promptInput').value.trim();
  if (!message) return;
  await sendMessage(message);
}

async function sendMessage(rawMessage) {
  const input = $('#promptInput');
  const message = String(rawMessage || '').trim();
  if (!message) return '';
  input.value = '';
  let spokenReply = '';
  addRecent(message);
  addMessage('user', escapeHtml(message));

  if (state.mode === 'connect') {
    showView('connect');
    addMessage('assistant', 'Choose a service to connect. Connection is completed securely with that service.');
    spokenReply = 'Choose a service to connect.';
    if (state.voiceOn || state.voiceCall) await speakText(spokenReply);
    return spokenReply;
  }

  const waiting = addMessage('assistant', 'Hugo AI is working…');
  try {
    const endpoint = state.mode === 'video' || state.mode === 'animation' ? '/api/pack' : '/api/chat';
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message,
        idea: message,
        mode: state.mode,
        category: state.category,
        durationSeconds: Number($('#durationSelect').value),
        style: $('#styleSelect').value,
        size: $('#sizeSelect').value,
        dialogueLanguage: selectedDialogueLanguage(message)
      })
    });
    if (!response.ok) throw new Error('Request failed');
    const data = await response.json();

    if (data.pack) {
      waiting.innerHTML = `<p>${escapeHtml(data.reply || 'Your video pack is ready.')}</p>${packHtml(data.pack)}`;
      const copyButton = waiting.querySelector('[data-copy-pack]');
      copyButton.addEventListener('click', async () => {
        await navigator.clipboard.writeText(JSON.stringify(data.pack, null, 2));
        copyButton.textContent = 'Copied';
      });
      spokenReply = data.reply || 'Your video pack is ready.';
      state.library = [{ title: data.pack.title, kind: 'Video Pack' }, ...state.library].slice(0, 20);
      localStorage.setItem('hugo-ai-library', JSON.stringify(state.library));
      renderLibrary();
    } else if (data.type === 'titles') {
      waiting.innerHTML = `<p>${escapeHtml(data.reply)}</p><ol>${data.titles.map((title) => `<li>${escapeHtml(title)}</li>`).join('')}</ol><p>${data.hashtags.map(escapeHtml).join(' ')}</p>`;
      spokenReply = (data.reply || 'Here are title options.') + ' ' + data.titles.join('. ');
    } else if (data.type === 'image-prompt') {
      waiting.innerHTML = `<p>${escapeHtml(data.reply)}</p><p>${escapeHtml(data.imagePrompt)}</p>`;
      spokenReply = data.reply || 'Your image prompt is ready.';
      state.library = [{ title: message.slice(0, 60), kind: 'Image Prompt' }, ...state.library].slice(0, 20);
      localStorage.setItem('hugo-ai-library', JSON.stringify(state.library));
      renderLibrary();
    } else if (data.type === 'connect') {
      waiting.textContent = data.reply;
      spokenReply = data.reply || '';
      showView('connect');
    } else {
      waiting.textContent = data.reply || 'Done.';
      spokenReply = data.reply || 'Done.';
    }
  } catch {
    const data = state.mode === 'video' || state.mode === 'animation' ? localPack(message) : localReply(message);
    if (data.pack) {
      waiting.innerHTML = `<p>${escapeHtml(data.reply)}</p>${packHtml(data.pack)}`;
      spokenReply = data.reply || 'Your video pack is ready.';
      state.library = [{ title: data.pack.title, kind: 'Video Pack' }, ...state.library].slice(0, 20);
      localStorage.setItem('hugo-ai-library', JSON.stringify(state.library));
      renderLibrary();
    } else if (data.type === 'titles') {
      waiting.innerHTML = `<p>${escapeHtml(data.reply)}</p><ol>${data.titles.map((t)=>`<li>${escapeHtml(t)}</li>`).join('')}</ol><p>${data.hashtags.map(escapeHtml).join(' ')}</p>`;
      spokenReply = (data.reply || 'Here are title options.') + ' ' + data.titles.join('. ');
    } else if (data.type === 'image-prompt') {
      waiting.innerHTML = `<p>${escapeHtml(data.reply)}</p><p>${escapeHtml(data.imagePrompt)}</p>`;
      spokenReply = data.reply || 'Your image prompt is ready.';
    } else if (data.type === 'connect') {
      waiting.textContent = data.reply; spokenReply = data.reply || ''; showView('connect');
    } else { waiting.textContent = data.reply; spokenReply = data.reply || ''; }
  }
  if ((state.voiceOn || state.voiceCall) && spokenReply) await speakText(spokenReply);
  return spokenReply;
}

function renderPackages() {
  $('#packagesGrid').innerHTML = packages.map((item) => `
    <article class="card package">
      <h3>${item.name}</h3>
      <div class="price">${item.price}</div>
      <div class="tokens">${item.tokens}</div>
      <p class="muted">${item.note}</p>
      <button class="primary-btn" data-buy="${item.name}">Buy Now</button>
    </article>`).join('');
  $$('#packagesGrid [data-buy]').forEach((button) => {
    button.addEventListener('click', () => {
      addMessage('assistant', `${button.dataset.buy} selected. Manual payment is ON with Easypaisa, Meezan Bank and HBL. Send the payment screenshot in Support for approval. International Card is gateway pending.`);
      showView('chat');
    });
  });
}

function renderConnectors() {
  $('#connectGrid').innerHTML = connectors.map(([name, note]) => `
    <article class="card">
      <h3>${name}</h3>
      <p>${note}</p>
      <p class="connect-status pending">Not connected</p>
      <button class="primary-btn" data-connect="${name}">Connect ${name}</button>
    </article>`).join('');
  $$('#connectGrid [data-connect]').forEach((button) => {
    button.addEventListener('click', () => {
      alert(`${button.dataset.connect} connection is completed securely in Owner Setup or with that service. No key is entered in chat.`);
    });
  });
}

function renderIdeas() {
  $('#ideaGrid').innerHTML = ideas.map((idea) => `
    <article class="card"><h3>${idea}</h3><p>Turn this idea into scenes, dialogue, music and video prompts.</p>
    <button class="primary-btn" data-idea="${escapeHtml(idea)}">Make Video</button></article>`).join('');
  $$('#ideaGrid [data-idea]').forEach((button) => {
    button.addEventListener('click', () => {
      setMode('video');
      $('#promptInput').value = button.dataset.idea;
      showView('chat');
      $('#promptInput').focus();
    });
  });
}

function renderLibrary() {
  const grid = $('#libraryGrid');
  if (!state.library.length) return;
  grid.innerHTML = state.library.map((item) => `
    <article class="card"><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.kind)}</p></article>`).join('');
}

function setMode(mode) {
  state.mode = mode;
  $$('#modeRow button').forEach((button) => button.classList.toggle('active', button.dataset.mode === mode));
  const placeholders = {
    chat: 'Write your idea...',
    video: 'Write your video idea...',
    image: 'Describe your image...',
    animation: 'Describe your animation...',
    connect: 'Which service do you want to connect?'
  };
  $('#promptInput').placeholder = placeholders[mode] || placeholders.chat;
  if (mode === 'connect') showView('connect');
}

function newChat(label) {
  $('#messages').innerHTML = '';
  showView('chat');
  addMessage('assistant', label === 'side' ? 'Side chat started. Write your idea.' : 'New main chat started. Write your idea.');
  $('#promptInput').focus();
}

function init() {
  renderRecent();
  renderPackages();
  renderConnectors();
  renderIdeas();
  renderLibrary();

  $$('#mainNav button').forEach((button) => button.addEventListener('click', () => showView(button.dataset.view)));
  $$('[data-open-view]').forEach((button) => button.addEventListener('click', () => showView(button.dataset.openView)));
  $$('#modeRow button').forEach((button) => button.addEventListener('click', () => setMode(button.dataset.mode)));
  $$('#categoryRow button').forEach((button) => button.addEventListener('click', () => {
    state.category = button.dataset.category;
    $$('#categoryRow button').forEach((item) => item.classList.toggle('active', item === button));
  }));

  $('#composer').addEventListener('submit', sendPrompt);
  $('#promptInput').addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      $('#composer').requestSubmit();
    }
  });

  $('#openSidebar').addEventListener('click', () => {
    $('#sidebar').classList.add('open');
    $('#scrim').classList.add('show');
  });
  $('#closeSidebar').addEventListener('click', () => showView('chat'));
  $('#scrim').addEventListener('click', () => {
    $('#sidebar').classList.remove('open');
    $('#scrim').classList.remove('show');
  });
  $('#newMainChatBtn').addEventListener('click', () => newChat('main'));
  $('#sideChatBtn').addEventListener('click', () => newChat('side'));
  $('#searchBtn').addEventListener('click', () => {
    const query = prompt('Search recent chats');
    if (!query) return;
    const found = state.recent.find((item) => item.toLowerCase().includes(query.toLowerCase()));
    alert(found ? `Found: ${found}` : 'No matching recent chat found.');
  });
  $('#inviteBtn').addEventListener('click', async () => {
    const text = `Try Hugo AI: ${window.location.href}`;
    try {
      await navigator.clipboard.writeText(text);
      alert('Invite message copied.');
    } catch {
      prompt('Copy this invite message:', text);
    }
  });
  $('#micBtn').addEventListener('click', micTap);
  $('#voiceToggleBtn').addEventListener('click', () => {
    state.voiceOn = !state.voiceOn;
    localStorage.setItem('hugo-ai-voice-on', state.voiceOn ? '1' : '0');
    if (!state.voiceOn && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    updateVoiceButtons();
    setVoiceStatus(state.voiceOn ? 'Voice reply is ON. Hugo AI will speak its replies.' : 'Voice reply is OFF. Replies will stay in text.');
  });
  $('#voiceCallBtn').addEventListener('click', startVoiceCall);
  $('#voiceStopBtn').addEventListener('click', () => stopVoiceCall(true));
  const savedVoiceLang = localStorage.getItem('hugo-ai-voice-lang');
  if (savedVoiceLang) $('#voiceLangSelect').value = savedVoiceLang;
  $('#voiceLangSelect').addEventListener('change', (e) => localStorage.setItem('hugo-ai-voice-lang', e.target.value));
  if ('speechSynthesis' in window) window.speechSynthesis.getVoices();
  updateVoiceButtons();
  $('#createSpaceBtn').addEventListener('click', () => {
    const name = $('#spaceName').value.trim() || 'My Hugo Space';
    $('#spaceResult').innerHTML = `<p><strong>${escapeHtml(name)}</strong> is ready in this preview.</p>`;
  });
  $('#networkPostBtn').addEventListener('click', () => {
    const text = prompt('Write your Hugo Network post');
    if (text) $('#networkPosts').innerHTML = `<article class="card"><p>${escapeHtml(text)}</p></article>` + $('#networkPosts').innerHTML;
  });
  $('#supportForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const tickets = JSON.parse(localStorage.getItem('hugo-ai-support') || '[]');
    tickets.push({
      category: $('#supportCategory').value,
      transactionId: $('#supportTxn').value.trim(),
      message: $('#supportMessage').value.trim(),
      createdAt: new Date().toISOString()
    });
    localStorage.setItem('hugo-ai-support', JSON.stringify(tickets));
    $('#supportResult').textContent = 'Ticket saved in this preview. In the live website it goes to the owner Support Inbox.';
    event.target.reset();
  });
}

document.addEventListener('DOMContentLoaded', init);
