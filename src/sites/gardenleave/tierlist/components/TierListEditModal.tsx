import React, { useEffect, useRef, useState } from 'react';
import { Link as LinkIcon, Plus, Save, Trash2, X } from 'lucide-react';
import { getMiddleInsertIndex } from '../../../tiers/core/tierDistributions';
import { RankedItem } from '../../../tiers/core/types';
import { TierListCategory } from '../types';

export interface TierListItemFormValues {
  title: string;
  details?: string;
  flag?: string;
  tag?: string;
  city?: string;
  country?: string;
  date?: string;
  image?: string;
}

interface TierListEditModalProps {
  isOpen: boolean;
  category: TierListCategory;
  editingItem: RankedItem | null;
  currentListLength: number;
  onClose: () => void;
  onSave: (values: TierListItemFormValues) => void;
  onDelete?: (itemId: string) => void;
}

const EXPERIENCE_TAGS = ['Activity', 'Nature', 'Food', 'Culture', 'Stay'] as const;

export const TierListEditModal: React.FC<TierListEditModalProps> = ({
  isOpen,
  category,
  editingItem,
  currentListLength,
  onClose,
  onSave,
  onDelete,
}) => {
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [flag, setFlag] = useState('');
  const [tag, setTag] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('');
  const [date, setDate] = useState('');
  const [image, setImage] = useState('');
  const [error, setError] = useState<string | null>(null);

  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setTitle(editingItem?.title ?? '');
    setDetails(editingItem?.details ?? '');
    setFlag(editingItem?.flag ?? '');
    setTag(editingItem?.tag ?? '');
    setCity(editingItem?.city ?? '');
    setCountry(editingItem?.country ?? '');
    setDate(editingItem?.date ?? '');
    setImage(editingItem?.image ?? '');
    setError(null);
    titleInputRef.current?.focus();
  }, [editingItem, isOpen]);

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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Title is required.');
      titleInputRef.current?.focus();
      return;
    }

    const trimmedImage = image.trim();
    if (trimmedImage) {
      if (/^data:/i.test(trimmedImage)) {
        setError('Use an https:// URL or /gardenleave/photos/... path (no base64 uploads).');
        return;
      }
      const isRelative = trimmedImage.startsWith('/') && !trimmedImage.startsWith('//');
      if (!isRelative) {
        try {
          const parsed = new URL(trimmedImage);
          if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
            setError('Image must be an https:// URL or / relative path.');
            return;
          }
        } catch {
          setError('Image must be a valid https:// URL or / relative path.');
          return;
        }
      }
    }

    onSave({
      title: trimmedTitle,
      details: details.trim() || undefined,
      flag: flag.trim() || undefined,
      tag: tag.trim() || undefined,
      city: city.trim() || undefined,
      country: country.trim() || undefined,
      date: date.trim() || undefined,
      image: trimmedImage || undefined,
    });
  };

  const medianRank = getMiddleInsertIndex(currentListLength) + 1;
  const titlePlaceholder =
    category === 'cities'
      ? 'e.g. Kyoto, Zurich, Lisbon…'
      : category === 'countries'
        ? 'e.g. Japan, Switzerland, Italy…'
        : 'e.g. Cycling the Shimanami Kaido…';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={editingItem ? 'Edit Item' : 'Add Item'}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border-t sm:border border-slate-800 bg-slate-900 px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-5 shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto sm:my-auto"
      >
        <div
          className="sm:hidden mx-auto h-1 w-10 rounded-full bg-slate-700/80"
          aria-hidden="true"
        />
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">
              {editingItem ? 'Edit Item' : 'Add Item'}
            </h2>
            {!editingItem && (
              <p className="text-xs text-slate-400 mt-0.5">
                {currentListLength === 0
                  ? 'Will be added at rank #1.'
                  : `Inserts at median rank #${medianRank} of ${currentListLength + 1} so you can drag it up or down.`}
              </p>
            )}
          </div>
          <button
            type="button"
            aria-label="Close item modal"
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

        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_104px] gap-2.5">
            <label className="block space-y-1">
              <span className="font-semibold text-slate-200">
                Title <span className="text-rose-400">*</span>
              </span>
              <input
                ref={titleInputRef}
                type="text"
                required
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={titlePlaceholder}
                className="w-full rounded-xl border border-slate-700/90 bg-slate-950 px-3 py-2 text-base sm:text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
              />
            </label>

            <label className="block space-y-1">
              <span className="font-medium text-slate-300">Flag / Emoji</span>
              <input
                type="text"
                maxLength={16}
                value={flag}
                onChange={(e) => setFlag(e.target.value)}
                className="w-full rounded-xl border border-slate-700/90 bg-slate-950 px-3 py-2 text-base sm:text-sm text-center text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="font-medium text-slate-300">Notes / Description</span>
            <textarea
              rows={3}
              maxLength={2000}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Personal take, highlights, or memories…"
              className="w-full rounded-xl border border-slate-700/90 bg-slate-950 px-3 py-2 text-base sm:text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500 resize-y"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <label className="block space-y-1">
              <span className="font-medium text-slate-300">City</span>
              <input
                type="text"
                maxLength={120}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Kyoto"
                className="w-full rounded-xl border border-slate-700/90 bg-slate-950 px-2.5 py-2 text-base sm:text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-slate-300">Country</span>
              <input
                type="text"
                maxLength={120}
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="e.g. Japan"
                className="w-full rounded-xl border border-slate-700/90 bg-slate-950 px-2.5 py-2 text-base sm:text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-slate-300">Date / Span</span>
              <input
                type="text"
                maxLength={80}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                placeholder="e.g. Dec 3 – Dec 7"
                className="w-full rounded-xl border border-slate-700/90 bg-slate-950 px-2.5 py-2 text-base sm:text-xs font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
              />
            </label>
          </div>

          {category === 'experiences' && (
            <div className="space-y-1.5">
              <span className="block font-medium text-slate-300">Category Tag</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {EXPERIENCE_TAGS.map((preset) => {
                  const active = tag === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setTag(active ? '' : preset)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-mono transition ${
                        active
                          ? 'border-sky-500/50 bg-sky-500/20 text-sky-200'
                          : 'border-slate-700/80 bg-slate-950 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Optional Image URL or synced local photo path (Option 3A: no binary uploads) */}
          <div className="space-y-1.5">
            <span className="block font-medium text-slate-300">
              Image URL or Photo Path{' '}
              <span className="text-slate-500 font-normal">
                (optional · https://… or /gardenleave/photos/…)
              </span>
            </span>
            <div className="flex items-center gap-2">
              <div className="relative flex-1 flex items-center">
                <LinkIcon
                  className="h-3.5 w-3.5 text-slate-500 absolute left-3 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  maxLength={1024}
                  value={image}
                  onChange={(e) => setImage(e.target.value)}
                  placeholder="/gardenleave/photos/Kyoto/01_kyoto.webp or https://…"
                  className="w-full rounded-xl border border-slate-700/90 bg-slate-950 pl-8 pr-3 py-2 text-base sm:text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
                />
              </div>

              {image.trim() && (
                <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950 p-1 shrink-0">
                  <img
                    src={image.trim()}
                    alt="Preview"
                    className="h-9 w-9 rounded-lg object-cover bg-slate-900"
                  />
                  <button
                    type="button"
                    aria-label="Clear image URL"
                    onClick={() => setImage('')}
                    className="p-1 rounded-md text-slate-400 hover:text-rose-300 hover:bg-slate-800 transition"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800">
          <div>
            {editingItem && onDelete && (
              <button
                type="button"
                aria-label={`Delete ${editingItem.title}`}
                onClick={() => onDelete(editingItem.id)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-950/40 hover:bg-rose-900/60 px-3 py-2 min-h-[44px] sm:min-h-0 text-xs font-medium text-rose-200 transition"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Delete</span>
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 bg-slate-800/70 px-3.5 py-2 min-h-[44px] sm:min-h-0 text-xs font-medium text-slate-300 hover:text-white transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold px-4 py-2 min-h-[44px] sm:min-h-0 text-xs transition"
            >
              {editingItem ? (
                <>
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Update Item</span>
                </>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add Item</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
