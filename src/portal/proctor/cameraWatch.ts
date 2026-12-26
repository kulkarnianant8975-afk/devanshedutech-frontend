import { useEffect, useRef, useState } from 'react';

/**
 * Watching a student through their own camera during an exam.
 *
 * Everything is decided on the student's computer. Two small models (one that finds faces, one
 * that finds a phone or a person) look at the camera picture every two seconds. The live video
 * is never sent anywhere. When something is seen for long enough to be sure, one photo of that
 * moment is handed to the exam page, which sends it for the teacher to look at.
 *
 * What counts (decided by the institute): a phone in the picture, a second person, nobody in
 * the seat. Looking to the side for a long stretch is reported as something to look at, and is
 * not counted. Looking down is not reported at all: everyone looks at the keyboard.
 */

/** Sent with a photo. */
export type PhotoKind = 'START' | 'ROUTINE' | 'PHONE' | 'PEOPLE' | 'NO_FACE' | 'LOOKING_AWAY';
/** Sent without one: what became of the camera itself. */
export type CameraNote = 'CAMERA_ON' | 'CAMERA_NONE' | 'CAMERA_OFF' | 'CAMERA_NO_AI';
export type CameraState = 'off' | 'starting' | 'on' | 'none';

export interface Seen { faces: number; persons: number; phone: boolean; turned: boolean }
interface Detectors { look: (video: HTMLVideoElement, at: number) => Seen }

const TICK_MS = 2000;
const ROUTINE_MS = 180_000;
/** How long a kind stays quiet after it has been reported, so one phone is one report. */
const QUIET_MS: Record<string, number> = { PHONE: 45_000, PEOPLE: 45_000, NO_FACE: 45_000, LOOKING_AWAY: 120_000 };

/** Loads the two models from this site's own files. Nothing is fetched from anyone else. */
export const loadDetectors = async (): Promise<Detectors> => {
  const vision = await import('@mediapipe/tasks-vision');
  const files = await vision.FilesetResolver.forVisionTasks('/proctor/wasm', false);
  const things = await vision.ObjectDetector.createFromOptions(files, {
    baseOptions: { modelAssetPath: '/proctor/models/efficientdet_lite0.tflite', delegate: 'CPU' },
    runningMode: 'VIDEO', scoreThreshold: 0.3, maxResults: 8, categoryAllowlist: ['cell phone', 'person'],
  });
  const faces = await vision.FaceDetector.createFromOptions(files, {
    baseOptions: { modelAssetPath: '/proctor/models/blaze_face_short_range.tflite', delegate: 'CPU' },
    runningMode: 'VIDEO', minDetectionConfidence: 0.5,
  });
  return {
    look: (video, at) => {
      const f = faces.detectForVideo(video, at).detections.filter(d => (d.categories[0]?.score ?? 0) >= 0.6);
      const o = things.detectForVideo(video, at).detections;
      const named = (name: string, min: number) => o.filter(d => d.categories[0]?.categoryName === name && d.categories[0].score >= min).length;
      // One face, turned well to the side: the nose sits far from the middle of the eyes.
      let turned = false;
      if (f.length === 1 && f[0].keypoints.length >= 3) {
        const [right, left, nose] = f[0].keypoints;
        const gap = Math.abs(left.x - right.x);
        if (gap > 0.01) turned = Math.abs(nose.x - (left.x + right.x) / 2) / gap > 0.55;
      }
      return { faces: f.length, persons: named('person', 0.5), phone: named('cell phone', 0.4) > 0, turned };
    },
  };
};

/** What the last few looks add up to. Kept apart from the camera so it can be tested on its own. */
export const judge = (recent: Seen[]): PhotoKind | null => {
  const last = (n: number) => recent.slice(-n);
  const all = (n: number, test: (s: Seen) => boolean) => recent.length >= n && last(n).every(test);
  if (recent.length >= 2 && last(3).filter(s => s.phone).length >= 2) return 'PHONE';
  if (all(3, s => s.faces >= 2 || s.persons >= 2)) return 'PEOPLE';
  if (all(6, s => s.faces === 0 && s.persons === 0)) return 'NO_FACE';
  if (all(5, s => s.turned)) return 'LOOKING_AWAY';
  return null;
};

export const snapshot = (video: HTMLVideoElement): Promise<Blob | null> => new Promise(resolve => {
  if (!video.videoWidth) return resolve(null);
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = Math.round(480 * video.videoHeight / video.videoWidth) || 360;
  const ctx = canvas.getContext('2d');
  if (!ctx) return resolve(null);
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  canvas.toBlob(b => resolve(b), 'image/jpeg', 0.6);
});

export const cameraAvailable = (): boolean => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

/**
 * Runs the watch while {@code enabled}. The video element must be on the page (it can be tiny);
 * {@code onPhoto} and {@code onNote} are called with what was seen.
 */
export const useCameraWatch = (enabled: boolean, onPhoto: (kind: PhotoKind, photo: Blob) => void, onNote: (note: CameraNote) => void) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<CameraState>('off');
  const [ai, setAi] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const photo = useRef(onPhoto);
  const note = useRef(onNote);
  useEffect(() => { photo.current = onPhoto; note.current = onNote; }, [onPhoto, onNote]);

  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    let stream: MediaStream | null = null;
    let timer = 0;
    const video = videoRef.current;

    (async () => {
      setState('starting');
      if (!cameraAvailable() || !video) { setState('none'); note.current('CAMERA_NONE'); return; }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }, audio: false });
      } catch {
        if (!stopped) { setState('none'); note.current('CAMERA_NONE'); }
        return;
      }
      if (stopped) { stream.getTracks().forEach(t => t.stop()); return; }
      video.srcObject = stream;
      await video.play().catch(() => undefined);
      setState('on');
      note.current('CAMERA_ON');
      // Unplugged, or permission taken away half-way: that is not the same as never having one.
      stream.getVideoTracks()[0]?.addEventListener('ended', () => { if (!stopped) { setState('none'); note.current('CAMERA_OFF'); } });

      let detectors: Detectors | null = null;
      try {
        detectors = await loadDetectors();
        if (!stopped) setAi('ready');
      } catch {
        // An old computer or a blocked file: the routine photos still give the teacher something to see.
        if (!stopped) { setAi('unavailable'); note.current('CAMERA_NO_AI'); }
      }

      const recent: Seen[] = [];
      const quietUntil: Record<string, number> = {};
      let lastPhoto = 0, started = false, busy = false;
      const startedAt = Date.now();

      const send = async (kind: PhotoKind) => {
        const blob = await snapshot(video);
        if (blob && !stopped) { lastPhoto = Date.now(); photo.current(kind, blob); }
      };

      timer = window.setInterval(async () => {
        if (stopped || busy || video.readyState < 2 || !stream?.active) return;
        busy = true;
        try {
          const now = Date.now();
          // A picture of the student at their seat as the exam begins.
          if (!started && now - startedAt > 6000) { started = true; await send('START'); return; }
          // While the page is hidden the browser stops the picture; leaving the page is dealt with elsewhere.
          if (detectors && !document.hidden) {
            let seen: Seen | null = null;
            try { seen = detectors.look(video, performance.now()); } catch { seen = null; }
            if (seen) {
              recent.push(seen);
              if (recent.length > 8) recent.shift();
              const kind = judge(recent);
              if (kind && now >= (quietUntil[kind] ?? 0)) {
                quietUntil[kind] = now + QUIET_MS[kind];
                recent.length = 0;
                await send(kind);
                return;
              }
            }
          }
          if (started && now - lastPhoto >= ROUTINE_MS) await send('ROUTINE');
        } finally { busy = false; }
      }, TICK_MS);
    })();

    return () => {
      stopped = true;
      window.clearInterval(timer);
      stream?.getTracks().forEach(t => t.stop());
      if (video) video.srcObject = null;
      setState('off');
    };
  }, [enabled]);

  return { videoRef, state, ai };
};
