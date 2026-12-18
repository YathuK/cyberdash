// One long-lived <audio> element for every player.
//
// Phones only let an audio element make sound if play() was called on THAT
// element during a user gesture. A player mounts after the tap that opened it
// and its stream takes seconds to resolve, so an element created by the player
// is always too late. Instead this element exists from page load and every tap
// anywhere in the app plays a blip of silence on it, which unlocks it for the
// programmatic play() that follows.

let el: HTMLAudioElement | null = null;
let silenceUrl: string | null = null;
let inUse = false;
let installed = false;

function silentWavUrl(): string {
  if (silenceUrl) return silenceUrl;
  const rate = 8000;
  const samples = rate / 10;
  const buf = new ArrayBuffer(44 + samples);
  const v = new DataView(buf);
  const ascii = (off: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i)); };
  ascii(0, "RIFF"); v.setUint32(4, 36 + samples, true); ascii(8, "WAVE");
  ascii(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  ascii(36, "data"); v.setUint32(40, samples, true);
  for (let i = 0; i < samples; i++) v.setUint8(44 + i, 128); // 8-bit PCM silence
  silenceUrl = URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
  return silenceUrl;
}

export function getSharedAudio(): HTMLAudioElement {
  if (!el) {
    el = document.createElement("audio");
    el.preload = "auto";
    el.style.display = "none";
    document.body.appendChild(el);
  }
  return el;
}

function unlock() {
  if (inUse) return; // a player owns the element; never touch its source
  try {
    const a = getSharedAudio();
    a.src = silentWavUrl();
    a.play().catch(() => {});
  } catch { /* unlocking is best-effort */ }
}

/** Call once at app start. Safe to call repeatedly. */
export function installAudioUnlock() {
  if (installed || typeof document === "undefined") return;
  installed = true;
  getSharedAudio();
  for (const type of ["pointerdown", "touchend", "click", "keydown"]) {
    document.addEventListener(type, unlock, { capture: true, passive: true });
  }
}

/** A player takes the element for its own stream. */
export function claimSharedAudio(): HTMLAudioElement {
  inUse = true;
  return getSharedAudio();
}

/** The player is done: silence the element and hand it back. */
export function releaseSharedAudio() {
  inUse = false;
  if (!el) return;
  try {
    el.pause();
    el.muted = false;
    el.removeAttribute("src");
    el.load();
  } catch { /* element may already be gone */ }
}
