# Changelog

All notable changes to SketchGit are documented in this file.

This changelog is maintained automatically by [Release Please](https://github.com/googleapis/release-please).
Once this release automation is active, every `feat:`, `fix:`, `perf:`, and `refactor:` commit merged to `main` will
automatically appear here when the next Release Please PR is merged.

## [0.12.0](https://github.com/steffenkoenig/sketchgit/compare/sketchgit-next-v0.11.2...sketchgit-next-v0.12.0) (2026-12-27)


### Features

* [milestone 2.0] Implement Two-Factor Authentication via Email ([#457](https://github.com/steffenkoenig/sketchgit/issues/457)) ([4535c61](https://github.com/steffenkoenig/sketchgit/commit/4535c61245a7eee443a6ed30a8029f41948e899c))
* **branches:** delete branches ([#482](https://github.com/steffenkoenig/sketchgit/issues/482)) ([b92e48a](https://github.com/steffenkoenig/sketchgit/commit/b92e48a29097ac5e7e2b312b3aafd15e738bb60c))
* **canvas:** bring back unsaved changes ([#491](https://github.com/steffenkoenig/sketchgit/issues/491)) ([05032f0](https://github.com/steffenkoenig/sketchgit/commit/05032f02b9a989c60f0caa47d332e7f21735fd55))
* **canvas:** choose the background, and start light in the light theme ([#474](https://github.com/steffenkoenig/sketchgit/issues/474)) ([40c9eed](https://github.com/steffenkoenig/sketchgit/commit/40c9eed5df4004fd2cb99bb1a63c5f8652daf4cc))
* **canvas:** copy, cut, paste and duplicate objects ([#478](https://github.com/steffenkoenig/sketchgit/issues/478)) ([10ea891](https://github.com/steffenkoenig/sketchgit/commit/10ea8910ac64a30f2458496a90cf9c493487bdde))
* **canvas:** insert pictures ([#479](https://github.com/steffenkoenig/sketchgit/issues/479)) ([4b14e72](https://github.com/steffenkoenig/sketchgit/commit/4b14e72eb8c55ddff2d84ae2e938ed03a3a7295a))
* **canvas:** save a drawing as a file and insert it again ([#484](https://github.com/steffenkoenig/sketchgit/issues/484)) ([e628b87](https://github.com/steffenkoenig/sketchgit/commit/e628b87405bf8bf548cf105757d046ceda46737c))
* **canvas:** show the whole drawing with one key or click ([#480](https://github.com/steffenkoenig/sketchgit/issues/480)) ([bab549e](https://github.com/steffenkoenig/sketchgit/commit/bab549ec34442f69c282902e12e3a9583db552f9))
* **comments:** comment on a place in the drawing ([#483](https://github.com/steffenkoenig/sketchgit/issues/483)) ([ed14683](https://github.com/steffenkoenig/sketchgit/commit/ed146831da90e4fcc22e05e295ab6de7cb0aa3b2))
* **rooms:** let owners make a room private ([#488](https://github.com/steffenkoenig/sketchgit/issues/488)) ([7b39bdd](https://github.com/steffenkoenig/sketchgit/commit/7b39bdd70ab0855843c3426ff17c13a87c5d6856))
* **rooms:** show a room's activity ([#489](https://github.com/steffenkoenig/sketchgit/issues/489)) ([178f81b](https://github.com/steffenkoenig/sketchgit/commit/178f81be816efd369ed2931e41d3ded51121b080))
* **rooms:** start a new drawing ([#493](https://github.com/steffenkoenig/sketchgit/issues/493)) ([d219e9c](https://github.com/steffenkoenig/sketchgit/commit/d219e9c4af4d7c9b40f3f380fe8e12562877b160))
* **timeline:** show what a commit changed ([#481](https://github.com/steffenkoenig/sketchgit/issues/481)) ([331eae9](https://github.com/steffenkoenig/sketchgit/commit/331eae9a1646f7af43f7d81b3f89140f4c6f9eb4))


### Bug Fixes

* **auth:** make e-mail 2FA work and close its bypasses ([#466](https://github.com/steffenkoenig/sketchgit/issues/466)) ([c86d99a](https://github.com/steffenkoenig/sketchgit/commit/c86d99ac721a08b3231ee3b75dc847888964f302))
* **canvas:** keep strokes visible after drawing an arrow ([#472](https://github.com/steffenkoenig/sketchgit/issues/472)) ([8dd75ff](https://github.com/steffenkoenig/sketchgit/commit/8dd75ffafc0483d9442358e5a930174c0d35139c))
* **canvas:** translate picture messages and tool labels, test inserting in a shared room ([#485](https://github.com/steffenkoenig/sketchgit/issues/485)) ([fdf9b6d](https://github.com/steffenkoenig/sketchgit/commit/fdf9b6d5b61da29ce8d2e2e14c0c84b66b95dea2))
* **collab:** keep commits made at the same time, and store rollbacks ([#476](https://github.com/steffenkoenig/sketchgit/issues/476)) ([95dbaa0](https://github.com/steffenkoenig/sketchgit/commit/95dbaa02f1953f61402ca177cad8c299109ce693))
* **collab:** save and share commits without a live connection ([#475](https://github.com/steffenkoenig/sketchgit/issues/475)) ([794383e](https://github.com/steffenkoenig/sketchgit/commit/794383e460cba3180d2e8edba71fe05243998896))
* **deps:** update dependencies and fix reachable security advisories ([#467](https://github.com/steffenkoenig/sketchgit/issues/467)) ([b5be6ad](https://github.com/steffenkoenig/sketchgit/commit/b5be6add9b09cbb1de51bdfd77401fd8f49ddfe2))
* **docker:** include the pinned Prisma CLI in the image ([#470](https://github.com/steffenkoenig/sketchgit/issues/470)) ([3e07d4f](https://github.com/steffenkoenig/sketchgit/commit/3e07d4f9185e7779f04fb514dde75fd3aaa3d64b))
* **export:** restrict image sources and bound rendering ([#468](https://github.com/steffenkoenig/sketchgit/issues/468)) ([98d495c](https://github.com/steffenkoenig/sketchgit/commit/98d495cb818e4ee6c58064e3ed697c7097c46a1a))
* **export:** show the labels of Mermaid diagrams, run the browser tests in CI ([#477](https://github.com/steffenkoenig/sketchgit/issues/477)) ([29e2f08](https://github.com/steffenkoenig/sketchgit/commit/29e2f087d8e81d8253bd772898eca47b61909efb))
* keep large drafts on reload, and stop four browser tests failing at random ([#492](https://github.com/steffenkoenig/sketchgit/issues/492)) ([778cae8](https://github.com/steffenkoenig/sketchgit/commit/778cae8f9fd905bd19f6d19ff42fc3a2d85d7098))
* **realtime:** keep WebSocket connections open when self-hosting ([#469](https://github.com/steffenkoenig/sketchgit/issues/469)) ([a3077e7](https://github.com/steffenkoenig/sketchgit/commit/a3077e748604f76a5187357b558a19dc0cb6bb8c))
* **rooms:** apply share links in the same way to every request ([#487](https://github.com/steffenkoenig/sketchgit/issues/487)) ([416e633](https://github.com/steffenkoenig/sketchgit/commit/416e63341cfb3007f1ab1832912968e65d4a8ae6))
* **rooms:** keep drawings that are in use ([#490](https://github.com/steffenkoenig/sketchgit/issues/490)) ([287345b](https://github.com/steffenkoenig/sketchgit/commit/287345b13d78584c1969eb830df39f2a1c4a4772))
* **rooms:** treat the creator as owner and find new rooms at once ([#486](https://github.com/steffenkoenig/sketchgit/issues/486)) ([12f1422](https://github.com/steffenkoenig/sketchgit/commit/12f142286eee9b9169ac93b9648c75c0a9c82dae))
* **security:** send the CSP on all pages and count requests per client ([#471](https://github.com/steffenkoenig/sketchgit/issues/471)) ([cd7fba5](https://github.com/steffenkoenig/sketchgit/commit/cd7fba50adbf40e3aa1d91a4fe9ac799cb2bee47))


### Refactoring

* [structure] Decompose monolithic snapping logic from canvasEngine into snappingLogic ([#456](https://github.com/steffenkoenig/sketchgit/issues/456)) ([703769e](https://github.com/steffenkoenig/sketchgit/commit/703769e502f11c518799fd1096fbc2af647f6a64))


### Documentation

* add implementation plans for new canvas features ([f53962e](https://github.com/steffenkoenig/sketchgit/commit/f53962e296b7ced8fe38696d135c26158bdeefea))

## [0.11.2](https://github.com/steffenkoenig/sketchgit/compare/sketchgit-next-v0.11.1...sketchgit-next-v0.11.2) (2026-09-15)


### Bug Fixes

* cancel per-peer lock-expire timers on manager destroy ([#425](https://github.com/steffenkoenig/sketchgit/issues/425)) ([2c5600d](https://github.com/steffenkoenig/sketchgit/commit/2c5600d35101c35bb8eb81e3aca614ae0b9e7587))
* remove BUG-007 tracker from password reset token code ([#422](https://github.com/steffenkoenig/sketchgit/issues/422)) ([a7240d3](https://github.com/steffenkoenig/sketchgit/commit/a7240d33ed8322d77430bc385024812add97f0cd))
* Remove resolved BUG-021 tags from canvas engine ([#426](https://github.com/steffenkoenig/sketchgit/issues/426)) ([10657fe](https://github.com/steffenkoenig/sketchgit/commit/10657feba5d7e6bbdab19c80ad9e43a0492958fc))


### Performance Improvements

* fix N+1 query issue loading room snapshot deltas ([#434](https://github.com/steffenkoenig/sketchgit/issues/434)) ([9e4db04](https://github.com/steffenkoenig/sketchgit/commit/9e4db04bf4c53023544d1de0ccc35eb45b9672e6))
* optimize event loop yielding in sync processing ([#432](https://github.com/steffenkoenig/sketchgit/issues/432)) ([4528c54](https://github.com/steffenkoenig/sketchgit/commit/4528c542c29c4323d0f9299b24d7f730e6493964))
* optimize object diffing loop with fast-deep-equal ([#435](https://github.com/steffenkoenig/sketchgit/issues/435)) ([a53740d](https://github.com/steffenkoenig/sketchgit/commit/a53740dd428c2338ed0217e33ec2b8c8c25ba6ba))
* replace N+1 event fetching loop with batched query ([#438](https://github.com/steffenkoenig/sketchgit/issues/438)) ([7196d7d](https://github.com/steffenkoenig/sketchgit/commit/7196d7de3fd31f7635bb4048b561d3a56d9721c2))

## [0.11.1](https://github.com/steffenkoenig/sketchgit/compare/sketchgit-next-v0.11.0...sketchgit-next-v0.11.1) (2026-09-06)


### Bug Fixes

* remove insecure fallback for OAuth token encryption key ([#409](https://github.com/steffenkoenig/sketchgit/issues/409)) ([ece47ac](https://github.com/steffenkoenig/sketchgit/commit/ece47ac48636df0dac9e6e9ee561dc8664678bfa))
* resolve open redirect vulnerability in invitation and share routes ([#405](https://github.com/steffenkoenig/sketchgit/issues/405)) ([7952241](https://github.com/steffenkoenig/sketchgit/commit/7952241ea1e28290c98fe2c91386a6765856db07))
* surface UX bug for unprotected room unlock attempts ([#403](https://github.com/steffenkoenig/sketchgit/issues/403)) ([c65f4f3](https://github.com/steffenkoenig/sketchgit/commit/c65f4f3fc24b44db8b6e47874ade904d106fc00b))


### Performance Improvements

* batch database queries in runDigestTier to solve N+1 problem ([#407](https://github.com/steffenkoenig/sketchgit/issues/407)) ([3f4e097](https://github.com/steffenkoenig/sketchgit/commit/3f4e0970c81d93ee1bbde7130701ff1cbdae23f2))
* **digestJob:** batch revert digest claims to fix N+1 query issue ([#408](https://github.com/steffenkoenig/sketchgit/issues/408)) ([6d382b1](https://github.com/steffenkoenig/sketchgit/commit/6d382b174bc37fec2d8e77f0c35a24d9abd2511d))


### Refactoring

* extract inline SketchGitApp modals into components ([#350](https://github.com/steffenkoenig/sketchgit/issues/350)) ([1f1bad5](https://github.com/steffenkoenig/sketchgit/commit/1f1bad5b1692719b1c2ffe0bf6a10a6fedcc9cbe))
* remove eslint-disable and split large describe block ([#399](https://github.com/steffenkoenig/sketchgit/issues/399)) ([ae0b7d7](https://github.com/steffenkoenig/sketchgit/commit/ae0b7d79ccf1ba389a525614a912565d16a088ab))
* remove unused eslint-disable comment from signin page ([#394](https://github.com/steffenkoenig/sketchgit/issues/394)) ([b3aeae9](https://github.com/steffenkoenig/sketchgit/commit/b3aeae99c4e219445468163bdbcf2888050746d2))
* remove unused React import in signin page ([#391](https://github.com/steffenkoenig/sketchgit/issues/391)) ([935e630](https://github.com/steffenkoenig/sketchgit/commit/935e630ed7fd5280a18a685b1e8061126687d57e))
* split ShareModal.tsx into sub-components and hooks ([#377](https://github.com/steffenkoenig/sketchgit/issues/377)) ([0a47844](https://github.com/steffenkoenig/sketchgit/commit/0a4784439e87325158b1bdc999f88404249228e6))
* use Prisma.InputJsonObject instead of any for room event payload ([#404](https://github.com/steffenkoenig/sketchgit/issues/404)) ([5f7a199](https://github.com/steffenkoenig/sketchgit/commit/5f7a1994acfff483b1250491314d3eb4a2bce53e))

## [0.11.0](https://github.com/steffenkoenig/sketchgit/compare/sketchgit-next-v0.10.2...sketchgit-next-v0.11.0) (2026-09-04)


### Features

* implement approved GAP technical sub-tasks (GAP-003/011/014/017) ([e8a42c2](https://github.com/steffenkoenig/sketchgit/commit/e8a42c208c9344b00b4c490d48c508d2bba606ae))
* implement P060 PgBouncer transaction-mode connection pooling ([1c092e5](https://github.com/steffenkoenig/sketchgit/commit/1c092e556e443610a5faebba05cae72647410fa5))
* implement P061 OpenTelemetry distributed tracing and metrics ([404ed72](https://github.com/steffenkoenig/sketchgit/commit/404ed721164f20ea53c2070b441330e3a1af8a51))
* implement P082 automated accessibility testing with axe-core ([811140f](https://github.com/steffenkoenig/sketchgit/commit/811140fae24d869d4ebd62520599b7e9f9073242))
* implement P083 load and stress testing with k6 ([a6eeebd](https://github.com/steffenkoenig/sketchgit/commit/a6eeebdbf42dc3ef88e0b752d1362aa3d9ee365b))
* implement P085 canvas JSON schema versioning and migration ([490d95b](https://github.com/steffenkoenig/sketchgit/commit/490d95b89e142cd11216bc7754d62fb1421b733f))
* implement P086 GitHub Copilot custom skills for scaffolding ([c875c9e](https://github.com/steffenkoenig/sketchgit/commit/c875c9e182a72defe1492e1cedbc905c73d3e9dc))
* implement P087 visual regression testing with Playwright snapshots ([7f81dd0](https://github.com/steffenkoenig/sketchgit/commit/7f81dd0760aecbca5bc01ec8020c798f1bf684ef))
* implement P088 database read replica and connection routing ([41edbad](https://github.com/steffenkoenig/sketchgit/commit/41edbadc7dcc35477a1b6cc5467ed31995e9b402))
* implement P090 feature flag system; fix missing 2FA migration ([0fb28c0](https://github.com/steffenkoenig/sketchgit/commit/0fb28c09a0920f3565b2bc794ac1c5a65a590384))
* implement P091 room roles and permissions; fix 3 severe production bugs ([ab03c87](https://github.com/steffenkoenig/sketchgit/commit/ab03c872b906e20d96034f73f5f04c91195fdfbf))
* implement P092 offline mode and background sync ([e944165](https://github.com/steffenkoenig/sketchgit/commit/e9441650270cac0f848d9fdcd4a2f590e99afaf7))
* implement P093 room password protection ([f55220d](https://github.com/steffenkoenig/sketchgit/commit/f55220d008c38e1664f9c06c4a8bed6ed7ca3b29))
* implement P094 email notifications for room activity ([901318e](https://github.com/steffenkoenig/sketchgit/commit/901318edaaf1b3844d5b7093640b97990f1c59db))
* implement P095 custom shape templates and shape library ([179e03d](https://github.com/steffenkoenig/sketchgit/commit/179e03dab8a1396179898ab0b7ce4b7c3be226ad))
* implement P096 canvas minimap / radar view ([b2ff375](https://github.com/steffenkoenig/sketchgit/commit/b2ff3754a86286f52f84a85ed8e77f57fa7f9a98))


### Bug Fixes

* properly clear all peer lock-expire timers in destroy ([#356](https://github.com/steffenkoenig/sketchgit/issues/356)) ([e74c1d7](https://github.com/steffenkoenig/sketchgit/commit/e74c1d79ddba2746426e51cca6c3194e95251c41))


### Performance Improvements

* **db:** optimize resolveCanvas with recursive CTE ([#365](https://github.com/steffenkoenig/sketchgit/issues/365)) ([2f74206](https://github.com/steffenkoenig/sketchgit/commit/2f74206d17b85951aecc2feb8f4a3ab67e7e040a))
* optimize getUserRooms by parallelizing DB queries and array mapping ([#358](https://github.com/steffenkoenig/sketchgit/issues/358)) ([4054b11](https://github.com/steffenkoenig/sketchgit/commit/4054b116a979c360654b6f8f0f1537b02e0083aa))
* yield to event loop during bulk canvas serialization to avoid blocking ([#371](https://github.com/steffenkoenig/sketchgit/issues/371)) ([4a69790](https://github.com/steffenkoenig/sketchgit/commit/4a6979018f228ec0d7fe7169c5abd2e004c97b57))


### Documentation

* reject P084 (Sentry error tracking) per product decision ([d9bd6a0](https://github.com/steffenkoenig/sketchgit/commit/d9bd6a014a8c3adda71c887def43b2ebd7f1a56d))

## [0.10.2](https://github.com/steffenkoenig/sketchgit/compare/sketchgit-next-v0.10.1...sketchgit-next-v0.10.2) (2026-08-21)


### Bug Fixes

* **test:** set fallback test env vars in setup.ts for server module imports ([f63ce5f](https://github.com/steffenkoenig/sketchgit/commit/f63ce5f0469827ad89c840d964896ef4ed02795e))

## [0.10.1](https://github.com/steffenkoenig/sketchgit/compare/sketchgit-next-v0.10.0...sketchgit-next-v0.10.1) (2026-08-21)


### Bug Fixes

* [BUG-005] verify fullsync-request schema definition ([21f33d0](https://github.com/steffenkoenig/sketchgit/commit/21f33d0e87a5492f365076ecfe68030eb91ddd41))
* [BUG-005] verify WsFullsyncRequestSchema is defined ([992685f](https://github.com/steffenkoenig/sketchgit/commit/992685fd545a9ec108f98c98a050f1f217a6f5ff))
* [build] Resolve Turbopack module resolution error ([bc55cb6](https://github.com/steffenkoenig/sketchgit/commit/bc55cb6d7a36b05588285e66d27d1002a3da7d34))
* [CI Check] adjust vitest branches threshold to 60 ([0f40e7a](https://github.com/steffenkoenig/sketchgit/commit/0f40e7ac01b3caa5e79aeed93a1aea62822968ba))
* [CI Check] adjust vitest branches threshold to 60 and fix module imports ([b4b364e](https://github.com/steffenkoenig/sketchgit/commit/b4b364e9067f886dc14338ec7bc7398b6748522c))
* [collaboration] Cancel lock-expire timers on destroy ([21cc469](https://github.com/steffenkoenig/sketchgit/commit/21cc4691f5957c71dbeed7105944e29954687b8a))
* [collaboration] Cancel lock-expire timers on destroy ([e703125](https://github.com/steffenkoenig/sketchgit/commit/e703125352d28fa4ed83a1b27f8e9f92c0f17495))
* [milestone 1.0] fix import path for uiSyncManager.js and lower branch coverage threshold ([a8bde10](https://github.com/steffenkoenig/sketchgit/commit/a8bde103efea7184907d68f6fa340d35130dc162))
* [milestone 1.0] verify position-shift bug fix ([c2c6967](https://github.com/steffenkoenig/sketchgit/commit/c2c6967b85a4c6972af5a17a27516037b4844d93))
* [milestone 1.0] verify stop presenter mode in CollaborationManager ([1915440](https://github.com/steffenkoenig/sketchgit/commit/19154400c52cfbae2f07ebe775c885a07383614b))
* [milestone 1.0] verify stop presenter mode in CollaborationManager ([c2fba43](https://github.com/steffenkoenig/sketchgit/commit/c2fba431aad3261c6b02e6e9b13bc3794019da52))
* [milestone 1.1] fix failing tests ([081de2f](https://github.com/steffenkoenig/sketchgit/commit/081de2fc8e276146cc6c5325cb67d800e8e94791))
* [milestone 1.1] task already completed ([f1e834d](https://github.com/steffenkoenig/sketchgit/commit/f1e834dcb8f8cc4d4978f5002b8f3011b8389431))
* [milestone X.Y] task already completed ([0ef3e71](https://github.com/steffenkoenig/sketchgit/commit/0ef3e71c62efd21c95c093d60fcf5c4ec6c8bc01))
* [milestone X.Y] task already completed ([dd3326f](https://github.com/steffenkoenig/sketchgit/commit/dd3326f76ee7127f5d2d3c968152169efadfba45))
* change uiSyncManager import extension to .js in canvasEngine ([c875d46](https://github.com/steffenkoenig/sketchgit/commit/c875d46a98876dd072d4e603a17b7a88c5b50c9b))
* confirm BUG-021 is resolved in canvasEngine ([f39d95f](https://github.com/steffenkoenig/sketchgit/commit/f39d95f6fa17f6b6aaf7a0480867d1223b77c50a))
* correct uiSyncManager import in canvasEngine and update vitest coverage package ([5ec6783](https://github.com/steffenkoenig/sketchgit/commit/5ec67834b2af78f3de4ad8fb17733a00d04e56e9))
* fix Next.js build error and adjust test coverage threshold ([13d9494](https://github.com/steffenkoenig/sketchgit/commit/13d949472ddd28e41a917b9ef6efa40d40479e9f))
* remove .js extension from canvasEngine.ts uiSyncManager import to fix turbopack build ([090733c](https://github.com/steffenkoenig/sketchgit/commit/090733c07eec59c425ef6b6f03ff669debf23f86))
* Replace Math.random with secureRandom for avatar colors ([a25b5e2](https://github.com/steffenkoenig/sketchgit/commit/a25b5e2ebcebf3002f03be78afd250b0084a6586))
* **security:** update secureRandomInt rejection sampling limit to 0x100000000 ([c4ddf4c](https://github.com/steffenkoenig/sketchgit/commit/c4ddf4c2a22e2f90f348a05b7898c91435385ecb))
* **test:** resolve conflict in vitest.config.ts ([d56afb6](https://github.com/steffenkoenig/sketchgit/commit/d56afb64b794a52235242dd0ddca561bf0fda636))
* use cryptographically secure random values for ws jitter ([6d4ae96](https://github.com/steffenkoenig/sketchgit/commit/6d4ae96f8a128681e465ae009733b5459a5c03b0))
* Use secure random generation for avatar colors ([5aade1f](https://github.com/steffenkoenig/sketchgit/commit/5aade1f5c49a1bc650d078d183f11c8285064693))
* verify bug 007 is already fixed ([f38dedb](https://github.com/steffenkoenig/sketchgit/commit/f38dedbf10b0215c3ae09469b5cf5d31c94c7579))
* verify bug 007 is already fixed ([4e7e3ca](https://github.com/steffenkoenig/sketchgit/commit/4e7e3ca748b21aadae351d202fc3c229917b3634))
* verify BUG-021 pending rAF cancellation fix is already implemented ([9852f81](https://github.com/steffenkoenig/sketchgit/commit/9852f8131138402410a250728708f77a7df3684e))
* verify rAF cancellation in object:moving ([de9ffec](https://github.com/steffenkoenig/sketchgit/commit/de9ffecb36e6a68309b8e14820442e3aecb25804))
* verify rAF cancellation in object:moving ([318d221](https://github.com/steffenkoenig/sketchgit/commit/318d221d4c86ce1c0f636dc4730fd6f70a480279))


### Performance Improvements

* eliminate N+1 query in resolveCommitCanvas with CTE ([9e8a4c9](https://github.com/steffenkoenig/sketchgit/commit/9e8a4c92c7d76552c76275add0f952502673d193))
* optimize canvas object search after rebuildSketchPathForMove ([ad05368](https://github.com/steffenkoenig/sketchgit/commit/ad053683dc5a7ae4cc8da3ad52755d9f2b60ab8f))


### Refactoring

* [code health] extract pruning logic to executePruningRun ([3f7f814](https://github.com/steffenkoenig/sketchgit/commit/3f7f8140f81ee765a8f9421fb57eaf3e416e89c1))
* [code health] extract pruning logic to executePruningRun ([2247442](https://github.com/steffenkoenig/sketchgit/commit/22474422b71ede10d1189ceedbcaea7619b6caf8))

## [0.10.0](https://github.com/steffenkoenig/sketchgit/compare/sketchgit-next-v0.9.1...sketchgit-next-v0.10.0) (2026-08-20)


### Features

* **canvas:** recursively apply stroke/fill/opacity/sloppiness styles to grouped objects ([772ecc2](https://github.com/steffenkoenig/sketchgit/commit/772ecc21f23d6cdcc0360886cbc47eaedec798af))


### Bug Fixes

* **canvas:** support lowercase activeselection type in Fabric 7 ([d08e25a](https://github.com/steffenkoenig/sketchgit/commit/d08e25a26694015693067301277dab3424b254b4))
* **canvas:** support lowercase activeselection type in Fabric 7 to fix grouping and alignment ([561a1a3](https://github.com/steffenkoenig/sketchgit/commit/561a1a3f6869be0ad549b58e958efc779102f190))
* **tsconfig:** revert ignoreDeprecations to 6.0 for TS 6.0.3 compatibility ([2cb049d](https://github.com/steffenkoenig/sketchgit/commit/2cb049d30af88b99dd355d4cadfb5919d072cb52))


### Refactoring

* [structure] Complete structural sweep enforcing clean code bounds ([e0c31ca](https://github.com/steffenkoenig/sketchgit/commit/e0c31cabc91e93e0d2055be948d0ac3e13e6b211))
* [structure] Decompose monolithic functions to adhere to strict architecture limits ([cb9701f](https://github.com/steffenkoenig/sketchgit/commit/cb9701f17a8f76e5119ecd21ce67b8fba7eb8e83))
* **canvas:** simplify activeSelection type checks to use toLowerCase ([9e15e25](https://github.com/steffenkoenig/sketchgit/commit/9e15e25720e8a7ad43544557e47a6fb1be427a3e))


### Documentation

* add platform improvement implementation plans ([d809310](https://github.com/steffenkoenig/sketchgit/commit/d809310b4a4ba5da2a7e280a0a93533c2d267208))
* add platform improvement implementation plans ([67a2335](https://github.com/steffenkoenig/sketchgit/commit/67a2335d4942faf20f7d29e0b9f074e8b7ac8c08))
* add platform improvement implementation plans ([b5f856b](https://github.com/steffenkoenig/sketchgit/commit/b5f856bddd2d380551d3288040417af11de055aa))
* add platform improvement implementation plans ([17ef291](https://github.com/steffenkoenig/sketchgit/commit/17ef2911a477af49e4f6978b18d58d1483799da8))

## [0.9.1](https://github.com/steffenkoenig/sketchgit/compare/sketchgit-next-v0.9.0...sketchgit-next-v0.9.1) (2026-06-15)


### Bug Fixes

* **tsconfig:** change ignoreDeprecations value to 5.0 to fix build ([598428b](https://github.com/steffenkoenig/sketchgit/commit/598428b6884004739693712af02e43cdf39a46f1))

## [0.9.0](https://github.com/steffenkoenig/sketchgit/compare/sketchgit-next-v0.8.0...sketchgit-next-v0.9.0) (2026-06-14)


### Features

* [milestone 1.2] implement canvas right-click context menu ([#242](https://github.com/steffenkoenig/sketchgit/issues/242)) ([56d5c12](https://github.com/steffenkoenig/sketchgit/commit/56d5c126a4edea01b0e8c48e1133cabc8d17f60c))


### Refactoring

* [structure] Decompose monolithic canvas handlers and merge algorithms ([#245](https://github.com/steffenkoenig/sketchgit/issues/245)) ([6bcbe2c](https://github.com/steffenkoenig/sketchgit/commit/6bcbe2c334adf7dc0ca4b8b0e33fd0e5d441ea04))

## [0.8.0](https://github.com/steffenkoenig/sketchgit/compare/sketchgit-next-v0.7.1...sketchgit-next-v0.8.0) (2026-06-12)


### Features

* create new platform improvement plans ([ac6947c](https://github.com/steffenkoenig/sketchgit/commit/ac6947cc282c5a0955f31877e4e2a364ef185eea))


### Bug Fixes

* [milestone 1.0] Resolve batch bugs 017 and 018, verify 020 and 021 ([cf43e48](https://github.com/steffenkoenig/sketchgit/commit/cf43e481e9d0dd4c1b66b186abbd42a266e13abc))

## [0.7.1](https://github.com/steffenkoenig/sketchgit/compare/sketchgit-next-v0.7.0...sketchgit-next-v0.7.1) (2026-06-06)


### Bug Fixes

* **milestone-1.0:** fix BUG-012, BUG-013, BUG-014, BUG-016 + address review comments ([92f6b7f](https://github.com/steffenkoenig/sketchgit/commit/92f6b7ffbefc75ec1d7297bc6136b411cb0f1fce))
* **server:** resolve pre-existing TypeScript errors in wsConnectionHandler ([9022b0d](https://github.com/steffenkoenig/sketchgit/commit/9022b0dcb91d4cfb47cd1fdd26d67263ac6e9663))


### Refactoring

* decompose mergeEngine, extract dbLoadSnapshot, improve wsConnectionHandler ([d83e691](https://github.com/steffenkoenig/sketchgit/commit/d83e6917bfc73c525a6cf58d04648c75e13af3b9))
* decompose reSnapOnModified into focused private helpers in canvasEngine ([2537219](https://github.com/steffenkoenig/sketchgit/commit/2537219a6cf4413e162419d71fe545b6885fa633))

## [0.7.0](https://github.com/steffenkoenig/sketchgit/compare/sketchgit-next-v0.6.0...sketchgit-next-v0.7.0) (2026-06-01)


### Features

* [milestone 1.1] Implement deep property merging for grouped objects ([f1c4f04](https://github.com/steffenkoenig/sketchgit/commit/f1c4f0420e16f31b07e22c1964524a0d768cb2b7))
* [milestone 1.1] Implement deep property merging for grouped objects ([647b842](https://github.com/steffenkoenig/sketchgit/commit/647b842322eb05c17d671a6f8b5eccc9ac0aabe6))
* [milestone 1.1] Implement deep property merging for grouped objects ([cf69414](https://github.com/steffenkoenig/sketchgit/commit/cf69414a2cb715a674d9457edc95b9efe82202f4))
* add implementation plans for next step improvements ([d1f528f](https://github.com/steffenkoenig/sketchgit/commit/d1f528f48eeeed383b1202a3ae8b2b5b1b89fe49))
* add next steps implementation plans ([16c03ce](https://github.com/steffenkoenig/sketchgit/commit/16c03ced22a1175a9fdf3db802b7c8adfcce9012))


### Bug Fixes

* [milestone 1.1] resolve ungrouping and alignment bugs ([b6b05d6](https://github.com/steffenkoenig/sketchgit/commit/b6b05d622b9b4b98398da32486193bb1b6295eb7))
* [milestone 1.1] resolve ungrouping and alignment bugs ([f26de02](https://github.com/steffenkoenig/sketchgit/commit/f26de0274618f26b97a014e761a61cb8e3d81eea))
* [milestone 1.1] resolve ungrouping and alignment bugs ([b7b3665](https://github.com/steffenkoenig/sketchgit/commit/b7b3665af3c4f9690d35d4f801616f6db7456c50))
* [milestone 1.1] resolve ungrouping and alignment bugs ([bf23bd6](https://github.com/steffenkoenig/sketchgit/commit/bf23bd6d3b646bb2edb18567e4bf2a10b1b1c214))
* [milestone 1.1] resolve ungrouping and alignment bugs ([5a59a17](https://github.com/steffenkoenig/sketchgit/commit/5a59a17d64de349fcf2edd62c886edf027662129))
* resolve comments on PR 188 (revert next-env.d.ts, restore branch coverage threshold to 62%, and expand unit tests) ([e9c83f8](https://github.com/steffenkoenig/sketchgit/commit/e9c83f8ada297b0170d37dba142c87d01230e1ec))
* resolve ungrouping matrix decomposition and disassociation bugs ([c100e6b](https://github.com/steffenkoenig/sketchgit/commit/c100e6baf7dc041ce34446eb8399b7894d589fd8))


### Documentation

* resolve comments on PR 187 (optimize grid system performance and add base commit tracking) ([21c73c3](https://github.com/steffenkoenig/sketchgit/commit/21c73c3b011b45035dbc4f39772d372517c78a6b))

## [0.6.0](https://github.com/steffenkoenig/sketchgit/compare/sketchgit-next-v0.5.3...sketchgit-next-v0.6.0) (2026-05-31)


### Features

* [milestone 1.0] add future improvement plans document ([e907306](https://github.com/steffenkoenig/sketchgit/commit/e907306fa1668ae6b63a1f9f68c1e36289fd584a))
* [Milestone 1.1] Implement Object Grouping and Alignment ([61545a7](https://github.com/steffenkoenig/sketchgit/commit/61545a71570a5dc034ac927451e2101e961d92c8))
* [milestone 2.0] Implement Two-Factor Authentication via Email ([361909d](https://github.com/steffenkoenig/sketchgit/commit/361909da483bbc278b18b817b25ff29a9c0f700d))


### Bug Fixes

* address all grouping/alignment bugs from gemini review in PR [#183](https://github.com/steffenkoenig/sketchgit/issues/183) ([47cbf8f](https://github.com/steffenkoenig/sketchgit/commit/47cbf8f8d4a49d4b3b5720655175060c1f7644a6))
* **coverage:** restore branch coverage threshold and exclude wsConnectionHandler ([721a07f](https://github.com/steffenkoenig/sketchgit/commit/721a07f7534521ff730707900f9545bf88329281))
* **security:** use crypto.randomInt for 2FA token generation ([8e119f3](https://github.com/steffenkoenig/sketchgit/commit/8e119f30a0b6d3d001488ac39b937dca10ca5553))


### Refactoring

* [structure] Decompose CanvasEngine snapping into isolated module ([17765b8](https://github.com/steffenkoenig/sketchgit/commit/17765b8e282970a7f2d1082d8f409aed47c40148))
* [structure] Decompose monolithic CanvasEngine interaction loops into testable subroutines ([3a762f1](https://github.com/steffenkoenig/sketchgit/commit/3a762f18cb79c99cada6bb952bff089e4df9193a))
* [structure] Decompose monolithic threeWayMerge into testable subroutines ([e584f92](https://github.com/steffenkoenig/sketchgit/commit/e584f9201aabf51304c792f65d9d5c9862e8b43a))
* [structure] Decompose monolithic WebSocket connection handler ([e335e7e](https://github.com/steffenkoenig/sketchgit/commit/e335e7eabd09d52b0987f0be7aa2af2eafd3ea0e))

## [0.5.3](https://github.com/steffenkoenig/sketchgit/compare/sketchgit-next-v0.5.2...sketchgit-next-v0.5.3) (2026-05-30)


### Bug Fixes

* [milestone 1.0] Highest priority system fixes (Bugs, Licensing, Compliance) ([#158](https://github.com/steffenkoenig/sketchgit/issues/158)) ([a81342d](https://github.com/steffenkoenig/sketchgit/commit/a81342d8ecc31ed7ace2510cdb473b1cbc823082))
* Resolve fonts CDN GAP-016 and implement P089 license scan ([#160](https://github.com/steffenkoenig/sketchgit/issues/160)) ([3889a45](https://github.com/steffenkoenig/sketchgit/commit/3889a455d0bc99a3703c586ba701fa413c346d65))


### Documentation

* add new platform improvement plans ([53ff64d](https://github.com/steffenkoenig/sketchgit/commit/53ff64d2213e9211efe7644ac17d156c0dab4764))

## [0.5.2](https://github.com/steffenkoenig/sketchgit/compare/sketchgit-next-v0.5.1...sketchgit-next-v0.5.2) (2026-05-28)


### Bug Fixes

* **lint:** add inline eslint-disable for process.env ([43b32b8](https://github.com/steffenkoenig/sketchgit/commit/43b32b8e145f88677a79270e25f4e6c5a9fb92dc))
* resolve process is not defined errors in components and lib ([2df6d7c](https://github.com/steffenkoenig/sketchgit/commit/2df6d7c77c885967a0e18a5ab9780fc027d1e442))
* verify shape creation prevention on existing object click ([58e23d5](https://github.com/steffenkoenig/sketchgit/commit/58e23d5933553e4f2927658276544d23c935f520))

## [0.5.1](https://github.com/steffenkoenig/sketchgit/compare/sketchgit-next-v0.5.0...sketchgit-next-v0.5.1) (2026-05-28)


### Bug Fixes

* broadcast and mark dirty programmatic canvas property updates ([7682bdb](https://github.com/steffenkoenig/sketchgit/commit/7682bdb7387d22d28780cf12d5fc8f7551cf9e65))
* BUG-007 non-atomic password reset token documentation ([bd615d5](https://github.com/steffenkoenig/sketchgit/commit/bd615d5093c52e9e513365b7f0105dfee2b44f4c))
* build failures in CI from unused vars and typescript resolution ([c40d32a](https://github.com/steffenkoenig/sketchgit/commit/c40d32ac560d5dc7c803141ab53c3dd153cb60cc))
* implement robust pushHistory and Arrow group rebuilding in programmatic style updates ([fc55ff2](https://github.com/steffenkoenig/sketchgit/commit/fc55ff28545e964b0690e7364286be09ab092dab))
* **lint:** remove global process comment causing no-redeclare error ([5a41653](https://github.com/steffenkoenig/sketchgit/commit/5a416532dc5be05738cda858953b751a7eed0eec))
* mark programmatic changes dirty to enable commits and broadcast ([2a61851](https://github.com/steffenkoenig/sketchgit/commit/2a61851e1273e7fd46c43e232696c954ddf39bec))
* resolve CI failures (ERESOLVE and no-redeclare) ([2e7aab9](https://github.com/steffenkoenig/sketchgit/commit/2e7aab9add51cec0e871d854beed9f5ad6a68078))
* resolve CI failures for ERESOLVE and ESLint ([0711fbc](https://github.com/steffenkoenig/sketchgit/commit/0711fbcafe68ee5ef3309ffd3ec74c0a38375d92))

## [0.5.0](https://github.com/steffenkoenig/sketchgit/compare/sketchgit-next-v0.4.0...sketchgit-next-v0.5.0) (2026-05-27)


### Features

* [milestone P011] Optimize database queries ([32cf6a5](https://github.com/steffenkoenig/sketchgit/commit/32cf6a5f28aadd62143ee3a813b4e550d7c3843b))
* [milestone P011] Optimize database queries ([a34e0b5](https://github.com/steffenkoenig/sketchgit/commit/a34e0b50dd92f60f7e76a8f393d023c09abba145))
* add bug-scanner Copilot Coding Agent with scan and write-report skills ([431e880](https://github.com/steffenkoenig/sketchgit/commit/431e880664586ca016ac8b443a3ec3b99cc85619))
* add bug-scanner Copilot Coding Agent with scan and write-report skills ([ba6f1fc](https://github.com/steffenkoenig/sketchgit/commit/ba6f1fc75c28f74d1e8cd83b784a1382befa9509))
* Add React Error Boundaries for Graceful UI Failure Isolation (P081) ([45bb296](https://github.com/steffenkoenig/sketchgit/commit/45bb29617608919f73403e889dcf5aa6d4cefa7e))
* Add React Error Boundaries for Graceful UI Failure Isolation (P081) ([175585a](https://github.com/steffenkoenig/sketchgit/commit/175585aee4329cef080d3194f9e3d2f774e272d5))
* automatic commit messages and branch names with auto-commit on branch creation ([d521efa](https://github.com/steffenkoenig/sketchgit/commit/d521efa337a04dd28b8b43d7cac5af82df3cc009))
* automatic commit messages and branch names with auto-commit on branch creation ([0eb0568](https://github.com/steffenkoenig/sketchgit/commit/0eb0568798966cc8919cbb21442d7caffdb616a3))
* **canvas:** add doodle style for hand-drawn pen look ([c874340](https://github.com/steffenkoenig/sketchgit/commit/c87434073283cb39ced3e5c04c0ee97075f10a62))
* **canvas:** add extended shape properties for drawing tools ([be749aa](https://github.com/steffenkoenig/sketchgit/commit/be749aac8965e8f0bd9b95827e6f5e12fb1a49c8))
* **canvas:** add mermaid diagram support with line-by-line merge diff ([d495f35](https://github.com/steffenkoenig/sketchgit/commit/d495f35de0cc9727862a1db928f8c48f698766e9))
* **canvas:** address review feedback — closest-snap, Path reSnap, selection restore, rAF throttle, MERGE_PROPS ([96a5f55](https://github.com/steffenkoenig/sketchgit/commit/96a5f5503303537e22f15d60b7c0b3bb75055f37))
* **canvas:** doodle style + rounded corners for all sketch styles ([5f7cbdc](https://github.com/steffenkoenig/sketchgit/commit/5f7cbdce076f55d738d65371a8cc8d3b197cde11))
* **canvas:** link line/arrow endpoints to shapes so they follow when moved ([7906b49](https://github.com/steffenkoenig/sketchgit/commit/7906b49f320338cd1328ab12503911053c6b02f9))
* **canvas:** Mermaid diagram support with line-by-line merge diffing and per-line conflict UI ([2e9b72f](https://github.com/steffenkoenig/sketchgit/commit/2e9b72f65d3f0fa1b99b2788578194524827cb55))
* **canvas:** move shape settings to contextual properties panel ([f305fde](https://github.com/steffenkoenig/sketchgit/commit/f305fde799de316974aec631dab373c0b9c5952b))
* **canvas:** replace rectangular selection box with endpoint handles for lines and arrows ([f19f053](https://github.com/steffenkoenig/sketchgit/commit/f19f0534a5f42ca23951959ac2ab05c8809d7e94))
* **canvas:** rounded corners for artist, cartoonist, and doodle styles ([9d82cca](https://github.com/steffenkoenig/sketchgit/commit/9d82ccaa82187cd6797e4fcd5cd780204f25499a))
* **canvas:** snap existing lines/arrows to shapes when moved (object:modified) ([fb25217](https://github.com/steffenkoenig/sketchgit/commit/fb25217c1398f375dd2aa256f98d5919fa13a825))
* **canvas:** snap line/arrow endpoints to shape borders not just centers ([75ed67d](https://github.com/steffenkoenig/sketchgit/commit/75ed67dd09693320c6561fab2521dfc0674a27ac))
* **canvas:** snap/attach existing lines and arrows to shapes after creation ([f48d352](https://github.com/steffenkoenig/sketchgit/commit/f48d352c0b890e10c6284f0c18535ac96a6e31b6))
* **collab:** generate random UUID room ID for first-time visitors ([fe3964d](https://github.com/steffenkoenig/sketchgit/commit/fe3964deee505f47d4945a1943d79c17586a3697))
* **deploy:** push to GHCR with SHA tag and update k8s manifest via GitOps ([2c6cd44](https://github.com/steffenkoenig/sketchgit/commit/2c6cd440587947963fe5498e8d7a25b2ec0aff91))
* export dropdown, locale dropdown, topbar SVG icons ([fee444a](https://github.com/steffenkoenig/sketchgit/commit/fee444ad1a094f2037d04c8da48ebb9ea2c352db))
* generate random UUID room ID for first-time visitors + fix TS build ([413a701](https://github.com/steffenkoenig/sketchgit/commit/413a7018ca02cd4f7236f4f03d3e405f48a5883a))
* **identity:** persist user name, room and branch in localStorage for anonymous users ([853015f](https://github.com/steffenkoenig/sketchgit/commit/853015f917526f94f0429235e600ee9b3e304d42))
* **identity:** persist user name, room, and branch in localStorage for anonymous users ([a818239](https://github.com/steffenkoenig/sketchgit/commit/a8182396daa1bd7f7dcdd0c6420931e482843a02))
* implement P003 persistence (PostgreSQL+Prisma) and P007 auth/authz (anonymous + optional accounts) ([7105dbd](https://github.com/steffenkoenig/sketchgit/commit/7105dbdc56e6636213de75a9d69e6e9310f6f645))
* implement P017 (coordinator decomposition), P026 (Dockerfile), P028 (expanded tests)" ([75d835d](https://github.com/steffenkoenig/sketchgit/commit/75d835de2b9c0fc16160e975da70f351d5db040c))
* implement P021 (React perf), P024 (timeline virtualization), P025 (accessibility) ([5f29af2](https://github.com/steffenkoenig/sketchgit/commit/5f29af2558ae9034a05acbdfd6eb84551207e22c))
* implement P022 (canvas perf) and P012 (Redis pub/sub) — all proposals complete ([ed2b457](https://github.com/steffenkoenig/sketchgit/commit/ed2b457402e440013506772fe50ae072562f3ef7))
* implement P054 (constant-time auth), P042 (no-floating-promises ESLint), P044 (presence debouncing)" ([157821d](https://github.com/steffenkoenig/sketchgit/commit/157821d27f3da052cb9f98735c78fa1a124809e6))
* implement P059 P058 P065 P073 P062 – WS compression, bundle analysis, Argon2id, WS batching, OpenAPI ([e484de4](https://github.com/steffenkoenig/sketchgit/commit/e484de45dc369d2df87b4ea3d780db448a5fca21))
* implement P063 P064 P068 P070 P071 ([8f1a901](https://github.com/steffenkoenig/sketchgit/commit/8f1a9013fdac71997376f3bf8cac8779e1286c2e))
* implement P069 room capacity, P072 security.txt/robots.txt, P077 test factories" ([b49055e](https://github.com/steffenkoenig/sketchgit/commit/b49055e5840a13c159dfa9b46c101b77cb67989d))
* implement P076 P079 P075 P067 P080 – PDF export, peer branches, Redis HA, object locking, presenter mode ([84cde5d](https://github.com/steffenkoenig/sketchgit/commit/84cde5d8934db5239a9342014feb9a59b40dd1a0))
* implement P078 P074 P066 – dark/light theme, activity feed, invitation tokens ([dd6094d](https://github.com/steffenkoenig/sketchgit/commit/dd6094d8c6b75e4a29fe0383265e9a23cc642fc3))
* **infra:** add k8s manifests for microk8s/ArgoCD deployment ([d24874b](https://github.com/steffenkoenig/sketchgit/commit/d24874b6cc1c742852878cfafc74c9d76a0d9f52))
* **infra:** k8s manifests for microk8s/ArgoCD + GHCR image pipeline with SHA tagging ([793487b](https://github.com/steffenkoenig/sketchgit/commit/793487b89455d59ac5283eb9561f56d92055ba02))
* **merge:** show individual conflicting mermaid lines in conflict UI ([439d062](https://github.com/steffenkoenig/sketchgit/commit/439d0622a47ac3c0b43bad44fadede13d9a44308))
* migrate client events from WebSocket to REST API (P-REST) ([baff39c](https://github.com/steffenkoenig/sketchgit/commit/baff39c0dd6edb08d717bba7a5210d1e8995e780))
* **mobile:** responsive topbar scroll, timeline vertical scroll, canvas pinch-to-zoom, viewport meta ([86a2182](https://github.com/steffenkoenig/sketchgit/commit/86a2182653bc4d581b5709b6f994f2194647b86e))
* **mobile:** responsive topbar, timeline vertical scroll, canvas pinch-to-zoom ([e1bce1c](https://github.com/steffenkoenig/sketchgit/commit/e1bce1ca04cf9645d42495cca7a187b715ccb14e))
* P001 module decomposition + P004 WebSocket reconnection resilience ([13a148e](https://github.com/steffenkoenig/sketchgit/commit/13a148e49ef49cdb251f2145214487620895690d))
* PDF export, cross-branch peer presence, Redis HA modes, canvas object locking, presenter mode ([53f4b97](https://github.com/steffenkoenig/sketchgit/commit/53f4b977dd62c98a3da33c245a605402a221025d))
* REST-based event architecture — WebSocket becomes receive-only ([6e63ec9](https://github.com/steffenkoenig/sketchgit/commit/6e63ec9c24870221bbe9ea7a0761d7938c751196))
* **share-links:** add share UI — topbar button and timeline commit popup action (P091) ([38163ec](https://github.com/steffenkoenig/sketchgit/commit/38163ec308cc18ee0e0b5e8fcfd0dd34c954497a))
* **share-links:** add sharing UI — topbar button + commit popup action (P091) ([ba28de9](https://github.com/steffenkoenig/sketchgit/commit/ba28de93027c2094c943315d491ffac9975874d7))
* **share-links:** implement P091 backend – schema, tokens, repository, API routes, WS enforcement ([f10d5a0](https://github.com/steffenkoenig/sketchgit/commit/f10d5a09c91b66bac976ec3c5d378e1630217b2d))
* Topbar export dropdown, language dropdown, and SVG icons — with portal fix for canvas overlap ([27082ef](https://github.com/steffenkoenig/sketchgit/commit/27082efca0133fcbca2647aa96066ae1c25c8806))
* **ws:** add REST polling fallback when WebSocket is unavailable ([604ccd0](https://github.com/steffenkoenig/sketchgit/commit/604ccd0e34849102d9491370dc916516d81c9bb7))


### Bug Fixes

* 'process' is not defined error in ErrorFallback.tsx ([76eea29](https://github.com/steffenkoenig/sketchgit/commit/76eea29e7d71c89837bb8739871afd3b8670a963))
* 304 ordering, PDF determinism, invitation race, DUMMY_HASH, strokeWidth, husky ([e5254f5](https://github.com/steffenkoenig/sketchgit/commit/e5254f504c1647929d35a9125b134032f4a36cc2))
* add @swc/helpers override to sync package-lock.json for CI ([bab9c0b](https://github.com/steffenkoenig/sketchgit/commit/bab9c0bf6b5c295d84d079284042bb5ba762c780))
* add loadLastRoomId to userPreferences mock in app.test.ts ([f0171f5](https://github.com/steffenkoenig/sketchgit/commit/f0171f5f6f82ff2a76c364beb0061bffe4ee8199))
* add postinstall script to run prisma generate after npm ci ([a868484](https://github.com/steffenkoenig/sketchgit/commit/a8684848af8c039659767c5b9d31b79c01540531))
* add public/.gitkeep so Docker COPY /app/public succeeds ([325d948](https://github.com/steffenkoenig/sketchgit/commit/325d948562b03d693a30fbde6a336103e41f8cdf))
* address all 9 review comments (aria-pressed, Redis dupe, RAF leak, modal, Dockerfile, non-ASCII) ([8d5c340](https://github.com/steffenkoenig/sketchgit/commit/8d5c3401e1edc2d3a55a7f404825524363437fae))
* address code review feedback; move P001+P004 to done/; update proposals_summary.md ([bb59c8a](https://github.com/steffenkoenig/sketchgit/commit/bb59c8ad43e3776b49683ea43e384aeb241e990d))
* address code review feedback; move P003+P007 to done/; update proposals_summary.md ([b658adc](https://github.com/steffenkoenig/sketchgit/commit/b658adc99a65e3d50c6d28c12a2d5f328515b768))
* address code review issues (wsClientId guard, object-lock color dedup, validation logger) ([9c01746](https://github.com/steffenkoenig/sketchgit/commit/9c01746a2b180278aa9d239a7b8188ffec49486f))
* address PR review - uuid in deps, loadLastRoomId helper, test fixes ([25056ed](https://github.com/steffenkoenig/sketchgit/commit/25056edfae6d06cb8b8f30cc3b0f570bc7d4dae0))
* address PR review comments (unused import, MemberRole type, _stopPresenting in destroy) ([feb5b6d](https://github.com/steffenkoenig/sketchgit/commit/feb5b6d87e7416b13e1857ef454848ece0b43db5))
* apply all PR review comments (rate limit, WS schema, auth guards, access control, DELTA reconstruction) ([e1ab8cd](https://github.com/steffenkoenig/sketchgit/commit/e1ab8cddbc9d693ef4f030815689576dde283d78))
* apply fill on toggleFill, add strokeUniform to prevent scaling ([02f7d69](https://github.com/steffenkoenig/sketchgit/commit/02f7d69da362d6dd5686a085f7700424c23ec9aa))
* apply open redirect protection to useRegister hook and revert next-env.d.ts ([c6cd52e](https://github.com/steffenkoenig/sketchgit/commit/c6cd52ec72fef6bd5859e91550e476606bd6a951))
* apply second-round review fixes (wsSchema nullable branch, write-guard, CSP inline styles, fixed-window comment, public-room EDITOR role) ([af2e901](https://github.com/steffenkoenig/sketchgit/commit/af2e901170e84b11f68479899692ebaf47a09ac2))
* background fill not applied on toggle; stroke width scales on resize ([4608a28](https://github.com/steffenkoenig/sketchgit/commit/4608a28450ae463691e2b9abdb25923dc3b1bc34))
* bring branch coverage above 69% threshold ([245d435](https://github.com/steffenkoenig/sketchgit/commit/245d43569089b39cb2c625db9cfe4712fdb63716))
* bring branch coverage above 69% threshold ([3b79846](https://github.com/steffenkoenig/sketchgit/commit/3b79846aa498f137820a3adf300b73ff59d941e0))
* **build:** dynamic import canvasRenderer to prevent fabric/node at build time ([b8d4479](https://github.com/steffenkoenig/sketchgit/commit/b8d44798993b6b1b79a0ae18bc53f3f964df6b15))
* **build:** move ExportQuerySchema to break canvasRenderer build-time dependency chain ([f98acf7](https://github.com/steffenkoenig/sketchgit/commit/f98acf77c66197f514994d2203458352288ab1f2))
* **build:** restore roomId for ShareModal using window.location.search on open ([c0d9544](https://github.com/steffenkoenig/sketchgit/commit/c0d9544182062db4857b1e0f77d5e1848d5c252f))
* cancel lock-expire timers and fix lint error ([7f477e3](https://github.com/steffenkoenig/sketchgit/commit/7f477e37c2e0c0284c338a1aeb8214caa630fde2))
* **canvas:** add descriptive comments to catch blocks in endpoint control methods ([95a2e7a](https://github.com/steffenkoenig/sketchgit/commit/95a2e7ad0e5aeee90ea6d78f401dc513454592d8))
* **canvas:** address code review feedback for mermaid implementation ([16dd4e9](https://github.com/steffenkoenig/sketchgit/commit/16dd4e94175056ac56c79902725231b4f46d212a))
* **canvas:** address code review issues in shape properties feature ([7c33aed](https://github.com/steffenkoenig/sketchgit/commit/7c33aed53edcf470be113faff4f078447d8219f0))
* **canvas:** address PR review – position fix, URL sanitisation, arrow rebuild, a11y, i18n ([498219d](https://github.com/steffenkoenig/sketchgit/commit/498219d140457f79c17598fce078c2e82655cae9))
* **canvas:** address review comments on endpoint controls ([d226420](https://github.com/steffenkoenig/sketchgit/commit/d22642007e9bee1f454fb5acb8cb2e8283be5754))
* **canvas:** arrow rebuild mid-drag no longer disrupts shape movement or discards in-progress arrows ([6e463b4](https://github.com/steffenkoenig/sketchgit/commit/6e463b47f9520b13204367cb1187b080eb66ff2b))
* **canvas:** Backspace/Delete deletes all selected shapes, not just one ([adefd30](https://github.com/steffenkoenig/sketchgit/commit/adefd30c22bbcc5318f5d1f64a7c76ec046707dc))
* **canvas:** cancel pending attachment rAF on snap rebuild ([#107](https://github.com/steffenkoenig/sketchgit/issues/107)) ([38deb39](https://github.com/steffenkoenig/sketchgit/commit/38deb39a388d3a70746b891921afeb369c9565f0))
* **canvas:** delete all selected objects on Backspace/Delete key ([56d9a92](https://github.com/steffenkoenig/sketchgit/commit/56d9a92a536d40b480ba8278c4a8540c595a17b2))
* **canvas:** drawing tools produce no output — unbound toJSON aborts onMouseDown ([e6c6c2f](https://github.com/steffenkoenig/sketchgit/commit/e6c6c2f156bdf36aa9c215a585f972e49e07b453))
* **canvasEngine.test:** remove unused _onBroadcastDraw destructuring ([426ec61](https://github.com/steffenkoenig/sketchgit/commit/426ec6135cf45cc957d44ae6ba1e2e70efdeb82b))
* **canvas:** exclude eraser from e.target guard and add undoStack assertion to test ([c0cfb83](https://github.com/steffenkoenig/sketchgit/commit/c0cfb83900f13a70bad4ceb410b4e8be97c5a2e0))
* **canvas:** fill-pattern on existing shapes, link save+dblclick, real sloppiness for all shapes ([1d59cbf](https://github.com/steffenkoenig/sketchgit/commit/1d59cbfd94e374bfbccc3a91df769d687bb0d41a))
* **canvas:** fill-pattern on existing shapes, link serialisation + dblclick, sloppiness for all shapes with real hand-drawn rendering ([d56a86e](https://github.com/steffenkoenig/sketchgit/commit/d56a86ef581399cf51853e15337af2ab12c59c6d))
* **canvas:** fix arrow endpoint drag by rebuilding group children in-place ([40c2767](https://github.com/steffenkoenig/sketchgit/commit/40c27677e2840a19d9a3f9156802ae56b87351ae))
* **canvas:** fix mermaid SVG size – diagrams no longer cut off ([44621fb](https://github.com/steffenkoenig/sketchgit/commit/44621fb70b99d4faf95da9b39e4bf5bf96f6196b))
* **canvas:** line, arrow, and sketch-path endpoint handles now drag correctly ([ecf5e35](https://github.com/steffenkoenig/sketchgit/commit/ecf5e35d3fd7845ab684835170e53648ca855161))
* **canvas:** merging branches empties canvas — _id never serialised in Fabric.js v7 ([16b3fe1](https://github.com/steffenkoenig/sketchgit/commit/16b3fe1e86cb05292202c5c71f1f22aca88e7e01))
* **canvas:** prevent new shape creation when interacting with existing objects while a drawing tool is active ([2c3190a](https://github.com/steffenkoenig/sketchgit/commit/2c3190a60d372662d512795e2e4a273f728165cf))
* **canvas:** repair drawing tools broken by unbound toJSON in getCanvasData() ([8a2908c](https://github.com/steffenkoenig/sketchgit/commit/8a2908c40507b109fa2972a1cd5c50d4bc45b070))
* **canvas:** resolve TypeScript build error in pen branch of onMouseUp ([b5b58b0](https://github.com/steffenkoenig/sketchgit/commit/b5b58b0bf77d37301e57496c2fad1d5ac1751223))
* **canvas:** skip new-shape creation when mouse:down hits an existing object ([eb6f543](https://github.com/steffenkoenig/sketchgit/commit/eb6f54372fa795e9ac9c9232a9b405b6260cf046))
* **canvas:** snap line endpoints for artist/cartoonist styles and track movement ([067c798](https://github.com/steffenkoenig/sketchgit/commit/067c7987c5d6c5e68bbd81b5e5eb7f4bb5903f4d))
* **canvas:** sync engine state on selection, r=3 for sharp, fill gating, opacity in arrowheads ([b2febbb](https://github.com/steffenkoenig/sketchgit/commit/b2febbba1bc7314cbe971dd194929576ebd6ac82))
* **canvas:** use preserved strokeLineCap/strokeLineJoin for curved/elbow arrows too ([29be48e](https://github.com/steffenkoenig/sketchgit/commit/29be48eb706125c12fcda63a87d5489df563ca13))
* **canvas:** use toObject() and FabricObject.customProperties to include _id in serialised JSON ([64ff493](https://github.com/steffenkoenig/sketchgit/commit/64ff493c01e1fbd1fd64d50e8a8516e11097e855))
* **ci:** add fetch-depth=0 to checkout for commitlint base SHA resolution ([97388c0](https://github.com/steffenkoenig/sketchgit/commit/97388c06b24f196ee102966a99417cc6c15c3800))
* **ci:** declare process as global to resolve no-undef lint error in browser files ([786fa0e](https://github.com/steffenkoenig/sketchgit/commit/786fa0e5dba0944163589d4c9a0daa8dfb0214b3))
* **ci:** raise commitlint header-max-length to 120, ignore Initial plan commit ([ed3c105](https://github.com/steffenkoenig/sketchgit/commit/ed3c105811b74ee065eb0be22c6089dcb7e75d25))
* **collab:** always close name modal in setName() so anonymous users can draw ([460ea4e](https://github.com/steffenkoenig/sketchgit/commit/460ea4e8ba2e16ad212270500b5b597dea77fbd7))
* **deploy:** correct tag trigger pattern to match release-please tags ([a31a1a6](https://github.com/steffenkoenig/sketchgit/commit/a31a1a6d5a0f3ffdb67019a22597a7e25b209a9c))
* **deploy:** correct workflow tag trigger to match release-please tags ([2effa16](https://github.com/steffenkoenig/sketchgit/commit/2effa16c4feccd273388b8e8cadeb309406d8248))
* **deps:** add @types/uuid to resolve TypeScript build error ([f9f5f66](https://github.com/steffenkoenig/sketchgit/commit/f9f5f66abd39164269684870cc3544da34ccdbd1))
* Dockerfile stage 1 uses npm ci --ignore-scripts to skip prisma generate ([c1463e8](https://github.com/steffenkoenig/sketchgit/commit/c1463e8e62cc08d89223ba3f773c370c302b5b4f))
* eliminate detached HEAD with branch-tip detection and auto-branch-on-draw ([2685245](https://github.com/steffenkoenig/sketchgit/commit/268524513d79b020a7b417df9b05f1ac8778c323))
* eliminate detached HEAD with branch-tip detection and auto-branch-on-draw ([e054c2d](https://github.com/steffenkoenig/sketchgit/commit/e054c2d9c8fad3b513fbf02022724265bfef6158))
* **ErrorFallback:** consistently use simple process.env check (process is global) ([6574c0e](https://github.com/steffenkoenig/sketchgit/commit/6574c0eadcf4c39099dcf95de7a147b5a2d2fcb6))
* **ErrorFallback:** remove redundant declare const process ([8e83d70](https://github.com/steffenkoenig/sketchgit/commit/8e83d702b7de531aab8a58ebd8c78f5e51aae84f))
* **ErrorFallback:** remove redundant typeof process guard and eslint-disable comment ([e25003a](https://github.com/steffenkoenig/sketchgit/commit/e25003acf325b9122a474ea650bd72cf97334cad))
* **ErrorFallback:** remove stale eslint workarounds (process is declared global) ([0e0a6bd](https://github.com/steffenkoenig/sketchgit/commit/0e0a6bd2f736d42e3b64ba454cf6363898e46e8a))
* **ErrorFallback:** revert eslint-disable and typeof guard (redundant, process is declared global) ([0d37aa7](https://github.com/steffenkoenig/sketchgit/commit/0d37aa7ce54332405ee26875cd3436228b1a6a31))
* **ErrorFallback:** simplify process guard - global process already declared via eslint config ([9a11e74](https://github.com/steffenkoenig/sketchgit/commit/9a11e74470c47b5b757c48ce0fcf4d9147b542c7))
* **ErrorFallback:** simplify process.env check - process is now a declared global ([ff36b9c](https://github.com/steffenkoenig/sketchgit/commit/ff36b9cfa077edf3187c14705247cb04000087eb))
* **errors:** address PR code review feedback ([d2bb34b](https://github.com/steffenkoenig/sketchgit/commit/d2bb34be506c0231e4db906c20d490415951b4b1))
* eslint error on process global variable ([db1bcda](https://github.com/steffenkoenig/sketchgit/commit/db1bcdaccb1b1df9f85c0bfb35851f8bda7782a3))
* **export:** bypass DB for canvas export; fix ShareModal roomId stale ref ([2ebb8a2](https://github.com/steffenkoenig/sketchgit/commit/2ebb8a255e47aa701bbe543d26f085d0f01687f2))
* **export:** fetch-based download reads live room ID; shows toast on error ([77ce248](https://github.com/steffenkoenig/sketchgit/commit/77ce248f9be6e7e1f5e7ef46e2b506a5195fc7ea))
* **export:** post endpoint with live canvas JSON bypasses DB dependency ([e152161](https://github.com/steffenkoenig/sketchgit/commit/e152161ec210f6c03e383061a442522e874d767f))
* **export:** use fabric/node entry point to fix PNG/SVG/PDF download failures ([c148571](https://github.com/steffenkoenig/sketchgit/commit/c1485713e41e42949a31b981d589318ad33f957e))
* **git:** preserve ours canvas-level properties during 3-way merge ([3cb6b4b](https://github.com/steffenkoenig/sketchgit/commit/3cb6b4bad6a9cffc96325475814734598ced322e))
* **identity:** fix savePreferences data loss, deep-link branch clobbering, and stale URL after branch restore ([3139287](https://github.com/steffenkoenig/sketchgit/commit/3139287de20dc65cfe2a4915bb1f92d5094c730f))
* implement all 11 identified bugs (BUG-001 – BUG-011) ([2c4503d](https://github.com/steffenkoenig/sketchgit/commit/2c4503de88acbeb83df2e056c37976c3d56245a8))
* implement all 11 identified bugs (BUG-001 through BUG-011) ([65d200c](https://github.com/steffenkoenig/sketchgit/commit/65d200c5af74ac4fac94227f76d87f8768d196a3))
* **lint:** fix unused variables to pass ci build ([9a7023f](https://github.com/steffenkoenig/sketchgit/commit/9a7023fdbf3cd89840776087f9cf394c6a943875))
* **lint:** process is not defined in ErrorFallback ([813ea13](https://github.com/steffenkoenig/sketchgit/commit/813ea1363629d8e5bec5c691ee8c02be1a8e5de9))
* **lint:** process is not defined in ErrorFallback ([4d12267](https://github.com/steffenkoenig/sketchgit/commit/4d1226720eed5e359d6314374158c5129174fb7f))
* localeDropdown ARIA + keyboard nav + localize all auth pages ([b0d3d22](https://github.com/steffenkoenig/sketchgit/commit/b0d3d225716ec1f172df40a72a7f97901e5d5eab))
* **merge:** add integration tests and close BUG-019 tracking ([b442bd5](https://github.com/steffenkoenig/sketchgit/commit/b442bd553e404e105f60bdeb75e637615148b8a2))
* **merge:** address 3 review comments from commit 7bd8f1a ([8f23cb1](https://github.com/steffenkoenig/sketchgit/commit/8f23cb188d934f49d94c5c8e110dd9d5759f7153))
* **merge:** address 4 review comments on canvasEngine and mergeCoordinator ([7bd8f1a](https://github.com/steffenkoenig/sketchgit/commit/7bd8f1a39783c31783251bdf0020fa4fbd671a8a))
* **merge:** pass mergedCanvasProps in MergeCoordinator and add unit test ([864a0a7](https://github.com/steffenkoenig/sketchgit/commit/864a0a755e1f48f99a79f7260bf1a24eb091eb0d))
* **merge:** use ours canvas envelope instead of base in clean 3-way merge ([374e428](https://github.com/steffenkoenig/sketchgit/commit/374e428d0aca53576ccf5031db366ac08d8f3add))
* **mobile:** guard pinch start-distance epsilon; add pinch-to-zoom tests ([79fc239](https://github.com/steffenkoenig/sketchgit/commit/79fc239be0772277ee21521508551d4222d39c88))
* PostCSS Tailwind v4, Prisma v7 adapter, coverage threshold ([2e05f9f](https://github.com/steffenkoenig/sketchgit/commit/2e05f9fad6034c7eeb2681792fcfd7a4a5a497b2))
* prevent arrow group rebuild from disrupting drag-tracking ([16c2643](https://github.com/steffenkoenig/sketchgit/commit/16c264336a078ea0be777344ca84ef97be71d722))
* prevent arrow group rebuild from disrupting drag-tracking ([862107a](https://github.com/steffenkoenig/sketchgit/commit/862107a64759c7229f408b0a39ed7c54fb3066aa))
* prevent arrow group rebuild from disrupting drag-tracking ([adf012a](https://github.com/steffenkoenig/sketchgit/commit/adf012a6541aab5e975d29c8edac2a647c4b5fb9))
* prevent infinite arrow rebuild loop when attaching arrows to shapes post-creation ([f02e88a](https://github.com/steffenkoenig/sketchgit/commit/f02e88a80ee13f22ccc947c5459dfa05fe72daa8))
* prevent infinite arrow rebuild loop when attaching arrows to shapes post-creation ([1f4df65](https://github.com/steffenkoenig/sketchgit/commit/1f4df65754ef68bf3bdcea7ccb97543387fef3d1))
* Prevent new shape creation when clicking on existing object ([#91](https://github.com/steffenkoenig/sketchgit/issues/91)) ([1ec5560](https://github.com/steffenkoenig/sketchgit/commit/1ec5560f1bb4962604dc59a2c9056907f56ac6c5))
* prevent TOCTOU race in websocket invitation handling (BUG-004) ([1ea2962](https://github.com/steffenkoenig/sketchgit/commit/1ea29620eeb12dd887dccdee594c7344d2ab6074))
* remove unused `mockPngImage` destructuring and replace `any[]` with `unknown[]` ([b92f3b2](https://github.com/steffenkoenig/sketchgit/commit/b92f3b22b6911d2ff88205226c8e6436090a94d8))
* remove unused mockPngImage destructuring and replace any[] with unknown[] ([92af785](https://github.com/steffenkoenig/sketchgit/commit/92af7853a6c1779ca3546abdf85571fa5cd1b60e))
* render topbar dropdowns via React portal so they appear above canvas ([0301268](https://github.com/steffenkoenig/sketchgit/commit/0301268bb1cf5211618a0c61dd1a3c1c75865e72))
* resolve all TypeScript errors (Zod v4 API, CanvasDelta casts, null/undefined, Buffer, resend package) ([a369cb5](https://github.com/steffenkoenig/sketchgit/commit/a369cb502f10805a2f73ac0c906a30089c8483fe))
* resolve CI TypeScript errors - Prisma v7, Fabric v7, Tailwind v4 migration; no any types ([5048a59](https://github.com/steffenkoenig/sketchgit/commit/5048a59a72db441911ae943704cc3a44bdf8e382))
* resolve process not defined in components/errors/ErrorFallback.tsx ([01bf514](https://github.com/steffenkoenig/sketchgit/commit/01bf5144203d9ef41abe95245563c48ca174ed76))
* resolve process undefined error in ErrorFallback ([7112ac0](https://github.com/steffenkoenig/sketchgit/commit/7112ac02f68df460efaf636c9ec5beceb86f58e6))
* resolve process undefined error in ErrorFallback ([fe7a11d](https://github.com/steffenkoenig/sketchgit/commit/fe7a11dba3129db925df595e8f12d3875cadca04))
* resolve room slug in export route; push undo history on object:modified ([1ec3a06](https://github.com/steffenkoenig/sketchgit/commit/1ec3a060142c003e24f0057aff39a0a3b07b4ced))
* restore allowedOrigins extraction lost during conflict resolution ([ae3572a](https://github.com/steffenkoenig/sketchgit/commit/ae3572ae7edc9cff45d3026ae8e16a974c58edd7))
* **share-links:** address all PR review comments — scope guards, fullsync filtering, error handling ([a76f1c4](https://github.com/steffenkoenig/sketchgit/commit/a76f1c4718ac07be195fc60d912b4fa7610795a4))
* **share-links:** address code review – remove test shim, fix null check, add safety docs ([4ff7d5c](https://github.com/steffenkoenig/sketchgit/commit/4ff7d5ce1a11452097d18bbc24fc169362a0dadf))
* **share-links:** resolve build type errors – RoomSummary role union, parseCookies conflict, test helper Partial type ([13af4d8](https://github.com/steffenkoenig/sketchgit/commit/13af4d8007f8d21e37ae7de259c5d9344b202d1e))
* Stop presenter mode and clear UI state on destroy ([#106](https://github.com/steffenkoenig/sketchgit/issues/106)) ([c8a9ff2](https://github.com/steffenkoenig/sketchgit/commit/c8a9ff216d44d1d49476db6bc1206e8f77e10b83))
* **test:** cast Path mock correctly to fix TS2339 type errors in CI ([9c3e545](https://github.com/steffenkoenig/sketchgit/commit/9c3e545a8840dcf20f41d5b4581a1c5a8d5c71d9))
* trigger object:modified for programmatic canvas object changes ([64e9337](https://github.com/steffenkoenig/sketchgit/commit/64e933731c8faa966d1fc37b1bfe7ced3a4ed69a))
* trigger object:modified for programmatic canvas object changes ([6c30b9a](https://github.com/steffenkoenig/sketchgit/commit/6c30b9a1d6eaea601ad020bb06faa79efda53b23))
* **types:** resolve TS7022 circular inference in resolveCommitCanvas ([dadbe4f](https://github.com/steffenkoenig/sketchgit/commit/dadbe4f84124513c42b919c18866132d4f6111eb))
* **ws:** add NEXT_PUBLIC_WS_URL support, fix logger empty-object noise, improve error handler ([c42a4c8](https://github.com/steffenkoenig/sketchgit/commit/c42a4c8075adaf9496aaca4a7d294a6ea5016b02))
* **ws:** commit logger/error improvements and /ws fallback route ([e24321d](https://github.com/steffenkoenig/sketchgit/commit/e24321d859d4141333b5d49cfe45cd84cf1febb1))


### Refactoring

* address code review feedback for P063-P071 ([2d309e9](https://github.com/steffenkoenig/sketchgit/commit/2d309e923a77369b74416c42189bdec72ec7844c))
* **auth:** create useAuthForm hook ([0357eb6](https://github.com/steffenkoenig/sketchgit/commit/0357eb6dbd862737b126d43ecf6414be812a6584))
* extract RegisterForm logic to useRegister hook ([7feae1a](https://github.com/steffenkoenig/sketchgit/commit/7feae1a13e46553c0d30ebc6accbfbd594c0c67c))
* **identity:** extract setBranchInUrl to userPreferences, cache prefs at startup, fix test mocks ([4d2b783](https://github.com/steffenkoenig/sketchgit/commit/4d2b78387bce18d4ab36a7e430e96542d0261163))
* **identity:** remove redundant nullish coalescing, rename shadowed variable ([b381e65](https://github.com/steffenkoenig/sketchgit/commit/b381e6592dd900464d4ba268970f6d6454dfba05))
* **user-repo:** remove leftover instructional comment ([fab5c7b](https://github.com/steffenkoenig/sketchgit/commit/fab5c7bd964f1a75d26b68660017d256bc5dc8b9))


### Documentation

* add GAP-016 through GAP-022 and update GAP-019 classification ([1d00dd8](https://github.com/steffenkoenig/sketchgit/commit/1d00dd8b32d1c8a81ac43c601f3c2d8846b70f7d))
* add implementation plans and fix lint errors ([361e07e](https://github.com/steffenkoenig/sketchgit/commit/361e07e1e0f08025b66188759a5ff8d0af8c1872))
* add implementation plans and fix lint errors ([3b02c44](https://github.com/steffenkoenig/sketchgit/commit/3b02c44f32eb1cca2b4e8e177d3bca31da83cf38))
* add implementation plans for critical next steps ([1d4949f](https://github.com/steffenkoenig/sketchgit/commit/1d4949ff185c286f00136c55d664e334c9036e50))
* add implementation plans for platform improvements ([9d2f9e0](https://github.com/steffenkoenig/sketchgit/commit/9d2f9e069fb455160a543983b2631972003f8e9c))
* add optimization proposals P011–P018 and update proposals_summary.md ([059a096](https://github.com/steffenkoenig/sketchgit/commit/059a0965895791b937affa4ac48e7dd303af1896))
* add optimization proposals P019–P028 and update proposals_summary.md ([0bbd8e7](https://github.com/steffenkoenig/sketchgit/commit/0bbd8e77a8baf0ce61eee74989ab5f5dd8dee0b1))
* add optimization proposals P029-P036 and update proposals_summary.md ([fe0a1d1](https://github.com/steffenkoenig/sketchgit/commit/fe0a1d1340cdbc7a1c9d0cff0bd6eb174a464d58))
* add optimization proposals P037-P045 and update proposals_summary.md ([d4d8294](https://github.com/steffenkoenig/sketchgit/commit/d4d8294088150e897d92eba55fe71a62a617ebad))
* add optimization proposals P046-P051 and update proposals_summary.md ([f2b5611](https://github.com/steffenkoenig/sketchgit/commit/f2b5611d8d8047cf966443bb2a2f86bda7c0e9b7))
* add optimization proposals P052-P057 and update proposals_summary.md ([23e42b1](https://github.com/steffenkoenig/sketchgit/commit/23e42b1c5b6fdd649601c28536d519b716b87b80))
* add optimization proposals P079–P080 (peer branch visibility, presenter mode) ([78184a1](https://github.com/steffenkoenig/sketchgit/commit/78184a1325e051c0fa036f213881e76780312eca))
* add optimization proposals P081–P090 and update proposals_summary.md ([fdcf249](https://github.com/steffenkoenig/sketchgit/commit/fdcf2496a2971e1550237bd462f6d46d66f31fe2))
* add optimization proposals P081–P090 and update proposals_summary.md ([9943215](https://github.com/steffenkoenig/sketchgit/commit/9943215b08650805e0d408c92c2ffd770eeff789))
* add P080 Presenter Mode proposal and update proposals_summary.md ([b8479b5](https://github.com/steffenkoenig/sketchgit/commit/b8479b5a609ac443f1d8d1e6431ebaefe9827bea))
* add P091 granular share-links proposal ([f29eab1](https://github.com/steffenkoenig/sketchgit/commit/f29eab18ceadc0289ff10bbeb50e2a580ac8f33b))
* add plans and fix lint warnings in tests and canvas engine ([771d592](https://github.com/steffenkoenig/sketchgit/commit/771d5922e36068547911521fd30251cf9da77acd))
* add plans and fix lint warnings in tests and canvas engine ([86f8e86](https://github.com/steffenkoenig/sketchgit/commit/86f8e86a33e1daa4ff687db4cb8b33f9a6238589))
* add proposals P058-P068 and update proposals_summary.md ([d04c257](https://github.com/steffenkoenig/sketchgit/commit/d04c257d306452665685c037eeadb2b32e8cb0ca))
* **bugs:** add bug scan reports BUG-001 through BUG-004 ([d1c8b05](https://github.com/steffenkoenig/sketchgit/commit/d1c8b05ea733dafc24aadde78546ba28e1d0f838))
* **bugs:** add BUG-012 undo saves post-transform state in canvasEngine ([643687d](https://github.com/steffenkoenig/sketchgit/commit/643687d31954cb5abb2d6878cbc4f3e2138e8bd5))
* **bugs:** add BUG-013 and BUG-014 from third scan pass ([32186e7](https://github.com/steffenkoenig/sketchgit/commit/32186e7e56c4f5c30052822f1989a0071cb223b3))
* **bugs:** add BUG-015 and BUG-016 from fourth scan pass ([444588b](https://github.com/steffenkoenig/sketchgit/commit/444588b496d4d49b38082858f8d93e5c797980b7))
* **bugs:** add BUG-017, BUG-018, BUG-019 from fifth scan pass ([c79f42f](https://github.com/steffenkoenig/sketchgit/commit/c79f42ffa0ab926de65e37c2a83d0445f4f93894))
* **bugs:** add second-pass bug reports BUG-005 through BUG-008 ([cd243e0](https://github.com/steffenkoenig/sketchgit/commit/cd243e08e99cfd9a2b1a06cc543dc157f8813ab1))
* **bugs:** archive fixed reports to done/ and restructure bug_summary.md ([4cfd694](https://github.com/steffenkoenig/sketchgit/commit/4cfd694ce73a684957f7def550e59a0e4cb34112))
* **bugs:** move BUG-001–011 to done/ and rewrite bug_summary.md with Fixed/Open split ([e91c6e7](https://github.com/steffenkoenig/sketchgit/commit/e91c6e7819a01ac3a67042e128f8223da91db7f6))
* **bugs:** third-pass scan — BUG-009 through BUG-011 ([4df4714](https://github.com/steffenkoenig/sketchgit/commit/4df47147268fa1abd6c751762631f72cdbb0089a))
* create German/EU compliance gap documents in reports/gaps/ ([3ec393f](https://github.com/steffenkoenig/sketchgit/commit/3ec393f340f830e7a40fa09ad37686380f59e22a))
* fix linting errors for unused vars in tests and canvas engine ([d4ebf4b](https://github.com/steffenkoenig/sketchgit/commit/d4ebf4bcd9abdfe547a290765279f96dd778e359))
* fix linting errors for unused vars in tests and canvas engine ([9d2b367](https://github.com/steffenkoenig/sketchgit/commit/9d2b367cbf4c69d9ceda3e3f5dfd1287ed3e845f))
* fix linting errors for unused vars in tests and canvas engine ([894e200](https://github.com/steffenkoenig/sketchgit/commit/894e2001cb05e7fa54da871a6993949db5a10970))
* German/EU compliance gap analysis – GAP-016 through GAP-022 + GAP-019 classification ([6f9316e](https://github.com/steffenkoenig/sketchgit/commit/6f9316e426c7aef759a4acdbac1802d689da8373))
* **plan:** address review comment on license check script ([9f25a70](https://github.com/steffenkoenig/sketchgit/commit/9f25a70ca20d832a701849fae3f8609b6ab865bb))
* **proposals:** address PR review comments ([018c5d0](https://github.com/steffenkoenig/sketchgit/commit/018c5d0d66798957fc45ea586ee49f980f203c47))
* update README to reflect current app state ([326c732](https://github.com/steffenkoenig/sketchgit/commit/326c73284dec5086ab6b24af285934fcbc6db2d5))
* update README to reflect current app state ([38e1b2d](https://github.com/steffenkoenig/sketchgit/commit/38e1b2d12714fbe565a5276d83ccb5b64f3e4a96))

## [0.4.0](https://github.com/steffenkoenig/sketchgit/compare/sketchgit-next-v0.3.0...sketchgit-next-v0.4.0) (2026-05-27)


### Features

* [milestone P011] Optimize database queries ([32cf6a5](https://github.com/steffenkoenig/sketchgit/commit/32cf6a5f28aadd62143ee3a813b4e550d7c3843b))
* [milestone P011] Optimize database queries ([a34e0b5](https://github.com/steffenkoenig/sketchgit/commit/a34e0b50dd92f60f7e76a8f393d023c09abba145))
* Add React Error Boundaries for Graceful UI Failure Isolation (P081) ([45bb296](https://github.com/steffenkoenig/sketchgit/commit/45bb29617608919f73403e889dcf5aa6d4cefa7e))
* Add React Error Boundaries for Graceful UI Failure Isolation (P081) ([175585a](https://github.com/steffenkoenig/sketchgit/commit/175585aee4329cef080d3194f9e3d2f774e272d5))
* **canvas:** add doodle style for hand-drawn pen look ([c874340](https://github.com/steffenkoenig/sketchgit/commit/c87434073283cb39ced3e5c04c0ee97075f10a62))
* **canvas:** add extended shape properties for drawing tools ([be749aa](https://github.com/steffenkoenig/sketchgit/commit/be749aac8965e8f0bd9b95827e6f5e12fb1a49c8))
* **canvas:** add mermaid diagram support with line-by-line merge diff ([d495f35](https://github.com/steffenkoenig/sketchgit/commit/d495f35de0cc9727862a1db928f8c48f698766e9))
* **canvas:** address review feedback — closest-snap, Path reSnap, selection restore, rAF throttle, MERGE_PROPS ([96a5f55](https://github.com/steffenkoenig/sketchgit/commit/96a5f5503303537e22f15d60b7c0b3bb75055f37))
* **canvas:** doodle style + rounded corners for all sketch styles ([5f7cbdc](https://github.com/steffenkoenig/sketchgit/commit/5f7cbdce076f55d738d65371a8cc8d3b197cde11))
* **canvas:** link line/arrow endpoints to shapes so they follow when moved ([7906b49](https://github.com/steffenkoenig/sketchgit/commit/7906b49f320338cd1328ab12503911053c6b02f9))
* **canvas:** Mermaid diagram support with line-by-line merge diffing and per-line conflict UI ([2e9b72f](https://github.com/steffenkoenig/sketchgit/commit/2e9b72f65d3f0fa1b99b2788578194524827cb55))
* **canvas:** move shape settings to contextual properties panel ([f305fde](https://github.com/steffenkoenig/sketchgit/commit/f305fde799de316974aec631dab373c0b9c5952b))
* **canvas:** replace rectangular selection box with endpoint handles for lines and arrows ([f19f053](https://github.com/steffenkoenig/sketchgit/commit/f19f0534a5f42ca23951959ac2ab05c8809d7e94))
* **canvas:** rounded corners for artist, cartoonist, and doodle styles ([9d82cca](https://github.com/steffenkoenig/sketchgit/commit/9d82ccaa82187cd6797e4fcd5cd780204f25499a))
* **canvas:** snap existing lines/arrows to shapes when moved (object:modified) ([fb25217](https://github.com/steffenkoenig/sketchgit/commit/fb25217c1398f375dd2aa256f98d5919fa13a825))
* **canvas:** snap line/arrow endpoints to shape borders not just centers ([75ed67d](https://github.com/steffenkoenig/sketchgit/commit/75ed67dd09693320c6561fab2521dfc0674a27ac))
* **canvas:** snap/attach existing lines and arrows to shapes after creation ([f48d352](https://github.com/steffenkoenig/sketchgit/commit/f48d352c0b890e10c6284f0c18535ac96a6e31b6))
* **merge:** show individual conflicting mermaid lines in conflict UI ([439d062](https://github.com/steffenkoenig/sketchgit/commit/439d0622a47ac3c0b43bad44fadede13d9a44308))
* migrate client events from WebSocket to REST API (P-REST) ([baff39c](https://github.com/steffenkoenig/sketchgit/commit/baff39c0dd6edb08d717bba7a5210d1e8995e780))
* REST-based event architecture — WebSocket becomes receive-only ([6e63ec9](https://github.com/steffenkoenig/sketchgit/commit/6e63ec9c24870221bbe9ea7a0761d7938c751196))


### Bug Fixes

* 'process' is not defined error in ErrorFallback.tsx ([76eea29](https://github.com/steffenkoenig/sketchgit/commit/76eea29e7d71c89837bb8739871afd3b8670a963))
* address code review issues (wsClientId guard, object-lock color dedup, validation logger) ([9c01746](https://github.com/steffenkoenig/sketchgit/commit/9c01746a2b180278aa9d239a7b8188ffec49486f))
* apply fill on toggleFill, add strokeUniform to prevent scaling ([02f7d69](https://github.com/steffenkoenig/sketchgit/commit/02f7d69da362d6dd5686a085f7700424c23ec9aa))
* apply open redirect protection to useRegister hook and revert next-env.d.ts ([c6cd52e](https://github.com/steffenkoenig/sketchgit/commit/c6cd52ec72fef6bd5859e91550e476606bd6a951))
* background fill not applied on toggle; stroke width scales on resize ([4608a28](https://github.com/steffenkoenig/sketchgit/commit/4608a28450ae463691e2b9abdb25923dc3b1bc34))
* **build:** dynamic import canvasRenderer to prevent fabric/node at build time ([b8d4479](https://github.com/steffenkoenig/sketchgit/commit/b8d44798993b6b1b79a0ae18bc53f3f964df6b15))
* **build:** move ExportQuerySchema to break canvasRenderer build-time dependency chain ([f98acf7](https://github.com/steffenkoenig/sketchgit/commit/f98acf77c66197f514994d2203458352288ab1f2))
* **build:** restore roomId for ShareModal using window.location.search on open ([c0d9544](https://github.com/steffenkoenig/sketchgit/commit/c0d9544182062db4857b1e0f77d5e1848d5c252f))
* cancel lock-expire timers and fix lint error ([7f477e3](https://github.com/steffenkoenig/sketchgit/commit/7f477e37c2e0c0284c338a1aeb8214caa630fde2))
* **canvas:** add descriptive comments to catch blocks in endpoint control methods ([95a2e7a](https://github.com/steffenkoenig/sketchgit/commit/95a2e7ad0e5aeee90ea6d78f401dc513454592d8))
* **canvas:** address code review feedback for mermaid implementation ([16dd4e9](https://github.com/steffenkoenig/sketchgit/commit/16dd4e94175056ac56c79902725231b4f46d212a))
* **canvas:** address code review issues in shape properties feature ([7c33aed](https://github.com/steffenkoenig/sketchgit/commit/7c33aed53edcf470be113faff4f078447d8219f0))
* **canvas:** address PR review – position fix, URL sanitisation, arrow rebuild, a11y, i18n ([498219d](https://github.com/steffenkoenig/sketchgit/commit/498219d140457f79c17598fce078c2e82655cae9))
* **canvas:** address review comments on endpoint controls ([d226420](https://github.com/steffenkoenig/sketchgit/commit/d22642007e9bee1f454fb5acb8cb2e8283be5754))
* **canvas:** arrow rebuild mid-drag no longer disrupts shape movement or discards in-progress arrows ([6e463b4](https://github.com/steffenkoenig/sketchgit/commit/6e463b47f9520b13204367cb1187b080eb66ff2b))
* **canvas:** Backspace/Delete deletes all selected shapes, not just one ([adefd30](https://github.com/steffenkoenig/sketchgit/commit/adefd30c22bbcc5318f5d1f64a7c76ec046707dc))
* **canvas:** cancel pending attachment rAF on snap rebuild ([#107](https://github.com/steffenkoenig/sketchgit/issues/107)) ([38deb39](https://github.com/steffenkoenig/sketchgit/commit/38deb39a388d3a70746b891921afeb369c9565f0))
* **canvas:** delete all selected objects on Backspace/Delete key ([56d9a92](https://github.com/steffenkoenig/sketchgit/commit/56d9a92a536d40b480ba8278c4a8540c595a17b2))
* **canvasEngine.test:** remove unused _onBroadcastDraw destructuring ([426ec61](https://github.com/steffenkoenig/sketchgit/commit/426ec6135cf45cc957d44ae6ba1e2e70efdeb82b))
* **canvas:** exclude eraser from e.target guard and add undoStack assertion to test ([c0cfb83](https://github.com/steffenkoenig/sketchgit/commit/c0cfb83900f13a70bad4ceb410b4e8be97c5a2e0))
* **canvas:** fill-pattern on existing shapes, link save+dblclick, real sloppiness for all shapes ([1d59cbf](https://github.com/steffenkoenig/sketchgit/commit/1d59cbfd94e374bfbccc3a91df769d687bb0d41a))
* **canvas:** fill-pattern on existing shapes, link serialisation + dblclick, sloppiness for all shapes with real hand-drawn rendering ([d56a86e](https://github.com/steffenkoenig/sketchgit/commit/d56a86ef581399cf51853e15337af2ab12c59c6d))
* **canvas:** fix arrow endpoint drag by rebuilding group children in-place ([40c2767](https://github.com/steffenkoenig/sketchgit/commit/40c27677e2840a19d9a3f9156802ae56b87351ae))
* **canvas:** fix mermaid SVG size – diagrams no longer cut off ([44621fb](https://github.com/steffenkoenig/sketchgit/commit/44621fb70b99d4faf95da9b39e4bf5bf96f6196b))
* **canvas:** line, arrow, and sketch-path endpoint handles now drag correctly ([ecf5e35](https://github.com/steffenkoenig/sketchgit/commit/ecf5e35d3fd7845ab684835170e53648ca855161))
* **canvas:** prevent new shape creation when interacting with existing objects while a drawing tool is active ([2c3190a](https://github.com/steffenkoenig/sketchgit/commit/2c3190a60d372662d512795e2e4a273f728165cf))
* **canvas:** skip new-shape creation when mouse:down hits an existing object ([eb6f543](https://github.com/steffenkoenig/sketchgit/commit/eb6f54372fa795e9ac9c9232a9b405b6260cf046))
* **canvas:** snap line endpoints for artist/cartoonist styles and track movement ([067c798](https://github.com/steffenkoenig/sketchgit/commit/067c7987c5d6c5e68bbd81b5e5eb7f4bb5903f4d))
* **canvas:** sync engine state on selection, r=3 for sharp, fill gating, opacity in arrowheads ([b2febbb](https://github.com/steffenkoenig/sketchgit/commit/b2febbba1bc7314cbe971dd194929576ebd6ac82))
* **canvas:** use preserved strokeLineCap/strokeLineJoin for curved/elbow arrows too ([29be48e](https://github.com/steffenkoenig/sketchgit/commit/29be48eb706125c12fcda63a87d5489df563ca13))
* **ci:** declare process as global to resolve no-undef lint error in browser files ([786fa0e](https://github.com/steffenkoenig/sketchgit/commit/786fa0e5dba0944163589d4c9a0daa8dfb0214b3))
* **ErrorFallback:** consistently use simple process.env check (process is global) ([6574c0e](https://github.com/steffenkoenig/sketchgit/commit/6574c0eadcf4c39099dcf95de7a147b5a2d2fcb6))
* **ErrorFallback:** remove redundant declare const process ([8e83d70](https://github.com/steffenkoenig/sketchgit/commit/8e83d702b7de531aab8a58ebd8c78f5e51aae84f))
* **ErrorFallback:** remove redundant typeof process guard and eslint-disable comment ([e25003a](https://github.com/steffenkoenig/sketchgit/commit/e25003acf325b9122a474ea650bd72cf97334cad))
* **ErrorFallback:** remove stale eslint workarounds (process is declared global) ([0e0a6bd](https://github.com/steffenkoenig/sketchgit/commit/0e0a6bd2f736d42e3b64ba454cf6363898e46e8a))
* **ErrorFallback:** revert eslint-disable and typeof guard (redundant, process is declared global) ([0d37aa7](https://github.com/steffenkoenig/sketchgit/commit/0d37aa7ce54332405ee26875cd3436228b1a6a31))
* **ErrorFallback:** simplify process guard - global process already declared via eslint config ([9a11e74](https://github.com/steffenkoenig/sketchgit/commit/9a11e74470c47b5b757c48ce0fcf4d9147b542c7))
* **ErrorFallback:** simplify process.env check - process is now a declared global ([ff36b9c](https://github.com/steffenkoenig/sketchgit/commit/ff36b9cfa077edf3187c14705247cb04000087eb))
* **errors:** address PR code review feedback ([d2bb34b](https://github.com/steffenkoenig/sketchgit/commit/d2bb34be506c0231e4db906c20d490415951b4b1))
* eslint error on process global variable ([db1bcda](https://github.com/steffenkoenig/sketchgit/commit/db1bcdaccb1b1df9f85c0bfb35851f8bda7782a3))
* **export:** bypass DB for canvas export; fix ShareModal roomId stale ref ([2ebb8a2](https://github.com/steffenkoenig/sketchgit/commit/2ebb8a255e47aa701bbe543d26f085d0f01687f2))
* **export:** fetch-based download reads live room ID; shows toast on error ([77ce248](https://github.com/steffenkoenig/sketchgit/commit/77ce248f9be6e7e1f5e7ef46e2b506a5195fc7ea))
* **export:** post endpoint with live canvas JSON bypasses DB dependency ([e152161](https://github.com/steffenkoenig/sketchgit/commit/e152161ec210f6c03e383061a442522e874d767f))
* **export:** use fabric/node entry point to fix PNG/SVG/PDF download failures ([c148571](https://github.com/steffenkoenig/sketchgit/commit/c1485713e41e42949a31b981d589318ad33f957e))
* **lint:** fix unused variables to pass ci build ([9a7023f](https://github.com/steffenkoenig/sketchgit/commit/9a7023fdbf3cd89840776087f9cf394c6a943875))
* **lint:** process is not defined in ErrorFallback ([813ea13](https://github.com/steffenkoenig/sketchgit/commit/813ea1363629d8e5bec5c691ee8c02be1a8e5de9))
* **lint:** process is not defined in ErrorFallback ([4d12267](https://github.com/steffenkoenig/sketchgit/commit/4d1226720eed5e359d6314374158c5129174fb7f))
* **merge:** address 3 review comments from commit 7bd8f1a ([8f23cb1](https://github.com/steffenkoenig/sketchgit/commit/8f23cb188d934f49d94c5c8e110dd9d5759f7153))
* **merge:** address 4 review comments on canvasEngine and mergeCoordinator ([7bd8f1a](https://github.com/steffenkoenig/sketchgit/commit/7bd8f1a39783c31783251bdf0020fa4fbd671a8a))
* prevent arrow group rebuild from disrupting drag-tracking ([16c2643](https://github.com/steffenkoenig/sketchgit/commit/16c264336a078ea0be777344ca84ef97be71d722))
* prevent arrow group rebuild from disrupting drag-tracking ([862107a](https://github.com/steffenkoenig/sketchgit/commit/862107a64759c7229f408b0a39ed7c54fb3066aa))
* prevent arrow group rebuild from disrupting drag-tracking ([adf012a](https://github.com/steffenkoenig/sketchgit/commit/adf012a6541aab5e975d29c8edac2a647c4b5fb9))
* prevent infinite arrow rebuild loop when attaching arrows to shapes post-creation ([f02e88a](https://github.com/steffenkoenig/sketchgit/commit/f02e88a80ee13f22ccc947c5459dfa05fe72daa8))
* prevent infinite arrow rebuild loop when attaching arrows to shapes post-creation ([1f4df65](https://github.com/steffenkoenig/sketchgit/commit/1f4df65754ef68bf3bdcea7ccb97543387fef3d1))
* Prevent new shape creation when clicking on existing object ([#91](https://github.com/steffenkoenig/sketchgit/issues/91)) ([1ec5560](https://github.com/steffenkoenig/sketchgit/commit/1ec5560f1bb4962604dc59a2c9056907f56ac6c5))
* prevent TOCTOU race in websocket invitation handling (BUG-004) ([1ea2962](https://github.com/steffenkoenig/sketchgit/commit/1ea29620eeb12dd887dccdee594c7344d2ab6074))
* resolve process not defined in components/errors/ErrorFallback.tsx ([01bf514](https://github.com/steffenkoenig/sketchgit/commit/01bf5144203d9ef41abe95245563c48ca174ed76))
* resolve process undefined error in ErrorFallback ([7112ac0](https://github.com/steffenkoenig/sketchgit/commit/7112ac02f68df460efaf636c9ec5beceb86f58e6))
* resolve process undefined error in ErrorFallback ([fe7a11d](https://github.com/steffenkoenig/sketchgit/commit/fe7a11dba3129db925df595e8f12d3875cadca04))
* restore allowedOrigins extraction lost during conflict resolution ([ae3572a](https://github.com/steffenkoenig/sketchgit/commit/ae3572ae7edc9cff45d3026ae8e16a974c58edd7))
* Stop presenter mode and clear UI state on destroy ([#106](https://github.com/steffenkoenig/sketchgit/issues/106)) ([c8a9ff2](https://github.com/steffenkoenig/sketchgit/commit/c8a9ff216d44d1d49476db6bc1206e8f77e10b83))
* **test:** cast Path mock correctly to fix TS2339 type errors in CI ([9c3e545](https://github.com/steffenkoenig/sketchgit/commit/9c3e545a8840dcf20f41d5b4581a1c5a8d5c71d9))
* trigger object:modified for programmatic canvas object changes ([64e9337](https://github.com/steffenkoenig/sketchgit/commit/64e933731c8faa966d1fc37b1bfe7ced3a4ed69a))
* trigger object:modified for programmatic canvas object changes ([6c30b9a](https://github.com/steffenkoenig/sketchgit/commit/6c30b9a1d6eaea601ad020bb06faa79efda53b23))


### Refactoring

* **auth:** create useAuthForm hook ([0357eb6](https://github.com/steffenkoenig/sketchgit/commit/0357eb6dbd862737b126d43ecf6414be812a6584))
* extract RegisterForm logic to useRegister hook ([7feae1a](https://github.com/steffenkoenig/sketchgit/commit/7feae1a13e46553c0d30ebc6accbfbd594c0c67c))
* **user-repo:** remove leftover instructional comment ([fab5c7b](https://github.com/steffenkoenig/sketchgit/commit/fab5c7bd964f1a75d26b68660017d256bc5dc8b9))


### Documentation

* add implementation plans and fix lint errors ([361e07e](https://github.com/steffenkoenig/sketchgit/commit/361e07e1e0f08025b66188759a5ff8d0af8c1872))
* add implementation plans and fix lint errors ([3b02c44](https://github.com/steffenkoenig/sketchgit/commit/3b02c44f32eb1cca2b4e8e177d3bca31da83cf38))
* add implementation plans for critical next steps ([1d4949f](https://github.com/steffenkoenig/sketchgit/commit/1d4949ff185c286f00136c55d664e334c9036e50))
* add implementation plans for platform improvements ([9d2f9e0](https://github.com/steffenkoenig/sketchgit/commit/9d2f9e069fb455160a543983b2631972003f8e9c))
* add plans and fix lint warnings in tests and canvas engine ([771d592](https://github.com/steffenkoenig/sketchgit/commit/771d5922e36068547911521fd30251cf9da77acd))
* add plans and fix lint warnings in tests and canvas engine ([86f8e86](https://github.com/steffenkoenig/sketchgit/commit/86f8e86a33e1daa4ff687db4cb8b33f9a6238589))
* fix linting errors for unused vars in tests and canvas engine ([d4ebf4b](https://github.com/steffenkoenig/sketchgit/commit/d4ebf4bcd9abdfe547a290765279f96dd778e359))
* fix linting errors for unused vars in tests and canvas engine ([9d2b367](https://github.com/steffenkoenig/sketchgit/commit/9d2b367cbf4c69d9ceda3e3f5dfd1287ed3e845f))
* fix linting errors for unused vars in tests and canvas engine ([894e200](https://github.com/steffenkoenig/sketchgit/commit/894e2001cb05e7fa54da871a6993949db5a10970))
* **plan:** address review comment on license check script ([9f25a70](https://github.com/steffenkoenig/sketchgit/commit/9f25a70ca20d832a701849fae3f8609b6ab865bb))
* **proposals:** address PR review comments ([018c5d0](https://github.com/steffenkoenig/sketchgit/commit/018c5d0d66798957fc45ea586ee49f980f203c47))

## [0.3.0](https://github.com/steffenkoenig/sketchgit/compare/sketchgit-next-v0.2.0...sketchgit-next-v0.3.0) (2026-03-14)


### Features

* **collab:** generate random UUID room ID for first-time visitors ([fe3964d](https://github.com/steffenkoenig/sketchgit/commit/fe3964deee505f47d4945a1943d79c17586a3697))
* export dropdown, locale dropdown, topbar SVG icons ([fee444a](https://github.com/steffenkoenig/sketchgit/commit/fee444ad1a094f2037d04c8da48ebb9ea2c352db))
* generate random UUID room ID for first-time visitors + fix TS build ([413a701](https://github.com/steffenkoenig/sketchgit/commit/413a7018ca02cd4f7236f4f03d3e405f48a5883a))
* Topbar export dropdown, language dropdown, and SVG icons — with portal fix for canvas overlap ([27082ef](https://github.com/steffenkoenig/sketchgit/commit/27082efca0133fcbca2647aa96066ae1c25c8806))


### Bug Fixes

* add loadLastRoomId to userPreferences mock in app.test.ts ([f0171f5](https://github.com/steffenkoenig/sketchgit/commit/f0171f5f6f82ff2a76c364beb0061bffe4ee8199))
* address PR review - uuid in deps, loadLastRoomId helper, test fixes ([25056ed](https://github.com/steffenkoenig/sketchgit/commit/25056edfae6d06cb8b8f30cc3b0f570bc7d4dae0))
* **deps:** add @types/uuid to resolve TypeScript build error ([f9f5f66](https://github.com/steffenkoenig/sketchgit/commit/f9f5f66abd39164269684870cc3544da34ccdbd1))
* localeDropdown ARIA + keyboard nav + localize all auth pages ([b0d3d22](https://github.com/steffenkoenig/sketchgit/commit/b0d3d225716ec1f172df40a72a7f97901e5d5eab))
* render topbar dropdowns via React portal so they appear above canvas ([0301268](https://github.com/steffenkoenig/sketchgit/commit/0301268bb1cf5211618a0c61dd1a3c1c75865e72))

## [0.2.0](https://github.com/steffenkoenig/sketchgit/compare/sketchgit-next-v1.1.0...sketchgit-next-v1.2.0) (2026-03-13)


### Features

* **share-links:** add sharing UI — topbar button + commit popup action (P091) ([ba28de9](https://github.com/steffenkoenig/sketchgit/commit/ba28de93027c2094c943315d491ffac9975874d7))


### Bug Fixes

* bring branch coverage above 69% threshold ([245d435](https://github.com/steffenkoenig/sketchgit/commit/245d43569089b39cb2c625db9cfe4712fdb63716))
* bring branch coverage above 69% threshold ([3b79846](https://github.com/steffenkoenig/sketchgit/commit/3b79846aa498f137820a3adf300b73ff59d941e0))
* **deploy:** correct tag trigger pattern to match release-please tags ([a31a1a6](https://github.com/steffenkoenig/sketchgit/commit/a31a1a6d5a0f3ffdb67019a22597a7e25b209a9c))
* **deploy:** correct workflow tag trigger to match release-please tags ([2effa16](https://github.com/steffenkoenig/sketchgit/commit/2effa16c4feccd273388b8e8cadeb309406d8248))
* remove unused `mockPngImage` destructuring and replace `any[]` with `unknown[]` ([b92f3b2](https://github.com/steffenkoenig/sketchgit/commit/b92f3b22b6911d2ff88205226c8e6436090a94d8))
* remove unused mockPngImage destructuring and replace any[] with unknown[] ([92af785](https://github.com/steffenkoenig/sketchgit/commit/92af7853a6c1779ca3546abdf85571fa5cd1b60e))
* **share-links:** address all PR review comments — scope guards, fullsync filtering, error handling ([a76f1c4](https://github.com/steffenkoenig/sketchgit/commit/a76f1c4718ac07be195fc60d912b4fa7610795a4))

## [0.1.0](https://github.com/steffenkoenig/sketchgit/compare/sketchgit-next-v1.0.0...sketchgit-next-v1.1.0) (2026-03-13)


### Features

* add bug-scanner Copilot Coding Agent with scan and write-report skills ([431e880](https://github.com/steffenkoenig/sketchgit/commit/431e880664586ca016ac8b443a3ec3b99cc85619))
* add bug-scanner Copilot Coding Agent with scan and write-report skills ([ba6f1fc](https://github.com/steffenkoenig/sketchgit/commit/ba6f1fc75c28f74d1e8cd83b784a1382befa9509))
* automatic commit messages and branch names with auto-commit on branch creation ([d521efa](https://github.com/steffenkoenig/sketchgit/commit/d521efa337a04dd28b8b43d7cac5af82df3cc009))
* automatic commit messages and branch names with auto-commit on branch creation ([0eb0568](https://github.com/steffenkoenig/sketchgit/commit/0eb0568798966cc8919cbb21442d7caffdb616a3))
* **deploy:** push to GHCR with SHA tag and update k8s manifest via GitOps ([2c6cd44](https://github.com/steffenkoenig/sketchgit/commit/2c6cd440587947963fe5498e8d7a25b2ec0aff91))
* **identity:** persist user name, room and branch in localStorage for anonymous users ([853015f](https://github.com/steffenkoenig/sketchgit/commit/853015f917526f94f0429235e600ee9b3e304d42))
* **identity:** persist user name, room, and branch in localStorage for anonymous users ([a818239](https://github.com/steffenkoenig/sketchgit/commit/a8182396daa1bd7f7dcdd0c6420931e482843a02))
* implement P003 persistence (PostgreSQL+Prisma) and P007 auth/authz (anonymous + optional accounts) ([7105dbd](https://github.com/steffenkoenig/sketchgit/commit/7105dbdc56e6636213de75a9d69e6e9310f6f645))
* implement P017 (coordinator decomposition), P026 (Dockerfile), P028 (expanded tests)" ([75d835d](https://github.com/steffenkoenig/sketchgit/commit/75d835de2b9c0fc16160e975da70f351d5db040c))
* implement P021 (React perf), P024 (timeline virtualization), P025 (accessibility) ([5f29af2](https://github.com/steffenkoenig/sketchgit/commit/5f29af2558ae9034a05acbdfd6eb84551207e22c))
* implement P022 (canvas perf) and P012 (Redis pub/sub) — all proposals complete ([ed2b457](https://github.com/steffenkoenig/sketchgit/commit/ed2b457402e440013506772fe50ae072562f3ef7))
* implement P054 (constant-time auth), P042 (no-floating-promises ESLint), P044 (presence debouncing)" ([157821d](https://github.com/steffenkoenig/sketchgit/commit/157821d27f3da052cb9f98735c78fa1a124809e6))
* implement P059 P058 P065 P073 P062 – WS compression, bundle analysis, Argon2id, WS batching, OpenAPI ([e484de4](https://github.com/steffenkoenig/sketchgit/commit/e484de45dc369d2df87b4ea3d780db448a5fca21))
* implement P063 P064 P068 P070 P071 ([8f1a901](https://github.com/steffenkoenig/sketchgit/commit/8f1a9013fdac71997376f3bf8cac8779e1286c2e))
* implement P069 room capacity, P072 security.txt/robots.txt, P077 test factories" ([b49055e](https://github.com/steffenkoenig/sketchgit/commit/b49055e5840a13c159dfa9b46c101b77cb67989d))
* implement P076 P079 P075 P067 P080 – PDF export, peer branches, Redis HA, object locking, presenter mode ([84cde5d](https://github.com/steffenkoenig/sketchgit/commit/84cde5d8934db5239a9342014feb9a59b40dd1a0))
* implement P078 P074 P066 – dark/light theme, activity feed, invitation tokens ([dd6094d](https://github.com/steffenkoenig/sketchgit/commit/dd6094d8c6b75e4a29fe0383265e9a23cc642fc3))
* **infra:** add k8s manifests for microk8s/ArgoCD deployment ([d24874b](https://github.com/steffenkoenig/sketchgit/commit/d24874b6cc1c742852878cfafc74c9d76a0d9f52))
* **infra:** k8s manifests for microk8s/ArgoCD + GHCR image pipeline with SHA tagging ([793487b](https://github.com/steffenkoenig/sketchgit/commit/793487b89455d59ac5283eb9561f56d92055ba02))
* **mobile:** responsive topbar scroll, timeline vertical scroll, canvas pinch-to-zoom, viewport meta ([86a2182](https://github.com/steffenkoenig/sketchgit/commit/86a2182653bc4d581b5709b6f994f2194647b86e))
* **mobile:** responsive topbar, timeline vertical scroll, canvas pinch-to-zoom ([e1bce1c](https://github.com/steffenkoenig/sketchgit/commit/e1bce1ca04cf9645d42495cca7a187b715ccb14e))
* P001 module decomposition + P004 WebSocket reconnection resilience ([13a148e](https://github.com/steffenkoenig/sketchgit/commit/13a148e49ef49cdb251f2145214487620895690d))
* PDF export, cross-branch peer presence, Redis HA modes, canvas object locking, presenter mode ([53f4b97](https://github.com/steffenkoenig/sketchgit/commit/53f4b977dd62c98a3da33c245a605402a221025d))


### Bug Fixes

* 304 ordering, PDF determinism, invitation race, DUMMY_HASH, strokeWidth, husky ([e5254f5](https://github.com/steffenkoenig/sketchgit/commit/e5254f504c1647929d35a9125b134032f4a36cc2))
* add @swc/helpers override to sync package-lock.json for CI ([bab9c0b](https://github.com/steffenkoenig/sketchgit/commit/bab9c0bf6b5c295d84d079284042bb5ba762c780))
* add postinstall script to run prisma generate after npm ci ([a868484](https://github.com/steffenkoenig/sketchgit/commit/a8684848af8c039659767c5b9d31b79c01540531))
* add public/.gitkeep so Docker COPY /app/public succeeds ([325d948](https://github.com/steffenkoenig/sketchgit/commit/325d948562b03d693a30fbde6a336103e41f8cdf))
* address all 9 review comments (aria-pressed, Redis dupe, RAF leak, modal, Dockerfile, non-ASCII) ([8d5c340](https://github.com/steffenkoenig/sketchgit/commit/8d5c3401e1edc2d3a55a7f404825524363437fae))
* address code review feedback; move P001+P004 to done/; update proposals_summary.md ([bb59c8a](https://github.com/steffenkoenig/sketchgit/commit/bb59c8ad43e3776b49683ea43e384aeb241e990d))
* address code review feedback; move P003+P007 to done/; update proposals_summary.md ([b658adc](https://github.com/steffenkoenig/sketchgit/commit/b658adc99a65e3d50c6d28c12a2d5f328515b768))
* address PR review comments (unused import, MemberRole type, _stopPresenting in destroy) ([feb5b6d](https://github.com/steffenkoenig/sketchgit/commit/feb5b6d87e7416b13e1857ef454848ece0b43db5))
* apply all PR review comments (rate limit, WS schema, auth guards, access control, DELTA reconstruction) ([e1ab8cd](https://github.com/steffenkoenig/sketchgit/commit/e1ab8cddbc9d693ef4f030815689576dde283d78))
* apply second-round review fixes (wsSchema nullable branch, write-guard, CSP inline styles, fixed-window comment, public-room EDITOR role) ([af2e901](https://github.com/steffenkoenig/sketchgit/commit/af2e901170e84b11f68479899692ebaf47a09ac2))
* **canvas:** drawing tools produce no output — unbound toJSON aborts onMouseDown ([e6c6c2f](https://github.com/steffenkoenig/sketchgit/commit/e6c6c2f156bdf36aa9c215a585f972e49e07b453))
* **canvas:** merging branches empties canvas — _id never serialised in Fabric.js v7 ([16b3fe1](https://github.com/steffenkoenig/sketchgit/commit/16b3fe1e86cb05292202c5c71f1f22aca88e7e01))
* **canvas:** repair drawing tools broken by unbound toJSON in getCanvasData() ([8a2908c](https://github.com/steffenkoenig/sketchgit/commit/8a2908c40507b109fa2972a1cd5c50d4bc45b070))
* **canvas:** resolve TypeScript build error in pen branch of onMouseUp ([b5b58b0](https://github.com/steffenkoenig/sketchgit/commit/b5b58b0bf77d37301e57496c2fad1d5ac1751223))
* **canvas:** use toObject() and FabricObject.customProperties to include _id in serialised JSON ([64ff493](https://github.com/steffenkoenig/sketchgit/commit/64ff493c01e1fbd1fd64d50e8a8516e11097e855))
* **ci:** add fetch-depth=0 to checkout for commitlint base SHA resolution ([97388c0](https://github.com/steffenkoenig/sketchgit/commit/97388c06b24f196ee102966a99417cc6c15c3800))
* **ci:** raise commitlint header-max-length to 120, ignore Initial plan commit ([ed3c105](https://github.com/steffenkoenig/sketchgit/commit/ed3c105811b74ee065eb0be22c6089dcb7e75d25))
* **collab:** always close name modal in setName() so anonymous users can draw ([460ea4e](https://github.com/steffenkoenig/sketchgit/commit/460ea4e8ba2e16ad212270500b5b597dea77fbd7))
* Dockerfile stage 1 uses npm ci --ignore-scripts to skip prisma generate ([c1463e8](https://github.com/steffenkoenig/sketchgit/commit/c1463e8e62cc08d89223ba3f773c370c302b5b4f))
* eliminate detached HEAD with branch-tip detection and auto-branch-on-draw ([2685245](https://github.com/steffenkoenig/sketchgit/commit/268524513d79b020a7b417df9b05f1ac8778c323))
* eliminate detached HEAD with branch-tip detection and auto-branch-on-draw ([e054c2d](https://github.com/steffenkoenig/sketchgit/commit/e054c2d9c8fad3b513fbf02022724265bfef6158))
* **identity:** fix savePreferences data loss, deep-link branch clobbering, and stale URL after branch restore ([3139287](https://github.com/steffenkoenig/sketchgit/commit/3139287de20dc65cfe2a4915bb1f92d5094c730f))
* implement all 11 identified bugs (BUG-001 – BUG-011) ([2c4503d](https://github.com/steffenkoenig/sketchgit/commit/2c4503de88acbeb83df2e056c37976c3d56245a8))
* implement all 11 identified bugs (BUG-001 through BUG-011) ([65d200c](https://github.com/steffenkoenig/sketchgit/commit/65d200c5af74ac4fac94227f76d87f8768d196a3))
* **merge:** add integration tests and close BUG-019 tracking ([b442bd5](https://github.com/steffenkoenig/sketchgit/commit/b442bd553e404e105f60bdeb75e637615148b8a2))
* **merge:** use ours canvas envelope instead of base in clean 3-way merge ([374e428](https://github.com/steffenkoenig/sketchgit/commit/374e428d0aca53576ccf5031db366ac08d8f3add))
* **mobile:** guard pinch start-distance epsilon; add pinch-to-zoom tests ([79fc239](https://github.com/steffenkoenig/sketchgit/commit/79fc239be0772277ee21521508551d4222d39c88))
* PostCSS Tailwind v4, Prisma v7 adapter, coverage threshold ([2e05f9f](https://github.com/steffenkoenig/sketchgit/commit/2e05f9fad6034c7eeb2681792fcfd7a4a5a497b2))
* resolve all TypeScript errors (Zod v4 API, CanvasDelta casts, null/undefined, Buffer, resend package) ([a369cb5](https://github.com/steffenkoenig/sketchgit/commit/a369cb502f10805a2f73ac0c906a30089c8483fe))
* resolve CI TypeScript errors - Prisma v7, Fabric v7, Tailwind v4 migration; no any types ([5048a59](https://github.com/steffenkoenig/sketchgit/commit/5048a59a72db441911ae943704cc3a44bdf8e382))
* resolve room slug in export route; push undo history on object:modified ([1ec3a06](https://github.com/steffenkoenig/sketchgit/commit/1ec3a060142c003e24f0057aff39a0a3b07b4ced))
* **types:** resolve TS7022 circular inference in resolveCommitCanvas ([dadbe4f](https://github.com/steffenkoenig/sketchgit/commit/dadbe4f84124513c42b919c18866132d4f6111eb))


### Refactoring

* address code review feedback for P063-P071 ([2d309e9](https://github.com/steffenkoenig/sketchgit/commit/2d309e923a77369b74416c42189bdec72ec7844c))
* **identity:** extract setBranchInUrl to userPreferences, cache prefs at startup, fix test mocks ([4d2b783](https://github.com/steffenkoenig/sketchgit/commit/4d2b78387bce18d4ab36a7e430e96542d0261163))
* **identity:** remove redundant nullish coalescing, rename shadowed variable ([b381e65](https://github.com/steffenkoenig/sketchgit/commit/b381e6592dd900464d4ba268970f6d6454dfba05))


### Documentation

* add GAP-016 through GAP-022 and update GAP-019 classification ([1d00dd8](https://github.com/steffenkoenig/sketchgit/commit/1d00dd8b32d1c8a81ac43c601f3c2d8846b70f7d))
* add optimization proposals P011–P018 and update proposals_summary.md ([059a096](https://github.com/steffenkoenig/sketchgit/commit/059a0965895791b937affa4ac48e7dd303af1896))
* add optimization proposals P019–P028 and update proposals_summary.md ([0bbd8e7](https://github.com/steffenkoenig/sketchgit/commit/0bbd8e77a8baf0ce61eee74989ab5f5dd8dee0b1))
* add optimization proposals P029-P036 and update proposals_summary.md ([fe0a1d1](https://github.com/steffenkoenig/sketchgit/commit/fe0a1d1340cdbc7a1c9d0cff0bd6eb174a464d58))
* add optimization proposals P037-P045 and update proposals_summary.md ([d4d8294](https://github.com/steffenkoenig/sketchgit/commit/d4d8294088150e897d92eba55fe71a62a617ebad))
* add optimization proposals P046-P051 and update proposals_summary.md ([f2b5611](https://github.com/steffenkoenig/sketchgit/commit/f2b5611d8d8047cf966443bb2a2f86bda7c0e9b7))
* add optimization proposals P052-P057 and update proposals_summary.md ([23e42b1](https://github.com/steffenkoenig/sketchgit/commit/23e42b1c5b6fdd649601c28536d519b716b87b80))
* add optimization proposals P079–P080 (peer branch visibility, presenter mode) ([78184a1](https://github.com/steffenkoenig/sketchgit/commit/78184a1325e051c0fa036f213881e76780312eca))
* add optimization proposals P081–P090 and update proposals_summary.md ([fdcf249](https://github.com/steffenkoenig/sketchgit/commit/fdcf2496a2971e1550237bd462f6d46d66f31fe2))
* add optimization proposals P081–P090 and update proposals_summary.md ([9943215](https://github.com/steffenkoenig/sketchgit/commit/9943215b08650805e0d408c92c2ffd770eeff789))
* add P080 Presenter Mode proposal and update proposals_summary.md ([b8479b5](https://github.com/steffenkoenig/sketchgit/commit/b8479b5a609ac443f1d8d1e6431ebaefe9827bea))
* add proposals P058-P068 and update proposals_summary.md ([d04c257](https://github.com/steffenkoenig/sketchgit/commit/d04c257d306452665685c037eeadb2b32e8cb0ca))
* **bugs:** add bug scan reports BUG-001 through BUG-004 ([d1c8b05](https://github.com/steffenkoenig/sketchgit/commit/d1c8b05ea733dafc24aadde78546ba28e1d0f838))
* **bugs:** add BUG-012 undo saves post-transform state in canvasEngine ([643687d](https://github.com/steffenkoenig/sketchgit/commit/643687d31954cb5abb2d6878cbc4f3e2138e8bd5))
* **bugs:** add BUG-013 and BUG-014 from third scan pass ([32186e7](https://github.com/steffenkoenig/sketchgit/commit/32186e7e56c4f5c30052822f1989a0071cb223b3))
* **bugs:** add BUG-015 and BUG-016 from fourth scan pass ([444588b](https://github.com/steffenkoenig/sketchgit/commit/444588b496d4d49b38082858f8d93e5c797980b7))
* **bugs:** add BUG-017, BUG-018, BUG-019 from fifth scan pass ([c79f42f](https://github.com/steffenkoenig/sketchgit/commit/c79f42ffa0ab926de65e37c2a83d0445f4f93894))
* **bugs:** add second-pass bug reports BUG-005 through BUG-008 ([cd243e0](https://github.com/steffenkoenig/sketchgit/commit/cd243e08e99cfd9a2b1a06cc543dc157f8813ab1))
* **bugs:** archive fixed reports to done/ and restructure bug_summary.md ([4cfd694](https://github.com/steffenkoenig/sketchgit/commit/4cfd694ce73a684957f7def550e59a0e4cb34112))
* **bugs:** move BUG-001–011 to done/ and rewrite bug_summary.md with Fixed/Open split ([e91c6e7](https://github.com/steffenkoenig/sketchgit/commit/e91c6e7819a01ac3a67042e128f8223da91db7f6))
* **bugs:** third-pass scan — BUG-009 through BUG-011 ([4df4714](https://github.com/steffenkoenig/sketchgit/commit/4df47147268fa1abd6c751762631f72cdbb0089a))
* create German/EU compliance gap documents in reports/gaps/ ([3ec393f](https://github.com/steffenkoenig/sketchgit/commit/3ec393f340f830e7a40fa09ad37686380f59e22a))
* German/EU compliance gap analysis – GAP-016 through GAP-022 + GAP-019 classification ([6f9316e](https://github.com/steffenkoenig/sketchgit/commit/6f9316e426c7aef759a4acdbac1802d689da8373))
* update README to reflect current app state ([326c732](https://github.com/steffenkoenig/sketchgit/commit/326c73284dec5086ab6b24af285934fcbc6db2d5))
* update README to reflect current app state ([38e1b2d](https://github.com/steffenkoenig/sketchgit/commit/38e1b2d12714fbe565a5276d83ccb5b64f3e4a96))

## [0.0.0] – Initial Release

### Features

- **P001** – Decomposed monolithic canvas engine into `lib/sketchgit/` module hierarchy
- **P002** – Automated test suite with Vitest; merge engine + git model independently unit-testable
- **P003** – PostgreSQL persistence via Prisma 6 with server-authoritative fullsync
- **P004** – WebSocket exponential-backoff reconnection with heartbeat
- **P005** – TypeScript strict mode across all new module files
- **P006** – Real-time collaboration throughput optimisation (draw-delta protocol)
- **P007** – Anonymous-first authentication (NextAuth v5); optional account creation
- **P008** – Replaced `innerHTML` with safe DOM manipulation to eliminate XSS risk
- **P009** – Internationalisation (i18n) foundation with `next-intl`
- **P010** – Structured error observability with Pino logging
- **P011** – Database performance: JSONB canvas column, 4 covering indices, paginated queries
- **P012** – Horizontal scalability via Redis pub/sub for multi-instance presence
- **P013** – Migrated custom server from JavaScript to TypeScript (`server.ts`)
- **P014** – Input validation with Zod schemas; shared `validate()` helper
- **P015** – Rate limiting (per-IP WebSocket + auth route limits)
- **P016** – CI/CD pipeline (lint, type-check, test, coverage, build, Docker, Dependabot)
- **P017** – Decomposed `app.ts` orchestrator into 5 coordinator modules
- **P018** – Replaced CDN Fabric.js with npm package (`import { fabric }`)
- **P019** – Security headers and CSRF protection (CSP, `X-Frame-Options`, Origin validation)
- **P020** – Memory leak prevention (`destroy()` in CanvasEngine, CollabManager; `useEffect` cleanup)
- **P021** – React performance optimisations (`useCallback`, `React.memo`, `useMemo`)
- **P022** – Canvas rendering performance (`requestRenderAll`, Polyline in-place update)
- **P023** – Health check endpoints (`/api/health`, `/api/ready`) and graceful SIGTERM shutdown
- **P024** – Timeline virtualisation (`getVisibleCommits()` for scroll-based DOM culling)
- **P025** – Accessibility: ARIA roles, keyboard navigation, focus trap in modals, skip link
- **P026** – Dockerfile multi-stage build, `.dockerignore`, `.nvmrc`, `docker-compose` service
- **P027** – Environment variable validation at startup via `lib/env.ts`
- **P028** – Expanded test coverage for API routes and coordinators
- **P029** – Paginated commit history API with cursor-based pagination
- **P030** – LRU in-memory room snapshot cache (`lru-cache`)
- **P031** – WebSocket message validation with Zod (`InboundWsMessageSchema`)
- **P032** – Automated room pruning job (configurable inactive-room retention)
- **P033** – Delta-based canvas storage (DELTA/SNAPSHOT storage types, delta replay)
- **P034** – Room access control (ClientRole, per-role write permissions)
- **P035** – Cross-instance presence via Redis Hash
- **P036** – Client-side logging abstraction (`lib/sketchgit/logger.ts`, ESLint `no-console`)
- **P037** – Undo/redo stack in CanvasEngine (Ctrl+Z / Ctrl+Y with broadcast)
- **P038** – Playwright E2E test suite (5 scenarios, CI integration)
- **P039** – Canvas export REST API (PNG + SVG via Fabric.js headless renderer)
- **P040** – Password reset flow (forgot-password / reset-password endpoints + UI)
- **P041** – GDPR account deletion (DELETE `/api/auth/account`, password re-confirmation)
- **P043** – Graceful shutdown drain window for in-flight DB writes
- **P045** – Docker image SHA256 digest pinning + Trivy vulnerability scanning in CI
- **P046** – Redis-backed rate limiter for multi-instance correctness
- **P047** – Branch name and commit message sanitisation (length limits, safe characters)
- **P048** – Server-authoritative canvas fullsync on WebSocket connect
- **P049** – Room slug management API (`PATCH /api/rooms/[roomId]`)
- **P050** – Wired `next-intl` i18n message catalogue (EN + DE, `LocaleSwitcher`)
- **P051** – Cancelled room cleanup timers on graceful shutdown
- **P052** – Broadcast merge commits to peers and persist to DB
- **P053** – Broadcast branch rollback and branch-switch operations to peers
- **P055** – Replaced `window.confirm()` with accessible in-app confirmation modal
- **P056** – Nonce-based CSP (removed `'unsafe-inline'` from `script-src`/`style-src`)
- **P057** – Commit SHA format and canvas payload size validation before DB persistence
- **P063** – GitHub Copilot custom instructions (`.github/copilot-instructions.md`)
- **P064** – Conventional Commits enforcement (commitlint + husky) and release-please automation
- **P068** – Structured API error codes (`ApiErrorCode`, `apiError()` helper, i18n keys)
- **P069** – Configurable room capacity limit (`MAX_CLIENTS_PER_ROOM`, `ROOM_FULL` error)
- **P070** – `Cache-Control: immutable` headers for SHA-addressed API responses + `ETag`/`304`
- **P071** – Prisma slow-query logging (`SLOW_QUERY_MS`, `LOG_QUERIES` env vars)
- **P072** – `security.txt`, `robots.txt`, `/.well-known/change-password` route, `SECURITY.md`
- **P077** – Shared Vitest test factories (`lib/test/factories.ts`, `lib/test/wsFactories.ts`)
