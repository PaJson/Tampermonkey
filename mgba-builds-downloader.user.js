// ==UserScript==
// @name         mGBA Builds Downloader
// @namespace    http://tampermonkey.net/
// @version      1.5
// @updateURL    https://raw.githubusercontent.com/PaJson/Tampermonkey/main/mgba-builds-downloader.user.js
// @downloadURL  https://raw.githubusercontent.com/PaJson/Tampermonkey/main/mgba-builds-downloader.user.js
// @description  Adds folder name copy box and download-all buttons on the same row as each revision title, right-aligned
// @author       PaJson
// @match        https://mgba.io/builds/*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=mgba.io
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    // --- CONFIGURATION ---
    const CONFIG = {
        DOWNLOAD_DELAY_MS: 1250,
        FOLDER_FORMAT: "{date}, {commit}"
    };

    // Match on the file name, not the host: mGBA has moved its downloads before.
    const BUILD_LINKS = 'a[href*="/build/mGBA-build-"]';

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
        const container = document.createElement('div');
        container.style.display = 'flex';
        container.style.alignItems = 'center';
        container.style.flexWrap = 'nowrap';
        container.style.gap = '6px';

        const input = document.createElement('input');
        input.type = 'text';
        input.value = folderName;
        input.readOnly = true;
        input.style.padding = '4px 8px';
        input.style.fontSize = '12px';
        input.style.border = '1px solid #ccc';
        input.style.borderRadius = '4px';
        input.style.backgroundColor = '#f6f8fa';
        input.style.color = '#1f2328';
        input.style.fontFamily = 'monospace';
        input.style.width = '260px';
        input.addEventListener('click', () => input.select());

        const copyBtn = document.createElement('button');
        copyBtn.textContent = 'Copy Folder Name';
        copyBtn.type = 'button';
        copyBtn.style.padding = '4px 8px';
        copyBtn.style.fontSize = '12px';
        copyBtn.style.border = '1px solid #ccc';
        copyBtn.style.borderRadius = '4px';
        copyBtn.style.backgroundColor = '#eaeef2';
        copyBtn.style.color = '#1f2328';
        copyBtn.style.cursor = 'pointer';

        copyBtn.addEventListener('click', () => {
            navigator.clipboard.writeText(input.value).then(() => {
                const original = copyBtn.textContent;
                copyBtn.textContent = '✅ Copied!';
                setTimeout(() => { copyBtn.textContent = original; }, 1500);
            });
        });

        const dlBtn = document.createElement('button');
        dlBtn.textContent = 'Download All Assets';
        dlBtn.type = 'button';
        dlBtn.style.padding = '4px 8px';
        dlBtn.style.fontSize = '12px';
        dlBtn.style.border = 'none';
        dlBtn.style.borderRadius = '4px';
        dlBtn.style.backgroundColor = '#005f73';
        dlBtn.style.color = 'white';
        dlBtn.style.cursor = 'pointer';

        dlBtn.addEventListener('click', async () => {
            if (links.length === 0) {
                alert('No downloadable asset links found for this revision.');
                return;
            }
            const total = await downloadSequentially(links, (current, max) => {
                dlBtn.textContent = `Downloading ${current}/${max}...`;
            });
            dlBtn.style.backgroundColor = '#2a9d8f';
            dlBtn.textContent = `Downloaded ${total} assets!`;
        });

        container.appendChild(input);
        container.appendChild(copyBtn);
        container.appendChild(dlBtn);
        return container;
    }

    // --- CORE LOGIC ---
    function processPageContent() {
        const revisionItems = document.querySelectorAll('ol.downloads > li');
        revisionItems.forEach(li => {
            if (li.dataset.processed) return;

            const downloadNameSpan = li.querySelector('.download-name');
            if (!downloadNameSpan) return;
            li.dataset.processed = 'true';

            const commitLink = downloadNameSpan.querySelector('a');
            const revisionText = commitLink ? commitLink.textContent.trim() : downloadNameSpan.textContent.replace('Revision', '').trim();

            const firstLink = li.querySelector(BUILD_LINKS);
            let formattedDate = 'unknown-date';
            if (firstLink) {
                const match = firstLink.href.match(/mGBA-build-(\d{4}-\d{2}-\d{2})-/);
                if (match && match[1]) formattedDate = match[1];
            }

            const vars = { date: formattedDate, commit: revisionText };
            const folderName = buildFolderName(CONFIG.FOLDER_FORMAT, vars);
            const links = Array.from(li.querySelectorAll(BUILD_LINKS));

            downloadNameSpan.style.display = 'flex';
            downloadNameSpan.style.justifyContent = 'space-between';
            downloadNameSpan.style.alignItems = 'center';
            downloadNameSpan.style.width = '100%';
            downloadNameSpan.style.marginBottom = '10px';

            const panel = createControlPanel(folderName, links);
            downloadNameSpan.appendChild(panel);
        });
    }

    // --- INITIALIZATION ---
    const observer = new MutationObserver(() => processPageContent());
    observer.observe(document.body, { childList: true, subtree: true });
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', processPageContent);
    } else {
        processPageContent();
    }
})();
