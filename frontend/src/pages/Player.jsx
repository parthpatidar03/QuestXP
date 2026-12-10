import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useParams, Link, useNavigate, useLocation } from 'react-router-dom';

import { motion, AnimatePresence } from 'framer-motion';
import api from '../services/api';
import VideoPlayer from '../components/Player/VideoPlayer';
import TimelineSidebar from '../components/Player/TimelineSidebar';

import QuizTab from '../components/Lecture/QuizTab';
import DoubtChatbot from '../components/Lecture/DoubtChatbot';
import useGamificationStore from '../store/useGamificationStore';
import XPCurrency from '../components/XPCurrency';
import { ArrowLeft, CheckCircle2, ChevronRight, ChevronLeft, X } from 'lucide-react';
import { useLectureStatus } from '../hooks/useLectureStatus';
import { shootConfetti } from '../utils/confetti';
import { broadcastProgressUpdate, getTabId } from '../utils/sync';

const Player = () => {
    const { courseId, lectureId } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
    const { applyAward } = useGamificationStore();
    const shouldStartQuiz = useMemo(() => new URLSearchParams(location.search).get('startQuiz') === 'true', [location.search]);

    const [course, setCourse] = useState(null);
    const [progress, setProgress] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [completionNotice, setCompletionNotice] = useState(null);
    const [isNoticeHovered, setIsNoticeHovered] = useState(false);
    const [quizAutoStart, setQuizAutoStart] = useState(false);
    const [lectureAiStatus, setLectureAiStatus] = useState(null);
    const [seekTo, setSeekTo] = useState(null);
    const [isMobile, setIsMobile] = useState(() => (typeof window !== 'undefined' ? window.innerWidth < 640 : false));
    
    const tabs = useMemo(() => {
        const base = [
            { key: 'timeline', label: 'Timeline' },
            { key: 'quiz',     label: 'Quiz' },
        ];
        if (isMobile) {
            base.push({ key: 'doubt', label: 'Doubt Bot' });
        }
        return base;
    }, [isMobile]);

    const [activeTab, setActiveTab] = useState(() => shouldStartQuiz ? 'quiz' : 'timeline');
    const positionTimerRef = useRef(null);
    const autoCompleteInFlightRef = useRef(false);
    const currentTimeRef = useRef(0);
    const lastSavedPositionRef = useRef(0);
    const sidebarRef = useRef(null);

    useEffect(() => {
        const fetchCourse = async () => {
            if (courseId?.startsWith('demo-')) {
                const local = localStorage.getItem('questxp_demo_course');
                if (local) {
                    const parsed = JSON.parse(local);
                    setCourse(parsed);
                } else {
                    setError('Demo course not found.');
                }
                setLoading(false);
                return;
            }

            try {
                const [cRes, pRes] = await Promise.allSettled([
                    api.get(`/courses/${courseId}`),
                    api.get(`/progress/${courseId}`)
                ]);
                if (cRes.status === 'fulfilled') setCourse(cRes.value.data.course);
                if (pRes.status === 'fulfilled' && pRes.value.data.progress)
                    setProgress(pRes.value.data.progress);
            } catch (_) {
                setError('Failed to load course details.');
            } finally {
                setLoading(false);
            }
        };
        fetchCourse();
        setCompletionNotice(null);
        setIsNoticeHovered(false);
        setQuizAutoStart(false);
        setLectureAiStatus(null);
        setSeekTo(null);
        currentTimeRef.current = 0;
        lastSavedPositionRef.current = 0;

        // Refetch on focus (5s throttle)
        let lastFocusFetch = Date.now();
        const handleFocus = () => {
            if (Date.now() - lastFocusFetch > 5000) {
                fetchCourse();
                lastFocusFetch = Date.now();
            }
        };
        window.addEventListener('focus', handleFocus);

        // Listen for same-tab and cross-tab progress updates
        const handleProgressSync = (e) => {
            if (e.detail?.sourceId === getTabId()) return;
            fetchCourse();
        };
        window.addEventListener('questxp_progress_updated', handleProgressSync);
        const handleStorageSync = (e) => {
            if (e.key === 'questxp_progress_sync') {
                try {
                    const data = JSON.parse(e.newValue);
                    if (data.sourceId === getTabId()) return;
                } catch (_) {}
                fetchCourse();
            }
        };
        window.addEventListener('storage', handleStorageSync);

        return () => { 
            if (positionTimerRef.current) clearInterval(positionTimerRef.current); 
            window.removeEventListener('focus', handleFocus);
            window.removeEventListener('questxp_progress_updated', handleProgressSync);
            window.removeEventListener('storage', handleStorageSync);
        };
    }, [courseId, lectureId]);

    useEffect(() => {
        const onResize = () => setIsMobile(window.innerWidth < 640);
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);

    useEffect(() => {
        if (!isMobile && activeTab === 'doubt') {
            setActiveTab('timeline');
        }
    }, [isMobile, activeTab]);



    // Auto-save position every 30s
    useEffect(() => {
        positionTimerRef.current = setInterval(() => {
            const latestTime = currentTimeRef.current;
            if (latestTime > 5 && !courseId?.startsWith('demo-')) {
                const position = Math.floor(latestTime);
                const watchedSeconds = Math.max(0, position - lastSavedPositionRef.current);
                if (watchedSeconds <= 0) return;
                lastSavedPositionRef.current = position;

                api.patch(`/progress/${courseId}/lectures/${lectureId}/position`, {
                    position,
                    watchedSeconds
                }).catch(() => {});
            }
        }, 30000);
        return () => clearInterval(positionTimerRef.current);
    }, [courseId, lectureId]);

    const allLectures = useMemo(() => {
        if (!course) return [];
        return course.sections.flatMap(s => s.lectures);
    }, [course]);



    const currentLectureIndex = useMemo(() => allLectures.findIndex(l => l._id === lectureId), [allLectures, lectureId]);
    const currentLecture = allLectures[currentLectureIndex];
    const prevLecture = currentLectureIndex > 0 ? allLectures[currentLectureIndex - 1] : null;
    const nextLecture = currentLectureIndex < allLectures.length - 1 ? allLectures[currentLectureIndex + 1] : null;
    const currentAiStatus = lectureAiStatus || currentLecture?.aiStatus || {};



    const handleTimeUpdate = (time) => {
        currentTimeRef.current = time;
    };
    
    const handleToggleCompletion = async (videoId, currentStatus) => {
        if (courseId?.startsWith('demo-')) return;
        
        // Optimistic UI
        const nextStatus = !currentStatus;
        if (nextStatus) {
            shootConfetti();
        }
        setProgress(prev => {
            const newList = nextStatus 
                ? [...new Set([...(prev?.completedLectures || []), videoId])]
                : (prev?.completedLectures || []).filter(id => id !== videoId);
            return { ...prev, completedLectures: newList };
        });

        try {
            const { data } = await api.post(`/progress/${courseId}/video/${videoId}/toggle`, {
                isCompleted: nextStatus
            });
            setProgress(prev => ({
                ...(prev || {}),
                completedLectures: nextStatus 
                    ? [...new Set([...(prev?.completedLectures || []), videoId])]
                    : (prev?.completedLectures || []).filter(id => id !== videoId),
                completionPct: data?.completionPct ?? prev?.completionPct
            }));
            broadcastProgressUpdate();
        } catch (err) {
            console.error("[Player] Failed to toggle completion:", {
                message: err.message,
                response: err.response?.data,
                stack: err.stack
            });
            // Revert on error
            setProgress(prev => {
                const revertList = !nextStatus 
                    ? [...new Set([...(prev?.completedLectures || []), videoId])]
                    : (prev?.completedLectures || []).filter(id => id !== videoId);
                return { ...prev, completedLectures: revertList };
            });
        }
    };

    const markLectureComplete = async (videoId) => {
        if (courseId?.startsWith('demo-') || !videoId || autoCompleteInFlightRef.current) return;

        const alreadyCompleted = progress?.completedLectures?.some(id => id?.toString() === videoId?.toString());
        if (alreadyCompleted) return;

        autoCompleteInFlightRef.current = true;
        setProgress(prev => ({
            ...(prev || {}),
            completedLectures: [...new Set([...(prev?.completedLectures || []), videoId])]
        }));

        try {
            const { data } = await api.post(`/progress/${courseId}/video/${videoId}/toggle`, {
                isCompleted: true
            });
            const xp = data?.xpAwarded || 0;

            setProgress(prev => ({
                ...(prev || {}),
                completedLectures: [...new Set([...(prev?.completedLectures || []), videoId])],
                completionPct: data?.completionPct ?? prev?.completionPct
            }));

            setCompletionNotice({ xp });
            if (xp > 0) {
                applyAward({ xpEarned: xp }, { showToast: false });
                shootConfetti();
            }

            broadcastProgressUpdate();
        } catch (err) {
            console.error("[Player] Failed to auto-complete video:", {
                message: err.message,
                response: err.response?.data,
                stack: err.stack
            });
            setProgress(prev => ({
                ...(prev || {}),
                completedLectures: (prev?.completedLectures || []).filter(id => id?.toString() !== videoId?.toString())
            }));
        } finally {
            autoCompleteInFlightRef.current = false;
        }
    };

    useEffect(() => {
        if (shouldStartQuiz) {
            setActiveTab('quiz');
        }
    }, [lectureId, shouldStartQuiz]);

    useEffect(() => {
        if (!loading && shouldStartQuiz && sidebarRef.current) {
            sidebarRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }, [loading, shouldStartQuiz]);

    const aiStatus = useLectureStatus(currentLecture?._id, 
        (['pending', 'in_progress'].includes(currentAiStatus.quiz) && activeTab === 'quiz')
    );

    useEffect(() => {
        if (aiStatus) {
            setLectureAiStatus(aiStatus);
        }
    }, [aiStatus]);

    useEffect(() => {
        const handleMissionComplete = (e) => {
            const { xpEarned = 0, lectureId: completedLecId } = e.detail || {};
            setCompletionNotice({ xp: xpEarned });

            // Optimistic XP bump so NavBar updates immediately — no waiting for
            // the server. We still reconcile with /gamification/profile below.
            if (xpEarned > 0) {
                applyAward({ xpEarned }, { showToast: false });
                shootConfetti();
            }

            // Update local progress state so Timeline tick appears
            if (completedLecId) {
                setProgress(prev => ({
                    ...prev,
                    completedLectures: [...new Set([...(prev?.completedLectures || []), completedLecId])]
                }));
            }
            broadcastProgressUpdate();

            // Reconcile in the background — corrects any drift, picks up
            // level-up / badge unlocks that the optimistic update couldn't
            // know about.
            import('../services/gamificationApi').then(({ getGamificationProfile }) =>
                getGamificationProfile().then(profile => {
                    import('../store/useGamificationStore').then(m => {
                        m.default.getState().setProfile(profile);
                    });
                })
            ).catch(() => { /* non-critical */ });
        };

        window.addEventListener('mission-completed', handleMissionComplete);
        const handleSwitchTab = (e) => setActiveTab(e.detail);
        window.addEventListener('switch-tab', handleSwitchTab);
        return () => {
            window.removeEventListener('mission-completed', handleMissionComplete);
            window.removeEventListener('switch-tab', handleSwitchTab);
        };
    }, [applyAward]);

    // Auto-dismiss single completion notice (pauses while hovered)
    useEffect(() => {
        if (!completionNotice || isNoticeHovered) return;
        const timer = setTimeout(() => setCompletionNotice(null), 5000);
        return () => clearTimeout(timer);
    }, [completionNotice, isNoticeHovered]);

    // Auto-exit fullscreen on mission completion so the user sees the notification and quiz
    useEffect(() => {
        if (completionNotice && document.fullscreenElement) {
            document.exitFullscreen().catch((err) => {
                console.warn("[Player] Auto-exit fullscreen failed:", err);
            });
        }
    }, [completionNotice]);

    const handleVideoEnd = () => {
        setQuizAutoStart(true);
        setActiveTab('quiz');
        markLectureComplete(currentLecture?._id);
    };

    const handleNextLecture = () => nextLecture
        ? navigate(`/courses/${courseId}/lectures/${nextLecture._id}`)
        : navigate(`/courses/${courseId}`);

const PLAYER_THEME = {
    pageBg: 'var(--color-bg)',
    panelBg: 'var(--color-surface)',
    panelAlt: 'var(--color-surface-2)',
    border: 'var(--color-border)',
    muted: 'var(--color-text-muted)',
    text: 'var(--color-text-primary)',
    secondaryText: 'var(--color-text-secondary)',
    patternFill: 'var(--color-primary)',
    progressTrack: 'var(--color-surface-2)',
    shadow: '0 8px 32px rgba(0, 255, 128, 0.1)',
    primary: 'var(--color-primary)', // #00FF80 style
};


    if (loading) return (
        <div className="min-h-screen flex flex-col items-center justify-center" style={{ background: PLAYER_THEME.pageBg }}>
            <div className="w-10 h-10 rounded-full border-2 border-[var(--color-primary)] border-t-transparent animate-spin mb-4" />
            <p className="text-xs uppercase tracking-widest font-semibold" style={{ color: PLAYER_THEME.muted }}>Loading Mission</p>
        </div>
    );

    if (error || !currentLecture) return (
        <div className="min-h-screen flex flex-col items-center justify-center p-8" style={{ background: PLAYER_THEME.pageBg }}>
            <p className="text-lg font-semibold mb-4 text-danger">{error || 'Lecture not found'}</p>
            <Link to="/dashboard" className="btn-primary">Return to Dashboard</Link>
        </div>
    );

    return (
        <div
            className="h-screen h-[100dvh] flex flex-col relative overflow-hidden"
            style={{ background: PLAYER_THEME.pageBg }}
        >

            {/* Top progress bar */}
            <div className="fixed top-0 left-0 w-full h-[2px] z-50" style={{ background: PLAYER_THEME.progressTrack }}>
                <div
                    className="h-full transition-all duration-500 shadow-[0_0_8px_var(--color-primary)]"
                    style={{ width: `${((currentLectureIndex + 1) / allLectures.length) * 100}%`, background: 'var(--color-primary)' }}
                />
            </div>

            {/* Single minimalist completion notification */}
            <div className="fixed top-2 inset-x-0 z-[120] flex justify-center px-3 pointer-events-none">
                <AnimatePresence>
                    {completionNotice && (
                        <motion.div
                            role="status"
                            aria-live="polite"
                            initial={{ opacity: 0, y: -12, scale: 0.96 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: -8, scale: 0.96 }}
                            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                            onMouseEnter={() => setIsNoticeHovered(true)}
                            onMouseLeave={() => setIsNoticeHovered(false)}
                            className="pointer-events-auto clay-sm bg-surface border border-border rounded-full pl-2.5 pr-1.5 py-1.5 flex items-center gap-2 sm:gap-2.5 max-w-full shadow-card"
                        >
                            <div className="w-6 h-6 rounded-full bg-success/15 flex items-center justify-center shrink-0">
                                <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                            </div>

                            <span className="text-xs font-bold text-text-primary tracking-tight truncate min-w-0">
                                Mission Complete
                            </span>

                            {completionNotice.xp > 0 && (
                                <span className="inline-flex items-center gap-1 clay-sunk-sm rounded-full px-2 py-0.5 shrink-0">
                                    <XPCurrency amount={completionNotice.xp} size="xs" sign="+" />
                                    <span aria-hidden="true" className="text-[10px] font-mono font-bold text-gold">XP</span>
                                </span>
                            )}

                            <button
                                type="button"
                                onClick={() => {
                                    setCompletionNotice(null);
                                    handleNextLecture();
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary hover:bg-primary-hover text-white text-[11px] font-bold tracking-wide transition-transform duration-150 ease-clay active:scale-[0.97] shrink-0 cursor-pointer"
                            >
                                <span>{nextLecture ? 'Next' : 'Finish'}</span>
                                <ChevronRight className="w-3.5 h-3.5 stroke-[2.5]" />
                            </button>

                            <button
                                type="button"
                                onClick={() => setCompletionNotice(null)}
                                aria-label="Dismiss completion notification"
                                className="w-6 h-6 rounded-full flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-surface-2 transition-colors active:scale-[0.95] shrink-0 cursor-pointer"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>

            {/* Header - Premium Navigation */}
            <header className="shrink-0 px-3 sm:px-6 py-2 sm:py-2.5 flex flex-col gap-1 sm:gap-1.5 border-b animate-fade-in" style={{ borderColor: PLAYER_THEME.border, background: PLAYER_THEME.panelBg }}>
                <div className="flex items-center justify-between">
                    <Link
                        to={`/courses/${courseId}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1 bg-surface-2/60 hover:clay-sunk rounded-clay-sm transition-all hover:scale-[1.02] active:scale-[0.98] group"
                    >
                        <ArrowLeft className="w-3.5 h-3.5 text-primary group-hover:-translate-x-0.5 transition-transform" />
                        <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-widest text-text-muted group-hover:text-text-primary transition-colors">Overview</span>
                    </Link>
                    <div className="flex items-center gap-2">
                        <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-[0.15em] px-3.5 py-1 rounded-full clay-sunk-sm text-success flex items-center justify-center">
                            M {currentLectureIndex + 1} / {allLectures.length}
                        </span>
                    </div>
                </div>

                <div className="flex items-center justify-between gap-2 sm:gap-4 min-w-0">
                    <h1 className="text-sm sm:text-lg font-black tracking-tight line-clamp-1 flex-1 min-w-0" style={{ color: PLAYER_THEME.text }}>
                        {currentLecture.title}
                    </h1>
                    
                    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                        {prevLecture && (
                            <button
                                onClick={() => navigate(`/courses/${courseId}/lectures/${prevLecture._id}`)}
                                className="flex items-center gap-1.5 px-3.5 py-2 rounded-clay-sm text-[10px] sm:text-[11px] font-black uppercase tracking-widest transition-all hover:scale-[1.02] active:scale-[0.98]"
                                style={{ background: PLAYER_THEME.panelAlt, border: `1px solid ${PLAYER_THEME.border}`, color: PLAYER_THEME.secondaryText }}
                            >
                                <ChevronLeft className="w-3.5 h-3.5" />
                                <span className="hidden xs:inline">Prev</span>
                            </button>
                        )}
                        {nextLecture && (
                            <button
                                onClick={handleNextLecture}
                                className="flex items-center gap-1.5 px-5 py-2 rounded-clay-sm sm:rounded-clay text-[10px] sm:text-[11px] font-black uppercase tracking-[0.1em] sm:tracking-[0.15em] transition-all hover:scale-[1.02] active:scale-[0.98] shadow-primary/20"
                                style={{ background: 'var(--color-primary)', border: 'none', color: 'var(--color-bg)' }}
                            >
                                <span className="hidden xs:inline">Next</span>
                                <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[3px]" />
                            </button>
                        )}
                    </div>
                </div>
            </header>

            {/* Main: Player + Sidebar */}
            <div className="flex-grow flex flex-col lg:flex-row min-h-0 overflow-hidden">

                {/* Video Area */}
                {!shouldStartQuiz && (
                    <div className="shrink-0 lg:flex-1 flex flex-col items-center lg:justify-center p-0 sm:p-2 lg:p-4 min-h-0 relative" style={{ background: PLAYER_THEME.pageBg }}>
                        <div className="w-full max-w-6xl mx-auto aspect-video relative">
                            <div className="w-full h-full rounded-none sm:rounded-clay overflow-hidden" style={{ border: '1px solid rgba(0,255,128,0.25)', boxShadow: PLAYER_THEME.shadow }}>
                                <VideoPlayer
                                    courseId={courseId}
                                    lectureId={lectureId}
                                    youtubeId={currentLecture.youtubeId}
                                    startTime={currentLecture.startTime}
                                    endTime={currentLecture.endTime}
                                    onEnded={handleVideoEnd}
                                    onTimeUpdate={handleTimeUpdate}
                                    seekTo={seekTo}
                                />
                            </div>
                        </div>
                    </div>
                )}

                {/* Right Sidebar */}
                <div
                    ref={sidebarRef}
                    className={`flex-grow flex-1 min-h-0 w-full flex flex-col border-t lg:border-t-0 ${
                        shouldStartQuiz ? '' : 'lg:flex-none lg:w-[380px] xl:w-[420px] lg:border-l'
                    }`}
                    style={{ borderColor: PLAYER_THEME.border, background: PLAYER_THEME.panelBg }}
                >
                    {/* Tab Navigation */}
                    <div className="flex border-b shrink-0" style={{ borderColor: PLAYER_THEME.border }}>
                        {tabs.map(tab => (
                            <button
                                key={tab.key}
                                onClick={() => setActiveTab(tab.key)}
                                className="flex-1 py-2 sm:py-3 text-[10px] sm:text-xs font-bold transition-colors border-b-2"
                                style={{
                                    borderBottomColor: activeTab === tab.key ? 'var(--color-primary)' : 'transparent',
                                    color: activeTab === tab.key ? 'var(--color-primary)' : PLAYER_THEME.muted,
                                    background: activeTab === tab.key ? 'rgba(0,255,128,0.05)' : 'transparent'
                                }}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    {/* Tab Content */}
                    <div data-lenis-prevent className="flex-grow overflow-y-auto min-h-0 flex flex-col">
                        {activeTab === 'timeline' && (
                            <TimelineSidebar
                                allLectures={allLectures}
                                currentLectureId={lectureId}
                                completedLectures={progress?.completedLectures || []}
                                onLectureClick={(id) => navigate(`/courses/${courseId}/lectures/${id}`)}
                                onToggleComplete={handleToggleCompletion}
                                courseId={courseId}
                            />
                        )}

                        {activeTab === 'quiz' && (
                            <QuizTab
                                lectureId={currentLecture._id}
                                aiStatus={currentAiStatus}
                                autoStart={quizAutoStart || shouldStartQuiz}
                            />
                        )}

                        {activeTab === 'doubt' && isMobile && (
                            <DoubtChatbot
                                lectureId={currentLecture._id}
                                courseTitle={course?.title || ''}
                                lectureTitle={currentLecture?.title || ''}
                                isSidebarMode={true}
                            />
                        )}
                    </div>
                </div>
            </div>

            {/* Floating Doubt Chatbot - Simple LLM for Desktop */}
            {!isMobile && (
                <DoubtChatbot
                    lectureId={lectureId}
                    courseTitle={course?.title || ''}
                    lectureTitle={currentLecture?.title || ''}
                />
            )}
        </div>
    );
};

export default Player;
