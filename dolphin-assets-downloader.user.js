// ==UserScript==
// @name         Dolphin Emulator Assets Downloader
// @namespace    http://tampermonkey.net/
// @version      1.4
// @updateURL    https://raw.githubusercontent.com/PaJson/Tampermonkey/main/dolphin-assets-downloader.user.js
// @downloadURL  https://raw.githubusercontent.com/PaJson/Tampermonkey/main/dolphin-assets-downloader.user.js
// @description  Adds folder name copy box and download-all buttons to each release/dev version on the Dolphin download page
// @author       PaJson
// @match        https://dolphin-emu.org/download/
// @icon         https://www.google.com/s2/favicons?sz=64&domain=dolphin-emu.org
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    // --- CONFIGURATION ---
    const CONFIG = {
        DOWNLOAD_DELAY_MS: 1000,
        FOLDER_FORMAT_DEV: "{date}, {version}, master, {commit}",
        FOLDER_FORMAT_RELEASE: "{date}, {version}, {commit}"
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
        const container = document.createElement('div');
        container.style.marginTop = '8px';
        container.style.display = 'flex';
        container.style.alignItems = 'center';
        container.style.flexWrap = 'wrap';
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
        input.style.width = '420px';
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
                alert('No downloadable asset links found.');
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
        const infoRows = document.querySelectorAll('tr.infos');
        infoRows.forEach(row => {
            if (row.dataset.processed) return;

            const versionLink = row.querySelector('.version a');
            const reldateCell = row.querySelector('.reldate');
            const downloadRow = row.nextElementSibling;
            if (!versionLink || !reldateCell || !downloadRow || !downloadRow.classList.contains('download')) return;

            row.dataset.processed = 'true';
            const downloadLinksCell = downloadRow.querySelector('.download-links');
            if (!downloadLinksCell) return;

            const pathSegments = new URL(versionLink.href).pathname.split('/').filter(Boolean);
            const type = pathSegments[1];
            const tagOrCommit = pathSegments[2] || 'unknown';
            const versionText = versionLink.textContent.trim();

            const rawDate = reldateCell.getAttribute('title') || reldateCell.textContent.trim();
            let formattedDateTime = 'unknown-datetime';
            const dateObj = new Date(rawDate);
            if (!isNaN(dateObj)) {
                const pad = n => String(n).padStart(2, '0');
                formattedDateTime = `${dateObj.getFullYear()}-${pad(dateObj.getMonth() + 1)}-${pad(dateObj.getDate())}_${pad(dateObj.getHours())}-${pad(dateObj.getMinutes())}`;
            }

            const vars = { date: formattedDateTime, version: versionText, commit: tagOrCommit };
            const folderName = type === 'dev'
                ? buildFolderName(CONFIG.FOLDER_FORMAT_DEV, vars)
                : buildFolderName(CONFIG.FOLDER_FORMAT_RELEASE, vars);

            //const links = Array.from(downloadLinksCell.querySelectorAll('a.btn[href]')).filter(a => {
            //    const h = a.href.toLowerCase();
            //    return h.endsWith('.7z') || h.endsWith('.zip') || h.endsWith('.dmg') || h.endsWith('.apk') || h.endsWith('.flatpak');
            //});
            const links = Array.from(downloadLinksCell.querySelectorAll('a.btn[href^="https://dl.dolphin-emu.org/"]'));

            const panel = createControlPanel(folderName, links);
            downloadLinksCell.appendChild(panel);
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
