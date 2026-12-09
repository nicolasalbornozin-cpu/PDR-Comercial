import { createElement, useEffect, useRef } from 'react';

export interface NewsVideoSurfaceProps {
  source: string;
  preview?: boolean;
  reel?: boolean;
  muted?: boolean;
  paused?: boolean;
  onAspectRatio?: (ratio: number) => void;
  onReady?: () => void;
  onError: () => void;
}

export function NewsVideoSurface({ source, preview = false, reel = false, muted = false, paused = false, onReady, onError, onAspectRatio }: NewsVideoSurfaceProps) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (paused) video.current?.pause();
    else if (preview || reel) void video.current?.play().catch(() => {});
  }, [paused, preview, reel, source]);
  return createElement('video', {
    ref: video,
    src: source,
    autoPlay: !paused,
    controls: !preview && !reel,
    loop: preview || reel,
    muted: preview || muted,
    playsInline: true,
    'aria-hidden': preview || undefined,
    'aria-label': preview ? undefined : 'Video de la actividad',
    onLoadedData: onReady,
    onLoadedMetadata: () => {
      const node = video.current;
      if (node?.videoWidth && node.videoHeight) onAspectRatio?.(node.videoWidth/node.videoHeight);
    },
    onError,
    style: { display: 'block', width: '100%', height: '100%', objectFit: preview ? 'cover' : 'contain' },
  });
}
