// Verify admin access
const activeAdmin = JSON.parse(
  localStorage.getItem("pv_current_user") || "null",
);
if (!activeAdmin || activeAdmin.role !== "admin") {
  window.location.href = "index.html";
}

const ADMIN_EVENTS_TOPIC = "ttu/pv-cleaning/admin/events";
const mqttClient = mqtt.connect("wss://broker.hivemq.com:8884/mqtt");

let adminPort = null;
let adminWriter = null;
let actionCount = 0;
let complaintCount = 0;

async function connectAdminArduino() {
  if (!("serial" in navigator)) {
    alert(
      "Web Serial API requires Google Chrome or Edge on localhost or HTTPS (GitHub Pages).",
    );
    return;
  }
  try {
    adminPort = await navigator.serial.requestPort();
    await adminPort.open({ baudRate: 9600 });
    const encoder = new TextEncoderStream();
    encoder.readable.pipeTo(adminPort.writable);
    adminWriter = encoder.writable.getWriter();

    const btn = document.getElementById("btnAdminArduino");
    btn.textContent = "Admin Arduino Connected ✓";
    btn.classList.replace("bg-teal-600", "bg-emerald-600");
    sendToAdminArduino("ADMIN_IDLE");
  } catch (err) {
    console.error("Admin Arduino USB Error:", err);
  }
}

async function sendToAdminArduino(signal) {
  updateAdminLedUI(signal);
  if (!adminWriter) return;
  try {
    await adminWriter.write(signal + "\n");
  } catch (err) {
    console.error("Admin USB write failed:", err);
  }
}

function updateAdminLedUI(signal) {
  const g = document.getElementById("admLedGreen");
  const b = document.getElementById("admLedBlue");
  const r = document.getElementById("admLedRed");
  const label = document.getElementById("adminSignalLabel");

  g.className = "led-dot bg-slate-700";
  b.className = "led-dot bg-slate-700";
  r.className = "led-dot bg-slate-700";

  label.textContent = signal;
  if (signal === "ADMIN_COMPLAINT") {
    r.className = "led-dot bg-rose-500 shadow-[0_0_8px_#f43f5e]";
    label.className = "font-mono font-extrabold text-rose-400";
  } else if (signal === "ADMIN_USER_ACTION") {
    b.className = "led-dot bg-blue-500 shadow-[0_0_8px_#3b82f6]";
    label.className = "font-mono font-extrabold text-blue-400";
  } else {
    g.className = "led-dot bg-emerald-500 shadow-[0_0_8px_#10b981]";
    label.className = "font-mono font-extrabold text-emerald-400";
  }
}

mqttClient.on("connect", () => {
  const badge = document.getElementById("adminMqttBadge");
  badge.textContent = "MQTT: LISTENING";
  badge.className =
    "px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30";
  mqttClient.subscribe(ADMIN_EVENTS_TOPIC);
});

mqttClient.on("message", (topic, message) => {
  if (topic !== ADMIN_EVENTS_TOPIC) return;
  try {
    const evt = JSON.parse(message.toString());
    handleIncomingEvent(evt);
  } catch (err) {
    console.error("Invalid MQTT payload:", err);
  }
});

function handleIncomingEvent(evt) {
  document.getElementById("adminLastUser").textContent = evt.user || "User";
  document.getElementById("adminLastEvent").textContent =
    `${evt.timestamp} • ${evt.details}`;

  const eventsList = document.getElementById("eventsList");
  if (eventsList.textContent.includes("Waiting for user"))
    eventsList.innerHTML = "";

  if (evt.type === "COMPLAINT") {
    complaintCount++;
    document.getElementById("adminComplaintCount").textContent = complaintCount;
    sendToAdminArduino("ADMIN_COMPLAINT"); // RED LED ON

    const compList = document.getElementById("complaintsList");
    if (compList.textContent.includes("No complaints")) compList.innerHTML = "";

    const card = document.createElement("div");
    card.className =
      "p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs";
    card.innerHTML = `
      <div class="flex justify-between font-bold text-rose-300 mb-1">
        <span>${evt.category || "Complaint"} — ${evt.user}</span>
        <span class="font-mono text-[10px] text-slate-400">${evt.timestamp}</span>
      </div>
      <div class="text-slate-200">${evt.details}</div>
      <div class="text-[10px] text-slate-400 mt-1">Site: ${evt.site}</div>
    `;
    compList.prepend(card);
  } else {
    actionCount++;
    document.getElementById("adminActionCount").textContent = actionCount;
    sendToAdminArduino("ADMIN_USER_ACTION"); // BLUE LED ON

    const row = document.createElement("div");
    row.className =
      "p-2.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-200";
    row.innerHTML = `<span class="text-slate-500">[${evt.timestamp}]</span> <span class="text-sky-400 font-bold">${evt.user}</span> — ${evt.details}`;
    eventsList.prepend(row);
  }
}

async function loadAdminWeather() {
  try {
    const res = await fetch(
      "https://api.open-meteo.com/v1/forecast?latitude=30.8375&longitude=35.6044&current=temperature_2m,precipitation,wind_speed_10m&timezone=auto",
    );
    const json = await res.json();
    document.getElementById("adminWeatherTemp").textContent =
      `${Math.round(json.current.temperature_2m)}°C`;
    document.getElementById("adminWeatherDetail").textContent =
      `Rain: ${json.current.precipitation} mm • Wind: ${Math.round(json.current.wind_speed_10m)} km/h`;
  } catch {
    document.getElementById("adminWeatherTemp").textContent = "Offline";
  }
}

function renderAdminForecastStrip(forecast) {
  const strip = document.getElementById("adminForecastStrip");
  if (!strip) return;

  const today = forecast[0];
  document.getElementById("adminWeatherTemp").textContent = `${today.tempC}°C`;
  document.getElementById("adminWeatherDetail").textContent =
    `Rain: ${today.rainProb}% • Wind: ${today.windKmh} km/h • Dust: ${today.dustPct ?? 0}%`;

  strip.innerHTML = forecast
    .map((day) => {
      let badge = "CLEAR";
      let badgeCls = "bg-emerald-500/20 text-emerald-300";
      if (day.rainProb >= 80) {
        badge = "STORMY";
        badgeCls = "bg-rose-500/20 text-rose-300";
      } else if (day.dustLevel === "HIGH") {
        badge = "DUSTY";
        badgeCls = "bg-amber-500/25 text-amber-300";
      } else if (day.rainProb >= 20) {
        badge = "WATCH";
        badgeCls = "bg-sky-500/20 text-sky-300";
      }

      return `
        <div class="day-tile">
          <div class="flex justify-between text-[11px] font-mono text-sky-400 font-bold">
            <span>${day.dayName}</span>
            <span>${day.date.slice(5)}</span>
          </div>
          <div class="text-base font-bold text-white mt-1">${day.tempC}°C</div>
          <div class="text-[11px] text-slate-300">Rain: ${day.rainProb}%</div>
          <div class="text-[11px] text-slate-300">Wind: ${day.windKmh} km/h</div>
          <div class="text-[10px] text-amber-300">Dust: ${day.dustPct ?? 0}%</div>
          <div class="mt-2 text-[10px] font-bold text-center py-0.5 rounded ${badgeCls}">${badge}</div>
        </div>
      `;
    })
    .join("");
}

async function loadAdminLiveWeather() {
  try {
    const liveForecast = await fetchLiveForecast();
    renderAdminForecastStrip(liveForecast);
  } catch {
    document.getElementById("adminWeatherTemp").textContent = "Offline";
  }
}

document.addEventListener("DOMContentLoaded", () => {
  document
    .getElementById("btnAdminArduino")
    .addEventListener("click", connectAdminArduino);
  document
    .getElementById("btnResetAdminLed")
    .addEventListener("click", () => sendToAdminArduino("ADMIN_IDLE"));

  document.getElementById("btnLogout").addEventListener("click", async () => {
    try {
      if (adminWriter) {
        await adminWriter.close();
      }
      if (adminPort) {
        await adminPort.close();
      }
    } catch {}
    localStorage.removeItem("pv_current_user");
    window.location.href = "index.html";
  });

  document
    .getElementById("admBtnLive")
    .addEventListener("click", loadAdminLiveWeather);
  document.getElementById("admBtnStorm").addEventListener("click", () => {
    renderAdminForecastStrip(buildDummyForecast(90, "LOW"));
  });
  document.getElementById("admBtnDusty").addEventListener("click", () => {
    renderAdminForecastStrip(buildDummyForecast(5, "HIGH"));
  });

  document
    .getElementById("btnClearComplaints")
    .addEventListener("click", () => {
      complaintCount = 0;
      document.getElementById("adminComplaintCount").textContent = "0";
      document.getElementById("complaintsList").innerHTML =
        `<div class="text-xs text-slate-500 text-center py-6">No complaints received. System normal.</div>`;
      sendToAdminArduino("ADMIN_IDLE");
    });

  document.getElementById("btnClearEvents").addEventListener("click", () => {
    actionCount = 0;
    document.getElementById("adminActionCount").textContent = "0";
    document.getElementById("eventsList").innerHTML =
      `<div class="text-slate-500 text-center py-6">Waiting for user actions over MQTT...</div>`;
  });

  loadAdminLiveWeather();
});
