// app.js — runs in the browser on Saloni's phone.

const chatLog = document.getElementById('chatLog');
const orbBtn = document.getElementById('orbBtn');
const orbHint = document.getElementById('orbHint');
const textForm = document.getElementById('textForm');
const textInput = document.getElementById('textInput');
const player = document.getElementById('player');
const logoutBtn = document.getElementById('logoutBtn');

let mediaRecorder = null;
let audioChunks = [];
let isRecording = false;
let busy = false; // true while waiting on a reply, to prevent overlapping requests

function scrollToBottom() {
  chatLog.scrollTop = chatLog.scrollHeight;
}

function addBubble(role, text) {
  const div = document.createElement('div');
  div.className = `bubble ${role}`;
  div.textContent = text;
  chatLog.appendChild(div);
  scrollToBottom();
  return div;
}

function addThinkingBubble() {
  const div = document.createElement('div');
  div.className = 'bubble thinking';
  div.textContent = 'typing…';
  chatLog.appendChild(div);
  scrollToBottom();
  return div;
}

async function loadHistory() {
  const res = await fetch('/api/history');
  if (!res.ok) return;
  const data = await res.json();
  data.messages.forEach((m) => addBubble(m.role, m.content));
}

async function loadGreetingIfNeeded() {
  const res = await fetch('/api/greeting');
  if (!res.ok) return;
  const data = await res.json();
  if (data.isFirstLoginToday) {
    addBubble('assistant', data.text);
    speakText(data.text);
  }
}

async function sendMessage(text) {
  if (!text.trim() || busy) return;
  busy = true;
  addBubble('user', text);
  const thinkingEl = addThinkingBubble();

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text }),
    });
    const data = await res.json();
    thinkingEl.remove();

    if (res.ok) {
      addBubble('assistant', data.reply);
      speakText(data.reply);
    } else {
      addBubble('assistant', "Sorry, I had trouble just now — can you try again?");
    }
  } catch (err) {
    thinkingEl.remove();
    addBubble('assistant', "I couldn't connect just then — check your WiFi and try again?");
  } finally {
    busy = false;
  }
}

async function speakText(text) {
  try {
    orbBtn.classList.add('speaking');
    const res = await fetch('/api/voice/speak', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    if (!res.ok) throw new Error('TTS failed');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    player.src = url;
    await player.play();
    player.onended = () => orbBtn.classList.remove('speaking');
  } catch (err) {
    orbBtn.classList.remove('speaking');
    // Voice playback failing shouldn't block the text conversation.
  }
}

// ---- Voice recording (tap to start, tap again to stop & send) ----
async function startRecording() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioChunks = [];
    mediaRecorder = new MediaRecorder(stream);

    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) audioChunks.push(e.data);
    };

    mediaRecorder.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(audioChunks, { type: 'audio/webm' });
      await transcribeAndSend(blob);
    };

    mediaRecorder.start();
    isRecording = true;
    orbBtn.classList.add('listening');
    orbHint.textContent = 'Listening… tap to stop';
  } catch (err) {
    orbHint.textContent = "Couldn't access the mic — check permissions";
  }
}

function stopRecording() {
  if (mediaRecorder && isRecording) {
    mediaRecorder.stop();
    isRecording = false;
    orbBtn.classList.remove('listening');
    orbHint.textContent = 'Tap to talk';
  }
}

async function transcribeAndSend(blob) {
  if (busy) return;
  const thinkingEl = addThinkingBubble();
  thinkingEl.textContent = 'listening to you…';

  try {
    const form = new FormData();
    form.append('audio', blob, 'recording.webm');
    const res = await fetch('/api/voice/transcribe', { method: 'POST', body: form });
    const data = await res.json();
    thinkingEl.remove();

    if (res.ok && data.text && data.text.trim()) {
      await sendMessage(data.text.trim());
    } else {
      addBubble('assistant', "I didn't quite catch that — want to try again or type it?");
    }
  } catch (err) {
    thinkingEl.remove();
    addBubble('assistant', "I didn't catch that — mind trying again?");
  }
}

orbBtn.addEventListener('click', () => {
  if (busy) return;
  if (isRecording) {
    stopRecording();
  } else {
    startRecording();
  }
});

textForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = textInput.value;
  textInput.value = '';
  sendMessage(text);
});

logoutBtn.addEventListener('click', async () => {
  await fetch('/api/logout', { method: 'POST' });
  window.location.href = '/';
});

(async function init() {
  await loadHistory();
  await loadGreetingIfNeeded();
})();
