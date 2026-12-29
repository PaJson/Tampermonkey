// ==UserScript==
// @name         Forgejo / Gitea Release Helper (Folder + Download All)
// @namespace    http://tampermonkey.net/
// @version      2.5
// @updateURL    https://raw.githubusercontent.com/PaJson/Tampermonkey/main/scripts/forgejo-release-helper.user.js
// @downloadURL  https://raw.githubusercontent.com/PaJson/Tampermonkey/main/scripts/forgejo-release-helper.user.js
// @description  Generates folder name, displays it next to the downloads toggle, and downloads all release + source assets on single tag pages.
// @icon         https://forgejo.org/favicon.ico
// @match        https://*/*/*/releases/tag/*
// @exclude      https://github.com/*
// @grant        GM_setClipboard
// ==/UserScript==

(function () {
    'use strict';

    // --- CONFIGURATION ---
    const CONFIG = {
        DOWNLOAD_DELAY_MS: 1250,
        FOLDER_FORMAT: "{date}, {name}, {tag}, {commit}"
    };

    // --- HELPERS ---
    function buildFolderName(template, vars) {
        let folder = template;
        for (const k in vars) {
            const safeVal = vars[k] ? String(vars[k]).replace(/:/g, '-').replace(/[/\\]/g, '_').replace(/[<>"|?*]/g, '_').trim() : '';
            folder = folder.replace(new RegExp(`\\{${k}\\}`, 'g'), safeVal);
        }
        return folder.split(',').map(s => s.trim()).filter(s => s.length > 0).join(', ');
    }

    function formatDate(dateObj) {
        const pad = n => String(n).padStart(2, '0');
        return `${dateObj.getFullYear()}-${pad(dateObj.getMonth() + 1)}-${pad(dateObj.getDate())}_${pad(dateObj.getHours())}-${pad(dateObj.getMinutes())}`;
    }

    // --- SHARED PANEL (identical in every script with a panel; change them all together) ---
    const COLORS = { blue: '#0072B2', gray: '#6e7781', orange: '#E69F00' };

    async function downloadSequentially(links, updateCallback) {
        let downloaded = 0;
        for (const link of links) {
            const a = document.createElement('a');
            a.href = link.href;
            a.download = '';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            downloaded++;
            if (updateCallback) updateCallback(downloaded);
            await new Promise(resolve => setTimeout(resolve, CONFIG.DOWNLOAD_DELAY_MS));
        }
        return downloaded;
    }

    function styleControl(el, background, color, border) {
        Object.assign(el.style, {
            margin: '0', padding: '4px 10px', height: '28px', boxSizing: 'border-box',
            fontSize: '12px', lineHeight: '18px', fontWeight: 'normal',
            border: `1px solid ${border}`, borderRadius: '6px',
            backgroundColor: background, color: color
        });
    }

    // getExpected is for pages that state their own asset count; otherwise the links are counted.
    function createControlPanel(folderName, getLinks, getExpected = () => getLinks().length) {
        const panel = document.createElement('div');
        Object.assign(panel.style, { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' });
        panel.addEventListener('click', e => e.stopPropagation());
        panel.addEventListener('mousedown', e => e.stopPropagation());

        const input = document.createElement('input');
        input.type = 'text';
        input.value = folderName;
        input.readOnly = true;
        styleControl(input, '#ffffff', '#1f2328', '#d0d7de');
        input.style.fontFamily = 'monospace';
        input.style.width = `calc(${folderName.length}ch + 24px)`;
        input.style.maxWidth = '100%';
        input.addEventListener('click', () => input.select());

        const makeButton = () => {
            const button = document.createElement('button');
            button.type = 'button';
            styleControl(button, '#f6f8fa', '#1f2328', '#d0d7de');
            button.style.cursor = 'pointer';
            button.style.whiteSpace = 'nowrap';
            return button;
        };

        const copyBtn = makeButton();
        copyBtn.textContent = '📋 Copy';
        copyBtn.addEventListener('click', e => {
            e.preventDefault();
            if (typeof GM_setClipboard !== 'undefined') GM_setClipboard(input.value);
            else navigator.clipboard.writeText(input.value);
            copyBtn.textContent = '✓ Copied';
            setTimeout(() => { copyBtn.textContent = '📋 Copy'; }, 1500);
        });

        const dlBtn = makeButton();
        // Write only on change: the page observers would otherwise see their own update forever.
        const show = (label, background, color = '#ffffff') => {
            if (dlBtn.textContent !== label) dlBtn.textContent = label;
            styleControl(dlBtn, background, color, background);
        };

        let started = false;
        let busy = false;
        panel.refresh = () => {
            if (started) return;
            const count = getExpected();
            const label = `⬇ Download All (${count})`;
            if (dlBtn.textContent !== label) show(label, COLORS.blue);
        };

        dlBtn.addEventListener('click', async e => {
            e.preventDefault();
            if (busy) return;
            const links = getLinks();
            if (links.length === 0) {
                alert('No downloadable files found.');
                return;
            }
            const expected = getExpected();
            started = busy = true;
            show(`⏳ 0/${expected}`, COLORS.gray);
            const done = await downloadSequentially(links, current => show(`⏳ ${current}/${expected}`, COLORS.gray));
            busy = false;
            if (done === expected) show(`✓ Done ${done}/${expected}`, COLORS.blue);
            else show(`⚠ ${done}/${expected}`, COLORS.orange, '#000000');
        });

        panel.append(input, copyBtn, dlBtn);
        panel.refresh();
        return panel;
    }

    // --- METADATA EXTRACTION ---
    function extractMetadata() {
        const tagEl = document.querySelector('a[href*="/src/tag/"]');
        let tag = tagEl ? tagEl.textContent.trim() : '';
        if (!tag) {
            const urlMatch = window.location.pathname.match(/\/releases\/tag\/([^/]+)/);
            tag = urlMatch ? urlMatch[1] : 'Unknown_Tag';
        }

        const commitEl = document.querySelector('a[href*="/src/commit/"]');
        const commit = commitEl ? commitEl.textContent.trim() : 'Unknown_Commit';

        let name = tag;
        const titleEl = document.querySelector('.release-title, h1.title, h2.title, h3.title, h4.title, h1, h2, h3, h4');
        if (titleEl) {
            const clone = titleEl.cloneNode(true);
            clone.querySelectorAll('.label, .badge, .ui.label, .tag-label').forEach(el => el.remove());
            const text = clone.textContent.replace(/\s+/g, ' ').trim();
            if (text) name = text;
        }

        const timeEl = document.querySelector('relative-time, time, span[data-tooltip-content]');
        let dateTimeStr = '';
        if (timeEl) {
            const isoString = timeEl.getAttribute('datetime') || timeEl.getAttribute('value');
            if (isoString) dateTimeStr = formatDate(new Date(isoString));
        }
        if (!dateTimeStr) dateTimeStr = formatDate(new Date());

        return { date: dateTimeStr, name: name, tag: tag, commit: commit };
    }

    // --- CORE LOGIC ---
    function processPageContent() {
        if (document.querySelector('.userscript-control-panel')) return;

        const detailsEl = document.querySelector('details');
        const summaryEl = detailsEl ? detailsEl.querySelector('summary') : null;
        if (!summaryEl) return;

        summaryEl.style.display = 'flex';
        summaryEl.style.alignItems = 'center';
        summaryEl.style.gap = '10px';
        summaryEl.style.flexWrap = 'wrap';

        const links = [...new Map(Array.from(detailsEl.querySelectorAll('a[href*="/releases/download/"], a[href*="/archive/"]')).map(a => [a.href, a])).values()];
        const vars = extractMetadata();
        const folderName = buildFolderName(CONFIG.FOLDER_FORMAT, vars);

        const panel = createControlPanel(folderName, () => links);
        panel.className = 'userscript-control-panel';
        panel.style.marginLeft = 'auto';
        summaryEl.appendChild(panel);
    }

    // --- INITIALIZATION ---
    processPageContent();
    const observer = new MutationObserver(processPageContent);
    observer.observe(document.body, { childList: true, subtree: true });
})();
