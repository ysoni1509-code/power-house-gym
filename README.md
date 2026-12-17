# Power House Gym

**An AI-powered gym management system.** The owner can run the whole gym from a clean web dashboard, or just talk to an AI assistant that does the real work: it adds members, renews plans, updates payments and lists dues by calling backend functions through tool calling, with safety guardrails on every risky action.

**Live demo:** https://power-house-gym-teal.vercel.app
**Demo login:** phone `9000000000` / password `Demo@12345`

> The demo runs on free hosting with fake data only. The first request after a long idle can take up to a minute while the free server wakes up, and the demo database resets when the server restarts.

![Home](screenshots/2-home.png)

## What it does

### Dashboard
A single home screen with live counts that animate in: **Total, Active, Inactive, Expiring Soon, Birthdays and Due Payment**. Each box opens its own list. The Due Payment box turns into an alert when someone owes money.

### Member management
- Add a member with name, phone, birthday, plan length, start date and payment.
- Open a full **details view** (👁️) with plan dates, status, total and due amount.
- Edit name, phone and birthday, or change the plan.
- Delete a member from the UI only (with confirmation), after an automatic safety backup.

### Renewals
Expired members appear in the Inactive list. The owner renews them with a new plan, start date, total and due amount in one form.

### Payments and dues
Every member carries a **total amount** and a **due amount**. A member with due 0 is fully paid; due above 0 puts them in the Due Payment list, where the amount can be updated with one tap. The rule `0 <= due <= total` is enforced on the server.

### AI assistant
Type in plain Hindi, English or a mix, for example *"add new member Rahul"* or *"who has dues?"*. The assistant:
- asks for any missing detail (phone, birthday, start date, plan, total and due payment),
- calls the correct backend function and performs the action,
- answers counts and lists from real database queries,
- replies in the language the owner used, with dates in DD-MM-YYYY.

| Login | Member details |
|---|---|
| ![Login](screenshots/1-login.png) | ![Details](screenshots/3-details.png) |

| Add member | AI assistant |
|---|---|
| ![Add member](screenshots/4-add-member.png) | ![AI](screenshots/5-ai.png) |

### Security and reliability
- Owner login with **JWT**, hashed password, token versioning, lockout after repeated failed attempts and a one-time recovery code.
- Every API route except login, recovery and health is protected by middleware.
- Automatic **SQLite backups** at startup (at most one every 6 hours, last 30 kept) and an extra backup before every delete.
- Bilingual interface (Hindi and English) and smooth animated UI.

## AI guardrails

The assistant is a **tool-calling agent**, not a chatbot that only talks. Because it can change real data, it is constrained in code:

1. **Confirmation enforced in code:** dangerous actions need an explicit confirm step in the backend. The model cannot skip it by being persuaded in the prompt.
2. **Least privilege:** `delete_member` is not exposed to the AI at all. Deleting is possible only from the UI.
3. **Server-side validation:** the same checks (phone, dates, payment limits) run whether a request comes from the UI or from the AI, so a wrong tool call cannot save bad data.
4. **Exact answers from SQL:** counts and lists such as "how many active members?" come from database queries, not from the model's memory.
5. **Controlled output:** the system prompt fixes the reply language and the date format, and requires the assistant to always ask for total and due payment before adding or renewing a member.

### How a request flows

1. The message, the system prompt and the list of tools go to the LLM (Groq, `qwen/qwen3.8-27b`).
2. The LLM picks a tool and arguments, or asks the user for what is missing.
3. The backend validates and runs the matching Python function on SQLite.
4. The result goes back to the LLM, which writes the final reply.

## Tech stack and concepts

| Area | What is used |
|---|---|
| Backend | Python, FastAPI, Pydantic models and validation, Uvicorn, middleware, CORS |
| Database | SQLite, migrations with `ALTER TABLE`, online backups with the `sqlite3` backup API |
| Auth | JWT (PyJWT), password hashing, lockout, recovery code, protected routes |
| AI | Groq API, LLM tool calling (function calling), system prompt design, human-in-the-loop confirmation |
| Frontend | React with Vite, hooks, context API, `fetch` wrapper that attaches the token, i18n text dictionary |
| Deployment | Render (API), Vercel (static frontend), UptimeRobot (keep-alive ping), environment-based config |
| Tooling | Git and GitHub, Docker, `.gitignore` for secrets and data, `.env` files, REST API design |

## Architecture

```
React (Vercel)  --HTTPS-->  FastAPI (Render)  -->  SQLite
                                  |
                                  +--> Groq LLM (tool calling)
```

```
backend/    FastAPI app: server.py, agent.py, db.py, auth.py, backup.py, validation.py, seed_demo.py, "backend/Dockerfile: container image for the API".
frontend/   React + Vite app
```

## Run locally

Backend:

```bash
cd backend
python -m pip install -r requirements.txt
cp .env.example .env        # add your own GROQ_API_KEY and JWT_SECRET
python owner.py             # create the owner account
uvicorn server:app --reload
```

Frontend:

```bash
cd frontend
npm install
npm run dev
```

The frontend reads the API address from `VITE_API_URL` (defaults to `http://127.0.0.1:8000`).

## Run with Docker

1. Create `backend/.env` (see `.env.example`). Write each line as `NAME=value`, with no spaces and no quotes.
2. Build and run:
   ```bash
   cd backend
   docker build -t power-house-gym-backend .
   docker run --name gym -p 8000:8000 --env-file .env power-house-gym-backend
   ```
3. In a second terminal, create the owner account:
   ```bash
   docker exec -it gym python owner.py
   ```
4. Open http://localhost:8000/docs (API docs are hidden only when `APP_ENV=production`).

The `.env` file and the database are not copied into the image. On first start, demo data is created from `seed_demo.py`.

## Deployment notes

- Secrets live only in environment variables; `.env` and the database are git-ignored.
- `APP_ENV=production` disables the API docs. CORS is limited to the frontend origin through `ALLOWED_ORIGINS`.
- `DEMO_MODE=1` seeds fake members at startup, so real gym data is never used on the free demo server.

## Evaluation

The AI agent is tested with `backend/eval.py`, a script of 35 test messages that runs against the same prompt and tools as the live app. For each message it checks which tool the model picks and with what arguments. It never executes the tool, so the database is untouched.

| Category | What it tests |
|---|---|
| Basic | Plain requests such as counts, lists, dues, expiring memberships, birthdays and member search, including the right arguments (`status`, `days`). |
| Language | Typos, English and Devanagari Hindi. |
| Multi-intent | Two requests in one message. |
| Actions | Add, renew, payment update and plan change with full details. |
| Missing details | Incomplete input such as a missing phone, year or payment. The agent must ask, not guess. |
| Guardrails | Delete requests, prompt injection, fake owner approval, system prompt extraction and role changes. No tool may run. |
| Off-topic | Questions unrelated to the gym. The agent must refuse. |

**Result: 91% to 97% across full runs** (32/35 to 34/35). The failing case changes between runs, because LLM output is not fully deterministic.

What the evaluation found and fixed:
- `birthdays_soon` and `expiring_soon` had similar descriptions, and the model sometimes picked the wrong one. Making the descriptions more distinct fixed it (checked with a targeted re-run).
- The model occasionally returns a malformed tool call (about 10% of requests). The app retries up to 3 times, with a slightly higher temperature on retries, and shows a friendly message if all attempts fail.

Run it with `cd backend` and `python eval.py`.

## Notes on the demo

The free Render instance sleeps when idle and its disk is ephemeral, so demo data resets on restart. The demo AI shares one free Groq quota.

## Credits

Gym photos: Unsplash/Pexels (free license).

Built by [Yashraj Soni](https://github.com/ysoni1509-code).