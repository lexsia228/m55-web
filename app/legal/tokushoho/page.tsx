import type { Metadata } from "next";
import Link from "next/link";
import {
  M55_USER_FACING_POSITIONING_COPY,
} from "../../../lib/m55/analysisAuthorityReferenceModel";
import {
  M55_PUBLIC_SUPPORT_EMAIL,
  M55_PUBLIC_SUPPORT_MAILTO,
} from "../../../lib/m55/accountDataControlPublicCopy";
import {
  COMPATIBILITY_REPORT_INCLUDED,
  COMPATIBILITY_REPORT_PRODUCT_AUTHORITY,
} from "../../../lib/m55/compatibility/compatibilityCommerceAuthority";

const title = "特定商取引法に基づく表記 | M55";
const description =
  "M55 Projectの販売事業者情報、所在地、連絡先、商品価格、支払方法、提供条件、返金・キャンセルの案内を掲載しています。";

export const metadata: Metadata = {
  title,
  description,
  alternates: {
    canonical: "/legal/tokushoho",
  },
};

const webPageJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  "@id": "https://m-55.jp/legal/tokushoho#webpage",
  url: "https://m-55.jp/legal/tokushoho",
  name: title,
  description,
  about: { "@id": "https://m-55.jp/#operator" },
  inLanguage: "ja-JP",
};

const webPageJsonLdString = JSON.stringify(webPageJsonLd).replace(/</g, "\\u003c");

export default function TokushohoPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: webPageJsonLdString }}
      />
      <main data-m55-legal-support="" style={{
      maxWidth: "42rem",
      margin: "0 auto",
      padding: "28px clamp(20px, 3vw, 32px) clamp(48px, 7vw, 72px)",
      lineHeight: 1.9,
      color: "#17252f",
    }}>
      <h1 style={{
        fontFamily: '"Hiragino Mincho ProN", "Yu Mincho", serif',
        fontSize: "clamp(28px, 4vw, 40px)",
        fontWeight: 600,
        margin: "0 0 16px",
        letterSpacing: "0.03em",
      }}>
        特定商取引法に基づく表記
      </h1>

      <p style={{
        margin: "0 0 16px",
        opacity: 0.9,
      }}>
        当サイトは、オンラインで提供するデジタルコンテンツ（レポート）を販売しています。
        {M55_USER_FACING_POSITIONING_COPY[0]}
        表示内容は、自己理解・関係性整理のための参考情報であり、医学的診断・心理検査・治療・カウンセリング、または将来の不確実な事実を断定するものではありません。
      </p>

      <section style={{
        border: "1px solid rgba(0,0,0,0.12)",
        borderRadius: 12,
        padding: 16,
        margin: "0 0 16px",
      }}>
        <h2 style={{
          fontSize: 14,
          fontWeight: 700,
          margin: "0 0 8px",
        }}>
          事業者情報
        </h2>

        <ul style={{
          margin: 0,
          paddingLeft: 18,
        }}>
          <li>販売事業者：M55 Project</li>
          <li>
            連絡先メールアドレス：
            <a href={M55_PUBLIC_SUPPORT_MAILTO}>{M55_PUBLIC_SUPPORT_EMAIL}</a>
          </li>
          <li>所在地：〒107-0062 東京都港区南青山3丁目1番36号 青山丸竹ビル6F</li>
          <li>電話番号：ご請求をいただければ遅滞なく開示いたします。</li>
        </ul>
      </section>

      <section style={{
        border: "1px solid rgba(0,0,0,0.12)",
        borderRadius: 12,
        padding: 16,
        margin: "0 0 16px",
      }}>
        <h2 style={{
          fontSize: 14,
          fontWeight: 700,
          margin: "0 0 8px",
        }}>
          商品・価格
        </h2>

        <p style={{ margin: "0 0 10px", fontSize: 13, opacity: 0.9 }}>
          以下はデジタル商品の販売条件です。決済完了後にウェブ上で閲覧できます（物理配送はありません）。レポートは購入時点の入力内容をもとにした読み返し用です。
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div>
            <p style={{ margin: "0 0 4px" }}>
              <strong>M55 プレミアムレポート ライト</strong> — まずプレミアムレポートを読み、輪郭を整理したい方向け
            </p>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              <li>販売価格：¥1,000（税込）</li>
              <li>内容：4章のプレミアムレポート</li>
              <li>追加読み解き：1件</li>
            </ul>
          </div>

          <div>
            <p style={{ margin: "0 0 4px" }}>
              <strong>M55 プレミアムレポート フル</strong> — プレミアムレポートを読んだあと、追加読み解きで複数回深めたい方向け
            </p>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              <li>販売価格：¥1,480（税込）</li>
              <li>内容：4章のプレミアムレポート</li>
              <li>追加読み解き：合計5件</li>
            </ul>
          </div>

          <div>
            <p style={{ margin: "0 0 4px" }}>
              <strong>ライトからFULL化</strong> — ライト購入後、追加読み解きを合計5件まで増やす追加選択
            </p>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              <li>販売価格：¥600（税込）</li>
              <li>対象：M55 プレミアムレポート ライトを購入済みの方</li>
              <li>FULL化後：追加読み解きを合計5件利用できます</li>
              <li>参考：ライト ¥1,000 ＋ FULL化 ¥600 ＝ 合計¥1,600（最初からFULL ¥1,480）</li>
            </ul>
          </div>

          <div>
            <p style={{ margin: "0 0 4px" }}>
              <strong>{COMPATIBILITY_REPORT_PRODUCT_AUTHORITY.publicName}</strong> — 二人の関係の違いとすれ違いの流れを、六つの場面から読み返す方向け
            </p>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              <li>販売価格：{COMPATIBILITY_REPORT_PRODUCT_AUTHORITY.priceLabel}</li>
              <li>内容：相性レポート（{COMPATIBILITY_REPORT_PRODUCT_AUTHORITY.reportCount}件）</li>
              <li>支払：一回払い（自動更新はありません）</li>
              <li>追加読み解き：{COMPATIBILITY_REPORT_PRODUCT_AUTHORITY.includedReplyCount}件</li>
              <li>
                含まれるもの：
                {COMPATIBILITY_REPORT_INCLUDED.join("、")}
              </li>
              <li>
                入力：二人分の生年月日。回答はユーザー本人が行います（相手が回答したものではありません）
              </li>
            </ul>
          </div>
        </div>

        <ul style={{ margin: "14px 0 0", paddingLeft: 18 }}>
          <li>提供方法：決済完了後にウェブ上でデジタル閲覧（ダウンロード販売ではなく、サイト内での閲覧を主とします）。</li>
          <li>追加読み解きは、購入したレポートに紐づく一つの読み解きテーマを整理する追加読み解きです。件数内での利用であり、会話を継続する形式ではありません。個人向けプレミアムレポート（ライト・フル）と二人の相性レポートでは、含まれる件数が異なります（上記商品欄を参照）。</li>
          <li>支払方法：クレジットカード（Link対応）</li>
          <li>代金の支払時期：ご注文時に決済が確定します。なお、実際の引落時期は、お客様がご利用の決済手段（クレジットカード等）の契約内容や各社の定めにより異なります。</li>
          <li>表示価格以外の追加料金はありません。ただし、通信料等は利用者の負担となります。</li>
        </ul>
      </section>

      <section style={{
        border: "1px solid rgba(0,0,0,0.12)",
        borderRadius: 12,
        padding: 16,
        margin: "0 0 16px",
      }}>
        <h2 style={{
          fontSize: 14,
          fontWeight: 700,
          margin: "0 0 8px",
        }}>
          返品・返金
        </h2>

        <p style={{
          margin: 0,
        }}>
          返金・キャンセルの条件は <Link href="/legal/refund">返金・キャンセル</Link> を参照してください。
        </p>
      </section>

      <p style={{
        margin: 0,
        fontSize: 12,
        opacity: 0.75,
      }}>
        {M55_USER_FACING_POSITIONING_COPY[2]}
        {" "}
        医療・法律・投資等の専門的助言ではありません。
      </p>
    </main>
    </>
  );
}
