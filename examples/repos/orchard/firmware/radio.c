// Orchard radio setup (FICTIONAL demo code for ThreadRelay).
#include "board.h"

#define PIN_LORA_DIO0 14   // SX1276 DIO0 interrupt (LoRa radio)

void radio_init(void) {
    wifi_init();                     // ESP32 Wi-Fi
    sx1276_init(PIN_LORA_DIO0);      // LoRa radio — still referenced here
}

bool radio_link_up(void) {
    return wifi_connected() || sx1276_link_up();
}
