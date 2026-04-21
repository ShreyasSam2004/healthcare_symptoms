# Demo Video Script

Use this outline to record a 2-4 minute demo.

## 1. Intro

- Show the project root and briefly explain that it is an educational symptom checker.
- Mention that it uses an LLM when configured and falls back safely when no API key is available.

## 2. Backend

- Open `server.js`.
- Point out the endpoints:
  - `POST /api/check`
  - `GET /api/history`
  - `GET /api/health`
- Highlight the hardcoded disclaimer and emergency keyword escalation.

## 3. Frontend

- Start the app with `node server.js`.
- Open `http://localhost:3000`.
- Enter a routine case like `sore throat, cough, fever for two days`.
- Show probable conditions and next steps.

## 4. Safety case

- Enter an emergency case like `chest pain and shortness of breath`.
- Show that urgency becomes `emergency` and the response instructs the user to seek immediate care.

## 5. History

- Refresh or reload the page.
- Show that recent checks are saved and listed under Recent Checks.

## 6. Close

- Summarize the evaluation focus:
  - structured backend design
  - cautious LLM prompting
  - mandatory disclaimers
  - clean demo UI
