#include <PubSubClient.h>
#include <WiFi.h>

const char *ssid = "Wokwi-GUEST";
const char *password = "";
const char *mqtt_server = "broker.hivemq.com";
const char *mqtt_topic = "ttu/pv-cleaning/gw-tafila-01/command";

const int BLUE_LED = 2;   // Wet Wash
const int YELLOW_LED = 4; // Dry Clean
const int RED_LED = 5;    // Idle / Hold / Rain Abort

WiFiClient espClient;
PubSubClient client(espClient);

void setLeds(bool blue, bool yellow, bool red) {
  digitalWrite(BLUE_LED, blue ? HIGH : LOW);
  digitalWrite(YELLOW_LED, yellow ? HIGH : LOW);
  digitalWrite(RED_LED, red ? HIGH : LOW);
}

void callback(char *topic, byte *payload, unsigned int length) {
  String msg = "";
  for (unsigned int i = 0; i < length; i++) {
    msg += (char)payload[i];
  }
  Serial.println("Command Received: " + msg);

  if (msg == "START_WET_CLEAN") {
    setLeds(true, false, false); // Blue ON
  } else if (msg == "START_DRY_CLEAN") {
    setLeds(false, true, false); // Yellow ON
  } else {
    setLeds(false, false,
            true); // Red ON (NO_SIGNAL, STANDBY_WATCH, SAFETY_LOCK)
  }
}

void reconnect() {
  while (!client.connected()) {
    String clientId = "ESP32-Wokwi-" + String(random(0xffff), HEX);
    if (client.connect(clientId.c_str())) {
      Serial.println("Connected to MQTT Broker!");
      client.subscribe(mqtt_topic);
    } else {
      delay(2000);
    }
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(BLUE_LED, OUTPUT);
  pinMode(YELLOW_LED, OUTPUT);
  pinMode(RED_LED, OUTPUT);
  setLeds(false, false, true); // Default Red ON until command arrives

  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) {
    delay(300);
  }
  Serial.println("Wokwi Wi-Fi Connected");

  client.setServer(mqtt_server, 1883);
  client.setCallback(callback);
}

void loop() {
  if (!client.connected()) {
    reconnect();
  }
  client.loop();
}
