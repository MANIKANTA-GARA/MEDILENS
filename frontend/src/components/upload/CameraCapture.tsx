import { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, X } from 'lucide-react';

export function CameraCapture({
  onCapture,
  onError,
  disabled,
}: {
  onCapture: (file: File) => void;
  onError: (msg: string) => void;
  disabled?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mobileInputRef = useRef<HTMLInputElement | null>(null);
  const [cameraActive, setCameraActive] = useState(false);

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  async function startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      mobileInputRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      });
    } catch {
      onError(
        'Camera permission was unavailable. You can still upload a photograph using your device camera button below.'
      );
      mobileInputRef.current?.click();
    }
  }

  function captureFrame() {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 960;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          onError('Could not capture photograph. Please try again.');
          return;
        }
        const captured = new File([blob], `camera-capture-${Date.now()}.jpg`, {
          type: 'image/jpeg',
        });
        stopCamera();
        onCapture(captured);
      },
      'image/jpeg',
      0.92
    );
  }

  return (
    <div className="space-y-3">
      <input
        ref={mobileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        className="sr-only"
        disabled={disabled}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onCapture(file);
          e.target.value = '';
        }}
      />

      {!cameraActive ? (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={disabled}
            onClick={startCamera}
            className="ml-btn-secondary button-sm"
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            <span>Capture with camera</span>
          </button>
          <span className="caption-2 ml-text-muted">
            Tip: Place the report or medicine strip in bright, even light before taking a photo.
          </span>
        </div>
      ) : (
        <div className="rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="body-4 font-semibold">Live camera preview</span>
            <button
              type="button"
              onClick={stopCamera}
              aria-label="Close camera preview"
              className="rounded-lg border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-2"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="max-h-80 w-full rounded-lg border border-[var(--ml-border)] bg-black object-contain"
          />

          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={captureFrame} className="ml-btn-primary button-sm">
              <Camera className="h-4 w-4" aria-hidden="true" />
              <span>Take photo</span>
            </button>
            <button type="button" onClick={stopCamera} className="ml-btn-secondary button-sm">
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Cancel</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
