import React, { useEffect, useMemo, useState } from 'react';
import { formatDate, formatTime, formatTimeRange } from '@/utils/dateTime';
import { hourLabel, windowsOnDate } from '@/lib/availability';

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

export default function AdminReservationCalendar({
    reservations = [],
    allReservations = [],
    facilities = [],
    schedules = [],
    selectedFacilityName = 'all',
    onApprove,
    onReject,
    onComplete,
    onNoShow,
    onCancel,
}) {
    const todayStr = useMemo(() => toYMD(new Date()), []);
    const [viewMonth, setViewMonth] = useState(() => {
        const now = new Date();
        return new Date(now.getFullYear(), now.getMonth(), 1);
    });
    const [selectedDate, setSelectedDate] = useState(todayStr);
    const [activeFacilityId, setActiveFacilityId] = useState(() => facilities[0]?.id ?? null);

    useEffect(() => {
        if (!facilities.length) return;
        if (selectedFacilityName && selectedFacilityName !== 'all') {
            const match = facilities.find((f) => f.name === selectedFacilityName);
            if (match) {
                setActiveFacilityId(match.id);
                return;
            }
        }
        if (!facilities.some((f) => String(f.id) === String(activeFacilityId))) {
            setActiveFacilityId(facilities[0].id);
        }
    }, [facilities, selectedFacilityName, activeFacilityId]);

    const activeFacility = useMemo(
        () => facilities.find((f) => String(f.id) === String(activeFacilityId)) || facilities[0] || null,
        [facilities, activeFacilityId]
    );

    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();

    // Map each YYYY-MM-DD in the viewed month to its reservations (supports multi-day spans)
    const reservationsByDate = useMemo(() => {
        const map = {};
        const monthStartStr = `${year}-${String(month + 1).padStart(2, '0')}-01`;
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const monthEndStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;

        reservations.forEach((res) => {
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
    }, [reservations, year, month]);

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
        return reservations
            .filter((res) => {
                const startStr = res.reservation_date || res.date;
                if (!startStr) return false;
                const endStr = res.end_date && res.end_date >= startStr ? res.end_date : startStr;
                return selectedDate >= startStr && selectedDate <= endStr;
            })
            .sort((a, b) => (a.start_time || '').localeCompare(b.start_time || ''));
    }, [reservations, selectedDate]);

    const hourlySlots = useMemo(() => {
        if (!activeFacility) return [];
        const openH = parseInt((activeFacility.opening_time || '08:00').split(':')[0], 10);
        const closeHRaw = parseInt((activeFacility.closing_time || '22:00').split(':')[0], 10);
        const closeH = closeHRaw <= openH ? closeHRaw + 24 : closeHRaw;

        const sourceRes = allReservations.length ? allReservations : reservations;
        const facIdStr = String(activeFacility.id);

        const dayBookings = [];
        sourceRes.forEach((r) => {
            if (String(r.facility_id ?? r.facilityId) !== facIdStr) return;
            if (!['approved', 'pending', 'completed'].includes(r.status)) return;
            windowsOnDate(r, selectedDate).forEach((w) => {
                dayBookings.push({ ...w, reservation: r });
            });
        });

        const dayBlocks = [];
        schedules.forEach((s) => {
            if (String(s.facility_id ?? s.facilityId) !== facIdStr) return;
            if (s.status === 'available') return;
            windowsOnDate({ ...s, reservation_date: s.date }, selectedDate).forEach((w) => {
                dayBlocks.push({ ...w, schedule: s });
            });
        });

        const slots = [];
        for (let h = openH; h < closeH; h++) {
            const slotStart = (h % 24) * 60;
            const slotEnd = slotStart + 60;
            const overlaps = (w) => w.s < slotEnd && w.e > slotStart;

            const booking = dayBookings.find(overlaps);
            const block = !booking ? dayBlocks.find(overlaps) : null;

            slots.push({
                absHour: h,
                timeLabel: `${hourLabel(h)} – ${hourLabel(h + 1)}`,
                state: booking ? 'booked' : block ? 'blocked' : 'available',
                reservation: booking?.reservation || null,
                schedule: block?.schedule || null,
            });
        }
        return slots;
    }, [activeFacility, allReservations, reservations, schedules, selectedDate]);

    const slotCounts = useMemo(() => {
        let available = 0;
        let booked = 0;
        let blocked = 0;
        hourlySlots.forEach((s) => {
            if (s.state === 'available') available += 1;
            else if (s.state === 'booked') booked += 1;
            else blocked += 1;
        });
        return { available, booked, blocked };
    }, [hourlySlots]);

    const shiftMonth = (delta) => {
        setViewMonth(new Date(year, month + delta, 1));
    };

    const goToToday = () => {
        const now = new Date();
        setViewMonth(new Date(now.getFullYear(), now.getMonth(), 1));
        setSelectedDate(todayStr);
    };

    return (
        <div className="space-y-6">
            {/* Calendar Controls & Legend */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => shiftMonth(-1)}
                        className="h-8 w-8 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-[#0b1c30] font-bold flex items-center justify-center transition-colors"
                        aria-label="Previous month"
                    >
                        ‹
                    </button>
                    <h3 className="text-sm sm:text-base font-title font-black text-[#0b1c30] min-w-[140px] text-center">
                        {MONTHS[month]} {year}
                    </h3>
                    <button
                        type="button"
                        onClick={() => shiftMonth(1)}
                        className="h-8 w-8 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-[#0b1c30] font-bold flex items-center justify-center transition-colors"
                        aria-label="Next month"
                    >
                        ›
                    </button>
                    <button
                        type="button"
                        onClick={goToToday}
                        className="ml-1 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-[#0b1c30] transition-colors"
                    >
                        Today
                    </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold">
                    <span className="inline-flex items-center gap-1 text-emerald-700">
                        <span className="h-2 w-2 rounded-full bg-emerald-500" /> Approved
                    </span>
                    <span className="inline-flex items-center gap-1 text-amber-700">
                        <span className="h-2 w-2 rounded-full bg-amber-500" /> Pending
                    </span>
                    <span className="inline-flex items-center gap-1 text-blue-700">
                        <span className="h-2 w-2 rounded-full bg-blue-500" /> Completed
                    </span>
                    <span className="inline-flex items-center gap-1 text-slate-700">
                        <span className="h-2 w-2 rounded-full bg-slate-800" /> No Show
                    </span>
                    <span className="inline-flex items-center gap-1 text-rose-700">
                        <span className="h-2 w-2 rounded-full bg-rose-500" /> Rejected
                    </span>
                </div>
            </div>

            {/* Monthly Grid */}
            <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white">
                <div className="grid grid-cols-7 bg-slate-50 border-b border-slate-200">
                    {DAYS_OF_WEEK.map((d) => (
                        <div
                            key={d}
                            className="py-2.5 text-center text-[10px] sm:text-xs font-extrabold uppercase tracking-wider text-slate-500"
                        >
                            {d}
                        </div>
                    ))}
                </div>

                <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
                    {calendarCells.map((cell, idx) => {
                        if (!cell) {
                            return <div key={`blank-${idx}`} className="min-h-[68px] sm:min-h-[108px] bg-slate-50/40" />;
                        }

                        const dayItems = reservationsByDate[cell.dateStr] || [];
                        const isToday = cell.dateStr === todayStr;
                        const isSelected = cell.dateStr === selectedDate;

                        return (
                            <button
                                key={cell.dateStr}
                                type="button"
                                onClick={() => setSelectedDate(cell.dateStr)}
                                className={`min-h-[68px] sm:min-h-[108px] p-1.5 sm:p-2 text-left flex flex-col justify-start transition-colors focus:outline-none ${
                                    isSelected
                                        ? 'bg-[#0077CC]/8 ring-2 ring-inset ring-[#0077CC]'
                                        : 'hover:bg-slate-50'
                                }`}
                            >
                                <div className="flex items-center justify-between w-full mb-1">
                                    <span
                                        className={`h-6 w-6 rounded-full text-[11px] font-extrabold flex items-center justify-center ${
                                            isToday
                                                ? 'bg-[#0b1c30] text-[#add911]'
                                                : isSelected
                                                    ? 'bg-[#0077CC] text-white'
                                                    : 'text-slate-700'
                                        }`}
                                    >
                                        {cell.day}
                                    </span>
                                    {dayItems.length > 0 && (
                                        <span className="sm:hidden px-1.5 py-0.5 rounded-full bg-[#0b1c30] text-white text-[9px] font-extrabold">
                                            {dayItems.length}
                                        </span>
                                    )}
                                </div>

                                {/* Desktop reservation pills */}
                                <div className="hidden sm:flex flex-col gap-1 w-full">
                                    {dayItems.slice(0, 3).map((res) => {
                                        const facName = res.facility?.name || res.facilityName || 'Facility';
                                        const shortFac = facName.split(' ')[0];
                                        const timeStr = formatTime(res.start_time || res.timeSlot);
                                        return (
                                            <div
                                                key={`${cell.dateStr}-${res.id}`}
                                                className={`px-1.5 py-0.5 rounded-md border text-[10px] font-bold truncate ${getStatusPillClasses(res.status)}`}
                                                title={`${facName} • ${res.user?.name || res.userName || ''} (${formatTimeRange(res.start_time, res.end_time)})`}
                                            >
                                                {shortFac} · {timeStr}
                                            </div>
                                        );
                                    })}
                                    {dayItems.length > 3 && (
                                        <span className="text-[10px] font-extrabold text-[#0077CC] px-1">
                                            +{dayItems.length - 3} more
                                        </span>
                                    )}
                                </div>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Selected Day Details Panel */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                    <div>
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#0077CC]">
                            Selected Date
                        </span>
                        <h4 className="text-sm sm:text-base font-title font-black text-[#0b1c30]">
                            {formatDate(selectedDate)}
                        </h4>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-white border border-slate-200 text-xs font-extrabold text-[#0b1c30]">
                        {selectedDayReservations.length} {selectedDayReservations.length === 1 ? 'Reservation' : 'Reservations'}
                    </span>
                </div>

                {/* Hourly Time Slots: Available vs Booked */}
                {activeFacility && hourlySlots.length > 0 && (
                    <div className="rounded-xl bg-white border border-slate-200 p-3.5 sm:p-4 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                                <h5 className="text-xs font-extrabold uppercase tracking-wider text-[#0b1c30]">
                                    Time Slots · {activeFacility.name}
                                </h5>
                                <p className="text-[11px] text-slate-500 font-medium">
                                    <span className="text-emerald-700 font-bold">{slotCounts.available} Available</span>
                                    {' · '}
                                    <span className="text-[#0077CC] font-bold">{slotCounts.booked} Booked</span>
                                    {slotCounts.blocked > 0 && (
                                        <>
                                            {' · '}
                                            <span className="text-slate-600 font-bold">{slotCounts.blocked} Blocked</span>
                                        </>
                                    )}
                                </p>
                            </div>

                            {facilities.length > 1 && (
                                <div className="flex flex-wrap gap-1.5">
                                    {facilities.map((fac) => {
                                        const isCurrent = String(fac.id) === String(activeFacility.id);
                                        return (
                                            <button
                                                key={fac.id}
                                                type="button"
                                                onClick={() => setActiveFacilityId(fac.id)}
                                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                                                    isCurrent
                                                        ? 'bg-[#0b1c30] text-white border-[#0b1c30]'
                                                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                                                }`}
                                            >
                                                {fac.name}
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                            {hourlySlots.map((slot) => {
                                if (slot.state === 'booked' && slot.reservation) {
                                    const res = slot.reservation;
                                    const userName = res.user?.name || res.userName || 'Reserved';
                                    return (
                                        <div
                                            key={slot.absHour}
                                            className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 ${getStatusPillClasses(res.status)}`}
                                        >
                                            <div className="min-w-0">
                                                <div className="text-xs font-extrabold truncate">{slot.timeLabel}</div>
                                                <div className="text-[11px] font-semibold truncate opacity-90">
                                                    {userName}
                                                </div>
                                            </div>
                                            <span className="shrink-0 px-2 py-0.5 rounded-full bg-white/70 text-[10px] font-extrabold">
                                                {getStatusLabel(res.status)}
                                            </span>
                                        </div>
                                    );
                                }

                                if (slot.state === 'blocked') {
                                    return (
                                        <div
                                            key={slot.absHour}
                                            className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-100 text-slate-600 flex items-center justify-between gap-2"
                                        >
                                            <div className="min-w-0">
                                                <div className="text-xs font-extrabold truncate">{slot.timeLabel}</div>
                                                <div className="text-[11px] font-medium truncate">
                                                    {slot.schedule?.notes || 'Unavailable'}
                                                </div>
                                            </div>
                                            <span className="shrink-0 px-2 py-0.5 rounded-full bg-white text-[10px] font-extrabold text-slate-600">
                                                Blocked
                                            </span>
                                        </div>
                                    );
                                }

                                return (
                                    <div
                                        key={slot.absHour}
                                        className="px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50/60 text-emerald-900 flex items-center justify-between gap-2"
                                    >
                                        <div className="min-w-0">
                                            <div className="text-xs font-extrabold truncate">{slot.timeLabel}</div>
                                            <div className="text-[11px] font-medium text-emerald-700">Open slot</div>
                                        </div>
                                        <span className="shrink-0 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                                            Available
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                {selectedDayReservations.length > 0 ? (
                    <div className="space-y-2.5">
                        {selectedDayReservations.map((res) => (
                            <div
                                key={res.id}
                                className="p-3.5 sm:p-4 rounded-xl bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                                <div className="space-y-1 min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-title font-black text-sm text-[#0b1c30]">
                                            {res.facility?.name || res.facilityName}
                                        </span>
                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${getStatusPillClasses(res.status)}`}>
                                            {getStatusLabel(res.status)}
                                        </span>
                                    </div>
                                    <div className="text-xs text-slate-600 font-medium">
                                        <span className="font-bold text-[#0b1c30]">{res.user?.name || res.userName}</span>
                                        {res.user?.email ? ` (${res.user.email})` : ''}
                                        {(res.event_type || res.eventType || res.custom_event_name) && (
                                            <span> • {res.event_type || res.eventType || res.custom_event_name}</span>
                                        )}
                                    </div>
                                    <div className="text-xs font-semibold text-[#0077CC]">
                                        {formatDate(res.reservation_date || res.date)}
                                        {res.end_date && res.end_date !== res.reservation_date ? ` → ${formatDate(res.end_date)}` : ''}
                                        {' · '}
                                        {formatTimeRange(res.start_time || res.timeSlot, res.end_time)}
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                    {res.status === 'pending' && (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => onApprove(res.id)}
                                                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all"
                                            >
                                                Approve
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => onReject(res.id)}
                                                className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition-all"
                                            >
                                                Reject
                                            </button>
                                        </>
                                    )}

                                    {res.status === 'approved' && (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => onComplete(res.id)}
                                                className="px-2.5 py-1 bg-[#0077CC] hover:bg-[#005fa3] text-white rounded-lg text-xs font-bold transition-all"
                                            >
                                                Mark Done
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => onNoShow(res)}
                                                className="px-2.5 py-1 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-bold transition-all"
                                            >
                                                Mark No Show
                                            </button>
                                        </>
                                    )}

                                    {res.status !== 'cancelled' && res.status !== 'no_show' && res.status !== 'rejected' && res.status !== 'completed' && (
                                        <button
                                            type="button"
                                            onClick={() => onCancel(res)}
                                            className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition-colors"
                                        >
                                            Cancel
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className="text-xs text-slate-400 py-4 text-center">
                        No reservations scheduled for {formatDate(selectedDate)}.
                    </p>
                )}
            </div>
        </div>
    );
}
