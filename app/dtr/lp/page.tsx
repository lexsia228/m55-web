import type { Metadata } from "next";
import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { PublicOrganicDiscoveryGuide } from "../../_components/PublicOrganicDiscoveryGuide";
import { PublicShell } from "../../_components/PublicShell";
import {
  DTR_OWNED_RECOVERY_PROCESSING_PATH,
  lpCtaModeFromAccess,
  resolveDtrShelfAccess,
  type DtrLpCtaMode,
} from "../../../lib/m55/dtrShelfAccess";
import { M55_PUBLIC_SHARE_IMAGE, M55_PUBLIC_SHARE_IMAGE_PATH } from "../../../lib/m55/g4PublicShareImage";
import { PAID_DTR_LP, PAID_DTR_LP_METADATA_TITLE_JA } from "../../../lib/m55/paidDtrProductCopy";
import { PLAN_COMPARISON } from "../../../lib/m55/commercialUx/planComparison";
import { resolveSavedReportTierSummary } from "../../../lib/m55/dtrSavedReportTier";
import LightToFullUpgradeCta from "../../../components/dtr/LightToFullUpgradeCta";
import DtrPaidPurchasePrep from "../../../components/dtr/DtrPaidPurchasePrep";
import DtrLpPremiumContinuityIntro from "../../../components/dtr/DtrLpPremiumContinuityIntro";
import DtrPremiumLpViewAnalytics from "../../../components/dtr/DtrPremiumLpViewAnalytics";
import DtrPremiumProductShelf from "./DtrPremiumProductShelf";
import styles from "./lp.module.css";

export const metadata: Metadata = {
  title: PAID_DTR_LP_METADATA_TITLE_JA,
  description:
    "M55は、生年月日の暦の土台と、無料で見えた今の出方を重ね、次の6問で深く読むところを合わせる自己理解サービスです。プレミアムレポートはライト ¥1,000・フル ¥1,480の買い切り・自動更新なし。",
  alternates: {
    canonical: "/dtr/lp",
  },
  openGraph: {
    title: "M55 プレミアムレポート",
    description:
      "自分の出方を一つの流れで読み解く。ライト・フルは買い切り。追加読み解きで一テーマずつ深められます。",
    url: "/dtr/lp",
    type: "website",
    images: [M55_PUBLIC_SHARE_IMAGE],
  },
  twitter: {
    card: "summary",
    title: "M55 プレミアムレポート",
    description:
      "自分の出方を一つの流れで読み解く。ライト・フルは買い切り。追加読み解き付き。",
    images: [M55_PUBLIC_SHARE_IMAGE_PATH],
  },
};

const OWNED = PAID_DTR_LP.operational.ownedState;
const PLAN = PLAN_COMPARISON;
const HERO_BODY_PARTS = PAID_DTR_LP.hero.bodyJa.split("\n\n");
const HERO_LEAD_JA = HERO_BODY_PARTS[0] ?? PAID_DTR_LP.hero.bodyJa;
const HERO_NOTE_JA = HERO_BODY_PARTS.slice(1).join("\n\n");

function splitPriceLabel(label: string): { yen: string; tax: string } {
  const match = /^(¥[\d,]+)(.*)$/.exec(label);
  return { yen: match?.[1] ?? label, tax: match?.[2] ?? "" };
}

function ArrowRightIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <path d="M5 12h14M12 5l7 7-7 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PlanAnchorLink({ label }: { label: string }) {
  return (
    <a
      href={`#${PAID_DTR_LP.hero.compareSectionId}`}
      className="m55-lp-cta-btn"
    >
      <span>{label}</span>
      <ArrowRightIcon />
    </a>
  );
}

function HeroPriceChips() {
  const lightPrice = splitPriceLabel(PLAN.light.priceLabelJa);
  const fullPrice = splitPriceLabel(PLAN.full.priceLabelJa);
  return (
    <div className={styles.lpPriceBlock}>
      <div className={styles.lpPriceChips} aria-label="プレミアムレポートプランの価格">
        <div className={styles.lpPriceChip}>
          <span className={styles.lpPriceChipLabel}>{PLAN.light.publicName}</span>
          <span className={styles.lpPriceChipValue}>
            {lightPrice.yen}
            <small>{lightPrice.tax}</small>
          </span>
          <span className={styles.lpPriceChipMeta}>
            {PLAN.consultReplyLabelJa} {PLAN.light.includedItemsJa[1]?.replace('追加読み解き ', '')}
          </span>
        </div>
        <div className={styles.lpPriceChipFull}>
          <span className={styles.lpPriceChipLabel}>{PLAN.full.publicName}</span>
          <span className={styles.lpPriceChipValue}>
            {fullPrice.yen}
            <small>{fullPrice.tax}</small>
          </span>
          <span className={styles.lpPriceChipMeta}>
            {PLAN.consultReplyLabelJa} {PLAN.full.includedItemsJa[1]?.replace('追加読み解き ', '')}
          </span>
        </div>
      </div>
      <p className={styles.lpHeroOneTime}>{PLAN.oneTimeNoteJa}</p>
    </div>
  );
}

function FinalCtaBlock({ lpCtaMode }: { lpCtaMode: DtrLpCtaMode }) {
  if (lpCtaMode === "purchase" || lpCtaMode === "signin") {
    return <PlanAnchorLink label={PAID_DTR_LP.cta.finalCompareLabelJa} />;
  }
  if (lpCtaMode === "open") {
    return (
      <Link href="/dtr/core" className="m55-lp-cta-btn">
        <span>{OWNED.openReportCtaJa}</span>
        <ArrowRightIcon />
      </Link>
    );
  }
  if (lpCtaMode === "recovery") {
    return (
      <div className={styles.lpOwnedBlock}>
        <p className={styles.lpOwnedLead}>{OWNED.recoveryLeadJa}</p>
        <Link href={DTR_OWNED_RECOVERY_PROCESSING_PATH} className="m55-lp-cta-btn">
          <span>{OWNED.recoveryCtaJa}</span>
          <ArrowRightIcon />
        </Link>
      </div>
    );
  }
  if (lpCtaMode === "expired") {
    return (
      <Link href="/support" className="m55-lp-cta-btn">
        <span>{OWNED.supportCtaJa}</span>
        <ArrowRightIcon />
      </Link>
    );
  }
  return (
    <div className={styles.lpOwnedBlock}>
      <p className={styles.lpOwnedLead}>{OWNED.pendingLeadJa}</p>
      <button type="button" disabled aria-disabled className="m55-lp-cta-btn">
        <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", gap: 12 }}>
          <span>{OWNED.pendingCtaJa}</span>
          <ArrowRightIcon />
        </span>
      </button>
    </div>
  );
}

function ExpiredNotice() {
  return (
    <p className={styles.lpExpiredNotice}>
      {OWNED.expiredNoticeLeadJa}
      {OWNED.expiredNoticeSupportPrefixJa}
      <Link href="/support" style={{ color: "#6f521f" }}>
        {OWNED.expiredNoticeSupportLinkJa}
      </Link>
      {OWNED.expiredNoticeSupportSuffixJa}
    </p>
  );
}

function PremiumBook() {
  return (
    <div className={styles.lpBook} aria-hidden="true">
      <i className={styles.lpBookInner}>
        <span className={styles.lpBookBack} />
        <span className={styles.lpBookPages} />
        <span className={styles.lpBookCover}>
          <img src="/m55-art/book.webp" alt="" />
          <svg className={styles.lpBookSpine} viewBox="0 0 10 100" preserveAspectRatio="none" fill="none" stroke="#d9bb86" strokeWidth="1.6" vectorEffect="non-scaling-stroke">
            <path d="M8.4 9V91" />
            <path d="M0 9H8.4" />
            <path d="M0 36.3H8.4" />
            <path d="M0 63.6H8.4" />
            <path d="M0 91H8.4" />
          </svg>
          <span className={styles.lpBookType}>
            <small>M55 / PREMIUM</small>
            M55
            <br />
            プレミアム
            <br />
            レポート
          </span>
        </span>
      </i>
    </div>
  );
}

function ChapterSpread() {
  return (
    <div className={styles.lpSpread}>
      {PAID_DTR_LP.chapters.items.map((ch, i) => (
        <input
          key={`lp-spread-radio-${ch.titleJa}`}
          className={styles.lpSpreadRadio}
          type="radio"
          name="lp-spread"
          id={`lp-spread-${i}`}
          defaultChecked={i === 0}
          aria-label={`${ch.roman} ${ch.titleJa}`}
        />
      ))}
      <div className={styles.lpSpreadTabs} role="tablist" aria-label="見本の章">
        {PAID_DTR_LP.chapters.items.map((ch, i) => (
          <label key={ch.titleJa} className={styles.lpSpreadTab} htmlFor={`lp-spread-${i}`}>
            <i>{ch.roman}</i>
            <span className={styles.lpSpreadTabLabel}>
              {ch.titleJa.includes('を') ? (
                <>
                  {ch.titleJa.split('を')[0]}を
                  <span className={styles.lpSpreadTabTail}>{ch.titleJa.split('を').slice(1).join('を')}</span>
                </>
              ) : (
                ch.titleJa
              )}
            </span>
          </label>
        ))}
      </div>
      <div className={styles.lpSpreadOpen}>
        {PAID_DTR_LP.chapters.items.map((ch, i) => (
          <div key={ch.titleJa} className={styles.lpSpreadPanel}>
            <div className={styles.lpSpreadArt}>
              <img src={`/m55-art/self-${i + 1}.webp`} alt="" loading="lazy" />
              <span>{ch.roman}</span>
            </div>
            <div className={styles.lpSpreadCopy}>
              <h3>{ch.titleJa}</h3>
              <p className={styles.lpSpreadLead}>{ch.introJa}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default async function DtrLpPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string }>;
}) {
  const params = await searchParams;
  const isExpiredParam = params?.state === "expired";
  const { userId } = await auth();

  const access = await resolveDtrShelfAccess(userId);
  const tier = userId ? await resolveSavedReportTierSummary(userId) : null;
  const lpCtaMode = lpCtaModeFromAccess(access, isExpiredParam);
  const showExpiredBanner =
    isExpiredParam || (access.kind === "authenticated" && access.unlockState === "expired");

  const hidePriceAndTrust =
    !!userId &&
    (lpCtaMode === "open" ||
      lpCtaMode === "pending" ||
      lpCtaMode === "recovery" ||
      lpCtaMode === "expired");

  const showLightUpgradeCta =
    Boolean(tier?.canUpgradeFromLight && tier.reportInstanceId);

  const lightPrice = splitPriceLabel(PLAN.light.priceLabelJa);
  const fullPrice = splitPriceLabel(PLAN.full.priceLabelJa);

  return (
    <PublicShell>
      <DtrPremiumLpViewAnalytics />
      <div className={styles.lpRoot}>
        {showExpiredBanner && <ExpiredNotice />}

        {/* 1. Hero */}
        <section aria-labelledby="dtr-lp-hero" className={styles.lpHeroSection} data-m55-rv data-m55-rv-critical="true">
          <div className={styles.lpHeroDark} data-m55-lit>
            <div className={styles.lpHeroBookStage}>
              <PremiumBook />
            </div>
            <div className={styles.lpHeroTitleBlock}>
              <p className={styles.lpBreadcrumb}>
                <Link href="/home">M55</Link>
                <span aria-hidden="true"> › </span>
                <Link href="/dtr">レポート</Link>
                <span aria-hidden="true"> › </span>
                <span>商品ページ</span>
              </p>
              <h1 id="dtr-lp-hero" className={styles.lpHeroTitle}>
                {PAID_DTR_LP.hero.headlineJa.replace(/^M55 /, 'M55\n')}
              </h1>
            </div>
            <div className={styles.lpHeroCopy}>
              <p className={styles.lpHeroBody}>{HERO_LEAD_JA}</p>
              <div className={styles.lpHeroFooter}>
                {!hidePriceAndTrust ? (
                  <>
                    <HeroPriceChips />
                    <PlanAnchorLink label={PAID_DTR_LP.hero.ctaLabelJa} />
                  </>
                ) : (
                  <FinalCtaBlock lpCtaMode={lpCtaMode} />
                )}
              </div>
              {HERO_NOTE_JA ? <p className={styles.lpHeroNote}>{HERO_NOTE_JA}</p> : null}
              <p className={styles.lpHeroSubhead}>{PAID_DTR_LP.hero.subheadlineJa}</p>
            </div>
          </div>
        </section>
        <div className={styles.lpHeroTear} aria-hidden="true" />

        <DtrPremiumProductShelf />

        {/* 2. プレミアムレポートとは */}
        <section aria-labelledby="dtr-lp-saved" className={`${styles.lpSectionPreTier} ${styles.lpBandPaper}`} data-m55-rv data-m55-rv-critical="true">
          <div className={styles.lpWhat}>
            <div>
              <h2 id="dtr-lp-saved" className={styles.lpH2}>
                {PAID_DTR_LP.savedReport.sectionTitleJa}
              </h2>
              <p className={styles.lpSavedHeadline}>{PAID_DTR_LP.savedReport.headlineJa}</p>
            </div>
            <p className={styles.lpBody}>{PAID_DTR_LP.savedReport.bodyJa}</p>
          </div>
        </section>

        {/* 3. レポートで読む流れ */}
        <section aria-labelledby="dtr-lp-chapters" className={`${styles.lpSectionPreTier} ${styles.lpBandPaper}`} data-m55-rv data-m55-rv-critical="true">
          <h2 id="dtr-lp-chapters" className={`${styles.lpH2} ${styles.lpH2ChaptersFlow}`}>
            {PAID_DTR_LP.chapters.sectionTitleJa.startsWith('プレミアムレポート') ? (
              <>
                <span className={styles.lpH2Keep}>
                  <span className={styles.lpH2KeepPart}>プレミアム</span>
                  <span className={styles.lpH2KeepPart}>レポート</span>
                </span>
                <span className={styles.lpH2FlowTail}>
                  {PAID_DTR_LP.chapters.sectionTitleJa.slice('プレミアムレポート'.length)}
                </span>
              </>
            ) : (
              PAID_DTR_LP.chapters.sectionTitleJa
            )}
          </h2>
          <ChapterSpread />
          <div className={styles.lpOwn}>
            <div className={styles.lpOwnFrame}>
              <img src="/m55-art/own-reader.webp" alt="" width={390} height={760} loading="lazy" />
            </div>
            <div className={styles.lpOwnFrame}>
              <img src="/m55-art/own-reply.webp" alt="" width={390} height={760} loading="lazy" />
            </div>
            <div className={styles.lpOwnCopy}>
              <h3>購入後は、購入時の入力を土台にしたレポートを読み返せます。</h3>
              <p>気になったテーマは、追加読み解きで整理できます。</p>
            </div>
          </div>
        </section>

        {/* 4. 無料比較 */}
        <section aria-labelledby="dtr-lp-free" className={`${styles.lpSectionPreTier} ${styles.lpBandNight}`} data-m55-rv data-m55-rv-critical="true">
          <div className={styles.lpDif}>
            <div>
              <h2 id="dtr-lp-free" className={styles.lpH2}>
                {PAID_DTR_LP.freeComparison.sectionTitleJa}
              </h2>
              <p className={styles.lpBody}>{PAID_DTR_LP.freeComparison.bodyJa}</p>
            </div>
            <div>
              <h2 id="dtr-lp-consult" className={styles.lpH2}>
                {PAID_DTR_LP.consultReply.sectionTitleJa}
              </h2>
              <p className={styles.lpBody}>{PAID_DTR_LP.consultReply.bodyJa}</p>
            </div>
          </div>
          {!hidePriceAndTrust ? (
            <table className={styles.lpCompare}>
              <caption>レポート本体は、ライトとフルで共通です。</caption>
              <thead>
                <tr>
                  <td />
                  <th scope="col">ライト</th>
                  <th scope="col">フル</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">価格</th>
                  <td>
                    <span className={styles.lpCompareNum}>{lightPrice.yen}</span>
                    <small>{lightPrice.tax}</small>
                  </td>
                  <td>
                    <span className={styles.lpCompareNum}>{fullPrice.yen}</span>
                    <small>{fullPrice.tax}</small>
                  </td>
                </tr>
                <tr>
                  <th scope="row">
                    プレミアム
                    <br className={styles.lpCompareBreak} />
                    レポート
                  </th>
                  <td colSpan={2}>
                    {PAID_DTR_LP.chapters.items.map((ch) => `${ch.roman} ${ch.titleJa}`).join("　")}
                  </td>
                </tr>
                <tr>
                  <th scope="row">{PLAN.consultReplyLabelJa}</th>
                  <td>{PLAN.light.includedItemsJa[1]?.replace("追加読み解き ", "")}</td>
                  <td>{PLAN.full.includedItemsJa[1]?.replace("追加読み解き ", "")}</td>
                </tr>
                <tr>
                  <th scope="row">お支払い</th>
                  <td colSpan={2}>{PLAN.oneTimeNoteJa}</td>
                </tr>
              </tbody>
            </table>
          ) : null}
          {!hidePriceAndTrust ? (
            <p className={styles.lpCompareNote}>{PAID_DTR_LP.tiers.light.upgradeNoteJa}</p>
          ) : null}
        </section>

        {/* 6. プラン選択・6問・お支払い */}
        {!hidePriceAndTrust && (
          <section
            id="m55-paid-questionnaire"
            aria-labelledby="dtr-lp-funnel-heading"
            className={`${styles.lpSection} ${styles.lpQuestionnaireAnchor}`}
          >
            <h2 id="dtr-lp-funnel-heading" className={styles.lpH2}>
              プラン選択・お支払い
            </h2>
            <DtrLpPremiumContinuityIntro />
            <DtrPaidPurchasePrep />
          </section>
        )}

        {/* 7. 購入済みライトのFULL化導線 */}
        {showLightUpgradeCta && tier?.reportInstanceId && (
          <section aria-labelledby="dtr-lp-owned-upgrade" className={styles.lpSection}>
            <h2 id="dtr-lp-owned-upgrade" className={styles.lpH2}>
              {PAID_DTR_LP.upgrade.sectionTitleJa}
            </h2>
            <p className={styles.lpBody}>{PAID_DTR_LP.upgrade.paragraphsJa[0]}</p>
            <div style={{ marginTop: 14 }}>
              <LightToFullUpgradeCta reportInstanceId={tier.reportInstanceId} />
            </div>
          </section>
        )}

        {/* 8. 読み解きの考え方（M55とは + 材料） */}
        <section aria-labelledby="dtr-lp-trust" className={`${styles.lpSectionPreTier} ${styles.lpBandPaper2}`}>
          <div className={styles.lpAbout}>
            <div>
              <h2 id="dtr-lp-trust" className={styles.lpH2}>
                {PAID_DTR_LP.about.sectionTitleJa}
              </h2>
              <p className={styles.lpSavedHeadline}>{PAID_DTR_LP.authorityNote.headlineJa}</p>
            </div>
            <div>
              <p className={styles.lpBody}>{PAID_DTR_LP.about.oneSentenceJa}</p>
              <p className={styles.lpBodyTight}>{PAID_DTR_LP.about.principleJa}</p>
              {PAID_DTR_LP.authorityNote.bodyParagraphsJa.map((para, i) => (
                <p key={para} className={i === 0 ? styles.lpBody : styles.lpBodyTight}>
                  {para}
                </p>
              ))}
            </div>
          </div>
        </section>

        {/* 9. 購入前の確認 */}
        {!hidePriceAndTrust && (
          <section aria-labelledby="dtr-lp-purchase-notes" className={`${styles.lpSection} ${styles.lpBandPaper}`}>
            <div className={styles.lpAbout}>
              <h2 id="dtr-lp-purchase-notes" className={styles.lpH2}>
                {PAID_DTR_LP.purchaseNotes.sectionTitleJa}
              </h2>
              <div>
                {PAID_DTR_LP.purchaseNotes.paragraphsJa.map((para, i) => (
                  <p key={i} className={i === 0 ? styles.lpBody : styles.lpBodyTight}>
                    {para}
                  </p>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 10. 購入前によく確認されること */}
        <section aria-labelledby="dtr-lp-purchase-trust" className={`${styles.lpSection} ${styles.lpBandPaper}`}>
          <div className={styles.lpAbout}>
            <h2 id="dtr-lp-purchase-trust" className={styles.lpH2}>
              {PAID_DTR_LP.purchaseTrustRetrieval.sectionTitleJa}
            </h2>
            <div className={styles.lpFaqList}>
              {PAID_DTR_LP.purchaseTrustRetrieval.items.map((item) => (
                <details key={item.questionJa} className={styles.lpFaqItem}>
                  <summary className={styles.lpFaqQuestion}>{item.questionJa}</summary>
                  <p className={styles.lpFaqAnswer}>{item.answerJa}</p>
                  {item.links.length > 0 && (
                    <p className={styles.lpBodyTight}>
                      {item.links.map((link, index) => (
                        <span key={link.href}>
                          {index > 0 ? " · " : null}
                          <Link href={link.href} style={{ color: "#6f521f", textDecoration: "underline", textUnderlineOffset: 3 }}>
                            {link.labelJa}
                          </Link>
                        </span>
                      ))}
                    </p>
                  )}
                </details>
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="dtr-lp-discovery-guide" className={styles.lpSection}>
          <h2 id="dtr-lp-discovery-guide" className={styles.lpH2}>
            読み解きの入口
          </h2>
          <PublicOrganicDiscoveryGuide
            testId="m55-dtr-lp-discovery-guide"
            includeMethodLink={false}
          />
        </section>
      </div>
    </PublicShell>
  );
}
