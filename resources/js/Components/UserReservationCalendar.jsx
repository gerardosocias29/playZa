import React, { useMemo, useState } from 'react';
import { formatDate, formatTime, formatTimeRange } from '@/utils/dateTime';
import { addDays } from '@/lib/availability';

const DAYS_OF_WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
];

function toYMD(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function getEventBarClasses(status) {
    switch (status) {
        case 'approved':
            return 'bg-emerald-50 text-emerald-900 border-l-[3px] border-l-emerald-500 border border-emerald-200/70';
        case 'completed':
            return 'bg-blue-50 text-blue-900 border-l-[3px] border-l-blue-500 border border-blue-200/70';
        case 'pending':
            return 'bg-amber-50 text-amber-900 border-l-[3px] border-l-amber-500 border border-amber-200/70';
        case 'no_show':
            return 'bg-slate-800 text-white border-l-[3px] border-l-slate-950 border border-slate-700';
        case 'rejected':
            return 'bg-rose-50 text-rose-900 border-l-[3px] border-l-rose-500 border border-rose-200/70';
        default:
            return 'bg-slate-100 text-slate-600 border-l-[3px] border-l-slate-400 border border-slate-200';
    }
}

function getStatusPillClasses(status) {
    switch (status) {
        case 'approved':
            return 'bg-emerald-100 text-emerald-800 border-emerald-200';
        case 'completed':
            return 'bg-blue-100 text-blue-800 border-blue-200';
        case 'pending':
            return 'bg-amber-100 text-amber-800 border-amber-200';
        case 'no_show':
            return 'bg-slate-800 text-white border-slate-700';
        case 'rejected':
            return 'bg-rose-100 text-rose-800 border-rose-200';
        default:
            return 'bg-slate-100 text-slate-600 border-slate-200';
    }
}

function getStatusLabel(status) {
    if (status === 'completed') return 'Completed';
    if (status === 'no_show') return 'No Show';
    if (status === 'cancelled') return 'Cancelled';
    if (status === 'approved') return 'Approved';
    if (status === 'rejected') return 'Rejected';
    if (status === 'pending') return 'Pending';
    return status;
}

export default function UserReservationCalendar({
    reservations = [],
    allReservations = [],
    currentUserId = null,
    onSelectDateToBook,
    onCancel,
}) {
    const todayStr = useMemo(() => toYMD(new Date()), []);
    const [viewMonth, setViewMonth] = useState(() => {
        const d = new Date();
        return new Date(d.getFullYear(), d.getMonth(), 1);
    });
    const [selectedDate, setSelectedDate] = useState(todayStr);
    const [mobileWeekStart, setMobileWeekStart] = useState(todayStr);

    const calendarSource = allReservations.length ? allReservations : reservations;

    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();

    const reservationsByDate = useMemo(() => {
        const map = {};
        const monthStartStr = toYMD(new Date(year, month, -6));
        const monthEndStr = toYMD(new Date(year, month + 1, 7));

        calendarSource.forEach((res) => {
            const startStr = res.reservation_date || res.date;
            if (!startStr) return;
            const endStr = res.end_date && res.end_date >= startStr ? res.end_date : startStr;
            if (endStr < monthStartStr || startStr > monthEndStr) return;

            const clampedStart = startStr < monthStartStr ? monthStartStr : startStr;
            const clampedEnd = endStr > monthEndStr ? monthEndStr : endStr;

            const [sy, sm, sd] = clampedStart.split('-').map(Number);
            const [ey, em, ed] = clampedEnd.split('-').map(Number);
            const cursor = new Date(sy, sm - 1, sd);
            const end = new Date(ey, em - 1, ed);

            while (cursor <= end) {
                const key = toYMD(cursor);
                if (!map[key]) map[key] = [];
                map[key].push(res);
                cursor.setDate(cursor.getDate() + 1);
            }
        });

        Object.keys(map).forEach((key) => {
            map[key].sort((a, b) => (a.start_time || '').localeCompare(b.start_time || ''));
        });

        return map;
    }, [calendarSource, year, month]);

    const calendarCells = useMemo(() => {
        const firstDayOfWeek = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const cells = [];

        for (let i = 0; i < firstDayOfWeek; i++) {
            cells.push(null);
        }
        for (let day = 1; day <= daysInMonth; day++) {
            const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            cells.push({ day, dateStr });
        }
        return cells;
    }, [year, month]);

    const selectedDayReservations = useMemo(() => {
        return calendarSource
            .filter((res) => {
                const startStr = res.reservation_date || res.date;
                if (!startStr) return false;
                const endStr = res.end_date && res.end_date >= startStr ? res.end_date : startStr;
                return selectedDate >= startStr && selectedDate <= endStr;
            })
            .sort((a, b) => (a.start_time || '').localeCompare(b.start_time || ''));
    }, [calendarSource, selectedDate]);

    const shiftMonth = (delta) => setViewMonth(new Date(year, month + delta, 1));
    const goToToday = () => {
        const d = new Date();
        setViewMonth(new Date(d.getFullYear(), d.getMonth(), 1));
        setSelectedDate(todayStr);
    };

    const handleDateClick = (dateStr) => {
        setSelectedDate(dateStr);
        if (dateStr >= todayStr && onSelectDateToBook) {
            onSelectDateToBook(dateStr);
        }
    };

    return (
        <div className="space-y-5">
            {/* Google-Calendar-style Toolbar (Desktop) */}
            <div className="hidden sm:flex flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={goToToday}
                        className="px-3.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-[#0b1c30] transition-colors shadow-2xs"
                    >
                        Today
                    </button>
                    <button
                        type="button"
                        onClick={() => shiftMonth(-1)}
                        className="h-8 w-8 rounded-full hover:bg-slate-100 text-[#0b1c30] font-bold flex items-center justify-center transition-colors"
                        aria-label="Previous month"
                    >
                        ‹
                    </button>
                    <button
                        type="button"
                        onClick={() => shiftMonth(1)}
                        className="h-8 w-8 rounded-full hover:bg-slate-100 text-[#0b1c30] font-bold flex items-center justify-center transition-colors"
                        aria-label="Next month"
                    >
                        ›
                    </button>
                    <h3 className="text-base sm:text-lg font-title font-black text-[#0b1c30] ml-1">
                        {MONTHS[month]} {year}
                    </h3>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
                    <span className="inline-flex items-center gap-1.5 text-emerald-700">
                        <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Approved
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-amber-700">
                        <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" /> Pending
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-blue-700">
                        <span className="h-2.5 w-2.5 rounded-sm bg-blue-500" /> Completed
                    </span>
                    <span className="text-[11px] font-semibold text-slate-400 hidden sm:inline">
                        · Click any date to book
                    </span>
                </div>
            </div>

            {/* Mobile 7-Day Weekly Agenda View */}
            <div className="sm:hidden space-y-3">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => {
                                const nextStart = addDays(mobileWeekStart, -7);
                                setMobileWeekStart(nextStart);
                                const [ny, nm] = nextStart.split('-').map(Number);
                                setViewMonth(new Date(ny, nm - 1, 1));
                            }}
                            className="h-8 w-8 rounded-full border border-slate-200 bg-white text-[#0b1c30] flex items-center justify-center font-bold text-base"
                            aria-label="Previous week"
                        >
                            ‹
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setMobileWeekStart(todayStr);
                                goToToday();
                            }}
                            className="px-3 py-1 rounded-lg border border-slate-200 bg-white text-xs font-bold text-[#0b1c30]"
                        >
                            Today
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                const nextStart = addDays(mobileWeekStart, 7);
                                setMobileWeekStart(nextStart);
                                const [ny, nm] = nextStart.split('-').map(Number);
                                setViewMonth(new Date(ny, nm - 1, 1));
                            }}
                            className="h-8 w-8 rounded-full border border-slate-200 bg-white text-[#0b1c30] flex items-center justify-center font-bold text-base"
                            aria-label="Next week"
                        >
                            ›
                        </button>
                    </div>
                    <span className="text-xs font-black text-[#0b1c30]">7-Day Schedule</span>
                </div>

                <div className="space-y-2.5">
                    {Array.from({ length: 7 }, (_, i) => addDays(mobileWeekStart, i)).map((dateStr) => {
                        const dayItems = reservationsByDate[dateStr] || [];
                        const isToday = dateStr === todayStr;
                        const isSelected = dateStr === selectedDate;
                        const isPast = dateStr < todayStr;
                        const [yy, mm, dd] = dateStr.split('-').map(Number);
                        const dayLabel = new Date(yy, mm - 1, dd).toLocaleDateString('en-US', {
                            weekday: 'short',
                            month: 'short',
                            day: 'numeric',
                        });

                        return (
                            <div
                                key={dateStr}
                                onClick={() => setSelectedDate(dateStr)}
                                className={`rounded-xl border p-3 transition-colors ${
                                    isSelected
                                        ? 'border-[#0077CC] bg-[#0077CC]/5'
                                        : isPast
                                            ? 'border-slate-100 bg-slate-50/70'
                                            : 'border-slate-200 bg-white'
                                }`}
                            >
                                <div className="flex items-center justify-between gap-2 mb-2">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs font-black text-[#0b1c30]">{dayLabel}</span>
                                        {isToday && (
                                            <span className="px-1.5 py-0.5 rounded-full bg-[#0077CC] text-white text-[9px] font-extrabold">
                                                Today
                                            </span>
                                        )}
                                    </div>
                                    {!isPast && onSelectDateToBook && (
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setSelectedDate(dateStr);
                                                onSelectDateToBook(dateStr);
                                            }}
                                            className="px-2.5 py-1 rounded-lg bg-[#0b1c30] text-white text-[10.5px] font-extrabold"
                                        >
                                            + Book
                                        </button>
                                    )}
                                </div>

                                {dayItems.length > 0 ? (
                                    <div className="space-y-1.5">
                                        {dayItems.map((res) => {
                                            const facName = res.facility?.name || 'Facility';
                                            const userName = res.user?.name || 'Reserved';
                                            return (
                                                <div
                                                    key={`m-${dateStr}-${res.id}`}
                                                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center justify-between gap-2 ${getEventBarClasses(res.status)}`}
                                                >
                                                    <span className="truncate">
                                                        {formatTimeRange(res.start_time, res.end_time)} · {userName} ({facName})
                                                    </span>
                                                    <span className="text-[9.5px] uppercase font-extrabold shrink-0 opacity-80">
                                                        {getStatusLabel(res.status)}
                                                    </span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <p className="text-[11px] text-slate-400 font-medium">
                                        {isPast ? 'No bookings' : 'No bookings yet · Tap + Book'}
                                    </p>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Full Google-Calendar-Style Monthly Grid (Desktop) */}
            <div className="hidden sm:block border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-2xs">
                <div className="grid grid-cols-7 bg-slate-50/80 border-b border-slate-200">
                    {DAYS_OF_WEEK.map((d) => (
                        <div
                            key={d}
                            className="py-2 text-center text-[10px] sm:text-xs font-extrabold uppercase tracking-wider text-slate-500"
                        >
                            {d}
                        </div>
                    ))}
                </div>

                <div className="grid grid-cols-7 divide-x divide-y divide-slate-200/80">
                    {calendarCells.map((cell, idx) => {
                        if (!cell) {
                            return <div key={`blank-${idx}`} className="min-h-[82px] sm:min-h-[120px] bg-slate-50/40" />;
                        }

                        const dayItems = reservationsByDate[cell.dateStr] || [];
                        const isToday = cell.dateStr === todayStr;
                        const isSelected = cell.dateStr === selectedDate;
                        const isPast = cell.dateStr < todayStr;

                        return (
                            <div
                                key={cell.dateStr}
                                role="button"
                                tabIndex={0}
                                onClick={() => handleDateClick(cell.dateStr)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        handleDateClick(cell.dateStr);
                                    }
                                }}
                                className={`group min-h-[82px] sm:min-h-[120px] p-1.5 sm:p-2 text-left flex flex-col justify-start transition-colors cursor-pointer focus:outline-none ${
                                    isSelected
                                        ? 'bg-[#0077CC]/6 ring-2 ring-inset ring-[#0077CC]'
                                        : isPast
                                            ? 'bg-slate-50/50 hover:bg-slate-50'
                                            : 'hover:bg-blue-50/40'
                                }`}
                            >
                                <div className="flex items-center justify-between w-full mb-1.5">
                                    <span
                                        className={`h-6 w-6 sm:h-7 sm:w-7 rounded-full text-[11px] sm:text-xs font-extrabold flex items-center justify-center ${
                                            isToday
                                                ? 'bg-[#0077CC] text-white'
                                                : isSelected
                                                    ? 'bg-[#0b1c30] text-white'
                                                    : isPast
                                                        ? 'text-slate-400'
                                                        : 'text-slate-700'
                                        }`}
                                    >
                                        {cell.day}
                                    </span>

                                    <div className="flex items-center gap-1">
                                        {dayItems.length > 0 && (
                                            <span className="sm:hidden px-1.5 py-0.5 rounded-full bg-[#0b1c30] text-white text-[9px] font-extrabold">
                                                {dayItems.length}
                                            </span>
                                        )}
                                        {!isPast && (
                                            <span
                                                className="hidden sm:inline-flex opacity-0 group-hover:opacity-100 px-1.5 py-0.5 rounded bg-[#0077CC]/10 text-[#0077CC] text-[10px] font-extrabold transition-opacity"
                                                title="Click date to book"
                                            >
                                                + Book
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <div className="hidden sm:flex flex-col gap-1 w-full">
                                    {dayItems.slice(0, 3).map((res) => {
                                        const facName = res.facility?.name || 'Facility';
                                        const shortFac = facName.split(' ')[0];
                                        const userName = res.user?.name || 'Reserved';
                                        const timeStr = formatTime(res.start_time);
                                        return (
                                            <div
                                                key={`${cell.dateStr}-${res.id}`}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setSelectedDate(cell.dateStr);
                                                }}
                                                className={`px-1.5 py-0.5 rounded text-[10.5px] font-bold truncate ${getEventBarClasses(res.status)}`}
                                                title={`${userName} · ${facName} (${formatTimeRange(res.start_time, res.end_time)})`}
                                            >
                                                {timeStr} · {userName} ({shortFac})
                                            </div>
                                        );
                                    })}
                                    {dayItems.length > 3 && (
                                        <span className="text-[10px] font-extrabold text-[#0077CC] px-1">
                                            +{dayItems.length - 3} more
                                        </span>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Selected Date Summary (Your Bookings on Selected Day) */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#0077CC]">
                            Selected Date
                        </span>
                        <h4 className="text-sm sm:text-base font-title font-black text-[#0b1c30]">
                            {formatDate(selectedDate)}
                        </h4>
                    </div>
                    <div className="flex items-center gap-2">
                        {selectedDate >= todayStr && onSelectDateToBook && (
                            <button
                                type="button"
                                onClick={() => onSelectDateToBook(selectedDate)}
                                className="px-3.5 py-1.5 rounded-xl bg-[#0b1c30] hover:bg-[#132c4a] text-white text-xs font-extrabold transition-colors"
                            >
                                + Book This Date
                            </button>
                        )}
                    </div>
                </div>

                {selectedDayReservations.length > 0 ? (
                    <div className="space-y-2">
                        {selectedDayReservations.map((res) => {
                            const isMine = currentUserId && String(res.user_id) === String(currentUserId);
                            const canCancel = isMine && (res.status === 'pending' || res.status === 'approved') && (res.end_date || res.reservation_date) >= todayStr;
                            return (
                                <div
                                    key={res.id}
                                    className="p-3.5 rounded-xl bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                >
                                    <div className="space-y-1 min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="font-title font-black text-sm text-[#0b1c30]">
                                                {res.facility?.name || 'Facility'}
                                            </span>
                                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${getStatusPillClasses(res.status)}`}>
                                                {getStatusLabel(res.status)}
                                            </span>
                                            {isMine && (
                                                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#0077CC]/10 text-[#0077CC]">
                                                    You
                                                </span>
                                            )}
                                        </div>
                                        <div className="text-xs text-slate-600 font-medium">
                                            Reserved by <span className="font-bold text-[#0b1c30]">{res.user?.name || 'User'}</span>
                                        </div>
                                        <div className="text-xs font-semibold text-[#0077CC]">
                                            {formatDate(res.reservation_date)}
                                            {res.end_date && res.end_date !== res.reservation_date ? ` → ${formatDate(res.end_date)}` : ''}
                                            {' · '}
                                            {formatTimeRange(res.start_time, res.end_time)}
                                        </div>
                                    </div>

                                    {canCancel && onCancel && (
                                        <button
                                            type="button"
                                            onClick={() => onCancel(res.id)}
                                            className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-bold transition-colors self-start sm:self-auto"
                                        >
                                            Cancel Request
                                        </button>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <p className="text-xs text-slate-400 py-2 text-center">
                        No reservations on {formatDate(selectedDate)}.
                    </p>
                )}
            </div>
        </div>
    );
}
