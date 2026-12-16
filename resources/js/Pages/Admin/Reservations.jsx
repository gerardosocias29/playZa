import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Head, router } from '@inertiajs/react';
import AdminLayout from '@/Layouts/AdminLayout';
import AvailabilityModal from '@/Components/AvailabilityModal';
import AdminReservationCalendar from '@/Components/AdminReservationCalendar';
import { formatDate, formatTimeRange } from '@/utils/dateTime';

export default function Reservations({ reservations = [], facilities = [], schedules = [] }) {
    const [viewMode, setViewMode] = useState('table'); // 'table' | 'calendar'
    const [filter, setFilter] = useState('all');
    const [facilityFilter, setFacilityFilter] = useState('all');
    const [search, setSearch] = useState('');
    const [isEventModalOpen, setIsEventModalOpen] = useState(false);
    const [confirmModal, setConfirmModal] = useState(null);
    const [isSubmittingAction, setIsSubmittingAction] = useState(false);

    const statusOptions = [
        { value: 'all', label: 'All Statuses' },
        { value: 'pending', label: 'Pending' },
        { value: 'approved', label: 'Approved' },
        { value: 'completed', label: 'Completed' },
        { value: 'no_show', label: 'No Show' },
        { value: 'rejected', label: 'Rejected' },
        { value: 'cancelled', label: 'Cancelled' },
    ];

    const facilityOptions = Array.from(
        new Set([
            ...facilities.map((f) => f.name).filter(Boolean),
            ...reservations.map((r) => r.facility?.name || r.facilityName).filter(Boolean),
        ])
    ).sort((a, b) => a.localeCompare(b));

    const handleApprove = (id) => {
        router.patch(route('admin.reservations.approve', id));
    };

    const handleReject = (id) => {
        router.patch(route('admin.reservations.reject', id));
    };

    const handleComplete = (id) => {
        router.patch(route('admin.reservations.complete', id), {}, { preserveScroll: true });
    };

    const handleCancel = (res) => {
        setConfirmModal({ type: 'cancel', reservation: res });
    };

    const handleNoShow = (res) => {
        setConfirmModal({ type: 'no_show', reservation: res });
    };

    const handleConfirmAction = () => {
        if (!confirmModal || isSubmittingAction) return;
        const routeName =
            confirmModal.type === 'no_show'
                ? 'admin.reservations.no-show'
                : 'admin.reservations.cancel';

        setIsSubmittingAction(true);
        router.patch(route(routeName, confirmModal.reservation.id), {}, {
            preserveScroll: true,
            onFinish: () => {
                setIsSubmittingAction(false);
                setConfirmModal(null);
            },
        });
    };

    const filteredReservations = reservations
        .filter(res => {
            const matchesFilter = filter === 'all' || res.status === filter;
            const userName = res.user?.name || res.userName || '';
            const facilityName = res.facility?.name || res.facilityName || '';
            const matchesFacility =
                facilityFilter === 'all' ||
                facilityName.toLowerCase() === facilityFilter.toLowerCase();
            const matchesSearch = userName.toLowerCase().includes(search.toLowerCase()) ||
                facilityName.toLowerCase().includes(search.toLowerCase());
            return matchesFilter && matchesFacility && matchesSearch;
        })
        .sort((a, b) => {
            const facA = (a.facility?.name || a.facilityName || '').toLowerCase();
            const facB = (b.facility?.name || b.facilityName || '').toLowerCase();
            if (facA !== facB) return facA.localeCompare(facB);

            const dateA = a.reservation_date || a.date || '';
            const dateB = b.reservation_date || b.date || '';
            if (dateA !== dateB) return dateB.localeCompare(dateA);

            const timeA = a.start_time || a.timeSlot || '';
            const timeB = b.start_time || b.timeSlot || '';
            return timeB.localeCompare(timeA);
        });

    const groupedReservations = filteredReservations.reduce((groups, res) => {
        const facilityName = res.facility?.name || res.facilityName || 'Unassigned Facility';
        const existingGroup = groups.find((g) => g.facilityName === facilityName);
        if (existingGroup) {
            existingGroup.items.push(res);
        } else {
            groups.push({ facilityName, items: [res] });
        }
        return groups;
    }, []);

    return (
        <AdminLayout title="Reservation Management">
            <Head title="Reservations - PlayZa" />

            <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <h2 className="text-xl font-title font-black text-[#0b1c30]">Reservation & Event Management</h2>
                        <p className="text-xs text-slate-500 font-medium mt-1">Approve user requests, mark attendance/no-show, or reserve facilities for Tournaments & Intramurals.</p>
                    </div>
                    <button
                        onClick={() => setIsEventModalOpen(true)}
                        className="px-5 py-3 bg-[#0b1c30] hover:bg-[#132c4a] text-white rounded-xl text-xs font-extrabold shadow-md transition-all flex items-center gap-2 self-start sm:self-auto hover-scale cursor-pointer"
                    >
                        <svg className="h-4 w-4 text-[#add911]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                        + Reserve for Tournament / Intrams <span className="text-[#add911]">→</span>
                    </button>
                </div>

                <div className="glass-panel p-4 sm:p-6 rounded-2xl border border-slate-200 bg-white shadow-sm">
                    {/* Filters / Search */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                        <div className="relative flex-1 max-w-md">
                            <input
                                type="text"
                                placeholder="Filter by facility or user name..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="block w-full pl-10 pr-4 py-2.5 bg-white border border-slate-250 rounded-xl focus:ring-2 focus:ring-[#0077CC] text-slate-900 placeholder-slate-400 text-xs font-medium"
                            />
                            <svg className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                            </svg>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                            {/* Facility Filter Dropdown */}
                            <div className="flex items-center gap-2">
                                <label htmlFor="facility-filter" className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                                    Facility
                                </label>
                                <select
                                    id="facility-filter"
                                    value={facilityFilter}
                                    onChange={(e) => setFacilityFilter(e.target.value)}
                                    className="pl-3 pr-8 py-2 bg-white border border-slate-250 rounded-xl text-xs font-bold text-[#0b1c30] focus:ring-2 focus:ring-[#0077CC] focus:border-[#0077CC] shadow-xs cursor-pointer"
                                >
                                    <option value="all">All Facilities</option>
                                    {facilityOptions.map((name) => (
                                        <option key={name} value={name}>
                                            {name}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {/* Status Filter Dropdown */}
                            <div className="flex items-center gap-2">
                                <label htmlFor="status-filter" className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                                    Status
                                </label>
                                <select
                                    id="status-filter"
                                    value={filter}
                                    onChange={(e) => setFilter(e.target.value)}
                                    className="pl-3 pr-8 py-2 bg-white border border-slate-250 rounded-xl text-xs font-bold text-[#0b1c30] focus:ring-2 focus:ring-[#0077CC] focus:border-[#0077CC] shadow-xs cursor-pointer"
                                >
                                    {statusOptions.map((opt) => (
                                        <option key={opt.value} value={opt.value}>
                                            {opt.label}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {/* Table / Calendar View Toggle */}
                            <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200">
                                <button
                                    type="button"
                                    onClick={() => setViewMode('table')}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all flex items-center gap-1.5 ${
                                        viewMode === 'table'
                                            ? 'bg-[#0b1c30] text-white shadow-xs'
                                            : 'text-slate-600 hover:text-[#0b1c30]'
                                    }`}
                                >
                                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
                                    </svg>
                                    Table
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setViewMode('calendar')}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all flex items-center gap-1.5 ${
                                        viewMode === 'calendar'
                                            ? 'bg-[#0b1c30] text-white shadow-xs'
                                            : 'text-slate-600 hover:text-[#0b1c30]'
                                    }`}
                                >
                                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                    </svg>
                                    Calendar
                                </button>
                            </div>
                        </div>
                    </div>

                    {viewMode === 'calendar' ? (
                        <AdminReservationCalendar
                            reservations={filteredReservations}
                            allReservations={reservations}
                            facilities={facilities}
                            schedules={schedules}
                            selectedFacilityName={facilityFilter}
                            onApprove={handleApprove}
                            onReject={handleReject}
                            onComplete={handleComplete}
                            onNoShow={handleNoShow}
                            onCancel={handleCancel}
                        />
                    ) : (
                    <>
                    {/* Table */}
                    <div className="overflow-x-auto -mx-1 px-1">
                        <table className="w-full min-w-[740px] text-left border-collapse text-xs">
                            <thead>
                                <tr className="border-b border-slate-200 text-slate-500 font-extrabold uppercase tracking-wider">
                                    <th className="py-3 px-4 whitespace-nowrap">Facility</th>
                                    <th className="py-3 px-4 whitespace-nowrap">User</th>
                                    <th className="py-3 px-4 whitespace-nowrap">Event Type</th>
                                    <th className="py-3 px-4 whitespace-nowrap">Date & Time</th>
                                    <th className="py-3 px-4 whitespace-nowrap">Status</th>
                                    <th className="py-3 px-4 text-center whitespace-nowrap">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                                {groupedReservations.length > 0 ? (
                                    groupedReservations.map((group) => (
                                        <React.Fragment key={group.facilityName}>
                                            <tr className="bg-slate-50/90 border-y border-slate-200">
                                                <td colSpan="6" className="py-2.5 px-4">
                                                    <div className="flex items-center justify-between">
                                                        <span className="text-xs font-title font-black uppercase tracking-wider text-[#0b1c30]">
                                                            {group.facilityName}
                                                        </span>
                                                        <span className="px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-[10px] font-extrabold text-[#0077CC]">
                                                            {group.items.length} {group.items.length === 1 ? 'reservation' : 'reservations'}
                                                        </span>
                                                    </div>
                                                </td>
                                            </tr>
                                            {group.items.map((res) => (
                                                <tr key={res.id} className="hover:bg-slate-50/80 transition-colors">
                                                    <td className="py-4 px-4 font-bold text-[#0b1c30]">
                                                        {res.facility?.name || res.facilityName}
                                                    </td>
                                                    <td className="py-4 px-4">
                                                        <div>
                                                            <div className="text-[#0b1c30] font-bold">{res.user?.name || res.userName}</div>
                                                            <div className="text-[11px] text-slate-500">{res.user?.email}</div>
                                                        </div>
                                                    </td>
                                                    <td className="py-4 px-4 text-xs font-semibold">
                                                        <div className="font-bold text-[#0b1c30]">{res.event_type || res.eventType || res.custom_event_name || '--'}</div>
                                                        {res.organization_or_school && (
                                                            <div className="text-[11px] text-indigo-700 font-bold mt-0.5 flex items-center gap-1.5">
                                                                <svg className="w-3 h-3 text-indigo-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                                                                </svg>
                                                                <span>{res.organization_or_school}</span>
                                                            </div>
                                                        )}
                                                        {res.contact_person && (
                                                            <div className="text-[10px] text-slate-500 font-medium mt-0.5 flex items-center gap-1.5">
                                                                <svg className="w-3 h-3 text-slate-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                                                                </svg>
                                                                <span>{res.contact_person} {res.contact_number ? `• ${res.contact_number}` : ''}</span>
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="py-4 px-4 text-xs whitespace-nowrap">
                                                        <div className="font-semibold text-[#0b1c30]">
                                                            {formatDate(res.reservation_date || res.date)}
                                                            {res.end_date && res.end_date !== res.reservation_date && (
                                                                <span className="text-[#0077CC]"> → {formatDate(res.end_date)}</span>
                                                            )}
                                                        </div>
                                                        <div className="text-slate-500 font-medium">{formatTimeRange(res.start_time || res.timeSlot, res.end_time)}</div>
                                                    </td>
                                                    <td className="py-4 px-4 whitespace-nowrap">
                                                        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-extrabold ${res.status === 'approved'
                                                            ? 'bg-emerald-100 text-emerald-800'
                                                            : res.status === 'completed'
                                                                ? 'bg-blue-100 text-blue-800'
                                                                : res.status === 'pending'
                                                                    ? 'bg-amber-100 text-amber-800'
                                                                    : res.status === 'no_show'
                                                                        ? 'bg-slate-800 text-slate-200'
                                                                        : res.status === 'rejected'
                                                                            ? 'bg-rose-100 text-rose-800'
                                                                            : 'bg-slate-100 text-slate-600'
                                                            }`}>
                                                            {res.status === 'completed' ? 'Completed' : res.status === 'no_show' ? 'No Show' : res.status === 'cancelled' ? 'Cancelled' : res.status === 'approved' ? 'Approved' : res.status === 'rejected' ? 'Rejected' : res.status === 'pending' ? 'Pending' : res.status}
                                                        </span>
                                                    </td>
                                                    <td className="py-4 px-4 text-right whitespace-nowrap">
                                                        <div className="flex items-center justify-end gap-1.5">
                                                            {res.status === 'pending' && (
                                                                <>
                                                                    <button
                                                                        onClick={() => handleApprove(res.id)}
                                                                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all"
                                                                    >
                                                                        Approve
                                                                    </button>
                                                                    <button
                                                                        onClick={() => handleReject(res.id)}
                                                                        className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition-all"
                                                                    >
                                                                        Reject
                                                                    </button>
                                                                </>
                                                            )}

                                                            {res.status === 'approved' && (
                                                                <button
                                                                    onClick={() => handleComplete(res.id)}
                                                                    className="px-2.5 py-1 bg-[#0077CC] hover:bg-[#005fa3] text-white rounded-lg text-xs font-bold transition-all"
                                                                >
                                                                    Mark Done
                                                                </button>
                                                            )}

                                                            {res.status === 'approved' && (
                                                                <button
                                                                    onClick={() => handleNoShow(res)}
                                                                    className="px-2.5 py-1 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-bold transition-all"
                                                                >
                                                                    Mark No Show
                                                                </button>
                                                            )}

                                                            {res.status !== 'cancelled' && res.status !== 'no_show' && res.status !== 'rejected' && res.status !== 'completed' && (
                                                                <button
                                                                    onClick={() => handleCancel(res)}
                                                                    className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition-colors"
                                                                >
                                                                    Cancel
                                                                </button>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </React.Fragment>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan="6" className="py-8 text-center text-slate-400 text-sm">
                                            No reservations found matching filter.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                    </>
                    )}
                </div>

                {/* Tournament / Custom Event Reservation Modal using AvailabilityModal */}
                <AvailabilityModal
                    isOpen={isEventModalOpen}
                    onClose={() => setIsEventModalOpen(false)}
                    facilities={facilities}
                    facility={facilities[0]}
                    reservations={reservations}
                    schedules={schedules}
                />
            </div>

            {/* Confirmation Modal for Mark No Show & Cancel */}
            {confirmModal && createPortal(
                <div
                    onClick={(e) => e.target === e.currentTarget && !isSubmittingAction && setConfirmModal(null)}
                    className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
                >
                    <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-5">
                        <div className="flex items-start gap-3.5">
                            <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
                                confirmModal.type === 'no_show'
                                    ? 'bg-slate-900 text-[#add911]'
                                    : 'bg-rose-100 text-rose-600'
                            }`}>
                                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                                </svg>
                            </div>
                            <div className="flex-1 min-w-0">
                                <h3 className="text-base font-title font-black text-[#0b1c30]">
                                    {confirmModal.type === 'no_show' ? 'Flag as No Show' : 'Cancel Reservation'}
                                </h3>
                                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                                    {confirmModal.type === 'no_show'
                                        ? 'Are you sure you want to flag this reservation as NO SHOW? The user will be notified.'
                                        : 'Are you sure you want to cancel this reservation? The user will be notified.'}
                                </p>
                            </div>
                            <button
                                type="button"
                                disabled={isSubmittingAction}
                                onClick={() => setConfirmModal(null)}
                                className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                                aria-label="Close modal"
                            >
                                ✕
                            </button>
                        </div>

                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs space-y-1">
                            <div className="flex justify-between gap-2">
                                <span className="text-slate-500 font-semibold">Facility</span>
                                <span className="font-bold text-[#0b1c30] text-right">
                                    {confirmModal.reservation.facility?.name || confirmModal.reservation.facilityName}
                                </span>
                            </div>
                            <div className="flex justify-between gap-2">
                                <span className="text-slate-500 font-semibold">User</span>
                                <span className="font-bold text-[#0b1c30] text-right">
                                    {confirmModal.reservation.user?.name || confirmModal.reservation.userName}
                                </span>
                            </div>
                            <div className="flex justify-between gap-2">
                                <span className="text-slate-500 font-semibold">Schedule</span>
                                <span className="font-semibold text-slate-700 text-right">
                                    {formatDate(confirmModal.reservation.reservation_date || confirmModal.reservation.date)} • {formatTimeRange(confirmModal.reservation.start_time || confirmModal.reservation.timeSlot, confirmModal.reservation.end_time)}
                                </span>
                            </div>
                        </div>

                        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                            <button
                                type="button"
                                disabled={isSubmittingAction}
                                onClick={() => setConfirmModal(null)}
                                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors disabled:opacity-50"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={isSubmittingAction}
                                onClick={handleConfirmAction}
                                className={`px-5 py-2 text-white rounded-xl text-xs font-extrabold shadow-sm transition-all disabled:opacity-50 ${
                                    confirmModal.type === 'no_show'
                                        ? 'bg-[#0b1c30] hover:bg-[#132c4a]'
                                        : 'bg-rose-600 hover:bg-rose-700'
                                }`}
                            >
                                {isSubmittingAction
                                    ? 'Processing...'
                                    : confirmModal.type === 'no_show'
                                        ? 'Confirm No Show'
                                        : 'Confirm Cancellation'}
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </AdminLayout>
    );
}
