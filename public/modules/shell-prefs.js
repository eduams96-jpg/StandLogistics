const navHistory = [];
let navReplaying = false;

function syncBackButton() {
  const b = document.querySelector('#headerBackBtn');
  if (b) b.disabled = navHistory.length <= 1;
}

export function recordNavEntry(entry) {
  if (navReplaying || !entry) return;
  const key = entry.kind === 'fair' ? `fair:${entry.id}` : `page:${entry.page}`;
  if (navHistory.at(-1)?.key === key) return;
  navHistory.push({ ...entry, key });
  if (navHistory.length > 40) navHistory.shift();
  syncBackButton();
}

export async function goBackNav(navigateFn) {
  if (navHistory.length <= 1) return;
  navHistory.pop();
  const prev = navHistory[navHistory.length - 1];
  navReplaying = true;
  try {
    await navigateFn(prev);
  } finally {
    navReplaying = false;
    syncBackButton();
  }
}

export function toggleTheme(applyThemeFn, toastFn) {
  const dark = localStorage.getItem('slLiteTheme') !== 'dark';
  localStorage.setItem('slLiteTheme', dark ? 'dark' : 'light');
  applyThemeFn?.();
  toastFn?.(dark ? 'Modo escuro' : 'Modo claro');
}
