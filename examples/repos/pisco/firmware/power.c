// Pisco power management (FICTIONAL demo code for ThreadRelay).
#include "board.h"

#define PIN_USB_CHG_STAT 12
#define PIN_QI_CHG       14   // BQ51013B CHG output (inductive charging)

void power_init(void) {
    gpio_input(PIN_USB_CHG_STAT);   // MCP73831 STAT
    bq51013b_init(PIN_QI_CHG);      // inductive receiver — still referenced here
}

bool power_is_charging(void) {
    return !gpio_read(PIN_USB_CHG_STAT) || bq51013b_is_charging();
}
