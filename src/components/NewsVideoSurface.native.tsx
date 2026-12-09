import { VideoView, useVideoPlayer } from 'expo-video';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import type { NewsVideoSurfaceProps } from './NewsVideoSurface';

export function NewsVideoSurface({ source, preview = false, reel = false, muted = false, paused = false, onReady, onError, onAspectRatio }: NewsVideoSurfaceProps) {
  const player = useVideoPlayer(source, video => {
    video.muted = preview || muted;
    video.loop = preview || reel;
    if (!paused) video.play();
  });

  useEffect(() => { player.muted = preview || muted; }, [muted, player, preview]);
  useEffect(() => { player.loop = preview || reel; }, [player, preview, reel]);
  useEffect(() => {
    if (paused) player.pause();
    else player.play();
  }, [paused, player]);

  useEffect(() => {
    const reportSize = () => {
      const size = player.videoTrack?.size ?? player.availableVideoTracks[0]?.size;
      if (size?.width && size.height) onAspectRatio?.(size.width/size.height);
    };
    const loaded = player.addListener('sourceLoad', reportSize);
    const trackChanged = player.addListener('videoTrackChange', reportSize);
    reportSize();
    return () => { loaded.remove(); trackChanged.remove(); };
  }, [onAspectRatio, player]);

  useEffect(() => {
    const listener = player.addListener('statusChange', event => {
      if (event.status === 'error') onError();
    });
    if (player.status === 'error') onError();
    return () => listener.remove();
  }, [onError, player]);

  return (
    <VideoView
      player={player}
      nativeControls={!preview && !reel}
      allowsVideoFrameAnalysis={false}
      contentFit={preview ? 'cover' : 'contain'}
      surfaceType={preview || reel ? 'textureView' : 'surfaceView'}
      onFirstFrameRender={onReady}
      style={StyleSheet.absoluteFill}
    />
  );
}
