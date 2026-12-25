import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const ROOT = join(import.meta.dirname, '../..');

function read(rel: string): string {
  return readFileSync(join(ROOT, rel), 'utf8');
}

function exists(rel: string): boolean {
  return existsSync(join(ROOT, rel));
}

const SITEMAP_EXPECTED = [
  '/home',
  '/core',
  '/dtr/lp',
  '/how-m55-works',
  '/ten-views',
  '/synastry',
  '/support',
  '/legal/tokushoho',
  '/legal/privacy',
  '/legal/refund',
  '/legal/terms',
  '/self-understanding',
  '/self-understanding/people-fatigue',
] as const;

describe('G4 organic discovery — redirects', () => {
  it('/ permanently redirects to /home', () => {
    const page = read('app/page.tsx');
    assert.match(page, /permanentRedirect\s*\(\s*['"]\/home['"]\s*\)/);
    assert.doesNotMatch(page, /\bredirect\s*\(/);
  });

  it('/pricing permanently redirects to /dtr/lp', () => {
    const page = read('app/pricing/page.tsx');
    assert.match(page, /permanentRedirect\s*\(\s*['"]\/dtr\/lp['"]\s*\)/);
    assert.doesNotMatch(page, /PLAN_COMPARISON/);
  });
});

describe('G4 organic discovery — sitemap', () => {
  it('exact public discovery set only', () => {
    const sitemap = read('app/sitemap.ts');
    const block = sitemap.match(
      /PUBLIC_DISCOVERY_PATHS\s*=\s*\[([\s\S]*?)\]\s*as const/,
    )?.[1];
    assert.ok(block);
    const paths = [...block.matchAll(/["'](\/[^"']+)["']/g)].map((m) => m[1]);
    assert.deepEqual(paths, [...SITEMAP_EXPECTED]);
    assert.match(sitemap, /PUBLIC_DISCOVERY_PATHS\.map/);
  });

  it('excludes root, /dtr shelf, /pricing, Today/Weekly', () => {
    const sitemap = read('app/sitemap.ts');
    assert.doesNotMatch(sitemap, /["']\/["']/);
    assert.doesNotMatch(sitemap, /["']\/dtr["']/);
    assert.doesNotMatch(sitemap, /["']\/pricing["']/);
    assert.doesNotMatch(sitemap, /\/today/);
    assert.doesNotMatch(sitemap, /\/weekly/);
  });

  it('does not use fake today freshness', () => {
    const sitemap = read('app/sitemap.ts');
    assert.doesNotMatch(sitemap, /lastModified/);
    assert.doesNotMatch(sitemap, /new Date\(\s*\)/);
    assert.doesNotMatch(sitemap, /2026-08-19/);
  });
});

describe('G4 organic discovery — robots and noindex', () => {
  it('preserves operational crawler boundaries', () => {
    const robots = read('app/robots.ts');
    for (const path of ['/dtr/core', '/my', '/sign-in', '/sign-up', '/r/', '/prototype/', '/dev/', '/api/']) {
      assert.match(robots, new RegExp(path.replace(/\//g, '\\/')));
    }
    assert.match(robots, /\/dtr\/lp/);
  });

  it('/dtr, /dtr/processing, /purchase/success are crawlable noindex surfaces', () => {
    const robots = read('app/robots.ts');
    assert.doesNotMatch(robots, /\/dtr\$/);
    assert.doesNotMatch(robots, /\/dtr\/processing/);
    assert.doesNotMatch(robots, /\/purchase\/success/);
    assert.match(read('app/dtr/page.tsx'), /robots:\s*\{\s*index:\s*false/);
    assert.match(read('app/dtr/processing/page.tsx'), /robots:\s*\{\s*index:\s*false/);
    assert.match(read('app/purchase/success/layout.tsx'), /robots:\s*\{\s*index:\s*false/);
  });

  it('/dtr/core remains robots-disallowed', () => {
    assert.match(read('app/robots.ts'), /\/dtr\/core/);
  });
});

describe('G4 organic discovery — metadata identities and canonicals', () => {
  it('/home, /core, /synastry metadata identities are distinct', () => {
    const home = read('app/home/layout.tsx');
    const core = read('app/core/layout.tsx');
    const synastry = read('app/synastry/page.tsx');
    const homeTitle = home.match(/const title = ['"]([^'"]+)['"]/)?.[1];
    const coreTitle = core.match(/const title = ['"]([^'"]+)['"]/)?.[1];
    const synastryTitle = synastry.match(/const title = ['"]([^'"]+)['"]/)?.[1];
    assert.ok(homeTitle && coreTitle && synastryTitle);
    assert.notEqual(homeTitle, coreTitle);
    assert.notEqual(homeTitle, synastryTitle);
    assert.notEqual(coreTitle, synastryTitle);
  });

  it('required discovery routes have explicit canonicals', () => {
    const pairs: readonly [string, string][] = [
      ['app/home/layout.tsx', '/home'],
      ['app/core/layout.tsx', '/core'],
      ['app/dtr/lp/page.tsx', '/dtr/lp'],
      ['app/how-m55-works/page.tsx', '/how-m55-works'],
      ['app/ten-views/page.tsx', '/ten-views'],
      ['app/self-understanding/page.tsx', '/self-understanding'],
      ['app/self-understanding/people-fatigue/page.tsx', '/self-understanding/people-fatigue'],
      ['app/synastry/page.tsx', '/synastry'],
      ['app/support/page.tsx', '/support'],
    ];
    for (const [file, path] of pairs) {
      const src = read(file);
      assert.match(src, /canonical:/);
      assert.match(src, new RegExp(`canonical:\\s*['"]${path.replace(/\//g, '\\/')}['"]`));
    }
  });

  it('/dtr/lp remains authoritative Premium discovery surface', () => {
    const lp = read('app/dtr/lp/page.tsx');
    assert.match(lp, /PAID_DTR_LP_METADATA_TITLE_JA/);
    assert.match(lp, /canonical:\s*["']\/dtr\/lp["']/);
    assert.match(lp, /プレミアムレポート/);
  });
});

describe('G4 organic discovery — share images', () => {
  const DISCOVERY_OG_OWNERS: readonly [string, string][] = [
    ['app/home/layout.tsx', '/home'],
    ['app/core/layout.tsx', '/core'],
    ['app/dtr/lp/page.tsx', '/dtr/lp'],
    ['app/how-m55-works/page.tsx', '/how-m55-works'],
    ['app/ten-views/page.tsx', '/ten-views'],
    ['app/self-understanding/page.tsx', '/self-understanding'],
    ['app/self-understanding/people-fatigue/page.tsx', '/self-understanding/people-fatigue'],
    ['app/synastry/page.tsx', '/synastry'],
  ];

  it('every route-specific OpenGraph owner explicitly owns a valid share image', () => {
    for (const [file] of DISCOVERY_OG_OWNERS) {
      const src = read(file);
      assert.match(src, /openGraph:/);
      assert.match(src, /M55_PUBLIC_SHARE_IMAGE/);
      assert.match(src, /images:\s*\[M55_PUBLIC_SHARE_IMAGE\]/);
    }
  });

  it('Twitter metadata owns the same share image for discovery routes', () => {
    for (const [file] of DISCOVERY_OG_OWNERS) {
      const src = read(file);
      assert.match(src, /twitter:/);
      assert.match(src, /images:\s*\[M55_PUBLIC_SHARE_IMAGE_PATH\]/);
      assert.match(src, /card:\s*['"]summary['"]/);
    }
  });

  it('referenced share image exists on disk', () => {
    const share = read('lib/m55/g4PublicShareImage.ts');
    assert.match(share, /\/icons\/icon-512\.png/);
    assert.equal(exists('public/icons/icon-512.png'), true);
  });
});

describe('G4 organic discovery — assets', () => {
  it('referenced root icon/OG assets exist on disk', () => {
    const layout = read('app/layout.tsx');
    assert.match(layout, /icon:\s*["']\/icons\/icon-192\.png["']/);
    assert.match(layout, /apple:\s*["']\/icons\/icon-512\.png["']/);
    assert.match(layout, /url:\s*["']\/icons\/icon-512\.png["']/);
    assert.equal(exists('public/icons/icon-192.png'), true);
    assert.equal(exists('public/icons/icon-512.png'), true);
    assert.equal(exists('public/icons/m55-core-logo.png'), false);
  });

  it('manifest references only existing icon files', () => {
    const manifest = JSON.parse(read('public/manifest.webmanifest')) as {
      icons: Array<{ src: string; purpose?: string }>;
    };
    assert.equal(manifest.icons.some((i) => i.purpose === 'maskable'), false);
    assert.equal(manifest.icons.some((i) => i.src.includes('maskable')), false);
    for (const icon of manifest.icons) {
      assert.equal(exists(join('public', icon.src.replace(/^\//, ''))), true, icon.src);
    }
  });
});

describe('G4 organic discovery — hard non-changes', () => {
  it('Today/Weekly remain rejected/de-exposed', () => {
    assert.match(read('app/today/page.tsx'), /redirect\s*\(\s*['"]\/core['"]\s*\)/);
    assert.match(read('app/weekly/page.tsx'), /redirect\s*\(\s*['"]\/core['"]\s*\)/);
    assert.doesNotMatch(read('app/sitemap.ts'), /\/today|\/weekly/);
  });

  it('no Pair Premium activation and no subscription terminology in product discovery sources', () => {
    const sources = [
      'app/home/layout.tsx',
      'app/core/layout.tsx',
      'app/synastry/page.tsx',
      'app/sitemap.ts',
      'app/robots.ts',
      'app/page.tsx',
      'app/pricing/page.tsx',
    ];
    for (const rel of sources) {
      const src = read(rel);
      assert.doesNotMatch(src, /Pair Premium|PAIR_PREMIUM|subscription|サブスク|月額/);
    }
    assert.equal(read('app/synastry/page.tsx').includes('isCompatibilityCommerceEnabled'), true);
  });

  it('contextual editorial pages link once to the self-understanding guide', () => {
    const method = read('app/how-m55-works/page.tsx');
    const tenViews = read('components/pages/M55TenViews.tsx');
    const anchor = '自己理解について読む';
    assert.equal((method.match(/href="\/self-understanding"/g) ?? []).length, 1);
    assert.equal((tenViews.match(/href="\/self-understanding"/g) ?? []).length, 1);
    assert.equal((method.match(new RegExp(anchor, 'g')) ?? []).length, 1);
    assert.equal((tenViews.match(new RegExp(anchor, 'g')) ?? []).length, 1);
    assert.match(method, /href="\/core"/);
    assert.match(tenViews, /href="\/how-m55-works"/);
    assert.doesNotMatch(read('app/_components/PublicFooter.tsx'), /href="\/self-understanding"/);
  });

  it('/self-understanding body CTA routes directly to free entry', () => {
    const page = read('app/self-understanding/page.tsx');
    const anchor = '無料で自分の傾向を見る';
    assert.equal((page.match(/href="\/core"/g) ?? []).length, 2);
    assert.equal((page.match(new RegExp(anchor, 'g')) ?? []).length, 2);
    assert.doesNotMatch(page, /M55で無料の見取り図を見る/);
    assert.match(page, /M55_METHOD_CANONICAL_ROUTE/);
    assert.match(page, /M55_METHOD_ROUTE_LINK_LABEL_JA/);
    assert.doesNotMatch(read('app/_components/PublicFooter.tsx'), /href="\/core"/);
  });

  it('/how-m55-works promotes a single semantic h1', () => {
    const sections = read('components/pages/M55MethodSections.tsx');
    assert.match(sections, /<h1 id="m55-method-canonical-title"/);
    assert.equal((sections.match(/<h1\b/g) ?? []).length, 1);
    assert.doesNotMatch(sections, /<h2 id="m55-method-canonical-title"/);
  });

  it('/core recovers crawler-visible public initial HTML without a page-level null gate', () => {
    const page = read('app/core/page.tsx');
    const panel = read('components/core/CoreEssencePanel.tsx');
    const intake = read('components/core/CoreFreeProfileIntakeSection.tsx');
    assert.doesNotMatch(page, /if\s*\(\s*!ready\s*\)\s*return\s*null/);
    assert.match(panel, /interactionEnabled=\{false\}/);
    assert.match(intake, /CORE_PUBLIC_ENTRY_H1_JA\s*=\s*'無料で自分の傾向を見る'/);
    assert.match(intake, /m55-core-public-initial/);
    assert.match(intake, /href:\s*'\/home'/);
    assert.match(intake, /href:\s*'\/self-understanding'/);
  });

  it('indexed acquisition surfaces mount one SSR discovery guide without core layout duplication', () => {
    const guide = read('app/_components/PublicOrganicDiscoveryGuide.tsx');
    const anchor = '自己理解について読む';
    assert.match(guide, /href=\{M55_METHOD_CANONICAL_ROUTE\}/);
    assert.match(guide, /href="\/self-understanding"/);
    assert.match(guide, /m55-exp-inlineLink/);
    assert.equal((guide.match(new RegExp(anchor, 'g')) ?? []).length, 1);

    const synastry = read('app/synastry/page.tsx');
    assert.equal((synastry.match(/<PublicOrganicDiscoveryGuide/g) ?? []).length, 1);
    assert.doesNotMatch(synastry, /includeMethodLink=\{false\}/);

    const dtrLp = read('app/dtr/lp/page.tsx');
    assert.equal((dtrLp.match(/<PublicOrganicDiscoveryGuide/g) ?? []).length, 1);
    assert.match(dtrLp, /includeMethodLink=\{false\}/);
    assert.equal((dtrLp.match(/href="\/self-understanding"/g) ?? []).length, 0);
    assert.doesNotMatch(read('app/core/layout.tsx'), /PublicOrganicDiscoveryGuide/);
  });

  it('synastry exposes one editorial link to people-fatigue discovery', () => {
    const page = read('app/synastry/page.tsx');
    const guide = read('app/_components/PublicOrganicDiscoveryGuide.tsx');
    const anchor = '人といると疲れるときの整理方法';
    assert.match(page, /includePeopleFatigueLink/);
    assert.equal((guide.match(/href="\/self-understanding\/people-fatigue"/g) ?? []).length, 1);
    assert.equal((guide.match(new RegExp(anchor, 'g')) ?? []).length, 1);
  });

  it('favicon.ico redirects to an existing icon asset', () => {
    const config = read('next.config.mjs');
    assert.match(config, /source:\s*['"]\/favicon\.ico['"]/);
    assert.match(config, /destination:\s*['"]\/icons\/icon-192\.png['"]/);
    assert.equal(exists('public/icons/icon-192.png'), true);
  });
});

describe('G4 organic discovery — people-fatigue search intent', () => {
  const parent = 'app/self-understanding/page.tsx';
  const child = 'app/self-understanding/people-fatigue/page.tsx';
  const parentChildHref = '/self-understanding/people-fatigue';
  const parentChildAnchor = '人といると疲れるときの整理方法';
  const childParentAnchor = '自己理解の整理方法を読む';
  const childCoreAnchor = '無料で自分の傾向を見る';

  it('parent hub links once to people-fatigue with editorial anchor', () => {
    const page = read(parent);
    assert.equal((page.match(new RegExp(`href="${parentChildHref}"`, 'g')) ?? []).length, 1);
    assert.equal((page.match(new RegExp(parentChildAnchor, 'g')) ?? []).length, 1);
  });

  it('people-fatigue links once to self-understanding hub', () => {
    const page = read(child);
    assert.equal((page.match(/href="\/self-understanding"/g) ?? []).length, 1);
    assert.equal((page.match(new RegExp(childParentAnchor, 'g')) ?? []).length, 1);
  });

  it('people-fatigue links once to free core entry', () => {
    const page = read(child);
    assert.equal((page.match(/href="\/core"/g) ?? []).length, 1);
    assert.equal((page.match(new RegExp(childCoreAnchor, 'g')) ?? []).length, 1);
  });

  it('people-fatigue has explicit canonical metadata', () => {
    const page = read(child);
    assert.match(page, /canonical:\s*['"]\/self-understanding\/people-fatigue['"]/);
  });

  it('sitemap remains the exact curated discovery set including people-fatigue', () => {
    const sitemap = read('app/sitemap.ts');
    const block = sitemap.match(/PUBLIC_DISCOVERY_PATHS\s*=\s*\[([\s\S]*?)\]\s*as const/)?.[1];
    assert.ok(block);
    const paths = [...block.matchAll(/["'](\/[^"']+)["']/g)].map((m) => m[1]);
    assert.deepEqual(paths, [...SITEMAP_EXPECTED]);
    assert.equal(paths.length, 13);
  });
});

describe('G4 organic discovery — wave3 search intent surfaces', () => {
  it('self-understanding answers uncertainty and personality-intent without type-test claims', () => {
    const page = read('app/self-understanding/page.tsx');
    assert.match(page, /自分のことがわからない/);
    assert.match(page, /id="self-understanding-personality-intent"/);
    assert.match(page, /自分の性格を知りたい/);
    assert.doesNotMatch(page, /16タイプ/);
    assert.doesNotMatch(page, /性格診断/);
    assert.doesNotMatch(page, /%|％/);
  });

  it('people-fatigue names over-accommodation fatigue explicitly', () => {
    const page = read('app/self-understanding/people-fatigue/page.tsx');
    assert.match(page, /人に合わせすぎて疲れる/);
  });

  it('synastry editorial blocks cover lovers, values, and compatibility intent without score language', () => {
    const page = read('app/synastry/page.tsx');
    assert.match(page, /id="synastry-lovers-misalignment"/);
    assert.match(page, /恋人とのすれ違い/);
    assert.match(page, /id="synastry-values-difference"/);
    assert.match(page, /価値観の違い/);
    assert.match(page, /id="synastry-compatibility-intent"/);
    assert.match(page, /二人の相性を知りたい/);
    assert.match(page, /相性を点数で判定/);
    assert.doesNotMatch(page, /おすすめ|最適|成功率/);
  });

  it('/core metadata clarifies tendency entry without changing page runtime', () => {
    const layout = read('app/core/layout.tsx');
    const page = read('app/core/page.tsx');
    assert.match(layout, /自分に出やすい傾向の入口/);
    assert.doesNotMatch(page, /self-understanding-personality-intent/);
    assert.doesNotMatch(read('components/core/CoreHeroSection.tsx'), /synastry-lovers-misalignment/);
  });
});
