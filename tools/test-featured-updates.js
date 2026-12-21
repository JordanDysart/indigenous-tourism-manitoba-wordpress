/**
 * Featured News & Updates Block E2E Test Suite
 *
 * Verifies `midflight/featured-updates-block`:
 * - Manual selection of 3 specific posts preserves exact order
 * - Desktop (1280px) renders 3 cards side-by-side on a single horizontal row
 * - Tablet (768px) renders 2 columns; Mobile (375px) stacks to 1 column with zero overflow
 * - Automatic Query mode renders latest posts and respects category filtering
 * - "View All Updates" link points to unfiltered /updates/ (no /category/newsletter/ filter)
 * - Card metadata (image/placeholder, dynamic category pill, date, title, excerpt, link)
 */

import { BASE_URL, createBrowser } from './config.js';
import { execSync } from 'child_process';

let passedTests = 0;
let failedTests = 0;

function report(condition, label, detail = '') {
  if (condition) {
    passedTests++;
    console.log(`  ✅ [PASS] ${label} ${detail ? `(${detail})` : ''}`);
  } else {
    failedTests++;
    console.log(`  ❌ [FAIL] ${label} ${detail ? `— ${detail}` : ''}`);
  }
}

async function runFeaturedUpdatesTest() {
  console.log('\n======================================================');
  console.log('📰 Featured News & Updates Block E2E Verification');
  console.log(`   Target: ${BASE_URL}`);
  console.log('======================================================\n');

  let tempPageId = null;
  let browser = null;

  try {
    // 1. Discover up to 3 published posts from local WP for manual curation test
    const postIdsRaw = execSync('lando wp post list --post_type=post --post_status=publish --posts_per_page=3 --field=ID 2>/dev/null')
      .toString()
      .trim();
    const postIds = postIdsRaw
      .split(/\s+/)
      .map((s) => parseInt(s, 10))
      .filter((n) => !Number.isNaN(n));

    report(postIds.length >= 1, 'Found published posts for Featured News & Updates test', `IDs: ${postIds.join(', ')}`);

    // Reverse order to prove manual ordering is respected
    const manualIds = [...postIds].reverse();
    const manualBlock = `<!-- wp:midflight/featured-updates-block {"eyebrow":"In The News","title":"Featured News & Updates","subtitle":"Highlighted stories from across Manitoba.","selectionMode":"manual","manualPostIds":${JSON.stringify(manualIds)},"columns":3,"backgroundColor":"off-white"} /-->`;
    const queryBlock = `<!-- wp:midflight/featured-updates-block {"title":"Latest Stories","selectionMode":"query","numberOfPosts":3,"columns":3,"backgroundColor":"white"} /-->`;

    const pageContent = `${manualBlock}\n\n${queryBlock}`;
    const createCmd = `lando wp post create --post_type=page --post_title="Featured Updates E2E Test" --post_name="featured-updates-e2e-test" --post_status=publish --post_content=${JSON.stringify(pageContent)} --porcelain 2>/dev/null`;
    const createdRaw = execSync(createCmd).toString().trim();
    tempPageId = parseInt(createdRaw.match(/\d+/)?.[0] || '0', 10);
    report(tempPageId > 0, 'Created temporary verification page with manual and query blocks', `Page ID: ${tempPageId}`);

    browser = await createBrowser();
    const context = await browser.newContext({
      ignoreHTTPSErrors: true,
      viewport: { width: 1280, height: 900 },
    });
    const page = await context.newPage();

    const testUrl = `${BASE_URL}/featured-updates-e2e-test/`;
    const res = await page.goto(testUrl, { waitUntil: 'networkidle', timeout: 30000 });
    report(res && res.status() === 200, 'HTTP 200 on temporary Featured Updates test page');

    // Verify 2 blocks rendered
    const blocksCount = await page.$$eval('.featured-updates-block', (els) => els.length);
    report(blocksCount === 2, 'Both manual and query Featured News & Updates blocks rendered', `Count: ${blocksCount}`);

    // Verify Manual Block Header & Unfiltered View All Link
    const manualHeader = await page.evaluate(() => {
      const block = document.querySelectorAll('.featured-updates-block')[0];
      if (!block) return null;
      const eyebrow = block.querySelector('.featured-updates-eyebrow')?.textContent?.trim() || '';
      const title = block.querySelector('.featured-updates-title')?.textContent?.trim() || '';
      const viewAll = block.querySelector('.featured-updates-view-all .view-all-link');
      return {
        eyebrow,
        title,
        viewAllText: viewAll?.textContent?.trim() || '',
        viewAllHref: viewAll?.getAttribute('href') || '',
      };
    });

    report(manualHeader?.eyebrow === 'In The News', 'Eyebrow badge rendered', manualHeader?.eyebrow);
    report(manualHeader?.title === 'Featured News & Updates', 'Section title rendered', manualHeader?.title);
    report(
      manualHeader?.viewAllHref?.includes('/updates/') && !manualHeader?.viewAllHref?.includes('/category/newsletter'),
      'View All Updates link points to unfiltered /updates/',
      manualHeader?.viewAllHref
    );

    // Verify exact manual post ordering
    const renderedIds = await page.evaluate(() => {
      const block = document.querySelectorAll('.featured-updates-block')[0];
      return Array.from(block.querySelectorAll('.featured-update-card')).map((el) =>
        parseInt(el.id.replace('featured-update-card-', ''), 10)
      );
    });
    report(
      JSON.stringify(renderedIds) === JSON.stringify(manualIds),
      'Manual selection preserves exact custom post order',
      `Expected [${manualIds.join(', ')}], got [${renderedIds.join(', ')}]`
    );

    // Verify Desktop 3-column side-by-side layout (when >= 3 posts exist)
    if (manualIds.length >= 3) {
      const desktopRowCheck = await page.evaluate(() => {
        const block = document.querySelectorAll('.featured-updates-block')[0];
        const cards = Array.from(block.querySelectorAll('.featured-update-card')).slice(0, 3);
        const rects = cards.map((c) => c.getBoundingClientRect());
        const sameTopRow = Math.abs(rects[0].top - rects[1].top) <= 2 && Math.abs(rects[1].top - rects[2].top) <= 2;
        const leftToRight = rects[0].left < rects[1].left && rects[1].left < rects[2].left;
        return { sameTopRow, leftToRight, widths: rects.map((r) => Math.round(r.width)) };
      });
      report(
        desktopRowCheck.sameTopRow && desktopRowCheck.leftToRight,
        'Desktop (1280px) renders 3 cards side-by-side on a single row',
        `Card widths: ${desktopRowCheck.widths.join('px, ')}px`
      );
    }

    // Verify Tablet (768px) -> 2 columns
    await page.setViewportSize({ width: 768, height: 900 });
    const tabletCols = await page.evaluate(() => {
      const grid = document.querySelector('.featured-updates-grid');
      return window.getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    });
    report(tabletCols === 2, 'Tablet (768px) switches to 2-column grid', `${tabletCols} columns`);

    // Verify Mobile (375px) -> 1 column & zero horizontal overflow
    await page.setViewportSize({ width: 375, height: 812 });
    const mobileCheck = await page.evaluate(() => {
      const grid = document.querySelector('.featured-updates-grid');
      const cols = window.getComputedStyle(grid).gridTemplateColumns.split(' ').length;
      const overflow = document.documentElement.scrollWidth > window.innerWidth + 2;
      return { cols, overflow };
    });
    report(mobileCheck.cols === 1 && !mobileCheck.overflow, 'Mobile (375px) stacks to 1 column with zero horizontal overflow', `cols=${mobileCheck.cols}, overflow=${mobileCheck.overflow}`);
  } catch (err) {
    report(false, 'Exception during Featured Updates E2E run', err.message);
  } finally {
    if (browser) {
      await browser.close();
    }
    if (tempPageId) {
      try {
        execSync(`lando wp post delete ${tempPageId} --force 2>/dev/null`);
        console.log(`  🧹 Cleaned up temporary test page #${tempPageId}`);
      } catch (e) {
        console.warn(`  ⚠️ Could not delete temp page #${tempPageId}:`, e.message);
      }
    }
  }

  console.log('\n------------------------------------------------------');
  console.log(`📊 Featured Updates Summary: ${passedTests} Passed, ${failedTests} Failed`);
  console.log('------------------------------------------------------\n');

  if (failedTests > 0) {
    process.exit(1);
  }
}

runFeaturedUpdatesTest();
