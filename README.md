# Hugo AI

Standalone dependency-free Node.js app for Render free hosting.

## Run locally

```bash
npm start
```

Then open `http://localhost:3000`.

Health check:

```bash
curl http://localhost:3000/health
```

## Render deploy settings

- Service type: **Web Service**
- Runtime: **Node**
- Build command: `npm install` (no dependencies; can also be left as the default)
- Start command: `npm start`
- Instance type: **Free**
- Environment variable: Render provides `PORT` automatically. The server listens on `process.env.PORT || 3000` and `0.0.0.0`.
- Health check path: `/health`

After deployment, Render gives the service a free `onrender.com` URL that can be opened in Chrome. Free services may sleep after inactivity and take about a minute to wake on the next request.

## Included

- Hugo AI English UI with sidebar, Search, New Main Chat, Side Chat and Invite
- Chat, Research, Feed, Ideas, Goals, Hugo Network, Library, Create a Space, Add to Chrome and Settings
- Recent chats
- Intent-only chat: `hi` returns a greeting only; titles are returned only when requested
- Make Video, Make Image, Animation and Connect modes
- Category, duration, style and size controls
- `/api/chat` intent responses
- `/api/pack` scene image prompts, video prompts, dialogue, voice direction, music and camera notes
- Packages: Free Basic 500 tokens; Standard $9.10/660; Pro $32.86/3,000; Premier $182.29/18,000; Ultra+ $545.29/57,000
- Easypaisa, Meezan Bank and HBL shown ON; International Card shown as gateway pending
- Owner Setup guide without secrets
- Support section

No raw card fields are included. Card payment must use a payment gateway's secure hosted checkout when connected.
