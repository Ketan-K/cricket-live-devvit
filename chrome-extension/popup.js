const crexSelect = document.getElementById('crexSelect');
const targetSelect = document.getElementById('targetSelect');
const autoSyncToggle = document.getElementById('autoSyncToggle');
const syncBtn = document.getElementById('syncBtn');
const statusBox = document.getElementById('statusBox');

function populateSelect(selectEl, tabs, selectedId, emptyLabel) {
  selectEl.innerHTML = '';
  if (!tabs || tabs.length === 0) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = emptyLabel;
    selectEl.appendChild(opt);
    return;
  }
  for (const tab of tabs) {
    const opt = document.createElement('option');
    opt.value = String(tab.id);
    opt.textContent = (tab.title || tab.url || `Tab ${tab.id}`).slice(0, 55);
    if (selectedId && tab.id === selectedId) opt.selected = true;
    selectEl.appendChild(opt);
  }
}

async function refreshState() {
  const res = await chrome.runtime.sendMessage({ type: 'GET_STATE' });
  if (!res?.ok) {
    statusBox.textContent = res?.error || 'Failed to read extension state.';
    return;
  }
  populateSelect(crexSelect, res.crexTabs, res.crexTabId, 'Open a crex.com match tab');
  populateSelect(targetSelect, res.targetTabs, res.targetTabId, 'Open Reddit CreasePulse tab');
  autoSyncToggle.checked = Boolean(res.autoSyncEnabled);
  if (res.lastStatus) statusBox.textContent = res.lastStatus;
}

syncBtn.addEventListener('click', async () => {
  syncBtn.disabled = true;
  statusBox.textContent = 'Syncing...';
  try {
    const res = await chrome.runtime.sendMessage({
      type: 'SYNC_NOW',
      crexTabId: crexSelect.value ? Number(crexSelect.value) : undefined,
      targetTabId: targetSelect.value ? Number(targetSelect.value) : undefined,
    });
    statusBox.textContent = res?.ok ? `Synced: ${res.summary}` : res?.error || 'Sync failed';
  } finally {
    syncBtn.disabled = false;
  }
});

autoSyncToggle.addEventListener('change', async () => {
  const res = await chrome.runtime.sendMessage({
    type: 'SET_AUTO_SYNC',
    enabled: autoSyncToggle.checked,
    crexTabId: crexSelect.value ? Number(crexSelect.value) : undefined,
    targetTabId: targetSelect.value ? Number(targetSelect.value) : undefined,
  });
  statusBox.textContent = res?.autoSyncEnabled
    ? 'Auto-sync enabled (1 min background alarm).'
    : 'Auto-sync paused.';
});

void refreshState();
