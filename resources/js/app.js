import './bootstrap';

import Alpine from 'alpinejs';

window.Alpine = Alpine;

if (document.readyState === 'complete') {
    Alpine.start();
} else {
    window.addEventListener('DOMContentLoaded', () => Alpine.start(), { once: true });
}
