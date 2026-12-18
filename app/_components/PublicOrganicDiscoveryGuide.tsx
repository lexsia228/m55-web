import Link from 'next/link';
import {
  M55_METHOD_CANONICAL_ROUTE,
  M55_METHOD_ROUTE_LINK_LABEL_JA,
} from '../../lib/m55/method/m55MethodAuthority';

const SELF_UNDERSTANDING_ANCHOR_JA = '自己理解について読む';
const PEOPLE_FATIGUE_ANCHOR_JA = '人といると疲れるときの整理方法';

type Props = {
  testId: string;
  includePeopleFatigueLink?: boolean;
};

/** Server-rendered editorial links to crawlable discovery guides (no footer duplication). */
export function PublicOrganicDiscoveryGuide({ testId, includePeopleFatigueLink = false }: Props) {
  return (
    <nav aria-label="読み解きガイド" data-testid={testId}>
      <p className="m55-exp-body">
        <Link href={M55_METHOD_CANONICAL_ROUTE}>{M55_METHOD_ROUTE_LINK_LABEL_JA}</Link>
        {' · '}
        <Link href="/self-understanding">{SELF_UNDERSTANDING_ANCHOR_JA}</Link>
        {includePeopleFatigueLink ? (
          <>
            {' · '}
            <Link href="/self-understanding/people-fatigue">{PEOPLE_FATIGUE_ANCHOR_JA}</Link>
          </>
        ) : null}
      </p>
    </nav>
  );
}