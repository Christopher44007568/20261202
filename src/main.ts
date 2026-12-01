import './styles.css';
import './components/chain-app';

const root = document.querySelector<HTMLDivElement>('#app');

if (!root) {
  throw new Error('Application root not found');
}

root.innerHTML = '<chain-app></chain-app>';
