import React, { useState } from 'react';
import { CheckCircle2, Clock, Film } from 'lucide-react';
import type { VideoItem } from '../types';
import { formatCount, formatDuration, formatRelativeTime, safeUrl } from '../lib/format';

interface VideoCardProps {
  video: VideoItem;
  onSelect: (video: VideoItem) => void;
  onSelectCreator?: (creatorId: string) => void;
  compact?: boolean;
  progressSeconds?: number;
}

export const VideoCard: React.FC<VideoCardProps> = ({
  video,
  onSelect,
  onSelectCreator,
  compact = false,
  progressSeconds = 0,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const thumb = safeUrl(video.thumbnailUrl);
  const avatar = safeUrl(video.creatorAvatar);
  const pct = video.duration > 0 ? Math.min(100, Math.round((progressSeconds / video.duration) * 100)) : 0;

  return (
    <article
      className={`group flex ${compact ? 'flex-row gap-3' : 'flex-col gap-3'} cursor-pointer`}
      onClick={() => onSelect(video)}
    >
      <div
        className={`relative overflow-hidden rounded-xl bg-zinc-200 dark:bg-zinc-900 shrink-0 ${
          compact ? 'w-40 aspect-video' : 'w-full aspect-video'
        }`}
      >
        {thumb && !imgFailed ? (
          <img
            src={thumb}
            alt={video.title}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-zinc-800 to-zinc-950 text-zinc-400 p-3 text-center">
            <Film className="w-6 h-6 mb-1 opacity-70" />
            <span className="text-[11px] line-clamp-1">{video.category}</span>
          </div>
        )}
        <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-white text-[11px] font-mono tabular-nums">
          {formatDuration(video.duration)}
        </span>
        {video.isPremiere && (
          <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#E11D48] text-white text-[11px] font-medium">
            <Clock className="w-3 h-3" />
            Premiere
          </span>
        )}
        {pct > 2 && (
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-black/40">
            <div className="h-full bg-[#E11D48]" style={{ width: `${pct}%` }} />
          </div>
        )}
      </div>

      <div className={`flex gap-2.5 min-w-0 ${compact ? 'flex-1' : ''}`}>
        {!compact && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectCreator?.(video.creatorId);
            }}
            className="w-9 h-9 rounded-full overflow-hidden bg-zinc-200 dark:bg-zinc-800 shrink-0 mt-0.5"
            aria-label={`View ${video.creatorName} channel`}
          >
            {avatar ? (
              <img src={avatar} alt={video.creatorName} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                {video.creatorName.slice(0, 1).toUpperCase()}
              </div>
            )}
          </button>
        )}

        <div className="min-w-0 flex-1 space-y-1">
          <h3 className={`font-medium leading-snug text-[#111318] dark:text-[#F4F5F7] line-clamp-2 group-hover:text-[#E11D48] transition-colors ${compact ? 'text-[13px]' : 'text-[15px]'}`}>
            {video.title}
          </h3>
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] text-zinc-500 dark:text-zinc-400">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectCreator?.(video.creatorId);
              }}
              className="inline-flex items-center gap-1 hover:text-[#111318] dark:hover:text-white transition-colors truncate max-w-[160px]"
            >
              <span>{video.creatorName}</span>
              <CheckCircle2 className="w-3 h-3 text-zinc-400 shrink-0" />
            </button>
          </div>
          <div className="flex items-center gap-1.5 text-[12px] text-zinc-500 dark:text-zinc-400 tabular-nums">
            <span>{formatCount(video.views)} views</span>
            <span aria-hidden="true">·</span>
            <span>{formatRelativeTime(video.createdAt)}</span>
            {!compact && (
              <>
                <span aria-hidden="true">·</span>
                <span>{video.category}</span>
              </>
            )}
          </div>
        </div>
      </div>
    </article>
  );
};
