const LATITUDE = 30.8375;
const LONGITUDE = 35.6044;
const SCHEDULED_WEEKDAYS = [0, 2, 4]; // 0 = Sunday, 2 = Tuesday, 4 = Thursday

async function fetchLiveForecast() {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${LATITUDE}&longitude=${LONGITUDE}&daily=temperature_2m_max,precipitation_probability_max,wind_speed_10m_max&hourly=temperature_2m,precipitation_probability,wind_speed_10m&forecast_days=10&timezone=auto`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error("Failed to fetch live weather stream");
  }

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
    const dustLevel = rainProb >= 60 ? "LOW" : wind >= 25 ? "HIGH" : "MODERATE";

    return {
      date,
      dayOfWeek: new Date(`${date}T00:00:00`).getDay(),
      dayName: new Date(`${date}T00:00:00`).toLocaleDateString("en-US", {
        weekday: "short",
      }),
      tempC: Math.round(json.daily.temperature_2m_max[idx]),
      rainProb,
      windKmh: wind,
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

function buildDummyForecast(todayRainProb, customDust = "HIGH") {
  return Array.from({ length: 10 }, (_, idx) => {
    const dateObj = new Date();
    dateObj.setDate(dateObj.getDate() + idx);
    const dateStr = dateObj.toISOString().split("T")[0];
    const dayOfWeek = dateObj.getDay();
    const dayName = dateObj.toLocaleDateString("en-US", { weekday: "short" });

    let prob = 8;
    let dust = "MODERATE";
    let wind = 14;

    if (idx === 0) {
      prob = todayRainProb;
      dust = customDust;
      wind = todayRainProb >= 80 ? 34 : customDust === "HIGH" ? 26 : 12;
    } else if (idx === 1 && todayRainProb >= 80) {
      prob = 85;
      dust = "LOW";
      wind = 30;
    }

    const baseTemp = 23 - Math.round(prob / 15);
    return {
      date: dateStr,
      dayOfWeek,
      dayName,
      tempC: baseTemp,
      rainProb: prob,
      windKmh: wind,
      dustLevel: dust,
      hourly: generateDummyHourly(prob, baseTemp, wind),
    };
  });
}

function isScheduledDay(dayObj) {
  return SCHEDULED_WEEKDAYS.includes(dayObj.dayOfWeek);
}

/**
 * Evaluates decision specifically for the clicked day (selectedIndex)
 */
function evaluateWeatherDecision(forecast, selectedIndex = 0) {
  const targetDay = forecast[selectedIndex] || forecast[0];
  const dayIsScheduled = isScheduledDay(targetDay);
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

  // Check if an earlier Sun/Tue/Thu rained out and shifted onto targetDay
  const hasPendingShift = forecast
    .slice(0, selectedIndex)
    .some((d) => isScheduledDay(d) && d.rainProb >= 80);

  // Find next valid Sun/Tue/Thu slot starting after selectedIndex
  const findNextValidSlot = (startIdx) =>
    forecast
      .slice(startIdx)
      .find((d) => isScheduledDay(d) && d.rainProb < 20) ||
    forecast.slice(startIdx).find((d) => d.rainProb < 20);

  // Case A: Selected day is NOT Sun, Tue, or Thu
  if (!dayIsScheduled) {
    const nextSlot = findNextValidSlot(selectedIndex + 1);
    return {
      action: "STANDBY (OFF-SCHEDULE)",
      signal: "NO_SIGNAL (IDLE)",
      signalColor: "text-slate-400",
      method: "Schedule: Sun • Tue • Thu Only",
      nextDate: nextSlot
        ? `${nextSlot.dayName} ${nextSlot.date}`
        : "Next Sun/Tue/Thu",
      waterSavedLiters,
      reason: `${dayLabel} is an off-schedule day. Routine cleaning runs strictly on Sunday, Tuesday, and Thursday unless shifted by rain.`,
    };
  }

  // Case B: Selected day IS Sun/Tue/Thu, Rain >= 80% -> Skip & Shift
  if (targetDay.rainProb >= 80) {
    const nextSlot = findNextValidSlot(selectedIndex + 1);
    return {
      action: "RAIN SKIP & SHIFT",
      signal: "NO_SIGNAL (HOLD)",
      signalColor: "text-rose-400",
      method: "Skipped (Rain ≥ 80%)",
      nextDate: nextSlot
        ? `${nextSlot.dayName} ${nextSlot.date}`
        : "Next Clear Sun/Tue/Thu",
      waterSavedLiters,
      reason: `${dayLabel} wash canceled due to ${targetDay.rainProb}% rain. Shifted to ${nextSlot ? `${nextSlot.dayName} (${nextSlot.date})` : "next low-rain slot"}.`,
    };
  }

  // Case C: Selected day IS Sun/Tue/Thu, Rain 20% - 79% -> Monitor Hourly
  if (targetDay.rainProb >= 20) {
    return {
      action: "MONITOR & WAIT",
      signal: "STANDBY_WATCH",
      signalColor: "text-amber-400",
      method: "Watching Hourly Rain Trend",
      nextDate: `${targetDay.dayName} ${targetDay.date} (Pending)`,
      waterSavedLiters,
      reason: `${dayLabel} has ${targetDay.rainProb}% rain probability (20–79% watch zone). Monitoring hourly forecast before deciding.`,
    };
  }

  // Case D: Wind Safety Lock (> 40 km/h)
  if (targetDay.windKmh > 40) {
    return {
      action: "WIND SAFETY HOLD",
      signal: "SAFETY_LOCK_WIND",
      signalColor: "text-amber-400",
      method: "Locked (Wind > 40 km/h)",
      nextDate: `${targetDay.dayName} ${targetDay.date} (Delayed)`,
      waterSavedLiters,
      reason: `Wind speed on ${dayLabel} is ${targetDay.windKmh} km/h. Robot locked until gusts subside.`,
    };
  }

  // Case E: Clear Sun/Tue/Thu (< 20% rain) -> Execute Cleaning
  const isHeavyDust = targetDay.dustLevel === "HIGH";
  const prefix = hasPendingShift ? "SHIFTED " : "";
  return {
    action: `${prefix}${isHeavyDust ? "EXECUTE WET WASH" : "EXECUTE DRY BRUSH"}`,
    signal: isHeavyDust ? "START_WET_CLEAN" : "START_DRY_CLEAN",
    signalColor: isHeavyDust ? "text-emerald-400" : "text-indigo-400",
    method: isHeavyDust
      ? "Water Spray + Rotary Brush"
      : "Waterless Dry Rotary Brush",
    nextDate: `${targetDay.dayName} ${targetDay.date} (${selectedIndex === 0 ? "Active Now" : "Scheduled"})`,
    waterSavedLiters,
    reason: `${hasPendingShift ? "Rescheduled" : "Scheduled"} ${dayLabel} wash active (${targetDay.rainProb}% rain). Dispatching ${isHeavyDust ? "START_WET_CLEAN" : "START_DRY_CLEAN"}.`,
  };
}
