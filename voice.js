// voice.js
// Handles speech-to-text (Whisper) and text-to-speech (OpenAI TTS) via OpenAI's API.

const fetch = require('node-fetch');
const FormData = require('form-data');

const OPENAI_BASE = 'https://api.openai.com/v1';

// Transcribes an audio buffer (e.g. webm/mp3/wav) into text using Whisper.
async function transcribeAudio(apiKey, audioBuffer, filename = 'audio.webm') {
  const form = new FormData();
  form.append('file', audioBuffer, { filename });
  form.append('model', 'whisper-1');

  const response = await fetch(`${OPENAI_BASE}/audio/transcriptions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      ...form.getHeaders(),
    },
    body: form,
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Whisper transcription error (${response.status}): ${errText}`);
  }

  const data = await response.json();
  return data.text;
}

// Converts text into spoken audio (mp3 buffer) using OpenAI TTS.
// "nova" and "shimmer" are warm, female-sounding voices well suited to this persona.
async function synthesizeSpeech(apiKey, text, voice = 'nova') {
  const response = await fetch(`${OPENAI_BASE}/audio/speech`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'tts-1',
      voice,
      input: text,
      response_format: 'mp3',
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`TTS error (${response.status}): ${errText}`);
  }

  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

module.exports = { transcribeAudio, synthesizeSpeech };
