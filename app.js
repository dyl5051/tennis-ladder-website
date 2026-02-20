const state = {
  participants: [],
  matches: [],
};

const participantForm = document.getElementById("participant-form");
const participantNameInput = document.getElementById("participant-name");
const participantsList = document.getElementById("participants-list");

const matchForm = document.getElementById("match-form");
const winnerSelect = document.getElementById("winner");
const loserSelect = document.getElementById("loser");
const scoreInput = document.getElementById("score");

const standingsBody = document.getElementById("standings-body");
const matchesList = document.getElementById("matches-list");
const message = document.getElementById("message");

function showMessage(text, isError = false) {
  message.textContent = text;
  message.style.color = isError ? "#b83a2e" : "#1f6f43";
}

async function request(url, options = {}) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });

  if (!response.ok) {
    let payload;
    try {
      payload = await response.json();
    } catch (_) {
      payload = null;
    }

    const error = new Error(payload?.error || "Request failed.");
    error.status = response.status;
    throw error;
  }

  if (response.status === 204) return null;
  return response.json();
}

async function loadState() {
  const data = await request("/api/state");
  state.participants = data.participants || [];
  state.matches = data.matches || [];
}

async function addParticipant(name) {
  const cleanName = name.trim().replace(/\s+/g, " ");
  if (!cleanName) {
    showMessage("Name cannot be empty.", true);
    return;
  }

  await request("/api/participants", {
    method: "POST",
    body: JSON.stringify({ name: cleanName }),
  });

  await loadState();
  render();
  showMessage(`Added player: ${cleanName}`);
}

async function removeParticipant(id, name) {
  await request(`/api/participants/${id}`, { method: "DELETE" });
  await loadState();
  render();
  showMessage(`Removed player: ${name}`);
}

async function addMatch(winnerId, loserId, score) {
  if (!winnerId || !loserId || !score.trim()) {
    showMessage("Winner, loser, and score are required.", true);
    return;
  }

  if (winnerId === loserId) {
    showMessage("Winner and loser must be different players.", true);
    return;
  }

  await request("/api/matches", {
    method: "POST",
    body: JSON.stringify({
      winnerId: Number(winnerId),
      loserId: Number(loserId),
      score: score.trim(),
    }),
  });

  await loadState();
  render();
  showMessage("Match result saved.");
}

async function deleteMatch(matchId) {
  await request(`/api/matches/${matchId}`, { method: "DELETE" });
  await loadState();
  render();
  showMessage("Match removed.");
}

function renderParticipants() {
  participantsList.innerHTML = "";

  state.participants
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name))
    .forEach((participant) => {
      const item = document.createElement("li");
      item.className = "list-item";

      const text = document.createElement("span");
      text.textContent = participant.name;

      const actions = document.createElement("div");
      actions.className = "item-actions";

      const removeButton = document.createElement("button");
      removeButton.className = "danger";
      removeButton.type = "button";
      removeButton.textContent = "Remove";
      removeButton.addEventListener("click", async () => {
        try {
          await removeParticipant(participant.id, participant.name);
        } catch (error) {
          showMessage(error.message, true);
        }
      });

      actions.appendChild(removeButton);
      item.appendChild(text);
      item.appendChild(actions);
      participantsList.appendChild(item);
    });
}

function renderPlayerSelects() {
  const players = state.participants.slice().sort((a, b) => a.name.localeCompare(b.name));

  [winnerSelect, loserSelect].forEach((select) => {
    const keep = select.value;
    select.innerHTML = `<option value="">Select ${select.id}</option>`;

    players.forEach((participant) => {
      const option = document.createElement("option");
      option.value = String(participant.id);
      option.textContent = participant.name;
      select.appendChild(option);
    });

    if (players.some((participant) => String(participant.id) === keep)) {
      select.value = keep;
    }
  });
}

function computeStandings() {
  const map = new Map();

  state.participants.forEach((participant) => {
    map.set(participant.id, { player: participant.name, wins: 0, losses: 0 });
  });

  state.matches.forEach((match) => {
    if (map.has(match.winnerId)) {
      map.get(match.winnerId).wins += 1;
    }
    if (map.has(match.loserId)) {
      map.get(match.loserId).losses += 1;
    }
  });

  return [...map.values()].sort((a, b) => {
    const gamesA = a.wins + a.losses;
    const gamesB = b.wins + b.losses;
    const pctA = gamesA ? a.wins / gamesA : 0;
    const pctB = gamesB ? b.wins / gamesB : 0;

    if (pctB !== pctA) return pctB - pctA;
    if (b.wins !== a.wins) return b.wins - a.wins;
    return a.player.localeCompare(b.player);
  });
}

function renderStandings() {
  standingsBody.innerHTML = "";

  const standings = computeStandings();
  standings.forEach((row, index) => {
    const games = row.wins + row.losses;
    const winPct = games ? ((row.wins / games) * 100).toFixed(1) : "0.0";

    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${index + 1}</td>
      <td>${row.player}</td>
      <td>${row.wins}</td>
      <td>${row.losses}</td>
      <td>${winPct}%</td>
    `;

    standingsBody.appendChild(tr);
  });
}

function formatDate(isoDate) {
  return new Date(isoDate).toLocaleString();
}

function renderMatches() {
  matchesList.innerHTML = "";

  state.matches.forEach((match) => {
    const item = document.createElement("li");
    item.className = "list-item";

    const text = document.createElement("span");
    text.textContent = `${match.winnerName} def. ${match.loserName} (${match.score}) - ${formatDate(match.playedAt)}`;

    const actions = document.createElement("div");
    actions.className = "item-actions";

    const deleteButton = document.createElement("button");
    deleteButton.className = "danger";
    deleteButton.type = "button";
    deleteButton.textContent = "Delete";
    deleteButton.addEventListener("click", async () => {
      try {
        await deleteMatch(match.id);
      } catch (error) {
        showMessage(error.message, true);
      }
    });

    actions.appendChild(deleteButton);
    item.appendChild(text);
    item.appendChild(actions);
    matchesList.appendChild(item);
  });

  if (!state.matches.length) {
    const empty = document.createElement("li");
    empty.className = "list-item";
    empty.textContent = "No matches logged yet.";
    matchesList.appendChild(empty);
  }
}

function render() {
  renderParticipants();
  renderPlayerSelects();
  renderStandings();
  renderMatches();
}

participantForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    await addParticipant(participantNameInput.value);
    participantForm.reset();
    participantNameInput.focus();
  } catch (error) {
    showMessage(error.message, true);
  }
});

matchForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    await addMatch(winnerSelect.value, loserSelect.value, scoreInput.value);
    scoreInput.value = "";
  } catch (error) {
    showMessage(error.message, true);
  }
});

(async function init() {
  try {
    await loadState();
    render();
  } catch (error) {
    showMessage("Failed to load data from server.", true);
  }
})();
