import './styles.css';
import { ProtocolApp } from './protocol-app';

if (!customElements.get('protocol-app')) {
  customElements.define('protocol-app', ProtocolApp);
}
