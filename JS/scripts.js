// Connect to HiveMQ Public WebSocket Broker (matches Wokwi ESP32 topic)
const MQTT_TOPIC = "ttu/pv-cleaning/gw-tafila-01/command";
const mqttClient = mqtt.connect("wss://broker.hivemq.com:8884/mqtt");

function publishHardwareCommand(signal) {
  if (mqttClient && mqttClient.connected) {
    mqttClient.publish(MQTT_TOPIC, signal);
    console.log("MQTT Published ->", MQTT_TOPIC, ":", signal);
  } else {
    console.warn("MQTT not connected yet, skipped:", signal);
  }
}

mqttClient.on("connect", () => {
  console.log("Web Dashboard connected to MQTT Bridge");
  if (currentForecast.length > 0) {
    const decision = evaluateWeatherDecision(currentForecast, selectedDayIndex);
    publishHardwareCommand(decision.signal);
  }
});

let currentMode = "LIVE";
let currentModeLabel = "LIVE API (OPEN-METEO)";
let currentForecast = [];
let selectedDayIndex = 0;

function appendGatewayLog(decision, targetDay) {
  const consoleEl = document.getElementById("signalConsole");
  const now = new Date().toLocaleTimeString();
  const payload = JSON.stringify({
    gatewayId: "GW-TAFILA-01",
    inspectedDay: `${targetDay.dayName} (${targetDay.date})`,
    scheduleRule: "SUN-TUE-THU",
    rainProb: `${targetDay.rainProb}%`,
    command: decision.signal,
    nextWashDate: decision.nextDate,
  });

  const line = document.createElement("div");
  line.innerHTML = `<span class="text-slate-500">[${now}]</span> <span class="text-sky-400">TX &gt;</span> ${payload}`;
  consoleEl.prepend(line);
}

function renderForecastStrip(forecast) {
  const stripEl = document.getElementById("forecastStrip");
  stripEl.innerHTML = "";

  let pendingShift = false;

  forecast.forEach((day, idx) => {
    const scheduled = isScheduledDay(day);
    let badgeText = "OFF DAY";
    let badgeClass = "bg-slate-800 text-slate-400";
    let icon = "📅";

    if (scheduled) {
      if (day.rainProb >= 80) {
        badgeText = "RAIN SKIP";
        badgeClass = "bg-rose-500/20 text-rose-300";
        icon = "🌧️";
        pendingShift = true;
      } else if (day.rainProb >= 20) {
        badgeText = "WATCH";
        badgeClass = "bg-amber-500/20 text-amber-300";
        icon = "⛅";
      } else if (day.dustLevel === "HIGH") {
        badgeText = pendingShift ? "SHIFTED WET" : "WET WASH";
        badgeClass = "bg-emerald-500/20 text-emerald-300";
        icon = "🌤️";
        pendingShift = false;
      } else {
        badgeText = pendingShift ? "SHIFTED DRY" : "DRY CLEAN";
        badgeClass = "bg-indigo-500/20 text-indigo-300";
        icon = "☀️";
        pendingShift = false;
      }
    } else if (day.rainProb >= 80) {
      icon = "🌧️";
    } else {
      icon = "☀️";
    }

    const tile = document.createElement("div");
    tile.className = `day-tile ${idx === selectedDayIndex ? "selected" : ""}`;
    tile.innerHTML = `
      <div class="flex items-center justify-between text-[11px] font-mono ${scheduled ? "text-sky-400 font-bold" : "text-slate-500"}">
        <span>${day.dayName} ${day.date.slice(5)}</span>
        <span>${icon}</span>
      </div>
      <div class="text-base font-bold text-white mt-1">${day.rainProb}% <span class="text-xs font-normal text-slate-400">rain</span></div>
      <div class="text-[11px] text-slate-400 mt-0.5">${day.tempC}°C • ${day.windKmh}km/h</div>
      <div class="mt-2 text-[10px] font-bold text-center py-0.5 px-1 rounded ${badgeClass}">${badgeText}</div>
    `;

    // Clicking any day updates the top 4 KPI cards, the 24h XY plot, and the gateway log
    tile.addEventListener("click", () => {
      selectedDayIndex = idx;
      updateDashboardUI(currentForecast, currentModeLabel);
    });

    stripEl.appendChild(tile);
  });
}

function syncEditorSlider() {
  if (!currentForecast[selectedDayIndex]) return;
  const day = currentForecast[selectedDayIndex];
  document.getElementById("editingDayLabel").textContent =
    `Edit ${day.dayName} (${day.date.slice(5)}):`;
  document.getElementById("rainSlider").value = day.rainProb;
  document.getElementById("rainSliderVal").textContent = `${day.rainProb}%`;
}

function updateDashboardUI(forecast, modeLabel) {
  currentForecast = forecast;
  currentModeLabel = modeLabel;

  const decision = evaluateWeatherDecision(forecast, selectedDayIndex);
  const selectedDay = forecast[selectedDayIndex] || forecast[0];
  const dayPrefix =
    selectedDayIndex === 0
      ? "Today"
      : `${selectedDay.dayName} (${selectedDay.date.slice(5)})`;

  document.getElementById("modeBadge").textContent = modeLabel;
  document.getElementById("lastSyncTime").textContent =
    new Date().toLocaleTimeString();
  document.getElementById("decisionText").textContent = decision.action;
  document.getElementById("reasonText").textContent = decision.reason;

  const signalEl = document.getElementById("signalText");
  signalEl.textContent = decision.signal;
  signalEl.className = `text-xl font-extrabold font-mono mt-2 ${decision.signalColor}`;

  document.getElementById("cleaningMethodText").textContent =
    `Method: ${decision.method}`;
  document.getElementById("nextDateText").textContent = decision.nextDate;
  document.getElementById("waterSavedText").textContent =
    `${decision.waterSavedLiters} Liters Saved`;
  document.getElementById("todayMetricsText").textContent =
    `${dayPrefix}: ${selectedDay.tempC}°C • ${selectedDay.windKmh} km/h • Dust: ${selectedDay.dustLevel}`;

  syncEditorSlider();
  renderForecastStrip(forecast);
  renderDashboardCharts(forecast, selectedDayIndex);
  appendGatewayLog(decision, selectedDay);
  publishHardwareCommand(decision.signal); // Sends START_WET_CLEAN, START_DRY_CLEAN, or NO_SIGNAL to Wokwi
}

async function handleLiveMode() {
  currentMode = "LIVE";
  selectedDayIndex = 0;
  try {
    const liveForecast = await fetchLiveForecast();
    updateDashboardUI(liveForecast, "LIVE API (OPEN-METEO)");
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
  updateDashboardUI(dummyForecast, label);
}

document.addEventListener("DOMContentLoaded", () => {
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
      handleDummyMode(5, "HIGH", "SIMULATION: DUSTY CLEAR (5%)"),
    );
  document
    .getElementById("btnDry")
    .addEventListener("click", () =>
      handleDummyMode(10, "MODERATE", "SIMULATION: LIGHT DUST (10%)"),
    );

  document.getElementById("rainSlider").addEventListener("input", (e) => {
    const newVal = parseInt(e.target.value, 10);
    currentMode = "CUSTOM OVERRIDE";
    const targetDay = currentForecast[selectedDayIndex];
    targetDay.rainProb = newVal;
    targetDay.dustLevel = newVal >= 60 ? "LOW" : "HIGH";
    targetDay.hourly = generateDummyHourly(
      newVal,
      targetDay.tempC,
      targetDay.windKmh,
    );
    updateDashboardUI(currentForecast, "MANUAL SANDBOX OVERRIDE");
  });

  document.getElementById("btnClearLog").addEventListener("click", () => {
    document.getElementById("signalConsole").innerHTML = "";
  });

  handleLiveMode();

  setInterval(() => {
    if (currentMode === "LIVE") {
      handleLiveMode();
    }
  }, 60000);
});
