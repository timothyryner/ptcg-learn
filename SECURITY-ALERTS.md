# Security alerts

Record of GitHub security advisories that affect this repository.

## Resolved

### GHSA-42h4-gpjh-8xhf (CVE-2026-145165)

- **Package:** `domutils` (npm)
- **Severity:** High
- **Summary:** Many nodes from deeply nested or wide documents cause excessive CPU use in `removeSubsets()`.
- **Affected:** `>= 1.3.0, <= 4.0.2`
- **Fixed in:** `4.1.0`
- **Where it appeared:** `domutils@3.2.2` in `builds/final/package-lock.json`, a transitive **dev** dependency via `@preact/preset-vite` → `vite-prerender-plugin` → `node-html-parser` → `css-select`.
- **Resolution:** npm override `"domutils": "^4.1.0"` in `builds/final/package.json`. Lockfile now resolves `domutils@4.1.2`.
- **Status:** Resolved
- **Issue:** [#18](https://github.com/timothyryner/ptcg-learn/issues/18)

### GHSA-67qx-9g9r-35qr (CVE-2026-145164)

- **Package:** `domutils` (npm)
- **Severity:** High
- **Summary:** Nested feed items multiply media objects in `getFeed()`.
- **Affected:** `>= 2.8.0, <= 4.0.2`
- **Fixed in:** `4.1.0`
- **Where it appeared:** same `domutils@3.2.2` install as GHSA-42h4-gpjh-8xhf.
- **Resolution:** same override; lockfile now resolves `domutils@4.1.2`.
- **Status:** Resolved
- **Issue:** [#18](https://github.com/timothyryner/ptcg-learn/issues/18)
