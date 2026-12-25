import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, Link as LinkIcon, Plus, Save, Trash2, Upload, X } from 'lucide-react';
import { BottomSheetModal } from '../../shared/BottomSheetModal';
import { compressImageFile } from './imageUtils';
import { getMiddleInsertIndex } from './tierDistributions';
import { EXPERIENCE_TAGS, RankedItem } from './types';

export type ItemFormCategory = 'cities' | 'countries' | 'experiences';

export interface ItemFormValues {
  title: string;
  details?: string;
  image?: string;
  date?: string;
  city?: string;
  country?: string;
  flag?: string;
  tag?: string;
}

interface ItemFormModalProps {
  isOpen: boolean;
  editingItem: RankedItem | null;
  currentListLength: number;
  imageMode: 'url-only' | 'upload-or-url';
  /** Optional Garden Leave category enabling flag/tag presets and tailored placeholders. */
  category?: ItemFormCategory;
  onClose: () => void;
  onSave: (values: ItemFormValues) => void;
  onDelete?: (itemId: string) => void;
}

export const ItemFormModal: React.FC<ItemFormModalProps> = ({
  isOpen,
  editingItem,
  currentListLength,
  imageMode,
  category,
  onClose,
  onSave,
  onDelete,
}) => {
  const isUrlOnly = imageMode === 'url-only';

  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [flag, setFlag] = useState('');
  const [tag, setTag] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('');
  const [date, setDate] = useState('');
  const [image, setImage] = useState('');
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [isCompressing, setIsCompressing] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const titleInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
    setImageUrlInput(
      editingItem?.image && !editingItem.image.startsWith('data:') ? editingItem.image : ''
    );
    setError(null);
    setIsCompressing(false);
    titleInputRef.current?.focus();
  }, [editingItem, isOpen]);

  const handleImageFile = async (file: File) => {
    if (isUrlOnly) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file.');
      return;
    }
    setError(null);
    setIsCompressing(true);
    try {
      const compressed = await compressImageFile(file, 320, 0.82);
      setImage(compressed);
      setImageUrlInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process that image file.');
    } finally {
      setIsCompressing(false);
    }
  };

  const handlePaste = async (e: React.ClipboardEvent) => {
    if (isUrlOnly) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const clipItem of Array.from(items)) {
      if (clipItem.type.startsWith('image/')) {
        const file = clipItem.getAsFile();
        if (file) {
          e.preventDefault();
          await handleImageFile(file);
          return;
        }
      }
    }
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Title is required.');
      titleInputRef.current?.focus();
      return;
    }

    let resolvedImage = (isUrlOnly ? image : image || imageUrlInput).trim();
    if (isUrlOnly && resolvedImage) {
      if (/^data:/i.test(resolvedImage)) {
        setError('Use an https:// URL or /gardenleave/photos/... path (no base64 uploads).');
        return;
      }
      const isRelative = resolvedImage.startsWith('/') && !resolvedImage.startsWith('//');
      if (!isRelative) {
        try {
          const parsed = new URL(resolvedImage);
          if (parsed.protocol !== 'https:') {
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
      flag: category ? flag.trim() || undefined : undefined,
      tag: category === 'experiences' ? tag.trim() || undefined : undefined,
      city: city.trim() || undefined,
      country: country.trim() || undefined,
      date: date.trim() || undefined,
      image: resolvedImage || undefined,
    });
  };

  const medianRank = getMiddleInsertIndex(currentListLength) + 1;
  const titlePlaceholder =
    category === 'cities'
      ? 'e.g. Kyoto, Zurich, Lisbon…'
      : category === 'countries'
        ? 'e.g. Japan, Switzerland, Italy…'
        : category === 'experiences'
          ? 'e.g. Cycling the Shimanami Kaido…'
          : 'e.g. Kyoto, Ramen in Fukuoka, Eiger Trail…';

  return (
    <BottomSheetModal
      isOpen={isOpen}
      ariaLabel={editingItem ? 'Edit Item' : 'Add Item'}
      maxWidthClassName="sm:max-w-lg"
      onClose={onClose}
      onSubmit={handleSubmit}
      panelClassName="space-y-4 sm:my-auto"
    >
      <div onPaste={handlePaste} className="space-y-4">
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
            aria-label={isUrlOnly ? 'Close item modal' : 'Close modal'}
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
          {category ? (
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
          ) : (
            <label className="block space-y-1">
              <span className="font-semibold text-slate-200">
                Title <span className="text-rose-400">*</span>
              </span>
              <input
                ref={titleInputRef}
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={titlePlaceholder}
                className="w-full rounded-xl border border-slate-700/90 bg-slate-950 px-3 py-2 text-base sm:text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
              />
            </label>
          )}

          <label className="block space-y-1">
            <span className="font-medium text-slate-300">
              {category ? 'Notes / Description' : 'Details'}
            </span>
            <textarea
              rows={3}
              maxLength={2000}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder={
                category
                  ? 'Personal take, highlights, or memories…'
                  : 'Optional notes, highlights, or description…'
              }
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
              <span className="font-medium text-slate-300">
                {category ? 'Date / Span' : 'Date'}
              </span>
              <input
                type={category ? 'text' : 'date'}
                maxLength={category ? 80 : undefined}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                placeholder={category ? 'e.g. Dec 3 – Dec 7' : undefined}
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
                {tag && !(EXPERIENCE_TAGS as readonly string[]).includes(tag) && (
                  <button
                    type="button"
                    onClick={() => setTag('')}
                    title="Current custom or legacy tag (click to clear)"
                    className="rounded-lg border border-amber-500/45 bg-amber-500/15 px-2.5 py-1 text-xs font-mono text-amber-200 transition"
                  >
                    {tag} ×
                  </button>
                )}
              </div>
            </div>
          )}

          {isUrlOnly ? (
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
          ) : (
            <div className="space-y-2">
              <span className="block font-medium text-slate-300">
                Image{' '}
                <span className="text-slate-500 font-normal">
                  (optional · upload, drop, paste, or URL)
                </span>
              </span>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragOver(true);
                  }}
                  onDragLeave={() => setIsDragOver(false)}
                  onDrop={async (e) => {
                    e.preventDefault();
                    setIsDragOver(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) await handleImageFile(file);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  className={`flex-1 flex items-center justify-center gap-2 rounded-xl border border-dashed px-3 py-3 text-xs cursor-pointer transition ${
                    isDragOver
                      ? 'border-sky-400 bg-sky-500/15 text-sky-200'
                      : 'border-slate-700 bg-slate-950/70 text-slate-400 hover:border-slate-500 hover:text-slate-200'
                  }`}
                >
                  {isCompressing ? (
                    <span>Compressing image…</span>
                  ) : (
                    <>
                      <Upload className="h-4 w-4 text-sky-400 shrink-0" aria-hidden="true" />
                      <span>Click, drop image, or paste (Cmd/Ctrl+V)</span>
                    </>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    aria-label="Upload item image"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (file) await handleImageFile(file);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </div>

                {(image || imageUrlInput) && (
                  <div className="relative flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950 p-1.5 shrink-0">
                    <img
                      src={image || imageUrlInput}
                      alt="Preview"
                      className="h-12 w-12 rounded-lg object-cover bg-slate-900"
                    />
                    <button
                      type="button"
                      aria-label="Clear image"
                      onClick={() => {
                        setImage('');
                        setImageUrlInput('');
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-slate-800 transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <div className="relative flex items-center">
                <LinkIcon
                  className="h-3.5 w-3.5 text-slate-500 absolute left-3 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="url"
                  value={imageUrlInput}
                  onChange={(e) => {
                    const nextUrl = e.target.value;
                    setImageUrlInput(nextUrl);
                    setImage('');
                  }}
                  placeholder="Or paste an image URL (https://…)"
                  className="w-full rounded-xl border border-slate-700/90 bg-slate-950 pl-8 pr-3 py-1.5 text-base sm:text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>
          )}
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
              disabled={isCompressing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold px-4 py-2 min-h-[44px] sm:min-h-0 text-xs transition disabled:opacity-50"
            >
              {isUrlOnly ? (
                editingItem ? (
                  <>
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Update Item</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add Item</span>
                  </>
                )
              ) : (
                <>
                  <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{editingItem ? 'Save Changes' : 'Add Item'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </BottomSheetModal>
  );
};
