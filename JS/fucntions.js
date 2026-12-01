const LATITUDE = 30.8375;
const LONGITUDE = 35.6044;

/**
 * Fetches live 10-day weather forecast (Temp, Rain %, Wind Speed) from Open-Meteo
 */
async function fetchLiveForecast() {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${LATITUDE}&longitude=${LONGITUDE}&daily=temperature_2m_max,precipitation_probability_max,wind_speed_10m_max&forecast_days=10&timezone=auto`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error("Failed to fetch live weather stream");
  }

  const json = await response.json();
  return json.daily.time.map((date, idx) => {
    const wind = Math.round(json.daily.wind_speed_10m_max[idx] ?? 12);
    const rainProb = json.daily.precipitation_probability_max[idx] ?? 0;
    // Estimate dust severity from wind speed when rain is low
    const dustLevel = rainProb >= 60 ? "LOW" : wind >= 25 ? "HIGH" : "MODERATE";

    return {
      date,
      tempC: Math.round(json.daily.temperature_2m_max[idx]),
      rainProb,
      windKmh: wind,
      dustLevel,
    };
  });
}

/**
 * Generates realistic 10-day dummy datasets for testing different weather states
 */
function buildDummyForecast(todayRainProb, customDust = "HIGH") {
  return Array.from({ length: 10 }, (_, idx) => {
    const dateObj = new Date();
    dateObj.setDate(dateObj.getDate() + idx);

    let prob = 10;
    let dust = "MODERATE";
    let wind = 14;

    if (idx === 0) {
      prob = todayRainProb;
      dust = customDust;
      wind = todayRainProb >= 80 ? 34 : customDust === "HIGH" ? 26 : 11;
    } else if (idx === 1 && todayRainProb >= 80) {
      prob = 85; // Multi-day storm simulation
      dust = "LOW";
      wind = 30;
    }

    return {
      date: dateObj.toISOString().split("T")[0],
      tempC: 25 - Math.round(prob / 14),
      rainProb: prob,
      windKmh: wind,
      dustLevel: dust,
    };
  });
}

/**
 * Smart Decision Engine: Evaluates Rain %, Wind Speed, and Dust Severity
 */
function evaluateWeatherDecision(forecast) {
  const today = forecast[0];
  const abortDaysCount = forecast.filter((d) => d.rainProb >= 80).length;
  const dryDaysCount = forecast.filter(
    (d) => d.rainProb < 20 && d.dustLevel !== "HIGH",
  ).length;
  // Estimate 45L saved per skipped rainy wash + 30L saved per dry-brush wash
  const waterSavedLiters = abortDaysCount * 45 + dryDaysCount * 30;

  // Rule 1: Rain >= 80% -> Abort & Auto-Reschedule
  if (today.rainProb >= 80) {
    const nextClearDay = forecast.slice(1).find((day) => day.rainProb < 20);
    return {
      action: "ABORT & RESCHEDULE",
      signal: "NO_SIGNAL (HOLD)",
      signalColor: "text-rose-400",
      method: "NONE (Natural Rain Wash)",
      nextDate: nextClearDay ? nextClearDay.date : "Beyond 10 Days",
      waterSavedLiters,
      reason: `Rain probability is ${today.rainProb}% (≥80%). Wash canceled to save water and shifted to ${nextClearDay ? nextClearDay.date : "next clear slot"}.`,
    };
  }

  // Rule 2: Rain 20% - 79% -> Hold & Monitor
  if (today.rainProb >= 20) {
    return {
      action: "HOLD & MONITOR",
      signal: "STANDBY_WATCH",
      signalColor: "text-amber-400",
      method: "STANDBY (Polling Every 15m)",
      nextDate: `${today.date} (Pending)`,
      waterSavedLiters,
      reason: `Uncertain rain probability (${today.rainProb}% in 20–79% watch zone). Holding robot until forecast stabilizes.`,
    };
  }

  // Rule 3: High Wind Safety Lock (> 40 km/h)
  if (today.windKmh > 40) {
    return {
      action: "WIND SAFETY HOLD",
      signal: "SAFETY_LOCK_WIND",
      signalColor: "text-amber-400",
      method: "LOCKED (High Wind Risk)",
      nextDate: `${today.date} (Delayed)`,
      waterSavedLiters,
      reason: `Wind speed is ${today.windKmh} km/h (>40 km/h limit). Robot locked on dock to prevent panel instability.`,
    };
  }

  // Rule 4: Clear Weather (< 20% rain) -> Choose Wet vs Dry Cleaning
  const isHeavyDust = today.dustLevel === "HIGH";
  return {
    action: isHeavyDust ? "EXECUTE WET WASH" : "EXECUTE DRY BRUSH",
    signal: isHeavyDust ? "START_WET_CLEAN" : "START_DRY_CLEAN",
    signalColor: isHeavyDust ? "text-emerald-400" : "text-indigo-400",
    method: isHeavyDust
      ? "Water Spray + Rotary Brush"
      : "Waterless Dry Rotary Brush",
    nextDate: `${today.date} (Active Now)`,
    waterSavedLiters,
    reason: isHeavyDust
      ? `Clear sky (${today.rainProb}% rain) with heavy dust buildup. Dispatching START_WET_CLEAN to Edge Gateway.`
      : `Clear sky (${today.rainProb}% rain) with light dry dust. Dispatching water-saving START_DRY_CLEAN signal.`,
  };
}
