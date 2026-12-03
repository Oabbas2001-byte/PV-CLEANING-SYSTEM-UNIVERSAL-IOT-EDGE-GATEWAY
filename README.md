# ☀️ Smart PV Cleaning System & Universal IoT Edge Gateway

An intelligent, end-to-end solar panel (PV) cleaning and monitoring ecosystem that combines autonomous robotic cleaning, a plug-and-play **Universal IoT Edge Gateway ("The Drive")**, computer vision soiling classification, weather-aware auto-scheduling, and an AI maintenance agent.

Developed as a multidisciplinary Graduation Project at **Tafila Technical University (TTU)** — Faculty of Engineering (2026/2027).

---

## 🚀 Key Features

* **Universal IoT Edge Gateway ("The Drive"):** Connects both our custom cleaning robot (via mDNS/MQTT auto-discovery) and third-party commercial robots or solar inverters (via Modbus RTU/TCP, REST, or Dry-Contact Relays) to a single unified cloud platform.
* **Weather-Driven 10-Day Auto-Scheduler:** Continuously evaluates precipitation forecasts alongside PV power output to automatically trigger dry/wet cleaning cycles, hold in watch mode, or abort and reschedule washes ahead of rain.
* **Computer Vision & Reference Panel Diagnostics:** Compares real-time array output against a clean Reference Panel and uses onboard computer vision to classify dust severity, distinguishing soiling losses from electrical or shading faults.
* **AI Maintenance Agent:** Detects anomalies when panels are clean and weather is clear, alerts field technicians to log issues, tracks recurring fault patterns, and generates diagnostic reports.
* **Multi-Tenant Fleet Dashboard & Mobile App:** Supports individual solar owners (1 robot) and enterprise solar farms (10+ robots) from a shared backend with real-time SignalR telemetry.

---

## 🏗️ System Architecture

```text
[ PV Array & Reference Panel ] ──┐
[ Custom Robot (ESP32-S3)    ] ──┼──► [ Universal Edge Gateway ("The Drive") ] ──► [ ASP.NET Core Web API + SignalR ] ──┬──► [ React Web Dashboard ]
[ Market Robots / Inverters  ] ──┘       (Raspberry Pi + SQLite + Adapters)             (AI Agent & Weather Engine)     └──► [ Mobile App          ]

```

## 📂 Repository Structure

```text
├── index.html              # Task 1: Responsive Weather Intelligence & Auto-Scheduler Dashboard
├── styles.css              # Industrial dark-mode glass UI & responsive card/chart styles
├── JS/
│   ├── fucntions.js        # Open-Meteo 10-day/24h API fetcher, Sun/Tue/Thu scheduler & rain-shift engine
│   ├── charts.js           # Chart.js 24-hour hourly XY plot & 10-day schedule action donut chart
│   └── scripts.js          # DOM manipulation, interactive day overrides, & MQTT hardware publisher
├── wokwi-sim/
│   ├── sketch.ino          # ESP32 MQTT subscriber & Blue/Yellow/Red cleaning status LED controller
│   ├── diagram.json        # Wokwi ESP32 circuit wiring schematic
│   └── libraries.txt       # Required Arduino/ESP32 libraries (PubSubClient)
├── project proposal.pdf    # Official TTU Graduation Project Proposal (2026/2027)
│
│   # Planned Modules (Upcoming Phases)
├── hardware/               # PCB schematics, SolidWorks CAD models, and wiring diagrams
├── edge-gateway/           # Raspberry Pi adapter services, Modbus scanner, and SQLite buffer
├── backend/                # ASP.NET Core Web API, SignalR hubs, scheduler, and AI Agent
└── mobile/                 # Cross-platform technician & owner mobile app
