export const FULL_SUPPORT_SALES_EMAIL = 'support@topcoach.uz';

/** mailto link for the Full Support sales team, with the account email filled in. */
export const salesMailto = (accountEmail?: string | null, salesEmail = FULL_SUPPORT_SALES_EMAIL) =>
  `mailto:${salesEmail}?${new URLSearchParams({
    subject: 'Full Support sales',
    body: `Hello, I would like to discuss Full Support.\nMy account email: ${accountEmail || ''}`,
  })}`;
