import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Bell, X, AlertTriangle, FileText, MessageSquare, AlertCircle, Calendar } from 'lucide-react';

export default function NotificationBell({ doctorId }) {
    const [notifications, setNotifications] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [showPanel, setShowPanel] = useState(false);
    const panelRef = useRef(null);

    // Fetch notifications
    const fetchNotifications = useCallback(async () => {
        try {
            const res = await fetch(`http://localhost:3000/notifications/${doctorId}`);
            const data = await res.json();
            setNotifications(data);
        } catch (error) {
            console.error("Failed to fetch notifications", error);
        }
    }, [doctorId]);

    // Fetch unread count
    const fetchUnreadCount = useCallback(async () => {
        try {
            const res = await fetch(`http://localhost:3000/notifications/${doctorId}/unread-count`);
            const data = await res.json();
            setUnreadCount(data.count);
        } catch (error) {
            console.error("Failed to fetch unread count", error);
        }
    }, [doctorId]);

    // Poll for updates every 30 seconds
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        fetchUnreadCount();
        const interval = setInterval(fetchUnreadCount, 30000);
        return () => clearInterval(interval);
    }, [fetchUnreadCount]);

    // Load notifications when panel opens
    useEffect(() => {
        if (showPanel) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            fetchNotifications();
        }
    }, [showPanel, fetchNotifications]);

    // Close panel when clicking outside
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (panelRef.current && !panelRef.current.contains(event.target)) {
                setShowPanel(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Mark notification as read
    const markAsRead = async (id) => {
        try {
            await fetch(`http://localhost:3000/notifications/mark-read/${id}`, { method: 'POST' });
            setNotifications(prev => prev.map(n => n.id === id ? { ...n, isRead: true } : n));
            fetchUnreadCount();
        } catch (error) {
            console.error("Failed to mark as read", error);
        }
    };

    // Get icon and color by type
    const getNotificationStyle = (notification) => {
        switch (notification.type) {
            case 'EMERGENCY':
                return { icon: AlertCircle, color: 'text-red-600', bg: 'bg-red-50', border: 'border-red-200' };
            case 'CONFLICT_WARNING':
                return { icon: AlertTriangle, color: 'text-orange-600', bg: 'bg-orange-50', border: 'border-orange-200' };
            case 'MESSAGE':
                return { icon: MessageSquare, color: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-200' };
            case 'APPOINTMENT':
                return { icon: Calendar, color: 'text-emerald-600', bg: 'bg-emerald-50', border: 'border-emerald-200' };
            case 'NEW_PRESCRIPTION':
            default:
                return { icon: FileText, color: 'text-gray-600', bg: 'bg-gray-50', border: 'border-gray-200' };
        }
    };

    // Format time ago
    const timeAgo = (date) => {
        const seconds = Math.floor((new Date() - new Date(date)) / 1000);
        if (seconds < 60) return `${seconds}s ago`;
        if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
        if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
        return `${Math.floor(seconds / 86400)}d ago`;
    };

    return (
        <div className="relative" ref={panelRef}>
            {/* Bell Button */}
            <button
                onClick={() => setShowPanel(!showPanel)}
                className="relative p-2 rounded-full hover:bg-gray-100 transition-colors"
            >
                <Bell size={22} className="text-gray-600" />
                {unreadCount > 0 && (
                    <span className="absolute top-0 right-0 bg-red-500 text-white text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center">
                        {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                )}
            </button>

            {/* Notification Panel */}
            {showPanel && (
                <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-4 w-80 bg-white rounded-2xl shadow-2xl border border-gray-200 z-50 max-h-[500px] overflow-hidden flex flex-col transform origin-bottom transition-all">

                    {/* Header */}
                    <div className="p-4 border-b border-gray-200 flex justify-between items-center">
                        <h3 className="text-lg font-bold text-gray-900">Notifications</h3>
                        <button onClick={() => setShowPanel(false)} className="p-1 hover:bg-gray-100 rounded-full">
                            <X size={18} className="text-gray-400" />
                        </button>
                    </div>

                    {/* Notification List */}
                    <div className="overflow-y-auto flex-1">
                        {notifications.length === 0 ? (
                            <div className="p-8 text-center text-gray-400">
                                <Bell size={48} className="mx-auto mb-4 opacity-30" />
                                <p className="text-sm font-medium">No notifications yet</p>
                            </div>
                        ) : (
                            <div className="divide-y divide-gray-100">
                                {notifications.map(notification => {
                                    const style = getNotificationStyle(notification);
                                    const Icon = style.icon;

                                    return (
                                        <div
                                            key={notification.id}
                                            onClick={() => !notification.isRead && markAsRead(notification.id)}
                                            className={`p-4 cursor-pointer transition-all ${notification.isRead ? 'bg-white' : 'bg-blue-50/30'
                                                } hover:bg-gray-50`}
                                        >
                                            <div className="flex gap-3">
                                                <div className={`flex-shrink-0 p-2 rounded-full ${style.bg}`}>
                                                    <Icon size={20} className={style.color} />
                                                </div>

                                                <div className="flex-1 min-w-0">
                                                    <div className="flex items-start justify-between gap-2">
                                                        <p className={`text-sm font-bold ${notification.isRead ? 'text-gray-700' : 'text-gray-900'}`}>
                                                            {notification.title}
                                                        </p>
                                                        <span className="text-xs text-gray-400 whitespace-nowrap">
                                                            {timeAgo(notification.createdAt)}
                                                        </span>
                                                    </div>

                                                    <p className="text-xs text-gray-600 mt-1 line-clamp-2">
                                                        {notification.message}
                                                    </p>

                                                    {notification.patient && (
                                                        <p className="text-xs text-gray-400 mt-2">
                                                            Patient: <span className="font-semibold text-gray-600">{notification.patient.name}</span>
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Footer */}
                    {notifications.length > 0 && (
                        <div className="p-3 border-t border-gray-200 bg-gray-50">
                            <button
                                onClick={() => setShowPanel(false)}
                                className="w-full text-center text-xs font-bold text-gray-500 hover:text-gray-700"
                            >
                                Close
                            </button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
