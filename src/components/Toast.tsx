import { IconInfo, IconX } from './Icons';

export interface ToastMessage {
  id?: number;
  kind: 'error' | 'info';
  text: string;
}

export function Toast({ toast, onClose }: { toast: ToastMessage | null; onClose?: () => void }) {
  if (!toast) return null;
  return (
    <div className={`toast toast-${toast.kind}`} role="status">
      <span className="toast-icon">{toast.kind === 'error' ? <IconX size={18} /> : <IconInfo size={18} />}</span>
      <span>{toast.text}</span>
      {onClose && (
        <button type="button" onClick={onClose} aria-label="إغلاق التنبيه">
          <IconX size={16} />
        </button>
      )}
    </div>
  );
}
