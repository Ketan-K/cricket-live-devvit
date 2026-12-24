// Bridges extension messages into the CreasePulse webview (inside *.devvit.net or localhost:5173).
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message && message.type === 'PUSH_PATCH' && message.patch) {
    window.postMessage({ type: 'CREASEPULSE_SYNC_PATCH', patch: message.patch }, '*');
    sendResponse({ ok: true });
  }
  return false;
});
