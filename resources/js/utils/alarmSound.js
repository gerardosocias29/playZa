/**
 * Web Audio API ringtone / alarm synthesizer for 5-minute session reminders.
 * Works across all modern desktop & mobile browsers without external MP3 files.
 */

let audioCtx = null;
let alarmIntervalId = null;

function getAudioContext() {
    if (typeof window === 'undefined') return null;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    if (!audioCtx) {
        audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
    }
    return audioCtx;
}

/** Call on first user click/tap so browser autoplay allows scheduled alarm chimes. */
export function unlockAlarmAudio() {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
    }
}

/** Play a single pleasant 3-note ascending ringtone chime. */
export function playAlarmChime() {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Ascending chime: C6 (1046.5Hz) -> E6 (1318.5Hz) -> G6 (1567.98Hz) -> C7 (2093Hz)
    const notes = [
        { freq: 1046.5, start: 0.0, duration: 0.16 },
        { freq: 1318.5, start: 0.16, duration: 0.16 },
        { freq: 1567.98, start: 0.32, duration: 0.18 },
        { freq: 2093.0, start: 0.52, duration: 0.35 },
    ];

    notes.forEach(({ freq, start, duration }) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + start);

        gain.gain.setValueAtTime(0.001, now + start);
        gain.gain.exponentialRampToValueAtTime(0.28, now + start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + start + duration);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + start);
        osc.stop(now + start + duration + 0.02);
    });
}

/** Start a repeating ringtone alarm (plays up to maxRings times or until stopped). */
export function startAlarmRingtone(maxRings = 5) {
    stopAlarmRingtone();
    let rings = 0;

    const ring = () => {
        if (rings >= maxRings) {
            stopAlarmRingtone();
            return;
        }
        rings += 1;
        playAlarmChime();
    };

    ring();
    alarmIntervalId = window.setInterval(ring, 2200);
}

/** Immediately stop any active repeating alarm ringtone. */
export function stopAlarmRingtone() {
    if (alarmIntervalId !== null) {
        window.clearInterval(alarmIntervalId);
        alarmIntervalId = null;
    }
}
