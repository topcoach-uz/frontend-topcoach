import { createRoot } from 'react-dom/client';
import { RecommendationLetter } from './RecommendationLetter';
import './styles.css';
import { takeToken } from './token';

let token = takeToken();
const root = createRoot(document.getElementById('root')!);
const render = () => root.render(<RecommendationLetter key={token} token={token} />);

// Pasting another emailed link into this tab changes only the fragment.
window.addEventListener('hashchange', () => {
  const next = takeToken();
  if (!next || next === token) return;
  token = next;
  render();
});

render();
