# 16. Error isolation in non-streaming input

Accepted, 14 December 2026

`normalizeMessage` used to reject the **whole message** when any one surface was invalid, so a single bad surface also hid valid surfaces (an unregistered "Delete" button hid a valid "Switch to Pro" button on a separate surface). The streaming reducer already rejected only the offending event. Now an invalid surface is dropped whole (surfaces stay atomic) with a `surface.invalid` diagnostic naming it, and the message's text and other surfaces are kept. Test: `reducer.test.ts › error isolation in non-streaming input`.
