import type { MicroserviceModuleManifest } from '../../platform/registry/types';

export const growthReputationManifest: MicroserviceModuleManifest = {
  id: 'growth-reputation',
  name: 'Growth, Reputation, Social & LMS Service',
  version: '2.0.0',
  description:
    'Manages Google Business Profile locations/posts/reviews, AI review sentiment & reply automation, social publishing feeds, marketing campaigns/drips, and LMS learning workspace persistence.',
  domain: 'growth-reputation',
  ownerTeam: 'growth-engineering',
  platformCompatibility: '^2.0.0',
  blueprintModuleIds: ['gbp', 'reviews', 'social', 'education'],
  dependencies: [{ moduleId: 'core-platform', versionRange: '^2.0.0' }],
  permissions: [
    'growth.gbp.manage',
    'growth.reviews.reply',
    'marketing.campaigns.dispatch',
    'social.posts.publish',
    'lms.state.manage',
  ],
  ownedBuckets: [
    'gbpLocations',
    'gbpPosts',
    'gbpReviews',
    'gbpReviewTemplates',
    'gbpReviewRules',
    'gbpReviewCampaigns',
    'socialPosts',
    'lmsState',
    'educationData',
  ],
  contract: {
    apiVersion: 'v1',
    contractVersion: '2.0.0',
    mountPrefixes: ['/growth', '/marketing', '/social', '/lms'],
    publishedEvents: [
      'gbp.review.synced',
      'gbp.review.escalated_support',
      'reviews.reply.approved',
      'education.enrollment.confirmed',
    ],
    consumedEvents: ['surveys.nps.promoter', 'cms.content.published'],
  },
  configSchema: [
    {
      key: 'maxReviewReplyChars',
      type: 'number',
      defaultValue: 4096,
      description: 'Maximum character length enforced on GBP review replies.',
    },
    {
      key: 'enableAutoReplyRules',
      type: 'boolean',
      defaultValue: true,
      description: 'Allow sentiment-driven auto-reply templates for GBP reviews.',
    },
  ],
};
