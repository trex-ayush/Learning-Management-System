import { useCallback, useEffect, useState } from 'react';
import api from '../../api/axios';

export const isTelegramVideo = (url) => /t\.me\/c\/\d+\/\d+/.test(url || '');

// Resolves a playable src for a private Telegram lecture; bytes stream straight from Telegram to the browser
export const useTelegramSource = (lectureId, enabled) => {
    const [src, setSrc] = useState('');
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        if (!enabled) return undefined;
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
    }, [lectureId, attempt, enabled]);

    const retry = useCallback(() => setAttempt((a) => a + 1), []);
    return { src, error, retry };
};
