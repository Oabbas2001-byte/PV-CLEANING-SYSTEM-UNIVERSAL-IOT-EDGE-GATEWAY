let xyChartInstance = null;
let pieChartInstance = null;

function renderDashboardCharts(forecast) {
  renderXYPlot(forecast);
  renderPieChart(forecast);
}

function renderXYPlot(forecast) {
  const ctx = document.getElementById("xyChart").getContext("2d");
  const labels = forecast.map(d => d.date.slice(5));
  const rainData = forecast.map(d => d.rainProb);
  const tempData = forecast.map(d => d.tempC);
  const windData = forecast.map(d => d.windKmh);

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
          borderRadius: 6,
          yAxisID: "y"
        },
        {
          label: "Max Temp (°C)",
          data: tempData,
          type: "line",
          borderColor: "#fb923c",
          backgroundColor: "#fb923c",
          borderWidth: 2.5,
          pointRadius: 4,
          tension: 0.35,
          yAxisID: "y1"
        },
        {
          label: "Wind Speed (km/h)",
          data: windData,
          type: "line",
          borderColor: "#a78bfa",
          backgroundColor: "#a78bfa",
          borderDash: [4, 4],
          borderWidth: 2,
          pointRadius: 3,
          tension: 0.35,
          yAxisID: "y1"
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { labels: { color: "#cbd5e1", font: { size: 11 } } }
      },
      scales: {
        x: {
          ticks: { color: "#94a3b8" },
          grid: { color: "rgba(51, 65, 85, 0.3)" }
        },
        y: {
          beginAtZero: true,
          max: 100,
          position: "left",
          ticks: { color: "#38bdf8" },
          grid: { color: "rgba(51, 65, 85, 0.3)" },
          title: { display: true, text: "Rain %", color: "#38bdf8" }
        },
        y1: {
          beginAtZero: true,
          position: "right",
          ticks: { color: "#fb923c" },
          grid: { drawOnChartArea: false },
          title: { display: true, text: "Temp °C / Wind km/h", color: "#fb923c" }
        }
      }
    }
  });
}

function renderPieChart(forecast) {
  const ctx = document.getElementById("pieChart").getContext("2d");

  const wetDays = forecast.filter(d => d.rainProb < 20 && d.dustLevel === "HIGH").length;
  const dryDays = forecast.filter(d => d.rainProb < 20 && d.dustLevel !== "HIGH").length;
  const watchDays = forecast.filter(d => d.rainProb >= 20 && d.rainProb < 80).length;
  const skipDays = forecast.filter(d => d.rainProb >= 80).length;

  if (pieChartInstance) pieChartInstance.destroy();

  pieChartInstance = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels: ["Wet Wash (<20%)", "Dry Brush (<20%)", "Watch Mode (20–79%)", "Rain Abort (≥80%)"],
      datasets: [
        {
          data: [wetDays, dryDays, watchDays, skipDays],
          backgroundColor: ["#10b981", "#6366f1", "#f59e0b", "#f43f5e"],
          borderColor: "#0f172a",
          borderWidth: 3
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "60%",
      plugins: {
        legend: {
          position: "bottom",
          labels: { color: "#cbd5e1", padding: 12, font: { size: 11 } }
        }
      }
    }
  });
}