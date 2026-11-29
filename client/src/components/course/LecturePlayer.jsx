import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { usePlayer, selectFullscreen, selectPlayback, selectTime } from '@videojs/react';
import { Video, VideoPlayer } from '@videojs/react/video';
import { YouTubeVideo } from '@videojs/react/media/youtube-video';
import { VideoSkin } from '@/components/videojs/video/skin';
import { FaExclamationTriangle, FaPlay, FaStickyNote } from 'react-icons/fa';
import { isTelegramVideo, useTelegramSource } from './TelegramVideo';
import { formatTime } from '../../utils/video';

// YouTube caps itself at 2x; the player drops faster rates for it automatically
const RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 3.5, 4];
const SAVE_EVERY_MS = 30000;
const UP_NEXT_SECONDS = 5;

const SKIN_STYLE = {
    width: '100%',
    height: '100%',
    '--media-accent-color': '#2563eb',
    '--media-accent-text-color': '#fff',
    '--media-border-radius': '0',
    '--media-object-fit': 'contain',
    '--media-object-position': 'center',
};

const PILL_BTN = 'flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/15';
const OVERLAY_BTN = 'px-4 py-2 rounded-lg text-xs font-medium transition';

// Loading spinner, or an error with retry, shown in place of the video
const PlayerStatus = ({ error, onRetry, openUrl }) => (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-zinc-950 p-6 text-center text-sm">
        {error ? (
            <>
                <FaExclamationTriangle className="text-2xl text-amber-400" />
                <div>
                    <p className="font-medium text-white">{error}</p>
                    <p className="mt-1 text-xs text-zinc-400">Check your internet connection and try again.</p>
                </div>
                <div className="flex items-center gap-3">
                    <button type="button" onClick={onRetry} className={`${OVERLAY_BTN} bg-blue-600 text-white hover:bg-blue-700`}>Try again</button>
                    {openUrl && (
                        <a href={openUrl} target="_blank" rel="noreferrer" className={`${OVERLAY_BTN} bg-white/10 text-white hover:bg-white/15`}>Open in Telegram</a>
                    )}
                </div>
            </>
        ) : (
            <>
                <div className="h-10 w-10 animate-spin rounded-full border-[3px] border-white/20 border-t-white" />
                <p className="text-zinc-400">Loading video…</p>
            </>
        )}
    </div>
);

// Countdown to the next lecture when this one ends
const UpNext = ({ next, onPlay, onCancel }) => {
    const [left, setLeft] = useState(UP_NEXT_SECONDS);
    useEffect(() => {
        if (left <= 0) { onPlay(); return undefined; }
        const t = setTimeout(() => setLeft((l) => l - 1), 1000);
        return () => clearTimeout(t);
    }, [left]); // eslint-disable-line react-hooks/exhaustive-deps

    return (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-black/85 p-6 text-center">
            <p className="text-xs uppercase tracking-wide text-zinc-400">Up next in {left}s</p>
            <p className="max-w-md font-medium text-white line-clamp-2">{next.title}</p>
            <div className="flex items-center gap-3">
                <button type="button" onClick={onPlay} className={`${OVERLAY_BTN} bg-blue-600 text-white hover:bg-blue-700`}>Play now</button>
                <button type="button" onClick={onCancel} className={`${OVERLAY_BTN} bg-white/10 text-white hover:bg-white/15`}>Cancel</button>
            </div>
        </div>
    );
};

// Resume point, position saves, auto-complete and end of video, driven by player state (works for every media type)
const PlaybackTracker = ({ startAt, completePercent, controlRef, onSavePosition, onReachComplete, onEndedChange }) => {
    const store = usePlayer();
    const time = usePlayer(selectTime);
    const playback = usePlayer(selectPlayback);
    const latest = useRef(0);
    const resumed = useRef(false);
    const completed = useRef(false);
    const cb = useRef({});
    useLayoutEffect(() => { cb.current = { onSavePosition, onReachComplete, onEndedChange }; });

    const current = time?.currentTime || 0;
    const duration = time?.duration || 0;
    const paused = playback?.paused ?? true;

    useEffect(() => { latest.current = current; }, [current]);

    // the page uses this for "note at time" and jumping to a timestamp
    useEffect(() => {
        if (!controlRef) return undefined;
        controlRef.current = { seek: (t) => store.seek(t), getTime: () => latest.current };
        return () => { controlRef.current = null; };
    }, [store, controlRef]);

    // continue where the student left off, unless that was the very start or the end
    useEffect(() => {
        if (resumed.current || !duration) return;
        resumed.current = true;
        if (startAt > 5 && startAt < duration - 10) store.seek(startAt);
    }, [duration]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (completed.current || !completePercent || !duration) return;
        if ((current / duration) * 100 >= completePercent) {
            completed.current = true;
            cb.current.onReachComplete?.();
        }
    }, [current, duration, completePercent]);

    // save every 30s while playing, and whenever playback pauses
    useEffect(() => {
        if (paused) {
            if (latest.current > 0) cb.current.onSavePosition?.(latest.current);
            return undefined;
        }
        const id = setInterval(() => cb.current.onSavePosition?.(latest.current), SAVE_EVERY_MS);
        return () => clearInterval(id);
    }, [paused]);

    // and when the tab closes or the lecture changes
    useEffect(() => {
        const save = () => { if (latest.current > 0) cb.current.onSavePosition?.(latest.current); };
        window.addEventListener('pagehide', save);
        return () => { window.removeEventListener('pagehide', save); save(); };
    }, []);

    useEffect(() => { cb.current.onEndedChange?.(!!playback?.ended); }, [playback?.ended]);

    return null;
};

// Paused mid-lecture: "Play | Add note" in the middle of the video
const PausedActions = ({ onAddNote }) => {
    const store = usePlayer();
    const time = usePlayer(selectTime);
    const playback = usePlayer(selectPlayback);
    const fullscreen = usePlayer(selectFullscreen);
    if (!playback?.started || !playback.paused || playback.ended) return null;
    const now = time?.currentTime || 0;

    const addNote = () => {
        if (fullscreen?.isFullscreen) store.exitFullscreen(); // the notes box is on the page
        onAddNote(now);
    };

    return (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
            <div className="pointer-events-auto flex items-center gap-1 rounded-full bg-black/65 p-1.5 shadow-lg backdrop-blur-sm">
                <button type="button" onClick={() => store.play()} className={PILL_BTN}>
                    <FaPlay className="text-xs" />
                    <span>Play</span>
                </button>
                {onAddNote && (
                    <>
                        <span className="h-6 w-px bg-white/20" />
                        <button type="button" onClick={addNote} className={PILL_BTN} title={`Add a note at ${formatTime(now)}`}>
                            <FaStickyNote className="text-amber-400" />
                            <span>Add note</span>
                            <span className="text-xs text-white/60">{formatTime(now)}</span>
                        </button>
                    </>
                )}
            </div>
        </div>
    );
};

const LecturePlayer = ({ kind, src, boxStyle, autoPlay, onMediaError, next, onNext, onAddNote, theatre, onToggleTheatre, ...tracker }) => {
    const [ended, setEnded] = useState(false);
    const [upNextCancelled, setUpNextCancelled] = useState(false);

    return (
        <VideoPlayer defaultPlaybackRates={RATES}>
            <div className="relative w-full bg-black" style={boxStyle}>
                <VideoSkin style={SKIN_STYLE} theatre={theatre} onToggleTheatre={onToggleTheatre}>
                    {kind === 'youtube'
                        ? <YouTubeVideo src={src} autoplay={autoPlay} />
                        : <Video src={src} preload="metadata" playsInline autoPlay={autoPlay} onError={onMediaError} />}
                    <PausedActions onAddNote={onAddNote} />
                </VideoSkin>
                {ended && next && !upNextCancelled && (
                    <UpNext next={next} onPlay={onNext} onCancel={() => setUpNextCancelled(true)} />
                )}
            </div>
            <PlaybackTracker {...tracker} onEndedChange={setEnded} />
        </VideoPlayer>
    );
};

// Telegram or YouTube lecture in one player; Telegram first resolves its stream
const LectureVideo = ({ lecture, boxStyle, ...props }) => {
    const url = lecture.resourceUrl;
    const telegram = isTelegramVideo(url);
    const tg = useTelegramSource(lecture._id, telegram);
    const [mediaError, setMediaError] = useState(false);

    if (telegram && (!tg.src || tg.error || mediaError)) {
        const retry = () => { setMediaError(false); tg.retry(); };
        return (
            <div className="relative w-full bg-black" style={boxStyle}>
                <PlayerStatus error={tg.error || (mediaError ? 'Could not load this video' : '')} onRetry={retry} openUrl={url} />
            </div>
        );
    }

    return (
        <LecturePlayer
            kind={telegram ? 'html5' : 'youtube'}
            src={telegram ? tg.src : url}
            boxStyle={boxStyle}
            onMediaError={() => setMediaError(true)}
            {...props}
        />
    );
};

export default LectureVideo;
