import { GemLinkElement } from '@mantou/gem/elements/link';

// Gem 2.3 focuses the host, so its inner anchor doesn't receive Enter.
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.defaultPrevented || !(event.target instanceof GemLinkElement)) return;
  event.preventDefault();
  event.target.click();
});
