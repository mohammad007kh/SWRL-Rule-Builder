// Shared test setup.

/**
 * Run in the page: forget everything the app saved, but remember "train with the sample", so the welcome
 * window does not cover the page in tests that are not about it.
 */
export function freshStart(): void {
  localStorage.clear();
  localStorage.setItem('swrl-rule-builder:ui', JSON.stringify({ 'welcome-sample': true }));
}
