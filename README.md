# Water Purification IoT Platform

Production-style monitoring & control platform for water purification units
built on the Seeed XIAO ESP32-C3.

## Stack
- **Firmware**: ESP32-C3 (Arduino), Wi-Fi + MQTT, local buffering, OTA-ready
- **Broker**: Mosquitto (MQTT)
- **Backend**: Node.js + Express, REST API, WebSocket, JWT auth, RBAC
- **Database**: PostgreSQL (normalized schema, auto-applied on first boot)
- **Frontend**: React (Vite) dashboard, dark/light mode, live + historical data
- **Proxy**: Nginx (serves frontend, proxies /api and /ws to backend)
- **Orchestration**: Docker Compose

## Run it

```bash
cp .env.example .env
docker compose up --build
```

Then open: **http://localhost:8080**

Default admin login (created automatically on first boot):
```
email:    admin@example.com
password: Admin123!
```
Change this immediately in production (Settings > Users, or via the DB).

## Ports
| Service     | Port |
|-------------|------|
| Nginx (app) | 8080 |
| Backend API | 4000 (internal, proxied) |
| Postgres    | 5432 |
| MQTT (TCP)  | 1883 |
| MQTT (WS)   | 9001 |

## Folder layout
```
water-purifier-platform/
├── docker-compose.yml
├── .env.example
├── backend/          # Express API + MQTT ingestion + WebSocket
├── frontend/         # React dashboard (Vite)
├── mosquitto/        # Broker config + auth
├── nginx/            # Reverse proxy config
└── firmware/          # ESP32-C3 Arduino sketch
```

## Flashing the firmware
Open `firmware/xiao_esp32c3_water_purifier/xiao_esp32c3_water_purifier.ino`
in Arduino IDE (install "Seeed XIAO ESP32C3" board package), edit the
`WIFI_SSID`, `WIFI_PASSWORD`, `MQTT_HOST` and `DEVICE_ID` constants at the top,
and upload. The device will publish telemetry to:

```
devices/<DEVICE_ID>/telemetry
devices/<DEVICE_ID>/status
```

and listen for commands on:
```
devices/<DEVICE_ID>/commands
```

See `backend/src/mqtt/mqttClient.js` for the full topic contract.

## Notes on scope
This is a real, runnable full-stack scaffold with working auth, device
registry, MQTT ingestion, live WebSocket updates, historical queries, and
command dispatch — the core 80% you build a production system on top of.
Email/SMS/WhatsApp notification providers, OTA binary hosting, and LoRaWAN
are stubbed with clear extension points (see comments marked `// EXTENSION:`).
