import React, { useEffect, useRef } from 'react';

// The 20-second launch video. preload="none" keeps it off the first load; it plays muted while
// at least 40% of it is on screen and pauses when scrolled away, until the viewer touches its
// controls. With reduced motion or Data Saver it never starts by itself; the controls always work.
export default function LaunchVideo() {
    const ref = useRef(null);

    useEffect(() => {
        const video = ref.current;
        if (!video || navigator.connection?.saveData || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const observer = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting) video.play().catch(() => {});
            else video.pause();
        }, { threshold: 0.4 });
        observer.observe(video);
        const handOver = () => observer.disconnect();
        video.addEventListener('pointerdown', handOver, { once: true });
        video.addEventListener('keydown', handOver, { once: true });
        return () => {
            observer.disconnect();
            video.removeEventListener('pointerdown', handOver);
            video.removeEventListener('keydown', handOver);
        };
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
