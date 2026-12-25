import { PAIR_READING_GUEST_SUPPORT_LINES } from '../../lib/m55/compatibility/pairReadingPublicStructure';
import type { ReactNode } from 'react';
import Link from 'next/link';
import {
  HOME_PAIR_READING_PUBLIC_HREF,
  isHomePairReadingLivePublic,
} from '../../lib/m55/homePairReadingPublicContract';
import HomeEditorialHeadline from './HomeEditorialHeadline';
import styles from './HomePanel.module.css';

type FreeCtaProps = {
  href: string;
  hasProfile: boolean;
  isLoaded: boolean;
  label: string;
  onOpenIntake: () => void;
};

type Props = {
  pairDetail: ReactNode;
  eyebrowJa: string;
  headlineJa: string;
  selfTitleJa: string;
  selfBodyJa: string;
  selfStatusJa: string;
  selfCtaJa: string;
  pairTitleJa: string;
  pairBodyJa: string;
  pairStatusJa: string;
  pairCtaJa: string;
  pairPreparingTitleJa: string;
  pairPreparingBodyJa: string;
  pairPreparingStatusJa: string;
  premiumTitleJa: string;
  premiumBodyJa: string;
  premiumLinkJa: string;
  pairPremiumTitleJa: string;
  pairPremiumBodyJa: string;
  pairPremiumStatusJa: string;
  pairPremiumCtaJa: string;
  freeCta: FreeCtaProps;
};

function ProductMapSelfAction({
  href,
  hasProfile,
  isLoaded,
  label,
  onOpenIntake,
}: FreeCtaProps) {
  if (!isLoaded) {
    return (
      <button
        type="button"
        className={styles.productMapActionLink}
        disabled
        aria-busy="true"
        data-testid="m55-home-product-map-self-loading"
      >
        {label}
      </button>
    );
  }
  if (!hasProfile) {
    return (
      <button
        type="button"
        className={styles.productMapActionLink}
        data-testid="m55-home-product-map-self-intake"
        onClick={onOpenIntake}
      >
        {label}
      </button>
    );
  }
  return (
    <Link href={href} className={styles.productMapActionLink} data-testid="m55-home-product-map-self-core">
      {label}
    </Link>
  );
}

export default function HomeProductMap({
  pairDetail,
  eyebrowJa,
  headlineJa,
  selfTitleJa,
  selfBodyJa,
  selfStatusJa,
  pairTitleJa,
  pairBodyJa,
  pairStatusJa,
  pairCtaJa,
  pairPreparingTitleJa,
  pairPreparingBodyJa,
  pairPreparingStatusJa,
  premiumTitleJa,
  premiumBodyJa,
  premiumLinkJa,
  pairPremiumTitleJa,
  pairPremiumBodyJa,
  pairPremiumStatusJa,
  pairPremiumCtaJa,
  freeCta,
}: Props) {
  const pairLive = isHomePairReadingLivePublic();

  return (
    <div data-testid="m55-home-product-map-inner">
      <p className={styles.sectionEyebrow}>{eyebrowJa}</p>
      <HomeEditorialHeadline
        id="m55-home-product-map-title"
        className={styles.sectionHeadline}
        textJa={headlineJa}
      />
      <ul className={styles.productMapEditorial} aria-label={eyebrowJa}>
        <li
          className={`${styles.productMapItem} ${styles.productMapItemPrimary}`}
          data-map-lane="self-free"
        >
          <p className={styles.productMapLaneMark} aria-hidden="true">
            無料
          </p>
          <p className={styles.productMapTitle}>{selfTitleJa}</p>
          <p className={styles.productMapBody}>{selfBodyJa}</p>
          <p className={styles.productMapStatus}>{selfStatusJa}</p>
          <ProductMapSelfAction {...freeCta} />
        </li>
        <li
          className={`${styles.productMapItem} ${styles.productMapItemSecondary}`}
          data-map-lane="pair-free"
        >
          {pairLive ? (
            <>
              <p className={styles.productMapLaneMark} aria-hidden="true">
                無料
              </p>
              <p className={styles.productMapTitle}>{pairTitleJa}</p>
              <p className={styles.productMapBody}>{pairBodyJa}</p>
              {PAIR_READING_GUEST_SUPPORT_LINES.map((line) => (
                <p key={line} className={styles.productMapStatus}>
                  {line}
                </p>
              ))}
              <p className={styles.productMapStatus}>{pairStatusJa}</p>
              <details className={styles.pairIntegratedDetail}>
                <summary>{pairTitleJa}</summary>
                <div className={styles.productMapPairDetailBody}>{pairDetail}</div>
              </details>
              <Link
                href={HOME_PAIR_READING_PUBLIC_HREF}
                className={styles.productMapActionLink}
                data-testid="m55-home-product-map-pair-link"
              >
                {pairCtaJa}
              </Link>
            </>
          ) : (
            <>
              <p className={styles.productMapTitle}>{pairPreparingTitleJa}</p>
              <p className={styles.productMapBody}>{pairPreparingBodyJa}</p>
              <p className={styles.productMapPreparingStatus} data-testid="m55-home-product-map-pair-preparing">
                {pairPreparingStatusJa}
              </p>
            </>
          )}
        </li>
        <li
          className={`${styles.productMapItem} ${styles.productMapItemSecondary} ${styles.productMapItemPremium}`}
          data-map-lane="self-premium"
        >
          <p className={styles.productMapLaneMark} aria-hidden="true">
            Premium
          </p>
          <p className={styles.productMapTitle} data-testid="m55-home-product-map-premium-title">
            {premiumTitleJa}
          </p>
          <p className={styles.productMapBody}>{premiumBodyJa}</p>
          <a
            href="#m55-home-premium-preview"
            className={styles.productMapActionLink}
            data-testid="m55-home-product-map-premium-link"
          >
            {premiumLinkJa}
          </a>
        </li>
        <li
          className={`${styles.productMapItem} ${styles.productMapItemQuiet}`}
          data-testid="m55-home-product-map-pair-premium"
          data-map-lane="pair-premium"
        >
          <p className={styles.productMapLaneMark} aria-hidden="true">
            準備中
          </p>
          <p className={styles.productMapTitle}>{pairPremiumTitleJa}</p>
          <p className={styles.productMapBody}>{pairPremiumBodyJa}</p>
          <p className={styles.productMapStatus}>{pairPremiumStatusJa}</p>
          <Link
            href={HOME_PAIR_READING_PUBLIC_HREF}
            className={styles.productMapActionLink}
            data-testid="m55-home-product-map-pair-premium-link"
          >
            {pairPremiumCtaJa}
          </Link>
        </li>
      </ul>
    </div>
  );
}
