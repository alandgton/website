import React, { useEffect, useRef, useState } from 'react';
import { KeyRound, X } from 'lucide-react';

interface UnlockModalProps {
  isOpen: boolean;
  isSubmitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (passphrase: string) => Promise<void>;
}

export const UnlockModal: React.FC<UnlockModalProps> = ({
  isOpen,
  isSubmitting,
  error,
  onClose,
  onSubmit,
}) => {
  const [passphrase, setPassphrase] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setPassphrase('');
    inputRef.current?.focus();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passphrase.trim() || isSubmitting) return;
    await onSubmit(passphrase);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Unlock Edit Mode"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-sky-500/15 border border-sky-500/35 flex items-center justify-center text-sky-400 shrink-0">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Unlock Edit Mode</h2>
              <p className="text-xs text-slate-400">
                Enter your passphrase to edit and save to D1.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close unlock dialog"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-xs text-rose-200"
          >
            {error}
          </div>
        )}

        {/* Hidden username improves browser password manager & Face ID autofill */}
        <input
          type="text"
          name="username"
          autoComplete="username"
          value="alanton-tierlist-admin"
          readOnly
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
        />

        <label className="block space-y-1.5 text-xs">
          <span className="font-semibold text-slate-200">Passphrase</span>
          <input
            ref={inputRef}
            type="password"
            name="passphrase"
            autoComplete="current-password"
            required
            value={passphrase}
            onChange={(e) => setPassphrase(e.target.value)}
            placeholder="Enter admin passphrase…"
            className="w-full rounded-xl border border-slate-700/90 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
          />
        </label>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-700 bg-slate-800/70 px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white transition"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting || !passphrase.trim()}
            className="rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold px-4 py-2 text-xs transition disabled:opacity-50"
          >
            {isSubmitting ? 'Unlocking…' : 'Unlock'}
          </button>
        </div>
      </form>
    </div>
  );
};
