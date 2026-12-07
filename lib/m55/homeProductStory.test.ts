import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { TOP_FREE_ENTRY_PUBLIC_COPY } from './topFreeEntryPublicCopy';
import {
  HOME_PAIR_READING_PUBLIC_HREF,
  HOME_PAIR_READING_AVAILABILITY,
  isHomePairReadingLivePublic,
} from './homePairReadingPublicContract';
import {
  PAIR_READING_FREE_STRUCTURE_ITEMS,
  PAIR_READING_GUEST_SUPPORT_LINES,
} from './compatibility/pairReadingPublicStructure';
import { COMPATIBILITY_REPORT_PRODUCT_AUTHORITY } from './compatibility/compatibilityCommerceAuthority';
import { M55_COMMERCIAL_PRODUCTS } from './contracts/m55CommercialFunnelContract';

const testDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(testDir, '../..');
const homePanelSource = readFileSync(join(repoRoot, 'components/home/HomePanel.tsx'), 'utf8');
const productMapSource = readFileSync(join(repoRoot, 'components/home/HomeProductMap.tsx'), 'utf8');
const pairFreeSource = readFileSync(join(repoRoot, 'components/home/HomePairFreeSection.tsx'), 'utf8');
const guestSource = readFileSync(join(repoRoot, 'components/compatibility/CompatibilityGuestExperience.tsx'), 'utf8');
const valueBridgeSource = readFileSync(join(repoRoot, 'components/home/HomePremiumValueBridge.tsx'), 'utf8');
const homeBlob = JSON.stringify(TOP_FREE_ENTRY_PUBLIC_COPY.home);

const PROHIBITED_HOME_WORDING = [
  '相性診断',
  '相性が良い',
  '相性が悪い',
  '運命',
  '結婚できる',
  '相手は好き',
  '復縁できる',
  '告白すべき',
  'スコア',
  'M55複合暦解析',
  '無料の見取り図',
  '追加解析',
  '近日公開',
  '診断',
] as const;

describe('homeProductStory — pair reading product truth', () => {
  it('classifies guest pair reading as LIVE_PUBLIC at /synastry', () => {
    assert.equal(HOME_PAIR_READING_AVAILABILITY, 'LIVE_PUBLIC');
    assert.equal(HOME_PAIR_READING_PUBLIC_HREF, '/synastry');
    assert.equal(isHomePairReadingLivePublic(), true);
    assert.equal(TOP_FREE_ENTRY_PUBLIC_COPY.cta.pairReadingHref, '/synastry');
  });

  it('does not expose paid compatibility checkout routes on HOME', () => {
    assert.equal(homePanelSource.includes('/synastry/purchase/confirm'), false);
    assert.equal(homePanelSource.includes('/api/compatibility/checkout'), false);
    assert.equal(homePanelSource.includes('compatibility_report_full_v1'), false);
    assert.equal(homePanelSource.includes('isCompatibilityCommerceEnabled'), false);
  });
});

describe('homeProductStory — capability map contract', () => {
  it('renders product map before free detail with parallel editorial layout (no 01/02/03)', () => {
    const mapIndex = homePanelSource.indexOf('data-testid="m55-home-product-map"');
    const freeIndex = homePanelSource.indexOf('data-testid="m55-home-free-preview"');
    assert.ok(mapIndex !== -1 && freeIndex !== -1);
    assert.ok(mapIndex < freeIndex);
    assert.match(productMapSource, /productMapEditorial/);
    assert.doesNotMatch(productMapSource, /productMapIndex/);
    assert.doesNotMatch(productMapSource, /className=\{styles\.card\}/);
    assert.doesNotMatch(productMapSource, />\s*0[123]\s*</);
  });

  it('uses approved commercial product map copy from SSOT', () => {
    const { home } = TOP_FREE_ENTRY_PUBLIC_COPY;
    assert.equal(home.productMapEyebrowJa, 'M55でできること');
    assert.equal(
      home.productMapHeadlineJa,
      '自分の反応から、二人の関係、\n力が出やすい条件まで。',
    );
    assert.equal(home.productMapSelfTitleJa, '自分の反応を知る');
    assert.equal(
      home.productMapSelfBodyJa,
      '生年月日と、いま選んだ答えを重ねて、\n自分に出やすい反応や、\n整え直すための入口を見ていきます。',
    );
    assert.equal(home.productMapPairTitleJa, '二人の関係を読み解く');
    assert.equal(
      home.productMapPairBodyJa,
      'あなたと、関係を知りたい相手の生年月日と、\n今の二人に近い答えをもとに、\n話しやすい時と、\nすれ違いが続く時の流れを見ていきます。',
    );
    assert.equal(home.productMapPremiumTitleJa, 'M55 プレミアムレポート');
    assert.equal(home.productMapPremiumLinkJa, 'プレミアムの内容を見る');
    assert.match(home.productMapPremiumBodyJa, /読み解くプレミアムレポート/);
    assert.equal(home.productMapPairStatusJa, '無料・ログイン不要');
  });

  it('routes self free action through existing intake or /core contract', () => {
    assert.match(productMapSource, /m55-home-product-map-self-intake/);
    assert.match(productMapSource, /m55-home-product-map-self-core/);
    assert.match(productMapSource, /onOpenIntake/);
  });

  it('uses editorial headline wrapping for product map, pair, and premium H2', () => {
    assert.match(productMapSource, /HomeEditorialHeadline/);
    assert.match(pairFreeSource, /HomeEditorialHeadline/);
    assert.match(
      homePanelSource,
      /HomeEditorialHeadline[\s\S]*id="m55-home-premium-preview-title"[\s\S]*premiumEyebrowJa/,
    );
    assert.match(homePanelSource, /premiumValueHeadline[\s\S]*premiumHeadlineJa/);
    assert.match(pairFreeSource, /renderProtectedJapaneseLine/);
    assert.match(pairFreeSource, /headlineSemanticUnit/);
  });

  it('shows pair link only when LIVE_PUBLIC', () => {
    assert.match(productMapSource, /isHomePairReadingLivePublic/);
    assert.match(productMapSource, /m55-home-product-map-pair-link/);
    assert.match(productMapSource, /HOME_PAIR_READING_PUBLIC_HREF/);
    assert.match(productMapSource, /m55-home-product-map-pair-preparing/);
  });

  it('renders Pair Premium preview as fourth product-map item with truthful copy', () => {
    const { home } = TOP_FREE_ENTRY_PUBLIC_COPY;
    const pairPremiumProduct = M55_COMMERCIAL_PRODUCTS.pairPremium;
    const pairPremiumCommerce = COMPATIBILITY_REPORT_PRODUCT_AUTHORITY;

    assert.equal(pairPremiumProduct.status, 'NOT_LIVE');
    assert.equal(pairPremiumProduct.availability, 'ENV_GATED_SANDBOX_ONLY');

    assert.equal(home.productMapPairPremiumTitleJa, pairPremiumCommerce.publicName);
    assert.match(
      home.productMapPairPremiumBodyJa,
      new RegExp(`${pairPremiumProduct.reportChapters}章`),
    );
    assert.match(home.productMapPairPremiumStatusJa, new RegExp(pairPremiumCommerce.priceLabel));

    assert.match(home.productMapPairPremiumStatusJa, /提供準備中/);
    assert.equal(
      home.productMapPairPremiumStatusJa,
      '提供準備中・¥1,480（税込）・買い切り・自動更新なし',
    );

    assert.equal(pairPremiumCommerce.billing, 'one_time');
    assert.equal(pairPremiumCommerce.subscription, false);

    assert.equal(
      home.productMapPairPremiumBodyJa,
      '無料で見えた二人の流れをもとに、\n6章のレポートで、二人の違い、すれ違いの順番、\n戻し方、次に試せることまで整理します。',
    );
    assert.equal(home.productMapPairPremiumTitleJa, '二人の相性レポート');
    assert.equal(home.productMapPairPremiumCtaJa, 'まず二人の無料結果を見る');
    assert.match(productMapSource, /m55-home-product-map-pair-premium/);
    assert.match(productMapSource, /m55-home-product-map-pair-premium-link/);
    assert.match(productMapSource, /HOME_PAIR_READING_PUBLIC_HREF/);
    assert.doesNotMatch(productMapSource, /isCompatibilityCommerceEnabled/);
    assert.doesNotMatch(productMapSource, /\/api\/compatibility\/checkout/);
    assert.doesNotMatch(productMapSource, /\/synastry\/purchase\/confirm/);
    assert.equal(home.productMapPairPremiumCtaJa.includes('購入'), false);
    assert.equal(home.productMapPairPremiumStatusJa.includes('販売中'), false);
    assert.equal(HOME_PAIR_READING_PUBLIC_HREF, '/synastry');
  });
});

describe('homeProductStory — pair free dedicated section', () => {
  it('integrates pair detail in the product map before free, with premium before mechanism', () => {
    const freeIdx = homePanelSource.indexOf('data-testid="m55-home-free-preview"');
    const pairIdx = homePanelSource.indexOf('<HomePairFreeSection');
    const premiumIdx = homePanelSource.indexOf('data-testid="m55-home-premium-preview"');
    const mechanismIdx = homePanelSource.indexOf('data-testid="m55-home-mechanism"');
    const finalIdx = homePanelSource.indexOf('data-testid="m55-home-final-cta"');
    assert.ok(freeIdx !== -1 && pairIdx !== -1 && premiumIdx !== -1 && mechanismIdx !== -1 && finalIdx !== -1);
    assert.ok(pairIdx < freeIdx && freeIdx < premiumIdx, 'Pair detail belongs to product discovery before free detail');
    assert.match(productMapSource, /<details[^>]*className=\{styles\.pairIntegratedDetail\}[\s\S]*?\{pairDetail\}/);
    assert.match(homePanelSource, /pairDetail=\{<>[\s\S]*?<HomePairFreeSection/);
    assert.ok(premiumIdx < mechanismIdx && mechanismIdx < finalIdx, 'Premium must precede mechanism disclosure');
    assert.match(pairFreeSource, /data-testid="m55-home-pair-free"/);
  });

  it('uses approved pair section copy and shared structure authority', () => {
    const { home } = TOP_FREE_ENTRY_PUBLIC_COPY;
    assert.equal(home.pairFreeEyebrowJa, '二人の関係を見る');
    assert.equal(home.pairFreeHeadlineJa, 'なぜ話しやすい時と、\nすれ違う時があるのか。');
    assert.equal(
      home.pairFreeBodyJa,
      'あなたと、関係を知りたい相手の生年月日を入力し、\n今の二人に近い答えを選びます。\n重なりや違い、すれ違いが続く流れまでを、\n決めつけずに読み解きます。',
    );
    assert.equal(home.pairFreeStatusJa, '無料・ログイン不要');
    assert.equal(home.pairFreeCtaJa, '二人の関係を無料で見てみる');
    assert.deepEqual(
      PAIR_READING_FREE_STRUCTURE_ITEMS.map((item) => item.titleJa),
      [
        '二人の変わりにくい土台',
        '今の二人に表れやすいこと',
        '二人の間で続きやすい連鎖',
      ],
    );
    assert.deepEqual(PAIR_READING_GUEST_SUPPORT_LINES, [
      '回答するのはあなた一人です。',
      '相手が回答したものではありません。',
    ]);
    assert.match(pairFreeSource, /PAIR_READING_FREE_STRUCTURE_ITEMS/);
    assert.match(pairFreeSource, /PAIR_READING_GUEST_SUPPORT_LINES/);
    assert.match(pairFreeSource, /m55-home-pair-free-structure/);
    assert.doesNotMatch(pairFreeSource, /freePreviewSheet|insightCard|dynamicOutcome/);
    assert.equal(pairFreeSource.includes('好きな人、恋人、パートナー、家族、友人'), false);
    assert.equal(homeBlob.includes('気になる二人'), false);
  });

  it('shares structure labels with CompatibilityGuestExperience via single authority', () => {
    assert.match(guestSource, /PAIR_READING_FREE_STRUCTURE_ITEMS/);
    assert.match(guestSource, /pairReadingPublicStructure/);
  });
});

describe('homeProductStory — self free commercial copy', () => {
  it('uses approved self free headline and outcome item 02 title', () => {
    const { home } = TOP_FREE_ENTRY_PUBLIC_COPY;
    assert.equal(
      home.freeResultHeadlineJa,
      '無料で、今の自分に出やすい反応と、\n整え方の入口を知る。',
    );
    assert.equal(home.outcomeBridgeItemsJa[1].titleJa, '人と関わるときの自分の動き');
    assert.equal(
      home.outcomeBridgeItemsJa[1].bodyJa,
      '人と関わるとき、どのような順番で考え、動きやすいか。',
    );
    assert.equal(home.outcomeBridgeItemsJa[0].titleJa, '自分に表れやすい反応');
    assert.equal(home.outcomeBridgeItemsJa[2].titleJa, '整え直すための手がかり');
  });
});

describe('homeProductStory — premium copy and value bridge', () => {
  it('uses mandatory commercial premium headline, body, plan intro, and plan fit copy', () => {
    const { home } = TOP_FREE_ENTRY_PUBLIC_COPY;
    assert.equal(home.premiumEyebrowJa, 'M55 プレミアムレポート');
    assert.equal(home.premiumHeadlineJa, '自分の「なぜ」から、日々の扱い方まで。');
    assert.equal(Object.prototype.hasOwnProperty.call(home, 'premiumCuriosityBridgeJa'), false);
    assert.equal(
      home.premiumBodyJa,
      '無料で見えた反応を手がかりに、その背景や負担の重なり方、日々の扱い方を文章で掘り下げるデジタルレポートです。',
    );
    assert.equal(
      home.premiumDigitalCueJa,
      '画面で読むデジタルレポート。購入後はマイページから開き直せます。',
    );
    assert.equal(
      home.planComparisonIntroJa,
      'どちらも、同じプレミアムレポートを読めます。\n違いは、追加読み解きがライトは1件、フルは合計5件であることだけです。',
    );
    assert.equal(
      home.planLightFitJa,
      'まず全体像を知り、\nいちばん気になることを1つ深く見たい人へ。',
    );
    assert.equal(
      home.planFullFitJa,
      '気になるテーマを、1件ずつ、合計5件まで深く見たい人へ。',
    );
    assert.match(homePanelSource, /planLightFitJa/);
    assert.match(homePanelSource, /planFullFitJa/);
    assert.match(homePanelSource, /planComparisonFit/);
    assert.equal(homeBlob.includes('無理が重なる流れ'), false);
    assert.equal(homeBlob.includes('同じ土台を、4つの章で読み返せます。'), false);
  });

  it('places value bridge in disclosure after the premium heading and before product preview', () => {
    const premiumStart = homePanelSource.indexOf('data-testid="m55-home-premium-preview"');
    const premiumBlock = homePanelSource.slice(premiumStart);
    const bridgeIndex = premiumBlock.indexOf('<HomePremiumValueBridge');
    const previewIndex = premiumBlock.indexOf('<HomePremiumPreviewSlice');
    const eyebrowIndex = premiumBlock.indexOf('premiumEyebrowJa');
    assert.ok(premiumStart !== -1 && bridgeIndex !== -1 && previewIndex !== -1);
    assert.ok(bridgeIndex < previewIndex);
    assert.ok(eyebrowIndex < bridgeIndex);
    assert.match(
      premiumBlock,
      /<details className=\{styles\.valueDetails\} open>[\s\S]*?<HomePremiumValueBridge/,
    );
    assert.match(premiumBlock, /premiumProductName/);
    assert.match(premiumBlock, /premiumValueHeadline/);
    assert.match(premiumBlock, /premiumDigitalCueJa/);
    assert.match(valueBridgeSource, /data-testid="m55-home-premium-value-bridge"/);
    assert.doesNotMatch(valueBridgeSource, /premiumValueBridgeHeadline/);
  });

  it('uses approved free-to-premium comparison copy without demeaning free tier', () => {
    const { home } = TOP_FREE_ENTRY_PUBLIC_COPY;
    assert.equal(home.premiumValueBridgeEyebrowJa, '自分の無料結果から、さらに深く');
    assert.equal(home.premiumValueBridgeLeadJa, '文章で掘り下げ、扱い方を知る。');
    assert.equal(home.premiumValueBridgeFreeHeadingJa, '無料結果');
    assert.equal(home.premiumValueBridgePremiumHeadingJa, 'プレミアムレポート');
    assert.deepEqual(home.premiumValueBridgeFreeItemsJa, [
      'いまの自分に出やすい反応と、典型の場面',
      'それが活きる場面と、重くなる場面',
      '自分に表れやすい資質',
    ]);
    assert.deepEqual(home.premiumValueBridgePremiumItemsJa, [
      'その反応になる理由を、章の文章で読み解く',
      '力が出やすいとき、止まりやすいとき、戻り方、人との距離での出方を手がかりに、負担の構造と具体的な扱い方を整理する',
      '購入後に同じレポートを開き直す',
    ]);
    assert.match(valueBridgeSource, /premiumValueBridgeLead/);
    assert.equal(homeBlob.includes('premiumValueBridgeHeadlineJa'), false);
    assert.equal(homeBlob.includes('無料は不完全'), false);
    assert.equal(homeBlob.includes('無料では分からない'), false);
  });

  it('places brand benefit once beside product map and keeps premium digital cover adjacent to sample', () => {
    const { home } = TOP_FREE_ENTRY_PUBLIC_COPY;
    assert.equal(home.brandBenefitJa, '自分を知る。その先に、少し楽な毎日を。');
    assert.match(homePanelSource, /m55-home-brand-value/);
    assert.match(homePanelSource, /brandBenefitJa/);
    assert.match(homePanelSource, /m55-home-premium-digital-cover/);
    assert.match(homePanelSource, /premiumExhibitRow/);
    assert.match(homePanelSource, /useState\(3\)/);
    assert.equal(homeBlob.includes('効果を保証'), false);
    assert.equal(homeBlob.includes('必ず楽になる'), false);
  });

  it('exposes meaning flow, always-visible free scene label, and product unit for purchase comprehension', () => {
    const { home } = TOP_FREE_ENTRY_PUBLIC_COPY;
    assert.equal(home.meaningFlowAriaJa, '自分のことを、違う角度から理解する');
    assert.equal(home.meaningFlowStepsJa.length, 4);
    assert.equal(home.meaningFlowStepsJa[3]?.labelJa, '日々の扱い方');
    assert.deepEqual(home.lifeValueScenesJa.map((scene) => scene.key), ['relationships', 'work', 'close']);
    assert.equal(home.lifeValueEyebrowJa, 'あなた自身のことから、日常まで');
    assert.equal(home.lifeValueHeadlineJa, '自分のこと、どこまで知ってる？');
    assert.equal(home.lifeValueScenesJa[0]?.tabCategoryJa, '人間関係');
    assert.equal(home.lifeValueScenesJa[0]?.tabSceneJa, '伝えたあと');
    assert.equal(home.lifeValueScenesJa[0]?.questionJa, '距離を伝えたあと、言い方を考え直すとき。');
    assert.equal(home.lifeValueScenesJa[1]?.tabCategoryJa, '仕事');
    assert.equal(home.lifeValueScenesJa[1]?.tabSceneJa, '頼まれごと');
    assert.equal(home.lifeValueScenesJa[1]?.questionJa, '頼まれごとが重なり、何から始めるか迷うとき。');
    assert.equal(home.lifeValueScenesJa[2]?.tabCategoryJa, '近しい関係');
    assert.equal(home.lifeValueScenesJa[2]?.tabSceneJa, '距離の取り方');
    assert.equal(home.lifeValueScenesJa[2]?.questionJa, '近い関係だからこそ、距離を見直しにくいとき。');
    assert.equal(home.lifeValueSampleLinkJa, 'プレミアムの見本を読む');
    assert.match(
      home.lifeValueNoteJa,
      /無料とPremiumの見本は、同一人物の前後比較ではありません/,
    );
    assert.match(homePanelSource, /m55-home-life-value/);
    assert.match(homePanelSource, /role="tablist"/);
    assert.match(homePanelSource, /role="tabpanel"/);
    assert.match(homePanelSource, /event.key === 'ArrowRight'/);
    assert.match(homePanelSource, /m55-home-premium-sample-reading/);
    assert.match(homePanelSource, /PAID_DTR_SAVED_REPORT_PRICING\.light\.includedReplyCount/);
    assert.match(homePanelSource, /PAID_DTR_SAVED_REPORT_PRICING\.full\.totalReplyCap/);
    assert.match(homePanelSource, /PAID_DTR_CONSULT_REPLY\.goodQuestionExamplesJa/);
    assert.match(homePanelSource, /入力テーマの例/);
    assert.equal(homePanelSource.includes('返信の文章例は、ここにはありません'), false);
    assert.equal(homePanelSource.includes('同じ読み解きを1件ずつ'), false);
    assert.equal(homePanelSource.includes('m55-home-premium-curiosity'), false);
    assert.equal(homePanelSource.includes('premiumCuriosityBridge'), false);
    assert.match(homePanelSource, /\('relationships'\)/);
    assert.match(homePanelSource, /homeLifeValueTabStack/);
    assert.match(homePanelSource, /tabCategoryJa/);
    assert.match(homePanelSource, /tabSceneJa/);
    assert.ok(
      home.lifeValueScenesJa.every(
        (scene) =>
          scene.tabCategoryJa &&
          scene.tabSceneJa &&
          scene.valueJa &&
          scene.promptJa &&
          scene.sourceJa,
      ),
    );
    assert.deepEqual(
      home.meaningFlowStepsJa.map((step) => step.labelJa),
      ['自分に出やすい反応', '力が出やすい条件', '負担が重なる条件', '日々の扱い方'],
    );
    assert.equal(homeBlob.includes('保存版'), false);
    assert.match(homePanelSource, /m55-home-meaning-flow/);
    assert.match(homePanelSource, /m55-home-premium-product-unit/);
    assert.match(homePanelSource, /両プラン共通/);
    assert.match(homePanelSource, /freePreviewSceneLabel/);
    assert.match(valueBridgeSource, /premiumValueBridgeTierMark/);
    assert.equal(homeBlob.includes('保存版'), false);
  });
});

describe('homeProductStory — mechanism and final CTA copy', () => {
  it('explains mechanism for both self and pair without self-only diagram output', () => {
    const { home } = TOP_FREE_ENTRY_PUBLIC_COPY;
    assert.equal(home.mechanismHeadlineJa, '変わりにくい土台と、\nいまの答えを重ねて見る。');
    // Covers self and pair, and states the inputs — the four-step block below
    // owns the "how it is composed" explanation, so this must not restate it.
    assert.equal(
      home.mechanismBodyJa,
      '使うのは、生年月日と、いま選んだ答えだけ。\n自分を見るときも、二人の関係を見るときも、同じ見方です。\nほかの利用者との比較や、外部から取得した情報は使いません。',
    );
    assert.ok(home.mechanismBodyJa.includes('二人の関係'), 'mechanism must cover the pair lane');
    assert.equal(home.mechanismEthicsJa, '一つの情報だけで、人を決めない。');
    assert.equal(home.mechanismDiagramSource1Ja, '生年月日から見える土台');
    assert.equal(home.mechanismDiagramSource2Ja, 'いま選んだ答え');
    assert.equal(home.mechanismDiagramOutputJa, '今表れやすい流れ');
    assert.equal(home.mechanismDiagramOutputJa.includes('自分'), false);
  });

  it('uses approved final CTA headline while keeping body and CTAs stable', () => {
    const { home } = TOP_FREE_ENTRY_PUBLIC_COPY;
    assert.equal(home.finalCtaHeadlineJa, 'まずは、今の自分を知るところから。');
    assert.equal(home.finalCtaBodyJa, '無料の読み解きは、ログインせずに始められます。');
    assert.equal(home.finalCtaPrimaryJa, '無料で見てみる');
    assert.equal(home.finalCtaSecondaryJa, 'プレミアムレポートを見る');
  });
});

describe('homeProductStory — HOME terminology contract', () => {
  it('excludes 読み返す from HOME public copy', () => {
    assert.equal(homeBlob.includes('読み返す'), false);
  });

  it('limits 読み解く to product value and headlines, not CTAs', () => {
    const { home } = TOP_FREE_ENTRY_PUBLIC_COPY;
    assert.equal(home.premiumHeadlineJa, '自分の「なぜ」から、日々の扱い方まで。');
    assert.match(home.premiumBodyJa, /デジタルレポート/);
    assert.match(home.lifeValueSampleLinkJa, /プレミアムの見本を読む/);
    assert.match(home.productMapPremiumBodyJa, /読み解く/);
    assert.match(home.productMapPairTitleJa, /読み解く/);
    assert.equal(home.productMapSelfCtaJa.includes('読み解く'), false);
    assert.equal(home.productMapPairCtaJa.includes('読み解く'), false);
    assert.equal(home.pairFreeCtaJa.includes('読み解く'), false);
    assert.equal(home.premiumCtaJa.includes('読み解く'), false);
    assert.equal(home.finalCtaPrimaryJa.includes('読み解く'), false);
  });
});

describe('homeProductStory — final CTA and product facts', () => {
  it('keeps a single paid primary CTA and exactly three pair CTAs (map + pair section + premium preview)', () => {
    const paidSolidCount = (homePanelSource.match(/className=\{styles\.ctaPaidSolid\}/g) ?? []).length;
    assert.equal(paidSolidCount, 1);
    assert.equal(homePanelSource.includes('m55-home-final-cta-pair'), false);
    assert.equal(homePanelSource.includes('finalCtaPairSecondaryJa'), false);
    const mapPairCount = (productMapSource.match(/m55-home-product-map-pair-link/g) ?? []).length;
    const mapPairPremiumCount = (productMapSource.match(/m55-home-product-map-pair-premium-link/g) ?? []).length;
    const sectionPairCount = (pairFreeSource.match(/m55-home-pair-free-cta/g) ?? []).length;
    assert.equal(mapPairCount, 1);
    assert.equal(mapPairPremiumCount, 1);
    assert.equal(sectionPairCount, 1);
    assert.match(productMapSource, /HOME_PAIR_READING_PUBLIC_HREF/);
    assert.match(pairFreeSource, /HOME_PAIR_READING_PUBLIC_HREF/);
    assert.equal(HOME_PAIR_READING_PUBLIC_HREF, '/synastry');
  });

  it('does not change hero poster structure or add extra hero CTAs', () => {
    const heroStart = homePanelSource.indexOf('data-testid="m55-home-hero"');
    const heroSource = homePanelSource.slice(
      heroStart,
      homePanelSource.indexOf('</section>', heroStart) + '</section>'.length,
    );
    assert.equal(heroSource.includes('HomeProductMap'), false);
    assert.equal(heroSource.includes('data-testid="m55-home-product-map"'), false);
    assert.match(heroSource, /data-testid="m55-home-open-birth-intake"/);
    assert.match(heroSource, /data-testid="m55-home-has-profile-hero"/);
  });

  it('avoids prohibited public wording in HOME SSOT copy', () => {
    for (const term of PROHIBITED_HOME_WORDING) {
      assert.equal(homeBlob.includes(term), false, `home copy must not include: ${term}`);
    }
  });
});

// This is a user-interest editorial index, NOT six new product variants.
describe('homeProductStory — self-first buyer-interest topics', () => {
  it('starts with the self and strengths, then grounds four real-life interests', () => {
    const home = TOP_FREE_ENTRY_PUBLIC_COPY.home;
    assert.equal(home.lifeValueHeadlineJa, '自分のこと、どこまで知ってる？');
    assert.deepEqual(home.lifeInterestTopicsJa.map((topic) => topic.key),
      ['self','strength','love','work','relationship','strain']);
    assert.ok(home.lifeInterestTopicsJa.every((topic) => topic.titleJa && topic.bodyJa));
    assert.match(homePanelSource, /m55-home-interest-topics/);
    assert.match(homePanelSource, /lifeInterestTopicsJa\.map/);
    assert.equal(home.lifeValueScenesJa.length, 3, 'preserve three existing grounded examples');
  });
});
