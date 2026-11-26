import styles from './HomePanel.module.css';

type Props = {
  eyebrowJa: string;
  leadJa: string;
  freeHeadingJa: string;
  freeItemsJa: readonly string[];
  premiumHeadingJa: string;
  premiumItemsJa: readonly string[];
};

export default function HomePremiumValueBridge({
  eyebrowJa,
  leadJa,
  freeHeadingJa,
  freeItemsJa,
  premiumHeadingJa,
  premiumItemsJa,
}: Props) {
  return (
    <div className={styles.premiumValueBridge} data-testid="m55-home-premium-value-bridge">
      <p className={styles.premiumValueBridgeEyebrow}>{eyebrowJa}</p>
      <p className={styles.premiumValueBridgeLead} data-bridge-role="short-form">
        {leadJa}
      </p>
      <div className={styles.premiumValueBridgeSheet} aria-label="無料とプレミアムの違い">
        <div className={styles.premiumValueBridgeCompare}>
          <div className={styles.premiumValueBridgeCol} data-tier="free">
            <p className={styles.premiumValueBridgeTierMark} aria-hidden="true">
              無料
            </p>
            <p className={styles.premiumValueBridgeColHeading}>{freeHeadingJa}</p>
            <ul className={styles.premiumValueBridgeList}>
              {freeItemsJa.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div className={styles.premiumValueBridgeDivider} aria-hidden="true">
            <span className={styles.premiumValueBridgeDepthMark} />
          </div>
          <div
            className={`${styles.premiumValueBridgeCol} ${styles.premiumValueBridgeColPremium}`}
            data-tier="premium"
          >
            <p className={styles.premiumValueBridgeTierMark} aria-hidden="true">
              Premium
            </p>
            <p className={styles.premiumValueBridgeColHeading}>{premiumHeadingJa}</p>
            <ul className={styles.premiumValueBridgeList}>
              {premiumItemsJa.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
