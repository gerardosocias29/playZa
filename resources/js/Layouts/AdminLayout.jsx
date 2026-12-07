import React, { useEffect, useState, useRef } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import { getCurrentUser, logoutUser, getReservations } from '@/mockData';
import Toast from '@/Components/Toast';
import { unlockAlarmAudio, playAlarmChime } from '@/utils/alarmSound';

export default function AdminLayout({ children, title }) {
    const { auth } = usePage().props;
    const user = auth?.user || getCurrentUser() || { id: 1, name: 'Admin User', email: 'admin@playza.com', role: 'admin' };
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const [isNotificationOpen, setIsNotificationOpen] = useState(false);
    const [isProfileOpen, setIsProfileOpen] = useState(false);
    const [recentAlerts, setRecentAlerts] = useState([]);
    const [seenAlertIds, setSeenAlertIds] = useState(() => {
        try {
            return JSON.parse(sessionStorage.getItem('playza_admin_seen_alerts') || '[]');
        } catch (e) {
            return [];
        }
    });

    const notificationRef = useRef(null);
    const profileRef = useRef(null);

    useEffect(() => {
        let alerts = [];
        if (auth?.adminPendingReservations !== undefined) {
            alerts = auth.adminPendingReservations;
        } else {
            const reservations = getReservations().filter(r => r.status === 'pending');
            alerts = reservations.slice(0, 5);
        }
        setRecentAlerts(alerts);
    }, [auth?.adminPendingReservations]);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (notificationRef.current && !notificationRef.current.contains(event.target)) {
                setIsNotificationOpen(false);
            }
            if (profileRef.current && !profileRef.current.contains(event.target)) {
                setIsProfileOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const adminNotifications = auth?.adminNotifications || [];
    const unreadAdminNotifsCount = adminNotifications.filter(n => !n.is_read).length;

    // Unlock audio on first user gesture
    useEffect(() => {
        const handleUnlock = () => unlockAlarmAudio();
        window.addEventListener('pointerdown', handleUnlock, { once: true });
        window.addEventListener('keydown', handleUnlock, { once: true });
        return () => {
            window.removeEventListener('pointerdown', handleUnlock);
            window.removeEventListener('keydown', handleUnlock);
        };
    }, []);

    // Real-time Pusher listener for Admin alerts (new registrations, bookings, cancellations)
    useEffect(() => {
        if (!auth?.user?.id || auth.user.role !== 'admin') return;

        let echoChannel = null;
        if (window.Echo) {
            echoChannel = window.Echo.private(`App.Models.User.${auth.user.id}`);
            echoChannel.listen('.notification.created', () => {
                playAlarmChime();
                router.reload({ preserveScroll: true, preserveState: true });
            });
        }

        return () => {
            if (echoChannel) {
                window.Echo.leave(`App.Models.User.${auth.user.id}`);
            }
        };
    }, [auth?.user?.id]);

    const handleToggleNotifications = () => {
        const nextState = !isNotificationOpen;
        setIsNotificationOpen(nextState);

        // When opened, mark current alerts & notifications as read so the red badge count is dismissed
        if (nextState && recentAlerts.length > 0) {
            const newSeen = Array.from(new Set([...seenAlertIds, ...recentAlerts.map(a => a.id)]));
            setSeenAlertIds(newSeen);
            try {
                sessionStorage.setItem('playza_admin_seen_alerts', JSON.stringify(newSeen));
            } catch (e) { }
        }
        if (nextState && unreadAdminNotifsCount > 0) {
            router.post('/admin/notifications/read-all', {}, { preserveScroll: true, preserveState: true });
        }
    };

    const unreadAlerts = recentAlerts.filter(alert => !seenAlertIds.includes(alert.id));
    const totalBellBadge = unreadAlerts.length + unreadAdminNotifsCount;
    const pendingReservationsCount = auth?.adminPendingCount ?? recentAlerts.length;
    const pendingUsersCount = auth?.adminPendingUsersCount ?? 0;

    const handleLogout = (e) => {
        e.preventDefault();
        logoutUser();
        router.post('/logout');
    };



    const menuGroups = [
        {
            title: 'MENU',
            items: [
                { name: 'Dashboard', href: '/admin/dashboard', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6' },
                {
                    name: 'User Directory',
                    href: '/admin/users',
                    icon: 'M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8zm7-3a3 3 0 11-5.83 1c.42-.58.91-1.1 1.43-1.54M17 21v-2a4 4 0 00-3-3.87',
                    badge: pendingUsersCount > 0 ? pendingUsersCount : null,
                },
                { name: 'Facility Registry', href: '/admin/facilities', icon: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4' },
                {
                    name: 'Reservations',
                    href: '/admin/reservations',
                    icon: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
                    badge: pendingReservationsCount > 0 ? pendingReservationsCount : null,
                },
                { name: 'Schedules', href: '/admin/schedules', icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z' }
            ]
        },
        {
            title: 'SUPPORT',
            items: [
                { name: 'Reports', href: '/admin/reports', icon: 'M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' }
            ]
        }
    ];

    const currentPath = window.location.pathname;

    return (
        <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col md:flex-row font-sans">

            {/* Mobile Sidebar Backdrop */}
            {isMobileMenuOpen && (
                <div
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-30 md:hidden"
                />
            )}

            {/* Sidebar */}
            <aside className={`w-72 max-w-[85vw] bg-slate-950 text-slate-300 flex flex-col fixed md:sticky inset-y-0 left-0 h-dvh md:h-screen z-40 transition-transform duration-300 md:translate-x-0 border-r border-slate-800 shadow-2xl ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}`}>
                {/* Brand Logo Section */}
                <div className="flex items-center justify-between px-5 py-5 border-b border-slate-800 bg-slate-950/90">
                    <Link href="/admin/dashboard" className="flex items-center gap-3">
                        <img
                            src="/images/playza_horizontal.png"
                            alt="PlayZa Logo"
                            className="h-10 object-contain drop-shadow-md brightness-0 invert"
                        />
                    </Link>
                    <button
                        onClick={() => setIsMobileMenuOpen(false)}
                        className="md:hidden p-1 hover:text-white"
                    >
                        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                {/* Sidebar Navigation grouped like TailAdmin */}
                <div className="flex-1 overflow-y-auto px-4 py-6 space-y-6 flex flex-col justify-between">
                    <div className="space-y-6">
                        {menuGroups.map((group) => (
                            <div key={group.title} className="space-y-2">
                                <h3 className="px-3 text-[10px] font-bold tracking-[0.18em] text-slate-400 uppercase">
                                    {group.title}
                                </h3>
                                <ul className="space-y-1">
                                    {group.items.map((item) => {
                                        const isActive = currentPath === item.href;
                                        return (
                                            <li key={item.name}>
                                                <Link
                                                    href={item.href}
                                                    className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-semibold transition-all duration-150 ${isActive
                                                        ? 'bg-indigo-500/15 text-white shadow-inner ring-1 ring-indigo-400/40 border-l-4 border-indigo-400'
                                                        : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                                                        }`}
                                                    onClick={() => setIsMobileMenuOpen(false)}
                                                >
                                                    <div className="flex items-center gap-3">
                                                        <svg className={`h-5 w-5 ${isActive ? 'text-indigo-300' : 'text-slate-400'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={item.icon} />
                                                        </svg>
                                                        <span>{item.name}</span>
                                                    </div>
                                                    {item.badge && (
                                                        <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-white font-extrabold text-[10px] flex items-center justify-center shrink-0">
                                                            {item.badge}
                                                        </span>
                                                    )}
                                                </Link>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </div>
                        ))}
                    </div>

                    {/* Logout Button */}
                    <div className="pt-6 border-t border-slate-700/30">
                        <button
                            onClick={handleLogout}
                            className="group w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-300 hover:text-rose-300 hover:bg-rose-500/10 transition-all duration-150 text-left cursor-pointer"
                        >
                            <svg className="h-5 w-5 text-slate-400 group-hover:text-rose-300 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                            </svg>
                            Logout
                        </button>
                    </div>
                </div>
            </aside>

            {/* Main Layout Area */}
            <div className="flex-1 flex flex-col min-w-0 md:h-screen md:overflow-y-auto">

                {/* Header */}
                <header className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 bg-white border-b border-slate-200 sticky top-0 z-30 shadow-sm">
                    {/* Header Left: Mobile Toggle & Compact Logo */}
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                        <button
                            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                            className="md:hidden p-2 -ml-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
                            aria-label="Open Navigation Menu"
                        >
                            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                            </svg>
                        </button>
                        <Link href="/admin/dashboard" className="md:hidden flex items-center">
                            <img
                                src="/images/playza_horizontal.png"
                                alt="PlayZa"
                                className="h-7 object-contain"
                            />
                        </Link>
                    </div>

                    {/* Header Right: Controls & Menus */}
                    <div className="flex items-center gap-4">
                        {/* Notification Bell Dropdown */}
                        <div className="relative" ref={notificationRef}>
                            <button
                                onClick={handleToggleNotifications}
                                className="p-2 text-slate-400 hover:text-indigo-600 rounded-full hover:bg-slate-100 relative focus:outline-none transition-colors"
                                aria-label="Notifications"
                            >
                                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                                </svg>
                                {totalBellBadge > 0 && (
                                    <span className="absolute top-1 right-1 h-4 min-w-[16px] px-1 rounded-full bg-rose-500 text-white font-extrabold text-[8px] flex items-center justify-center border border-white">
                                        {totalBellBadge}
                                    </span>
                                )}
                            </button>

                            {isNotificationOpen && (
                                <div className="absolute -right-12 sm:right-0 mt-3.5 w-[calc(100vw-2rem)] sm:w-80 max-w-xs bg-white border border-slate-200 rounded-xl shadow-xl z-50 py-3">
                                    <div className="px-4 pb-2 border-b border-slate-100 flex justify-between items-center">
                                        <span className="text-xs font-bold text-slate-900">Notifications</span>
                                        {recentAlerts.length > 0 ? (
                                            <span className="text-[10px] text-indigo-600 font-bold bg-indigo-50 px-2 py-0.5 rounded-full">{recentAlerts.length} Pending</span>
                                        ) : adminNotifications.length > 0 ? (
                                            <span className="text-[10px] text-slate-500 font-bold bg-slate-100 px-2 py-0.5 rounded-full">{adminNotifications.length} Recent</span>
                                        ) : (
                                            <span className="text-[10px] text-slate-400 font-medium">All caught up</span>
                                        )}
                                    </div>
                                    <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                                        {recentAlerts.map(alert => (
                                            <Link
                                                key={`pending-${alert.id}`}
                                                href="/admin/reservations"
                                                onClick={() => setIsNotificationOpen(false)}
                                                className="block px-4 py-3 hover:bg-slate-50 text-left transition-colors"
                                            >
                                                <span className="block text-xs font-semibold text-slate-800">Pending reservation request</span>
                                                <span className="block text-[10px] text-slate-500 mt-1 truncate">{alert.userName} &bull; {alert.facilityName}</span>
                                            </Link>
                                        ))}
                                        {adminNotifications.map(notif => {
                                            const isRegistration = notif.type === 'registration';
                                            const isCancellation = notif.type === 'cancellation';
                                            const targetHref = isRegistration ? '/admin/users' : '/admin/reservations';
                                            const titleText = isRegistration
                                                ? 'New User Registration'
                                                : isCancellation
                                                    ? 'Reservation Cancelled'
                                                    : notif.type === 'reservation_request'
                                                        ? 'New Reservation Request'
                                                        : 'Booking Update';
                                            const titleColor = isCancellation
                                                ? 'text-rose-700'
                                                : isRegistration
                                                    ? 'text-indigo-700'
                                                    : 'text-[#0077CC]';

                                            return (
                                                <Link
                                                    key={`notif-${notif.id}`}
                                                    href={targetHref}
                                                    onClick={() => setIsNotificationOpen(false)}
                                                    className={`block px-4 py-3 hover:bg-slate-50 text-left transition-colors ${!notif.is_read ? 'bg-indigo-50/40' : ''}`}
                                                >
                                                    <span className={`block text-xs font-semibold ${titleColor}`}>
                                                        {titleText}
                                                    </span>
                                                    <span className="block text-[11px] text-slate-600 mt-0.5 leading-snug">{notif.message}</span>
                                                </Link>
                                            );
                                        })}
                                        {recentAlerts.length === 0 && adminNotifications.length === 0 && (
                                            <div className="px-4 py-6 text-center text-xs text-slate-400">
                                                No recent alerts or pending bookings.
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* User Profile Dropdown */}
                        <div className="relative" ref={profileRef}>
                            <button
                                onClick={() => setIsProfileOpen(!isProfileOpen)}
                                className="flex items-center gap-2.5 focus:outline-none text-left"
                            >
                                <div className="hidden sm:block">
                                    <span className="block text-sm font-semibold text-slate-850 leading-none">{user.name}</span>
                                    <span className="block text-[10px] text-slate-450 uppercase font-extrabold tracking-wider mt-1">{user.role}</span>
                                </div>
                                <div className="h-9 w-9 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center font-bold text-sm text-white border border-indigo-200 shadow-sm shrink-0">
                                    A
                                </div>
                                <svg className={`h-4 w-4 text-slate-400 transition-transform duration-200 ${isProfileOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                                </svg>
                            </button>

                            {isProfileOpen && (
                                <div className="absolute right-0 mt-3.5 w-48 bg-white border border-slate-200 rounded-xl shadow-xl z-50 py-1.5 text-sm">
                                    <div className="px-4 py-2 border-b border-slate-100 sm:hidden">
                                        <span className="block text-sm font-semibold text-slate-800 leading-none">{user.name}</span>
                                        <span className="block text-[10px] text-slate-450 uppercase font-extrabold tracking-wider mt-1">{user.role}</span>
                                    </div>
                                    <div className="p-1">
                                        <Link
                                            href="/admin/dashboard"
                                            onClick={() => setIsProfileOpen(false)}
                                            className="flex items-center gap-2 px-3 py-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-50 transition-colors"
                                        >
                                            Dashboard
                                        </Link>
                                        <Link
                                            href="/admin/reports"
                                            onClick={() => setIsProfileOpen(false)}
                                            className="flex items-center gap-2 px-3 py-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-50 transition-colors"
                                        >
                                            System Logs
                                        </Link>
                                    </div>
                                    <div className="border-t border-slate-100 p-1">
                                        <button
                                            onClick={handleLogout}
                                            className="w-full flex items-center gap-2 px-3 py-2 text-rose-600 hover:bg-rose-50 rounded-lg text-left transition-colors font-semibold"
                                        >
                                            Sign Out
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </header>

                {/* Content Container */}
                <div className="flex-1 p-4 sm:p-6 md:p-8 max-w-7xl w-full mx-auto">
                    {children}
                </div>
            </div>
            <Toast />
        </div>
    );
}
