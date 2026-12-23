'use strict';

const state = {
  mode: 'chat',
  category: 'cartoon3d',
  recent: JSON.parse(localStorage.getItem('hugo-ai-recent') || '[]'),
  library: JSON.parse(localStorage.getItem('hugo-ai-library') || '[]')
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
    <p>${pack.durationSeconds} seconds · ${escapeHtml(pack.category)} · ${escapeHtml(pack.style)} · ${escapeHtml(pack.size)} · ${pack.sceneCount} scene${pack.sceneCount === 1 ? '' : 's'}</p>
    ${scenes}
    <button class="copy-btn" data-copy-pack>Copy Full Pack</button>`;
}


function localReply(message) {
  const text = message.trim();
  const lower = text.toLowerCase();
  if (/^(hi|hello|hey|salam|assalam)/.test(lower)) return { reply: 'Hi! I am fine, how are you?' };
  if (lower.includes('title') || lower.includes('hashtag')) {
    return { type:'titles', reply:'Here are title options:', titles:[text+' | Hugo AI', 'Amazing '+text, text+' - Full Story', 'Watch '+text+' Now', text+' | Kids Adventure'], hashtags:['#HugoAI','#KidsCartoon','#Animation'] };
  }
  if (state.mode === 'image' || lower.includes('image prompt')) {
    return { type:'image-prompt', reply:'Image prompt ready:', imagePrompt:'Bright full-colour 3D cartoon scene, '+text+', hero character large and clear, deep focus, no background blur, no text, 16:9.' };
  }
  if (lower.includes('connect')) return { type:'connect', reply:'Choose a service to connect securely.' };
  if (lower.includes('package') || lower.includes('price')) return { reply:'Free Basic 500 tokens. Standard $9.10/660, Pro $32.86/3,000, Premier $182.29/18,000, Ultra+ $545.29/57,000.' };
  return { reply:'Idea noted: '+text+'. Choose Make Video for scenes, dialogue, music and video prompts, or Make Image for an image prompt.' };
}
function localPack(message) {
  const duration = Number($('#durationSelect').value) || 30;
  const count = Math.max(1, Math.round(duration/10));
  const scenes = Array.from({length:count}, (_,i)=>({
    scene:i+1, time:(i*10)+'-'+((i+1)*10)+'s',
    imagePrompt:'Bright full-colour 3D cartoon, '+message+', scene '+(i+1)+', hero large and clear, deep focus, no text, 16:9.',
    videoPrompt:'10-second animated clip: '+message+', clear action, smooth camera move, character faces camera for dialogue, lip-sync word by word.',
    dialogue:i===0?'Whoa! Did you see that?':'Come on, we can do it together!',
    voiceDirection:'Small high cheerful voice, clear and loud over music.',
    music:'Cheerful background music, strong and clear, quieter under dialogue.',
    camera:'Wide hero shot, character half frame height or more, everything sharp.'
  }));
  return { reply:'Your video pack is ready.', pack:{ title:message.slice(0,80), durationSeconds:duration, category:state.category, style:$('#styleSelect').value, size:$('#sizeSelect').value, sceneCount:count, scenes } };
}

async function sendPrompt(event) {
  event.preventDefault();
  const input = $('#promptInput');
  const message = input.value.trim();
  if (!message) return;
  input.value = '';
  addRecent(message);
  addMessage('user', escapeHtml(message));

  if (state.mode === 'connect') {
    showView('connect');
    addMessage('assistant', 'Choose a service to connect. Connection is completed securely with that service.');
    return;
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
        size: $('#sizeSelect').value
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
      state.library = [{ title: data.pack.title, kind: 'Video Pack' }, ...state.library].slice(0, 20);
      localStorage.setItem('hugo-ai-library', JSON.stringify(state.library));
      renderLibrary();
    } else if (data.type === 'titles') {
      waiting.innerHTML = `<p>${escapeHtml(data.reply)}</p><ol>${data.titles.map((title) => `<li>${escapeHtml(title)}</li>`).join('')}</ol><p>${data.hashtags.map(escapeHtml).join(' ')}</p>`;
    } else if (data.type === 'image-prompt') {
      waiting.innerHTML = `<p>${escapeHtml(data.reply)}</p><p>${escapeHtml(data.imagePrompt)}</p>`;
      state.library = [{ title: message.slice(0, 60), kind: 'Image Prompt' }, ...state.library].slice(0, 20);
      localStorage.setItem('hugo-ai-library', JSON.stringify(state.library));
      renderLibrary();
    } else if (data.type === 'connect') {
      waiting.textContent = data.reply;
      showView('connect');
    } else {
      waiting.textContent = data.reply || 'Done.';
    }
  } catch {
    const data = state.mode === 'video' || state.mode === 'animation' ? localPack(message) : localReply(message);
    if (data.pack) {
      waiting.innerHTML = `<p>${escapeHtml(data.reply)}</p>${packHtml(data.pack)}`;
      state.library = [{ title: data.pack.title, kind: 'Video Pack' }, ...state.library].slice(0, 20);
      localStorage.setItem('hugo-ai-library', JSON.stringify(state.library));
      renderLibrary();
    } else if (data.type === 'titles') {
      waiting.innerHTML = `<p>${escapeHtml(data.reply)}</p><ol>${data.titles.map((t)=>`<li>${escapeHtml(t)}</li>`).join('')}</ol><p>${data.hashtags.map(escapeHtml).join(' ')}</p>`;
    } else if (data.type === 'image-prompt') {
      waiting.innerHTML = `<p>${escapeHtml(data.reply)}</p><p>${escapeHtml(data.imagePrompt)}</p>`;
    } else if (data.type === 'connect') {
      waiting.textContent = data.reply; showView('connect');
    } else waiting.textContent = data.reply;
  }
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
  $('#micBtn').addEventListener('click', () => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      alert('Voice input is not available in this browser. Please type your idea.');
      return;
    }
    const recognition = new Recognition();
    recognition.lang = 'en-US';
    recognition.onresult = (event) => {
      $('#promptInput').value = event.results[0][0].transcript;
    };
    recognition.onerror = () => alert('Microphone permission is blocked. Allow microphone permission in Chrome site settings, then try again.');
    recognition.start();
  });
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
