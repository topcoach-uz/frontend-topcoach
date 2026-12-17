import { useMemo } from "react";
import {
  useGetMySchoolEssayReviewsQuery,
  useGetMySchoolEssaySummariesQuery,
  type SchoolEssaySummary,
} from "src/app/services/schoolEssayReviewsApi";
import { useTypedSelector } from "src/app/store";
import { schoolLabel, usesSchoolAliases } from "src/lib/schoolDisplay";

const refresh = { refetchOnMountOrArgChange: true, pollingInterval: 60_000 };

// The list and Tasks page need statuses and deadlines only. Keep essay text and
// private snapshots in the active editor, scoped to the signed-in student.
export function useSchoolReviewList() {
  const userId = useTypedSelector(state => state.auth.profile?.id);
  const query = useGetMySchoolEssaySummariesQuery(undefined, { ...refresh, skip: !userId });
  const records = query.isError ? undefined : query.currentData;
  const byEssay = useMemo(() => {
    const groups = new Map<string, SchoolEssaySummary[]>();
    for (const row of records ?? []) {
      if (row.studentUserId !== userId) continue;
      if (!groups.has(row.essayId)) groups.set(row.essayId, []);
      groups.get(row.essayId)!.push(row);
    }
    return groups;
  }, [records, userId]);
  return { byEssay, isError: query.isError, refetch: query.refetch };
}

export function useSchoolReviews(essayId: string) {
  const userId = useTypedSelector(state => state.auth.profile?.id);
  const query = useGetMySchoolEssayReviewsQuery(essayId, { ...refresh, skip: !userId || !essayId });
  const rows = query.isError ? undefined :
    query.currentData?.filter(row => row.studentUserId === userId && row.essayId === essayId);
  return {
    currentData: usesSchoolAliases(userId) ? rows?.map(row => ({
      ...row, schoolName: schoolLabel(row.schoolName), counselorName: schoolLabel(row.counselorName),
    })) : rows,
    isError: query.isError,
    refetch: query.refetch,
  };
}
