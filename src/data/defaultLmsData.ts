import {
  LmsBadge,
  LmsCourse,
  LmsLeaderboardEntry,
  LmsLearningPath,
  LmsPlanTier,
} from '../types';

export const LMS_PLAN_TIERS: {
  id: LmsPlanTier;
  name: string;
  monthlyPriceINR: number;
  tagline: string;
  features: string[];
}[] = [
  {
    id: 'free',
    name: 'Free Foundation',
    monthlyPriceINR: 0,
    tagline: 'Core onboarding & foundational video/document lessons',
    features: [
      'Personalized adaptive learning path',
      'Foundation video modules & Drive briefs',
      'Watch-time verification & streak tracking',
      'Basic achievement badges & cohort leaderboard',
    ],
  },
  {
    id: 'basic',
    name: 'Basic Practitioner',
    monthlyPriceINR: 1999,
    tagline: 'Structured workflows, Google Slides decks & PDF handbooks',
    features: [
      'Everything in Free Foundation',
      'Unlisted YouTube module playlists & Drive Slides/PDF embeds',
      'Skill mastery analytics & cohort percentile tracking',
      'Quiz assessments & practitioner badges',
    ],
  },
  {
    id: 'pro',
    name: 'Pro Sovereign Fellow',
    monthlyPriceINR: 4999,
    tagline: 'Full platform mastery, Pro vault blueprints & gamified awards',
    features: [
      'Unrestricted access to all Pro courses & private playlists',
      'Executive architecture Drive Slide decks, Docs & PDF monographs',
      'Priority leaderboard status & Pro-tier exclusive badges',
      '100% analytics telemetry & executive certification readiness',
    ],
  },
];

export const LMS_GOAL_OPTIONS: string[] = [
  'Launch & Scale Revenue Operations',
  'Master Finance, GST & Ledger Automation',
  'Automate Omnichannel Growth & Analytics',
  'Architect Secure Cloud & RBAC Systems',
  'Lead Executive Creative & Client Experience',
];

export const LMS_LEARNING_PATHS: LmsLearningPath[] = [
  {
    id: 'path-founder-os',
    title: 'Solo Founder & Executive Operations Track',
    description:
      'Tailored progression covering entity setup, double-entry finance, client lifecycle automation, and omnichannel growth engines.',
    targetRole: 'Founder',
    skillLevel: 'Beginner',
    goalTag: 'Launch & Scale Revenue Operations',
    courseIds: ['crs-foundation-ops', 'crs-finance-ledger', 'crs-growth-omnichannel'],
  },
  {
    id: 'path-operator-scale',
    title: 'Revenue Operations & Fulfillment Mastery',
    description:
      'Structured workflow training on CRM pipeline governance, GST invoicing, SLA tracking, and automated client communications.',
    targetRole: 'Operator',
    skillLevel: 'Intermediate',
    goalTag: 'Master Finance, GST & Ledger Automation',
    courseIds: ['crs-foundation-ops', 'crs-finance-ledger', 'crs-growth-omnichannel'],
  },
  {
    id: 'path-engineer-security',
    title: 'Zero-Trust Cloud & Full-Stack Architecture Track',
    description:
      'Deep technical path spanning Firestore security rules, server-authoritative APIs, OAuth token handling, and telemetry.',
    targetRole: 'Engineer',
    skillLevel: 'Advanced',
    goalTag: 'Architect Secure Cloud & RBAC Systems',
    courseIds: ['crs-security-rbac', 'crs-foundation-ops', 'crs-growth-omnichannel'],
  },
  {
    id: 'path-creative-experience',
    title: 'Brand Sanctuary & Interactive Media Track',
    description:
      'Craft high-trust digital flagship experiences, QR print collateral systems, and curated client portals.',
    targetRole: 'Creative Director',
    skillLevel: 'Intermediate',
    goalTag: 'Lead Executive Creative & Client Experience',
    courseIds: ['crs-foundation-ops', 'crs-growth-omnichannel', 'crs-security-rbac'],
  },
  {
    id: 'path-analyst-telemetry',
    title: 'Cohort Scoring, Attribution & Financial BI Track',
    description:
      'Analyze double-entry statements, social engagement velocity, watch-time telemetry, and conversion drivers.',
    targetRole: 'Analyst',
    skillLevel: 'Intermediate',
    goalTag: 'Automate Omnichannel Growth & Analytics',
    courseIds: ['crs-finance-ledger', 'crs-growth-omnichannel', 'crs-security-rbac'],
  },
];

export const LMS_COURSES: LmsCourse[] = [
  {
    id: 'crs-foundation-ops',
    title: 'Business OS Foundations & Adaptive Workflows',
    subtitle:
      'Establish deterministic entity setup, automated client onboarding, and verified digital delivery pipelines.',
    category: 'Operations',
    skillLevel: 'Beginner',
    targetRoles: ['Founder', 'Operator', 'Creative Director'],
    requiredPlan: 'free',
    oneTimePriceINR: 0,
    estimatedHours: 4.5,
    badgeRewardId: 'badge-pathfinder',
    modules: [
      {
        id: 'mod-ops-1',
        courseId: 'crs-foundation-ops',
        title: 'Module 01 · System Architecture & Core Controls',
        description:
          'Foundational briefings delivered via protected video player and in-app Google Drive slides.',
        order: 1,
        requiredPlan: 'free',
        youtubePlaylistId: 'PL-SEST-OPS-FOUNDATIONS',
        youtubePlaylistTitle: 'Unlisted · Business OS Foundations',
        driveFolderTag: 'LMS/Foundations',
        lessons: [
          {
            id: 'les-ops-1',
            moduleId: 'mod-ops-1',
            title: '01. Workspace Topology & Role Scoping',
            summary:
              'Understand fail-closed session derivation, tenant isolation, and clean separation between public storefront and internal operations.',
            order: 1,
            mediaType: 'video',
            requiredPlan: 'free',
            durationMinutes: 6,
            xpReward: 120,
            skillTag: 'Architecture',
            youtubeVideoId: 'aqz-KE-bpKQ',
            youtubePlaylistId: 'PL-SEST-OPS-FOUNDATIONS',
            quiz: {
              id: 'quiz-ops-1',
              passingScore: 70,
              questions: [
                {
                  id: 'q1',
                  prompt: 'How should administrative privileges be derived in a zero-trust workspace?',
                  options: [
                    'From a mutable localStorage boolean flag',
                    'From verified authentication state paired with server/Firestore role documents',
                    'From URL query parameters',
                  ],
                  correctIndex: 1,
                  explanation:
                    'Fail-closed RBAC always derives elevated access from verified Auth tokens and authoritative role storage.',
                },
                {
                  id: 'q2',
                  prompt: 'Why does the LMS player capture pause and seek telemetry?',
                  options: [
                    'To verify genuine watch duration before unlocking sequential modules',
                    'To inflate video view counts publicly',
                    'To share playback timestamps externally',
                  ],
                  correctIndex: 0,
                  explanation:
                    'Continuous watch-time validation prevents skipping straight to the end without engaging with the material.',
                },
              ],
            },
          },
          {
            id: 'les-ops-2',
            moduleId: 'mod-ops-1',
            title: '02. Operating Playbook Deck (Slides)',
            summary:
              'Interactive slide briefing detailing client intake SLAs, clean production mode vs sandbox data, and weekly review cadences.',
            order: 2,
            mediaType: 'drive_slides',
            requiredPlan: 'free',
            durationMinutes: 5,
            xpReward: 90,
            skillTag: 'Operations',
            driveFileName: '02_Operating_Playbook_Slides.gslides',
            driveMimeType: 'application/vnd.google-apps.presentation',
            slidesContent: [
              {
                title: 'Slide 1 · Zero-Friction Intake Architecture',
                bullets: [
                  'Capture role, baseline skill, and primary goals on day zero.',
                  'Route learners automatically into sequence-locked tracks.',
                  'Track engagement telemetry before issuing completion credentials.',
                ],
                speakerNote:
                  'Map every Drive Slides presentation to its module order so learners advance linearly without context switching.',
              },
              {
                title: 'Slide 2 · Clean Production Hygiene',
                bullets: [
                  'Separate demo sandboxes from verified production records.',
                  'Audit outbox queues when connectivity fluctuates.',
                  'Maintain clear audit trails across every invoice and order.',
                ],
                speakerNote:
                  'Review tenant data mode before onboarding external cohorts.',
              },
              {
                title: 'Slide 3 · Automated Assessment Gates',
                bullets: [
                  'Minimum 80% verified watch-time unlocks lesson assessments.',
                  '70% passing threshold unlocks the next sequential lesson.',
                  'XP rewards and badges update cohort leaderboards automatically.',
                ],
                speakerNote:
                  'Instructors can bind new Google Drive slide decks inside Content Mapper.',
              },
            ],
          },
        ],
      },
      {
        id: 'mod-ops-2',
        courseId: 'crs-foundation-ops',
        title: 'Module 02 · Client Portal & Offline Sync (Basic Plan)',
        description:
          'Deep-dive into durable offline mutations, loyalty mechanics, and structured client SOP documentation.',
        order: 2,
        requiredPlan: 'basic',
        youtubePlaylistId: 'PL-SEST-OPS-PRACTITIONER',
        youtubePlaylistTitle: 'Private · Practitioner Fulfillment Flows',
        driveFolderTag: 'LMS/Practitioner',
        lessons: [
          {
            id: 'les-ops-3',
            moduleId: 'mod-ops-2',
            title: '03. Offline Outbox & Conflict-Free Replays',
            summary:
              'Video walkthrough of IndexedDB mutation queueing, idempotency keys, and instant reconnection sync.',
            order: 1,
            mediaType: 'video',
            requiredPlan: 'basic',
            durationMinutes: 8,
            xpReward: 150,
            skillTag: 'Architecture',
            youtubeVideoId: 'M7lc1UVf-VE',
            youtubePlaylistId: 'PL-SEST-OPS-PRACTITIONER',
            quiz: {
              id: 'quiz-ops-3',
              passingScore: 70,
              questions: [
                {
                  id: 'q1',
                  prompt: 'What prevents duplicate writes when replaying queued offline mutations?',
                  options: [
                    'Random delay timers',
                    'Deterministic idempotency keys tied to document IDs',
                    'Disabling browser cache',
                  ],
                  correctIndex: 1,
                  explanation:
                    'Idempotent upserts ensure network retries never duplicate invoices or learning progress records.',
                },
              ],
            },
          },
          {
            id: 'les-ops-4',
            moduleId: 'mod-ops-2',
            title: '04. Standard Fulfillment SOP Monograph (PDF)',
            summary:
              'In-viewer PDF specification covering GST invoicing rules, client custody handovers, and SLA escalation paths.',
            order: 2,
            mediaType: 'drive_pdf',
            requiredPlan: 'basic',
            durationMinutes: 6,
            xpReward: 110,
            skillTag: 'Governance',
            driveFileName: '04_Fulfillment_SOP_Monograph.pdf',
            driveMimeType: 'application/pdf',
            pdfSummary: {
              pages: 14,
              outline: [
                'Section 1: Verification & Settlement Reconciliation',
                'Section 2: Server-Side Order Total Computation',
                'Section 3: Diplomatic & Domestic Courier Tracking',
                'Section 4: Audit Log Retention & Compliance',
              ],
              keyTakeaways: [
                'Never trust client-computed order totals; validate line items server-side.',
                'Attach tracking seal codes strictly after settlement confirmation.',
                'Archive signed compliance checklists at quarter close.',
              ],
            },
          },
        ],
      },
    ],
  },
  {
    id: 'crs-finance-ledger',
    title: 'Double-Entry Finance, GST & Treasury Automation',
    subtitle:
      'Master balanced journal entries, automated bank reconciliation, retainer invoicing, and statutory compliance.',
    category: 'Finance & Ops',
    skillLevel: 'Intermediate',
    targetRoles: ['Founder', 'Operator', 'Analyst'],
    requiredPlan: 'basic',
    oneTimePriceINR: 3499,
    estimatedHours: 6.0,
    badgeRewardId: 'badge-ledger-master',
    modules: [
      {
        id: 'mod-fin-1',
        courseId: 'crs-finance-ledger',
        title: 'Module 01 · Balanced Accounting & Reversal Ledgers',
        description:
          'Hands-on instruction in immutable journal postings, Assets = Liabilities + Equity verification, and CSV bank imports.',
        order: 1,
        requiredPlan: 'basic',
        youtubePlaylistId: 'PL-SEST-FINANCE-CORE',
        youtubePlaylistTitle: 'Unlisted · Ledger & GST Automation',
        lessons: [
          {
            id: 'les-fin-1',
            moduleId: 'mod-fin-1',
            title: '01. Double-Entry Validation Engine',
            summary:
              'Learn why every invoice, expense, and retainer settlement must balance debits and credits to the paisa.',
            order: 1,
            mediaType: 'video',
            requiredPlan: 'basic',
            durationMinutes: 7,
            xpReward: 160,
            skillTag: 'Finance & Ops',
            youtubeVideoId: 'ysz5S6PUM-U',
            youtubePlaylistId: 'PL-SEST-FINANCE-CORE',
            quiz: {
              id: 'quiz-fin-1',
              passingScore: 75,
              questions: [
                {
                  id: 'q1',
                  prompt: 'How are posted financial journal mistakes corrected in an audit-safe ledger?',
                  options: [
                    'Hard-deleting the database document',
                    'Posting an offsetting reversal journal entry referencing the original ID',
                    'Overwriting the amount column silently',
                  ],
                  correctIndex: 1,
                  explanation:
                    'Reversal entries preserve an immutable audit trail while cleanly zeroing out erroneous balances.',
                },
                {
                  id: 'q2',
                  prompt: 'Which fundamental identity must the balance sheet always satisfy?',
                  options: [
                    'Assets = Revenue - Expenses',
                    'Assets = Liabilities + Equity',
                    'Debits = Net Profit',
                  ],
                  correctIndex: 1,
                  explanation:
                    'Every balanced journal keeps total Assets equal to Liabilities plus Owner Equity.',
                },
              ],
            },
          },
          {
            id: 'les-fin-2',
            moduleId: 'mod-fin-1',
            title: '02. GST Compliance & TDS Mapping Guide (Docs)',
            summary:
              'Structured Google Docs manual detailing CGST/SGST vs IGST determination, HSN codes, and filing calendars.',
            order: 2,
            mediaType: 'drive_doc',
            requiredPlan: 'basic',
            durationMinutes: 5,
            xpReward: 100,
            skillTag: 'Finance & Ops',
            driveFileName: '02_GST_TDS_Compliance_Guide.gdoc',
            driveMimeType: 'application/vnd.google-apps.document',
            docSections: [
              {
                heading: '1. Intra-State vs Inter-State Supply Tax Split',
                body: 'When supplier state matches place of supply, split GST equally into CGST and SGST. Cross-state mandates apply unified IGST automatically on tax invoices.',
              },
              {
                heading: '2. Monthly & Quarterly Statutory Deadlines',
                body: 'Track GSTR-1 (11th), GSTR-3B (20th), and quarterly TDS challan remittances directly inside the compliance calendar to prevent late penalties.',
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'crs-growth-omnichannel',
    title: 'Omnichannel Growth, GBP & AI Sentiment Engines',
    subtitle:
      'Configure Google Business Profile review triage, multi-platform content scheduling, and AI-assisted response workflows.',
    category: 'Growth & Media',
    skillLevel: 'Intermediate',
    targetRoles: ['Founder', 'Creative Director', 'Analyst', 'Operator'],
    requiredPlan: 'basic',
    oneTimePriceINR: 2999,
    estimatedHours: 5.0,
    badgeRewardId: 'badge-growth-catalyst',
    modules: [
      {
        id: 'mod-gro-1',
        courseId: 'crs-growth-omnichannel',
        title: 'Module 01 · Social Suite & Review Triage',
        description:
          'Deploy scheduled omnichannel campaigns and real-time review sentiment scoring.',
        order: 1,
        requiredPlan: 'basic',
        youtubePlaylistId: 'PL-SEST-GROWTH-SUITE',
        youtubePlaylistTitle: 'Unlisted · Omnichannel Growth Lab',
        lessons: [
          {
            id: 'les-gro-1',
            moduleId: 'mod-gro-1',
            title: '01. Keyword Automation & Review Sentiment Workflows',
            summary:
              'Configure automated DM triggers and Gemini-backed apology/escalation recommendations.',
            order: 1,
            mediaType: 'drive_slides',
            requiredPlan: 'basic',
            durationMinutes: 5,
            xpReward: 130,
            skillTag: 'Growth & Media',
            driveFileName: '01_Omnichannel_Sentiment_Deck.gslides',
            driveMimeType: 'application/vnd.google-apps.presentation',
            slidesContent: [
              {
                title: 'Slide 1 · Triage Velocity Framework',
                bullets: [
                  'Classify inbound reviews into Positive, Neutral, and Negative immediately.',
                  'Route negative sentiment to management escalation queues.',
                  'Maintain brand voice consistency across Facebook, Instagram, LinkedIn, X, and YouTube.',
                ],
                speakerNote:
                  'Combine automated rule matching with human sign-off for sensitive patron responses.',
              },
              {
                title: 'Slide 2 · Cross-Channel Engagement Tracking',
                bullets: [
                  'Benchmark CTR and conversion lift week-over-week.',
                  'Reschedule pending posts dynamically across active campaigns.',
                ],
                speakerNote:
                  'Monitor OAuth token expiry notices in Growth Studio widgets.',
              },
            ],
            quiz: {
              id: 'quiz-gro-1',
              passingScore: 70,
              questions: [
                {
                  id: 'q1',
                  prompt: 'When an inbound customer review scores Negative, what action should trigger first?',
                  options: [
                    'Auto-delete the review',
                    'Generate a polite apology draft and flag for management escalation',
                    'Mute all social channels',
                  ],
                  correctIndex: 1,
                  explanation:
                    'Rapid, empathetic acknowledgment paired with manager escalation preserves client trust.',
                },
              ],
            },
          },
        ],
      },
    ],
  },
  {
    id: 'crs-security-rbac',
    title: 'Zero-Trust RBAC, OAuth Scopes & Vault Encryption (Pro)',
    subtitle:
      'Pro-tier masterclass on AES-256-GCM integration secrets, Firestore attribute rules, and protected content pipelines.',
    category: 'Security & Governance',
    skillLevel: 'Advanced',
    targetRoles: ['Engineer', 'Founder', 'Analyst'],
    requiredPlan: 'pro',
    oneTimePriceINR: 7999,
    estimatedHours: 7.5,
    badgeRewardId: 'badge-sovereign-architect',
    modules: [
      {
        id: 'mod-sec-1',
        courseId: 'crs-security-rbac',
        title: 'Module 01 · Cryptographic Vault & Granular Access Control',
        description:
          'Pro-exclusive engineering briefings with private YouTube sessions and Drive blueprint PDFs.',
        order: 1,
        requiredPlan: 'pro',
        youtubePlaylistId: 'PL-SEST-PRO-SECURITY',
        youtubePlaylistTitle: 'Private · Zero-Trust Security Architecture',
        lessons: [
          {
            id: 'les-sec-1',
            moduleId: 'mod-sec-1',
            title: '01. Firestore Rules & Fail-Closed Server Gates',
            summary:
              'Design airtight tenant-scoped Firestore security rules and Express RBAC middleware.',
            order: 1,
            mediaType: 'video',
            requiredPlan: 'pro',
            durationMinutes: 9,
            xpReward: 220,
            skillTag: 'Security & Governance',
            youtubeVideoId: 'jNQXAC9IVRw',
            youtubePlaylistId: 'PL-SEST-PRO-SECURITY',
            quiz: {
              id: 'quiz-sec-1',
              passingScore: 80,
              questions: [
                {
                  id: 'q1',
                  prompt: 'Where should Google Workspace OAuth access tokens be cached in a React SPA?',
                  options: [
                    'In localStorage so any script can read them',
                    'Strictly in memory and cleared automatically on auth sign-out',
                    'Embedded in public HTML meta tags',
                  ],
                  correctIndex: 1,
                  explanation:
                    'In-memory caching cleared on sign-out prevents persistent XSS token theft.',
                },
                {
                  id: 'q2',
                  prompt: 'What happens if an unauthenticated request calls /api/accounting/validate-journal?',
                  options: [
                    'It executes in sandbox mode',
                    'The centralized RBAC middleware rejects it with HTTP 401',
                    'It returns empty JSON with 200 OK',
                  ],
                  correctIndex: 1,
                  explanation:
                    'Every protected backend route enforces verified Firebase JWT + staff role claims before executing.',
                },
              ],
            },
          },
          {
            id: 'les-sec-2',
            moduleId: 'mod-sec-1',
            title: '02. Pro Sovereign Security Architecture Blueprint (PDF)',
            summary:
              'Comprehensive technical specification covering AES-256-GCM integration vaults and OAuth PKCE state verification.',
            order: 2,
            mediaType: 'drive_pdf',
            requiredPlan: 'pro',
            durationMinutes: 8,
            xpReward: 180,
            skillTag: 'Security & Governance',
            driveFileName: '02_Pro_Security_Blueprint.pdf',
            driveMimeType: 'application/pdf',
            pdfSummary: {
              pages: 22,
              outline: [
                'Chapter 1: AES-256-GCM Authenticated Encryption for Connector Credentials',
                'Chapter 2: Single-Use PKCE Nonces & State Expiration',
                'Chapter 3: Firestore RBAC Helper Decomposition',
                'Chapter 4: Media Protection & Watch-Time Anti-Bypass Telemetry',
              ],
              keyTakeaways: [
                'Never report unconfigured third-party connectors as healthy or verified.',
                'Use timing-safe HMAC/JWT verification with public key caching.',
                'Enforce least-privilege Workspace scopes before API execution.',
              ],
            },
          },
        ],
      },
    ],
  },
];

export const LMS_BADGES: LmsBadge[] = [
  {
    id: 'badge-first-watch',
    title: 'Verified Viewer',
    description: 'Complete your first video lesson with >=80% continuous verified watch time.',
    xpBonus: 100,
    criteria: '1+ Verified Video Lesson',
  },
  {
    id: 'badge-drive-scholar',
    title: 'Drive Monograph Scholar',
    description: 'Study 2+ mapped Google Drive Slides, Docs, or PDFs inside the course viewer.',
    xpBonus: 120,
    criteria: '2+ Drive Materials Studied',
  },
  {
    id: 'badge-quiz-ace',
    title: 'Assessment Precisionist',
    description: 'Achieve 90%+ average score across completed lesson assessments.',
    xpBonus: 180,
    criteria: '90%+ Avg Quiz Score',
  },
  {
    id: 'badge-pathfinder',
    title: 'Foundation Pathfinder',
    description: 'Complete all lessons inside Business OS Foundations & Adaptive Workflows.',
    xpBonus: 250,
    criteria: 'Complete Foundations Course',
  },
  {
    id: 'badge-streak-7',
    title: '7-Day Velocity Streak',
    description: 'Maintain an active daily learning streak for 7 consecutive days.',
    xpBonus: 200,
    criteria: '7-Day Learning Streak',
  },
  {
    id: 'badge-sovereign-architect',
    title: 'Pro Sovereign Fellow',
    description: 'Exclusive Pro-tier credential awarded upon completing Zero-Trust Security Architecture.',
    xpBonus: 400,
    requiredPlan: 'pro',
    criteria: 'Pro Plan + Security Course',
  },
];

export const LMS_SEED_LEADERBOARD: LmsLeaderboardEntry[] = [
  {
    id: 'lb-1',
    name: 'Ananya Deshmukh',
    role: 'Founder',
    cohort: '2026-Q4 Founders',
    plan: 'pro',
    xp: 2840,
    level: 5,
    streakDays: 14,
    avgQuizScore: 96,
    learningHours: 16.4,
  },
  {
    id: 'lb-2',
    name: 'Vikramaditya Rao',
    role: 'Engineer',
    cohort: '2026-Q4 Engineers',
    plan: 'pro',
    xp: 2410,
    level: 4,
    streakDays: 11,
    avgQuizScore: 94,
    learningHours: 14.2,
  },
  {
    id: 'lb-3',
    name: 'Clara Vance-Sterling',
    role: 'Creative Director',
    cohort: '2026-Q4 Creative',
    plan: 'basic',
    xp: 1690,
    level: 3,
    streakDays: 9,
    avgQuizScore: 89,
    learningHours: 10.5,
  },
  {
    id: 'lb-4',
    name: 'Rohan Malhotra',
    role: 'Operator',
    cohort: '2026-Q4 Operators',
    plan: 'basic',
    xp: 1220,
    level: 3,
    streakDays: 6,
    avgQuizScore: 85,
    learningHours: 8.1,
  },
  {
    id: 'lb-5',
    name: 'Meera Krishnan',
    role: 'Analyst',
    cohort: '2026-Q4 Analysts',
    plan: 'free',
    xp: 640,
    level: 2,
    streakDays: 4,
    avgQuizScore: 82,
    learningHours: 4.3,
  },
];
