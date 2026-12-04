import { RtkApi } from "./api";

export interface SchoolPairingCode {
  id: string;
  code: string;
  branchId: string;
  durationDays: number;
  disabledAt: string | null;
  createdAt: string;
  redemptionCount: number;
}

export interface SchoolPairingPreview {
  schoolName: string;
  branchName: string;
  durationDays: number;
}

export function pairingError(error: unknown, fallback: string): string {
  const result = error as {
    data?: { message?: string | string[] };
    status?: number;
  };
  const text = result?.data?.message;
  return Array.isArray(text)
    ? text.join(" ")
    : typeof text === "string"
      ? text
      : fallback;
}

export const schoolPairingApi = RtkApi.injectEndpoints({
  endpoints: (builder) => ({
    getSchoolPairingCodes: builder.query<SchoolPairingCode[], string>({
      query: (orgId) => `/org/${encodeURIComponent(orgId)}/pairing-codes`,
      providesTags: (_data, _error, orgId) => [
        { type: "SchoolPairingCodes", id: orgId },
      ],
    }),
    createSchoolPairingCode: builder.mutation<
      SchoolPairingCode,
      { orgId: string; durationDays: number; branchId?: string }
    >({
      query: ({ orgId, ...body }) => ({
        url: `/org/${encodeURIComponent(orgId)}/pairing-codes`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_data, _error, { orgId }) => [
        { type: "SchoolPairingCodes", id: orgId },
        "CounselorAudit",
      ],
    }),
    disableSchoolPairingCode: builder.mutation<
      { id: string; disabledAt: string },
      { orgId: string; id: string }
    >({
      query: ({ orgId, id }) => ({
        url: `/org/${encodeURIComponent(orgId)}/pairing-codes/${encodeURIComponent(id)}/disable`,
        method: "POST",
      }),
      invalidatesTags: (_data, _error, { orgId }) => [
        { type: "SchoolPairingCodes", id: orgId },
        "CounselorAudit",
      ],
    }),
    previewSchoolPairingCode: builder.mutation<SchoolPairingPreview, string>({
      query: (code) => ({
        url: "/org/pairing-codes/preview",
        method: "POST",
        body: { code },
      }),
    }),
    redeemSchoolPairingCode: builder.mutation<
      { organizationId: string; expiresAt: string },
      string
    >({
      query: (code) => ({
        url: "/org/pairing-codes/redeem",
        method: "POST",
        body: { code },
      }),
      invalidatesTags: (data) =>
        data
          ? [
              "StudentOrgMembership",
              "CounselorOrgContext",
              "CounselorBranches",
              "CounselorDashboard",
              "CounselorStudents",
              "GetMe",
            ]
          : [],
    }),
  }),
});

export const {
  useGetSchoolPairingCodesQuery,
  useCreateSchoolPairingCodeMutation,
  useDisableSchoolPairingCodeMutation,
  usePreviewSchoolPairingCodeMutation,
  useRedeemSchoolPairingCodeMutation,
} = schoolPairingApi;
