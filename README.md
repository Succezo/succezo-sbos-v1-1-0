# Succezo Business OS 1.1.0

**A modular business workspace for operations, customer management and finance.**

[Visit Succezo](https://succezo.com/) · [Module catalog](MODULE_CATALOG.md) · [Deployment](DEPLOYMENT_GUIDE.md)

![TypeScript](https://img.shields.io/badge/TypeScript-workspace-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-frontend-087EA4?logo=react&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-24%20%7C%2026-339933?logo=nodedotjs&logoColor=white)

## Overview

SBOS combines a React workspace with a Node.js service gateway. Its module catalog covers CRM, inventory, HR and finance.

## Quick start

Use a supported Node.js version from [package.json](package.json). Install dependencies and prepare local configuration.

~~~bash
npm ci
cp .env.example .env
npm run dev
~~~

Configure Firebase and trusted workspace claims for authenticated use. Review the [release reference](RELEASE_REFERENCE.md) for storage and hosting requirements.

## Build and verify

~~~bash
npm run typecheck
npm run test:security
npm test
npm run build
npm start
~~~

## Deployment notes

The documented server pilot uses a single process with a persistent writable store. Review [known limitations](KNOWN_LIMITATIONS.md) and [security and privacy](SECURITY_AND_PRIVACY.md) before deployment.

Hardware webhook verification requires a tenant-specific credential of at least 32 characters. Webhooks are disabled by default.

## License

No license file is included. Contact the project owner for reuse terms.
