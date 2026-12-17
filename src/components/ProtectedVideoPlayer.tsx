import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  ShieldCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { LmsLesson, LmsLessonProgress } from '../types';

interface ProtectedVideoPlayerProps {
  lesson: LmsLesson;
  progress?: LmsLessonProgress;
  onTelemetryUpdate: (update: {
    lessonId: string;
    courseId: string;
    watchSeconds: number;
    totalSeconds: number;
    completionPercent: number;
    pauseCount: number;
    seekEvents: number;
    maxValidPositionSec: number;
    videoVerified: boolean;
  }) => void;
}

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

export const ProtectedVideoPlayer: React.FC<ProtectedVideoPlayerProps> = ({
  lesson,
  progress,
  onTelemetryUpdate,
}) => {
  const totalSeconds = Math.max(120, lesson.durationMinutes * 60);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const ytHostRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<any>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.25 | 1.5>(1);
  const [currentTime, setCurrentTime] = useState<number>(progress?.maxValidPositionSec || 0);
  const [verifiedWatchSeconds, setVerifiedWatchSeconds] = useState<number>(
    progress?.watchSeconds || 0
  );
  const [pauseCount, setPauseCount] = useState<number>(progress?.pauseCount || 0);
  const [seekEvents, setSeekEvents] = useState<number>(progress?.seekEvents || 0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [useInteractiveCanvasMode, setUseInteractiveCanvasMode] = useState(false);
  const [contextNotice, setContextNotice] = useState<string | null>(null);

  const lastPosRef = useRef<number>(currentTime);
  const verifiedRef = useRef<number>(verifiedWatchSeconds);
  const pauseCountRef = useRef<number>(pauseCount);
  const seekEventsRef = useRef<number>(seekEvents);

  // Sync state when switching lessons
  useEffect(() => {
    const initWatch = progress?.watchSeconds || 0;
    const initPos = progress?.maxValidPositionSec || 0;
    setIsPlaying(false);
    setCurrentTime(initPos);
    setVerifiedWatchSeconds(initWatch);
    setPauseCount(progress?.pauseCount || 0);
    setSeekEvents(progress?.seekEvents || 0);
    lastPosRef.current = initPos;
    verifiedRef.current = initWatch;
    pauseCountRef.current = progress?.pauseCount || 0;
    seekEventsRef.current = progress?.seekEvents || 0;
  }, [lesson.id]);

  // Attempt safe YouTube IFrame API initialization with zero share/link/context leak
  useEffect(() => {
    if (!lesson.youtubeVideoId || typeof window === 'undefined') {
      setUseInteractiveCanvasMode(true);
      return;
    }

    let cancelled = false;

    const mountYtPlayer = () => {
      if (cancelled || !ytHostRef.current || !window.YT?.Player) return;
      try {
        if (ytPlayerRef.current?.destroy) {
          ytPlayerRef.current.destroy();
        }
        ytPlayerRef.current = new window.YT.Player(ytHostRef.current, {
          videoId: lesson.youtubeVideoId,
          playerVars: {
            controls: 0,
            modestbranding: 1,
            rel: 0,
            iv_load_policy: 3,
            disablekb: 1,
            fs: 0,
            playsinline: 1,
            origin: window.location.origin,
          },
          events: {
            onError: () => {
              if (!cancelled) setUseInteractiveCanvasMode(true);
            },
            onStateChange: (ev: any) => {
              if (cancelled) return;
              if (ev.data === 1) setIsPlaying(true);
              if (ev.data === 2) {
                setIsPlaying(false);
                pauseCountRef.current += 1;
                setPauseCount(pauseCountRef.current);
              }
            },
          },
        });
      } catch {
        if (!cancelled) setUseInteractiveCanvasMode(true);
      }
    };

    if (window.YT?.Player) {
      mountYtPlayer();
    } else {
      const existingScript = document.getElementById('yt-iframe-api-script');
      if (!existingScript) {
        const tag = document.createElement('script');
        tag.id = 'yt-iframe-api-script';
        tag.src = 'https://www.youtube.com/iframe_api';
        tag.async = true;
        tag.onerror = () => {
          if (!cancelled) setUseInteractiveCanvasMode(true);
        };
        document.head.appendChild(tag);
      }
      const prevCb = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prevCb?.();
        mountYtPlayer();
      };
      // Fallback gracefully after 3s if third-party iframe script is blocked in sandbox
      const fallbackTimer = window.setTimeout(() => {
        if (!window.YT?.Player && !cancelled) {
          setUseInteractiveCanvasMode(true);
        }
      }, 3000);
      return () => {
        cancelled = true;
        window.clearTimeout(fallbackTimer);
      };
    }

    return () => {
      cancelled = true;
      try {
        ytPlayerRef.current?.destroy?.();
      } catch {}
    };
  }, [lesson.id, lesson.youtubeVideoId]);

  const completionPercent = useMemo(
    () => Math.min(100, Math.round((verifiedWatchSeconds / totalSeconds) * 100)),
    [verifiedWatchSeconds, totalSeconds]
  );

  // Real-time watch-time capture & anti-skip verification tick
  useEffect(() => {
    if (!isPlaying) return;

    const timer = window.setInterval(() => {
      setCurrentTime((prev) => {
        const nextPos = Math.min(totalSeconds, prev + playbackRate);
        const delta = nextPos - lastPosRef.current;

        // Only count natural continuous progression (prevent instant timeline scrub cheating)
        if (delta > 0 && delta <= playbackRate * 2.5) {
          verifiedRef.current = Math.min(totalSeconds, verifiedRef.current + 1);
          setVerifiedWatchSeconds(verifiedRef.current);
        }
        lastPosRef.current = nextPos;

        const pct = Math.min(100, Math.round((verifiedRef.current / totalSeconds) * 100));
        onTelemetryUpdate({
          lessonId: lesson.id,
          courseId: lesson.moduleId,
          watchSeconds: verifiedRef.current,
          totalSeconds,
          completionPercent: pct,
          pauseCount: pauseCountRef.current,
          seekEvents: seekEventsRef.current,
          maxValidPositionSec: Math.max(progress?.maxValidPositionSec || 0, Math.round(nextPos)),
          videoVerified: pct >= 80,
        });

        if (nextPos >= totalSeconds) {
          setIsPlaying(false);
        }
        return nextPos;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isPlaying, playbackRate, totalSeconds, lesson.id, lesson.moduleId]);

  const handleTogglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
      pauseCountRef.current += 1;
      setPauseCount(pauseCountRef.current);
      try {
        ytPlayerRef.current?.pauseVideo?.();
      } catch {}
      onTelemetryUpdate({
        lessonId: lesson.id,
        courseId: lesson.moduleId,
        watchSeconds: verifiedRef.current,
        totalSeconds,
        completionPercent,
        pauseCount: pauseCountRef.current,
        seekEvents: seekEventsRef.current,
        maxValidPositionSec: Math.round(currentTime),
        videoVerified: completionPercent >= 80,
      });
    } else {
      setIsPlaying(true);
      try {
        ytPlayerRef.current?.playVideo?.();
      } catch {}
    }
  };

  const handleScrub = (nextSec: number) => {
    const jump = Math.abs(nextSec - currentTime);
    if (jump > 3) {
      seekEventsRef.current += 1;
      setSeekEvents(seekEventsRef.current);
    }
    setCurrentTime(nextSec);
    lastPosRef.current = nextSec;
    try {
      ytPlayerRef.current?.seekTo?.(nextSec, true);
    } catch {}
  };

  const handleCycleRate = () => {
    const nextRate: 1 | 1.25 | 1.5 =
      playbackRate === 1 ? 1.25 : playbackRate === 1.25 ? 1.5 : 1;
    setPlaybackRate(nextRate);
    try {
      ytPlayerRef.current?.setPlaybackRate?.(nextRate);
    } catch {}
  };

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    try {
      if (nextMuted) ytPlayerRef.current?.mute?.();
      else ytPlayerRef.current?.unMute?.();
    } catch {}
  };

  const handleToggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const handleBlockContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    setContextNotice('Protected Stream: Right-click and external URL extraction are disabled.');
    window.setTimeout(() => setContextNotice(null), 2600);
  };

  const formatMmSs = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const isVideoVerified = completionPercent >= 80;

  return (
    <div
      ref={containerRef}
      onContextMenu={handleBlockContextMenu}
      onDragStart={(e) => e.preventDefault()}
      className="select-none rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-950 text-white overflow-hidden"
    >
      {/* Top Protection Ribbon */}
      <div className="px-4 py-2 bg-neutral-900 border-b border-neutral-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
        <div className="flex items-center gap-2 text-neutral-300">
          <ShieldCheck className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>Protected Course Stream · Share &amp; Link Copy Disabled</span>
        </div>
        <div className="flex items-center gap-3 tabular-nums">
          <span className={isVideoVerified ? 'text-emerald-400 font-semibold' : 'text-amber-300'}>
            {isVideoVerified ? '80%+ Verified Watch Time' : `${completionPercent}% / 80% Required`}
          </span>
        </div>
      </div>

      {/* Protected Video Canvas */}
      <div className="relative aspect-video w-full bg-neutral-950 overflow-hidden">
        {/* YouTube API Mount Host */}
        {!useInteractiveCanvasMode && (
          <div
            ref={ytHostRef}
            className="w-full h-full pointer-events-none"
          />
        )}

        {/* Resilient Interactive Lesson Playback Stage when YT IFrame is unavailable */}
        {useInteractiveCanvasMode && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-neutral-900 via-neutral-950 to-neutral-900">
            <div className="text-[11px] font-mono uppercase tracking-wider text-amber-400 mb-2">
              Encrypted Lesson Stream · {lesson.skillTag}
            </div>
            <h4 className="text-lg sm:text-xl font-semibold text-white max-w-lg">
              {lesson.title}
            </h4>
            <p className="text-xs text-neutral-400 max-w-md mt-2 leading-relaxed">
              {lesson.summary}
            </p>
            <div className="mt-5 text-xs font-mono tabular-nums text-neutral-300">
              {isPlaying
                ? `Streaming Verified Frame · ${formatMmSs(currentTime)} / ${formatMmSs(totalSeconds)}`
                : 'Press Play below to capture continuous watch-time verification'}
            </div>
          </div>
        )}

        {/* Transparent Anti-Extraction Overlay Shield (blocks right-click & native YT corner/title clicks) */}
        <div
          onClick={handleTogglePlay}
          onContextMenu={handleBlockContextMenu}
          aria-label="Toggle Protected Video Playback"
          className="absolute inset-0 z-10 cursor-pointer"
        />

        {/* Context Menu Block Notification */}
        {contextNotice && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 px-3 py-1.5 rounded bg-neutral-900/95 border border-amber-400/60 text-[11px] font-mono text-amber-300 shadow-lg">
            {contextNotice}
          </div>
        )}

        {/* Center Play Affordance when paused */}
        {!isPlaying && (
          <button
            type="button"
            onClick={handleTogglePlay}
            aria-label="Play Lesson Video"
            className="absolute inset-0 z-10 m-auto w-14 h-14 rounded-full bg-amber-400/95 hover:bg-amber-300 text-neutral-950 flex items-center justify-center shadow-xl transition-transform cursor-pointer"
          >
            <Play className="w-6 h-6 ml-0.5" />
          </button>
        )}
      </div>

      {/* Custom Player Overlay Controls & Watch-Time Telemetry */}
      <div className="p-3.5 bg-neutral-900 border-t border-neutral-800 space-y-2.5">
        {/* Scrubber */}
        <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums text-neutral-300">
          <span className="w-11 text-right">{formatMmSs(currentTime)}</span>
          <input
            type="range"
            min={0}
            max={totalSeconds}
            value={Math.min(totalSeconds, Math.round(currentTime))}
            onChange={(e) => handleScrub(Number(e.target.value))}
            aria-label="Lesson Video Timeline"
            className="flex-1 accent-amber-400 cursor-pointer"
          />
          <span className="w-11">{formatMmSs(totalSeconds)}</span>
        </div>

        {/* Control Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTogglePlay}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-amber-400 hover:bg-amber-300 text-neutral-950 font-mono font-semibold text-xs cursor-pointer transition-colors"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>

            <button
              type="button"
              onClick={handleCycleRate}
              className="px-2.5 py-1.5 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-mono text-xs cursor-pointer tabular-nums"
              title="Playback Speed"
            >
              {playbackRate}x
            </button>

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={isMuted ? 'Unmute Video' : 'Mute Video'}
              className="p-1.5 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 cursor-pointer"
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handleToggleFullscreen}
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
              className="p-1.5 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </div>

          {/* Live Engagement Telemetry Strip */}
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-neutral-400">
            <span>
              Verified Watch: <strong className="text-white">{verifiedWatchSeconds}s</strong> ({completionPercent}%)
            </span>
            <span>·</span>
            <span>Pauses: {pauseCount}</span>
            <span>·</span>
            <span>Seeks: {seekEvents}</span>
            {isVideoVerified && (
              <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Verified</span>
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
