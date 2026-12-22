import { LoaderBlock } from 'src/components/loader';

/** Grid loading state: one loader spanning the whole card grid. */
export default function UniversityCardSkeletons() {
  return (
    <li style={{ gridColumn: '1 / -1', listStyle: 'none', width: '100%' }}>
      <LoaderBlock minHeight={360} />
    </li>
  );
}
