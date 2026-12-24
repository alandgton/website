import React, { useEffect, useRef, useState } from 'react';
import { Download, FileSpreadsheet, FileJson, Upload, X } from 'lucide-react';
import {
  parseCsvItems,
  parseJsonItems,
  SAMPLE_CSV_TEMPLATE,
  SAMPLE_JSON_TEMPLATE,
  triggerTextDownload,
} from '../core/csvJsonCodec';
import { getMiddleInsertIndex } from '../core/tierDistributions';
import { RankedItem } from '../core/types';

export type BulkInsertMode = 'middle' | 'bottom' | 'replace';

interface BulkUploadModalProps {
  isOpen: boolean;
  currentListLength: number;
  onClose: () => void;
  onImport: (items: RankedItem[], mode: BulkInsertMode, skippedCount: number) => void;
}

export const BulkUploadModal: React.FC<BulkUploadModalProps> = ({
  isOpen,
  currentListLength,
  onClose,
  onImport,
}) => {
  const [format, setFormat] = useState<'csv' | 'json'>('csv');
  const [rawText, setRawText] = useState('');
  const [insertMode, setInsertMode] = useState<BulkInsertMode>('middle');
  const [error, setError] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setRawText('');
    setError(null);
    setInsertMode('middle');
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

  const detectFormatAndLoad = (text: string, filename?: string) => {
    setError(null);
    setRawText(text);
    const lowerName = filename?.toLowerCase() ?? '';
    if (lowerName.endsWith('.json') || text.trimStart().startsWith('[') || text.trimStart().startsWith('{')) {
      setFormat('json');
    } else {
      setFormat('csv');
    }
  };

  const handleFile = async (file: File) => {
    try {
      const text = await file.text();
      detectFormatAndLoad(text, file.name);
    } catch {
      setError('Failed to read uploaded file.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = rawText.trim();
    if (!trimmed) {
      setError('Paste CSV or JSON text, or upload a file first.');
      return;
    }

    const result = format === 'json' ? parseJsonItems(trimmed) : parseCsvItems(trimmed);
    if (result.items.length === 0) {
      setError(result.warnings[0] ?? 'No valid items with a non-empty title were found.');
      return;
    }

    onImport(
      result.items,
      currentListLength === 0 ? 'replace' : insertMode,
      result.skippedCount
    );
    onClose();
  };

  const medianIdx = getMiddleInsertIndex(currentListLength);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Bulk Upload CSV or JSON"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className="w-full sm:max-w-xl rounded-t-3xl sm:rounded-2xl border-t sm:border border-slate-800 bg-slate-900 px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-5 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto sm:my-auto"
      >
        <div
          className="sm:hidden mx-auto h-1 w-10 rounded-full bg-slate-700/80"
          aria-hidden="true"
        />
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">Bulk Upload (CSV / JSON)</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Drop a <code className="font-mono text-slate-300">.csv</code> or{' '}
              <code className="font-mono text-slate-300">.json</code> file or paste raw data below.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close bulk upload"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Format Tabs & Template Downloads */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center rounded-xl border border-slate-800 bg-slate-950 p-1 text-xs">
            <button
              type="button"
              onClick={() => setFormat('csv')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition ${
                format === 'csv'
                  ? 'bg-sky-500/20 text-sky-200 border border-sky-500/35'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() => setFormat('json')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition ${
                format === 'json'
                  ? 'bg-sky-500/20 text-sky-200 border border-sky-500/35'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
              <span>JSON</span>
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() =>
                triggerTextDownload(
                  format === 'csv' ? SAMPLE_CSV_TEMPLATE : SAMPLE_JSON_TEMPLATE,
                  format === 'csv' ? 'tierlist-template.csv' : 'tierlist-template.json',
                  format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8'
                )
              }
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-800/70 px-2.5 py-1 text-slate-300 hover:text-white transition"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download {format.toUpperCase()} Template</span>
            </button>
          </div>
        </div>

        {/* File Dropzone */}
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
            if (file) await handleFile(file);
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
          className={`flex items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-4 text-xs cursor-pointer transition ${
            isDragOver
              ? 'border-sky-400 bg-sky-500/15 text-sky-200'
              : 'border-slate-700 bg-slate-950/70 text-slate-400 hover:border-slate-500 hover:text-slate-200'
          }`}
        >
          <Upload className="h-4 w-4 text-sky-400 shrink-0" aria-hidden="true" />
          <span>Click to choose a .csv / .json file or drag &amp; drop here</span>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.json,text/csv,application/json"
            aria-label="Upload CSV or JSON file"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file) await handleFile(file);
              e.target.value = '';
            }}
            className="hidden"
          />
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        {/* Raw Textarea */}
        <label className="block space-y-1 text-xs">
          <span className="font-medium text-slate-300">
            Or paste {format.toUpperCase()} content directly
          </span>
          <textarea
            rows={6}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder={format === 'csv' ? SAMPLE_CSV_TEMPLATE : SAMPLE_JSON_TEMPLATE}
            className="w-full rounded-xl border border-slate-700/90 bg-slate-950 px-3 py-2 font-mono text-base sm:text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-sky-500"
          />
        </label>

        {/* Insertion Mode when list is non-empty */}
        {currentListLength > 0 && (
          <fieldset className="space-y-1.5 text-xs">
            <legend className="font-medium text-slate-300">
              Existing list has {currentListLength} items — where should imported items go?
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  {
                    id: 'middle',
                    label: `Insert at Middle (#${medianIdx + 1})`,
                  },
                  {
                    id: 'bottom',
                    label: 'Append to Bottom',
                  },
                  {
                    id: 'replace',
                    label: 'Replace Session',
                  },
                ] as const
              ).map((opt) => (
                <label
                  key={opt.id}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 cursor-pointer transition ${
                    insertMode === opt.id
                      ? 'border-sky-500/50 bg-sky-500/15 text-sky-200'
                      : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:bg-slate-800/70'
                  }`}
                >
                  <input
                    type="radio"
                    name="bulkInsertMode"
                    value={opt.id}
                    checked={insertMode === opt.id}
                    onChange={() => setInsertMode(opt.id)}
                    className="accent-sky-400"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {/* Actions */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-700 bg-slate-800/70 px-3.5 py-2 min-h-[44px] sm:min-h-0 text-xs font-medium text-slate-300 hover:text-white transition"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold px-4 py-2 min-h-[44px] sm:min-h-0 text-xs transition"
          >
            Import Items
          </button>
        </div>
      </form>
    </div>
  );
};
