import ClientOnly from '../components/ClientOnly';
import { TimelineGrid } from '../components/lazyWidgets';
import Seo from '../components/Seo';

/**
 * The planner on a screen of its own. Event links open here (see server/pages.ts): the visitor
 * sees the grid and the event's card, without the planner page's texts. The grid reads the event
 * from the query, or from the hash of the oldest links.
 */
export default function GridPage() {
  return (
    <>
      <Seo />

      <ClientOnly>
        <TimelineGrid />
      </ClientOnly>
    </>
  );
}
