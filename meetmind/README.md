# MeetMind AI — Your Personal Meeting Preparation Agent

MeetMind AI is a full-stack meeting intelligence workspace that retains structured meeting notes, attendees, decisions, and commitments in **Hindsight Cloud** long-term memory and generates grounded meeting preparation briefs using **Groq**.

## Architecture

- **Frontend**: React 19 + TypeScript + Tailwind CSS (`src/`)
- **Backend API**: Python FastAPI (`backend/main.py`)
  - Uses the official **`hindsight-client`** Python SDK (`aretain()`, `arecall()`, `alist_memories()`) for persistent long-term memory in Hindsight Cloud.
  - Uses the official **`groq`** Python SDK (`AsyncGroq`) to synthesize recalled memories into structured briefs (previous decisions, pending tasks, suggested questions, attendee insights, and talking points).
- **Runtime Bridge**: `server.ts` (Express on port `3000`) launches the Python FastAPI Uvicorn worker (`127.0.0.1:8001`), proxies `/api/*` requests to FastAPI, and serves the Vite React frontend.

---

## Prerequisites

- **Python 3.11+**
- **Node.js 20+**
- **Hindsight Cloud API Key** (from Hindsight Cloud / Vectorize)
- **Groq API Key** (from [console.groq.com](https://console.groq.com))

---

## Environment Variables

Copy `.env.example` to `.env` (or configure secrets in your hosting environment). Never commit `.env` or expose API keys in frontend code.

```bash
cp .env.example .env
```

Set the required server-side variables in `.env`:

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `GROQ_API_KEY` | Yes | — | Groq API key used by FastAPI (`AsyncGroq`) |
| `GROQ_MODEL` | No | `llama-3.3-70b-versatile` | Groq chat completion model |
| `HINDSIGHT_API_KEY` | Yes | — | Hindsight Cloud API token used by `hindsight-client` |
| `HINDSIGHT_BASE_URL` | No | `https://api.hindsight.vectorize.io` | Hindsight Cloud API endpoint |
| `HINDSIGHT_BANK_ID` | No | `meetmind-workspace` | Hindsight memory bank identifier |

---

## Local Setup Instructions

### 1. Set up the Python FastAPI Backend

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
```

### 2. Install Frontend & Server Dependencies

```bash
npm install
```

### 3. Run the Full Application

Start the unified development server (Express + FastAPI + Vite on `http://localhost:3000`):

```bash
npm run dev
```

Or run the Python FastAPI backend standalone for API-only development:

```bash
.venv/bin/uvicorn backend.main:app --reload --port 8001
```

Interactive OpenAPI docs are available from FastAPI at `/docs` when running Uvicorn directly.

---

## Core Workflows & API Endpoints

| Endpoint | Method | Description |
| --- | --- | --- |
| `/api/health` | `GET` | Verifies FastAPI readiness and checks whether `HINDSIGHT_API_KEY` and `GROQ_API_KEY` are configured. |
| `/api/meetings` | `POST` | Validates meeting notes, attendees, decisions, and commitments, then persists them via `Hindsight.aretain()`. |
| `/api/memories` | `GET` | Lists recent memories stored in the active Hindsight Cloud bank (`alist_memories()`). |
| `/api/recall` | `POST` | Queries Hindsight Cloud via `Hindsight.arecall()` by natural-language query, attendee, or topic. |
| `/api/brief` | `POST` | Runs multi-query `Hindsight.arecall()` across the meeting topic and attendees, then calls Groq to generate a structured JSON brief. |
| `/api/assistant` | `POST` | Conversational meeting memory assistant combining `Hindsight.arecall()` with `AsyncGroq` synthesis. |

---

## Production Build

```bash
npm run build
npm start
```
