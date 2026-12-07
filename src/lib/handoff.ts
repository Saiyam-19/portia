/**
 * Landing → app hand-off. The landing page slides its loader up over itself before opening the app
 * (a full page load: the two have separate root layouts), and leaves this flag so the app's first
 * paint starts under the same cover and lifts it once ready.
 */
export const HANDOFF_KEY = "berthwise:handoff";

/** How full the emblem is when the landing page hands over; the app fills the rest. */
export const HANDOFF_FILL = 0.5;
