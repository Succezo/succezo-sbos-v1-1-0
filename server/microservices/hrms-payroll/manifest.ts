import type { MicroserviceModuleManifest } from '../../platform/registry/types';

export const hrmsPayrollManifest: MicroserviceModuleManifest = {
  id: 'hrms-payroll',
  name: 'HRMS, Payroll & Attendance Security Service',
  version: '2.0.0',
  description:
    'Owns employee rosters, statutory payroll calculation, geofenced/biometric attendance verification, hardware terminal webhooks, field visits, supervisor alerts, org hierarchy, holidays, and leave approvals.',
  domain: 'people-hrms',
  ownerTeam: 'people-engineering',
  platformCompatibility: '^2.0.0',
  blueprintModuleIds: ['hr-hcm', 'payroll', 'onboarding'],
  dependencies: [{ moduleId: 'core-platform', versionRange: '^2.0.0' }],
  permissions: ['hrms.employees.manage', 'hrms.payroll.calculate', 'hrms.security.manage'],
  ownedBuckets: [
    'employees',
    'payruns',
    'hrmsSecurityPolicies',
    'biometricCredentials',
    'terminalPunches',
    'fieldVisits',
    'supervisorAlerts',
    'orgHierarchy',
    'leavePolicies',
    'leaveRequests',
    'holidayCalendars',
    'hrHcmData',
    'onboardingData',
  ],
  contract: {
    apiVersion: 'v1',
    contractVersion: '2.0.0',
    mountPrefixes: ['/hrms'],
    publishedEvents: ['hr.employee.hired', 'hrms.supervisor.alert_raised'],
    consumedEvents: [],
  },
  configSchema: [
    {
      key: 'requireGeoFenceVerification',
      type: 'boolean',
      defaultValue: true,
      description: 'Enforce geofence & IP verification on office attendance punches.',
    },
    {
      key: 'defaultStatutoryCountry',
      type: 'string',
      defaultValue: 'IN',
      description: 'Statutory payroll calculation country code.',
    },
  ],
};
