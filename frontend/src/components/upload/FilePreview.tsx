import { useEffect, useState } from 'react';
import { FileText, Image as ImageIcon, RefreshCw, Trash2 } from 'lucide-react';

export function FilePreview({
  file,
  onRemove,
  onReplace,
  disabled,
}: {
  file: File;
  onRemove: () => void;
  onReplace: (nextFile: File) => void;
  disabled?: boolean;
}) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const isImage = file.type.startsWith('image/');

  useEffect(() => {
    if (!isImage) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file, isImage]);

  const sizeLabel =
    file.size >= 1024 * 1024
      ? `${(file.size / (1024 * 1024)).toFixed(2)} MB`
      : `${Math.max(1, Math.round(file.size / 1024))} KB`;

  return (
    <div className="rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] text-teal-700">
            {isImage ? <ImageIcon className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
          </span>
          <div className="min-w-0">
            <p className="body-4 truncate font-semibold">{file.name}</p>
            <p className="caption-2 ml-text-muted">
              {file.type || 'Medical document'} · {sizeLabel}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="ml-btn-secondary button-sm cursor-pointer">
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Replace</span>
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp"
              className="sr-only"
              disabled={disabled}
              onChange={(e) => {
                const next = e.target.files?.[0];
                if (next) onReplace(next);
                e.target.value = '';
              }}
            />
          </label>
          <button
            type="button"
            disabled={disabled}
            onClick={onRemove}
            className="ml-btn-secondary button-sm text-red-700"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>Remove</span>
          </button>
        </div>
      </div>

      {previewUrl && (
        <div className="overflow-hidden rounded-lg border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] p-2">
          <img
            src={previewUrl}
            alt={`Preview of ${file.name}`}
            className="mx-auto max-h-72 w-auto rounded object-contain"
          />
        </div>
      )}
    </div>
  );
}
