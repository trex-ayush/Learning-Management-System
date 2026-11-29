import { useEffect, useState } from 'react';
import api from '../../api/axios';

export const isTelegramVideo = (url) => /t\.me\/c\/\d+\/\d+/.test(url || '');

// Plays a lecture from the private Telegram channel straight in the browser
const TelegramVideo = ({ lectureId, url }) => {
    const [src, setSrc] = useState('');
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let cancelled = false;
        setSrc('');
        setError('');
        (async () => {
            const [{ data }, { prepareTelegramVideo }] = await Promise.all([
                api.get(`/courses/lectures/${lectureId}/telegram`),
                import('../../lib/telegramPlayer'), // GramJS is large, load it only here
            ]);
            // one silent retry with a fresh connection before showing an error
            const videoSrc = await prepareTelegramVideo(data).catch(() => prepareTelegramVideo(data));
            if (!cancelled) setSrc(videoSrc);
        })().catch(() => !cancelled && setError('Could not load this video'));
        return () => { cancelled = true; };
    }, [lectureId, attempt]);

    if (error || !src) {
        return (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-zinc-900 text-zinc-400 text-sm">
                <span>{error || 'Connecting to Telegram...'}</span>
                {error && (
                    <div className="flex items-center gap-4">
                        <button type="button" onClick={() => setAttempt((a) => a + 1)} className="text-white font-medium hover:text-zinc-200">
                            Try again
                        </button>
                        <a href={url} target="_blank" rel="noreferrer" className="text-blue-400 hover:text-blue-300 font-medium">
                            Open in Telegram
                        </a>
                    </div>
                )}
            </div>
        );
    }
    return (
        <video
            key={src}
            src={src}
            controls
            preload="metadata"
            onError={() => setError('Could not load this video')}
            className="w-full h-full bg-black"
        />
    );
};

export default TelegramVideo;
