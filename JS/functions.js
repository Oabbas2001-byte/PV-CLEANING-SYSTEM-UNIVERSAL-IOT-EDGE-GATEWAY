// Exact coordinates for Al Ayes, Tafila, Jordan
const LATITUDE = 30.8346;
const LONGITUDE = 35.6437;
const SITE_LABEL = "Al Ayes, Tafila (30.83°N, 35.64°E)";
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Adaptive cycle start day (default: 0 = Sunday -> Sun, Tue, Thu)
let cycleStartDay = parseInt(localStorage.getItem("pv_cycle_start") ?? "0", 10);

function getActiveCycleWeekdays() {
  return [cycleStartDay % 7, (cycleStartDay + 2) % 7, (cycleStartDay + 4) % 7];
}

function getActiveCycleLabel() {
  return getActiveCycleWeekdays()
    .map((d) => DAY_NAMES[d])
    .join(" • ");
}

function shiftCycleToDay(newStartDayOfWeek) {
  cycleStartDay = newStartDayOfWeek % 7;
  localStorage.setItem("pv_cycle_start", String(cycleStartDay));
  return getActiveCycleLabel();
}

function isScheduledDay(dayObj) {
  return getActiveCycleWeekdays().includes(dayObj.dayOfWeek);
}

/**
 * Fetches live 10-day forecast (starting today -> +10 days) for Al Ayes, Tafila
 * Includes Temperature (°C), Rain %, Wind Speed (km/h), and Dust % (estimated or live)
 */
async function fetchLiveForecast() {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${LATITUDE}&longitude=${LONGITUDE}&daily=temperature_2m_max,precipitation_probability_max,wind_speed_10m_max&hourly=temperature_2m,precipitation_probability,wind_speed_10m&forecast_days=10&timezone=Asia%2FAmman`;
  const response = await fetch(url);
  if (!response.ok) throw new Error("Failed to fetch live weather stream");

  const json = await response.json();
  return json.daily.time.map((date, idx) => {
    const startHourIdx = idx * 24;
    const hourly24 = [];

    for (let h = 0; h < 24; h++) {
      const i = startHourIdx + h;
      hourly24.push({
        hour: `${String(h).padStart(2, "0")}:00`,
        tempC: Math.round(json.hourly.temperature_2m[i] ?? 20),
        rainProb: json.hourly.precipitation_probability[i] ?? 0,
        windKmh: Math.round(json.hourly.wind_speed_10m[i] ?? 10),
      });
    }

    const wind = Math.round(json.daily.wind_speed_10m_max[idx] ?? 12);
    const rainProb = json.daily.precipitation_probability_max[idx] ?? 0;

    // Derive realistic Dust % from rain probability & wind speed
    const dustPct =
      rainProb >= 70
        ? Math.max(5, 18 - Math.round(rainProb / 10))
        : Math.min(
            95,
            Math.max(15, Math.round(wind * 2.1 + (100 - rainProb) * 0.2)),
          );
    const dustLevel =
      dustPct >= 65 ? "HIGH" : dustPct >= 35 ? "MODERATE" : "LOW";

    return {
      date,
      dayOfWeek: new Date(`${date}T00:00:00`).getDay(),
      dayName: new Date(`${date}T00:00:00`).toLocaleDateString("en-US", {
        weekday: "short",
      }),
      tempC: Math.round(json.daily.temperature_2m_max[idx]),
      rainProb,
      windKmh: wind,
      dustPct,
      dustLevel,
      hourly: hourly24,
    };
  });
}

function generateDummyHourly(peakRain, baseTemp, peakWind) {
  return Array.from({ length: 24 }, (_, h) => {
    const tempOffset = Math.round(Math.sin(((h - 8) / 24) * 2 * Math.PI) * 5);
    const stormFactor = Math.max(0.2, Math.sin((h / 23) * Math.PI));
    const hourRain = Math.min(
      100,
      Math.max(0, Math.round(peakRain * stormFactor)),
    );
    const hourWind = Math.max(
      4,
      Math.round(peakWind * (0.6 + 0.4 * stormFactor)),
    );

    return {
      hour: `${String(h).padStart(2, "0")}:00`,
      tempC: baseTemp + tempOffset,
      rainProb: hourRain,
      windKmh: hourWind,
    };
  });
}

/**
 * Generates 10-day forward dummy datasets (e.g., today -> +9 days) for Stormy / Dusty testing
 */
function buildDummyForecast(todayRainProb, customDust = "HIGH") {
  return Array.from({ length: 10 }, (_, idx) => {
    const dateObj = new Date();
    dateObj.setDate(dateObj.getDate() + idx);
    const dateStr = dateObj.toISOString().split("T")[0];
    const dayOfWeek = dateObj.getDay();
    const dayName = dateObj.toLocaleDateString("en-US", { weekday: "short" });

    let prob = 8;
    let dust = "MODERATE";
    let dustPct = 40;
    let wind = 14;

    if (idx === 0) {
      prob = todayRainProb;
      dust = customDust;
      wind = todayRainProb >= 80 ? 38 : customDust === "HIGH" ? 29 : 12;
      dustPct =
        customDust === "HIGH" ? 88 : customDust === "MODERATE" ? 45 : 12;
    } else if (idx === 1 && todayRainProb >= 80) {
      prob = 85;
      dust = "LOW";
      dustPct = 10;
      wind = 32;
    } else if (customDust === "HIGH" && idx === 2) {
      prob = 5;
      dust = "HIGH";
      dustPct = 82;
      wind = 27;
    }

    const baseTemp = 23 - Math.round(prob / 15);
    return {
      date: dateStr,
      dayOfWeek,
      dayName,
      tempC: baseTemp,
      rainProb: prob,
      windKmh: wind,
      dustPct,
      dustLevel: dust,
      hourly: generateDummyHourly(prob, baseTemp, wind),
    };
  });
}

/**
 * Evaluates system recommendation WITHOUT auto-triggering cleaning.
 * Returns needsApproval: true when user confirmation (Yes/No popup) is needed.
 */
function evaluateWeatherDecision(forecast, selectedIndex = 0) {
  const targetDay = forecast[selectedIndex] || forecast[0];
  const dayIsScheduled = isScheduledDay(targetDay);
  const activeCycle = getActiveCycleLabel();
  const dayLabel =
    selectedIndex === 0
      ? `Today (${targetDay.dayName})`
      : `${targetDay.dayName} (${targetDay.date.slice(5)})`;

  const abortDaysCount = forecast.filter(
    (d) => isScheduledDay(d) && d.rainProb >= 80,
  ).length;
  const dryDaysCount = forecast.filter(
    (d) => isScheduledDay(d) && d.rainProb < 20 && d.dustLevel !== "HIGH",
  ).length;
  const waterSavedLiters = abortDaysCount * 45 + dryDaysCount * 30;

  const findNextValidSlot = (startIdx) =>
    forecast
      .slice(startIdx)
      .find((d) => isScheduledDay(d) && d.rainProb < 20) ||
    forecast.slice(startIdx).find((d) => d.rainProb < 20);

  // Case 1: Heavy rain (>= 80%)
  if (targetDay.rainProb >= 80) {
    const nextSlot = findNextValidSlot(selectedIndex + 1);
    return {
      action: "RAIN SKIP & HOLD",
      recommendedSignal: "NO_SIGNAL (HOLD)",
      signalColor: "text-rose-400",
      method: "Skipped (Rain ≥ 80%)",
      nextDate: nextSlot ? `${nextSlot.dayName} ${nextSlot.date}` : activeCycle,
      waterSavedLiters,
      needsApproval: false,
      willShiftCycle: false,
      reason: `${dayLabel} has ${targetDay.rainProb}% rain probability. Cleaning skipped to conserve water.`,
    };
  }

  // Case 2: Uncertain weather (20% - 79%)
  if (targetDay.rainProb >= 20) {
    return {
      action: "MONITOR & WAIT",
      recommendedSignal: "STANDBY_WATCH",
      signalColor: "text-amber-400",
      method: "Watching Hourly Rain Trend",
      nextDate: `${targetDay.dayName} ${targetDay.date} (Pending)`,
      waterSavedLiters,
      needsApproval: false,
      willShiftCycle: false,
      reason: `${dayLabel} is in the 20–79% watch zone (${targetDay.rainProb}%). Waiting for forecast to stabilize.`,
    };
  }

  // Case 3: Off-schedule day, BUT very dusty (HIGH) -> Recommend emergency clean + cycle shift!
  if (!dayIsScheduled && targetDay.dustLevel === "HIGH") {
    return {
      action: "DUSTY OFF-DAY: CLEAN?",
      recommendedSignal: "START_WET_CLEAN",
      signalColor: "text-amber-300",
      method: "Wet Wash (Will Shift Cycle)",
      nextDate: `Shift to ${targetDay.dayName}-Cycle`,
      waterSavedLiters,
      needsApproval: true,
      willShiftCycle: true,
      reason: `${dayLabel} is off-schedule (${activeCycle}), but Dust is HIGH. Approve cleaning to shift your entire future cycle.`,
    };
  }

  // Case 4: Normal Off-schedule day
  if (!dayIsScheduled) {
    const nextSlot = findNextValidSlot(selectedIndex + 1);
    return {
      action: "STANDBY (OFF-SCHEDULE)",
      recommendedSignal: "NO_SIGNAL (IDLE)",
      signalColor: "text-slate-400",
      method: `Cycle: ${activeCycle}`,
      nextDate: nextSlot ? `${nextSlot.dayName} ${nextSlot.date}` : activeCycle,
      waterSavedLiters,
      needsApproval: false,
      willShiftCycle: false,
      reason: `${dayLabel} is an off-schedule day under your current cycle (${activeCycle}).`,
    };
  }

  // Case 5: Scheduled clear day (< 20% rain) -> Ask user Yes/No before cleaning
  const isHeavyDust = targetDay.dustLevel === "HIGH";
  return {
    action: isHeavyDust ? "SUGGEST WET WASH" : "SUGGEST DRY BRUSH",
    recommendedSignal: isHeavyDust ? "START_WET_CLEAN" : "START_DRY_CLEAN",
    signalColor: isHeavyDust ? "text-emerald-400" : "text-indigo-400",
    method: isHeavyDust
      ? "Water Spray + Rotary Brush"
      : "Waterless Dry Rotary Brush",
    nextDate: `${targetDay.dayName} ${targetDay.date}`,
    waterSavedLiters,
    needsApproval: true,
    willShiftCycle: false,
    reason: `Scheduled ${dayLabel} is clear (${targetDay.rainProb}% rain). Waiting for your Yes/No confirmation to start.`,
  };
}
