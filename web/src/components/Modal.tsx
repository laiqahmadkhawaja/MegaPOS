import { X } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  printable?: boolean;
  children: ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = 'max-w-lg',
  printable = false,
  children,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={`${
        printable
          ? 'print:static print:inset-auto print:block print:bg-white print:p-0'
          : 'no-print'
      } fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs`}
    >
      <div
        className={`animate-modal-in w-full ${maxWidth} max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200/80 bg-white shadow-2xl ${
          printable
            ? 'print:max-h-none print:max-w-none print:overflow-visible print:rounded-none print:border-0 print:shadow-none'
            : ''
        }`}
      >
        <div className="no-print flex items-start justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-tactile rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className={printable ? 'p-5 print:p-0' : 'p-5'}>{children}</div>
      </div>
    </div>
  );
}
