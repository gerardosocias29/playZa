/**
 * Shared date and time formatting utilities for PlayZa.
 *
 * Standard display formats:
 * - Date: "Jan 1, 2026"
 * - Time: "8:00 AM"
 * - Time range: "8:00 AM - 8:00 PM"
 * - Date & time: "Jan 1, 2026 • 8:00 AM"
 */

export function formatDate(value, fallback = '') {
    if (!value) return fallback;

    if (value instanceof Date) {
        if (Number.isNaN(value.getTime())) return fallback;
        return value.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        });
    }

    const str = String(value).trim();
    if (!str) return fallback;

    // Match YYYY-MM-DD (avoid UTC timezone off-by-one shift)
    const ymdMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (ymdMatch) {
        const [, y, m, d] = ymdMatch.map(Number);
        const date = new Date(y, m - 1, d);
        if (Number.isNaN(date.getTime())) return str;
        return date.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        });
    }

    // Parse full ISO or SQL datetime strings
    const parsed = new Date(str.includes(' ') && !str.includes('T') ? str.replace(' ', 'T') : str);
    if (Number.isNaN(parsed.getTime())) return str;

    return parsed.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
}

export function formatTime(value, fallback = '') {
    if (!value) return fallback;

    const str = String(value).trim();
    if (!str) return fallback;

    // Already formatted with AM/PM
    if (/\b(am|pm)\b/i.test(str)) {
        return str.replace(/\b(am|pm)\b/i, (m) => m.toUpperCase());
    }

    // Match HH:MM or HH:MM:SS
    const match = str.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (!match) return str;

    let hours = Number(match[1]);
    const minutes = match[2];

    if (hours === 24) hours = 0;
    const period = hours >= 12 ? 'PM' : 'AM';
    const hour12 = hours % 12 || 12;

    return `${hour12}:${minutes} ${period}`;
}

export function formatTimeRange(start, end, fallback = '') {
    if (!start && !end) return fallback;

    // If start already contains a range like "08:00 - 12:00" and end is omitted
    if (start && !end && String(start).includes('-')) {
        const parts = String(start).split('-').map((p) => p.trim());
        if (parts.length === 2) {
            return `${formatTime(parts[0])} - ${formatTime(parts[1])}`;
        }
    }

    const formattedStart = formatTime(start);
    const formattedEnd = formatTime(end);

    if (formattedStart && formattedEnd) {
        return `${formattedStart} - ${formattedEnd}`;
    }

    return formattedStart || formattedEnd || fallback;
}

export function formatDateTime(value, fallback = '') {
    if (!value) return fallback;

    const str = String(value).trim();
    if (!str) return fallback;

    const parsed =
        value instanceof Date
            ? value
            : new Date(str.includes(' ') && !str.includes('T') ? str.replace(' ', 'T') : str);

    if (Number.isNaN(parsed.getTime())) return str;

    const datePart = parsed.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
    const timePart = parsed.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
    });

    return `${datePart} • ${timePart}`;
}
