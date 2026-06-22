# Saloni's Companion App

A private, password-protected, voice-first chat app where the AI acts as a warm,
supportive best friend — with greetings that change based on the time of day and
whether there's college, and a memory that lasts for weeks (not cleared daily).

This runs as a small server **on your computer**, and you open it from Saloni's
**phone browser** over the same WiFi network. Your API keys stay on the computer
and are never exposed to the phone or visible in any page source.

---

## 1. What you need

- A computer (Windows, Mac, or Linux) that can stay on and connected to WiFi while in use.
- [Node.js](https://nodejs.org) version 18 or newer installed on that computer.
- An Anthropic API key (for the AI conversation) — get one at https://console.anthropic.com/settings/keys
- An OpenAI API key (for voice — Whisper speech-to-text + TTS) — get one at https://platform.openai.com/api-keys
- Both her phone and the computer connected to the **same WiFi network**.

Both API keys are pay-as-you-go and will incur small charges per use — check current pricing on each provider's site before heavy use.

---

## 2. Setup (one-time)

Open a terminal in this folder and run:

```bash
npm install
```

Then copy the example environment file:

```bash
cp .env.example .env
```

Open `.env` in a text editor and fill in:

- `LOGIN_PASSWORD` — the password Saloni will type to log in. Make it something only she knows.
- `SESSION_SECRET` — any long random string. You can generate one with:
  ```bash
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```
- `ANTHROPIC_API_KEY` — your Claude API key.
- `OPENAI_API_KEY` — your OpenAI API key.

Save the file. **Never share this `.env` file or commit it to any public place** — it contains your secret keys.

---

## 3. Making the microphone work reliably (HTTPS)

Phones generally only allow microphone access over a **secure (HTTPS)** connection — a plain `http://192.168.x.x` address often won't let her use voice, even though typing still works fine. The easiest free fix is **Cloudflare Tunnel**, which gives you a temporary `https://...trycloudflare.com` address pointing at your local server. No account, no signup, no cost.

**One-time install:**
- **Mac (Homebrew)**: `brew install cloudflared`
- **Windows**: download the `.exe` from https://github.com/cloudflare/cloudflared/releases/latest and put it somewhere on your PATH (or just run it from the folder you downloaded it to)
- **Linux**: download the appropriate binary from the same releases page, or use your package manager if available

**Each time you want to use the app:**

1. Start the app server as normal: `npm start` (leave this terminal window open)
2. Open a **second** terminal window and run:
   ```bash
   cloudflared tunnel --url http://localhost:3000
   ```
3. Look for a line like:
   ```
   Your quick Tunnel has been created! Visit it at:
   https://random-words-here.trycloudflare.com
   ```
4. Open that `https://` address on Saloni's phone instead of the `http://192.168.x.x` address. The mic will now work properly.

Notes:
- This address changes every time you restart `cloudflared`, and Cloudflare doesn't guarantee uptime for these free "quick tunnels" — fine for personal use, but expect to occasionally restart it and grab a new link.
- Keep both terminal windows open while she's using the app; closing either one stops the connection.
- Because the URL is public (anyone with the link could reach the login screen), your password screen is the only thing standing between a stranger and the app if the link leaks — so don't post the link anywhere public, and treat the password as the real security boundary.

---

## 4. Running the app (without the tunnel, plain WiFi)

If you're fine with typing instead of voice — or testing from the same computer in a browser — you can skip the tunnel and connect directly:

Start the server:

```bash
npm start
```

You'll see output like:

```
Saloni's companion app is running.
On this computer: http://localhost:3000
On her phone (same WiFi): http://<this-computer's-LAN-IP>:3000
```

Find your computer's LAN IP address:
- **Mac**: System Settings → Wi-Fi → Details (or run `ifconfig | grep "inet "` in Terminal)
- **Windows**: run `ipconfig` in Command Prompt, look for "IPv4 Address"
- **Linux**: run `ip a` in a terminal

It will look something like `192.168.1.42`.

On Saloni's phone, open her browser and go to:

```
http://192.168.1.42:3000
```

(using the real IP from your computer). She'll see the login screen, enter the password, and land in the chat.

> **Keep the terminal window open** — closing it stops the server. The app only works while your computer is running it and both devices are on the same WiFi.

---

## 5. How it works

- **Login**: A password screen guards the app. Sessions last 30 days on her phone, so she won't need to log in every time — only after it expires or she logs out.
- **Greetings**: The first time she opens the app each day, the AI greets her based on the current time, following the exact question tree you specified (college vs. no-college branches, specific hours/ranges). After that first greeting, it's a normal conversation for the rest of the day.
- **Voice**: Tap the orb to record her voice; tap again to stop. Her speech is transcribed (OpenAI Whisper) and sent to Claude, and the reply is read aloud (OpenAI TTS) and shown as text. She can also just type, using the text bar at the bottom.
- **Memory**: All messages are stored permanently in a local SQLite database (`data/saloni.db`) on your computer. This file is **never automatically cleared** — it builds up real conversation history over weeks, which is fed back to Claude so it remembers context.
- **College detection**: When she mentions "college" in a message, the app remembers whether she has it or not that day, so later greetings the same day (e.g. the 10am, 2-3pm, 5pm, 7pm check-ins) ask the right follow-up questions.

---

## 6. Backing up her memory

All her conversation history lives in one file: `data/saloni.db`. To back it up, just copy that file somewhere safe occasionally. To start fresh (not recommended, since it erases all memory), delete `data/saloni.db` and `data/saloni.db-wal`/`-shm` while the server is stopped — a new empty one will be created automatically next time you run `npm start`.

---

## 7. Troubleshooting

- **Phone can't reach the app**: Make sure both devices are on the same WiFi (not one on WiFi and one on mobile data), and double check the IP address and port.
- **Mic doesn't work**: This almost always means you're using the plain `http://192.168.x.x` link. See section 3 above to set up the free Cloudflare tunnel and use the `https://` link instead.
- **"Missing required settings" error on startup**: Double-check `.env` has all four required values filled in with no quotes around them.
- **Login password not working**: Make sure there's no extra space in the `.env` file value, and that you restarted the server after editing `.env`.
