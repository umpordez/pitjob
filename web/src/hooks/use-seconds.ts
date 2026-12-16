import { useEffect, useState } from 'react';

/** Seconds since `running` became true: a wait with a number is shorter. */
export function useSeconds(running: boolean): number {
    const [seconds, setSeconds] = useState(0);

    useEffect(() => {
        if (!running) {
            return;
        }
        const start = Date.now();
        setSeconds(0);
        const timer = setInterval(
            () => setSeconds(Math.round((Date.now() - start) / 1000)), 1000
        );
        return () => clearInterval(timer);
    }, [running]);

    return seconds;
}
