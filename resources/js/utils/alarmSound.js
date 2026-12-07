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

/** Call on first user click/tap so browser autoplay allows scheduled alarm ringtones. */
export function unlockAlarmAudio() {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
    }
    try {
        // Play a 1-sample silent buffer to reliably unlock iOS Safari & Android Chrome audio
        const buffer = ctx.createBuffer(1, 1, 22050);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.start(0);
    } catch {
        // Ignore unlock errors
    }
}

/** Play one full melodic smartphone-style ringtone phrase (marimba + overtone). */
export function playAlarmChime() {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Bouncy smartphone ringtone melody (E5 - G#5 - B5 - E6 - B5 - G#5 - E6)
    const melody = [
        { freq: 659.25, start: 0.00, duration: 0.13 },
        { freq: 830.61, start: 0.13, duration: 0.13 },
        { freq: 987.77, start: 0.26, duration: 0.13 },
        { freq: 1318.51, start: 0.40, duration: 0.22 },
        { freq: 987.77, start: 0.66, duration: 0.13 },
        { freq: 830.61, start: 0.80, duration: 0.13 },
        { freq: 1318.51, start: 0.94, duration: 0.36 },
    ];

    melody.forEach(({ freq, start, duration }) => {
        // Fundamental tone (warm marimba-like sine/triangle blend)
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();

        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(freq, now + start);

        // Subtle bright harmonic overtone for phone-speaker clarity
        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(freq * 2, now + start);

        const overtoneGain = ctx.createGain();
        overtoneGain.gain.setValueAtTime(0.18, now + start);

        gain.gain.setValueAtTime(0.001, now + start);
        gain.gain.exponentialRampToValueAtTime(0.35, now + start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + start + duration);

        osc1.connect(gain);
        osc2.connect(overtoneGain);
        overtoneGain.connect(gain);
        gain.connect(ctx.destination);

        osc1.start(now + start);
        osc2.start(now + start);
        osc1.stop(now + start + duration + 0.03);
        osc2.stop(now + start + duration + 0.03);
    });
}

/** Start a repeating phone-style ringtone alarm (rings until stopped or maxRings reached). */
export function startAlarmRingtone(maxRings = 15) {
    stopAlarmRingtone();
    let rings = 0;

    const ring = () => {
        if (rings >= maxRings) {
            stopAlarmRingtone();
            return;
        }
        rings += 1;
        playAlarmChime();

        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            try {
                navigator.vibrate([250, 100, 250, 100, 350]);
            } catch {
                // Ignore vibration errors on unsupported browsers
            }
        }
    };

    ring();
    alarmIntervalId = window.setInterval(ring, 1800);
}

/** Immediately stop any active repeating alarm ringtone. */
export function stopAlarmRingtone() {
    if (alarmIntervalId !== null) {
        window.clearInterval(alarmIntervalId);
        alarmIntervalId = null;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
            navigator.vibrate(0);
        } catch {
            // Ignore
        }
    }
}
