import { useEffect, useState } from 'react';

/** The time, drawn again every so often: "5 minutes ago" goes on. */
export function useNow(every = 30_000): number {
    const [now, setNow] = useState(Date.now);
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), every);
        return () => clearInterval(timer);
    }, [every]);
    return now;
}
