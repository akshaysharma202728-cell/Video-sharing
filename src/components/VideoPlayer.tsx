import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  Settings,
  Subtitles,
  PictureInPicture2,
  RectangleHorizontal,
  SkipForward,
  ExternalLink,
} from 'lucide-react';
import type { AdCampaign, VideoItem } from '../types';
import { formatDuration, safeUrl } from '../lib/format';

interface VideoPlayerProps {
  video: VideoItem;
  resumeSeconds?: number;
  autoPlayNext?: boolean;
  onProgress?: (seconds: number) => void;
  onEnded?: () => void;
  theaterMode?: boolean;
  onToggleTheater?: () => void;
  onToggleMini?: () => void;
  activeAd?: AdCampaign | null;
  onAdEvent?: (campaign: AdCampaign, type: 'impression' | 'click') => void;
}

const QUALITIES = ['Auto', '4K 2160p', '1080p', '720p', '480p', '360p', '144p'];
const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

export const VideoPlayer: React.FC<VideoPlayerProps> = ({
  video,
  resumeSeconds = 0,
  onProgress,
  onEnded,
  theaterMode = false,
  onToggleTheater,
  onToggleMini,
  activeAd,
  onAdEvent,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const lastReportRef = useRef(0);

  const playableUrl = safeUrl(video.hlsUrl || video.videoUrl);
  const hasRealMedia = Boolean(playableUrl);

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(resumeSeconds);
  const [duration, setDuration] = useState(video.duration || 120);
  const [volume, setVolume] = useState(0.85);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [quality, setQuality] = useState('Auto');
  const [captionsOn, setCaptionsOn] = useState(false);
  const [audioTrack, setAudioTrack] = useState('English (Original)');
  const [menuOpen, setMenuOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [adRemaining, setAdRemaining] = useState<number>(activeAd ? 5 : 0);
  const [adDismissed, setAdDismissed] = useState(false);

  const showAd = Boolean(activeAd && !adDismissed && adRemaining > 0);

  useEffect(() => {
    setCurrentTime(resumeSeconds || 0);
    setDuration(video.duration || 120);
    setAdDismissed(false);
    setAdRemaining(activeAd ? 5 : 0);
    setPlaying(false);
  }, [video.id, resumeSeconds, video.duration, activeAd]);

  useEffect(() => {
    if (activeAd && !adDismissed) {
      onAdEvent?.(activeAd, 'impression');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAd?.id, video.id]);

  useEffect(() => {
    if (!showAd) return;
    const t = window.setInterval(() => {
      setAdRemaining((prev) => {
        if (prev <= 1) return 0;
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [showAd]);

  // Attach real video / HLS source when present
  useEffect(() => {
    const el = videoRef.current;
    if (!el || !hasRealMedia) return;
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
    if (playableUrl.endsWith('.m3u8') && Hls.isSupported()) {
      const hls = new Hls();
      hls.loadSource(playableUrl);
      hls.attachMedia(el);
      hlsRef.current = hls;
    } else {
      el.src = playableUrl;
    }
    return () => {
      hlsRef.current?.destroy();
      hlsRef.current = null;
    };
  }, [playableUrl, hasRealMedia]);

  // Simulated clock only for editorial preview thumbnails without uploaded binary
  useEffect(() => {
    if (hasRealMedia || !playing || showAd) return;
    const t = window.setInterval(() => {
      setCurrentTime((prev) => {
        const next = prev + 0.5 * speed;
        if (next >= duration) {
          setPlaying(false);
          onEnded?.();
          return duration;
        }
        if (Date.now() - lastReportRef.current > 4000) {
          lastReportRef.current = Date.now();
          onProgress?.(next);
        }
        return next;
      });
    }, 500);
    return () => window.clearInterval(t);
  }, [hasRealMedia, playing, speed, duration, showAd, onEnded, onProgress]);

  const togglePlay = () => {
    if (showAd) return;
    if (hasRealMedia && videoRef.current) {
      if (videoRef.current.paused) {
        void videoRef.current.play();
        setPlaying(true);
      } else {
        videoRef.current.pause();
        setPlaying(false);
      }
      return;
    }
    setPlaying((p) => !p);
  };

  const seek = (sec: number) => {
    const clamped = Math.max(0, Math.min(duration, sec));
    setCurrentTime(clamped);
    if (hasRealMedia && videoRef.current) {
      videoRef.current.currentTime = clamped;
    }
    onProgress?.(clamped);
  };

  const changeSpeed = (s: number) => {
    setSpeed(s);
    if (hasRealMedia && videoRef.current) {
      videoRef.current.playbackRate = s;
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (hasRealMedia && videoRef.current) videoRef.current.muted = next;
  };

  const handleVolume = (v: number) => {
    setVolume(v);
    setMuted(v === 0);
    if (hasRealMedia && videoRef.current) {
      videoRef.current.volume = v;
      videoRef.current.muted = v === 0;
    }
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      void containerRef.current.requestFullscreen?.();
      setFullscreen(true);
    } else {
      void document.exitFullscreen?.();
      setFullscreen(false);
    }
  };

  const togglePiP = async () => {
    if (hasRealMedia && videoRef.current && document.pictureInPictureEnabled) {
      try {
        if (document.pictureInPictureElement) await document.exitPictureInPicture();
        else await videoRef.current.requestPictureInPicture();
      } catch {
        // unsupported in sandbox
      }
    }
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.key === ' ' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        togglePlay();
      } else if (e.key.toLowerCase() === 'm') toggleMute();
      else if (e.key.toLowerCase() === 'f') toggleFullscreen();
      else if (e.key.toLowerCase() === 'j' || e.key === 'ArrowLeft') seek(currentTime - 10);
      else if (e.key.toLowerCase() === 'l' || e.key === 'ArrowRight') seek(currentTime + 10);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const activeChapter = (video.chapters || [])
    .slice()
    .sort((a, b) => a.time - b.time)
    .reduce<{ time: number; title: string } | null>(
      (acc, ch) => (currentTime >= ch.time ? ch : acc),
      null,
    );

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      ref={containerRef}
      className={`relative w-full bg-black rounded-xl overflow-hidden select-none group ${
        theaterMode ? 'aspect-[21/9] max-h-[72vh]' : 'aspect-video'
      }`}
    >
      {hasRealMedia ? (
        <video
          ref={videoRef}
          className="w-full h-full object-contain cursor-pointer"
          poster={safeUrl(video.thumbnailUrl)}
          onClick={togglePlay}
          onTimeUpdate={(e) => {
            const t = e.currentTarget.currentTime;
            setCurrentTime(t);
            if (Date.now() - lastReportRef.current > 4000) {
              lastReportRef.current = Date.now();
              onProgress?.(t);
            }
          }}
          onLoadedMetadata={(e) => {
            if (e.currentTarget.duration && Number.isFinite(e.currentTarget.duration)) {
              setDuration(e.currentTarget.duration);
            }
            if (resumeSeconds > 0) e.currentTarget.currentTime = resumeSeconds;
          }}
          onEnded={() => {
            setPlaying(false);
            onEnded?.();
          }}
          playsInline
        >
          {(video.subtitles || []).map((track) => (
            <track key={track.lang} kind="subtitles" src={safeUrl(track.url)} srcLang={track.lang} label={track.label} />
          ))}
        </video>
      ) : (
        <div
          className="relative w-full h-full cursor-pointer overflow-hidden"
          onClick={togglePlay}
        >
          {safeUrl(video.thumbnailUrl) && (
            <img
              src={safeUrl(video.thumbnailUrl)}
              alt={video.title}
              referrerPolicy="no-referrer"
              className={`w-full h-full object-cover transition-transform duration-1000 ${
                playing ? 'scale-[1.06] brightness-90' : 'scale-100 brightness-75'
              }`}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-black/25" />
          {!playing && !showAd && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                togglePlay();
              }}
              aria-label="Play video"
              className="absolute inset-0 m-auto w-16 h-16 rounded-full bg-[#E11D48] text-white flex items-center justify-center hover:bg-[#BE123C] transition-transform hover:scale-105 shadow-xl"
            >
              <Play className="w-7 h-7 fill-white ml-0.5" />
            </button>
          )}
          {playing && !showAd && (
            <div className="absolute top-4 left-4 flex items-end gap-0.5 h-4 px-2 py-1 rounded bg-black/50">
              <span className="w-0.5 h-full bg-[#E11D48] eq-bar" style={{ animationDelay: '0ms' }} />
              <span className="w-0.5 h-full bg-[#E11D48] eq-bar" style={{ animationDelay: '180ms' }} />
              <span className="w-0.5 h-full bg-[#E11D48] eq-bar" style={{ animationDelay: '340ms' }} />
              <span className="ml-2 text-[11px] font-mono text-white/90">{quality}</span>
            </div>
          )}
        </div>
      )}

      {/* Captions overlay */}
      {captionsOn && !showAd && (
        <div className="pointer-events-none absolute bottom-16 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded bg-black/80 text-white text-sm text-center max-w-[80%]">
          {activeChapter ? activeChapter.title : video.title}
        </div>
      )}

      {/* Pre-roll skippable ad slot */}
      {showAd && activeAd && (
        <div className="absolute inset-0 z-20 bg-black/90 flex flex-col justify-between p-5">
          <div className="flex items-center justify-between text-xs text-zinc-300">
            <span>Sponsored · {activeAd.advertiserName}</span>
            <span className="font-mono tabular-nums">{adRemaining}s remaining</span>
          </div>
          <div className="flex items-center gap-5 max-w-2xl">
            {safeUrl(activeAd.creativeUrl) && (
              <img
                src={safeUrl(activeAd.creativeUrl)}
                alt={activeAd.title}
                referrerPolicy="no-referrer"
                className="w-40 aspect-video object-cover rounded-lg border border-white/15 shrink-0"
              />
            )}
            <div className="space-y-2">
              <h3 className="text-xl font-semibold font-display text-white">{activeAd.title}</h3>
              <button
                type="button"
                onClick={() => {
                  onAdEvent?.(activeAd, 'click');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-zinc-900 text-xs font-semibold hover:bg-zinc-200 transition-colors"
              >
                Visit sponsor
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setAdDismissed(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-zinc-800/90 hover:bg-zinc-700 text-white text-xs font-medium border border-white/15"
            >
              Skip ad
              <SkipForward className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Controls bar */}
      <div className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-4 pt-8 pb-3 space-y-2">
        {/* Progress scrubber */}
        <div className="relative h-2 flex items-center cursor-pointer group/bar">
          <input
            type="range"
            min={0}
            max={Math.max(1, duration)}
            step={0.5}
            value={currentTime}
            onChange={(e) => seek(Number(e.target.value))}
            aria-label="Seek video"
            className="w-full h-1 accent-[#E11D48] cursor-pointer"
          />
          <div
            className="pointer-events-none absolute left-0 h-1 bg-[#E11D48] rounded-full"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="flex items-center justify-between gap-2 text-white">
          <div className="flex items-center gap-2 min-w-0">
            <button type="button" onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play'} className="p-1.5 hover:bg-white/15 rounded-lg">
              {playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 fill-white" />}
            </button>
            <button type="button" onClick={toggleMute} aria-label={muted ? 'Unmute' : 'Mute'} className="p-1.5 hover:bg-white/15 rounded-lg">
              {muted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(e) => handleVolume(Number(e.target.value))}
              aria-label="Volume"
              className="hidden sm:block w-16 h-1 accent-white cursor-pointer"
            />
            <span className="text-xs font-mono tabular-nums text-white/90 ml-1 whitespace-nowrap">
              {formatDuration(currentTime)} / {formatDuration(duration)}
            </span>
            {activeChapter && (
              <span className="hidden md:inline text-xs text-white/70 truncate max-w-[200px] ml-2">
                · {activeChapter.title}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 relative shrink-0">
            <button
              type="button"
              onClick={() => setCaptionsOn((c) => !c)}
              aria-label="Toggle captions"
              className={`p-1.5 rounded-lg hover:bg-white/15 ${captionsOn ? 'text-[#FB7185]' : ''}`}
            >
              <Subtitles className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="Player settings"
              className="p-1.5 rounded-lg hover:bg-white/15"
            >
              <Settings className="w-4 h-4" />
            </button>
            {onToggleMini && (
              <button type="button" onClick={onToggleMini} aria-label="Mini player" className="hidden sm:inline-flex p-1.5 rounded-lg hover:bg-white/15">
                <PictureInPicture2 className="w-4 h-4" />
              </button>
            )}
            {!onToggleMini && hasRealMedia && (
              <button type="button" onClick={togglePiP} aria-label="Picture in picture" className="hidden sm:inline-flex p-1.5 rounded-lg hover:bg-white/15">
                <PictureInPicture2 className="w-4 h-4" />
              </button>
            )}
            {onToggleTheater && (
              <button type="button" onClick={onToggleTheater} aria-label="Theater mode" className="hidden sm:inline-flex p-1.5 rounded-lg hover:bg-white/15">
                <RectangleHorizontal className="w-4 h-4" />
              </button>
            )}
            <button type="button" onClick={toggleFullscreen} aria-label="Fullscreen" className="p-1.5 rounded-lg hover:bg-white/15">
              {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            {menuOpen && (
              <div className="absolute right-0 bottom-10 w-56 bg-[#12141A] border border-zinc-800 rounded-xl p-3 text-xs space-y-3 shadow-2xl">
                <div>
                  <p className="text-zinc-400 mb-1.5">Quality</p>
                  <div className="flex flex-wrap gap-1">
                    {QUALITIES.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setQuality(q)}
                        className={`px-2 py-1 rounded ${quality === q ? 'bg-[#E11D48] text-white' : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'}`}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-zinc-400 mb-1.5">Playback speed</p>
                  <div className="flex flex-wrap gap-1">
                    {SPEEDS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => changeSpeed(s)}
                        className={`px-2 py-1 rounded font-mono ${speed === s ? 'bg-[#E11D48] text-white' : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'}`}
                      >
                        {s}x
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-zinc-400 mb-1">Audio track</p>
                  <select
                    value={audioTrack}
                    onChange={(e) => setAudioTrack(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-white"
                  >
                    <option>English (Original)</option>
                    <option>Hindi (Dubbed)</option>
                    <option>Spanish (Dubbed)</option>
                  </select>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
