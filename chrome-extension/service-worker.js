const ALARM_NAME = 'creasepulse-auto-sync';

async function findTabs() {
  const allTabs = await chrome.tabs.query({});
  const crexTabs = allTabs.filter((t) => typeof t.url === 'string' && t.url.includes('crex.com/'));
  const targetTabs = allTabs.filter(
    (t) =>
      typeof t.url === 'string' &&
      (t.url.includes('reddit.com/r/') || t.url.includes('http://localhost:5173'))
  );
  return { crexTabs, targetTabs };
}

async function runSyncOnce(preferredCrexTabId, preferredTargetTabId) {
  const stored = await chrome.storage.local.get(['crexTabId', 'targetTabId']);
  const { crexTabs, targetTabs } = await findTabs();

  const crexTab =
    crexTabs.find((t) => t.id === (preferredCrexTabId ?? stored.crexTabId)) || crexTabs[0];
  const targetTab =
    targetTabs.find((t) => t.id === (preferredTargetTabId ?? stored.targetTabId)) || targetTabs[0];

  if (!crexTab?.id) {
    const status = 'No open crex.com tab found.';
    await chrome.storage.local.set({ lastStatus: status });
    return { ok: false, error: status };
  }
  if (!targetTab?.id) {
    const status = 'No open Reddit CreasePulse or localhost:5173 tab found.';
    await chrome.storage.local.set({ lastStatus: status });
    return { ok: false, error: status };
  }

  const results = await chrome.scripting.executeScript({
    target: { tabId: crexTab.id },
    files: ['crex-extractor.js'],
  });
  const payload = results?.[0]?.result;
  if (!payload || payload.error || !payload.patch) {
    const errMsg = payload?.error || 'Failed to extract score from CREX tab.';
    await chrome.storage.local.set({ lastStatus: errMsg });
    return { ok: false, error: errMsg };
  }

  await chrome.tabs.sendMessage(targetTab.id, {
    type: 'PUSH_PATCH',
    patch: payload.patch,
  });

  const p = payload.patch;
  const summary = `${p.runs}/${p.wickets}${p.overs ? ` (${p.overs} ov)` : ''} · ${p.status} @ ${new Date().toLocaleTimeString()}`;
  await chrome.storage.local.set({
    crexTabId: crexTab.id,
    targetTabId: targetTab.id,
    lastStatus: `Synced: ${summary}`,
    lastPatch: p,
  });
  return { ok: true, summary, patch: p };
}

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== ALARM_NAME) return;
  const { autoSyncEnabled } = await chrome.storage.local.get('autoSyncEnabled');
  if (!autoSyncEnabled) return;
  try {
    await runSyncOnce();
  } catch (err) {
    await chrome.storage.local.set({
      lastStatus: err instanceof Error ? err.message : 'Auto-sync failed',
    });
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    try {
      if (message?.type === 'GET_STATE') {
        const { crexTabs, targetTabs } = await findTabs();
        const stored = await chrome.storage.local.get([
          'autoSyncEnabled',
          'lastStatus',
          'crexTabId',
          'targetTabId',
        ]);
        sendResponse({ ok: true, crexTabs, targetTabs, ...stored });
        return;
      }

      if (message?.type === 'SYNC_NOW') {
        const res = await runSyncOnce(message.crexTabId, message.targetTabId);
        sendResponse(res);
        return;
      }

      if (message?.type === 'SET_AUTO_SYNC') {
        const enabled = Boolean(message.enabled);
        await chrome.storage.local.set({
          autoSyncEnabled: enabled,
          ...(message.crexTabId ? { crexTabId: message.crexTabId } : {}),
          ...(message.targetTabId ? { targetTabId: message.targetTabId } : {}),
        });
        if (enabled) {
          try {
            await chrome.alarms.create(ALARM_NAME, { periodInMinutes: 0.5 });
          } catch {
            await chrome.alarms.create(ALARM_NAME, { periodInMinutes: 1 });
          }
        } else {
          await chrome.alarms.clear(ALARM_NAME);
        }
        sendResponse({ ok: true, autoSyncEnabled: enabled });
        return;
      }

      sendResponse({ ok: false, error: 'Unknown message type' });
    } catch (err) {
      sendResponse({
        ok: false,
        error: err instanceof Error ? err.message : 'Extension error',
      });
    }
  })();
  return true;
});
