import { Outlet, useLocation } from 'react-router-dom';
import { useGetMentorsQuery } from 'src/app/services/mentors';
import Footer from '../components/footer';
import Header from '../components/header';
import MentorPrefetch from 'src/components/MentorPrefetch';
import UniversityPrefetch from 'src/components/UniversityPrefetch';
import styles from './main.module.scss';
import { isApplicantWorkspacePath, isIeltsWorkspacePath } from 'src/lib/applicantWorkspace';
import { isCoursePlayerPath } from 'src/lib/router/isCoursePlayerPath';
// Initialize global dayjs configuration
import 'src/lib/dayjs';

function Main() {
  const { pathname } = useLocation();
  const isCoursePlayer = isCoursePlayerPath(pathname);
  // NOTE: the signed-in profile (getMe) is fetched ONCE at the app root
  // (RouterProvider) behind a single bootstrap loader, so this layout no
  // longer fetches it — that previously caused a second stacked spinner.

  // Prefetch mentor data for instant loading on mentors page
  useGetMentorsQuery(undefined, {
    skip: isCoursePlayer,
    refetchOnMountOrArgChange: false,
    refetchOnFocus: false,
    refetchOnReconnect: false,
  });

  // IELTS practice screens draw their own chrome; the IELTS dashboard is a
  // normal workspace page.
  if (pathname.startsWith('/student-hub/ielts-prep') && !isIeltsWorkspacePath(pathname)) return <Outlet />;
  if (/^\/onboarding\/?$/.test(pathname)) return <Outlet />;
  // The mentor and counselor consoles are working apps, not marketing pages — no site footer.
  const isMentorConsole = pathname === '/mentor' || pathname.startsWith('/mentor/');
  const isCounselorConsole =
    pathname === '/counselor-console' || pathname.startsWith('/counselor-console/');
  // The course player fills the window under the header; a footer below it
  // only added a page scrollbar.
  return (
    <div className={isCoursePlayer ? `${styles.main} ${styles.coursePlayer}` : styles.main}>
      <Header />
      <MentorPrefetch />
      <UniversityPrefetch />
      <Outlet />
      {!isApplicantWorkspacePath(pathname) && !isMentorConsole && !isCounselorConsole && !isCoursePlayer && <Footer />}
    </div>
  );
}

export default Main;
