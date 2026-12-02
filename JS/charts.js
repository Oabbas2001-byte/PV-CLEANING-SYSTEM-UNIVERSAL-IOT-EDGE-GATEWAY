let xyChartInstance = null;
let pieChartInstance = null;

/**
 * Renders the 24-hour XY plot for the selected day and the 10-day schedule donut chart
 */
function renderDashboardCharts(forecast, selectedDayIndex = 0) {
  const selectedDay = forecast[selectedDayIndex] || forecast[0];
  renderHourlyXYPlot(selectedDay);
  renderPieChart(forecast);
}

function renderHourlyXYPlot(dayObj) {
  const ctx = document.getElementById("xyChart").getContext("2d");
  const labels = dayObj.hourly.map((h) => h.hour); // 00:00 to 23:00
  const rainData = dayObj.hourly.map((h) => h.rainProb);
  const tempData = dayObj.hourly.map((h) => h.tempC);
  const windData = dayObj.hourly.map((h) => h.windKmh);

  // Update chart card heading dynamically to show which day's 24h data is displayed
  const chartCard = document.getElementById("xyChart").closest(".glass-card");
  if (chartCard) {
    const titleEl = chartCard.querySelector("h2");
    const subEl = chartCard.querySelector("p");
    if (titleEl)
      titleEl.textContent = `24-Hour Telemetry XY Plot — ${dayObj.dayName} (${dayObj.date})`;
    if (subEl)
      subEl.textContent =
        "Hourly Breakdown (00:00 – 23:00): Rain Probability (%) vs. Temperature (°C) & Wind Speed (km/h)";
  }

  if (xyChartInstance) xyChartInstance.destroy();

  xyChartInstance = new Chart(ctx, {
    type: "bar",
    data: {
      labels,
      datasets: [
        {
          label: "Rain Probability (%)",
          data: rainData,
          backgroundColor: "rgba(56, 189, 248, 0.75)",
          borderColor: "#38bdf8",
          borderWidth: 1,
          borderRadius: 4,
          yAxisID: "y",
        },
        {
          label: "Temperature (°C)",
          data: tempData,
          type: "line",
          borderColor: "#fb923c",
          backgroundColor: "#fb923c",
          borderWidth: 2.5,
          pointRadius: 3,
          tension: 0.35,
          yAxisID: "y1",
        },
        {
          label: "Wind Speed (km/h)",
          data: windData,
          type: "line",
          borderColor: "#a78bfa",
          backgroundColor: "#a78bfa",
          borderDash: [4, 4],
          borderWidth: 2,
          pointRadius: 2.5,
          tension: 0.35,
          yAxisID: "y2",
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { labels: { color: "#cbd5e1", font: { size: 11 } } },
        tooltip: {
          callbacks: {
            label: function (context) {
              const label = context.dataset.label || "";
              const val = context.parsed.y;
              if (label.includes("Rain")) return `${label}: ${val}%`;
              if (label.includes("Temp")) return `${label}: ${val} °C`;
              if (label.includes("Wind")) return `${label}: ${val} km/h`;
              return `${label}: ${val}`;
            },
          },
        },
      },
      scales: {
        x: {
          ticks: {
            color: "#94a3b8",
            maxRotation: 0,
            autoSkip: true,
            maxTicksLimit: 12,
          },
          grid: { color: "rgba(51, 65, 85, 0.3)" },
        },
        y: {
          beginAtZero: true,
          max: 100,
          position: "left",
          ticks: { color: "#38bdf8" },
          grid: { color: "rgba(51, 65, 85, 0.3)" },
          title: { display: true, text: "Rain %", color: "#38bdf8" },
        },
        y1: {
          beginAtZero: true,
          max: 45,
          position: "right",
          ticks: { color: "#fb923c" },
          grid: { drawOnChartArea: false },
          title: { display: true, text: "Temp (°C)", color: "#fb923c" },
        },
        y2: {
          beginAtZero: true,
          max: 80,
          position: "right",
          display: false,
          grid: { drawOnChartArea: false },
        },
      },
    },
  });
}

function renderPieChart(forecast) {
  const ctx = document.getElementById("pieChart").getContext("2d");

  const scheduledDays = forecast.filter((d) => isScheduledDay(d));
  const wetDays = scheduledDays.filter(
    (d) => d.rainProb < 20 && d.dustLevel === "HIGH",
  ).length;
  const dryDays = scheduledDays.filter(
    (d) => d.rainProb < 20 && d.dustLevel !== "HIGH",
  ).length;
  const watchDays = scheduledDays.filter(
    (d) => d.rainProb >= 20 && d.rainProb < 80,
  ).length;
  const skipDays = scheduledDays.filter((d) => d.rainProb >= 80).length;
  const offDays = forecast.length - scheduledDays.length;

  if (pieChartInstance) pieChartInstance.destroy();

  pieChartInstance = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels: [
        "Sun/Tue/Thu Wet Wash",
        "Sun/Tue/Thu Dry Clean",
        "Watch Mode (20–79%)",
        "Rain Abort (≥80%)",
        "Off-Schedule (Mon/Wed/Fri/Sat)",
      ],
      datasets: [
        {
          data: [wetDays, dryDays, watchDays, skipDays, offDays],
          backgroundColor: [
            "#10b981",
            "#6366f1",
            "#f59e0b",
            "#f43f5e",
            "#334155",
          ],
          borderColor: "#0f172a",
          borderWidth: 3,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "60%",
      plugins: {
        legend: {
          position: "bottom",
          labels: { color: "#cbd5e1", padding: 10, font: { size: 10 } },
        },
      },
    },
  });
}
