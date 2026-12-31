import type { Metadata } from "next";
import Link from "next/link";

const title = "返金・キャンセル | M55";
const description =
  "M55のデジタルレポート商品の返金・キャンセル条件、例外的な対応ケース、問い合わせ手続きを掲載しています。";

export const metadata: Metadata = {
  title,
  description,
  alternates: {
    canonical: "/legal/refund",
  },
};

const webPageJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  "@id": "https://m-55.jp/legal/refund#webpage",
  url: "https://m-55.jp/legal/refund",
  name: title,
  description,
  about: { "@id": "https://m-55.jp/#operator" },
  inLanguage: "ja-JP",
};

const webPageJsonLdString = JSON.stringify(webPageJsonLd).replace(/</g, "\\u003c");

export default function RefundPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: webPageJsonLdString }}
      />
      <main data-m55-legal-support="" style={{ maxWidth: "42rem", margin: "0 auto", padding: "28px clamp(20px, 3vw, 32px) clamp(48px, 7vw, 72px)", lineHeight: 1.9, color: "#17252f" }}>
      <h1 style={{ fontFamily: '"Hiragino Mincho ProN", "Yu Mincho", serif', fontSize: "clamp(28px, 4vw, 40px)", fontWeight: 600, margin: "0 0 16px", letterSpacing: "0.03em" }}>返金・キャンセル</h1>

      <section style={{ margin: "0 0 18px" }}>
        <h2 style={{ fontSize: 16, fontWeight: 600, margin: "0 0 8px" }}>提供形態</h2>
        <p style={{ margin: 0 }}>
          M55のデジタルレポート商品は、決済完了後にウェブ上で閲覧できるデジタル提供です。物理配送はありません。
          ログイン状態、通信環境、決済の反映状況などにより、すぐに閲覧できない場合があります。そのときは、下記手続きに従ってご連絡ください。
        </p>
      </section>

      <section style={{ margin: "0 0 18px" }}>
        <h2 style={{ fontSize: 16, fontWeight: 600, margin: "0 0 8px" }}>返金について</h2>
        <p style={{ margin: 0 }}>
          デジタルコンテンツの性質上、原則として返金は行いません。
          内容の好みの違いや、閲覧後の自己都合によるキャンセルは、原則として返金対象外です。
        </p>
      </section>

      <section style={{ margin: "0 0 18px" }}>
        <h2 style={{ fontSize: 14, fontWeight: 600, margin: "0 0 8px" }}>例外的に対応するケース</h2>
        <ul style={{ margin: 0, paddingLeft: 18 }}>
          <li>誤請求・二重請求が確認できる場合</li>
          <li>決済完了後も長時間閲覧できないなど、提供が成立しない障害が確認できる場合</li>
          <li>その他、当社が個別に必要と判断した場合</li>
        </ul>
      </section>

      <section style={{ margin: "0 0 18px" }}>
        <h2 style={{ fontSize: 14, fontWeight: 600, margin: "0 0 8px" }}>手続き</h2>
        <ol style={{ margin: 0, paddingLeft: 18 }}>
          <li>
            <Link href="/support">サポート窓口</Link>
            からご連絡ください（状況確認のため、決済日時などを伺うことがあります）。
          </li>
          <li>内容確認のうえ、対応可否と手続きをご案内します。</li>
          <li>通常、2〜5営業日程度でご返信するよう努めております（状況により前後します）。</li>
        </ol>
      </section>
    </main>
    </>
  );
}
