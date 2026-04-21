const http = require("http");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, "public");
const DATA_DIR = path.join(__dirname, "data");
const HISTORY_FILE = path.join(DATA_DIR, "history.json");
const DISCLAIMER =
  "Educational use only. This tool does not diagnose, treat, or replace a licensed medical professional. If symptoms are severe, sudden, worsening, or you believe there is an emergency, call 911 or seek urgent care immediately.";

const emergencyPatterns = [
  /chest pain/,
  /shortness of breath/,
  /trouble breathing/,
  /one-sided weakness/,
  /slurred speech/,
  /loss of consciousness/,
  /seizure/,
  /severe allergic reaction/,
  /anaphylaxis/,
  /suicidal/,
  /bloody vomit/,
  /black stool/,
  /severe bleeding/
];

const symptomRules = [
  {
    match: [/fever/, /cough/, /sore throat/, /runny nose/, /congestion/],
    conditions: ["Viral upper respiratory infection", "Influenza", "COVID-19"],
    nextSteps: [
      "Rest, hydrate, and monitor temperature and breathing.",
      "Consider COVID-19 or flu testing based on exposure and timing.",
      "Seek medical care promptly if breathing becomes difficult, fever is persistent, or symptoms rapidly worsen."
    ]
  },
  {
    match: [/burning urination/, /painful urination/, /frequent urination/, /urinary urgency/],
    conditions: ["Urinary tract infection", "Bladder irritation"],
    nextSteps: [
      "Increase fluids unless a clinician has told you to restrict them.",
      "Arrange primary care evaluation for testing and treatment guidance.",
      "Seek urgent care sooner if there is fever, back pain, vomiting, pregnancy, or worsening symptoms."
    ]
  },
  {
    match: [/headache/, /nausea/, /light sensitivity/, /migraine/],
    conditions: ["Migraine", "Tension headache", "Viral illness"],
    nextSteps: [
      "Rest in a dark quiet room and hydrate.",
      "Track trigger patterns and response to over-the-counter medication if safe for you.",
      "Get urgent care for the worst headache of your life, neurologic symptoms, fever with neck stiffness, or new severe headache."
    ]
  },
  {
    match: [/abdominal pain/, /nausea/, /vomiting/, /diarrhea/],
    conditions: ["Gastroenteritis", "Foodborne illness", "Stomach irritation"],
    nextSteps: [
      "Hydrate with small frequent sips.",
      "Monitor for blood in stool, dehydration, persistent vomiting, or severe localized pain.",
      "Seek medical care if symptoms are severe, prolonged, or associated with high fever."
    ]
  },
  {
    match: [/rash/, /itching/, /hives/],
    conditions: ["Allergic reaction", "Dermatitis", "Viral rash"],
    nextSteps: [
      "Avoid suspected triggers if known.",
      "Consider routine medical review if the rash persists or spreads.",
      "Seek emergency help for swelling of the lips or tongue, breathing problems, or rapid progression."
    ]
  }
];

function ensureDataStore() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (!fs.existsSync(HISTORY_FILE)) {
    fs.writeFileSync(HISTORY_FILE, "[]", "utf8");
  }
}

function readHistory() {
  ensureDataStore();
  try {
    return JSON.parse(fs.readFileSync(HISTORY_FILE, "utf8"));
  } catch {
    return [];
  }
}

function writeHistory(entry) {
  const history = readHistory();
  history.unshift(entry);
  fs.writeFileSync(HISTORY_FILE, JSON.stringify(history.slice(0, 25), null, 2), "utf8");
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  });
  res.end(JSON.stringify(payload, null, 2));
}

function sendFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType =
    {
      ".html": "text/html; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".js": "application/javascript; charset=utf-8",
      ".json": "application/json; charset=utf-8"
    }[ext] || "text/plain; charset=utf-8";

  fs.readFile(filePath, (error, content) => {
    if (error) {
      sendJson(res, 404, { error: "Not found" });
      return;
    }

    res.writeHead(200, { "Content-Type": contentType });
    res.end(content);
  });
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) {
        reject(new Error("Payload too large"));
      }
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

function detectEmergency(symptomText) {
  return emergencyPatterns.some((pattern) => pattern.test(symptomText));
}

function dedupe(items) {
  return [...new Set(items)];
}

function heuristicAssessment(symptomText) {
  const conditions = [];
  const nextSteps = [];

  for (const rule of symptomRules) {
    const matches = rule.match.filter((pattern) => pattern.test(symptomText)).length;
    if (matches >= Math.max(1, Math.ceil(rule.match.length / 2))) {
      conditions.push(...rule.conditions);
      nextSteps.push(...rule.nextSteps);
    }
  }

  if (!conditions.length) {
    conditions.push("Symptoms are nonspecific and need clinician review for proper diagnosis");
    nextSteps.push("Track symptom timing, severity, duration, and any fever, pain, or exposures.");
    nextSteps.push("Arrange routine medical evaluation if symptoms persist or are concerning.");
  }

  const emergency = detectEmergency(symptomText);

  if (emergency) {
    nextSteps.unshift("Seek emergency care now or call 911 because the symptoms described may represent a medical emergency.");
  }

  return {
    probableConditions: dedupe(conditions).slice(0, 5),
    recommendations: dedupe(nextSteps).slice(0, 6),
    urgency: emergency ? "emergency" : "routine",
    disclaimer: DISCLAIMER,
    source: "heuristic-fallback"
  };
}

function extractJson(text) {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) {
    throw new Error("No JSON object found in LLM response");
  }
  return JSON.parse(match[0]);
}

async function llmAssessment(symptomText) {
  const apiKey = process.env.OPENAI_API_KEY;
  const baseUrl = process.env.OPENAI_BASE_URL || "https://api.openai.com/v1";
  const model = process.env.OPENAI_MODEL || "gpt-4.1-mini";

  if (!apiKey) {
    return heuristicAssessment(symptomText);
  }

  const prompt = [
    "You are an educational symptom triage assistant.",
    "You must not diagnose and must always include a safety disclaimer.",
    "Return strict JSON with keys: probableConditions, recommendations, urgency, disclaimer.",
    "probableConditions: array of 2-5 short strings.",
    "recommendations: array of 3-6 short action-oriented strings.",
    'urgency: one of "routine", "soon", "urgent", "emergency".',
    "The disclaimer must say the tool is educational only and not a substitute for professional medical care.",
    "If the symptoms suggest an emergency, urgency must be emergency and recommendations must say to seek emergency care immediately.",
    `Symptoms: ${symptomText}`
  ].join(" ");

  const response = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        {
          role: "system",
          content:
            "Provide cautious, educational-only symptom guidance. Never claim certainty or provide a diagnosis."
        },
        {
          role: "user",
          content: prompt
        }
      ]
    })
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`LLM request failed: ${response.status} ${errorText}`);
  }

  const data = await response.json();
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("LLM response missing content");
  }

  const parsed = extractJson(content);

  return {
    probableConditions: Array.isArray(parsed.probableConditions)
      ? parsed.probableConditions.slice(0, 5)
      : [],
    recommendations: Array.isArray(parsed.recommendations)
      ? parsed.recommendations.slice(0, 6)
      : [],
    urgency: ["routine", "soon", "urgent", "emergency"].includes(parsed.urgency)
      ? parsed.urgency
      : "routine",
    disclaimer: parsed.disclaimer || DISCLAIMER,
    source: "llm"
  };
}

async function buildAssessment(symptomText) {
  const normalized = symptomText.toLowerCase();
  const emergency = detectEmergency(normalized);

  try {
    const assessment = await llmAssessment(normalized);
    if (emergency && assessment.urgency !== "emergency") {
      assessment.urgency = "emergency";
      assessment.recommendations.unshift(
        "Seek emergency care now or call 911 because the symptoms described include possible emergency warning signs."
      );
    }
    assessment.disclaimer = DISCLAIMER;
    return assessment;
  } catch (error) {
    const fallback = heuristicAssessment(normalized);
    fallback.error = error.message;
    return fallback;
  }
}

function routeStatic(req, res, pathname) {
  const safePath = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.join(PUBLIC_DIR, safePath);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    sendJson(res, 403, { error: "Forbidden" });
    return;
  }

  sendFile(res, filePath);
}

const server = http.createServer(async (req, res) => {
  const requestUrl = new URL(req.url, `http://${req.headers.host}`);
  const { pathname } = requestUrl;

  if (req.method === "OPTIONS") {
    sendJson(res, 204, {});
    return;
  }

  if (req.method === "GET" && pathname === "/api/health") {
    sendJson(res, 200, { ok: true, timestamp: new Date().toISOString() });
    return;
  }

  if (req.method === "GET" && pathname === "/api/history") {
    sendJson(res, 200, { items: readHistory() });
    return;
  }

  if (req.method === "POST" && pathname === "/api/check") {
    try {
      const body = await parseBody(req);
      const symptomText = String(body.symptoms || "").trim();

      if (!symptomText) {
        sendJson(res, 400, { error: "The `symptoms` field is required." });
        return;
      }

      const assessment = await buildAssessment(symptomText);
      const entry = {
        id: crypto.randomUUID(),
        symptoms: symptomText,
        createdAt: new Date().toISOString(),
        assessment
      };

      writeHistory(entry);
      sendJson(res, 200, entry);
    } catch (error) {
      sendJson(res, 500, {
        error: error.message || "Unexpected server error",
        disclaimer: DISCLAIMER
      });
    }
    return;
  }

  if (req.method === "GET") {
    routeStatic(req, res, pathname);
    return;
  }

  sendJson(res, 405, { error: "Method not allowed" });
});

ensureDataStore();
server.listen(PORT, () => {
  console.log(`Symptom checker running at http://localhost:${PORT}`);
});
