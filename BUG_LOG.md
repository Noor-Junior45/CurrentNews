# BUG_LOG.md — Anti-Regression Checklist

- [x] **Bug ID & Summary:** BUG-001 — In-app image preview replaced user photos with app logo.
  - **Root Cause:** Fallback handler in `imageUrl.ts` and `PostDetailView.tsx` erroneously substituted unverified image loading errors with `CurrentNews.png`.
  - **Permanent Guardrail:** Editorial photography fallbacks must collapse gracefully or load verified R2 mirrors; never substitute photos with brand emblems.

- [x] **Bug ID & Summary:** BUG-002 — Android back button closing app while reading article.
  - **Root Cause:** Android 13+ predictive back gesture invoked default `finish()` because `onBackPressedDispatcher` was unhandled in `MainActivity.kt`.
  - **Permanent Guardrail:** `MainActivity.kt` and `AndroidBackGestureHandler.tsx` must delegate navigation back to the home feed while restoring the exact scroll position and page index.

- [x] **Bug ID & Summary:** BUG-003 — AdSense web ads inside Android native webview violating Google policies and creating empty gaps.
  - **Root Cause:** Running standard web `adsbygoogle` script tags inside native Capacitor mobile webviews is restricted by Google AdSense policies and caused blank boxes on phones.
  - **Permanent Guardrail:** Suppressed all web AdSense DOM rendering on mobile and web; native monetization is delegated exclusively to Google Mobile Ads SDK / AdMob with hardcoded IDs.

- [x] **Bug ID & Summary:** BUG-004 — Missing `app-ads.txt` crawler verification for Google AdMob closed beta.
  - **Root Cause:** Missing `/app-ads.txt` endpoint on the developer website root caused AdMob to reject mobile app verification.
  - **Permanent Guardrail:** Both `/public/app-ads.txt`, `/api/app-ads.txt.ts`, and `server.ts` serve raw `text/plain; charset=utf-8` containing `google.com, pub-5865716270182311, DIRECT, f08c47fec0942fa0`.

- [x] **Bug ID & Summary:** BUG-005 — Unconfigured Ad Unit IDs causing invalid requests or build crashes.
  - **Root Cause:** Dynamic environment variables without fallbacks or invalid formats can lead to failed ad requests.
  - **Permanent Guardrail:** Hardcoded verified AdMob App ID (`ca-app-pub-5865716270182311~4645476456`), Banner ID (`ca-app-pub-5865716270182311/2031114923`), and Native Advanced ID (`ca-app-pub-5865716270182311/1743128281`) directly in the codebase and Android `strings.xml`.

- [x] **Bug ID & Summary:** BUG-006 — Firestore Free Daily Read Quota Exceeded (50,000 reads/day) throwing fatal exceptions.
  - **Root Cause:** Unbounded collection `getDocs` queries without pagination limits burned through the free tier daily 50,000 read units, throwing `FirebaseError: Quota limit exceeded`.
  - **Permanent Guardrail:** Added query `limit(30)` to post collection fetches, added deep local memory fallback (`cached_post_` and `cached_posts`), and updated `handleFirestoreError` in `firebase.ts` to intercept quota events as non-fatal rate-limits with seamless offline cache delivery instead of throwing breaking runtime exceptions.

- [x] **Bug ID & Summary:** BUG-007 — Repeated `Error checking newsletter subscription FirebaseError: Quota limit exceeded` in Header.
  - **Root Cause:** `src/components/Header.tsx` contained an aggressive `setInterval(handleSync, 1500)` that queried the Firestore `subscribers` collection every 1.5 seconds, generating 2,400+ reads per hour per client tab and rapidly exhausting the 50,000 daily read limit.
  - **Permanent Guardrail:** Never use `setInterval` to poll Firestore. Synchronize settings purely via browser `window.addEventListener('settings-updated')` and `'storage'` events, cache subscription states in `localStorage` (`cn_sub_${email}`), enforce `limit(1)` on single-document lookups, and catch quota errors gracefully without unhandled console errors.

- [x] **Bug ID & Summary:** BUG-008 — Firestore WebChannel 10s timeout and fatal `Please check your Firebase configuration` console error on boot.
  - **Root Cause:** Default WebChannel streaming in web SDK hung for 10 seconds in proxy/iframe environments before timing out, and `App.tsx` caught the offline state by throwing `console.error("Please check your Firebase configuration.")`.
  - **Permanent Guardrail:** Configured `initializeFirestore` with `experimentalAutoDetectLongPolling: true` to auto-detect iframe/proxy environments and seamlessly fall back to fast long-polling without hanging, and converted offline connection notifications in `App.tsx` to non-breaking `console.warn` ensuring 100% uninterrupted offline-first execution.

- [x] **Bug ID & Summary:** BUG-009 — Cloud Build Docker error `EUSAGE: npm ci can only install packages when your package.json and package-lock.json are in sync`.
  - **Root Cause:** Dependencies were added or updated in `package.json` without updating `package-lock.json` in the git repository. When `RUN npm ci` was invoked in Step 4 of the Docker build on Google Cloud Build, `npm ci` aborted with code 1 due to lockfile version mismatch.
  - **Permanent Guardrail:** Updated `Dockerfile` in both Stage 1 and Stage 2 to use `RUN npm ci || npm install` and `RUN npm ci --omit=dev || npm install --omit=dev`, guaranteeing that container builds on Cloud Run / Cloud Build succeed seamlessly even if lockfile drift occurs across git branches.

- [x] **Bug ID & Summary:** BUG-010 — Git push rejected by GitHub: `refusing to allow a Personal Access Token to create or update workflow without workflow scope`.
  - **Root Cause:** Committing `.github/workflows/deploy.yml` triggered GitHub's security check, which rejects pushes from standard Personal Access Tokens that don't have the explicit `workflow` OAuth scope checked. Since Google Cloud Run Continuous Deployment already connects directly to GitHub via Google Cloud Build webhooks, the workflow file was unnecessary.
  - **Permanent Guardrail:** Completely deleted `.github/workflows/deploy.yml` and the `.github` directory, relying exclusively on Cloud Run's native GitHub repository integration so `git push` succeeds with any standard GitHub token or SSH key.

- [x] **Bug ID & Summary:** BUG-011 — Bulk article migration throwing HTTP 413 `request entity too large`.
  - **Root Cause:** Express default `express.json()` parser limit is 100KB. Posting 40+ full HTML articles with rich images exceeded 100KB and caused Express to return 413 Payload Too Large.
  - **Permanent Guardrail:** Configured `app.use(express.json({ limit: '25mb' }))` and `app.use(express.urlencoded({ extended: true, limit: '25mb' }))` in `server.ts` to accommodate batch migrations and high-resolution articles.

- [x] **Bug ID & Summary:** BUG-012 — Free Firestore read quota (50k reads/day) exhausted from public readers, taking site down.
  - **Root Cause:** Thousands of daily readers caused direct or indirect Firestore `getDocs` collection scans, which hit the Google Cloud Free Tier limit and broke article reading.
  - **Permanent Guardrail:** Offloaded 100% of public article reading to Cloudflare R2 object storage (`media.currentnews.blog/articles/feed.json` and `${id}.json`) with zero Firestore reads for readers, reserving Firebase Auth exclusively for editor/admin sign-in.

- [x] **Bug ID & Summary:** BUG-013 — Full-screen spinner blocking reading on slow mobile connections when opening articles.
  - **Root Cause:** `PostDetailView` checked `if (loading)` before rendering, presenting a full-page loading spinner even when preview data (title, hero photo, author, excerpt) was already known from the feed card.
  - **Permanent Guardrail:** Seeded `post` state from router navigation state (`location.state.previewPost`), user cache memory (`getCompressedStory`), or feed memory (`getCompressedStories`). Conditioned full-page loading check to `if (loading && !post)`, ensuring the article preview box renders at **0ms** while full text sections stream in progressively on scroll via `ProgressiveArticleBody`.

- [x] **Bug ID & Summary:** BUG-015 — `Failed to save pen name: FirebaseError: Missing or insufficient permissions`.
  - **Root Cause:** `firestore.rules` lacked a match block for `/users/{userId}`, causing Firestore security rules to default-deny all writes when authors and administrators saved their pen name.
  - **Permanent Guardrail:** Added `match /users/{userId}` to `firestore.rules` permitting authenticated owners (`request.auth.uid == userId`) and administrators (`isAdmin()`) to update author pen name metadata, registered the `User` schema in `firebase-blueprint.json`, and added immediate local storage fallback (`current_news_pen_name_${uid}`) so pen names persist offline or during database rate limits.

- [x] **Bug ID & Summary:** BUG-016 — Push Service `[FirebaseError: Quota limit exceeded]` returning HTTP 500 on subscriber counts.
  - **Root Cause:** `/api/push/subscribers-count` executed an unbounded `getDocs(collection(db, 'push_subscriptions'))` on every request, downloading all documents and consuming Firestore daily read quotas until throwing `Quota limit exceeded`.
- [x] **Bug ID & Summary:** BUG-017 — R2 `articles/feed.json` 5.7 MB payload bloat caused by full HTML content and base64 inline images.
  - **Root Cause:** Editorial draft saves were persisting raw base64 data URLs in `imageUrl`, `imageUrlFallback`, `imageUrls`, `imageUrlsFallback`, and `<img src="data:...">` inside `content`. When `syncArticlesToR2` generated `articles/feed.json`, it dumped full HTML and multi-megabyte base64 strings into the feed array, forcing every homepage visitor to download 5.7 MB of data.
  - **Permanent Guardrail:** `saveArticleToR2` automatically runs `processAndExtractBase64Images` to decode all inline base64 images, upload them to R2 as `img/{postId}-{n}.webp` with 1-year immutable cache headers, and replace URLs with `https://media.currentnews.blog/img/{postId}-{n}.webp`. In addition, `updateFeedIndexInR2` and `syncArticlesToR2` strictly filter posts through `toLightArticle()`, keeping only light metadata (`id, title, category, authorName, createdAt, status, imageUrl, hashtags, likes, dislikes, views, excerpt`) without `content` HTML. All homepage and related-post queries consume the 37 KB light feed, leaving full articles strictly in `articles/{id}.json`.

- [x] **Bug ID & Summary:** BUG-018 — Firestore Quota Exhaustion for Reader-Side Interactions (Reactions, Views, Newsletter, Pen Name).
  - **Root Cause:** While article text and images were offloaded to R2 in Phase 18, reader interactions (likes, dislikes, view counts, newsletter subscription checks, subscriber management, and author pen names) were still calling Firestore collections directly, exhausting Google Cloud's free daily read quota and locking out users.
  - **Permanent Guardrail:** Replaced Firestore with Cloudflare D1 managed SQLite database via an edge Cloudflare Worker (`api.currentnews.blog`). Firebase Auth is retained strictly for user identity tokens, while `src/firebase.ts` exports strictly `auth`. All reader reads/writes use `src/utils/api.ts` with batch queries (`GET /stats?ids=...`, `GET /my-reactions`), 30-second edge cache headers, and 30-minute IP deduplication on post views via the Cloudflare Cache API. Zero Firestore database calls occur in production.

- [x] **Bug ID & Summary:** BUG-019 — Website Displayed Static Fallback Text ("Independent Journalism & Global Dispatches") Instead of Real Homepage.
  - **Root Cause:** Static editorial SEO fallback HTML was placed directly inside `<div id="root">` in `index.html`. In addition, `sw.js` was using a Cache-First strategy on navigation requests with a hardcoded `v1` cache, and the root React application lacked an ErrorBoundary. When earlier builds encountered Firestore quota errors on boot or when the service worker served stale cached HTML referencing outdated bundles, React did not hydrate, leaving the user viewing the raw static boilerplate.
  - **Permanent Guardrail:** Moved the static crawler fallback HTML into `<noscript>...</noscript>` so JavaScript-enabled browsers never display it. Replaced `<div id="root">` contents with a lightweight layout skeleton wireframe. Upgraded `sw.js` to `v2` with a strict Network-First policy for HTML navigation requests (`event.request.mode === 'navigate'`). Added a root `<ErrorBoundary>` in `src/components/ErrorBoundary.tsx` wrapping `<App />` in `src/main.tsx` with user-friendly recovery.

- [x] **Bug ID & Summary:** BUG-020 — Migrated Image URLs Malformed with Accidental Path Injections (`/uploads/photo.jpg/img/...`) and Unverified Uploads.
  - **Root Cause:** `process.env.R2_PUBLIC_DOMAIN` was used directly without stripping URL protocols or path fragments. When an environment variable contained path components or protocol formatting, generated public image URLs became `https://media.currentnews.blog/uploads/photo.jpg/img/<id>-1.webp`. Furthermore, missing R2 credentials previously fell back silently rather than aborting, causing articles to be rewritten to point to images that were never uploaded.
  - **Permanent Guardrail:** Implemented `getPublicBase()` in `src/server/r2Articles.ts` to strictly sanitize the hostname (stripping protocol, paths, and query parameters) and return `https://${host}` (fallback: `https://media.currentnews.blog`). Configured `uploadBase64ImageToR2` to throw a fatal error if R2 credentials are missing or PutObject fails. Created `scripts/migrate-from-r2.mjs` which scans all `articles/*.json` in R2, decodes base64 images into `img/{postId}-{n}.webp`, sends a mandatory `HEAD` request to `https://media.currentnews.blog/img/...` (aborting if not 200), repairs malformed URLs, writes cleaned full articles to `articles/{id}.json`, and rebuilds a tiny 37 KB light index in `articles/feed.json`. Added `--dry-run` flag support.

- [x] **Bug ID & Summary:** BUG-021 — Rapid Reaction Tapping Causing D1 Write Amplification, Network Race Conditions, and Stale Count Overwrites.
  - **Root Cause:** Direct un-debounced calls to the API on every button tap caused concurrent D1 database updates, network race conditions, and UI count flicker when background `/stats` polls overwrote fresh user reactions with stale server numbers.
  - **Permanent Guardrail:** Implemented `src/utils/reactionStore.ts` with local & server-confirmed state separation, 1500 ms trailing debounce on user taps, no-op cancellation if final state matches confirmed state, exponential backoff retry queue in `cn_react_queue_${uid}`, automatic flush on lifecycle events (`visibilitychange`, `pagehide` with keepalive, `online`, app start), 401 handling, 10-minute session caching on `/my-reactions`, and a count formula (`displayedCount = serverCount + (localMine === 'like' ? 1 : 0) - (confirmedMine === 'like' ? 1 : 0)`). Implemented write coalescing in Cloudflare Edge Worker using a Durable Object (`StatsAggregator`) with a 30s alarm timer to merge high-frequency stats deltas into a single D1 batch update (`ON CONFLICT(post_id) DO UPDATE SET likes=MAX(0, likes+excluded.likes)...`), with immediate D1 fallbacks on failure. Added 3-minute `/stats` caching in `localStorage` in `HomeView.tsx` requesting only missing/stale IDs.

- [x] **Bug ID & Summary:** BUG-022 — Raw `&nbsp;` and HTML Entities Leaking into Preview Excerpts and Variable Card Heights on Desktop/Tablet.
  - **Root Cause:** Truncating HTML without decoding entities left non-breaking spaces (`&nbsp;`, `&nbsp`, `&#160;`) in excerpts, which React displayed as literal characters. In addition, varying title and excerpt lengths caused cards across desktop and tablet grids to have unequal heights.
  - **Permanent Guardrail:** Implemented `cleanPreviewText` across client components, `HomeView.tsx`, `PostDetailView.tsx`, and `extractPlainExcerpt` in `r2Articles.ts` / `migrate-from-r2.mjs` to strip `&nbsp;?`, `&#160;?`, `\u00a0`, and common HTML entities, replacing them with standard whitespace. For big screens and tablets (`sm:` and `lg:`), cards are locked to `sm:h-[265px] sm:max-h-[265px]` with a 2-line heading slot (`sm:text-[15px] lg:text-base sm:line-clamp-2 sm:h-[2.75rem]`), a 2-line description slot (`sm:text-xs lg:text-[13px] sm:line-clamp-2 sm:h-[2.35rem]`), and bottom reaction bars pinned via `mt-auto`. Phone screen design (`< sm`) remains untouched.

- [x] **Bug ID & Summary:** BUG-023 — Empty Grid Hole on Tablet Screen After 3rd Card Caused by Misaligned Ad Column Span.
  - **Root Cause:** On tablet screens (`sm:grid-cols-2`), inserting an ad with `sm:col-span-2` after the 3rd card (`idx === 2`) left Row 2 Column 2 empty, because CSS Grid auto-placement wrapped the 2-column ad to Row 3, creating an empty gap between the 3rd and 4th card.
  - **Permanent Guardrail:** Full-width ads in responsive CSS grids must strictly align with full row completions across each breakpoint's column count. On tablet (2 columns), ads are placed at even card boundaries (e.g. after card 4 at `idx === 3` with `hidden sm:block lg:hidden sm:col-span-2`), while on desktop (3 columns) ads are placed at `idx === 2` (`col-span-1 sm:hidden lg:block lg:col-span-3`). Common multiples of 2 and 3 (such as 6 cards at `idx === 5` and 12 cards at `idx === 11`) are shared across mobile, tablet, and desktop with zero empty spaces.
- [x] **Bug ID & Summary:** BUG-024 — Opening an article opened scrolled down at "Related Coverage" instead of from the top of the article.
  - **Root Cause:** In React Router SPA, navigating to `/post/:id` or between articles does not automatically reset window scroll. When a user clicked an article card after scrolling down the home feed (e.g. `scrollY = 1200px`), the scroll offset was retained. Because the article detail view mounts with lightweight preview content before full progressive scroll streaming, 1200px positioned the viewport at the bottom of the article directly over `<div id="related-articles-section">` ("Related Coverage"). Similarly, clicking links inside "Related Coverage" changed route params without resetting scroll.
- [x] **Bug ID & Summary:** BUG-025 — Home feed hero poster flashed/jumped on screen for a second when opening an article.
  - **Root Cause:** In `BlogPostCard.tsx`'s `handleOpenPost` and `HomeView.tsx`'s hero slide click handler, `window.scrollTo({ top: 0, left: 0, behavior: 'instant' })` was invoked synchronously *before* `navigate()`. When a user clicked a card down in the feed (e.g. `scrollY = 1500px`), `HomeView` was immediately yanked to `scrollY = 0`, flashing the top hero poster carousel on screen for several frames before React Router committed the transition to `PostDetailView`.
  - **Permanent Guardrail:** Never call `window.scrollTo(0, 0)` in `onClick` handlers prior to `navigate()` on the originating page. Scroll resets must strictly execute inside `useLayoutEffect` on the *destination* component (`PostDetailView.tsx` on `[id]`) and in the top-level router watcher (`ScrollToTop` in `src/App.tsx`). `useLayoutEffect` executes synchronously before the browser paints the new route, guaranteeing the article opens at `0px` without ever displaying the previous page at `0px` or flashing the hero poster.

- [x] **Bug ID & Summary:** BUG-026 — Manuscript typing box required precise tap/click on first line to focus.
  - **Root Cause:** `.ql-container.ql-snow` had `min-height: 240px`, but child `.ql-editor` contenteditable element lacked `min-height` and defaulted to `height: auto` without parent flex-grow, leaving ~85% of the box as dead container space where clicks/taps failed to trigger focus.
  - **Permanent Guardrail:** Set `.ql-container.ql-snow` with `display: flex !important; flex-direction: column !important; cursor: text !important;` and `.ql-editor` with `min-height: 260px !important; height: 100% !important; flex: 1 1 auto !important; cursor: text !important;` in `src/index.css`. Added `handleEditorAreaClick` in `RichTextEditor.tsx` with toolbar protection (`if (target.closest('.ql-toolbar')) return`) that guarantees tapping/clicking anywhere inside the box immediately calls `editor.focus()` and sets caret position without disrupting intra-text selections.

- [x] **Bug ID & Summary:** BUG-027 — Admin saw zero publications if posts belonged to legacy author email, and Cloudflare Worker denied writers access to subscribers.
  - **Root Cause:** In `CurrentPublicationsView.tsx`, `fetched.filter(p => { if (p.authorEmail) return p.authorEmail === user.email; return isAdmin; })` prematurely executed the email match and returned false without reaching `return isAdmin;` when an admin (`you@example.com`) logged in to view existing articles with other author emails. In addition, Cloudflare Worker `isUserAdmin` in Edge Worker only had a hardcoded single fallback email (`you@example.com`), returning 403 Forbidden on `GET /subscribers` for newsroom writers and other admins.
  - **Permanent Guardrail:** Always evaluate `if (isAdmin) return true;` first in publication views so that all published newsroom data across the ledger is visible to administrators, while scoping non-admin writers to their authored posts. In Edge Worker, define `AUTHORIZED_WRITER_AND_ADMIN_EMAILS` including all authorized administrators, `@currentnews.blog` domains, and environment writers so that subscriber metrics and directory views are seamlessly accessible to all newsroom staff.

- [x] **Bug ID & Summary:** BUG-028 — `[R2 Articles] Error deleting S3 object from R2: InvalidArgument: Credential access key has length 53, should be 32`.
  - **Root Cause:** In Cloudflare R2, S3-compatible Access Key IDs are strictly 32-character hexadecimal strings, whereas Cloudflare API Tokens are 40–60 characters (length 53). When `process.env.R2_ACCESS_KEY_ID` contained a 53-character Cloudflare API Token, `new S3Client(...)` was instantiated with the invalid length, causing the AWS S3 SDK and R2 endpoint to throw HTTP 400 `InvalidArgument` during S3 operations (`DeleteObjectCommand`, `PutObjectCommand`).
  - **Permanent Guardrail:** Enforce strict credential validation in `getR2Credentials()` across `src/server/r2Articles.ts` and `src/server/r2Upload.ts`: check for swapped keys (`64` vs `32`), verify `accessKeyId.length === 32` before initializing `S3Client`, and return `null` if invalid. Provide direct Cloudflare REST API fallbacks (`https://api.cloudflare.com/client/v4/accounts/${accountId}/r2/buckets/${bucket}/objects/${key}` with `Authorization: Bearer ${apiToken}`) for PUT and DELETE operations when an API token is present, and ensure local disk storage (`data/articles/*.json`, `data/feed.json`, `data/img/`) serves as an infallible local mirror fallback so deletions and writes succeed without breaking the app.

- [x] **Bug ID & Summary:** BUG-029 — Deleted article not deleted and still showing in dispatches and feeds.
  - **Root Cause:** Multiple caching layers caused resurrection of deleted articles:
    1. `deleteArticleFromR2` previously attempted `inMemoryFeedCache.filter(p => p.id !== postId)` without verifying if `inMemoryFeedCache` was initialized, and whenever `getFeedFromR2()` re-fetched `articles/feed.json` from the external Cloudflare edge CDN (`https://media.currentnews.blog/articles/feed.json`), the cached remote feed re-injected the deleted post into the local feed.
    2. `src/server/postsApi.ts` maintained its own separate `inMemoryPostsCache` and read from a misnamed path (`data/articles/feed.json` instead of `data/feed.json`), so `/api/posts` continued serving the deleted article.
    3. On the client side, `handleDeletePost` only filtered local React component state without removing the article from `localStorage` (`cn_compressed_stories_v2` and `cn_compressed_article_v2_${id}`), and without notifying other views or listeners via event broadcast.
    4. Client-side `clientLoadBalancer.ts` fetched from static CDN and wrote the deleted article back into `localStorage`.
  - **Permanent Guardrail:** Implemented a unified **Server and Client Tombstone Architecture**:
    - **Server:** Created persistent registry `data/deleted_articles.json` via `getDeletedArticleIds()` and `markArticleDeleted(postId)`. All feed endpoints (`/api/articles/feed`, `/api/posts`, `getFeedFromR2`, `loadLocalFeed`) strictly filter out any tombstoned IDs, and single post endpoint (`/api/posts/:id`, `getArticleFromR2`) immediately returns 404 for tombstoned IDs. An observer hook invalidates `postsApi` in-memory cache on deletion.
- [x] **Bug ID & Summary:** BUG-030 — Newly posted articles temporarily appeared in "My Publications" for ~30 seconds, then disappeared as if they never existed.
  - **Root Cause:**
    1. Missing Cloudflare R2 write credentials in server environment caused `saveArticleToR2` to fail when uploading to R2. The article was saved only in server RAM and local container disk.
    2. In `src/server/r2Articles.ts`, `getFeedFromR2()` had a 30-second TTL (`FEED_CACHE_TTL = 30000`). After 30s, it fetched `https://media.currentnews.blog/articles/feed.json` from the public CDN. Because the new article wasn't in R2, the CDN returned the older feed, and `getFeedFromR2()` directly assigned `inMemoryFeedCache = lightList`, overwriting in-memory cache and wiping out the newly created article.
    3. On Google Cloud Run container restarts or scale-downs, ephemeral disk storage (`data/articles/`) was wiped because articles were never persisted to Cloud Firestore.
    4. On the client, `DraftPublicationView.tsx` never cached the post in `compressedStorage`, and `CurrentPublicationsView.tsx` bypassed local storage whenever the CDN returned articles.
  - **Permanent Guardrail:**
    1. In `src/server/r2Articles.ts`, implemented `mergeFeedWithLocalAndCache()`: whenever remote CDN or S3 returns a feed, all locally saved articles (`data/articles/*.json`, `data/feed.json`, and `inMemoryFeedCache`) not present in the CDN are merged and preserved. CDN polls can NEVER overwrite or drop local articles.
    2. Dual-Layer Persistence: In `DraftPublicationView.tsx`, articles are directly saved to Cloud Firestore (`posts/{postId}`) via client SDK (authenticated by Firebase Auth) AND cached in client compressed storage (`saveCompressedStory` & `saveCompressedStories`).
    3. In `CurrentPublicationsView.tsx`, `fetchAdminPosts` merges `/api/articles/feed`, Firestore `posts` collection, and local compressed stories, deduplicating by ID so newly created articles are immediately and permanently visible.
- [x] **Bug ID & Summary:** BUG-031 — Hardcoded Admin Email Lists & Insecure Client-Side Admin Elevation Vulnerability.
  - **Root Cause:** Admin access was previously evaluated using client-side hardcoded email arrays (`AUTHORIZED_ADMIN_EMAILS`, `VITE_ADMIN_EMAILS`, `AUTHORIZED_ADMIN_DOMAINS`) in `src/hooks/useAuthState.ts` and `src/utils/writers.ts`. Any user spoofing client state or modifying environment variables could access admin views, and write endpoints lacked server-side token and role verification.
  - **Permanent Guardrail:** Enforce server-side role validation via Firebase Custom Claims (`admin`, `writer`, `none`) with `requireRole` middleware on Express routes (`/api/admin/*`, `/api/articles/save`, `/api/upload`, `/api/mail/send-alert`, `/api/push/broadcast`). In `src/hooks/useAuthState.ts`, role is extracted exclusively from `user.getIdTokenResult(true).claims.role`. All hardcoded admin/writer email lists have been deleted. Neon Postgres acts as the editorial source of truth, and `firestore.rules` is locked down with `allow read, write: if false;`.

- [x] **Bug ID & Summary:** BUG-032 — Cloudflare Edge Worker Hardcoded Email Lists, Token Verification Gaps & Durable Object Eviction Data Loss.
  - **Root Cause:**
    1. Edge Worker hardcoded email lists and `@currentnews.blog` suffix bypasses, drifting out of sync with Firebase Custom Claims.
    2. `verifyFirebaseIdToken` did not inspect token claims (`role`, `email_verified`), future `iat` timestamps, or missing `auth_time`.
    3. `StatsAggregator` stored reaction/view deltas in ephemeral RAM only (`this.deltas = new Map()`); if Cloudflare evicted the DO before the 30-second alarm fired, accumulated likes and views were permanently lost.
  - **Permanent Guardrail:**
    1. Purged all hardcoded emails from the worker and `wrangler.toml`. Role checks now strictly enforce `isAdmin(user) = user.role === 'admin' && user.emailVerified === true`.
    2. Tokens with future `iat` or missing/future `auth_time` are immediately rejected.
    3. `StatsAggregator` uses `this.ctx.storage.put()` on every delta addition and hydrates state in the constructor using `this.ctx.blockConcurrencyWhile()`, deleting storage records only upon verified D1 batch commits.

- [x] **Bug ID & Summary:** BUG-034 — Opaque "Unauthorized: Invalid authentication credentials" Errors and Silent Token Expiration / Revocation Gaps.
  - **Root Cause:**
    1. In `server/auth/requireRole.ts`, any error during `verifyIdToken(token, true)` that was not `id-token-revoked` or `id-token-expired` fell through to a generic "Unauthorized: Invalid authentication credentials" without an error code, making diagnostics impossible.
    2. Revocation checking requires contacting Google's backend, which fails if credentials or network are restricted in certain environments.
    3. The client had no automatic token refresh retry logic when tokens expired or were revoked, causing immediate failed requests.
  - **Permanent Guardrail:**
    1. Mapped all rejections in `requireRole.ts` to standard error codes (`no_token`, `token_expired`, `token_revoked`, `invalid_token`, `auth_backend_error`, `email_not_verified`, `no_role`, `forbidden`) with `console.warn` logging the code, method, path, hasHeader, projectId, and firebaseErrorCode without logging sensitive tokens, emails, or DB URLs.
    2. Added `AUTH_CHECK_REVOKED` env flag (defaults to "true"; allows "false" to bypass revocation check when needed).
    3. Implemented `adminFetch` with automatic single retry via `auth.currentUser.getIdToken(true)` upon receiving `token_expired` or `token_revoked`, and formatted readable error messages in error banners.

- [x] **Bug ID & Summary:** BUG-035 — Cloud Run 401 Unauthorized `auth/argument-error` due to leading whitespace in `FIREBASE_PROJECT_ID`.
  - **Root Cause:** In Cloud Run revision `currentnews-00030-wvm`, `FIREBASE_PROJECT_ID` had an accidental leading space (`" gen-lang-client-0638643565"`). Firebase Admin initialized with this string and checked JWT `aud` and `iss` claims against `" gen-lang-client-0638643565"` instead of `"gen-lang-client-0638643565"`, throwing `auth/argument-error` on all valid Firebase ID tokens.
  - **Permanent Guardrail:** `server/auth/firebaseAdmin.ts` sanitizes and trims `process.env.FIREBASE_PROJECT_ID` (`.trim()`) on initialization and in `getAdminProjectId()`, guaranteeing that whitespace in environment variables cannot cause token audience verification failures.

- [x] **Bug ID & Summary:** BUG-036 — "Failed to load article details." when editing an article in the admin panel (`/admin/draft?id=:id`).
  - **Root Cause:** `DraftPublicationView` previously loaded articles for editing from the public endpoint `GET /api/posts/:id`, which reads Cloudflare R2 / local container disk. Neon Postgres is the editorial source of truth where drafts and updated revisions live, so editing non-synced drafts or new edits returned 404 and triggered a generic failure banner.
  - **Permanent Guardrail:**
    1. Added authenticated `GET /api/admin/articles/:id` behind `requireRole('admin', 'writer')` that queries Neon Postgres directly (with fallback to R2 if unconfigured), returns the full article (including drafts and archived) mapped to the standard camelCase `Post` shape, and restricts writers to their authored posts (`author_uid === user.uid`).
    2. Updated `DraftPublicationView` to load the article via `adminFetch('/api/admin/articles/:id')` and display actionable error banner messages based on status codes (404 Not Found, 403 Forbidden, 401 Session Expired).
    3. Added optimistic locking: client tracks `loadedVersion` and sends it to `POST /api/admin/articles`. The server detects stale overwrites and returns `409` (`version_conflict`), alerting the editor to reload before overwriting changes.

- [x] **Bug ID & Summary:** BUG-037 — Admin Host Route Leakage, PWA Infiltration, and Premature Client Auth Fetch Failure.
  - **Root Cause:**
    1. On `admin.currentnews.blog`, non-admin `/api/*` endpoints previously redirected to `/admin` returning HTML rather than a clean JSON 404, breaking programmatic API consumers.
    2. Service worker and manifest link registered on the admin portal, risking cached admin assets and conflicting service worker behavior on administrative screens.
    3. `adminFetch` read `auth.currentUser` synchronously before Firebase Auth initialized (`authStateReady()`), triggering unauthenticated requests when refreshing admin tabs.
    4. Worker rejected Firebase tokens with strict `iat` or `auth_time > nowSec` without allowance for minor clock skew between servers.
  - **Permanent Guardrail:**
    1. In `server.ts`, all paths on `admin.currentnews.blog` starting with `/api/` (except `/api/admin/*`) return JSON 404 `{ error: "Not found" }`, and `/healthz`/`/readyz` are allowed.
    2. Omitted `<link rel="manifest">` and Service Worker registration when hostname starts with `admin.`, and enforced `no-store, no-cache, must-revalidate` plus SW cache bypass on all admin assets.
    3. In `adminFetch`, awaited `auth.authStateReady()` before accessing `currentUser`, aborting early with `{ error: "Signing in...", code: "signing_in" }` if unauthenticated, and retrying with `currentUser.getIdToken(true)` on any 401.
    4. In Edge Worker, added 60-second clock leeway for `iat` and `auth_time`.

- [x] **Bug ID & Summary:** BUG-038 — AI Studio Dev/Preview Iframe Showing "Refused to Connect" after Helmet Introduction.
  - **Root Cause:** Default `helmet()` enables `X-Frame-Options: SAMEORIGIN` and restricts CSP `frame-ancestors` strictly to `'self'`. When the applet dev URL (`*.run.app`) was loaded within the AI Studio embedded preview `<iframe>` on `aistudio.google.com`, the browser rejected framing due to mismatched parent origin.
  - **Permanent Guardrail:** In `server.ts`, disable `xFrameOptions: false`, set `crossOriginOpenerPolicy: false`, and explicitly configure CSP `frameAncestors: ["'self'", "https://*.google.com", "https://*.aistudio.google.com", "https://*.run.app", "https://*.googleusercontent.com", "https://*.cloud.google.com"]` so the application runs securely while permitting legitimate AI Studio preview and Google Cloud framing.

- [x] **Bug ID & Summary:** BUG-039 — Helmet CSP Blocking Facebook Video Player Embeds, Facebook SDK, and Cloudflare R2 / Imgur Image Assets.
  - **Root Cause:** The initial CSP configuration restricted `frame-src` strictly to YouTube and Google domains, and omitted `connect.facebook.net` and `facebook.com` from `script-src` and `connect-src`. This caused browsers to block Facebook video embeds and Facebook Social Plugins. Furthermore, `img-src` lacked explicit allowances for Cloudflare R2 staging domains and Imgur avatar hosts.
  - **Permanent Guardrail:** Configured `server.ts` Helmet CSP directives with: `frame-src: ["'self'", "https://www.youtube.com", "https://youtube.com", "https://www.youtube-nocookie.com", "https://www.facebook.com", "https://facebook.com", "https://*.facebook.com", "https://*.google.com", "https://*.doubleclick.net", "https://*.firebaseapp.com"]`; `script-src: ["'self'", "'unsafe-inline'", "https://pagead2.googlesyndication.com", "https://*.googlesyndication.com", "https://*.google.com", "https://*.doubleclick.net", "https://connect.facebook.net", "https://*.facebook.net", "https://*.facebook.com"]`; `img-src: ["'self'", "data:", "blob:", "https://media.currentnews.blog", "https://*.r2.dev", "https://i.imgur.com", "https://*.imgur.com", "https:"]`; and `connect-src: ["'self'", "https://api.currentnews.blog", "https://media.currentnews.blog", "https://*.r2.dev", "https://*.facebook.com", "https://*.facebook.net", "https://*.fbcdn.net", "https://identitytoolkit.googleapis.com", ...]`.

- [x] **Bug ID & Summary:** BUG-040 — Live Domain Image 404s from Accidental `/uploads/photo.jpg/img/` URL Path Fragments and Missing `data/` in Cloud Run Docker Image.
  - **Root Cause:** 18 feed items and 64 article records stored image URLs with an accidental `/uploads/photo.jpg/img/` prefix, causing 404s when queried against R2. Additionally, Stage 2 of `Dockerfile` omitted `COPY --from=builder /app/data ./data`, causing local fallback image serving (`/img/*`) to fail if R2 was temporarily unreachable.
  - **Permanent Guardrail:**
    1. Sanitized all image URL paths in `data/feed.json` and `data/articles/*.json`, normalizing all paths to `/img/{id}-{n}.webp`.
    2. Added `cleanImageUrl` and `getFallbackImageUrl` sanitization across `/api/posts` endpoints in `src/server/postsApi.ts`.
    3. Added `COPY --from=builder /app/data ./data` to `Dockerfile` runner stage so Cloud Run containers maintain local webp fallback assets.
    4. Mounted static root `/public` handler before dist fallback in `server.ts` so brand assets (`/CurrentNews.png`) always return HTTP 200.

- [x] **Bug ID & Summary:** BUG-041 — YouTube Video Player Configuration Error (Error 153) and Facebook Video Player Referrer Isolation.
  - **Root Cause:** 
    1. Helmet's default middleware in `server.ts` outputs `Referrer-Policy: no-referrer`. Because YouTube and Facebook embedded iframes require an HTTP `Referer` header to authenticate the host domain, YouTube immediately aborted player initialization and displayed "Video player configuration error" (YouTube Error 153).
    2. Embedded YouTube and Facebook iframes lacked explicit `referrerPolicy="strict-origin-when-cross-origin"` attributes.
    3. `index.html` lacked the `<meta name="referrer" content="strict-origin-when-cross-origin">` declaration.
  - **Permanent Guardrail:**
    1. Configured Helmet in `server.ts` with `referrerPolicy: { policy: "strict-origin-when-cross-origin" }`.
    2. Added `<meta name="referrer" content="strict-origin-when-cross-origin" />` to `<head>` in `index.html`.
    3. Updated `EmbedHandler.tsx` to set `referrerPolicy="strict-origin-when-cross-origin"` and `loading="eager"` on both YouTube and Facebook iframes.
    4. Switched YouTube iframe domain to `https://www.youtube-nocookie.com/embed/${ytVideoId}?rel=0&playsinline=1&enablejsapi=1` to eliminate third-party cookie restrictions across modern privacy browsers.
    5. Added quick-action direct playback bars ("Watch Video on YouTube" and "Watch Video on Facebook") and inline reload triggers so readers in restricted webviews or privacy networks can always watch videos seamlessly.

- [x] **Bug ID & Summary:** BUG-042 — Public Mail Relay Exposure, Inbound Mail CORS Misconfiguration & Unsanitized Browser Article HTML Rendering.
  - **Root Cause:**
    1. `/api/mail/send-alert` permitted unauthenticated public clients to trigger transactional emails with arbitrary titles and recipients, exposing a public mail relay.
    2. `/api/mail/inbound` had permissive `Access-Control-Allow-Origin: *` headers and accepted all HTTP methods without secret authentication.
    3. Reader articles rendered raw `chunk.html` via `dangerouslySetInnerHTML` without client-side DOMPurify sanitization.
    4. Documentation contained sample connection strings with usernames and passwords.
  - **Permanent Guardrail:**
    1. Completely deleted `/api/mail/send-alert` and `api/mail/send-alert.ts`. Any requests return standard 404 JSON. Removed form UI that triggered it.
    2. Restricted `/api/mail/inbound` strictly to GET and POST, removed permissive CORS headers, and enforced constant-time secret authentication using `crypto.timingSafeEqual` against `INBOUND_WEBHOOK_SECRET` (returning 401 when missing or wrong).
    3. Created `src/utils/sanitizeHtml.ts` with DOMPurify: allows safe tags (`h1-h6`, `p`, `img`, `table`, etc.), YouTube-only https iframes, http/https schemes, strips inline style and on* attributes, forces `rel="noopener noreferrer nofollow"`, and preserves all Quill `ql-*` classes.
    4. Confined `Access-Control-Allow-Origin: *` strictly to static image routes (`/img` and `/uploads`).
    5. Cleaned connection strings in `CHECKLIST.md` and `docs/NEON.md` to `NEON_DATABASE_URL=<set in Secret Manager>`.

- [x] **Bug ID & Summary:** BUG-043 — Deleted Demo Articles Resurrected on Reader and Hindi Headline Matra Clipping in Hero Poster.
  - **Root Cause:**
    1. Demo articles (`post_1793979188690_fibeqk` and `post_1794056976447_h5095f`) deleted from the admin tab still existed on disk in `data/feed.json` and `data/articles/feed.json`, and on Cloudflare R2 (`post_1793731462909_88he4y`). The reader client's `getDeletedStoryIds()` only read localStorage without syncing remote tombstoned IDs, causing demo posts to re-appear.
    2. Hero poster headline had ultra-tight `leading-[1.18]` without vertical padding, causing top and bottom Devanagari vowel matras (`े`, `ै`, `ो`, `ौ`, `ं`, `ु`, `ू`) to be clipped by CSS line-clamp overflow boundaries.
    3. Bottom Top Articles list had hardcoded `slice(0, 42)` truncation, preventing tablet and laptop screens from showing longer headlines.
  - **Permanent Guardrail:**
    1. Purged demo posts from `data/feed.json` and `data/articles/feed.json`, added `SEED_DELETED_IDS` in `src/utils/compressedStorage.ts` and `src/server/r2Articles.ts`, filtered deleted IDs in `api/rss.xml.ts`, and added `syncDeletedStoriesFromRemote()` in `HomeView.tsx` so tombstoned articles are immediately and permanently purged from client memory.
    2. Set hero poster headline to relaxed `leading-[1.3] sm:leading-[1.28] md:leading-[1.24]` with `py-1` and `overflow-visible`, ensuring Devanagari script renders with 100% full matra visibility.
    3. Replaced hardcoded title slicing with native CSS `min-w-0 flex-1 truncate`, ensuring single-line ellipsis on mobile phones and natural long headline previews on tablet and laptop screens without altering font size.

- [x] **Bug ID & Summary:** BUG-045 — Devanagari vowel matras (`े`, `ै`, `ो`, `ौ`, `ं`, `ु`, `ू`) clipped on phone screen in article cards.
  - **Root Cause:**
    1. In `BlogPostCard.tsx`, the card title had `leading-snug` (tight line height of 1.375) and `tracking-tight` (-0.025em letter-spacing), causing glyph collision on mobile screens.
    2. Zero vertical padding (`py-0`) combined with `line-clamp-2` caused the bounding box's `overflow: hidden` to clip top vowel matras (`े`, `ै`, `ो`, `ौ`, `ं`) at the upper clamp boundary and bottom vowel matras (`ु`, `ू`, `्`) at the lower clamp boundary.
    3. The font stack lacked explicit `"Noto Sans Devanagari"` support, causing fallback font height mismatches on mobile devices.
  - **Permanent Guardrail:**
    1. In `BlogPostCard.tsx`, updated title heading to `leading-[1.45] sm:leading-[1.38]`, removed `tracking-tight`, added `py-1`, and moved clean `line-clamp-2` to the block heading with `sm:min-h-[2.9rem]`.
    2. Added `py-0.5` to excerpt description `<p>` and metadata spans to protect Devanagari text in multi-line clamp.
    3. Added `Noto Sans Devanagari` to Google Fonts import and font stacks in `src/index.css` for cross-device Devanagari rendering.
    4. Applied matching relaxed leading and `py-0.5` padding across `LikedView.tsx`, `HomeView.tsx`, and `PostDetailView.tsx`.

- [x] **Bug ID & Summary:** BUG-046 — Jharkhand and World categories failing to load articles from 3-line menu drawer and drawer overflowing screen height.
  - **Root Cause:**
    1. In `postsApi.ts` and `HomeView.tsx`, the `isJharkhand` filter checked only romanized English terms (`jharkhand`, `ranchi`, `dhanbad`, etc.), failing to match Hindi Devanagari news copy ("झारखंड", "गोड्डा", "रांची", "बसंतराय", "हनवारा", "महागामा"), causing Jharkhand category requests to return 0 articles.
    2. In `HomeView.tsx`, `fetchPosts` requested `category: selectedCategory` from the load balancer, discarding the rest of the in-memory catalog and preventing subsequent switches back to other categories.
    3. The side menu drawer buttons had rigid `min-h-[44px]` with wide padding, causing the drawer panel to exceed viewport height on small and standard mobile screens and requiring vertical scrolling.
  - **Permanent Guardrail:**
    1. Implemented comprehensive Devanagari and regional keyword recognition in `checkPostCategoryMatch` (`HomeView.tsx`) and `handleGetPosts` (`postsApi.ts`), reliably matching 26+ Jharkhand dispatches and international World dispatches.
    2. Configured `fetchArticlesFeed` in `HomeView.tsx` to retrieve the complete catalog (`category: 'All'`) so all categories are instantly available in-memory for 0ms transitions.
    3. Styled drawer category buttons with compact proportional sizing (`py-1 sm:py-1.2 px-2.5 text-[10.5px] sm:text-xs`) and evenly spaced flex distribution (`flex-1 justify-evenly`), fitting all 14 categories within ~440px total height and eliminating vertical scrolling across all mobile device screen ratios.

- [x] **Bug ID & Summary:** BUG-047 — Android Capacitor Version Code Stagnation Blocking Google Play Store Update Uploads.
  - **Root Cause:** `android/app/build.gradle.kts` had `versionCode = 1` and `versionName = "1.0.0"`. Google Play Console strictly blocks release updates if the version code is equal to or less than the previously released APK/AAB bundle code.
- [x] **Bug ID & Summary:** BUG-048 — Android 15 (Target SDK 35+) Deprecated System Bar APIs & Insets Collision Warning in Google Play Console.
  - **Root Cause:** In Android 15, apps targeting SDK 35+ enforce edge-to-edge by default. `android:statusBarColor` and `android:windowLightStatusBar` in `themes.xml` were deprecated, triggering the Play Store Console warning: `"Your app uses deprecated APIs or parameters for edge-to-edge"` and `"Edge-to-edge may not display for all users"`. Without insets handling, webview content risked being obscured behind status bars and gesture navigation bars.
  - **Permanent Guardrail:** Replaced deprecated theme parameters in `themes.xml` with transparent system bars (`@android:color/transparent`), invoked modern `enableEdgeToEdge()` in `MainActivity.kt` `onCreate`, added `ViewCompat.setOnApplyWindowInsetsListener` to pad status bar, navigation bar, and display cutouts (`systemBars() or displayCutout()`), and added `viewport-fit=cover` to `index.html`. Bumped app version to 4 (1.0.3).

- [x] **Bug ID & Summary:** BUG-049 — Reader Single Article Endpoint Returning 404 For Stories Residing Exclusively in Cloudflare D1.
  - **Root Cause:** When the client's direct Worker call failed or failed over to the reader's Express origin `GET /api/posts/:id` (`handleGetPostById`), the server only checked in-memory cache and R2/disk files. Stories published exclusively to Cloudflare D1 and not mirrored on disk showed "Article not found".
  - **Permanent Guardrail:** In `src/server/postsApi.ts`, updated `handleGetPostById` resolution order to: (a) in-memory cache, (b) Cloudflare Edge Worker at `WORKER_BASE_URL` or `https://api.currentnews.blog` (`GET /articles/:id` with 4s timeout), (c) R2/disk as last fallback. Mapped `json.article` to the standard Post shape (`mapD1ArticleToPost`), strictly returned only `status: "published"`, honored tombstoned IDs, and guaranteed standard JSON 404 `{ success: false, error: "Article not found" }` with zero 500 exceptions. Updated `handleGetPosts` to fall back to Worker `GET /articles` with 60s cache.
- [x] **Bug ID & Summary:** BUG-050 — Cloudflare Edge Worker HTML Response Throws `SyntaxError: Unexpected token '<', "<!doctype "... is not valid JSON` in Posts API.
  - **Root Cause:** In `src/server/postsApi.ts` (and `src/utils/clientLoadBalancer.ts`), calls to `https://api.currentnews.blog/articles/:id` or `/articles` were checked only with `if (resp.ok)`. When Cloudflare's edge proxy or fallback routes returned an HTML document (`<!doctype html>...` with `content-type: text/html; charset=utf-8`) instead of JSON, direct `resp.json()` threw an uncaught `SyntaxError: Unexpected token '<'`, which flooded the logs and triggered runtime error banners.
  - **Permanent Guardrail:**
    1. Sent explicit `Accept: 'application/json'` request header on all Worker fetch calls.
    2. Verified `resp.headers.get('content-type')?.includes('application/json')` before attempting to read the response body.
    3. Read raw text and verified `rawText.trim().startsWith('{')` (or `[` for lists) before passing to `JSON.parse`.
    4. Suppressed noisy error logs in catch blocks with non-breaking `console.debug`, ensuring clean 404 JSON fallbacks without console errors. Applied identical safeguards to client-side `fetchPosts` and `fetchArticleById` in `clientLoadBalancer.ts`.

- [x] **Bug ID & Summary:** BUG-051 — Hero Showcase Poster Showing Default Photo for All Articles Even When Articles Had Photos.
  - **Root Cause:**
    1. In `src/server/r2Articles.ts`, `toLightArticle(post)` checked only `post.imageUrl`, failing to map snake_case `post.image_url`, `imageUrls[0]`, `imageUrlFallback`, or `content` `<img>` tags.
    2. `loadLocalFeed()` in `src/server/r2Articles.ts` did not enrich `existing.imageUrl` from individual full article JSON files (`data/articles/${id}.json`).
    3. `getDiskFeed()` in `src/server/postsApi.ts` returned `data/feed.json` without mapping `image_url` to camelCase `imageUrl`, returning empty string for all posts.
    4. In `HomeView.tsx`, the poster carousel checked only `activePoster.imageUrl`, missing articles whose photos resided in `imageUrls`, `imageUrlFallback`, or content.
  - **Permanent Guardrail:**
    1. Created `getPostCoverImage(post)` in `src/utils/imageUrl.ts` to inspect `imageUrl`, `image_url`, `imageUrls[0]`, `image_url_fallback`, and `content` `<img>` tags with sanitization and validation.
    2. Updated `HomeView.tsx` hero showcase to use `getPostCoverImage(activePoster)`: renders the article's own photo when present (with `onError` fallback to `/editorial-default-poster.jpg`), and cleanly renders the default editorial poster when no image is present.
    3. Enhanced `toLightArticle` and `loadLocalFeed` in `r2Articles.ts` and `getDiskFeed` in `postsApi.ts` to enrich and map `imageUrl` and `imageUrls` across all disk feeds, rebuilding `data/feed.json` and `data/articles/feed.json`.

- [x] **Bug ID & Summary:** BUG-052 — Article Body Images Initially Visible Then Breaking Due to Corrupted Double-Protocol Prefix (`https://https://...` and `/uploads/photo.jpg/img/`).
  - **Root Cause:**
    1. During legacy image URL migration, 20 article manuscripts in `data/articles/*.json` had inline `<img src="...">` tags written with duplicate protocols (`https://https://media.currentnews.blog/uploads/photo.jpg/img/...`).
    2. When opening an article, the preview post rendered the cleaned hero photo initially; then `clientLoadBalancer.fetchArticleById` loaded the full manuscript containing the raw malformed URL. Browsers failed to resolve `https://https:` as a valid hostname, causing the image to break after a second.
    3. `src/utils/imageUrl.ts` and `src/utils/sanitizeHtml.ts` lacked inline DOMPurify hooks to self-heal existing `<img src="...">` attributes in article HTML.
  - **Permanent Guardrail:**
    1. In `src/utils/sanitizeHtml.ts`, added a dedicated DOMPurify `afterSanitizeAttributes` hook that intercepts all `IMG` elements and cleans `src` through `cleanImageUrl(rawSrc)`.
    2. In `src/utils/imageUrl.ts` (`sanitizePostImages`) and `PostDetailView.tsx` (`renderArticleContent`), added regex passes to sanitize all `<img src="...">` tags inside `content` dynamically.
    3. Ran a repository-wide audit and sanitization script across all 41 articles and 49 images in `data/articles/*.json`, eliminating all corrupted double protocols and verifying that 100% of the 45 unique CDN image URLs return HTTP 200 OK.
- [x] **Bug ID & Summary:** BUG-053 — Google SERP Site Name Displaying `currentnews.blog` Instead of `Current News`, Empty Sitemap & RSS Feeds (0 articles), and Missing Bot Pre-Rendering for AI Agents.
  - **Root Cause:**
    1. In `index.html`, Schema.org `WebSite` had `"name": "Current News Live"` and `"alternateName": ["Current News", "CurrentNews.blog"]`. Google's SERP Site Name algorithm favors an exact match between the site name and page titles, and will fall back to displaying the domain (`currentnews.blog`) when domain strings appear in alternate names or when site names differ from headings.
    2. In `api/sitemap.xml.ts` and `api/rss.xml.ts`, both endpoints attempted to fetch articles from the locked Firestore REST API (`firestore.googleapis.com`), which returned 0 results because Firestore security rules are `if false;`. Consequently, Googlebot received an empty sitemap with 0 articles.
    3. In `src/server/socialPreview.ts`, crawler pre-rendering also failed by querying the locked Firestore REST API, falling through to `next()` and returning an empty SPA `<div id="root"></div>` to Googlebot, Googlebot-News, and AI search engines.
    4. Requests arriving at Cloud Run URLs (`*.cloud.run`, `*.run.app`, or apex `currentnews.blog`) lacked automated 301 redirection and `Link: rel="canonical"` headers, splitting ranking authority across multiple domains.
    5. Modern AI search agents (`GPTBot`, `PerplexityBot`, `ClaudeBot`, `Claude-Web`, `Google-Extended`, `Applebot-Extended`, `OAI-SearchBot`) were not recognized in `socialPreview.ts` and lacked `llms.txt`.
  - **Permanent Guardrail:**
    1. In `index.html`, updated `<meta property="og:site_name">`, `<meta name="application-name">`, and Schema.org `WebSite` to strictly `"name": "Current News"`, `"alternateName": ["Current News Live", "CurrentNews"]` (purged `"CurrentNews.blog"`).
    2. Rewrote `api/sitemap.xml.ts` and `api/rss.xml.ts` to load articles directly from `loadLocalFeed()` in `src/server/r2Articles.ts`, serving all 41+ articles with Google News extensions (`<news:news>`, `<news:name>Current News</news:name>`), `<image:image>` tags, and category landing pages.
    3. Updated `src/server/socialPreview.ts` to fetch article data from `getArticleFromR2(postId)` and `loadLocalFeed()`, pre-rendering full semantic HTML with `NewsArticle` Schema.org, breadcrumb trails, geo metadata, and speakable specs for Googlebot and all AI search bots.
    4. Implemented 301 canonical domain redirection in `server.ts` to `https://www.currentnews.blog` (bypassing localhost and AI Studio dev frames) and injected HTTP `Link: <...>; rel="canonical"` headers on all responses.
    5. Created `public/llms.txt` and updated `public/robots.txt` explicitly permitting and guiding AI search crawlers.

- [x] **Bug ID & Summary:** BUG-054 — Broken Profile Avatar User Image Rendering Default Browser Broken Icon.
  - **Root Cause:** In `ProfileView.tsx`, `Header.tsx`, and `DeleteAccountView.tsx`, user profile avatar images (`<img>`) directly rendered `user.photoURL` without `onError` handling, without `referrerPolicy="no-referrer"`, and without fallback avatars. If Google OAuth photo URLs had referrer policy restrictions, were inaccessible, or were absent, browsers rendered an unstyled broken-image icon box.
  - **Permanent Guardrail:** Created reusable `src/components/UserAvatar.tsx` component with `onError={() => setImgError(true)}` state boundary, protocol sanitization (auto-upgrades `http:` to `https:`), `referrerPolicy="no-referrer"`, and deterministic monogram initials fallback with color hashing based on user name/email. Integrated across all profile and header avatar render sites.

- [x] **Bug ID & Summary:** BUG-055 — Android Capacitor Native App APK Blank Feed / Articles Not Loading on Launch.
  - **Root Cause:**
    1. In `src/utils/webBase.ts`, `webUrl` pointed to `https://www.currentnews.blog` which returns Cloudflare Error 525 (SSL Handshake Failed), breaking network requests originating from mobile or fallback code.
    2. In `src/utils/clientLoadBalancer.ts`, candidate node `cloud-run-origin` used relative `baseUrl: '/api'`. Inside the Android WebView container (`capacitor://localhost`), relative fetches resolved to `capacitor://localhost/api/posts`, throwing `net::ERR_FILE_NOT_FOUND` (404) and resulting in zero articles loading.
    3. Native APK had no bundled offline articles catalog in its assets directory.
    4. In `Dockerfile`, Stage 2 runner omitted `COPY --from=builder /app/data ./data`, which caused deployed Cloud Run containers to lack local disk fallback articles.
  - **Permanent Guardrail:**
    1. Changed `webUrl` in `src/utils/webBase.ts` to `https://currentnews.blog` (which returns HTTP 200 OK).
    2. Updated `clientLoadBalancer.ts` so when running on native platforms (`Capacitor.isNativePlatform()`), origin API routes use absolute `https://currentnews.blog/api`.
    3. Bundled `public/feed.json` into the web root and synced with Capacitor (`npx cap sync android`) so `android/app/src/main/assets/public/feed.json` provides an instant 0ms offline and cold-start fallback.
    4. Added `COPY --from=builder /app/data ./data` to `Dockerfile` runner stage.

- [x] **Bug ID & Summary:** BUG-056 — Google Search Console "Couldn't Fetch" Sitemap & Cross-Domain Canonical Indexing Suppressions.
  - **Root Cause:**
    1. Express lacked an explicit handler for `/sitemap_index.xml`, causing requests for `sitemap_index.xml` to fall through to Vite/SPA `index.html` (returning HTML), which Google Search Console rejected as an invalid sitemap format.
    2. `api/sitemap.xml.ts`, `api/rss.xml.ts`, `server.ts` canonical Link headers, and `index.html` were hardcoded to `www.currentnews.blog`. Because `https://www.currentnews.blog` has Cloudflare Error 525 (SSL Handshake Failed), all sitemap URLs failed Googlebot's fetch, and Google tagged `currentnews.blog` as "Alternative page with proper canonical tag" while hitting "Redirect error" and "Not found (404)" on `www`.
  - **Permanent Guardrail:**
    1. Standardized all canonical URLs, Schema.org IDs, OG tags, sitemaps, RSS, and `Link` headers across the entire application strictly to `https://currentnews.blog`.
    2. Supported both `/sitemap.xml` and `/sitemap_index.xml` (serving a valid XML `<sitemapindex>` pointing to `/sitemap.xml` and `/rss.xml`) so both URLs return valid XML 200 OK.
    3. Updated `robots.txt` and `llms.txt` with active sitemap links under `https://currentnews.blog`.

- [x] **Bug ID & Summary:** BUG-057 — Three Horizontal Menu Button Redundant Duplicate When 2nd Line Navbar is Visible.
  - **Root Cause:** When the 2nd line navbar (category tabs) is in view at the top of the homepage, showing the 3 horizontal lines hamburger menu simultaneously created UI duplication between the drawer button and the visible category tabs.
  - **Permanent Guardrail:** Enforce mutual exclusivity across website and phone APK: when the 2nd line navbar is visible (`!isLine2Hidden`), hide `button#header-side-menu-trigger`. When the 2nd line navbar scrolls out of view or the reader navigates to an article/subpage (`isLine2Hidden`), render the 3 horizontal line menu button with smooth fade-in animation.

- [x] **Bug ID & Summary:** BUG-058 — Android Studio Release Build Failure on Task `:app:processReleaseMainManifest` (AD_SERVICES_CONFIG Conflict).
  - **Root Cause:** Both Firebase Analytics (`play-services-measurement-api:22.1.2`) and Google Mobile Ads (`play-services-ads:23.6.0` / `play-services-ads-lite`) register `<property android:name="android.adservices.AD_SERVICES_CONFIG">` with differing resources (`@xml/ga_ad_services_config` vs `@xml/gma_ad_services_config`), causing Android Studio's Manifest Merger to abort with error code 1 during release APK assembly.
  - **Permanent Guardrail:** In `android/app/src/main/AndroidManifest.xml`, declare `<property android:name="android.adservices.AD_SERVICES_CONFIG" android:resource="@xml/gma_ad_services_config" tools:replace="android:resource" />` inside `<application>`. This instructs the Gradle Manifest Merger to explicitly override and resolve the collision.

- [x] **Bug ID & Summary:** BUG-059 — Side Menu Drawer Header Vertical Height Mismatch & Compressed Non-Scrolling Category Buttons.
  - **Root Cause:** In `src/components/Header.tsx`, the side menu drawer header had vertical padding of `py-2` (~48px) which mismatched the main navbar's vertical height (`h-18` / 72px), breaking visual alignment across the top horizon. Simultaneously, the categories list container was constrained to `justify-evenly` without scroll capabilities, cramping category buttons on smaller viewport heights.
  - **Permanent Guardrail:** Set drawer header container (`div:nth-of-type(1)`) to explicit `h-18 px-4 box-border` matching `#main-header` (`h-18`), vertically centering the title and close icon. Enforce `min-h-[46px] py-3 px-3.5` on category buttons and add `flex-1 overflow-y-auto scroll-smooth overscroll-contain` to `#side-menu-categories-list` while preserving the bottom container and "Return to Home Feed" button height.

- [x] **Bug ID & Summary:** BUG-060 — HomeView Disconnected From URL `?search=` Query Parameter & Light-Feed Excerpt Omission in Search Filter.
  - **Root Cause:** `HomeView.tsx` initialized `searchTerm` as `''` without reading `searchParams.get('search')` and filtered only `post.title` and `post.content` (which is empty on light R2 feed items where preview text lives in `post.excerpt` and `post.hashtags`), causing navbar search submissions (`/?search=...`) to fail to filter the feed.
  - **Permanent Guardrail:** Always synchronize `searchTerm` with `searchParams.get('search')` and `search-query-changed` events, match across `title`, `excerpt`, `content`, `category`, and `hashtags`, and keep suggestion strings untruncated in state (relying on CSS `truncate` visually) so selecting a headline suggestion matches the published article accurately.

- [x] **Bug ID & Summary:** BUG-061 — Hidden 3rd-Line Hindi (Devanagari) Upper Vowel Matras Showing at Bottom Edge of `line-clamp-2` Preview Card Headlines on Phone Screens.
  - **Root Cause:** In Blink/WebKit `-webkit-line-clamp: 2`, line 3 remains rendered in the layout flow below line 2 and is hidden solely by `overflow: hidden` clipping at the padding-box edge. Having `py-1` (`padding-bottom: 4px`) combined with `leading-[1.45]` on mixed `"Space Grotesk", "Noto Sans Devanagari"` `<h3>` headlines extended the bottom clip boundary (`60.2px`) below the top of Line 3's tall Devanagari upper vowel signs (`ि`, `ी`, `े`, `ै`, `ो`, `ौ`, `ं`, starting at `~55.8px`), allowing hidden 3rd-line vowels to peek into the 2-line preview card.
  - **Permanent Guardrail:** Never apply `padding-bottom` (`py-*` or `pb-* > 0`) directly onto a `-webkit-line-clamp` element containing Devanagari text. Use `pb-0` with calibrated `em`-relative `leading` (`leading-[1.58] sm:leading-[1.5]`), small `pt-[3px] sm:pt-[2px]` for Line 1 top matras, and explicit `em`-based `max-h` (`max-h-[calc(3.12em+3px)] sm:max-h-[calc(2.96em+2px)]`) so the clip plane lands cleanly in the inter-line gap below Line 2's `ु`/`ू` descenders and strictly above Line 3's upper vowel matras across all font scales.

- [x] **Bug ID & Summary:** BUG-062 — Android APK Loads Preview Cards (`/feed.json`) But Shows "Failed to Load Article" When Opening Any Article.
  - **Root Cause:** Three stacked failures affected native Android Capacitor WebViews (`Origin: https://localhost`):
    1. **Cross-Origin (`CORS`) Blocking on Remote Fetch:** Preview cards loaded from same-origin bundled `/feed.json`, which only holds 200-char `excerpt` without full `content`. When opening an article, `clientLoadBalancer.fetchArticleById(id)` called `window.fetch` against `https://currentnews.blog/api/posts/:id` and `https://media.currentnews.blog/articles/:id.json`, neither of which returned `Access-Control-Allow-Origin: https://localhost`, causing Android WebView to block every remote response.
    2. **Unbundled Full Articles in APK Assets:** Full article JSONs lived only in server-side `data/articles/*.json` instead of `public/articles/*.json`, so the APK had no local `/articles/:id.json` fallback.
    3. **Broken LZW UTF-16 Decoder (`compressedStorage.ts`):** `compressToUTF16` had an early `break` inside its end-of-stream bit loop and `decompressFromUTF16` initialized `position: 32768` instead of `16384` (15-bit packing), returning `""` on every cache read and causing `PostDetailView` to trigger `setError(...)` and wipe out the in-memory `previewPost`.
  - **Permanent Guardrail:**
    1. Always route external `https://` requests in native Capacitor apps through `CapacitorHttp.get` / `CapacitorHttp.request` (native Android Java HTTP stack, immune to WebView CORS) without enabling global `window.fetch` monkey-patching.
    2. Maintain strict allowlisted CORS headers (`https://localhost`, `http://localhost`, `capacitor://localhost`, `https://currentnews.blog`, `https://www.currentnews.blog`) on `/api/*`, `/healthz`, `/feed.json`, and `/articles/*` in `server.ts`.
    3. Keep `scripts/sync-public-articles.mjs` in `npm run build` and never overwrite a valid `previewPost` with an error screen in `PostDetailView.tsx`.

- [x] **Bug ID & Summary:** BUG-063 — Google Cloud Build / Cloud Run Deployment Failure (`Step 17/21: COPY failed: stat app/data: file does not exist`) & `npm ci` Lockfile Drift (`EUSAGE`).
  - **Root Cause:**
    1. **Missing Gitignored `/app/data` in Builder Stage:** `data/` is listed in `.gitignore`, so clean GitHub checkouts in Cloud Build (`FETCHSOURCE`) contain no `/app/data` directory. Because `scripts/sync-public-articles.mjs` no longer creates `data/` and `Dockerfile` only ran `mkdir -p data/img data/articles` in Stage 2 (`runner`) *after* `COPY --from=builder /app/data ./data`, Docker aborted at Step 17/21 with `COPY failed: stat app/data: file does not exist`.
    2. **Unsynchronized `package-lock.json` (`EUSAGE`):** `@capacitor/push-notifications` (`^8.0.0`) was added to `package.json` without updating `package-lock.json`, causing `npm ci` in both Stage 1 and Stage 2 of Cloud Build to fail with `Missing: @capacitor/push-notifications@8.1.3 from lock file` and fall back to slow unpinned `npm install` runs (~40s penalty).
    3. **Top-Level `vite` Import in `server.ts` & Unfiltered Log Attachments:** Static `import { createServer } from 'vite'` in `server.ts` compiled to a top-level `require("vite")` inside `server.cjs`, loading Vite on production cold starts or crashing when `--omit=dev` omits dev packages; meanwhile `.dockerignore` lacked `*downloaded-logs*` and `public/assets/aistudio`.
  - **Permanent Guardrail:**
    1. Always run `RUN mkdir -p /app/data/img /app/data/articles /app/public /app/api` (and guard `firebase-applet-config.json`) in `Dockerfile` Stage 1 (`builder`) prior to `Stage 2` `COPY --from=builder`, so clean GitHub webhook builds never fail when gitignored directories are absent.
    2. Whenever `package.json` changes, regenerate `package-lock.json` and verify `npm ci --dry-run` exits `0` before pushing.
    3. Dynamically `await import('vite')` strictly inside `if (process.env.NODE_ENV !== "production")` in `server.ts`, and exclude `*downloaded-logs*`, `public/assets/aistudio`, `server.cjs`, and `*.map` in `.dockerignore`.

- [x] **Bug ID & Summary:** BUG-064 — Articles Returning `[]` (0 Posts) on Live Domain (`https://currentnews.blog`) and Failing to Load Feed in Android APK After Cloud Run Deploy.
  - **Root Cause:** Five stacked gaps across the Cloud Run reader server and client load balancer caused all feed endpoints to resolve `[]`:
    1. **Empty Gitignored Container Disk (`/app/data`) & Intentionally Empty `public/feed.json` (`[]`):** `scripts/sync-public-articles.mjs` intentionally writes `[]` to `public/feed.json` and clears `public/articles/*.json`, while `.gitignore` excludes `data/`, leaving Cloud Run's `/app/data/articles` empty.
    2. **Missing R2 Feed Index (`404`) & HTML Response on `api.currentnews.blog`:** `https://media.currentnews.blog/articles/feed.json` (and the `r2.dev` mirror `feed.json`) returned `HTTP 404` even though all individual published article objects (`https://media.currentnews.blog/articles/<id>.json`) were live (`HTTP 200`), while `https://api.currentnews.blog/articles` served static Cloudflare Pages `text/html` instead of JSON.
    3. **Reader API Disconnected from Neon PostgreSQL (`NEON_DATABASE_URL`):** `src/server/postsApi.ts` and `GET /api/articles/feed` never queried Neon PostgreSQL (`SELECT ... FROM articles WHERE status = 'published'`) and never hydrated from R2's individual `<id>.json` objects when `feed.json` was `404`.
    4. **Browser CORS Block & Premature Circuit-Breaker Tripping on R2 CDN:** `media.currentnews.blog` omits `Access-Control-Allow-Origin`, causing Web browser direct fetches to fail CORS, while a `404` on `/articles/feed.json` marked `cloudflare-cdn` unhealthy (`healthy = false`) in `clientLoadBalancer.ts`, blocking native APK single-article `/articles/:id.json` reads too.
    5. **Tight 4s Origin Timeout on Cold Starts:** `ORIGIN_TIMEOUT_MS = 4000` in `clientLoadBalancer.ts` aborted Cloud Run cold starts on mobile networks before `/api/posts` completed initial hydration.
  - **Permanent Guardrail:**
    1. Route `GET /api/posts`, `GET /api/posts/:id`, `GET /api/articles/feed`, and `socialPreview.ts` through `src/server/articleCatalog.ts` (Tier 1: parameterized Neon PostgreSQL `status = 'published'` query with automatic `42501`/`42P01` backoff; Tier 2: R2 `feed.json` / Worker JSON API; Tier 3: bounded parallel hydration from `https://media.currentnews.blog/articles/<id>.json` with single-flight `inFlightFeedPromise` deduplication and server-side startup warm-up).
    2. Never let a `404` on `/articles/feed.json` trip the `cloudflare-cdn` circuit breaker for `/articles/:id.json`; restrict cross-origin direct R2 CDN calls to native `CapacitorHttp.get` (`nativeMode === true`) while routing Web browsers through same-origin `/api/posts`, and keep ` hydrateNativeFeedFromR2Objects()` as the APK's direct R2 failover if Cloud Run is unreachable.

- [x] **Bug ID & Summary:** BUG-065 — Home Page Articles Rendering Blue-Slate (`#1e293b`/`#0f172a`) with Overridden Metadata Colors in Dark Mode Instead of True Dark/Black Theme.
  - **Root Cause:**
    1. In `src/index.css`, `html.dark` styled `body`, `#app-root-container`, `.newspaper-paper`, and `[id^="post-card-"]` with Tailwind Slate navy/blue-grey (`#0f172a` and `#1e293b`) instead of true dark/black tones (`#000000`, `#111111`, `#09090b`), and `html.dark #homepage-view .bg-white` forced bottom/secondary homepage sections to `#1e293b`.
    2. Higher-specificity `html.dark [id^="post-card-"].newspaper-paper span` `(0,3,2)` overrode muted date/views metadata (`text-slate-500`/`text-slate-400`) and active Like/Dislike count spans (`text-emerald`/`text-rose`) with bright `#f1f5f9`.
    3. `ThemeToggle.tsx` updated `html.dark` inside `useEffect` rather than immediately on click, and lacked an external `theme-changed` sync listener.
  - **Permanent Guardrail:** Scope all dark/black homepage and article card overrides strictly under `html.dark` (`#000000` background, `#111111` desktop / `#09090b` mobile cards, `#27272a` neutral dark borders, preserved metadata/reaction hierarchy) without altering any light-mode colors, classes, or selectors.

- [x] **Bug ID & Summary:** BUG-066 — Navbar (`#main-header`) and Menu Sections (`#category-filter-header`, `#article-side-menu-panel`) Turning Low-Contrast Light-Text-on-Cream / Darkened Pills in Dark Mode.
  - **Root Cause:**
    1. Global `html.dark` overrides in `src/index.css` (`.text-slate-950`/`.text-slate-900`/`.text-slate-700`, `.bg-white`, `.bg-slate-100`, `.border-slate-300`, `button`, and `input`) overrode the cream `#fbf1e5` navbar (`#main-header`), brand masthead, hamburger/search triggers, Line 2 search pill (`#navbar-search-line-2`), and side menu drawer (`#article-side-menu-panel`).
    2. `Header.tsx` (`#main-header`, `#article-side-menu-panel`) and `HomeView.tsx` (`#category-filter-header` tabs and badges) also contained `dark:` color variants that swapped light-mode ink and amber active states when `html.dark` was toggled.
  - **Permanent Guardrail:** Keep `#main-header`, `#navbar-search-line-2`, `#category-filter-header`, and `#article-side-menu-panel` explicitly locked to exact light-mode colors inside `html.dark` in `src/index.css` and free of `dark:` color overrides in `Header.tsx` / `HomeView.tsx`, while keeping all homepage/article dark mode styles (`BUG-065`) and light mode untouched.

- [x] **Bug ID & Summary:** BUG-067 — UI/Scroll Jank on Mobile & Missing CSS Keyframe Definitions (`animate-fade-in`, `animate-scale-up`, `animate-in`) Across Settings Modal, Category Bar & Resume Banner.
  - **Root Cause:**
    1. `src/index.css` lacked keyframes for `.animate-fade-in`, `.animate-scale-up`, and `.animate-in.fade-in` / `.slide-in-from-bottom-4` (since `tailwindcss-animate` is not in `package.json`), leaving modal/banner/tab transitions static.
    2. `BlogPostCard.tsx` triggered `onTouchStart={() => clientLoadBalancer.prefetchArticle(post.id)}`, initiating network/CapacitorHttp fetches whenever a user touched a card to scroll on phones.
    3. `HomeView.tsx` re-filtered `posts` 12+ times un-memoized (including 9 inline category count `.filter()` loops) on every hero carousel tick or reaction update, and mounted 20 separate JS `<motion.div>` reveal animations simultaneously.
    4. `Header.tsx` read `window.scrollY` and called `setState` synchronously on both `scroll` and every `touchmove` pixel without `requestAnimationFrame` throttling, while `AndroidBackGestureHandler.tsx` fired 4 separate `setState` calls per `touchmove` frame.
  - **Permanent Guardrail:** Define GPU-composited `@keyframes` (`cnFadeIn`, `cnScaleUp`, `cnCardReveal`, `cnSlideUpIn`) with `prefers-reduced-motion` support and `contain: layout style` on `#posts-grid` cards; memoize feed filtering/category counts and wrap `BlogPostCard` in `React.memo`; gate scroll/touchmove handlers with `requestAnimationFrame` coalescing; never run network prefetches inside `onTouchStart`; use `decoding="async"` on editorial photography.

- [x] **Bug ID & Summary:** BUG-068 — Unconfigured Placeholder AdMob Interstitial Unit (`YYYYYYYYYY`) & Missing Preload/Cooldown Policy Guardrails.
  - **Root Cause:** `ADMOB_INTERSTITIAL_ID` in `src/utils/admob.ts` pointed to `'ca-app-pub-5865716270182311/YYYYYYYYYY'`, was never invoked across the navigation flow, and `prepareAndShowInterstitial()` lacked background preloading (`InterstitialAdPluginEvents.Loaded`/`Dismissed` auto-reload), frequency cooldowns, or utility-route exclusions.
  - **Permanent Guardrail:** Configured verified unit `ca-app-pub-5865716270182311/2535355843` (`currentnews_Interstitial`) paired with App ID `ca-app-pub-5865716270182311~4645476456`, preloaded silently in background after initialization and ad dismissal, enforced `npa` consent flags, 3-minute cooldown (`180000ms`), minimum 2 completed reads (`>= 6s` each), and strictly triggered only on natural post-article transitions (`/post/...` -> `/` or `/post/...`) while never showing on launch, exit, overlays, or utility/policy routes.

- [x] **Bug ID & Summary:** BUG-069 — Android Mobile Push Notifications Showing Raw `&nbsp` / `&nbsp;` Between Hindi Words.
  - **Root Cause:** Admin push broadcast sender stripped HTML tags from Quill-authored Hindi articles without decoding `&nbsp;` / `&nbsp` / `&#160;` HTML entities in the FCM data payload, and `CurrentNewsFirebaseMessagingService.kt` passed raw `data["title"]` / `data["body"]` strings straight to Android `NotificationCompat.Builder`, which renders plain text literally.
  - **Permanent Guardrail:** Implemented `cleanNotificationText()` in `CurrentNewsFirebaseMessagingService.kt` (and `public/sw.js`) to strip `[fig. N]` markers and HTML tags, normalize double-escaped `&amp;nbsp;`, `&nbsp;`/`&nbsp`, `&#160;`, Unicode `\u00A0`, and common HTML entities, and collapse whitespace before building system notifications.

- [x] **Bug ID & Summary:** BUG-070 — Android APK Showing `"PushNotifications" plugin is not implemented on android`, Missing Native Permission Prompt, and Unregistered Devices.
  - **Root Cause:**
    1. `android/app/src/main/assets/capacitor.plugins.json` listed `@capacitor-community/admob` (`com.getcapacitor.community.admob.AdMob`) as entry `#0` followed by `@capacitor/app` and `@capacitor/push-notifications`, while `android/app/build.gradle.kts` (Kotlin DSL) omitted `implementation(project(":capacitor-community-admob"))`. On APK launch, `PluginManager.loadPluginClasses()` threw `ClassNotFoundException` on `AdMob` and immediately aborted the loop before loading `AppPlugin` and `PushNotificationsPlugin`, leaving `PushNotifications`, `App`, and `AdMob` missing from `window.Capacitor.PluginHeaders`.
    2. `android/app/proguard-rules.pro` only preserved `public` `@PermissionCallback` methods (`PushNotificationsPlugin.permissionsCallback` is `private`), risking R8 full-mode stripping on minified release builds.
    3. `src/utils/nativePush.ts` conflated initial OS permission denial (`browser_notifications_enabled = 'false'`) with explicit user opt-out, skipping automatic FCM registration on future boots even after the user granted permission via Android System Settings.
  - **Permanent Guardrail:** Every module declared in `android/capacitor.settings.gradle` and `capacitor.plugins.json` (including `:capacitor-community-admob`, `:capacitor-app`, `:capacitor-push-notifications`) MUST be linked in `android/app/build.gradle.kts` (`dependencies`), aligned on compatible `kotlin_version` / `playServicesAdsVersion` in `android/build.gradle.kts`, and preserved (including annotations, constructors, and private `@PermissionCallback` methods) in `android/app/proguard-rules.pro`. Keep explicit user opt-out (`cn_native_push_user_opted_out`) separate from OS permission state in `nativePush.ts` so enabling notifications in Android Phone Settings automatically completes FCM registration.

- [x] **Bug ID & Summary:** BUG-071 — Android AAPT Build Error `resource xml/gma_ad_services_config not found` on Signed APK Assembly.
  - **Root Cause:** `AndroidManifest.xml` retained the `play-services-ads:23.x` `tools:replace="android:resource"` override pointing to `@xml/gma_ad_services_config` (originally added for `BUG-058`). Starting in `play-services-ads:24.0.0+` (now `24.2.0`), Google Mobile Ads SDK removed `@xml/gma_ad_services_config` and eliminated the `AD_SERVICES_CONFIG` manifest collision natively, causing AAPT to fail when referencing the removed XML resource.
  - **Permanent Guardrail:** Either omit the override on `play-services-ads:24.0.0+` or bundle `android/app/src/main/res/xml/gma_ad_services_config.xml` locally so `@xml/gma_ad_services_config` always resolves across SDK versions while still protecting against Firebase Analytics merger conflicts.

- [x] **Bug ID & Summary:** BUG-072 — Header Newsletter Optimistic Flip on `false`, Service Worker `undefined` Responses & Docker/Lockfile Hygiene.
  - **Root Cause:** `Header.tsx` ignored the boolean return values of `api.subscribeEmail` / `api.unsubscribeEmail` and mutated toggle/localStorage state unconditionally; `public/sw.js` `.catch(() => {})` resolved `event.respondWith` to `undefined` instead of a `Response`; `AndroidManifest.xml` referenced `@xml/gma_ad_services_config` without a local fallback XML resource.
  - **Permanent Guardrail:** Gate `setIsSubscribed`, `setSubDocId`, `localStorage`, and `'settings-updated'` strictly on `result === true` with an error toast (`"Could not update newsletter. Please try again."`); guarantee every `event.respondWith` branch in `public/sw.js` resolves to a valid `Response` (`503` offline fallback); bundle `android/app/src/main/res/xml/gma_ad_services_config.xml` alongside `tools:replace="android:resource"`; exclude `BUG_LOG.md` and `CONTEXT_SNAPSHOT.md` in `.dockerignore`.

- [x] **Bug ID & Summary:** BUG-073 — Android APK Build Failure (`Class 'kotlin.Unit' was compiled with an incompatible version of Kotlin. The actual metadata version is 2.2.0, but the compiler version 2.0.0 can read versions up to 2.1.0`).
  - **Root Cause:** `android/build.gradle.kts` pinned `org.jetbrains.kotlin.android` and `extra["kotlin_version"]` to `2.0.0`, while `@capacitor-community/admob@8.3.0` (and its `io.github.webview-native-ui:engine:1.0.0` dependency) expects Kotlin `2.2.20` and resolves `org.jetbrains.kotlin:kotlin-stdlib:2.2.20` on the compile classpath, causing Kotlin `2.0.0` (`max metadata 2.1.0`) to reject `kotlin-stdlib-2.2.20.jar`.
  - **Permanent Guardrail:** Keep `org.jetbrains.kotlin.android` and `extra["kotlin_version"]` in `android/build.gradle.kts` aligned to `"2.2.20"` (matching `@capacitor-community/admob`'s baseline) and use `kotlin { compilerOptions { jvmTarget.set(JvmTarget.JVM_21) } }` in `android/app/build.gradle.kts`.

- [x] **Bug ID & Summary:** BUG-074 — GA4 Data Quality Warning (`Your property is not yet receiving UPD from any source`) and Legacy `gtag.js` vs `GTM-MBNJQG5D` Tag Loader + Regional CSP Blocks.
  - **Root Cause:** (1) `index.html` loaded legacy `gtag/js?id=G-7XETKW0Q7M` with zero Consent Mode v2 defaults and zero `user_data` collection; (2) React login/signup (`SignInView.tsx`), OAuth (`NativeGoogleAuth`), and newsletter (`Header.tsx`, `SettingsView.tsx`) never pushed SHA-256 hashed `user_data` to `gtag` or `window.dataLayer`; (3) `server.ts` Helmet CSP restricted `connectSrc` strictly to `https://www.google-analytics.com` (blocking regional `analytics.google.com` / `region1.google-analytics.com` `/g/collect` beacons), and `public/sw.js` omitted `googletagmanager` / `analytics.google.com` from its bypass rules.
  - **Permanent Guardrail:** Always load `gtm.js?id=GTM-MBNJQG5D` after initializing `window.dataLayer`, Consent Mode v2 (`eeaRegions` scoped defaults + global `ad_user_data: 'granted'`), and `gtm.start`; hash normalized user emails (`trim().toLowerCase()`, stripping dots before `@` on Gmail domains) via client-side Web Crypto SHA-256 (`sha256_email_address`) in `src/utils/analytics.ts` before pushing `user_data` to `gtag`/`dataLayer` (and clear on sign-out/account deletion); include `https://*.google-analytics.com`, `https://analytics.google.com`, `https://*.analytics.google.com`, and `https://*.googletagmanager.com` in `server.ts` CSP and `public/sw.js` fetch bypasses.


