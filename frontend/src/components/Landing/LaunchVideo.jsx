import React, { useEffect, useRef } from 'react';

// The 20-second launch video. preload="none" keeps it off the first load; it plays muted while
// at least 40% of it is on screen and pauses when scrolled away. With reduced motion it never
// starts by itself; the controls (and the unmute button) are always there.
export default function LaunchVideo() {
    const ref = useRef(null);

    useEffect(() => {
        const video = ref.current;
        if (!video || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const observer = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting) video.play().catch(() => {});
            else video.pause();
        }, { threshold: 0.4 });
        observer.observe(video);
        return () => observer.disconnect();
    }, []);

    return (
        <video
            ref={ref}
            src="/videos/questxp-launch.mp4"
            poster="/videos/questxp-launch-poster.webp"
            width={720}
            height={900}
            muted
            loop
            playsInline
            controls
            preload="none"
            aria-label="QuestXP in 20 seconds: a saved YouTube playlist becomes a course with chapters, XP and a daily plan"
            className="w-full h-auto block rounded-clay-lg bg-black"
        />
    );
}
