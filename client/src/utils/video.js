export const isYouTubeVideo = (url) => /youtube\.com|youtu\.be/.test(url || '');

// 75 -> "1:15", 3725 -> "1:02:05"
export const formatTime = (seconds) => {
    const s = Math.max(0, Math.floor(seconds || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = String(s % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
};
