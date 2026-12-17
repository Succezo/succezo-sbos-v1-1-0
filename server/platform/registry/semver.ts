export interface ParsedSemVer {
  major: number;
  minor: number;
  patch: number;
  prerelease?: string;
}

const SEMVER_REGEX = /^(\d+)\.(\d+)\.(\d+)(?:-([a-zA-Z0-9.-]+))?$/;

export function parseSemVer(version: string): ParsedSemVer {
  const match = String(version || '').trim().match(SEMVER_REGEX);
  if (!match) {
    throw new Error(`Invalid SemVer string: '${version}'`);
  }
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] || undefined,
  };
}

export function compareSemVer(a: string, b: string): -1 | 0 | 1 {
  const pa = parseSemVer(a);
  const pb = parseSemVer(b);
  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1;
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1;
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1;
  if (pa.prerelease && !pb.prerelease) return -1;
  if (!pa.prerelease && pb.prerelease) return 1;
  if (pa.prerelease && pb.prerelease && pa.prerelease !== pb.prerelease) {
    return pa.prerelease > pb.prerelease ? 1 : -1;
  }
  return 0;
}

/**
 * Evaluates SemVer compatibility ranges (`*`, `^x.y.z`, `~x.y.z`, `>=x.y.z`, `<=x.y.z`, `>x.y.z`, `<x.y.z`, exact `x.y.z`).
 * Supports space-separated compound comparators like `>=1.0.0 <2.0.0`.
 */
export function satisfiesSemVer(version: string, range: string): boolean {
  const cleanRange = String(range || '*').trim();
  if (!cleanRange || cleanRange === '*') {
    parseSemVer(version);
    return true;
  }

  const parsed = parseSemVer(version);
  const tokens = cleanRange.split(/\s+/).filter(Boolean);

  for (const token of tokens) {
    if (token === '*') continue;

    if (token.startsWith('^')) {
      const base = parseSemVer(token.slice(1));
      if (compareSemVer(version, token.slice(1)) < 0) return false;
      if (base.major > 0) {
        if (parsed.major !== base.major) return false;
      } else if (base.minor > 0) {
        if (parsed.major !== 0 || parsed.minor !== base.minor) return false;
      } else {
        if (parsed.major !== 0 || parsed.minor !== 0 || parsed.patch !== base.patch) return false;
      }
      continue;
    }

    if (token.startsWith('~')) {
      const base = parseSemVer(token.slice(1));
      if (compareSemVer(version, token.slice(1)) < 0) return false;
      if (parsed.major !== base.major || parsed.minor !== base.minor) return false;
      continue;
    }

    if (token.startsWith('>=')) {
      if (compareSemVer(version, token.slice(2)) < 0) return false;
      continue;
    }

    if (token.startsWith('<=')) {
      if (compareSemVer(version, token.slice(2)) > 0) return false;
      continue;
    }

    if (token.startsWith('>')) {
      if (compareSemVer(version, token.slice(1)) <= 0) return false;
      continue;
    }

    if (token.startsWith('<')) {
      if (compareSemVer(version, token.slice(1)) >= 0) return false;
      continue;
    }

    if (compareSemVer(version, token) !== 0) return false;
  }

  return true;
}

/**
 * Verifies contract backward compatibility between an existing published contract version
 * and a candidate replacement/upgrade contract version (same major version and non-regressing minor/patch).
 */
export function isContractBackwardCompatible(
  currentContractVersion: string,
  candidateContractVersion: string
): boolean {
  const cur = parseSemVer(currentContractVersion);
  const cand = parseSemVer(candidateContractVersion);
  if (cur.major !== cand.major) return false;
  return compareSemVer(candidateContractVersion, currentContractVersion) >= 0;
}
