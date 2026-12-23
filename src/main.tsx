import { createRoot } from 'react-dom/client'
import '@fontsource/alegreya-sans/latin-400.css'
import '@fontsource/alegreya-sans/latin-700.css'
import '@fontsource/marcellus/latin-400.css'
import './ui/theme.css'
import './ui/styles.css'
import { App } from './ui/App'
createRoot(document.getElementById('root')!).render(<App />)
