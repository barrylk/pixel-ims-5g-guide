const byId = (id) => document.getElementById(id);
const languagePicker = byId('site-language');
const model = byId('pixel-model');
const build = byId('pixel-build');
const variant = byId('pixel-firmware-variant');
const kernel = byId('ksu-kernel-version');
const method = byId('ksu-install-method');
const target = byId('ksu-target');
const confirmed = byId('ksu-confirmed');
const translate = (en, si) => languagePicker.value === 'si' ? si : en;
const selectedModel = () => model.value ? model.selectedOptions[0].textContent : '';
const validBuild = () => /^[a-z0-9]+\.\d{6}\.\d{3}(?:\.[a-z0-9]+)*$/i.test(build.value.trim());
const hasSeparateRamdisk = (codename) => !['oriole', 'raven', 'bluejay'].includes(codename);
const magiskPartition = (codename) => hasSeparateRamdisk(codename) ? 'init_boot' : 'boot';

const localized = [...document.querySelectorAll('[data-si], [data-si-aria-label], [data-si-alt]')].map(element => ({
  element,
  text: element.textContent,
  ariaLabel: element.getAttribute('aria-label'),
  alt: element.getAttribute('alt')
}));

function applyLanguage(lang) {
  languagePicker.value = lang === 'si' ? 'si' : 'en';
  document.documentElement.lang = languagePicker.value;
  document.title = translate('Pixel IMS 5G — Root, configure, connect', 'Pixel IMS 5G — Root කිරීම සහ 5G සම්බන්ධතාවය');
  for (const {element, text, ariaLabel, alt} of localized) {
    if (element.dataset.si) element.textContent = translate(text, element.dataset.si);
    if (element.dataset.siAriaLabel) element.setAttribute('aria-label', translate(ariaLabel, element.dataset.siAriaLabel));
    if (element.dataset.siAlt) element.setAttribute('alt', translate(alt, element.dataset.siAlt));
  }
  try { localStorage.setItem('pixel-ims-language', languagePicker.value); } catch {}
}

const tabs = [...document.querySelectorAll('[role="tab"]')];
function activateTab(tab) {
  for (const option of tabs) {
    const active = option === tab;
    option.setAttribute('aria-selected', String(active));
    option.tabIndex = active ? 0 : -1;
    const panel = byId(option.getAttribute('aria-controls'));
    panel.hidden = !active;
    panel.classList.toggle('active', active);
  }
}
tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => activateTab(tab));
  tab.addEventListener('keydown', (event) => {
    const targetIndex = {ArrowLeft: (index + tabs.length - 1) % tabs.length,
      ArrowRight: (index + 1) % tabs.length, Home: 0, End: tabs.length - 1}[event.key];
    if (targetIndex === undefined) return;
    event.preventDefault();
    activateTab(tabs[targetIndex]);
    tabs[targetIndex].focus();
  });
});

const toast = document.querySelector('.toast');
let toastTimer;
document.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-copy], button[data-copy-target]');
  if (!button) return;
  const command = button.dataset.copy || byId(button.dataset.copyTarget)?.textContent;
  if (!command) return;
  try {
    await navigator.clipboard.writeText(command);
    toast.textContent = translate('Command copied', 'Command එක copy කළා');
  } catch {
    toast.textContent = translate('Select and copy the command manually', 'Command එක select කර copy කරන්න');
  }
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 1800);
});

function setCommand(id, command) {
  byId(id).textContent = command;
  byId(id + '-row').hidden = !command;
}

function renderMagisk() {
  const result = byId('pixel-result');
  const partition = magiskPartition(model.value);
  const patched = 'magisk-patched-' + partition + '.img';
  const ready = model.value && validBuild();
  result.textContent = ready
    ? selectedModel() + ' · ' + translate('Patch', 'Patch කරන්න') + ' ' + partition + '.img · ' + translate('Save as', 'මේ නමින් save කරන්න') + ' ' + patched
    : translate('Select the Pixel model and enter its complete installed build above to reveal its Magisk commands.',
      'Magisk commands බලන්න Pixel model එක තෝරලා දැනට තියෙන සම්පූර්ණ build එක ඉහළින් දාන්න.');
  setCommand('magisk-flash-command', ready ? 'fastboot flash ' + partition + ' ' + patched : '');
  setCommand('root-restore-command', ready ? 'fastboot flash ' + partition + ' ' + partition + '.img' : '');
}

const officialDownload = /^https:\/\/(?:dl\.google\.com|googledownloads\.cn)\/dl\/android\/aosp\/([a-z0-9]+)-([a-z0-9]+\.\d{6}\.\d{3}(?:\.[a-z0-9]+)*)-factory-([a-f0-9]{8,64})\.zip$/i;
const officialBetaDownload = /^https:\/\/dl\.google\.com\/developers\/android\/[a-z0-9-]+\/images\/factory\/([a-z0-9]+)_beta-([a-z0-9]+\.\d{6}\.\d{3}(?:\.[a-z0-9]+)*)-factory-([a-f0-9]{8,64})\.zip$/i;
const betaDownloadPage = /^https:\/\/developer\.android\.com\/about\/versions\/(?:18|17(?:\/qpr[13])?)\/download#([a-z0-9]+)$/;
const betaTerms = byId('beta-terms-accept');
let catalog = [];
let catalogState = 'loading';
let selectedFirmwareUrl = '';

function validEntry(entry) {
  if (!entry || typeof entry.variant !== 'string' || !entry.variant.trim()) return false;
  const beta = Boolean(entry.download_page);
  if (beta && betaDownloadPage.exec(entry.download_page)?.[1] !== entry.codename) return false;
  const file = (beta ? officialBetaDownload : officialDownload).exec(entry.url);
  return Boolean(file && file[1].toLowerCase() === entry.codename
    && file[2].toUpperCase() === entry.build && /^[a-f0-9]{64}$/i.test(entry.sha256)
    && entry.sha256.toLowerCase().startsWith(file[3].toLowerCase()));
}

function exactBuilds() {
  return catalog.filter(entry => entry.codename === model.value && entry.build === build.value.trim().toUpperCase());
}

function renderFirmware() {
  const status = byId('pixel-firmware-status');
  const download = byId('firmware-download');
  const link = byId('pixel-firmware-link');
  const terms = byId('factory-terms-link');
  const betaNotice = byId('beta-download-terms');
  const betaSource = byId('beta-source-link');
  const priorUrl = variant.value;
  const matches = validBuild() ? exactBuilds() : [];
  download.hidden = true;
  link.hidden = true;
  link.removeAttribute('href');
  betaSource.removeAttribute('href');
  variant.replaceChildren(new Option(translate('Choose the exact variant', 'හරියටම ගැළපෙන variant එක තෝරන්න'), ''));
  for (const entry of matches) variant.add(new Option(entry.variant + ' · ' + entry.url.split('/').at(-1), entry.url));
  variant.disabled = matches.length === 0;
  const selected = matches.find(entry => entry.url === priorUrl);
  if (selected) variant.value = selected.url;
  const selectedUrl = selected?.url || '';
  if (selectedFirmwareUrl !== selectedUrl) betaTerms.checked = false;
  selectedFirmwareUrl = selectedUrl;

  if (!model.value || !validBuild()) {
    status.textContent = translate('Select the model and enter the full build, including any suffix.',
      'Model එක තෝරා suffix එකත් එක්ක සම්පූර්ණ build එක දාන්න.');
  } else if (catalogState === 'loading') {
    status.textContent = translate('Loading Google’s factory-image catalog…', 'Google Factory Image catalog එක load වෙනවා…');
  } else if (catalogState === 'unavailable') {
    status.textContent = translate('The catalog could not load. Reload the page or check Google’s official listing.',
      'Catalog එක load වුණේ නැහැ. Page එක reload කරන්න හෝ Google නිල ලැයිස්තුව බලන්න.');
  } else if (!matches.length) {
    status.textContent = translate('Google’s catalog has no exact match. Check the model, build suffix, and release channel.',
      'Google catalog එකේ හරියටම ගැළපෙන image එකක් නැහැ. Model එක, build suffix එක සහ release channel එක පරීක්ෂා කරන්න.');
  } else if (!selected) {
    status.textContent = translate('Select the Google variant that matches your installed release and carrier or region.',
      'දැනට install කර ඇති release එකට සහ carrier හෝ region එකට ගැළපෙන Google variant එක තෝරන්න.');
  } else {
    status.textContent = selectedModel() + ' · ' + selected.variant;
    byId('firmware-checksum').textContent = translate('Google’s published SHA-256: ', 'Google දක්වා ඇති SHA-256: ') + selected.sha256;
    const beta = Boolean(selected.download_page);
    terms.hidden = beta;
    betaNotice.hidden = !beta;
    if (beta) betaSource.href = selected.download_page;
    if (!beta || betaTerms.checked) {
      link.href = selected.url;
      link.textContent = translate('Download Google factory ZIP', 'Google Factory ZIP එක ගන්න');
      link.hidden = false;
    }
    download.hidden = false;
  }
}

const lkmKmis = new Set([
  'android12-5.10', 'android13-5.10', 'android13-5.15', 'android14-5.15',
  'android14-6.1', 'android15-6.6', 'android16-6.12', 'android17-6.18'
]);

function kernelKmi() {
  const version = /^(\d+\.\d+)\.\d+.*?\b(android\d+)\b/i.exec(kernel.value.trim());
  return version ? version[2].toLowerCase() + '-' + version[1] : '';
}

function renderKernelSu() {
  const status = byId('ksu-audit-result');
  const confirmation = byId('ksu-confirmation');
  const commands = byId('ksu-lkm-commands');
  const kmi = kernelKmi();
  confirmation.hidden = true;
  commands.hidden = true;
  setCommand('ksu-flash-command', '');
  setCommand('ksu-restore-command', '');

  if (!model.value || !validBuild() || !kmi || !method.value) {
    status.textContent = translate('Select a model, enter your complete installed Android build and uname -r output, and choose the installation method.',
      'Model එක තෝරා සම්පූර්ණ Android build එක සහ uname -r output එක දාන්න. ඊට පස්සේ install කරන ක්‍රමය තෝරන්න.');
    return;
  }

  const device = selectedModel() + ' · ' + build.value.trim().toUpperCase() + ' · ' + kmi + ' — ';
  if (method.value !== 'lkm') {
    status.textContent = device + translate('Match a release to these details. Use the GKI and custom-kernel checks below to confirm its installer, partitions and recovery steps.',
      'මේ තොරතුරුවලට ගැළපෙන release එකක් හොයන්න. Installer, partitions සහ recovery steps තහවුරු කරන්න පහළ GKI සහ Custom Kernel උපදෙස් බලන්න.');
    return;
  }

  if (!lkmKmis.has(kmi)) {
    status.textContent = device + translate('v3.4.2 does not list an ARM64 LKM for this KMI. Use a release that explicitly supports this KMI.',
      'මේ KMI එක සඳහා v3.4.2 වල ARM64 LKM එකක් දක්වා නැහැ. මේ KMI එකට පැහැදිලිව සහාය දෙන release එකක් භාවිත කරන්න.');
    return;
  }

  // v3.4.2 selects init_boot for LKM when it exists, except on android12 KMI.
  const stockPartition = hasSeparateRamdisk(model.value) && !kmi.startsWith('android12-') ? 'init_boot' : 'boot';
  target.querySelectorAll('option[value="boot"], option[value="init_boot"]').forEach(option => {
    option.disabled = option.value !== stockPartition;
  });
  status.textContent = device + translate(
    'v3.4.2 lists an ARM64 LKM for this KMI. Confirm LKM support in Manager, then use Install → Select a file to patch the matching stock ',
    'මේ KMI එකට v3.4.2 ARM64 LKM එකක් තියෙනවා. Manager වලින් LKM support එක තහවුරු කර Install → Select a file වලින් ගැළපෙන stock '
  ) + stockPartition + '.img' + translate('. Continue only if Manager successfully patches that image for this phone.',
    ' එක patch කරන්න. මේ phone එකේ ඒ image එක Manager එකෙන් සාර්ථකව patch වුණොත් ඉදිරියට යන්න.');
  confirmation.hidden = false;

  if (target.value !== stockPartition || !confirmed.checked) return;
  commands.hidden = false;
  setCommand('ksu-flash-command', 'fastboot flash ' + stockPartition + ' ksun-patched-' + stockPartition + '.img');
  setCommand('ksu-restore-command', 'fastboot flash ' + stockPartition + ' ' + stockPartition + '.img');
}

function resetKernelConfirmation() {
  target.value = '';
  confirmed.checked = false;
}

const matrixRows = [...model.options].filter(option => option.value).map(option => {
  const row = byId('kernelsu-matrix-body').insertRow();
  row.insertCell().textContent = option.textContent;
  row.insertCell().textContent = magiskPartition(option.value) + '.img';
  return {codename: option.value, row, status: row.insertCell()};
});

function renderCompatibilityMatrix() {
  for (const {codename, row, status} of matrixRows) {
    row.classList.toggle('selected-device', codename === model.value);
    status.textContent = codename === model.value && validBuild() && method.value && kernelKmi()
      ? byId('ksu-audit-result').textContent
      : translate('Check the build, kernel and Manager support', 'Build එක, kernel එක සහ Manager support එක පරීක්ෂා කරන්න');
  }
}

function render() {
  renderMagisk();
  renderFirmware();
  renderKernelSu();
  renderCompatibilityMatrix();
}
for (const field of [model, build, kernel, method]) {
  field.addEventListener(field instanceof HTMLInputElement ? 'input' : 'change', () => {
    if (field === model || field === build) variant.value = '';
    resetKernelConfirmation();
    render();
  });
}
target.addEventListener('change', () => {
  confirmed.checked = false;
  renderKernelSu();
});
confirmed.addEventListener('change', renderKernelSu);
variant.addEventListener('change', renderFirmware);
betaTerms.addEventListener('change', renderFirmware);
languagePicker.addEventListener('change', () => {
  applyLanguage(languagePicker.value);
  render();
});
let saved = 'en';
try { saved = localStorage.getItem('pixel-ims-language'); } catch {}
applyLanguage(saved);
render();

async function loadFirmware() {
  try {
    const response = await fetch('data/firmware.json', {cache: 'no-cache'});
    if (!response.ok) throw new Error('Catalog request failed');
    const payload = await response.json();
    if (!Array.isArray(payload.entries) || !payload.entries.every(validEntry)) {
      throw new Error('Invalid catalog entries');
    }
    catalog = payload.entries;
    catalogState = 'loaded';
  } catch {
    catalogState = 'unavailable';
  }
  renderFirmware();
}
loadFirmware();
