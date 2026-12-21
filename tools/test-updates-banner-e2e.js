/**
 * Black-Box Acceptance & Regression Suite for Updates & Category Archive Header Banners
 *
 * Verifies ORIGINAL_REQUEST.md & SPEC.md §6 acceptance criteria:
 * 1. WP Admin `Posts -> Updates Banner` (`edit.php?page=kiwatinook-updates-banner`):
 *    - Renders image picker, preview, Remove Image button, and categories summary table.
 *    - Clearing, assigning via wp.media modal, saving, and restoring initial option updates
 *      DB and /updates/ live.
 * 2. WP Admin `Posts -> Categories` (`edit-tags.php?taxonomy=category`, `term.php`, Quick Edit):
 *    - Add New Category exposes banner field; creating an unconfigured category renders
 *      fallback gradient on its archive (does NOT inherit Updates "All" banner).
 *    - Consecutive AJAX category creation keeps nonce intact and persists banner image.
 *    - Edit Category assigns/clears banner image via wp.media + Remove Image.
 *    - Quick Edit preserves existing category banner term meta.
 * 3. Frontend Rendering, Overlay/Accent, Header Clearance, Fallback, & Scope Isolation:
 *    - /updates/ -> media_1797538519231_3bcb5f6d.jpg
 *    - /category/news/ -> media_1797538505172_0749e3fc.jpg
 *    - /category/newsletter/ -> media_1797538511592_49564ea4.jpg
 *    - /category/uncategorized/ -> .updates-hero--fallback (linear-gradient, no img)
 *    - Single post -> .single-post-hero preserved, zero .updates-hero
 *    - Zero PHP errors/warnings/notices, zero console errors, zero failed asset requests.
 */

import { BASE_URL, createBrowser } from './config.js';
import { execFileSync } from 'child_process';
import crypto from 'crypto';
import { pathToFileURL } from 'url';

const WP_CONTAINER = 'indigenoustourismmanitobawordpress_appserver_1';

function wpCli(args) {
  try {
    return execFileSync(
      'docker',
      ['exec', '-u', 'www-data', WP_CONTAINER, 'wp', '--path=/app/wordpress', ...args],
      { stdio: ['ignore', 'pipe', 'pipe'] }
    )
      .toString()
      .trim();
  } catch (dockerErr) {
    try {
      return execFileSync('lando', ['wp', ...args], { stdio: ['ignore', 'pipe', 'pipe'] })
        .toString()
        .trim();
    } catch (landoErr) {
      throw new Error(dockerErr.stderr?.toString() || dockerErr.message);
    }
  }
}

function getTermMeta(termId, key) {
  try {
    return wpCli(['term', 'meta', 'get', String(termId), key]);
  } catch {
    return '';
  }
}

function hasPhpErrors(html) {
  if (!html) return null;
  const patterns = [
    /<b>(?:Fatal error|Parse error|Warning|Notice|Deprecated)<\/b>\s*:/i,
    /(?:Fatal error|Parse error|Warning|Notice|Deprecated):\s+[^\n<]+ in \/app\/wordpress\//i,
  ];
  for (const re of patterns) {
    const match = html.match(re);
    if (match) return match[0];
  }
  return null;
}

async function selectImageInMediaModal(page) {
  const modal = page.locator('.media-modal:visible');
  await modal.waitFor({ state: 'visible', timeout: 15000 });

  // Ensure Media Library tab is active if present
  const libraryTab = modal.locator('.media-menu-item', { hasText: 'Media Library' });
  if (await libraryTab.count()) {
    const isActive = await libraryTab.first().evaluate((el) => el.classList.contains('active'));
    if (!isActive) {
      await libraryTab.first().click();
    }
  }

  const firstAttachment = modal.locator('.attachments .attachment').first();
  await firstAttachment.waitFor({ state: 'visible', timeout: 15000 });
  await firstAttachment.click();

  const selectBtn = modal.locator('.media-button-select');
  await page.waitForFunction(
    () => {
      const btn = document.querySelector('.media-modal .media-button-select');
      return btn && !btn.disabled;
    },
    { timeout: 10000 }
  );
  await selectBtn.click();
  await modal.waitFor({ state: 'hidden', timeout: 10000 });
}

export async function runUpdatesBannerE2ETest() {
  console.log('\n======================================================');
  console.log('🖼️  ITM Updates & Category Banner E2E Verification');
  console.log(`   Target: ${BASE_URL}`);
  console.log('======================================================\n');

  let passCount = 0;
  let failCount = 0;

  function report(passed, label, details = '') {
    if (passed) {
      passCount++;
      console.log(`  ✅ [PASS] ${label}${details ? ` (${details})` : ''}`);
    } else {
      failCount++;
      console.log(`  ❌ [FAIL] ${label}${details ? ` (${details})` : ''}`);
    }
  }

  let browser;
  let ephemeralUserId = null;
  let initialUpdatesBannerId = null;
  const tempTermIds = [];

  try {
    // Record initial Updates banner option so we always restore exact initial state
    initialUpdatesBannerId = wpCli(['option', 'get', 'kiwatinook_updates_banner_image_id']).trim();

    // Create ephemeral administrator user for black-box WP Admin verification
    const suffix = `${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const testUsername = `e2e_banner_${suffix}`;
    const testPassword = crypto.randomBytes(16).toString('hex');
    const createdUserOut = wpCli([
      'user',
      'create',
      testUsername,
      `${testUsername}@example.invalid`,
      `--user_pass=${testPassword}`,
      '--role=administrator',
      '--porcelain',
    ]);
    ephemeralUserId = parseInt(createdUserOut.match(/\d+/)?.[0] || '0', 10);
    report(ephemeralUserId > 0, 'Created ephemeral WP Admin user for black-box admin tests', testUsername);

    browser = await createBrowser();

    // -----------------------------------------------------------------
    // Part 1: WP Admin Controls & Persistence
    // -----------------------------------------------------------------
    console.log('\nPart 1: Testing WP Admin Banner Controls & Persistence...');
    const adminContext = await browser.newContext({
      ignoreHTTPSErrors: true,
      viewport: { width: 1440, height: 900 },
    });
    const adminPage = await adminContext.newPage();

    const adminConsoleErrors = [];
    const adminFailedRequests = [];
    adminPage.on('console', (msg) => {
      if (msg.type() === 'error') adminConsoleErrors.push(msg.text());
    });
    adminPage.on('pageerror', (err) => adminConsoleErrors.push(err.message));
    adminPage.on('response', (res) => {
      if (res.status() >= 400 && !res.url().endsWith('/favicon.ico')) {
        adminFailedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    // Log into WP Admin
    await adminPage.goto(`${BASE_URL}/wp-login.php`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await adminPage.fill('#user_login', testUsername);
    await adminPage.fill('#user_pass', testPassword);
    await Promise.all([
      adminPage.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 30000 }),
      adminPage.click('#wp-submit'),
    ]);
    report(adminPage.url().includes('/wp-admin'), 'Logged into WP Admin successfully');

    // Navigate via Posts -> Updates Banner submenu
    const updatesBannerMenu = adminPage.locator('#menu-posts a[href*="page=kiwatinook-updates-banner"]');
    report((await updatesBannerMenu.count()) > 0, 'Posts -> Updates Banner submenu link is present');

    const bannerPageRes = await adminPage.goto(`${BASE_URL}/wp-admin/edit.php?page=kiwatinook-updates-banner`, {
      waitUntil: 'networkidle',
      timeout: 30000,
    });
    report(bannerPageRes.status() === 200, 'Updates Banner admin page returns HTTP 200');
    const bannerAdminHtml = await adminPage.content();
    report(!hasPhpErrors(bannerAdminHtml), 'Zero PHP errors on Updates Banner admin page', hasPhpErrors(bannerAdminHtml) || '');

    // Verify controls and categories summary table
    const updatesInput = adminPage.locator('input[name="kiwatinook_updates_banner_image_id"]');
    const updatesSelectBtn = adminPage.locator('button:has-text("Select Banner Image"), button:has-text("Change Image")').first();
    const updatesRemoveBtn = adminPage.locator('button:has-text("Remove Image")').first();
    const summaryTableText = await adminPage.locator('table.widefat, .wp-list-table').first().innerText().catch(() => '');

    report(
      (await updatesInput.count()) === 1 &&
        (await updatesSelectBtn.isVisible()) &&
        (await updatesRemoveBtn.count()) > 0,
      'Updates Banner screen renders image input, select button, and Remove Image button'
    );
    report(
      summaryTableText.includes('News') && summaryTableText.includes('Newsletter') && summaryTableText.includes('Uncategorized'),
      'Updates Banner categories summary table lists News, Newsletter, and Uncategorized'
    );

    // Clear Updates Banner via Remove Image + Save Changes
    if (await updatesRemoveBtn.isVisible()) {
      await updatesRemoveBtn.click();
    }
    const clearedInputVal = await updatesInput.inputValue();
    report(clearedInputVal === '' || clearedInputVal === '0', 'Remove Image clears hidden option input', `val="${clearedInputVal}"`);

    await Promise.all([
      adminPage.waitForNavigation({ waitUntil: 'networkidle', timeout: 30000 }),
      adminPage.locator('form[action*="options.php"] input[type="submit"], form[action*="options.php"] button[type="submit"]').first().click(),
    ]);
    const savedClearNotice = await adminPage.locator('.notice-success, .updated').first().textContent().catch(() => '');
    const clearedDbVal = wpCli(['option', 'get', 'kiwatinook_updates_banner_image_id']).trim();
    report(
      savedClearNotice.length > 0 && (clearedDbVal === '0' || clearedDbVal === ''),
      'Clearing Updates Banner persists to DB and displays saved notice',
      `DB=${clearedDbVal}`
    );

    // Verify /updates/ immediately falls back when cleared
    const publicContext = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1280, height: 900 } });
    const publicPage = await publicContext.newPage();

    await publicPage.goto(`${BASE_URL}/updates/`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    const updatesClearedHero = await publicPage.evaluate(() => {
      const hero = document.querySelector('.updates-hero');
      return {
        hasFallback: hero?.classList.contains('updates-hero--fallback') || false,
        imgCount: document.querySelectorAll('.updates-hero__img').length,
      };
    });
    report(
      updatesClearedHero.hasFallback && updatesClearedHero.imgCount === 0,
      'Clearing Updates Banner switches /updates/ to fallback gradient banner'
    );

    // Assign an image via wp.media modal on Updates Banner screen & save
    await adminPage.locator('button:has-text("Select Banner Image"), button:has-text("Change Image")').first().click();
    await selectImageInMediaModal(adminPage);
    const assignedInputVal = parseInt(await updatesInput.inputValue(), 10);
    report(assignedInputVal > 0, 'wp.media modal populates Updates Banner hidden input', `ID=${assignedInputVal}`);

    await Promise.all([
      adminPage.waitForNavigation({ waitUntil: 'networkidle', timeout: 30000 }),
      adminPage.locator('form[action*="options.php"] input[type="submit"], form[action*="options.php"] button[type="submit"]').first().click(),
    ]);
    const assignedDbVal = parseInt(wpCli(['option', 'get', 'kiwatinook_updates_banner_image_id']).trim(), 10);
    report(assignedDbVal === assignedInputVal, 'Assigned Updates Banner persists in WP option', `DB=${assignedDbVal}`);

    await publicPage.goto(`${BASE_URL}/updates/`, { waitUntil: 'networkidle', timeout: 30000 });
    const updatesAssignedHero = await publicPage.evaluate(() => {
      const hero = document.querySelector('.updates-hero');
      const img = document.querySelector('.updates-hero__img');
      return {
        hasImage: hero?.classList.contains('updates-hero--has-image') || false,
        imgLoaded: !!(img && img.complete && img.naturalWidth > 0),
      };
    });
    report(
      updatesAssignedHero.hasImage && updatesAssignedHero.imgLoaded,
      'Assigning Updates Banner via WP Admin updates /updates/ frontend banner live'
    );

    // Restore initial Updates Banner option
    wpCli(['option', 'update', 'kiwatinook_updates_banner_image_id', initialUpdatesBannerId || '0']);
    report(true, 'Restored initial Updates Banner option', `ID=${initialUpdatesBannerId}`);

    // -----------------------------------------------------------------
    // Part 2: Category Add, Consecutive AJAX Create, Edit, Quick Edit, Clear
    // -----------------------------------------------------------------
    console.log('\nPart 2: Testing Category Banner Admin Controls (Add, Consecutive AJAX, Edit, Quick Edit, Clear)...');
    await adminPage.goto(`${BASE_URL}/wp-admin/edit-tags.php?taxonomy=category`, {
      waitUntil: 'networkidle',
      timeout: 30000,
    });

    const catAddHtml = await adminPage.content();
    report(!hasPhpErrors(catAddHtml), 'Zero PHP errors on Posts -> Categories screen');

    const catAddNonce = adminPage.locator('#addtag input[name="kiwatinook_category_banner_nonce"]');
    const catAddInput = adminPage.locator('#addtag input[name="kiwatinook_banner_image_id"]');
    const catAddSelectBtn = adminPage.locator('#addtag .term-banner-image-wrap button:has-text("Select Banner Image"), #addtag .term-banner-image-wrap button:has-text("Change Image")').first();
    const catAddRemoveBtn = adminPage.locator('#addtag .term-banner-image-wrap button:has-text("Remove Image")').first();

    report(
      (await catAddNonce.count()) === 1 &&
        (await catAddInput.count()) === 1 &&
        (await catAddSelectBtn.isVisible()) &&
        (await catAddRemoveBtn.count()) > 0,
      'Add New Category form exposes banner field, nonce, and image picker controls'
    );

    // Create Category 1 without image
    const cat1Slug = `test-banner-cat-${suffix}`.toLowerCase();
    const cat1Name = `Test Banner Category ${suffix}`;
    await adminPage.fill('#tag-name', cat1Name);
    await adminPage.fill('#tag-slug', cat1Slug);
    await adminPage.click('#submit');

    const cat1Row = adminPage.locator('#the-list tr', { hasText: cat1Name });
    await cat1Row.waitFor({ state: 'visible', timeout: 15000 });
    const cat1Id = parseInt(wpCli(['term', 'list', 'category', `--slug=${cat1Slug}`, '--field=term_id']), 10);
    if (cat1Id > 0) tempTermIds.push(cat1Id);
    report(cat1Id > 0, 'Created temporary category without image via WP Admin', `ID=${cat1Id}`);

    // Verify nonce remains intact & input reset after AJAX add-tag
    await adminPage.waitForTimeout(300);
    const nonceAfterAjax = await catAddNonce.inputValue();
    const inputAfterAjax = await catAddInput.inputValue();
    report(
      nonceAfterAjax.length > 0 && (inputAfterAjax === '' || inputAfterAjax === '0'),
      'AJAX add-tag preserves category banner nonce while resetting image input',
      `nonceLen=${nonceAfterAjax.length}, input="${inputAfterAjax}"`
    );

    // Verify Category 1 archive renders fallback gradient (does NOT inherit Updates banner)
    await publicPage.goto(`${BASE_URL}/category/${cat1Slug}/`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    const cat1Fallback = await publicPage.evaluate(() => {
      const hero = document.querySelector('.updates-hero');
      const bg = hero ? window.getComputedStyle(hero).backgroundImage : '';
      return {
        hasFallback: hero?.classList.contains('updates-hero--fallback') || false,
        imgCount: document.querySelectorAll('.updates-hero__img').length,
        hasGradient: bg.includes('linear-gradient'),
      };
    });
    report(
      cat1Fallback.hasFallback && cat1Fallback.imgCount === 0 && cat1Fallback.hasGradient,
      'Unconfigured new category renders fallback gradient (does not inherit Updates banner)'
    );

    // Consecutive Category 2 creation WITHOUT reloading edit-tags.php (with image selected!)
    await catAddSelectBtn.click();
    await selectImageInMediaModal(adminPage);
    const cat2SelectedId = parseInt(await catAddInput.inputValue(), 10);
    const cat2Slug = `test-banner-cat2-${suffix}`.toLowerCase();
    const cat2Name = `Test Banner Category Two ${suffix}`;
    await adminPage.fill('#tag-name', cat2Name);
    await adminPage.fill('#tag-slug', cat2Slug);
    await adminPage.click('#submit');

    const cat2Row = adminPage.locator('#the-list tr', { hasText: cat2Name });
    await cat2Row.waitFor({ state: 'visible', timeout: 15000 });
    const cat2Id = parseInt(wpCli(['term', 'list', 'category', `--slug=${cat2Slug}`, '--field=term_id']), 10);
    if (cat2Id > 0) tempTermIds.push(cat2Id);
    const cat2MetaId = parseInt(getTermMeta(cat2Id, 'kiwatinook_banner_image_id') || '0', 10);
    report(
      cat2Id > 0 && cat2SelectedId > 0 && cat2MetaId === cat2SelectedId,
      'Consecutive category creation via AJAX persists assigned banner image',
      `term=${cat2Id}, meta=${cat2MetaId}`
    );

    // Edit Category 1 via term.php -> assign image -> save -> check frontend
    await adminPage.goto(`${BASE_URL}/wp-admin/term.php?taxonomy=category&tag_ID=${cat1Id}`, {
      waitUntil: 'networkidle',
      timeout: 30000,
    });
    await adminPage.locator('.term-banner-image-wrap button:has-text("Select Banner Image"), .term-banner-image-wrap button:has-text("Change Image")').first().click();
    await selectImageInMediaModal(adminPage);
    const editAssignedId = parseInt(await adminPage.locator('input[name="kiwatinook_banner_image_id"]').inputValue(), 10);

    await Promise.all([
      adminPage.waitForNavigation({ waitUntil: 'networkidle', timeout: 30000 }),
      adminPage.locator('.edit-tag-actions input[type="submit"], #edittag input[type="submit"]').first().click(),
    ]);
    const cat1MetaAfterEdit = parseInt(getTermMeta(cat1Id, 'kiwatinook_banner_image_id') || '0', 10);
    report(
      editAssignedId > 0 && cat1MetaAfterEdit === editAssignedId,
      'Edit Category screen assigns and persists kiwatinook_banner_image_id',
      `meta=${cat1MetaAfterEdit}`
    );

    await publicPage.goto(`${BASE_URL}/category/${cat1Slug}/`, { waitUntil: 'networkidle', timeout: 30000 });
    const cat1WithImg = await publicPage.evaluate(() => {
      const hero = document.querySelector('.updates-hero');
      const img = document.querySelector('.updates-hero__img');
      return {
        hasImage: hero?.classList.contains('updates-hero--has-image') || false,
        imgLoaded: !!(img && img.complete && img.naturalWidth > 0),
      };
    });
    report(
      cat1WithImg.hasImage && cat1WithImg.imgLoaded,
      'Category archive displays assigned banner image live after Edit Category save'
    );

    // Quick Edit test on edit-tags.php: verify Quick Edit preserves kiwatinook_banner_image_id
    await adminPage.goto(`${BASE_URL}/wp-admin/edit-tags.php?taxonomy=category`, {
      waitUntil: 'networkidle',
      timeout: 30000,
    });
    const tagRow = adminPage.locator(`#tag-${cat1Id}`);
    await tagRow.hover();
    await tagRow.locator('button.editinline').click();
    const inlineRow = adminPage.locator(`#edit-${cat1Id}`);
    await inlineRow.waitFor({ state: 'visible', timeout: 10000 });
    const quickEditedName = `${cat1Name} QE`;
    await inlineRow.locator('input[name="name"]').fill(quickEditedName);
    await inlineRow.locator('button.save').click();
    await adminPage.locator(`#tag-${cat1Id}`, { hasText: quickEditedName }).waitFor({ state: 'visible', timeout: 15000 });

    const cat1MetaAfterQuickEdit = parseInt(getTermMeta(cat1Id, 'kiwatinook_banner_image_id') || '0', 10);
    report(
      cat1MetaAfterQuickEdit === editAssignedId,
      'Quick Edit updates category name while preserving existing banner image meta',
      `meta=${cat1MetaAfterQuickEdit}`
    );

    // Clear image on Edit Category screen via Remove Image + Update
    await adminPage.goto(`${BASE_URL}/wp-admin/term.php?taxonomy=category&tag_ID=${cat1Id}`, {
      waitUntil: 'networkidle',
      timeout: 30000,
    });
    await adminPage.locator('.term-banner-image-wrap button:has-text("Remove Image")').first().click();
    await Promise.all([
      adminPage.waitForNavigation({ waitUntil: 'networkidle', timeout: 30000 }),
      adminPage.locator('.edit-tag-actions input[type="submit"], #edittag input[type="submit"]').first().click(),
    ]);
    const cat1MetaAfterClear = getTermMeta(cat1Id, 'kiwatinook_banner_image_id').trim();
    report(cat1MetaAfterClear === '', 'Remove Image + Update clears category banner meta in DB');

    await publicPage.goto(`${BASE_URL}/category/${cat1Slug}/`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    const cat1ClearedHero = await publicPage.evaluate(() => {
      const hero = document.querySelector('.updates-hero');
      return {
        hasFallback: hero?.classList.contains('updates-hero--fallback') || false,
        imgCount: document.querySelectorAll('.updates-hero__img').length,
      };
    });
    report(
      cat1ClearedHero.hasFallback && cat1ClearedHero.imgCount === 0,
      'Clearing category banner in WP Admin restores fallback gradient on archive'
    );

    report(
      adminConsoleErrors.length === 0 && adminFailedRequests.length === 0,
      'Zero JS console errors or failed HTTP requests during WP Admin workflow',
      adminConsoleErrors.length ? adminConsoleErrors.join('; ') : adminFailedRequests.join('; ')
    );

    await adminContext.close();
    await publicContext.close();

    // -----------------------------------------------------------------
    // Part 3: Frontend Pre-Populated Banners, Visual Clearance & Scope
    // -----------------------------------------------------------------
    console.log('\nPart 3: Verifying Frontend Pre-Populated Banners, Fallback, Clearance & Scope...');
    const frontendTests = [
      {
        label: 'Updates ("All") /updates/',
        path: '/updates/',
        hasImage: true,
        expectedFile: 'media_1797538519231_3bcb5f6d',
        expectedTitle: 'Latest Updates & Stories',
      },
      {
        label: 'News Archive /category/news/',
        path: '/category/news/',
        hasImage: true,
        expectedFile: 'media_1797538505172_0749e3fc',
        expectedTitle: 'News',
      },
      {
        label: 'Newsletter Archive /category/newsletter/',
        path: '/category/newsletter/',
        hasImage: true,
        expectedFile: 'media_1797538511592_49564ea4',
        expectedTitle: 'Newsletter',
      },
      {
        label: 'Uncategorized Fallback /category/uncategorized/',
        path: '/category/uncategorized/',
        hasImage: false,
        expectedTitle: 'Uncategorized',
      },
    ];

    const feContext = await browser.newContext({
      ignoreHTTPSErrors: true,
      viewport: { width: 1280, height: 900 },
    });
    const fePage = await feContext.newPage();

    const feConsoleErrors = [];
    const feFailedRequests = [];
    const preExistingMegaMenuAsset = 'whiteshell-petroforms-resized-1.jpg';
    fePage.on('console', (msg) => {
      if (msg.type() === 'error') {
        const locUrl = msg.location()?.url || '';
        if (locUrl.includes(preExistingMegaMenuAsset) || locUrl.endsWith('/favicon.ico')) {
          return;
        }
        feConsoleErrors.push(`${fePage.url()}: ${msg.text()}${locUrl ? ` (${locUrl})` : ''}`);
      }
    });
    fePage.on('pageerror', (err) => feConsoleErrors.push(`${fePage.url()}: ${err.message}`));
    fePage.on('response', (res) => {
      if (
        res.status() >= 400 &&
        !res.url().endsWith('/favicon.ico') &&
        !res.url().includes(preExistingMegaMenuAsset)
      ) {
        feFailedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    for (const tc of frontendTests) {
      await fePage.setViewportSize({ width: 1280, height: 900 });
      const res = await fePage.goto(`${BASE_URL}${tc.path}`, { waitUntil: 'networkidle', timeout: 30000 });
      report(res && res.status() === 200, `${tc.label} returns HTTP 200`, `Status=${res?.status()}`);

      const html = await fePage.content();
      const phpErr = hasPhpErrors(html);
      report(!phpErr, `${tc.label} has zero PHP errors/warnings/notices`, phpErr || '');

      const metrics = await fePage.evaluate(() => {
        const hero = document.querySelector('header.updates-hero');
        const img = document.querySelector('.updates-hero__img');
        const overlay = document.querySelector('.updates-hero__overlay');
        const accent = document.querySelector('.updates-hero__accent');
        const title = document.querySelector('.updates-hero__title');
        const masthead = document.querySelector('#masthead');

        const heroStyle = hero ? window.getComputedStyle(hero) : null;
        const overlayStyle = overlay ? window.getComputedStyle(overlay) : null;
        const accentStyle = accent ? window.getComputedStyle(accent) : null;
        const titleStyle = title ? window.getComputedStyle(title) : null;

        const heroRect = hero ? hero.getBoundingClientRect() : null;
        const overlayRect = overlay ? overlay.getBoundingClientRect() : null;
        const accentRect = accent ? accent.getBoundingClientRect() : null;
        const titleRect = title ? title.getBoundingClientRect() : null;
        const mastheadRect = masthead ? masthead.getBoundingClientRect() : null;

        return {
          hasHero: !!hero,
          hasImageClass: hero?.classList.contains('updates-hero--has-image') || false,
          hasFallbackClass: hero?.classList.contains('updates-hero--fallback') || false,
          heroBg: heroStyle?.backgroundImage || '',
          imgSrc: img?.getAttribute('src') || '',
          imgLoaded: !!(img && img.complete && img.naturalWidth > 0),
          imgCount: document.querySelectorAll('.updates-hero__img').length,
          overlayVisible: !!(
            overlay &&
            overlayStyle.display !== 'none' &&
            overlayStyle.visibility !== 'hidden' &&
            parseFloat(overlayStyle.opacity) > 0 &&
            overlayRect.width > 0 &&
            overlayRect.height > 0
          ),
          accentVisible: !!(
            accent &&
            accentStyle.display !== 'none' &&
            accentStyle.visibility !== 'hidden' &&
            accentRect.width > 0 &&
            accentRect.height >= 2
          ),
          titleText: title?.textContent?.trim() || '',
          titleColor: titleStyle?.color || '',
          titleVisible: !!(titleRect && titleRect.width > 0 && titleRect.height > 0),
          clearsMasthead: !!(heroRect && mastheadRect && titleRect && heroRect.top >= mastheadRect.bottom - 1 && titleRect.top >= mastheadRect.bottom),
        };
      });

      report(
        metrics.titleText === tc.expectedTitle && metrics.titleVisible,
        `${tc.label} displays visible title "${tc.expectedTitle}"`,
        metrics.titleText
      );
      report(metrics.clearsMasthead, `${tc.label} hero & title clear fixed #masthead without overlap`);

      if (tc.hasImage) {
        report(
          metrics.hasImageClass && metrics.imgSrc.includes(tc.expectedFile) && metrics.imgLoaded,
          `${tc.label} renders loaded banner image matching ${tc.expectedFile}`,
          metrics.imgSrc
        );
        report(
          metrics.overlayVisible && metrics.accentVisible,
          `${tc.label} renders visible theme-colour overlay and accent stripe`
        );
      } else {
        report(
          metrics.hasFallbackClass && metrics.imgCount === 0 && metrics.heroBg.includes('linear-gradient'),
          `${tc.label} renders fallback linear-gradient banner with zero <img>`
        );
      }

      // Mobile clearance check (375x812)
      await fePage.setViewportSize({ width: 375, height: 812 });
      const mobileCheck = await fePage.evaluate(() => {
        const hero = document.querySelector('header.updates-hero');
        const title = document.querySelector('.updates-hero__title');
        const masthead = document.querySelector('#masthead');
        const heroRect = hero?.getBoundingClientRect();
        const titleRect = title?.getBoundingClientRect();
        const mastheadRect = masthead?.getBoundingClientRect();
        return {
          clearsMasthead: !!(heroRect && mastheadRect && titleRect && heroRect.top >= mastheadRect.bottom - 1 && titleRect.top >= mastheadRect.bottom),
          noOverflow: document.documentElement.scrollWidth <= window.innerWidth + 2,
        };
      });
      report(
        mobileCheck.clearsMasthead && mobileCheck.noOverflow,
        `${tc.label} mobile (375px) clears #masthead with zero horizontal overflow`
      );
    }

    // Single post scope boundary verification
    await fePage.setViewportSize({ width: 1280, height: 900 });
    const singlePath = '/cbc-news-indigenous-tourism-in-manitoba-experiencing-surge/';
    const singleRes = await fePage.goto(`${BASE_URL}${singlePath}`, { waitUntil: 'networkidle', timeout: 30000 });
    report(singleRes && singleRes.status() === 200, 'Single post page returns HTTP 200');

    const singleHtml = await fePage.content();
    report(!hasPhpErrors(singleHtml), 'Single post page has zero PHP errors/warnings/notices');

    const singleScope = await fePage.evaluate(() => ({
      singleHeroVisible: !!document.querySelector('.single-post-hero'),
      updatesHeroCount: document.querySelectorAll('.updates-hero').length,
      updatesImgCount: document.querySelectorAll('.updates-hero__img').length,
    }));
    report(
      singleScope.singleHeroVisible && singleScope.updatesHeroCount === 0 && singleScope.updatesImgCount === 0,
      'Single post page preserves .single-post-hero and renders zero .updates-hero elements'
    );

    report(
      feConsoleErrors.length === 0 && feFailedRequests.length === 0,
      'Zero browser console errors and zero failed image/CSS/JS requests across frontend pages',
      feConsoleErrors.length ? feConsoleErrors.join('; ') : feFailedRequests.join('; ')
    );

    await feContext.close();
  } catch (err) {
    console.error('Fatal error during banner E2E test:', err);
    failCount++;
  } finally {
    if (browser) {
      await browser.close();
    }
    // Guarantee clean state restoration
    if (initialUpdatesBannerId !== null) {
      try {
        wpCli(['option', 'update', 'kiwatinook_updates_banner_image_id', initialUpdatesBannerId || '0']);
      } catch (e) {
        console.warn('  ⚠️ Failed to restore initial Updates banner option:', e.message);
      }
    }
    for (const termId of tempTermIds) {
      try {
        wpCli(['term', 'delete', 'category', String(termId)]);
      } catch (e) {
        console.warn(`  ⚠️ Failed to delete temp category ${termId}:`, e.message);
      }
    }
    if (ephemeralUserId) {
      try {
        wpCli(['user', 'delete', String(ephemeralUserId), '--yes']);
      } catch (e) {
        console.warn(`  ⚠️ Failed to delete ephemeral user ${ephemeralUserId}:`, e.message);
      }
    }
  }

  console.log('\n------------------------------------------------------');
  console.log(`📊 Banner E2E Summary: ${passCount} Passed, ${failCount} Failed`);
  console.log('------------------------------------------------------\n');

  return { passCount, failCount };
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  runUpdatesBannerE2ETest().then(({ failCount }) => {
    if (failCount > 0) {
      process.exit(1);
    }
  });
}
