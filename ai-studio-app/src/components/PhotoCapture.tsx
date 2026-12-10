import { Camera, ImagePlus, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { compressedJpegDataUrl, screenPhotoFile, sha256Hex } from '../lib/photo';
import { Notice, Spinner } from './ui';

export interface CapturedPhoto {
  hash: string;
  previewUrl: string;
  /** Small JPEG copy sent with the return so the committee can check it. */
  dataUrl: string;
}

type CamState = 'idle' | 'starting' | 'live' | 'unavailable';

function cameraMessage(reason: unknown): string {
  const name = reason instanceof Error || reason instanceof DOMException ? reason.name : '';
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return 'This browser refused the camera request.';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'No camera was found. You can still choose a fresh photo of the box.';
    case 'NotReadableError':
    case 'TrackStartError':
      return 'The camera is busy or unavailable.';
    case 'OverconstrainedError':
      return 'The camera could not use these settings.';
    default:
      return 'The camera could not start. Please try again.';
  }
}

/** Open camera uses a live camera on phones and laptops; Choose photo picks a file. */
export function PhotoCapture({ value, onChange }: { value: CapturedPhoto | null; onChange: (p: CapturedPhoto | null) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const mounted = useRef(false);
  const cameraRequest = useRef(0);
  const processing = useRef(false);
  const [cam, setCam] = useState<CamState>('idle');
  const [ready, setReady] = useState(false);
  const [previewPaused, setPreviewPaused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stop = useCallback(() => {
    // Invalidates a pending permission request as well as an active stream.
    cameraRequest.current += 1;
    const previous = stream.current;
    stream.current = null;
    previous?.getTracks().forEach((track) => track.stop());
    if (video.current) {
      video.current.pause();
      video.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      stop();
    };
  }, [stop]);

  useEffect(() => () => {
    if (value) URL.revokeObjectURL(value.previewUrl);
  }, [value]);

  const failCamera = useCallback((message: string) => {
    stop();
    if (!mounted.current) return;
    setReady(false);
    setCam('unavailable');
    setError(message);
  }, [stop]);

  const markReady = () => {
    const current = video.current;
    if (stream.current && current && current.readyState >= 2 && current.videoWidth > 0 && current.videoHeight > 0) {
      setReady(true);
      if (!current.paused) {
        setPreviewPaused(false);
        setError(null);
      }
    }
  };

  const playPreview = useCallback(async () => {
    const current = video.current;
    const active = stream.current;
    const request = cameraRequest.current;
    if (!current || !active) return;
    const stillCurrent = () => mounted.current && cameraRequest.current === request && stream.current === active;
    // Set these properties before playing, including on phone browsers.
    current.muted = true;
    current.defaultMuted = true;
    current.playsInline = true;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await current.play();
        if (stillCurrent()) { setPreviewPaused(false); setError(null); }
        return;
      } catch (reason) {
        if (!stillCurrent()) return;
        // A late play rejection must not shut down an already playing camera.
        if (!current.paused && current.readyState >= 2 && current.videoWidth > 0) return;
        if (reason instanceof Error && reason.name === 'AbortError' && attempt === 0) continue;
        setPreviewPaused(true);
        setError('The camera is open, but the preview paused. Press Resume camera.');
        return;
      }
    }
  }, []);

  useEffect(() => {
    const current = video.current;
    const active = stream.current;
    if (cam !== 'live' || !current || !active) return;
    const request = cameraRequest.current;
    const stillCurrent = () => mounted.current && cameraRequest.current === request;
    const ended = () => {
      if (stillCurrent()) failCamera('The camera disconnected. Please open it again.');
    };
    active.getVideoTracks().forEach((track) => track.addEventListener('ended', ended));
    current.srcObject = active;
    void playPreview();
    const timeout = window.setTimeout(() => {
      if (stillCurrent() && (current.readyState < 2 || !current.videoWidth || !current.videoHeight)) {
        setPreviewPaused(true);
        setError('The camera is still waiting for a picture. Press Resume camera to retry.');
      }
    }, 12000);
    return () => {
      window.clearTimeout(timeout);
      active.getVideoTracks().forEach((track) => track.removeEventListener('ended', ended));
    };
  }, [cam, failCamera, playPreview]);

  const cancelCamera = () => {
    stop();
    setReady(false);
    setPreviewPaused(false);
    setCam('idle');
  };

  const start = async () => {
    if (processing.current) return;
    stop();
    setReady(false);
    setPreviewPaused(false);
    setError(null);
    if (!window.isSecureContext) {
      failCamera('A secure connection is required to open the camera.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      failCamera('This browser does not provide live camera access.');
      return;
    }
    const request = cameraRequest.current;
    setCam('starting');
    try {
      let acquired: MediaStream;
      try {
        acquired = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } },
          audio: false,
        });
      } catch (reason) {
        if (!(reason instanceof Error) || reason.name !== 'OverconstrainedError') throw reason;
        if (!mounted.current || cameraRequest.current !== request) return;
        acquired = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      if (!mounted.current || cameraRequest.current !== request) {
        acquired.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = acquired;
      setCam('live');
    } catch (reason) {
      if (mounted.current && cameraRequest.current === request) {
        console.warn('EcoBox camera request failed:', reason);
        failCamera(reason instanceof Error && /permission denied by system/i.test(reason.message)
          ? 'The system refused camera access for this app.' : cameraMessage(reason));
      }
    }
  };

  const accept = async (source: Blob | Promise<Blob>) => {
    if (processing.current) return;
    processing.current = true;
    setBusy(true);
    setError(null);
    try {
      const blob = await source;
      const [hash, dataUrl] = await Promise.all([sha256Hex(blob), compressedJpegDataUrl(blob)]);
      if (mounted.current) onChange({ hash, previewUrl: URL.createObjectURL(blob), dataUrl });
    } catch (reason) {
      if (mounted.current) setError(reason instanceof Error ? reason.message : 'The photo could not be processed. Try a fresh JPEG or PNG photo.');
    } finally {
      processing.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const snap = () => {
    if (processing.current) return;
    const current = video.current;
    if (!current || current.readyState < 2 || !current.videoWidth || !current.videoHeight) {
      setReady(false);
      setError('The camera picture is not ready yet. Wait for the preview, then take the photo.');
      return;
    }
    try {
      const canvas = document.createElement('canvas');
      canvas.width = current.videoWidth;
      canvas.height = current.videoHeight;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('The photo could not be captured. Please try again.');
      context.drawImage(current, 0, 0);
      const photo = new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('The photo could not be captured. Please try again.')), 'image/jpeg', 0.88);
      });
      cancelCamera();
      void accept(photo);
    } catch {
      setError('The photo could not be captured. Please try again.');
    }
  };

  const onFile = (file: File | undefined) => {
    if (!file || processing.current) return;
    const problem = screenPhotoFile(file);
    if (problem) {
      setError(problem);
      return;
    }
    cancelCamera();
    void accept(file);
  };

  return (
    <div aria-busy={busy}>
      <div className="relative mx-auto aspect-[4/3] max-h-[40dvh] w-full overflow-hidden rounded-2xl bg-night text-paper">
        {value ? (
          <img src={value.previewUrl} alt="Your return photo" className="absolute inset-0 h-full w-full object-cover object-center" />
        ) : cam === 'live' || cam === 'starting' ? (
          <>
            <video ref={video} playsInline muted aria-label="Live return camera" onLoadedData={markReady} onCanPlay={markReady} onPlaying={markReady} className="absolute inset-0 h-full w-full object-cover object-center" />
            {!ready && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-night/70 text-center" role="status">
                <Spinner />
                <p className="px-4 text-[14px] text-paper">{cam === 'starting' ? 'Opening camera…' : 'Waiting for the camera picture…'}</p>
              </div>
            )}
            <div className="pointer-events-none absolute inset-6 rounded-xl border-2 border-dashed border-lime/70" aria-hidden="true" />
          </>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
            <Camera size={30} className="text-lime" aria-hidden="true" />
            <p className="max-w-[30ch] text-[14px] text-paper/80">
              Put the box on the participating KK counter and take a photo of it right now.
            </p>
          </div>
        )}
        {busy && <div className="absolute inset-0 grid place-items-center bg-night/60" role="status" aria-label="Processing photo"><Spinner /></div>}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {value ? (
          <>
            <span className="chip bg-lime-2 text-ink">
              <ShieldCheck size={14} aria-hidden="true" /> Fingerprint <span className="num">{value.hash.slice(0, 10)}…</span>
            </span>
            <button type="button" className="btn btn-ghost !min-h-[40px] !px-3.5 text-[14px]" onClick={() => onChange(null)} disabled={busy}>
              <RefreshCw size={15} aria-hidden="true" /> Retake
            </button>
          </>
        ) : (
          <>
            {cam === 'live' ? (
              <button type="button" className="btn btn-lime flex-1" onClick={previewPaused ? () => void playPreview() : snap} disabled={busy || (!ready && !previewPaused)}>
                <Camera size={18} aria-hidden="true" /> {previewPaused ? 'Resume camera' : ready ? 'Take photo' : 'Starting camera…'}
              </button>
            ) : (
              <button type="button" className="btn btn-primary flex-1" onClick={() => void start()} disabled={cam === 'starting' || busy}>
                <Camera size={18} aria-hidden="true" /> {cam === 'starting' ? 'Opening camera…' : 'Open camera'}
              </button>
            )}
            {(cam === 'live' || cam === 'starting') && (
              <button type="button" className="btn btn-ghost !px-3" onClick={cancelCamera} disabled={busy} aria-label="Cancel camera"><X size={18} aria-hidden="true" /></button>
            )}
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => { cancelCamera(); fileInput.current?.click(); }}>
              <ImagePlus size={18} aria-hidden="true" /> Choose photo
            </button>
          </>
        )}
        <input ref={fileInput} type="file" accept="image/*" hidden aria-label="Choose a return photo"
          onChange={(event) => { onFile(event.target.files?.[0]); event.target.value = ''; }} />
      </div>
      {error && <Notice tone={cam === 'unavailable' ? 'warn' : 'error'} className="mt-3">{error}</Notice>}
    </div>
  );
}
