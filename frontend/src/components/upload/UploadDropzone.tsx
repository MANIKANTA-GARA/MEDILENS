import React, { useRef, useState } from 'react';
import { FileUp, UploadCloud } from 'lucide-react';

const ACCEPTED_MIME_SET = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

export function validateClientFile(file: File, maxMb = 10): string | null {
  const mime = file.type.toLowerCase();
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const validExt = ['pdf', 'jpg', 'jpeg', 'png', 'webp'].includes(ext);

  if (!ACCEPTED_MIME_SET.has(mime) && !validExt) {
    return 'Unsupported file format. Please upload a PDF, JPG, PNG, or WebP document.';
  }
  if (file.size === 0) {
    return 'The selected file is empty.';
  }
  if (file.size > maxMb * 1024 * 1024) {
    return `Upload failed. The file exceeds the ${maxMb} MB size limit.`;
  }
  return null;
}

export function UploadDropzone({
  onFileSelected,
  onError,
  disabled,
}: {
  onFileSelected: (file: File) => void;
  onError: (message: string) => void;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  function handleCandidate(file: File | undefined) {
    if (!file) return;
    const err = validateClientFile(file);
    if (err) {
      onError(err);
      return;
    }
    onFileSelected(file);
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    if (disabled) return;
    handleCandidate(e.dataTransfer.files?.[0]);
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={`rounded-2xl border-2 border-dashed p-8 text-center transition-colors duration-300 ease-medilens ${
        dragging
          ? 'border-teal-700 bg-[var(--ml-accent-soft)]'
          : 'border-[var(--ml-border-strong)] bg-[var(--ml-bg-subtle)]'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
        className="sr-only"
        id="medical-file-input"
        disabled={disabled}
        onChange={(e) => {
          handleCandidate(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      <div className="mx-auto flex max-w-md flex-col items-center space-y-4">
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] text-teal-700">
          <UploadCloud className="h-6 w-6" aria-hidden="true" />
        </span>
        <div className="space-y-1">
          <p className="title-3 font-semibold">Drag and drop your medical document</p>
          <p className="caption-2 ml-text-secondary">
            Supports PDF laboratory reports, radiology reports, prescriptions, and medicine strip photos up to 10 MB.
          </p>
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
          className="ml-btn-secondary button-sm"
        >
          <FileUp className="h-4 w-4" aria-hidden="true" />
          <span>Browse files</span>
        </button>
      </div>
    </div>
  );
}
