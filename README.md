# ☀️ Smart PV Cleaning System & Universal IoT Edge Gateway

An intelligent, end-to-end solar panel (PV) cleaning and monitoring ecosystem that combines autonomous robotic cleaning, a plug-and-play **Universal IoT Edge Gateway ("The Drive")**, computer vision soiling classification, weather-aware auto-scheduling, and an AI maintenance agent.

Developed as a multidisciplinary Graduation Project at **Tafila Technical University (TTU)** — Faculty of Engineering (2026/2027).

---

## 🚀 Key Features

- **Universal IoT Edge Gateway ("The Drive"):** Connects both our custom cleaning robot (via mDNS/MQTT auto-discovery) and third-party commercial robots or solar inverters (via Modbus RTU/TCP, REST, or Dry-Contact Relays) to a single unified cloud platform.
- **Weather-Driven 10-Day Auto-Scheduler (Al Ayes, Tafila):** Continuously evaluates live Open-Meteo 10-day forecasts (`°C`, rain probability %, wind speed km/h, and dust %) alongside a dynamic 3-day cleaning cycle that automatically shifts if an off-schedule dusty day is cleaned early.
- **Human-in-the-Loop Approval & Complaint System:** Prompts users with a **Yes/No confirmation popup** before dispatching cleaning, logs full cleaning history, and routes real-time user activity and complaints to the Admin dashboard over MQTT.
- **Dual-Hardware Demonstration (USB Web Serial + MQTT):** Supports live browser-to-Arduino Uno control via the **Web Serial API** for both the User node (`Blue` = Wet Wash, `Yellow` = Dry Clean, `Red` = Idle/Rain) and the Admin node (`Green` = Idle, `Blue` = User Action, `Red` = Complaint), plus Wokwi ESP32 MQTT simulation.
- **Computer Vision, Reference Panel & AI Maintenance Agent *(Planned)*:** Compares array output against a clean Reference Panel, classifies dust severity, detects anomalies, and generates diagnostic reports.

---

## 🏗️ System Architecture

```text
[ PV Array & Reference Panel ] ──┐
[ Custom Robot (ESP32-S3)    ] ──┼──► [ Universal Edge Gateway ("The Drive") ] ──► [ ASP.NET Core Web API + SignalR ] ──┬──► [ React Web Dashboard ]
[ Market Robots / Inverters  ] ──┘       (Raspberry Pi + SQLite + Adapters)             (AI Agent & Weather Engine)     └──► [ Mobile App          ]

```

## 📂 Repository Structure

```text
├── index.html              # Login & Signup portal (routes to users.html or admin.html)
├── users.html              # User Monitor: Al Ayes 10-day weather, Yes/No popup, history, complaints & User Arduino USB
├── admin.html              # Admin Mission Control: 10-day weather, live MQTT feed, complaints & Admin Arduino USB
├── CSS/
│   └── style.css           # Shared industrial dark-mode glass UI, modals, LED indicators & responsive styles
├── JS/
│   ├── auth.js             # Local login/signup authentication & role-based routing (admin / user)
│   ├── functions.js        # Open-Meteo 10-day/24h API (Al Ayes, Tafila), dust %, & adaptive shifting cycle engine
│   ├── charts.js           # Chart.js 24-hour hourly XY plot & 10-day schedule action donut chart
│   ├── user.js             # User dashboard logic, Yes/No confirmation modal, MQTT publisher & User Arduino USB
│   └── admin.js            # Admin live MQTT listener, complaint feed, weather strip & Admin Arduino USB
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
```
