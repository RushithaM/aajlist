export const MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl ';
/** The search box lives in App, and any screen can open it. */
export const openSearch = () => dispatchEvent(new Event('open-search'));
