// Build-time SEO for the public pages. This is a client-rendered SPA, so the
// raw HTML Google and link previews read is an empty #root. Each public page
// gets its own HTML file with real head tags and a static copy of its content;
// React replaces that copy on mount. Every other route is served app.html,
// which is noindex.
const SITE = 'https://www.questxp.in';

const ROOT = '<div id="root"></div>';
const OG_IMAGE = `${SITE}/og-image.png`;

const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
        {
            '@type': 'Organization',
            '@id': `${SITE}/#org`,
            name: 'QuestXP',
            alternateName: 'Quest XP',
            url: `${SITE}/`,
            logo: `${SITE}/favicon.png`,
            sameAs: ['https://www.linkedin.com/in/patidar-parth/', 'https://github.com/parthpatidar03'],
        },
        {
            '@type': 'WebSite',
            '@id': `${SITE}/#website`,
            name: 'QuestXP',
            alternateName: 'Quest XP',
            url: `${SITE}/`,
            publisher: { '@id': `${SITE}/#org` },
        },
        {
            '@type': 'SoftwareApplication',
            name: 'QuestXP',
            url: `${SITE}/`,
            applicationCategory: 'EducationalApplication',
            operatingSystem: 'Web',
            description: 'Turns YouTube playlists into structured courses with AI-generated quizzes, notes and study roadmaps.',
            offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
            publisher: { '@id': `${SITE}/#org` },
            creator: { '@type': 'Person', name: 'Parth Patidar', url: 'https://www.linkedin.com/in/patidar-parth/' },
        },
        {
            '@type': 'VideoObject',
            name: 'QuestXP in 20 seconds',
            description: 'A saved YouTube playlist becomes a QuestXP course with chapters, XP and a daily study plan.',
            thumbnailUrl: `${SITE}/videos/questxp-launch-poster.webp`,
            contentUrl: `${SITE}/videos/questxp-launch.mp4`,
            uploadDate: '2026-12-01T00:00:00+05:30',
            duration: 'PT20S',
            publisher: { '@id': `${SITE}/#org` },
        },
    ],
};

const section = (h2, p) => `<section class="max-w-2xl mx-auto mt-12"><h2 class="text-3xl font-display font-bold text-text-primary mb-3">${h2}</h2><p class="text-text-secondary text-lg">${p}</p></section>`;

// Mirrors the copy in src/pages/LandingPage.jsx and src/pages/Auth.jsx.
const PUBLIC_PAGES = [
    {
        path: '/',
        file: 'index.html',
        chunk: '/src/pages/LandingPage.jsx',
        title: 'QuestXP — Turn YouTube Playlists into Gamified Courses',
        description: 'Turn any YouTube playlist into a structured course with AI quizzes, notes and a day-by-day study roadmap. Earn XP, keep streaks and learn with friends. Free.',
        jsonLd,
        body: `<main class="min-h-screen bg-bg px-4 pt-16 pb-16 text-center">
<h1 class="text-4xl sm:text-6xl font-display font-bold text-text-primary leading-[1.08] tracking-tight mb-6">Turn YouTube playlists into courses you can actually finish.</h1>
<p class="text-lg sm:text-xl text-text-secondary font-semibold max-w-[46ch] mx-auto mb-4">YouTube has the content. QuestXP gives it the structure, gamification, and personalization you need to finish.</p>
<p class="text-sm font-semibold text-text-muted"><a href="/login">Sign in</a> · Free — no card, no sign-in to try.</p>
${section('See QuestXP in 20 seconds', 'The playlist you saved and never finished. Paste one link, and it becomes a course with chapters, XP and a daily plan that keeps you going.')}
${section('Multiple playlists, single course', 'The definitive workspace for technical mastery.')}
${section('Master any subject with dynamic roadmaps', 'Visual learning paths that keep you on track. Transform complex topics into structured modules and master anything faster.')}
${section('Your proactive Focus Guardian', 'Our Guardian detects when you drift away and sends a personalized nudge to keep you on mission.')}
${section('Global Hall of Fame', 'Compete with learners worldwide and earn XP for every mission you finish.')}
${section('Deep learning features', 'AI-generated quizzes, timestamped notes, an AI doubt tutor, XP, levels, streaks and private friend squads.')}
${section('Paste a playlist. Get your first quest.', 'Free while the content is free. The structure is the product.')}
</main>`,
    },
    {
        path: '/login',
        file: 'login.html',
        chunk: '/src/pages/Auth.jsx',
        title: 'Sign in — QuestXP',
        description: 'Sign in to QuestXP to pick up your courses, streaks and study roadmap. Email or Google sign-in.',
        body: `<main class="min-h-screen bg-bg px-4 pt-24 text-center">
<h1 class="text-3xl font-display font-bold text-text-primary mb-3">Sign in to your account</h1>
<p class="text-text-secondary">Continue your QuestXP courses with email or Google. New here? <a href="/">See what QuestXP does</a>.</p>
</main>`,
    },
];

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function headTags(page) {
    const url = `${SITE}${page.path}`;
    const tags = [
        `<meta name="description" content="${esc(page.description)}" />`,
        '<meta name="robots" content="index, follow, max-image-preview:large" />',
        `<link rel="canonical" href="${url}" />`,
        '<meta property="og:type" content="website" />',
        '<meta property="og:site_name" content="QuestXP" />',
        '<meta property="og:locale" content="en_IN" />',
        `<meta property="og:url" content="${url}" />`,
        `<meta property="og:title" content="${esc(page.title)}" />`,
        `<meta property="og:description" content="${esc(page.description)}" />`,
        `<meta property="og:image" content="${OG_IMAGE}" />`,
        '<meta property="og:image:width" content="1200" />',
        '<meta property="og:image:height" content="630" />',
        '<meta property="og:image:alt" content="QuestXP: turn YouTube playlists into courses you can actually finish" />',
        '<meta name="twitter:card" content="summary_large_image" />',
        `<meta name="twitter:title" content="${esc(page.title)}" />`,
        `<meta name="twitter:description" content="${esc(page.description)}" />`,
        `<meta name="twitter:image" content="${OG_IMAGE}" />`,
    ];
    if (page.jsonLd) {
        tags.push(`<script type="application/ld+json">${JSON.stringify(page.jsonLd).replace(/</g, '\\u003c')}</script>`);
    }
    return tags.join('\n    ');
}

// The page's own lazy chunk (and the chunks it imports) start downloading with the HTML, so the
// static copy hands over to the real page without a long loading spinner in between.
function preloads(shell, bundle, page) {
    const chunk = Object.values(bundle).find((c) => c.type === 'chunk' && c.facadeModuleId?.replace(/\\/g, '/').endsWith(page.chunk));
    if (!chunk) return '';
    return [chunk.fileName, ...chunk.imports]
        .filter((f) => !shell.includes(f))
        .map((f) => `\n    <link rel="modulepreload" crossorigin href="/${f}" />`)
        .join('');
}

function renderPage(shell, page, preload) {
    return shell
        .replace(/<title>[^<]*<\/title>/, `<title>${esc(page.title)}</title>\n    ${headTags(page)}${preload}`)
        .replace(ROOT, `<div id="root">${page.body}</div>`);
}

function renderAppShell(shell) {
    return shell.replace('</title>', '</title>\n    <meta name="robots" content="noindex" />');
}

export default function seoPrerender() {
    return {
        name: 'questxp-seo-prerender',
        apply: 'build',
        enforce: 'post',
        generateBundle(_, bundle) {
            const index = bundle['index.html'];
            const shell = index?.source;
            if (typeof shell !== 'string' || !shell.includes(ROOT) || !shell.includes('</title>')) {
                this.error('seo-prerender: built index.html is missing <title> or the empty #root');
            }
            this.emitFile({ type: 'asset', fileName: 'app.html', source: renderAppShell(shell) });
            for (const page of PUBLIC_PAGES) {
                const html = renderPage(shell, page, preloads(shell, bundle, page));
                if (page.file === 'index.html') index.source = html;
                else this.emitFile({ type: 'asset', fileName: page.file, source: html });
            }
        },
    };
}
