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
