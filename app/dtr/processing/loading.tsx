import '../../../lib/m55/commercialUx/experience/experienceControlPlane.css';
import WaitScene from '../../../components/experience/WaitScene';
import styles from './processing.module.css';

/** Shown only while the processing route itself is still loading. */
export default function DtrProcessingLoading() {
  return (
    <main className={styles.page} data-m55-brand="overlap" data-testid="m55-dtr-processing-route-loading">
      <div className={styles.inner}>
        <p className={styles.eyebrow}>M55 プレミアムレポート</p>
        <h1 className={styles.title}>レポートを準備しています</h1>
        <WaitScene kind="self-premium" finished={false} label="レポートを準備しています" />
        <p className={`${styles.desc} ${styles.descLead}`}>
          支払いの確認とレポートの準備が終わるまで、この画面でお待ちください。
        </p>
      </div>
    </main>
  );
}
