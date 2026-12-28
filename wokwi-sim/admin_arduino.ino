const int GREEN_LED = 6; // Idle / Normal (ADMIN_IDLE)
const int BLUE_LED = 7;  // User Did Something (ADMIN_USER_ACTION)
const int RED_LED = 8;   // Complaint Received (ADMIN_COMPLAINT)

void setAdminLeds(bool g, bool b, bool r) {
  digitalWrite(GREEN_LED, g ? HIGH : LOW);
  digitalWrite(BLUE_LED, b ? HIGH : LOW);
  digitalWrite(RED_LED, r ? HIGH : LOW);
}

void setup() {
  Serial.begin(9600);
  pinMode(GREEN_LED, OUTPUT);
  pinMode(BLUE_LED, OUTPUT);
  pinMode(RED_LED, OUTPUT);
  setAdminLeds(true, false, false); // Default: Green ON (All Clear)
}

void loop() {
  if (Serial.available() > 0) {
    String cmd = Serial.readStringUntil('\n');
    cmd.trim();

    if (cmd == "ADMIN_COMPLAINT") {
      setAdminLeds(false, false, true); // Red ON
    } else if (cmd == "ADMIN_USER_ACTION") {
      setAdminLeds(false, true, false); // Blue ON
    } else if (cmd == "ADMIN_IDLE") {
      setAdminLeds(true, false, false); // Green ON
    }
  }
}