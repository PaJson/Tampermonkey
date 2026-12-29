// ==UserScript==
// @name         Forgejo / Gitea Release Helper (Folder + Download All)
// @namespace    http://tampermonkey.net/
// @version      2.3
// @updateURL    https://raw.githubusercontent.com/PaJson/Tampermonkey/main/forgejo-release-helper.user.js
// @downloadURL  https://raw.githubusercontent.com/PaJson/Tampermonkey/main/forgejo-release-helper.user.js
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

    // --- SHARED ACTIONS ---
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
            if (updateCallback) updateCallback(downloaded, links.length);
            await new Promise(resolve => setTimeout(resolve, CONFIG.DOWNLOAD_DELAY_MS));
        }
        return downloaded;
    }

    // --- UI BUILDER ---
    function createControlPanel(folderName, links) {
        const container = document.createElement('div');
        container.className = 'userscript-control-panel';
        container.style.display = 'inline-flex';
        container.style.alignItems = 'center';
        container.style.gap = '8px';
        container.style.marginLeft = 'auto';

        container.addEventListener('click', (e) => e.stopPropagation());
        container.addEventListener('mousedown', (e) => e.stopPropagation());

        const input = document.createElement('input');
        input.type = 'text';
        input.value = folderName;
        input.readOnly = true;
        input.style.width = '340px';
        input.style.padding = '4px 8px';
        input.style.fontSize = '12px';
        input.style.border = '1px solid var(--color-secondary, #ccc)';
        input.style.borderRadius = '4px';
        input.style.backgroundColor = 'var(--color-input-background, #fff)';
        input.style.color = 'var(--color-input-text, #333)';
        input.addEventListener('click', () => input.select());

        const copyBtn = document.createElement('button');
        copyBtn.className = 'ui compact small basic button';
        copyBtn.style.margin = '0';
        copyBtn.style.padding = '5px 10px';
        copyBtn.innerHTML = '📋 Copy';
        copyBtn.onclick = (e) => {
            e.preventDefault();
            if (typeof GM_setClipboard !== 'undefined') {
                GM_setClipboard(input.value);
            } else {
                navigator.clipboard.writeText(input.value);
            }
            copyBtn.innerHTML = '✅ Copied!';
            setTimeout(() => copyBtn.innerHTML = '📋 Copy', 2000);
        };

        container.appendChild(input);
        container.appendChild(copyBtn);

        if (links.length > 0) {
            const dlBtn = document.createElement('button');
            dlBtn.className = 'ui compact small basic button';
            dlBtn.style.margin = '0';
            dlBtn.style.padding = '5px 10px';
            dlBtn.style.color = 'var(--color-primary, #3498db)';
            dlBtn.style.borderColor = 'var(--color-primary, #3498db)';
            dlBtn.innerHTML = `⬇️ Download All (${links.length})`;

            dlBtn.addEventListener('click', async (e) => {
                e.preventDefault();
                const total = await downloadSequentially(links, (current, max) => {
                    dlBtn.innerHTML = `⏳ ${current}/${max}...`;
                });
                dlBtn.innerHTML = `✅ Done!`;
                setTimeout(() => dlBtn.innerHTML = `⬇️ Download All (${total})`, 3000);
            });
            container.appendChild(dlBtn);
        }

        return container;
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

        const panel = createControlPanel(folderName, links);
        summaryEl.appendChild(panel);
    }

    // --- INITIALIZATION ---
    processPageContent();
    const observer = new MutationObserver(processPageContent);
    observer.observe(document.body, { childList: true, subtree: true });
})();
