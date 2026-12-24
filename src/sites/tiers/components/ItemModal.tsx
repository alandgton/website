import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, Link as LinkIcon, Trash2, Upload, X } from 'lucide-react';
import { compressImageFile } from '../core/imageUtils';
import { getMiddleInsertIndex } from '../core/tierDistributions';
import { RankedItem } from '../core/types';

export interface ItemFormValues {
  title: string;
  details?: string;
  image?: string;
  date?: string;
  city?: string;
  country?: string;
}

interface ItemModalProps {
  isOpen: boolean;
  editingItem: RankedItem | null;
  currentListLength: number;
  onClose: () => void;
  onSave: (values: ItemFormValues) => void;
  onDelete?: (itemId: string) => void;
}

export const ItemModal: React.FC<ItemModalProps> = ({
  isOpen,
  editingItem,
  currentListLength,
  onClose,
  onSave,
  onDelete,
}) => {
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [image, setImage] = useState('');
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [date, setDate] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('');
  const [isCompressing, setIsCompressing] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const titleInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setTitle(editingItem?.title ?? '');
    setDetails(editingItem?.details ?? '');
    setImage(editingItem?.image ?? '');
    setImageUrlInput(
      editingItem?.image && !editingItem.image.startsWith('data:') ? editingItem.image : ''
    );
    setDate(editingItem?.date ?? '');
    setCity(editingItem?.city ?? '');
    setCountry(editingItem?.country ?? '');
    setError(null);
    setIsCompressing(false);
    titleInputRef.current?.focus();
  }, [editingItem, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleImageFile = async (file: File) => {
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
    } catch {
      setError('Could not process that image file.');
    } finally {
      setIsCompressing(false);
    }
  };

  const handlePaste = async (e: React.ClipboardEvent) => {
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Title is required.');
      titleInputRef.current?.focus();
      return;
    }

    const resolvedImage = (image || imageUrlInput).trim() || undefined;
    onSave({
      title: trimmedTitle,
      details: details.trim() || undefined,
      image: resolvedImage,
      date: date.trim() || undefined,
      city: city.trim() || undefined,
      country: country.trim() || undefined,
    });
  };

  const medianRank = getMiddleInsertIndex(currentListLength) + 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={editingItem ? 'Edit Item' : 'Add Item'}
      onClick={onClose}
      onPaste={handlePaste}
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
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">
              {editingItem ? 'Edit Item' : 'Add Item'}
            </h2>
            {!editingItem && (
              <p className="text-xs text-slate-400 mt-0.5">
                {currentListLength === 0
                  ? 'Will be added as item #1.'
                  : `Inserts at median rank #${medianRank} of ${currentListLength + 1} so you can drag it up or down.`}
              </p>
            )}
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        <div className="space-y-3 text-xs">
          {/* Title (required) */}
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
              placeholder="e.g. Kyoto, Ramen in Fukuoka, Eiger Trail…"
              className="w-full rounded-xl border border-slate-700/90 bg-slate-950 px-3 py-2 text-base sm:text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
            />
          </label>

          {/* Details */}
          <label className="block space-y-1">
            <span className="font-medium text-slate-300">Details</span>
            <textarea
              rows={3}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Optional notes, highlights, or description…"
              className="w-full rounded-xl border border-slate-700/90 bg-slate-950 px-3 py-2 text-base sm:text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500 resize-y"
            />
          </label>

          {/* City, Country, Date */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <label className="block space-y-1">
              <span className="font-medium text-slate-300">City</span>
              <input
                type="text"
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
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="e.g. Japan"
                className="w-full rounded-xl border border-slate-700/90 bg-slate-950 px-2.5 py-2 text-base sm:text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-slate-300">Date</span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-slate-700/90 bg-slate-950 px-2.5 py-2 text-base sm:text-xs font-mono text-slate-100 focus:outline-none focus:border-sky-500"
              />
            </label>
          </div>

          {/* Image Upload / Drop / Paste / URL */}
          <div className="space-y-2">
            <span className="block font-medium text-slate-300">
              Image <span className="text-slate-500 font-normal">(optional · upload, drop, paste, or URL)</span>
            </span>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              {/* Dropzone / File Picker */}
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

              {/* Preview */}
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

            {/* Direct URL input */}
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
                  if (!image.startsWith('data:')) {
                    setImage('');
                  } else if (nextUrl.trim()) {
                    setImage('');
                  }
                }}
                placeholder="Or paste an image URL (https://…)"
                className="w-full rounded-xl border border-slate-700/90 bg-slate-950 pl-8 pr-3 py-1.5 text-base sm:text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>
        </div>

        {/* Footer Actions */}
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
              <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{editingItem ? 'Save Changes' : 'Add Item'}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
