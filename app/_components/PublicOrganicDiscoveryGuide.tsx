import Link from 'next/link';
import {
  M55_METHOD_CANONICAL_ROUTE,
  M55_METHOD_ROUTE_LINK_LABEL_JA,
} from '../../lib/m55/method/m55MethodAuthority';

const SELF_UNDERSTANDING_ANCHOR_JA = '自己理解について読む';
const PEOPLE_FATIGUE_ANCHOR_JA = '人といると疲れるときの整理方法';

type Props = {
  testId: string;
  /** FAQ on Premium LP already links to the method route once. */
  includeMethodLink?: boolean;
  includePeopleFatigueLink?: boolean;
};

/** Server-rendered editorial links to crawlable discovery guides (no footer duplication). */
export function PublicOrganicDiscoveryGuide({
  testId,
  includeMethodLink = true,
  includePeopleFatigueLink = false,
}: Props) {
  const linkClass = 'm55-exp-inlineLink';

  return (
    <nav aria-label="読み解きガイド" data-testid={testId}>
      <p className="m55-exp-body">
        {includeMethodLink ? (
          <>
            <Link href={M55_METHOD_CANONICAL_ROUTE} className={linkClass}>
              {M55_METHOD_ROUTE_LINK_LABEL_JA}
            </Link>
            {' · '}
          </>
        ) : null}
        <Link href="/self-understanding" className={linkClass}>
          {SELF_UNDERSTANDING_ANCHOR_JA}
        </Link>
        {includePeopleFatigueLink ? (
          <>
            {' · '}
            <Link href="/self-understanding/people-fatigue" className={linkClass}>
              {PEOPLE_FATIGUE_ANCHOR_JA}
            </Link>
          </>
        ) : null}
      </p>
    </nav>
  );
}