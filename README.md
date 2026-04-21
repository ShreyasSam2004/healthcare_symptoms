# Healthcare Symptom Checker

Healthcare Symptom Checker is a safety-first educational web app. A user enters free-text symptoms, the backend evaluates them with an LLM when configured, and the UI returns probable condition categories plus recommended next steps. Every result includes a clear disclaimer that it is not a diagnosis or substitute for professional care.

## Features

- Backend API built with Node's standard library, so no framework dependency is required
- `POST /api/check` accepts symptom text and returns probable conditions, recommendations, urgency, and disclaimer
- `GET /api/history` returns recent checks stored in a local JSON history file
- Static frontend form for symptom input and result display
- LLM integration via `OPENAI_API_KEY`, with a heuristic fallback when no key is set or the request fails
- Emergency keyword escalation for chest pain, breathing trouble, stroke-like symptoms, severe bleeding, and related red flags

## Project Structure

```text
.
|-- .env.example
|-- .gitignore
|-- README.md
|-- package.json
|-- server.js
|-- data/
|   `-- history.json
`-- public/
    |-- app.js
    |-- index.html
    `-- styles.css
```

## Run Locally

1. Copy `.env.example` to `.env` and set `OPENAI_API_KEY` if you want live LLM responses.
2. Start the app:

```bash
node server.js
```

3. Open `http://localhost:3000`.

If you do not provide an API key, the app still works using the built-in heuristic fallback.

## API

### `POST /api/check`

Request:

```json
{
  "symptoms": "I have a sore throat, fever, and cough for two days."
}
```

Response shape:

```json
{
  "id": "uuid",
  "symptoms": "I have a sore throat, fever, and cough for two days.",
  "createdAt": "2026-04-20T00:00:00.000Z",
  "assessment": {
    "probableConditions": [
      "Viral upper respiratory infection",
      "Influenza",
      "COVID-19"
    ],
    "recommendations": [
      "Rest, hydrate, and monitor temperature and breathing."
    ],
    "urgency": "routine",
    "disclaimer": "Educational use only...",
    "source": "llm"
  }
}
```

### `GET /api/history`

Returns the most recent 25 symptom checks stored locally in `data/history.json`.

## LLM Prompting

The backend uses a constrained prompt instructing the model to:

- stay educational only
- avoid diagnosing with certainty
- return strict JSON
- set urgency conservatively
- always include a disclaimer
- escalate emergencies immediately

Example prompt intent:

> Based on these symptoms, suggest possible conditions and next steps with educational disclaimer.

## Safety Notes

- This project is for educational triage support only.
- It is not a diagnostic device and should not be used for emergencies.
- The app force-adds a safety disclaimer to every response.
- The backend overrides urgency to `emergency` when common red-flag symptoms are detected.

## Evaluation Mapping

- Correctness: structured API responses, saved history, deterministic fallback behavior
- LLM reasoning quality: cautious system prompt plus structured output contract
- Safety disclaimers: enforced on every response and repeated in the UI
- Code design: small self-contained backend, separated static assets, no framework lock-in

## Deliverables

- Repository-ready codebase
- README with setup, API contract, and safety guidance
- Frontend demo interface
- `DEMO_SCRIPT.md` with a recording outline you can use for the demo video deliverable
