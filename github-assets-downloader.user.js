// ==UserScript==
// @name         GitHub Assets Downloader
// @namespace    http://tampermonkey.net/
// @version      2.0
// @updateURL    https://raw.githubusercontent.com/PaJson/Tampermonkey/main/github-assets-downloader.user.js
// @downloadURL  https://raw.githubusercontent.com/PaJson/Tampermonkey/main/github-assets-downloader.user.js
// @description  Download all GitHub assets from a release page and verify the download count (Windows sanitized)
// @author       PaJson
// @match        https://github.com/*/releases/*
// @match        https://github.com/*/releases/tag/*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=github.com
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    // --- CONFIGURATION ---
    const CONFIG = {
        DOWNLOAD_DELAY_MS: 1000,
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
        const wrapper = document.createElement('div');
        wrapper.id = 'github-userscript-panel';
        wrapper.style.display = 'flex';
        wrapper.style.flexDirection = 'column';
        wrapper.style.alignItems = 'flex-end';
        wrapper.style.gap = '6px';
        wrapper.style.marginTop = '12px';

        const topRow = document.createElement('div');
        topRow.style.display = 'flex';
        topRow.style.alignItems = 'center';
        topRow.style.justifyContent = 'flex-end';
        topRow.style.gap = '6px';

        const input = document.createElement('input');
        input.type = 'text';
        input.value = folderName;
        input.readOnly = true;
        input.style.padding = '4px 6px';
        input.style.fontSize = '13px';
        input.style.border = '1px solid #ccc';
        input.style.borderRadius = '6px';
        input.style.backgroundColor = '#f6f8fa';
        input.style.color = '#1f2328';
        input.style.boxSizing = 'content-box';
        input.style.fontFamily = 'monospace';
        input.style.minWidth = '100px';
        input.addEventListener('click', () => input.select());

        // Auto-sizing mirror logic for GitHub
        const mirrorSpan = document.createElement('span');
        mirrorSpan.style.visibility = 'hidden';
        mirrorSpan.style.whiteSpace = 'pre';
        mirrorSpan.style.fontSize = input.style.fontSize;
        mirrorSpan.style.fontFamily = input.style.fontFamily;
        mirrorSpan.style.position = 'absolute';
        mirrorSpan.style.top = '-9999px';
        document.body.appendChild(mirrorSpan);
        mirrorSpan.textContent = folderName;
        input.style.width = `${mirrorSpan.offsetWidth + 20}px`;

        const copyBtn = document.createElement('button');
        copyBtn.textContent = 'Copy';
        copyBtn.style.padding = '4px 8px';
        copyBtn.style.fontSize = '12px';
        copyBtn.style.border = '1px solid #ccc';
        copyBtn.style.borderRadius = '6px';
        copyBtn.style.backgroundColor = '#eaeef2';
        copyBtn.style.color = '#1f2328';
        copyBtn.style.cursor = 'pointer';

        copyBtn.addEventListener('click', () => {
            navigator.clipboard.writeText(input.value).then(() => {
                const originalText = copyBtn.textContent;
                copyBtn.textContent = '✅ Copied!';
                setTimeout(() => { copyBtn.textContent = originalText; }, 1500);
            });
        });

        const dlBtn = document.createElement('button');
        dlBtn.textContent = `Download All`;
        dlBtn.style.padding = '5px 10px';
        dlBtn.style.backgroundColor = 'blue';
        dlBtn.style.color = 'white';
        dlBtn.style.border = 'none';
        dlBtn.style.borderRadius = '6px';
        dlBtn.style.cursor = 'pointer';

        dlBtn.addEventListener('click', async () => {
            if (links.length === 0) return;

            const totalAssetsElement = document.querySelector('summary[role="button"] span.Counter');
            const availableAssets = totalAssetsElement ? parseInt(totalAssetsElement.textContent.trim()) : links.length;

            dlBtn.style.backgroundColor = 'yellow';
            dlBtn.style.color = 'black';

            const total = await downloadSequentially(links, (current, max) => {
                dlBtn.textContent = `Downloading ${current} of ${availableAssets}...`;
            });

            if (total === availableAssets) {
                dlBtn.style.color = 'white';
                dlBtn.style.backgroundColor = 'green';
                dlBtn.textContent = `Downloaded ${total} of ${availableAssets} assets!`;
            } else {
                dlBtn.style.color = 'white';
                dlBtn.style.backgroundColor = 'red';
                dlBtn.textContent = `Downloaded ${total} of ${availableAssets} assets!?`;
            }
        });

        topRow.appendChild(input);
        topRow.appendChild(copyBtn);
        wrapper.appendChild(topRow);
        wrapper.appendChild(dlBtn);

        return wrapper;
    }

    // --- METADATA EXTRACTION ---
    function extractMetadata() {
        const timeElem = document.querySelector('relative-time');
        const nameElem = document.querySelector('h1.tmp-mr-3.d-inline');
        const tagElem = document.querySelector("a[href*='/tree/'] .ml-1");
        const commitElem = document.querySelector("code.f5.ml-1");

        const rawDate = timeElem?.getAttribute('datetime') || '';
        let formattedDate = 'unknown-date';

        if (rawDate) {
            const dateObj = new Date(rawDate);
            const pad = n => String(n).padStart(2, '0');
            formattedDate = `${dateObj.getFullYear()}-${pad(dateObj.getMonth() + 1)}-${pad(dateObj.getDate())}_${pad(dateObj.getUTCHours())}-${pad(dateObj.getUTCMinutes())}`;
        }

        return {
            date: formattedDate,
            name: nameElem?.textContent.trim() || 'unknown-name',
            tag: tagElem?.textContent.trim() || 'unknown-tag',
            commit: commitElem?.textContent.trim() || 'unknown-commit'
        };
    }

    // --- CORE LOGIC ---
    function processPageContent() {
        if (document.querySelector('#github-userscript-panel')) return;

        const assetContainers = document.querySelectorAll('.release-main-section, .Box--condensed');
        if (assetContainers.length === 0) return;
        const container = assetContainers[0];

        const vars = extractMetadata();
        const folderName = buildFolderName(CONFIG.FOLDER_FORMAT, vars);
        const links = Array.from(document.querySelectorAll('.Box--condensed a[href]'));

        const panel = createControlPanel(folderName, links);
        container.insertBefore(panel, container.firstChild);
    }

    // --- INITIALIZATION ---
    const observer = new MutationObserver(() => {
        if (window.location.href.includes('/releases')) {
            processPageContent();
        }
    });
    observer.observe(document.body, { childList: true, subtree: true });
})();
