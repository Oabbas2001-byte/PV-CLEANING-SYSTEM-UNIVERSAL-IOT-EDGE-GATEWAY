// Verify logged-in user
const activeUser = JSON.parse(
  localStorage.getItem("pv_current_user") || "null",
);
if (!activeUser) {
  window.location.href = "index.html";
}

// MQTT Broker (Cross-laptop sync with Admin Page)
const ADMIN_EVENTS_TOPIC = "ttu/pv-cleaning/admin/events";
const mqttClient = mqtt.connect("wss://broker.hivemq.com:8884/mqtt");

mqttClient.on("connect", () => {
  const badge = document.getElementById("mqttBadge");
  if (badge) {
    badge.textContent = "MQTT: LIVE";
    badge.className =
      "px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30";
  }
  sendAdminEvent(
    "USER_LOGIN",
    `User ${activeUser.name} (${activeUser.site}) opened User Monitor`,
  );
});

function sendAdminEvent(type, details, extra = {}) {
  if (!mqttClient || !mqttClient.connected) return;
  const payload = JSON.stringify({
    type,
    user: activeUser.name,
    site: activeUser.site,
    details,
    timestamp: new Date().toLocaleTimeString(),
    ...extra,
  });
  mqttClient.publish(ADMIN_EVENTS_TOPIC, payload);
}

// --- User Arduino USB (Web Serial API) ---
let arduinoPort = null;
let arduinoWriter = null;

async function connectArduinoUSB() {
  if (!("serial" in navigator)) {
    alert(
      "Web Serial API requires Google Chrome or Edge on localhost or HTTPS (GitHub Pages).",
    );
    return;
  }
  try {
    arduinoPort = await navigator.serial.requestPort();
    await arduinoPort.open({ baudRate: 9600 });
    const encoder = new TextEncoderStream();
    encoder.readable.pipeTo(arduinoPort.writable);
    arduinoWriter = encoder.writable.getWriter();

    const btn = document.getElementById("btnArduino");
    btn.textContent = "User Arduino Connected ✓";
    btn.classList.replace("bg-teal-600", "bg-emerald-600");
    sendToUserArduino(lastExecutedSignal);
  } catch (err) {
    console.error("Arduino USB Error:", err);
  }
}

async function sendToUserArduino(signal) {
  updateUserLedUI(signal);
  if (!arduinoWriter) return;
  try {
    await arduinoWriter.write(signal + "\n");
  } catch (err) {
    console.error("USB write failed:", err);
  }
}

function updateUserLedUI(signal) {
  const b = document.getElementById("ledBlueUI");
  const y = document.getElementById("ledYellowUI");
  const r = document.getElementById("ledRedUI");

  b.className = "led-dot bg-slate-700";
  y.className = "led-dot bg-slate-700";
  r.className = "led-dot bg-slate-700";

  if (signal === "START_WET_CLEAN") {
    b.className = "led-dot bg-blue-500 shadow-[0_0_8px_#3b82f6]";
  } else if (signal === "START_DRY_CLEAN") {
    y.className = "led-dot bg-yellow-400 shadow-[0_0_8px_#facc15]";
  } else {
    r.className = "led-dot bg-rose-500 shadow-[0_0_8px_#f43f5e]";
  }
}

// --- State ---
let currentMode = "LIVE";
let currentModeLabel = "LIVE API (OPEN-METEO)";
let currentForecast = [];
let selectedDayIndex = 0;
let lastExecutedSignal = "NO_SIGNAL (IDLE)";
let pendingDecision = null;

function getHistory() {
  return JSON.parse(localStorage.getItem("pv_cleaning_history") || "[]");
}

function addHistoryRecord(dayObj, actionText, cycleAfter) {
  const history = getHistory();
  history.unshift({
    time: new Date().toLocaleTimeString(),
    day: `${dayObj.dayName} ${dayObj.date}`,
    weather: `${dayObj.rainProb}% rain • Dust: ${dayObj.dustLevel}`,
    action: actionText,
    cycleAfter,
  });
  localStorage.setItem("pv_cleaning_history", JSON.stringify(history));
  renderHistoryTable();
}

function renderHistoryTable() {
  const tbody = document.getElementById("historyTableBody");
  const history = getHistory();
  if (history.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="py-4 text-center text-slate-500">No cleaning actions recorded yet.</td></tr>`;
    return;
  }
  tbody.innerHTML = history
    .map(
      (h) => `
      <tr>
        <td class="py-2 pr-3 font-mono text-slate-400">${h.time}</td>
        <td class="py-2 pr-3 font-semibold text-white">${h.day}</td>
        <td class="py-2 pr-3 text-slate-300">${h.weather}</td>
        <td class="py-2 pr-3 font-bold ${h.action.includes("APPROVED") ? "text-emerald-400" : "text-rose-400"}">${h.action}</td>
        <td class="py-2 font-mono text-sky-400">${h.cycleAfter}</td>
      </tr>`,
    )
    .join("");
}

function openConfirmationPopup(decision, targetDay) {
  pendingDecision = { decision, targetDay };
  document.getElementById("modalTitle").textContent = decision.willShiftCycle
    ? "Dusty Off-Day Detected — Shift Cycle?"
    : "Cleaning Confirmation Required";
  document.getElementById("modalSubtitle").textContent =
    `${targetDay.dayName} (${targetDay.date}) • Rain ${targetDay.rainProb}% • Dust ${targetDay.dustLevel}`;
  document.getElementById("modalBody").textContent =
    `Recommended action: ${decision.method}. Do you want to clean now?`;

  const shiftNote = document.getElementById("modalShiftNote");
  if (decision.willShiftCycle) {
    shiftNote.classList.remove("hidden");
  } else {
    shiftNote.classList.add("hidden");
  }

  document.getElementById("cleanModal").classList.remove("hidden");
}

function closeConfirmationPopup() {
  document.getElementById("cleanModal").classList.add("hidden");
}

function renderForecastStrip(forecast) {
  const stripEl = document.getElementById("forecastStrip");
  stripEl.innerHTML = "";

  forecast.forEach((day, idx) => {
    const scheduled = isScheduledDay(day);
    let badgeText = "OFF DAY";
    let badgeClass = "bg-slate-800 text-slate-400";
    let icon = "📅";

    if (day.rainProb >= 80) {
      badgeText = "RAIN SKIP";
      badgeClass = "bg-rose-500/20 text-rose-300";
      icon = "🌧️";
    } else if (!scheduled && day.dustLevel === "HIGH") {
      badgeText = "DUSTY! SHIFT?";
      badgeClass = "bg-amber-500/25 text-amber-300";
      icon = "⚠️";
    } else if (scheduled) {
      if (day.rainProb >= 20) {
        badgeText = "WATCH";
        badgeClass = "bg-amber-500/20 text-amber-300";
        icon = "⛅";
      } else if (day.dustLevel === "HIGH") {
        badgeText = "WET WASH";
        badgeClass = "bg-emerald-500/20 text-emerald-300";
        icon = "🌤️";
      } else {
        badgeText = "DRY CLEAN";
        badgeClass = "bg-indigo-500/20 text-indigo-300";
        icon = "☀️";
      }
    }

    const tile = document.createElement("div");
    tile.className = `day-tile ${idx === selectedDayIndex ? "selected" : ""}`;
    tile.innerHTML = `
      <div class="flex items-center justify-between text-[11px] font-mono ${scheduled ? "text-sky-400 font-bold" : "text-slate-500"}">
        <span>${day.dayName} ${day.date.slice(5)}</span>
        <span>${icon}</span>
      </div>
      <div class="text-base font-bold text-white mt-1">${day.rainProb}% <span class="text-xs font-normal text-slate-400">rain</span></div>
      <div class="text-[11px] text-slate-300 mt-0.5">${day.tempC}°C • ${day.windKmh} km/h</div>
      <div class="text-[10px] text-amber-300 mt-0.5">Dust: ${day.dustPct ?? 0}% (${day.dustLevel})</div>
    `;

    tile.addEventListener("click", () => {
      selectedDayIndex = idx;
      updateDashboardUI(currentForecast, currentModeLabel, true);
    });

    stripEl.appendChild(tile);
  });
}

function updateDashboardUI(forecast, modeLabel, triggerPopupIfNeeded = false) {
  currentForecast = forecast;
  currentModeLabel = modeLabel;

  const decision = evaluateWeatherDecision(forecast, selectedDayIndex);
  const selectedDay = forecast[selectedDayIndex] || forecast[0];

  document.getElementById("modeBadge").textContent = modeLabel;
  document.getElementById("activeCycleLabel").textContent =
    getActiveCycleLabel();
  document.getElementById("lastSyncTime").textContent =
    new Date().toLocaleTimeString();
  document.getElementById("decisionText").textContent = decision.action;
  document.getElementById("reasonText").textContent = decision.reason;

  document.getElementById("nextDateText").textContent = getActiveCycleLabel();
  document.getElementById("waterSavedText").textContent =
    `${decision.waterSavedLiters} Liters Saved`;
  document.getElementById("todayMetricsText").textContent =
    `${selectedDay.dayName}: ${selectedDay.tempC}°C • ${selectedDay.windKmh} km/h • Dust: ${selectedDay.dustPct ?? 0}% (${selectedDay.dustLevel})`;

  document.getElementById("editingDayLabel").textContent =
    `Edit ${selectedDay.dayName} (${selectedDay.date.slice(5)}):`;
  document.getElementById("rainSlider").value = selectedDay.rainProb;
  document.getElementById("rainSliderVal").textContent =
    `${selectedDay.rainProb}%`;
  document.getElementById("dustSelect").value = selectedDay.dustLevel;

  renderForecastStrip(forecast);
  renderDashboardCharts(forecast, selectedDayIndex);

  // Never auto-clean: keep Red ON until user confirms Yes
  if (!decision.needsApproval) {
    lastExecutedSignal = decision.recommendedSignal;
    document.getElementById("signalText").textContent = lastExecutedSignal;
    document.getElementById("signalText").className =
      `text-xl font-extrabold font-mono mt-2 ${decision.signalColor}`;
    document.getElementById("cleaningMethodText").textContent =
      `Method: ${decision.method}`;
    sendToUserArduino(lastExecutedSignal);
  } else if (triggerPopupIfNeeded) {
    openConfirmationPopup(decision, selectedDay);
  }
}

async function handleLiveMode() {
  currentMode = "LIVE";
  selectedDayIndex = 0;
  try {
    const liveForecast = await fetchLiveForecast();
    updateDashboardUI(liveForecast, "LIVE API (OPEN-METEO)", false);
  } catch (err) {
    document.getElementById("decisionText").textContent =
      "API Connection Error";
    document.getElementById("reasonText").textContent = err.message;
  }
}

function handleDummyMode(rainProb, dustLevel, label) {
  currentMode = "DUMMY";
  selectedDayIndex = 0;
  const dummyForecast = buildDummyForecast(rainProb, dustLevel);
  updateDashboardUI(dummyForecast, label, true);
}

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("activeUserLabel").textContent =
    `${activeUser.name} (${activeUser.site})`;
  renderHistoryTable();

  document
    .getElementById("btnArduino")
    .addEventListener("click", connectArduinoUSB);
  document.getElementById("btnLogout").addEventListener("click", async () => {
    try {
      if (arduinoWriter) {
        await arduinoWriter.close();
      }
      if (arduinoPort) {
        await arduinoPort.close();
      }
    } catch {}
    localStorage.removeItem("pv_current_user");
    window.location.href = "index.html";
  });

  document.getElementById("btnLive").addEventListener("click", handleLiveMode);
  document
    .getElementById("btnRain")
    .addEventListener("click", () =>
      handleDummyMode(90, "LOW", "SIMULATION: STORM (90%)"),
    );
  document
    .getElementById("btnWatch")
    .addEventListener("click", () =>
      handleDummyMode(50, "MODERATE", "SIMULATION: WATCH (50%)"),
    );
  document
    .getElementById("btnClear")
    .addEventListener("click", () =>
      handleDummyMode(5, "HIGH", "SIMULATION: VERY DUSTY (5%)"),
    );
  document
    .getElementById("btnDry")
    .addEventListener("click", () =>
      handleDummyMode(10, "MODERATE", "SIMULATION: LIGHT DUST (10%)"),
    );

  document.getElementById("rainSlider").addEventListener("input", (e) => {
    const val = parseInt(e.target.value, 10);
    const target = currentForecast[selectedDayIndex];
    target.rainProb = val;
    target.hourly = generateDummyHourly(val, target.tempC, target.windKmh);
    updateDashboardUI(currentForecast, "MANUAL OVERRIDE", false);
  });

  document.getElementById("dustSelect").addEventListener("change", (e) => {
    currentForecast[selectedDayIndex].dustLevel = e.target.value;
    updateDashboardUI(currentForecast, "MANUAL OVERRIDE", true);
  });

  document.getElementById("btnRequestClean").addEventListener("click", () => {
    const targetDay = currentForecast[selectedDayIndex];
    const decision = evaluateWeatherDecision(currentForecast, selectedDayIndex);
    openConfirmationPopup(decision, targetDay);
  });

  // Popup YES Button -> Trigger Arduino + Shift Cycle if Off-Day + Notify Admin
  document.getElementById("btnModalYes").addEventListener("click", () => {
    if (!pendingDecision) return;
    const { decision, targetDay } = pendingDecision;
    let cycleAfter = getActiveCycleLabel();

    if (decision.willShiftCycle || !isScheduledDay(targetDay)) {
      cycleAfter = shiftCycleToDay(targetDay.dayOfWeek);
    }

    lastExecutedSignal = decision.recommendedSignal.includes("START")
      ? decision.recommendedSignal
      : "START_WET_CLEAN";

    document.getElementById("signalText").textContent = lastExecutedSignal;
    document.getElementById("signalText").className =
      "text-xl font-extrabold font-mono mt-2 text-emerald-400";
    document.getElementById("cleaningMethodText").textContent =
      `User Approved: ${lastExecutedSignal}`;

    sendToUserArduino(lastExecutedSignal);
    addHistoryRecord(targetDay, `APPROVED (${lastExecutedSignal})`, cycleAfter);
    sendAdminEvent(
      "USER_ACTION",
      `Approved ${lastExecutedSignal} on ${targetDay.dayName} (${targetDay.date}). Cycle: ${cycleAfter}`,
    );

    closeConfirmationPopup();
    updateDashboardUI(currentForecast, currentModeLabel, false);
  });

  // Popup NO Button -> Keep Red LED ON + Log Skip + Notify Admin
  document.getElementById("btnModalNo").addEventListener("click", () => {
    if (!pendingDecision) return;
    const { targetDay } = pendingDecision;

    lastExecutedSignal = "NO_SIGNAL (IDLE)";
    document.getElementById("signalText").textContent = lastExecutedSignal;
    document.getElementById("signalText").className =
      "text-xl font-extrabold font-mono mt-2 text-rose-400";
    document.getElementById("cleaningMethodText").textContent =
      "User declined cleaning (Idle)";

    sendToUserArduino(lastExecutedSignal);
    addHistoryRecord(targetDay, "DECLINED (SKIPPED)", getActiveCycleLabel());
    sendAdminEvent(
      "USER_ACTION",
      `Declined cleaning on ${targetDay.dayName} (${targetDay.date})`,
    );

    closeConfirmationPopup();
  });

  // Complaint Form -> Sends RED alert to Admin Arduino over MQTT
  document.getElementById("complaintForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const category = document.getElementById("complaintCategory").value;
    const message = document.getElementById("complaintMessage").value.trim();
    sendAdminEvent("COMPLAINT", message, { category });
    document.getElementById("complaintMessage").value = "";
    alert("Complaint sent to Admin Dashboard & Admin Arduino!");
  });

  document.getElementById("btnClearHistory").addEventListener("click", () => {
    localStorage.removeItem("pv_cleaning_history");
    renderHistoryTable();
  });

  handleLiveMode();
});
