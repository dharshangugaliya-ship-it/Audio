(() => {
  const OWNER = 'dharshangugaliya-ship-it';
  const REPO = 'Audio';
  const LATEST_RELEASE_API = `https://api.github.com/repos/${OWNER}/${REPO}/releases/latest`;
  const RELEASES_PAGE = `https://github.com/${OWNER}/${REPO}/releases`;
  const ALLOWED_DOWNLOAD_PREFIX = `https://github.com/${OWNER}/${REPO}/releases/download/`;
  const ALLOWED_RELEASE_PREFIX = `https://github.com/${OWNER}/${REPO}/releases/`;

  const downloadBtn = document.getElementById('download-button');
  const downloadLabel = document.getElementById('download-label');
  const releaseMeta = document.getElementById('release-meta');
  const statusNote = document.getElementById('status-note');
  const releasePageLink = document.getElementById('release-page-link');
  const notesBlock = document.getElementById('notes-block');
  const notesTitle = document.getElementById('notes-title');
  const notesBody = document.getElementById('notes-body');

  function formatSize(bytes) {
    if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) {
      return null;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function formatDate(iso) {
    if (typeof iso !== 'string') {
      return null;
    }
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) {
      return null;
    }
    return parsed.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  function sanitizePlainText(raw, maxLen = 700) {
    if (typeof raw !== 'string') {
      return '';
    }
    const cleaned = raw
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (!cleaned) {
      return '';
    }
    return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1).trimEnd()}…` : cleaned;
  }

  function findWindowsInstaller(assets) {
    if (!Array.isArray(assets)) {
      return null;
    }
    return (
      assets.find(
        (asset) =>
          asset &&
          typeof asset.name === 'string' &&
          typeof asset.browser_download_url === 'string' &&
          asset.name.toLowerCase().endsWith('.exe') &&
          asset.browser_download_url.startsWith(ALLOWED_DOWNLOAD_PREFIX)
      ) || null
    );
  }

  function setStatusNote(message) {
    if (!statusNote) {
      return;
    }
    statusNote.textContent = message;
    statusNote.hidden = !message;
  }

  function applyReleaseData(release) {
    const tag = typeof release.tag_name === 'string' ? release.tag_name.trim() : '';
    const installer = findWindowsInstaller(release.assets);

    if (
      releasePageLink &&
      typeof release.html_url === 'string' &&
      release.html_url.startsWith(ALLOWED_RELEASE_PREFIX)
    ) {
      releasePageLink.href = release.html_url;
    }

    if (!installer) {
      if (downloadBtn) {
        downloadBtn.href =
          typeof release.html_url === 'string' && release.html_url.startsWith(ALLOWED_RELEASE_PREFIX)
            ? release.html_url
            : RELEASES_PAGE;
      }
      if (releaseMeta) {
        releaseMeta.textContent = tag ? `${tag} · Installer upload pending` : 'Installer upload pending';
      }
      setStatusNote('Check the Releases page for available installer assets.');
      return;
    }

    if (downloadBtn) {
      downloadBtn.href = installer.browser_download_url;
    }
    if (downloadLabel) {
      downloadLabel.textContent = tag
        ? `Download for Windows (${tag})`
        : 'Download for Windows';
    }

    const metaParts = [tag || 'Latest'];
    const sizeLabel = formatSize(installer.size);
    if (sizeLabel) {
      metaParts.push(sizeLabel);
    }
    const dateLabel = formatDate(release.published_at);
    if (dateLabel) {
      metaParts.push(dateLabel);
    }
    if (releaseMeta) {
      releaseMeta.textContent = metaParts.join(' · ');
    }

    const plainNotes = sanitizePlainText(release.body);
    if (plainNotes && notesBlock && notesTitle && notesBody) {
      notesTitle.textContent = tag ? `${tag} release notes` : 'Release notes';
      notesBody.textContent = plainNotes;
      notesBlock.hidden = false;
    }

    const wantsAutoDownload = new URLSearchParams(window.location.search).get('download') === '1';
    if (wantsAutoDownload) {
      setStatusNote(`Starting download of ${installer.name}…`);
      window.location.assign(installer.browser_download_url);
    }
  }

  async function tryLoadBundledMetadata() {
    try {
      const response = await fetch('./release.json', { cache: 'no-store' });
      if (!response.ok) {
        return null;
      }
      const data = await response.json();
      return data && typeof data === 'object' ? data : null;
    } catch {
      return null;
    }
  }

  async function loadLatestRelease() {
    const bundled = await tryLoadBundledMetadata();
    if (bundled && findWindowsInstaller(bundled.assets)) {
      applyReleaseData(bundled);
      return;
    }

    try {
      const response = await fetch(LATEST_RELEASE_API, {
        headers: { Accept: 'application/vnd.github+json' },
      });

      if (response.status === 404) {
        if (releaseMeta) {
          releaseMeta.textContent = 'No published Windows release yet';
        }
        setStatusNote(
          'Run the Release Windows Installer workflow once (publish is checked by default) to enable one-click downloads here.'
        );
        return;
      }

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const release = await response.json();
      applyReleaseData(release);
    } catch {
      if (releaseMeta) {
        releaseMeta.textContent = 'Windows 10 / 11 (x64) · Latest GitHub Release';
      }
      if (downloadBtn) {
        downloadBtn.href = `${RELEASES_PAGE}/latest`;
      }
      setStatusNote(
        'Could not fetch version details right now. The button above opens the latest GitHub Release.'
      );
    }
  }

  void loadLatestRelease();
})();
