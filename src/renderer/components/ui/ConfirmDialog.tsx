import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { Button } from './Button';
import { Modal } from './Modal';

export type ConfirmDialogVariant = 'danger' | 'warning' | 'primary';

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (reason?: string) => void | Promise<void>;
  title: string;
  description?: string;
  variant?: ConfirmDialogVariant;
  confirmLabel?: string;
  cancelLabel?: string;
  loading?: boolean;
  loadingText?: string;
  requireReason?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  requireCheckbox?: boolean;
  checkboxLabel?: string;
  children?: ReactNode;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  variant = 'danger',
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  loading = false,
  loadingText = 'Procesando...',
  requireReason = false,
  reasonLabel = 'Motivo',
  reasonPlaceholder = 'Escribe el motivo de esta acción...',
  requireCheckbox = false,
  checkboxLabel = 'Entiendo que esta acción no se puede deshacer',
  children,
}: ConfirmDialogProps) {
  const [reason, setReason] = useState('');
  const [reasonTouched, setReasonTouched] = useState(false);
  const [checked, setChecked] = useState(false);

  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) {
      setReason('');
      setReasonTouched(false);
      setChecked(false);
      const timer = window.setTimeout(() => {
        if (requireReason) {
          reasonRef.current?.focus();
        } else {
          cancelBtnRef.current?.focus();
        }
      }, 0);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [open, requireReason]);

  const reasonValid = !requireReason || reason.trim().length > 0;
  const checkboxValid = !requireCheckbox || checked;
  const canConfirm = reasonValid && checkboxValid && !loading;

  const handleConfirm = () => {
    if (requireReason && reason.trim().length === 0) {
      setReasonTouched(true);
      reasonRef.current?.focus();
      return;
    }
    if (!canConfirm) {
      return;
    }
    void onConfirm(requireReason ? reason.trim() : undefined);
  };

  const iconContainerClass =
    variant === 'danger'
      ? 'bg-red-50 text-red-600 border-red-200'
      : variant === 'warning'
        ? 'bg-amber-50 text-amber-700 border-amber-200'
        : 'bg-blue-50 text-blue-600 border-blue-200';

  const IconComponent =
    variant === 'danger'
      ? ShieldAlert
      : variant === 'warning'
        ? AlertTriangle
        : CheckCircle2;

  return (
    <Modal
      open={open}
      onClose={loading ? () => undefined : onClose}
      title={title}
      size="md"
      role="alertdialog"
      closeOnBackdrop={!loading}
      closeOnEsc={!loading}
      footer={
        <>
          <Button
            ref={cancelBtnRef}
            variant="secondary"
            onClick={onClose}
            disabled={loading}
          >
            {cancelLabel}
          </Button>
          <Button
            variant={variant === 'danger' ? 'danger' : 'primary'}
            onClick={handleConfirm}
            disabled={!canConfirm}
            loading={loading}
            loadingText={loadingText}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3.5">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border ${iconContainerClass}`}
          >
            <IconComponent className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            {description ? (
              <p className="text-sm text-slate-700 leading-relaxed">{description}</p>
            ) : null}
            {children}
          </div>
        </div>

        {requireReason ? (
          <div className="flex flex-col">
            <label className="mb-1 text-xs font-medium text-slate-700">
              {reasonLabel}
              <span className="ml-0.5 text-red-600">*</span>
            </label>
            <textarea
              ref={reasonRef}
              rows={3}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              onBlur={() => setReasonTouched(true)}
              placeholder={reasonPlaceholder}
              disabled={loading}
              className={[
                'w-full rounded-md border px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400',
                'outline-none transition-colors duration-150 resize-none',
                reasonTouched && !reasonValid
                  ? 'border-red-500 focus:border-red-500 focus:ring-2 focus:ring-red-500/20'
                  : 'border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20',
              ].join(' ')}
            />
            {reasonTouched && !reasonValid ? (
              <p role="alert" className="mt-1 text-xs text-red-600">
                Debes ingresar un motivo para continuar.
              </p>
            ) : null}
          </div>
        ) : null}

        {requireCheckbox ? (
          <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-slate-200 bg-slate-50 p-3 select-none">
            <input
              type="checkbox"
              checked={checked}
              disabled={loading}
              onChange={(event) => setChecked(event.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-red-600 focus:ring-red-500/30"
            />
            <span className="text-xs font-medium text-slate-700">{checkboxLabel}</span>
          </label>
        ) : null}
      </div>
    </Modal>
  );
}
