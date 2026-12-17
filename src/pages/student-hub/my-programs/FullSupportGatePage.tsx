/**
 * Full Support route for a student without a Full Support enrollment: the
 * workspace shell (title, tabs, header actions) around the sales / payment
 * gate. The gate itself stays router- and store-free for its CI render test.
 */
import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowRight, Mail } from 'lucide-react';
import { useAppDispatch } from 'src/app/store';
import { useGetFullSupportPaymentQuery } from 'src/app/services/fullSupportCheckoutApi';
import { studentProgramsApi, type StudentProgram } from 'src/app/services/studentProgramsApi';
import { FULL_SUPPORT_PROGRAM_URL, FullSupportPaymentGate, ProgramsEmpty } from '../full-support/FullSupportPaymentGate';
import { salesMailto } from '../full-support/fullSupportSales';
import { FsShell } from './fsShell';
import { ProgramsTab, type FsTab } from './fsTabs';
import type { SchoolContact } from '../applicant/schoolContact';

export function FullSupportGatePage({ programs, now, counselor }: { programs: StudentProgram[]; now: number; counselor?: SchoolContact | null }) {
  const [params] = useSearchParams();
  const dispatch = useAppDispatch();
  // Shares the gate's query (same args), so this adds no request.
  const { data } = useGetFullSupportPaymentQuery(undefined, { refetchOnMountOrArgChange: true });
  const contact = salesMailto(data?.data?.accountEmail);
  const tab: FsTab = params.get('tab') === 'programs' ? 'programs' : 'overview';
  const refreshWorkspace = useCallback(() => {
    dispatch(studentProgramsApi.util.invalidateTags([{ type: 'FullSupportCurriculumProgress', id: 'program-workspace' }]));
  }, [dispatch]);
  const list = programs.length ? <ProgramsTab programs={programs} now={now} counselor={counselor} /> : undefined;

  return (
    <FsShell
      title="Full Support"
      trail={`Full Support · ${tab === 'programs' ? 'Programs' : 'Overview'}`}
      tabs={['overview', 'programs']}
      active={tab}
      actions={
        <>
          <a href={FULL_SUPPORT_PROGRAM_URL} target="_blank" rel="noreferrer noopener" className="satx-btn satx-btn--outline">
            View Full Support <ArrowRight size={16} aria-hidden />
          </a>
          <a href={contact} className="satx-btn satx-btn--primary">
            <Mail size={16} aria-hidden /> Contact sales
          </a>
        </>
      }
    >
      {tab === 'programs' ? (
        (list ?? <ProgramsEmpty browse={FULL_SUPPORT_PROGRAM_URL} />)
      ) : (
        <FullSupportPaymentGate programs={list} onEnrolled={refreshWorkspace} />
      )}
    </FsShell>
  );
}
