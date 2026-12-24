# Security alerts

Record of GitHub security advisories that affect this repository.

## Open

### GHSA-9j36-46c5-8qff: css-what (Moderate)
<!-- securitybot-id: GHSA-9j36-46c5-8qff|npm|css-what -->
- **Package:** `css-what` (npm)
- **Severity:** Moderate
- **CVE:** CVE-2026-141399
- **Summary:** css-what: Serializing deeply nested selector ASTs exhausts the call stack
- **Affected:** >= 3.0.0, < 8.1.0
- **Fixed in:** 8.1.0
- **Where it appears:** `css-what@6.2.2` in `builds/final/package-lock.json`, a transitive **dev** dependency.
- **Patch:** in `builds/final/package.json` add an npm override `"css-what": "^8.1.0"` (merge into any existing `overrides`), run `npm install` in `builds/final`, and confirm with `npm ls css-what` that it resolves 8.1.0 or later and the build still works (major bump). Then run the tests and build.
- **Status:** Open

### GHSA-2xp8-p559-r942: css-what (Moderate)
<!-- securitybot-id: GHSA-2xp8-p559-r942|npm|css-what -->
- **Package:** `css-what` (npm)
- **Severity:** Moderate
- **CVE:** CVE-2026-141400
- **Summary:** css-what: Deeply nested selectors overflow the parser call stack
- **Affected:** >= 2.0.0, < 8.1.0
- **Fixed in:** 8.1.0
- **Where it appears:** `css-what@6.2.2` in `builds/final/package-lock.json`, a transitive **dev** dependency.
- **Patch:** in `builds/final/package.json` add an npm override `"css-what": "^8.1.0"` (merge into any existing `overrides`), run `npm install` in `builds/final`, and confirm with `npm ls css-what` that it resolves 8.1.0 or later and the build still works (major bump). Then run the tests and build.
- **Status:** Open

### GHSA-4x64-245j-54h4: css-what (Moderate)
<!-- securitybot-id: GHSA-4x64-245j-54h4|npm|css-what -->
- **Package:** `css-what` (npm)
- **Severity:** Moderate
- **CVE:** CVE-2026-141401
- **Summary:** css-what accepts and re-emits raw CSS structural delimiters in selectors (scope-escape / CSS injection in consumers)
- **Affected:** >= 3.0.0, < 8.1.0
- **Fixed in:** 8.1.0
- **Where it appears:** `css-what@6.2.2` in `builds/final/package-lock.json`, a transitive **dev** dependency.
- **Patch:** in `builds/final/package.json` add an npm override `"css-what": "^8.1.0"` (merge into any existing `overrides`), run `npm install` in `builds/final`, and confirm with `npm ls css-what` that it resolves 8.1.0 or later and the build still works (major bump). Then run the tests and build.
- **Status:** Open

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
