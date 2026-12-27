import {createRoot} from 'react-dom/client';
import '@fontsource-variable/lora';
import '@fontsource-variable/golos-text';
import './global.scss';
import {App} from './App';

createRoot(document.getElementById('root')!).render(<App />);
