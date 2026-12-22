import React from 'react';
import { LoadingMark } from 'src/components/loader';
import './loading.scss';

export interface SpinnerProps {
  size?: 'small' | 'default' | 'large';
  tip?: string;
  className?: string;
  style?: React.CSSProperties;
}

const PX = { small: 20, default: 32, large: 56 } as const;

/** Thin wrapper over the app's single loader mark (src/components/loader). */
const Spinner: React.FC<SpinnerProps> = ({ size = 'default', tip, className = '', style }) => (
  <div className={`unified-spinner ${className}`} style={style} aria-busy="true">
    <LoadingMark size={PX[size]} label={tip ?? 'Loading…'} />
    {tip ? <span className="unified-spinner-tip">{tip}</span> : null}
  </div>
);

export default Spinner;
