const form = document.getElementById("checker-form");
const symptomsInput = document.getElementById("symptoms");
const conditionsList = document.getElementById("conditions");
const recommendationsList = document.getElementById("recommendations");
const urgencyPill = document.getElementById("urgency-pill");
const resultEmpty = document.getElementById("result-empty");
const resultContent = document.getElementById("result-content");
const disclaimerText = document.getElementById("result-disclaimer");
const resultSource = document.getElementById("result-source");
const historyList = document.getElementById("history-list");
const refreshHistoryButton = document.getElementById("refresh-history");

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function listToHtml(items) {
  return items.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
}

function renderAssessment(assessment) {
  conditionsList.innerHTML = listToHtml(assessment.probableConditions || []);
  recommendationsList.innerHTML = listToHtml(assessment.recommendations || []);
  disclaimerText.textContent = assessment.disclaimer || "";
  resultSource.textContent = assessment.source || "unknown";
  urgencyPill.textContent = assessment.urgency || "routine";
  urgencyPill.className = `pill ${assessment.urgency || "routine"}`;
  resultEmpty.classList.add("hidden");
  resultContent.classList.remove("hidden");
}

function renderHistory(items) {
  if (!items.length) {
    historyList.innerHTML = '<div class="history-item"><p>No saved checks yet.</p></div>';
    return;
  }

  historyList.innerHTML = items
    .map(
      (item) => `
        <article class="history-item">
          <h3>${escapeHtml(item.symptoms)}</h3>
          <p><strong>Urgency:</strong> ${escapeHtml(item.assessment?.urgency || "routine")}</p>
          <p><strong>Possible conditions:</strong> ${escapeHtml((item.assessment?.probableConditions || []).join(", "))}</p>
          <time datetime="${item.createdAt}">${new Date(item.createdAt).toLocaleString()}</time>
        </article>
      `
    )
    .join("");
}

async function loadHistory() {
  const response = await fetch("/api/history");
  const data = await response.json();
  renderHistory(data.items || []);
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  urgencyPill.textContent = "Working";
  urgencyPill.className = "pill muted";

  const response = await fetch("/api/check", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      symptoms: symptomsInput.value
    })
  });

  const data = await response.json();

  if (!response.ok) {
    conditionsList.innerHTML = "";
    recommendationsList.innerHTML = "";
    disclaimerText.textContent = data.disclaimer || data.error || "Request failed.";
    resultSource.textContent = "server";
    urgencyPill.textContent = "error";
    urgencyPill.className = "pill emergency";
    resultEmpty.classList.add("hidden");
    resultContent.classList.remove("hidden");
    return;
  }

  renderAssessment(data.assessment);
  loadHistory();
});

refreshHistoryButton.addEventListener("click", loadHistory);
loadHistory();
