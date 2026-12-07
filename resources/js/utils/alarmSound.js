/**
 * Ringtone / alarm audio player for 5-minute session reminders & notifications.
 *
 * Plays `/audio/ringtone.wav` if present in `public/audio/ringtone.wav`,
 * and automatically falls back to a built-in Web Audio API smartphone ringtone.
 */

let audioCtx = null;
let alarmIntervalId = null;
let alarmSessionId = 0;
const activeAudioInstances = new Set();

const RINGTONE_NOTIF_URL = '/audio/ringtone.wav';
const RINGTONE_REMINDER_URL = '/audio/reminder-alarm.mp3';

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
    if (ctx) {
        if (ctx.state === 'suspended') {
            ctx.resume().catch(() => {});
        }
        try {
            const buffer = ctx.createBuffer(1, 1, 22050);
            const source = ctx.createBufferSource();
            source.buffer = buffer;
            source.connect(ctx.destination);
            source.start(0);
        } catch {
            // Ignore unlock errors
        }
    }
}

function playSynthPhrase() {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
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
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();
        const overtoneGain = ctx.createGain();

        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(freq, now + start);

        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(freq * 2, now + start);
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

/** Play one notification sound (WAV if available, otherwise Web Audio synth fallback). */
export function playAlarmChime() {
    if (typeof window === 'undefined') return;

    try {
        const audio = new Audio(RINGTONE_NOTIF_URL);
        audio.volume = 0.9;
        audio.play().catch(() => {
            playSynthPhrase();
        });
    } catch {
        playSynthPhrase();
    }
}

/** Start a repeating ringtone alarm (MP3 loop if available, else Web Audio synth loop). */
export function startAlarmRingtone(maxRings = 15) {
    stopAlarmRingtone();
    const mySessionId = alarmSessionId;

    const triggerVibration = () => {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            try {
                navigator.vibrate([250, 100, 250, 100, 350]);
            } catch {
                // Ignore
            }
        }
    };

    const startSynthLoop = () => {
        if (mySessionId !== alarmSessionId) return;
        let rings = 0;
        const ring = () => {
            if (mySessionId !== alarmSessionId || rings >= maxRings) {
                if (mySessionId === alarmSessionId) stopAlarmRingtone();
                return;
            }
            rings += 1;
            playSynthPhrase();
            triggerVibration();
        };
        ring();
        alarmIntervalId = window.setInterval(ring, 1800);
    };

    try {
        const audio = new Audio(RINGTONE_REMINDER_URL);
        audio.loop = true;
        audio.volume = 0.95;
        activeAudioInstances.add(audio);

        const safetyTimer = window.setTimeout(() => {
            if (mySessionId === alarmSessionId) {
                stopAlarmRingtone();
            }
        }, maxRings * 1800);

        audio.addEventListener('ended', () => window.clearTimeout(safetyTimer), { once: true });

        audio.play()
            .then(() => {
                // If Stop Alarm was clicked while audio was still buffering, kill it immediately
                if (mySessionId !== alarmSessionId) {
                    try {
                        audio.pause();
                        audio.currentTime = 0;
                        audio.src = '';
                    } catch { }
                    activeAudioInstances.delete(audio);
                    window.clearTimeout(safetyTimer);
                    return;
                }
                triggerVibration();
                alarmIntervalId = safetyTimer;
            })
            .catch(() => {
                window.clearTimeout(safetyTimer);
                activeAudioInstances.delete(audio);
                startSynthLoop();
            });
    } catch {
        startSynthLoop();
    }
}

/** Immediately stop any active repeating alarm ringtone (MP3 or synth). */
export function stopAlarmRingtone() {
    alarmSessionId += 1;

    activeAudioInstances.forEach((audio) => {
        try {
            audio.loop = false;
            audio.pause();
            audio.currentTime = 0;
            audio.src = '';
            audio.load();
        } catch {
            // Ignore
        }
    });
    activeAudioInstances.clear();

    if (alarmIntervalId !== null) {
        window.clearInterval(alarmIntervalId);
        window.clearTimeout(alarmIntervalId);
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
