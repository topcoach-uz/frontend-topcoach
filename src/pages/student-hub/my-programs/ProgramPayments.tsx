import { useState } from 'react';
import { RtkApi } from 'src/app/services/api';
import { useCreateFullSupportCheckoutMutation } from 'src/app/services/fullSupportCheckoutApi';

type Offer = { id: string; program: string; programName: string; amountUzs: number; currency: 'UZS' };
const api = RtkApi.injectEndpoints({ endpoints: builder => ({
  programPaymentOffers: builder.query<{data: Offer[]}, void>({
    query: () => ({url: '/program-checkout/offers', method: 'GET'}), keepUnusedDataFor: 0,
  }),
}) });
export function ProgramPayments() {
  const {data, isLoading, isError, refetch} = api.useProgramPaymentOffersQuery(undefined, {pollingInterval: 10000, refetchOnFocus: true, refetchOnMountOrArgChange: true});
  const [checkout, {isLoading: paying}] = useCreateFullSupportCheckoutMutation();
  const [error, setError] = useState('');
  async function pay(offer: Offer) {
    setError('');
    try {
      const result = await checkout({offerId: offer.id}).unwrap();
      const url = new URL(result.data.url);
      if (url.origin !== 'https://my.click.uz' || url.pathname !== '/services/pay') throw new Error('Invalid checkout');
      window.location.assign(url.toString());
    } catch {
      setError('Could not open payment. Refresh payment details and try again.');
      void refetch();
    }
  }
  if (isLoading || (!isError && !data?.data.length)) return null;
  if (isError)
    return (
      <p role="alert" className="satx-card fs-notice">
        Payment details could not be loaded.
        <button type="button" className="satx-mini-btn" onClick={() => void refetch()}>Retry payments</button>
      </p>
    );
  return (
    <section className="satx-card" aria-labelledby="fs-pay-title">
      <div className="satx-card-head">
        <div>
          <h2 id="fs-pay-title">Ready for payment</h2>
          <p className="satx-muted">Your agreed prices. Program access starts after CLICK confirms payment.</p>
        </div>
      </div>
      <ul className="fs-list">
        {data!.data.map((offer) => (
          <li className="fs-row" key={offer.id}>
            <div className="fs-row__main">
              <span className="fs-row__title">{offer.programName}</span>
              <span className="fs-row__meta">{new Intl.NumberFormat('en-US').format(offer.amountUzs)} UZS · One-time payment</span>
            </div>
            <button type="button" className="satx-btn satx-btn--primary satx-btn--sm" disabled={paying} onClick={() => void pay(offer)}>
              Pay for {offer.programName}
            </button>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="fs-error">{error}</p>}
    </section>
  );
}
