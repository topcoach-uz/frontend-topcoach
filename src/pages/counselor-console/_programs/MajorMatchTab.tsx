import { Suspense, lazy } from 'react';
import { ProgramTab } from './programChrome';
import { LoaderBlock } from 'src/components/loader';

const MajorMatchV2Page = lazy(() => import('../../student-hub/major-match-v2/MajorMatchV2Page'));

/* Major Match is an AI assessment rather than one of the five pinned programs,
   so it has no slot in CC_PROGRAM_COLOR. It borrows Admissions' identity for
   the shared chrome's accent — the only thing --cc-prog drives here is the
   skeleton's context, and inventing a sixth hue is exactly what the palette's
   own note forbids. The tab is named in the profile's tab strip. */
export default function MajorMatchTab({ userId, onExit }: { userId: string; onExit: () => void }) {
  return (
    <ProgramTab program="Admissions" className="cc-mm">
      <Suspense
        fallback={<LoaderBlock minHeight={500} />}
      >
        <MajorMatchV2Page readOnly studentId={userId} onExit={onExit} />
      </Suspense>
    </ProgramTab>
  );
}
