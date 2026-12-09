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


/* Bilingual UI: preserve code, filenames, model names and command syntax. */
const languagePicker = document.getElementById('site-language');
if (languagePicker) {
  const translations = {
    'Skip to guide':'Guide එකට යන්න','The app':'App එක','Root':'Root කිරීම','Integrity':'Integrity','5G guide':'5G මාර්ගෝපදේශය',
    'View GitHub':'GitHub බලන්න','Download latest APK':'අලුත්ම APK එක Download කරන්න','Start the guide':'Guide එක පටන් ගන්න',
    'Rooting guide':'Root කරන විදිහ','Slow down before you flash.':'Flash කරන්න කලින් හොඳට පරීක්ෂා කරන්න.',
    'Install official platform tools':'Platform-Tools install කරන්න','Unlock the bootloader':'Bootloader unlock කරන්න',
    'Select your Pixel before downloading the rooting image':'Root image එක download කරන්න කලින් Pixel model එක තෝරන්න',
    'Your Pixel model':'ඔයාගේ Pixel model එක','Choose your Pixel model…':'ඔයාගේ Pixel model එක තෝරන්න…',
    'View Tensor Pixel image compatibility table':'Tensor Pixel image compatibility වගුව බලන්න',
    'Device family':'Device කාණ්ඩය','Examples / codenames':'උදාහරණ / codenames','Magisk image':'Magisk image',
    'Official download':'Official download','Copy':'Copy කරන්න','Command copied':'Command එක copy කළා',
    'Recover if the phone hangs at boot':'Phone එක boot නොවුණොත් restore කරන විදිහ',
    'Pixel 7, 8, 9 and 10 series — KernelSU Next installation':'Pixel 7, 8, 9 සහ 10 — KernelSU Next install කිරීම',
    'Play Integrity':'Play Integrity','Check the official result':'Official result එක බලන්න',
    'Troubleshooting':'ගැටලු විසඳීම','Root + Shizuku':'Root + Shizuku',
    'Read the verdict before trying to change it.':'වෙනස් කරන්න කලින් Integrity result එක බලන්න.',
    'Make your Pixel’s':'ඔයාගේ Pixel එකේ','Root carefully.':'පරිස්සමෙන් Root කරන්න.',
    'Preparation':'සූදානම් වීම','Magisk':'Magisk','KernelSU Next':'KernelSU Next'
  };
  const translatedNodes = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    if (node.parentElement?.closest('code,pre,script,style,option[value]:not([value=""]),[data-copy], [data-si-guide]')) continue;
    const original = node.nodeValue;
    const trimmed = original.trim();
    if (translations[trimmed]) translatedNodes.push({node, original, translated: original.replace(trimmed, translations[trimmed])});
  }
  function applyLanguage(lang) {
    document.documentElement.lang = lang;
    translatedNodes.forEach(({node,original,translated}) => {node.nodeValue = lang === 'si' ? translated : original;});
    const siGuide = document.querySelector('[data-si-guide]');
    if (siGuide) siGuide.open = lang === 'si';
    languagePicker.value = lang;
    try { localStorage.setItem('pixel-ims-language',lang); } catch {}
  }
  languagePicker.addEventListener('change', () => applyLanguage(languagePicker.value));
  let saved = 'en';
  try { saved = localStorage.getItem('pixel-ims-language') || 'en'; } catch {}
  applyLanguage(saved === 'si' ? 'si' : 'en');
}


/* Build-aware image preparation. No unverified firmware URLs are synthesized. */
const pixelBuildInput = document.getElementById('pixel-build');
const pixelBuildOutput = document.getElementById('pixel-build-result');
if (pixelBuildInput && pixelBuildOutput && pixelModel) {
  const magiskBootModels = new Set(['oriole','raven','bluejay']);
  const officialImagesUrl = 'https://developers.google.com/android/images';
  const renderBuild = () => {
    const codename = pixelModel.value;
    const raw = pixelBuildInput.value.trim();
    const si = document.getElementById('site-language')?.value === 'si';
    pixelBuildOutput.replaceChildren();
    const line = (message) => { const p = document.createElement('p'); p.textContent = message; pixelBuildOutput.append(p); };
    if (!codename) { line(si ? 'මුලින් Pixel model එක තෝරන්න.' : 'Choose your Pixel model first.'); return; }
    const model = pixelModel.options[pixelModel.selectedIndex].text;
    const partition = magiskBootModels.has(codename) ? 'boot' : 'init_boot';
    const imageName = partition + '.img';
    if (!raw) {
      line(si ? 'Installed build number එක සම්පූර්ණයෙන් දාන්න. එතකොට අවශ්‍ය Magisk image එක සහ download instructions පෙන්වනවා.' : 'Enter the full installed build number to see the required Magisk image and firmware matching instructions.');
      return;
    }
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{4,79}$/.test(raw)) {
      line(si ? 'Build number එක වැරදි format එකක තියෙනවා. Settings වලින් සම්පූර්ණ build එක copy කරන්න.' : 'That build number format looks invalid. Copy the complete value from Android Settings.');
      return;
    }
    line((si ? 'Device: ' : 'Selected device: ') + model + ' | ' + (si ? 'Build: ' : 'Installed build: ') + raw);
    line((si ? 'Magisk සඳහා අවශ්‍ය stock image: ' : 'Stock image to extract for Magisk: ') + imageName + '.');
    line(si ? 'වැදගත්: මේ build එක Google server එකෙන් verify කරලා නැහැ. Factory Images page එකේ මේ model එකට සහ build එකට හරියටම ගැළපෙන entry එක තෝරන්න. ඒක නැත්නම් flash කරන්න එපා.' : 'Not yet verified against the Google firmware catalog. On the official Factory Images page, locate the exact model, complete build, and matching carrier/release variant. If no exact match exists, do not flash.');
    const a = document.createElement('a');
    a.href = officialImagesUrl; a.target = '_blank'; a.rel = 'noopener noreferrer';
    a.textContent = si ? 'Google official Factory Images බලන්න' : 'Open Google official Factory Images';
    pixelBuildOutput.append(a);
    line(si ? 'Download කරපු factory ZIP එක extract කරලා ඇතුළේ image ZIP එකෙන් ' + imageName + ' ගන්න. KernelSU Next සඳහා partition එක වෙනම verify කරන්න.' : 'Extract the factory ZIP and inner image ZIP to obtain ' + imageName + '. KernelSU Next requires a separately verified installation target.');
  };
  pixelBuildInput.addEventListener('input', renderBuild);
  pixelModel.addEventListener('change', renderBuild);
  document.getElementById('site-language')?.addEventListener('change', renderBuild);
  renderBuild();
}


/* Verified-firmware catalog. Do not populate without independently confirmed
 * Google factory-image URL, complete build, codename, carrier variant and SHA-256.
 * The catalog is empty because current Google listings are not available for verification. */
const VERIFIED_FIRMWARE = [];
let firmwareCatalogState = 'loading';
fetch('data/firmware.json', {cache: 'no-store'})
  .then(response => {
    if (!response.ok) throw new Error('Firmware catalog has not been published yet');
    return response.json();
  })
  .then(payload => {
    if (!Array.isArray(payload.entries)) throw new Error('Invalid catalog structure');
    VERIFIED_FIRMWARE.splice(0, VERIFIED_FIRMWARE.length, ...payload.entries);
    firmwareCatalogState = 'loaded';
    document.dispatchEvent(new Event('pixel-firmware-catalog-updated'));
  })
  .catch(() => {
    firmwareCatalogState = 'unavailable';
    document.dispatchEvent(new Event('pixel-firmware-catalog-updated'));
  });
const firmwareStatus = document.getElementById('pixel-firmware-status');
const firmwareLink = document.getElementById('pixel-firmware-link');
const firmwareVariant = document.getElementById('pixel-firmware-variant');
if (firmwareStatus && firmwareLink && firmwareVariant && pixelModel && pixelBuildInput) {
  const updateVerifiedFirmware = () => {
    const codename = pixelModel.value;
    const build = pixelBuildInput.value.trim();
    const si = document.getElementById('site-language')?.value === 'si';
    const previouslySelected = firmwareVariant.value;
    firmwareLink.hidden = true;
    firmwareLink.removeAttribute('href');
    firmwareVariant.replaceChildren(new Option(si ? 'Verified variant තෝරන්න' : 'Choose a verified variant', ''));
    const candidates = VERIFIED_FIRMWARE.filter(entry =>
      entry.codename === codename &&
      entry.build.toLowerCase() === build.toLowerCase() &&
      typeof entry.variant === 'string' && entry.variant.length > 0 &&
      /^https:\/\/dl\.google\.com\/dl\/android\/aosp\//.test(entry.url) &&
      /^[a-f0-9]{64}$/i.test(entry.sha256)
    );
    for (const entry of candidates) {
      if (!Array.from(firmwareVariant.options).some(o => o.value === entry.variant)) {
        firmwareVariant.add(new Option(entry.variant, entry.variant));
      }
    }
    firmwareVariant.disabled = candidates.length === 0;
    if (Array.from(firmwareVariant.options).some(o => o.value === previouslySelected)) {
      firmwareVariant.value = previouslySelected;
    }
    if (!codename || !build) {
      firmwareStatus.textContent = si ? 'මුලින් Pixel model එක සහ සම්පූර්ණ build number එක දාන්න.' : 'Select a Pixel model and enter its complete installed build number.';
      return;
    }
    if (!candidates.length) {
      firmwareStatus.textContent = firmwareCatalogState === 'loading'
        ? (si ? 'Google firmware catalog එක load වෙනවා…' : 'Loading the official Google firmware index…')
        : firmwareCatalogState === 'unavailable'
        ? (si ? 'Firmware catalog එක තවම publish වෙලා නැහැ. GitHub Actions run වුණාට පස්සේ download links පෙන්වයි.' : 'Firmware catalog not published yet. Downloads appear after the GitHub Actions sync succeeds.')
        : (si ? 'මේ model/build එකට verified Google download එකක් නැහැ.' : 'No verified Google firmware download currently listed for this model/build.');
      return;
    }
    const selected = candidates.filter(e => e.variant === firmwareVariant.value);
    if (selected.length !== 1) {
      firmwareStatus.textContent = si ? 'ඔයාගේ carrier/region එකට ගැළපෙන verified firmware variant එක තෝරන්න.' : 'Choose the exact verified carrier/region variant. Do not select an uncertain variant.';
      return;
    }
    const entry = selected[0];
    firmwareStatus.textContent = 'Google factory image: ' + entry.codename + ' / ' + entry.build + ' / ' + entry.variant + ' | Published SHA-256: ' + entry.sha256 + '. Verify downloaded file hash before flashing.';
    firmwareLink.href = entry.url;
    firmwareLink.hidden = false;
    firmwareLink.textContent = si ? 'Google firmware එක download කරන්න' : 'Download verified Google factory image';
  };
  pixelModel.addEventListener('change', updateVerifiedFirmware);
  pixelBuildInput.addEventListener('input', updateVerifiedFirmware);
  firmwareVariant.addEventListener('change', updateVerifiedFirmware);
  document.addEventListener('pixel-firmware-catalog-updated', updateVerifiedFirmware);
  document.getElementById('site-language')?.addEventListener('change', updateVerifiedFirmware);
  updateVerifiedFirmware();
}

/* Model coverage is verified from the UI; KernelSU compatibility is NOT verified.
 * Never infer a KernelSU patch target from Magisk's boot/init_boot field. */
const ksuMatrixBody = document.getElementById('kernelsu-matrix-body');
const ksuKernelInput = document.getElementById('ksu-kernel-version');
const ksuInstallMethod = document.getElementById('ksu-install-method');
const ksuAuditResult = document.getElementById('ksu-audit-result');
const ksuBootModels = new Set(['oriole','raven','bluejay']);
if (ksuMatrixBody && pixelModel) {
  const languages = () => document.getElementById('site-language')?.value === 'si';
  const renderKsuMatrix = () => {
    const si = languages();
    const selected = pixelModel.value;
    ksuMatrixBody.replaceChildren();
    for (const option of Array.from(pixelModel.options).filter(o => o.value)) {
      const tr = document.createElement('tr');
      if (option.value === selected) tr.style.background = 'rgba(92,174,141,.16)';
      const status = si
        ? 'තවම verify කරලා නැහැ — Android build, kernel සහ KernelSU Next installer release එක ගැළපෙන්න ඕනේ.'
        : 'Not yet verified — requires matching Android build, kernel and KernelSU Next installer release.';
      const fields = [
        option.text.split(' (')[0],
        option.value,
        ksuBootModels.has(option.value) ? 'boot.img' : 'init_boot.img',
        status
      ];
      for (const field of fields) {
        const td = document.createElement('td');
        td.textContent = field;
        tr.append(td);
      }
      ksuMatrixBody.append(tr);
    }
    if (!ksuAuditResult) return;
    const build = document.getElementById('pixel-build')?.value.trim() || '';
    const kernel = ksuKernelInput?.value.trim() || '';
    const method = ksuInstallMethod?.value || '';
    if (!selected) {
      ksuAuditResult.textContent = si ? 'මුලින් Pixel model එක තෝරන්න.' : 'Select your Pixel model before checking KernelSU Next compatibility.';
      return;
    }
    if (!build || !kernel || !method) {
      ksuAuditResult.textContent = si
        ? 'KernelSU Next support කියන්න model එක විතරක් මදි. Installed build number එක, kernel version එක සහ Manager එකෙන් confirm කරපු LKM/GKI/custom method එකත් අවශ්‍යයි.'
        : 'KernelSU Next is not confirmed by model alone. Enter the installed build, kernel version and the LKM/GKI/custom method established by the Manager or a matching kernel release.';
      return;
    }
    ksuAuditResult.textContent = si
      ? 'ඔයා ඇතුළත් කළ දේ: ' + selected + ' / ' + build + ' / ' + kernel + ' / ' + method + '. මේ combination එක verified compatibility database එකකින් තවම check කරලා නැහැ. Image එකක් flash කරන්න එපා; Manager compatibility සහ exact installer target එක මුලින් තහවුරු කරන්න.'
      : 'Entered combination: ' + selected + ' / ' + build + ' / ' + kernel + ' / ' + method + '. This combination has NOT been verified against a device/build-specific KernelSU release database. Do not flash until Manager compatibility and exact image/partition targets are confirmed.';
  };
  pixelModel.addEventListener('change', renderKsuMatrix);
  document.getElementById('pixel-build')?.addEventListener('input', renderKsuMatrix);
  ksuKernelInput?.addEventListener('input', renderKsuMatrix);
  ksuInstallMethod?.addEventListener('change', renderKsuMatrix);
  document.getElementById('site-language')?.addEventListener('change', renderKsuMatrix);
  renderKsuMatrix();
}
