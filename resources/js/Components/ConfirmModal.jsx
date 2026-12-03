import React from 'react';
import { createPortal } from 'react-dom';

export default function ConfirmModal({
    isOpen,
    title = 'Confirm Action',
    message = 'Are you sure you want to proceed?',
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    variant = 'danger', // 'danger' | 'dark'
    processing = false,
    onConfirm,
    onClose,
}) {
    if (!isOpen) return null;

    const isDark = variant === 'dark';

    return createPortal(
        <div
            onClick={(e) => e.target === e.currentTarget && !processing && onClose?.()}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
        >
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-5">
                <div className="flex items-start gap-3.5">
                    <div
                        className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
                            isDark
                                ? 'bg-slate-900 text-[#add911]'
                                : 'bg-rose-100 text-rose-600'
                        }`}
                    >
                        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                            />
                        </svg>
                    </div>
                    <div className="flex-1 min-w-0">
                        <h3 className="text-base font-title font-black text-[#0b1c30]">{title}</h3>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">{message}</p>
                    </div>
                    <button
                        type="button"
                        disabled={processing}
                        onClick={onClose}
                        className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                        aria-label="Close modal"
                    >
                        ✕
                    </button>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                    <button
                        type="button"
                        disabled={processing}
                        onClick={onClose}
                        className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors disabled:opacity-50"
                    >
                        {cancelLabel}
                    </button>
                    <button
                        type="button"
                        disabled={processing}
                        onClick={onConfirm}
                        className={`px-5 py-2 text-white rounded-xl text-xs font-extrabold shadow-sm transition-all disabled:opacity-50 ${
                            isDark
                                ? 'bg-[#0b1c30] hover:bg-[#132c4a]'
                                : 'bg-rose-600 hover:bg-rose-700'
                        }`}
                    >
                        {processing ? 'Processing...' : confirmLabel}
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
}
