import { Navigate, type RouteObject } from 'react-router-dom';
import CounselorConsoleGate from '../../src/pages/counselor-console/CounselorConsoleGate';
import CounselorConsoleLayout from '../../src/pages/counselor-console/CounselorConsoleLayout';
import StudentProfilePage from '../../src/pages/counselor-console/pages/StudentProfilePage';

const student = new URLSearchParams(window.location.search).get('student') ?? '';

export const start = `/counselor-console/students/${encodeURIComponent(student)}?tab=essays`;

// The same nesting as src/lib/router: gate, console sidebar, student profile.
export const route: RouteObject = {
  path: '/counselor-console',
  element: <CounselorConsoleGate />,
  children: [{
    element: <CounselorConsoleLayout />,
    children: [
      { path: 'students/:userId', element: <StudentProfilePage /> },
      { path: '*', element: <Navigate to={start} replace /> },
    ],
  }],
};
