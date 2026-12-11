const byId = (id) => document.getElementById(id);
const languagePicker = byId('site-language');
const model = byId('pixel-model');
const rootingModels = new Set([...model.options].map(option => option.value).filter(Boolean));
const build = byId('pixel-build');
const variant = byId('pixel-firmware-variant');
const kernel = byId('ksu-kernel-version');
const method = byId('ksu-install-method');
const target = byId('ksu-target');
const confirmed = byId('ksu-confirmed');
const translate = (en, si) => languagePicker.value === 'si' ? si : en;
const themeToggle = byId('site-theme');
const systemTheme = matchMedia('(prefers-color-scheme: dark)');
let themePreference;
try { themePreference = localStorage.getItem('pixel-ims-theme'); } catch {}

function updateTheme() {
  const theme = themePreference === 'dark' || themePreference === 'light'
    ? themePreference : (systemTheme.matches ? 'dark' : 'light');
  const dark = theme === 'dark';
  document.documentElement.dataset.theme = theme;
  themeToggle.setAttribute('aria-pressed', String(dark));
  themeToggle.setAttribute('aria-label', translate('Dark mode', 'අඳුරු තේමාව'));
  themeToggle.title = dark
    ? translate('Switch to light mode', 'Light mode එකට මාරු වෙන්න')
    : translate('Switch to dark mode', 'Dark mode එකට මාරු වෙන්න');
  byId('site-theme-color').content = dark ? '#10131d' : '#f5f6fa';
}

themeToggle.addEventListener('click', () => {
  themePreference = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('pixel-ims-theme', themePreference); } catch {}
  updateTheme();
});
systemTheme.addEventListener('change', updateTheme);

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
  updateTheme();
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
  const ready = rootingModels.has(model.value) && validBuild();
  result.textContent = model.value && !rootingModels.has(model.value)
    ? translate('Factory images are available for this model. Use the Magisk guide to confirm its image and partition.',
      'මේ model එකට Factory Images තියෙනවා. හරි image එක සහ partition එක තහවුරු කරන්න Magisk guide එක බලන්න.')
    : ready
    ? selectedModel() + ' · ' + translate('Patch', 'Patch කරන්න') + ' ' + partition + '.img · ' + translate('Save as', 'මේ නමින් save කරන්න') + ' ' + patched
    : translate('Select the Pixel model and enter its complete installed build above to reveal its Magisk commands.',
      'Magisk commands බලන්න Pixel model එක තෝරලා දැනට තියෙන සම්පූර්ණ build එක ඉහළින් දාන්න.');
  setCommand('magisk-flash-command', ready ? 'fastboot flash ' + partition + ' ' + patched : '');
  setCommand('root-restore-command', ready ? 'fastboot flash ' + partition + ' ' + partition + '.img' : '');
}

const officialDownload = /^https:\/\/(?:dl\.google\.com|googledownloads\.cn)\/dl\/android\/aosp\/([a-z0-9]+)-([a-z0-9]+\.\d{6}\.\d{3}(?:\.[a-z0-9]+)*)-factory-([a-f0-9]{8,64})\.zip$/i;
const officialBetaDownload = /^https:\/\/dl\.google\.com\/developers\/android\/[a-z0-9-]+\/images\/factory\/([a-z0-9]+)_beta-([a-z0-9]+\.\d{6}\.\d{3}(?:\.[a-z0-9]+)*)-factory-([a-f0-9]{8,64})\.zip$/i;
const betaDownloadPage = /^https:\/\/developer\.android\.com\/about\/versions\/\d+(?:\/qpr\d+)?\/download#([a-z0-9]+)$/;
const pixelDeviceName = /^Pixel (?:[6-9]|[1-9]\d+)(?:a| Pro(?: XL| Fold)?)?$/;
const betaTerms = byId('beta-terms-accept');
const buildLists = {stable: byId('stable-builds'), beta: byId('beta-builds')};
const findInstalledBuild = byId('find-installed-build');
let catalog = [];
let catalogState = 'loading';
let checkedAt = null;
let selectedFirmwareUrl = '';
let browsedBuild = null;

const channelOf = (entry) => entry.download_page ? 'beta' : 'stable';

function validEntry(entry) {
  if (!entry || typeof entry.variant !== 'string' || !entry.variant.trim()) return false;
  const beta = Boolean(entry.download_page);
  if (beta && betaDownloadPage.exec(entry.download_page)?.[1] !== entry.codename) return false;
  const file = (beta ? officialBetaDownload : officialDownload).exec(entry.url);
  return Boolean(file && file[1].toLowerCase() === entry.codename
    && file[2].toUpperCase() === entry.build && /^[a-f0-9]{64}$/i.test(entry.sha256)
    && entry.sha256.toLowerCase().startsWith(file[3].toLowerCase()));
}

function releaseDateKey(entry) {
  if (entry.release_date) return entry.release_date;
  const [, buildDate] = entry.build.split('.');
  return '20' + buildDate.slice(0, 2) + '-' + buildDate.slice(2, 4) + '-' + buildDate.slice(4, 6);
}

function compareBuilds(a, b) {
  const [, aDate, aRevision] = a.build.split('.');
  const [, bDate, bRevision] = b.build.split('.');
  return releaseDateKey(b).localeCompare(releaseDateKey(a))
    || bDate.localeCompare(aDate)
    || bRevision.localeCompare(aRevision)
    || b.build.localeCompare(a.build, 'en', {numeric: true});
}

function releaseLabel(entry) {
  const version = entry.android_version ? 'Android ' + entry.android_version : '';
  const qpr = entry.qpr ? 'QPR' + entry.qpr : '';
  const stage = channelOf(entry) === 'beta'
    ? 'Beta' + (entry.beta_version ? ' ' + entry.beta_version : '')
    : '';
  return [version, qpr, stage].filter(Boolean).join(' ') || translate('Stable', 'Stable release එක');
}

const releaseDateFormats = new Map();
function releaseDateLabel(entry) {
  const date = entry.release_date;
  if (!/^\d{4}-\d{2}(?:-\d{2})?$/.test(date || '')) {
    return translate('Date not listed', 'දිනය සඳහන් කරලා නැහැ');
  }
  const day = date.length === 10;
  const locale = translate('en', 'si');
  const key = locale + '-' + day;
  if (!releaseDateFormats.has(key)) {
    releaseDateFormats.set(key, new Intl.DateTimeFormat(locale, {
      year: 'numeric', month: 'short', ...(day ? {day: 'numeric'} : {}), timeZone: 'UTC'
    }));
  }
  return releaseDateFormats.get(key).format(new Date((day ? date : date + '-01') + 'T00:00:00Z'));
}

function renderBuildLists() {
  byId('available-builds').hidden = !model.value;
  const modelEntries = catalog.filter(entry => entry.codename === model.value).sort(compareBuilds);
  for (const [channel, list] of Object.entries(buildLists)) {
    const builds = new Map();
    for (const entry of modelEntries) {
      if (channelOf(entry) === channel && !builds.has(entry.build)) builds.set(entry.build, entry);
    }
    let placeholder;
    if (catalogState === 'loading') {
      placeholder = translate('Loading…', 'Load වෙනවා…');
    } else if (catalogState === 'unavailable') {
      placeholder = translate('Catalog unavailable', 'Catalog එක load වුණේ නැහැ');
    } else {
      placeholder = builds.size
        ? translate('Choose a build', 'Build එකක් තෝරන්න') + ' (' + builds.size + ')'
        : translate('No builds listed', 'Builds ලැයිස්තුගත කරලා නැහැ');
    }
    list.replaceChildren(new Option(placeholder, ''));
    for (const entry of builds.values()) {
      list.add(new Option([entry.build, releaseLabel(entry), releaseDateLabel(entry)].join(' · '), entry.build));
    }
    list.disabled = builds.size === 0;
    if (browsedBuild?.channel === channel) list.value = browsedBuild.build;
  }
}

function renderFirmware() {
  const status = byId('pixel-firmware-status');
  const download = byId('firmware-download');
  const link = byId('pixel-firmware-link');
  const terms = byId('factory-terms-link');
  const betaNotice = byId('beta-download-terms');
  const betaSource = byId('beta-source-link');
  const stamp = byId('catalog-checked');
  const priorUrl = variant.value;
  const lookupBuild = browsedBuild?.build || build.value.trim().toUpperCase();
  const matches = browsedBuild || validBuild()
    ? catalog.filter(entry => entry.codename === model.value && entry.build === lookupBuild
      && (!browsedBuild || channelOf(entry) === browsedBuild.channel))
    : [];
  findInstalledBuild.hidden = !browsedBuild || !build.value.trim();
  byId('firmware-options').hidden = matches.length < 2;
  download.hidden = true;
  link.hidden = true;
  link.removeAttribute('href');
  betaSource.removeAttribute('href');
  variant.replaceChildren(new Option(translate('Choose the exact variant', 'හරියටම ගැළපෙන variant එක තෝරන්න'), ''));
  for (const entry of matches) variant.add(new Option(entry.variant + ' · ' + entry.url.split('/').at(-1), entry.url));
  variant.disabled = matches.length === 0;
  const selected = matches.length === 1 ? matches[0] : matches.find(entry => entry.url === priorUrl);
  if (selected) variant.value = selected.url;
  const selectedUrl = selected?.url || '';
  if (selectedFirmwareUrl !== selectedUrl) betaTerms.checked = false;
  selectedFirmwareUrl = selectedUrl;

  stamp.hidden = !checkedAt;
  if (checkedAt) {
    const displayDate = new Intl.DateTimeFormat(translate('en', 'si'), {
      dateStyle: 'medium', timeStyle: 'short'
    }).format(checkedAt);
    stamp.textContent = translate('Google listings last checked ', 'Google ලැයිස්තු අවසන් වරට පරීක්ෂා කළේ ') + displayDate;
  }
  status.dataset.state = 'hint';
  if (!model.value) {
    status.textContent = translate('Choose your Pixel model to start.', 'මුලින් Pixel model එක තෝරන්න.');
  } else if (!lookupBuild) {
    status.textContent = translate('Choose a build above or enter the build number shown in Settings.',
      'ඉහළ ලැයිස්තුවකින් build එකක් තෝරන්න, නැත්නම් Settings වල Build number එක ඇතුළත් කරන්න.');
  } else if (!browsedBuild && !validBuild()) {
    status.textContent = translate('Check the format. A full build looks like DP21.261120.006.', 'Format එක බලන්න. සම්පූර්ණ Build number එකකට උදාහරණයක් DP21.261120.006.');
  } else if (catalogState === 'loading') {
    status.textContent = translate('Loading Google’s factory-image catalog…', 'Google Factory Image catalog එක load වෙනවා…');
  } else if (catalogState === 'unavailable') {
    status.textContent = translate('The catalog could not load. Reload the page or check Google’s official listing.',
      'Catalog එක load වුණේ නැහැ. Page එක reload කරන්න හෝ Google නිල ලැයිස්තුව බලන්න.');
  } else if (!matches.length) {
    status.dataset.state = 'notice';
    status.textContent = translate('No exact match. Compare your model and the full build in Settings, including the suffix.',
      'හරියටම ගැළපෙන image එකක් හමු වුණේ නැහැ. Settings වල model එකත් suffix එක ඇතුළුව සම්පූර්ණ Build number එකත් සසඳන්න.');
  } else if (!selected) {
    status.textContent = translate('Select the Google variant that matches your installed release and carrier or region.',
      'දැනට install කර ඇති release එකට සහ carrier හෝ region එකට ගැළපෙන Google variant එක තෝරන්න.');
  } else {
    status.dataset.state = 'match';
    const resultLabel = browsedBuild
      ? translate('Selected build', 'තෝරාගත් build එක') + ' ' + lookupBuild
      : translate('Match found', 'ගැළපෙන Image එක හමු වුණා');
    status.textContent = resultLabel + ' · ' + selectedModel() + ' · ' + selected.variant;
    byId('firmware-release-label').textContent = releaseLabel(selected);
    byId('firmware-release-date').textContent = releaseDateLabel(selected);
    byId('firmware-file').textContent = selected.url.split('/').at(-1);
    byId('firmware-hash').textContent = selected.sha256;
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

  if (model.value && !rootingModels.has(model.value)) {
    status.textContent = translate('This model is listed for firmware downloads. Confirm KernelSU Next support in Manager.',
      'මේ model එකට firmware download කරන්න පුළුවන්. KernelSU Next සහාය Manager එකෙන් තහවුරු කරන්න.');
    return;
  }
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
    if (field === model || field === build) {
      browsedBuild = null;
      variant.value = '';
      if (field === model) renderBuildLists();
      else Object.values(buildLists).forEach(list => { list.value = ''; });
    }
    resetKernelConfirmation();
    render();
  });
}
for (const [channel, list] of Object.entries(buildLists)) {
  list.addEventListener('change', () => {
    browsedBuild = list.value ? {channel, build: list.value} : null;
    variant.value = '';
    for (const other of Object.values(buildLists)) {
      if (other !== list) other.value = '';
    }
    renderFirmware();
  });
}
findInstalledBuild.addEventListener('click', () => {
  browsedBuild = null;
  variant.value = '';
  Object.values(buildLists).forEach(list => { list.value = ''; });
  renderFirmware();
  build.focus();
});
target.addEventListener('change', () => {
  confirmed.checked = false;
  renderKernelSu();
});
confirmed.addEventListener('change', renderKernelSu);
variant.addEventListener('change', renderFirmware);
betaTerms.addEventListener('change', renderFirmware);
languagePicker.addEventListener('change', () => {
  applyLanguage(languagePicker.value);
  renderBuildLists();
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
    const date = new Date(payload.checked_at);
    checkedAt = Number.isFinite(date.getTime()) ? date : null;
    const added = new Set(rootingModels);
    for (const entry of catalog) {
      if (added.has(entry.codename) || !entry.download_page || !pixelDeviceName.test(entry.device_name)) continue;
      model.add(new Option(entry.device_name + ' (' + entry.codename + ')', entry.codename));
      added.add(entry.codename);
    }
    catalogState = 'loaded';
  } catch {
    catalogState = 'unavailable';
  }
  renderBuildLists();
  renderFirmware();
}
loadFirmware();

async function loadAppRelease() {
  try {
    const response = await fetch('data/app-release.json', {cache: 'no-cache'});
    if (!response.ok) return;
    const release = await response.json();
    if (typeof release.version !== 'string' || !release.version.trim()) return;
    byId('app-version-value').textContent = release.version;
    byId('app-version').hidden = false;
    const apk = /^https:\/\/github\.com\/barrylk\/Pixel-IMS-5G\/releases\/download\/[^/?#]+\/[^/?#]+\.apk$/i;
    if (apk.test(release.apk)) byId('app-apk-download').href = release.apk;
  } catch {
    // The button still leads to the official releases page if metadata is unavailable.
  }
}
loadAppRelease();

const walkthrough = byId('walkthrough-player');
if (walkthrough) {
  const portraitVideo = matchMedia(walkthrough.querySelector('source[media]').media);
  const landscapePoster = walkthrough.poster;
  const updateWalkthroughPoster = () => {
    walkthrough.poster = portraitVideo.matches ? walkthrough.dataset.portraitPoster : landscapePoster;
  };
  updateWalkthroughPoster();
  portraitVideo.addEventListener('change', updateWalkthroughPoster);
}

function setupScrollReveals() {
  if (!('IntersectionObserver' in window) || !('animate' in Element.prototype)) return;

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const touch = matchMedia('(pointer: coarse)');
  const activeReveals = new Set();
  const revealMargin = 16;
  const observer = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      if (reducedMotion.matches || target.matches(':focus-within')) continue;

      const distance = touch.matches ? 7 : 12;
      const animation = target.animate([
        {opacity: .8, transform: `translateY(${distance}px)`},
        {opacity: 1, transform: 'translateY(0)'},
      ], {duration: touch.matches ? 300 : 420, easing: 'cubic-bezier(.22, .61, .36, 1)'});
      activeReveals.add(animation);
      animation.onfinish = animation.oncancel = () => activeReveals.delete(animation);
    }
  }, {rootMargin: `0px 0px ${revealMargin}px 0px`});

  const initialBoundary = document.documentElement.clientHeight + revealMargin;
  for (const target of document.querySelectorAll('[data-reveal]')) {
    if (target.getBoundingClientRect().top > initialBoundary) observer.observe(target);
  }

  reducedMotion.addEventListener('change', ({matches}) => {
    if (matches) activeReveals.forEach(animation => animation.cancel());
  });
}
setupScrollReveals();
