import ShellLayout from '../../components/shell/ShellLayout';
import CoreEssencePanel from '../../components/core/CoreEssencePanel';

/**
 * /core free-entry surface.
 * Server-rendered shell + panel first paint must stay present for crawlers;
 * personal state continues to hydrate inside CoreEssencePanel without a page-level null gate.
 */
export default function CorePage() {
  return (
    <ShellLayout iframeTitle="M55 本質">
      <CoreEssencePanel />
    </ShellLayout>
  );
}
