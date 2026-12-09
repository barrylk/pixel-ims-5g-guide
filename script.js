const tabs = document.querySelectorAll('[role="tab"]');
const panels = document.querySelectorAll('[role="tabpanel"]');

tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    tabs.forEach((item) => item.setAttribute('aria-selected', 'false'));
    panels.forEach((panel) => {
      panel.hidden = true;
      panel.classList.remove('active');
    });
    tab.setAttribute('aria-selected', 'true');
    const panel = document.getElementById(tab.dataset.tab);
    panel.hidden = false;
    panel.classList.add('active');
  });

  tab.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'ArrowRight'
      ? (Number(tab === tabs[tabs.length - 1]) ? tabs[0] : tab.nextElementSibling)
      : (Number(tab === tabs[0]) ? tabs[tabs.length - 1] : tab.previousElementSibling);
    next.focus();
    next.click();
  });
});

const toast = document.querySelector('.toast');
let toastTimer;
document.querySelectorAll('[data-copy]').forEach((button) => {
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(button.dataset.copy);
      toast.textContent = 'Command copied';
    } catch {
      toast.textContent = 'Select and copy the command';
    }
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 1800);
  });
});

const pixelModel = document.getElementById('pixel-model');
if (pixelModel) {
  const bootModels = new Set(['oriole', 'raven', 'bluejay']);
  const result = document.getElementById('pixel-result');
  function updateRootTarget() {
    const selected = pixelModel.value;
    const valid = selected && Array.from(pixelModel.options).some(option => option.value === selected);
    const partition = valid ? (bootModels.has(selected) ? 'boot' : 'init_boot') : '';
    const image = partition ? partition + '.img' : '';
    const patched = partition ? 'magisk-patched-' + partition + '.img' : '';
    document.querySelectorAll('.target-image').forEach(node => node.textContent = image || 'the appropriate stock image');
    document.querySelectorAll('.magisk-name').forEach(node => node.textContent = patched || 'magisk-patched.img');
    function setCommand(codeId, buttonId, command, placeholder) {
      document.getElementById(codeId).textContent = command || placeholder;
      const button = document.getElementById(buttonId);
      button.disabled = !command;
      button.dataset.copy = command || '';
    }
    setCommand('magisk-flash-command', 'magisk-flash-copy', partition ? 'fastboot flash ' + partition + ' ' + patched : '', 'Select your Pixel model above to reveal the correct flash command.');
    setCommand('root-restore-command', 'root-restore-copy', partition ? 'fastboot flash ' + partition + ' ' + image : '', 'Select your Pixel model above to reveal its Magisk image restore command.');
    result.textContent = partition ? pixelModel.options[pixelModel.selectedIndex].text + ' — Magisk: extract and patch ' + image + '; flash the ' + partition + ' partition. Verify the exact build first.' : 'Choose your device to display its Magisk partition and exact flashing and recovery commands.';
  }
  pixelModel.addEventListener('change', updateRootTarget);
  updateRootTarget();
  ['magisk-flash-copy', 'root-restore-copy'].forEach(id => {
    const button = document.getElementById(id);
    button.addEventListener('click', async () => {
      if (button.disabled || !button.dataset.copy) return;
      try {
        await navigator.clipboard.writeText(button.dataset.copy);
        toast.textContent = 'Command copied';
      } catch {
        toast.textContent = 'Select and copy the command';
      }
      toast.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toast.classList.remove('show'), 1800);
    });
  });
}
