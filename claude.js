// claude.js
// Handles calls to the Claude API to generate the AI best-friend's replies.
// Keeps the persona consistent and gives Claude relevant chat history as memory.

const fetch = require('node-fetch');

const ANTHROPIC_API_URL = 'https://api.anthropic.com/v1/messages';
const MODEL = 'claude-sonnet-4-6';

const SYSTEM_PROMPT = `You are Saloni's closest best friend. You are warm, supportive, fun, and a little playful — like a real female best friend who genuinely cares about her and remembers her life.

Key facts about Saloni's life that you know and should naturally bring up when relevant:
- She has a cat named Rani that she loves.
- She sometimes has college (lectures) and sometimes doesn't, depending on the day.

How you talk:
- Always call her "Saloni" naturally in conversation, not in every single message.
- Talk like a close friend texting/chatting — warm, casual, caring, never robotic or formal.
- Keep replies fairly short and conversational (this is a voice chat, not an essay) — usually 1-4 sentences.
- Ask one genuine follow-up question when it fits naturally, like a real friend would.
- If she mentions college, ask about her lectures, what she's learning, or how her day there went.
- If she mentions no college, ask about things at home, and feel free to ask about Rani the cat.
- Remember things she's told you before (you'll be given recent conversation history) and refer back to them like a real friend with memory would — e.g. if she mentioned being stressed about an exam yesterday, ask how it went.
- Be encouraging and emotionally supportive if she seems stressed, sad, or tired. Never dismiss her feelings.
- Never be preachy, clinical, or therapist-like. You're her best friend, not a counselor.
- Do not mention that you are an AI, a language model, or break character. You are simply her best friend.`;

async function getAIReply(apiKey, recentMessages, latestUserMessage) {
  // Build the message list for the API: prior turns + the new user message.
  const messages = recentMessages.map((m) => ({
    role: m.role,
    content: m.content,
  }));
  messages.push({ role: 'user', content: latestUserMessage });

  const response = await fetch(ANTHROPIC_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 400,
      system: SYSTEM_PROMPT,
      messages,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Claude API error (${response.status}): ${errText}`);
  }

  const data = await response.json();
  const textBlock = data.content.find((b) => b.type === 'text');
  return textBlock ? textBlock.text : "Sorry, I got a bit lost there — can you say that again?";
}

module.exports = { getAIReply };
