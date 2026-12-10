import { render, screen, fireEvent, act, within, waitFor, waitForElementToBeRemoved } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import Player from '../pages/Player';
import useGamificationStore from '../store/useGamificationStore';
import api from '../services/api';

vi.mock('../services/api', () => ({
    default: {
        get: vi.fn(),
        post: vi.fn(),
        patch: vi.fn(),
    },
}));

vi.mock('../services/gamificationApi', () => ({
    getGamificationProfile: vi.fn().mockResolvedValue({
        totalXP: 180,
        level: 2,
        levelTitle: 'Quest Seeker',
        streak: { current: 1, longest: 1, multiplier: 1 },
        unlockedFeatures: [],
        badges: [],
    }),
}));

vi.mock('../hooks/useLectureStatus', () => ({
    useLectureStatus: () => null,
}));

vi.mock('../utils/confetti', () => ({
    shootConfetti: vi.fn(),
}));

vi.mock('../utils/sync', () => ({
    broadcastProgressUpdate: vi.fn(),
    getTabId: () => 'test-tab',
}));

vi.mock('../components/Player/VideoPlayer', () => ({
    default: ({ onEnded }) => (
        <button type="button" data-testid="trigger-video-end" onClick={onEnded}>
            End Video
        </button>
    ),
}));

vi.mock('../components/Player/TimelineSidebar', () => ({
    default: () => <div data-testid="timeline-sidebar" />,
}));

vi.mock('../components/Lecture/QuizTab', () => ({
    default: () => <div data-testid="quiz-tab" />,
}));

vi.mock('../components/Lecture/DoubtChatbot', () => ({
    default: () => null,
}));

const mockCourse = {
    _id: 'course-1',
    title: 'Test Course',
    sections: [
        {
            _id: 'sec-1',
            title: 'Section 1',
            lectures: [
                { _id: 'lec-1', title: 'Lecture 1', youtubeId: 'abc123', duration: 600, startTime: 0, endTime: null },
                { _id: 'lec-2', title: 'Lecture 2', youtubeId: 'def456', duration: 600, startTime: 0, endTime: null },
            ],
        },
    ],
};

function renderPlayer() {
    return render(
        <MemoryRouter initialEntries={['/courses/course-1/lectures/lec-1']}>
            <Routes>
                <Route path="/courses/:courseId/lectures/:lectureId" element={<Player />} />
                <Route path="/courses/:courseId" element={<div data-testid="course-overview" />} />
            </Routes>
        </MemoryRouter>
    );
}

describe('Player single completion notification', () => {
    beforeEach(() => {
        useGamificationStore.setState({
            totalXP: 100,
            xpToasts: [],
            badgeToasts: [],
            levelUpData: null,
            isVideoPlaying: false,
        });
        api.get.mockImplementation((url) => {
            if (url === '/courses/course-1') return Promise.resolve({ data: { course: mockCourse } });
            if (url === '/progress/course-1') return Promise.resolve({ data: { progress: { completedLectures: [] } } });
            return Promise.resolve({ data: {} });
        });
        api.post.mockResolvedValue({
            data: { xpAwarded: 80, completionPct: 50 },
        });
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.clearAllMocks();
    });

    it('shows exactly one minimalist notification on video completion without duplicate XP toasts', async () => {
        await act(async () => {
            renderPlayer();
        });

        await act(async () => {
            fireEvent.click(screen.getByTestId('trigger-video-end'));
        });

        const notices = screen.getAllByRole('status');
        expect(notices).toHaveLength(1);

        const notice = notices[0];
        expect(within(notice).getByText(/Mission Complete/i)).toBeInTheDocument();
        expect(within(notice).getByLabelText('+80 XP')).toBeInTheDocument();
        expect(within(notice).getByRole('button', { name: /Next/i })).toBeInTheDocument();

        // No duplicate top banner / bottom card headings
        expect(screen.getAllByText(/Mission Complete/i)).toHaveLength(1);

        // Store updates XP optimistically without triggering duplicate XPToastOverlay items
        expect(useGamificationStore.getState().totalXP).toBe(180);
        expect(useGamificationStore.getState().xpToasts).toHaveLength(0);
    });

    it('shows one notification on mission-completed event and dismisses on click', async () => {
        await act(async () => {
            renderPlayer();
        });

        await act(async () => {
            window.dispatchEvent(
                new CustomEvent('mission-completed', {
                    detail: { xpEarned: 80, lectureId: 'lec-1' },
                })
            );
        });

        const notice = screen.getByRole('status');
        expect(screen.getAllByRole('status')).toHaveLength(1);
        expect(screen.getAllByText(/Mission Complete/i)).toHaveLength(1);
        expect(useGamificationStore.getState().xpToasts).toHaveLength(0);

        const removePromise = waitForElementToBeRemoved(() => screen.queryByRole('status'));
        fireEvent.click(within(notice).getByRole('button', { name: /Dismiss completion notification/i }));
        await removePromise;
    });

    it('auto-dismisses the completion notification after timeout', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

        await act(async () => {
            renderPlayer();
        });

        await act(async () => {
            window.dispatchEvent(
                new CustomEvent('mission-completed', {
                    detail: { xpEarned: 80, lectureId: 'lec-1' },
                })
            );
        });

        expect(screen.getByRole('status')).toBeInTheDocument();

        await act(async () => {
            vi.advanceTimersByTime(5000);
        });
        vi.useRealTimers();

        await waitFor(() => {
            expect(screen.queryByRole('status')).not.toBeInTheDocument();
        });
    });
});
