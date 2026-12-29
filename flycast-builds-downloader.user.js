// ==UserScript==
// @name         Flycast Builds Downloader
// @namespace    http://tampermonkey.net/
// @version      1.6
// @updateURL    https://raw.githubusercontent.com/PaJson/Tampermonkey/main/flycast-builds-downloader.user.js
// @downloadURL  https://raw.githubusercontent.com/PaJson/Tampermonkey/main/flycast-builds-downloader.user.js
// @description  Adds folder name copy box and download-all buttons beneath each Flycast build
// @author       PaJson
// @match        https://flyinghead.github.io/flycast-builds/*
// @icon         https://flyinghead.github.io/flycast-builds/favicon-32x32.png
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    // --- CONFIGURATION ---
    const CONFIG = {
        DOWNLOAD_DELAY_MS: 1000,
        FOLDER_FORMAT: "{date}, {branch}, {commit}"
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
        container.style.display = 'flex';
        container.style.justifyContent = 'flex-end';
        container.style.alignItems = 'center';
        container.style.gap = '6px';

        const input = document.createElement('input');
        input.type = 'text';
        input.value = folderName;
        input.readOnly = true;
        input.style.padding = '4px 8px';
        input.style.fontSize = '12px';
        input.style.border = '1px solid #ccc';
        input.style.borderRadius = '4px';
        input.style.backgroundColor = '#fff';
        input.style.color = '#1f2328';
        input.style.fontFamily = 'monospace';
        input.style.width = '320px';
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
                alert('No downloadable asset links found for this build.');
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
        const buildsContainer = document.getElementById('builds');
        if (!buildsContainer) return;

        const tables = buildsContainer.querySelectorAll('table');
        tables.forEach((table) => {
            if (table.dataset.processed) return;

            const rows = table.querySelectorAll('tr');
            let currentBranch = 'unknown';

            rows.forEach(row => {
                const branchHeader = row.querySelector('th.branch');
                if (branchHeader) {
                    currentBranch = branchHeader.id || branchHeader.textContent.trim();
                    return;
                }

                if (row.querySelector('th') || row.dataset.processed || row.classList.contains('pajson-controls')) return;
                const cells = row.querySelectorAll('td');
                if (cells.length < 3) return;

                row.dataset.processed = 'true';
                row.style.borderBottom = 'none';

                const commitText = cells[0].textContent.trim();
                const rawDate = cells[1].textContent.trim();
                if (!commitText || !rawDate) return;

                const vars = { date: rawDate.replace(/:/g, '-'), branch: currentBranch, commit: commitText };
                const folderName = buildFolderName(CONFIG.FOLDER_FORMAT, vars);
                const links = Array.from(row.querySelectorAll('a[data-action="download"]'));

                const newRow = document.createElement('tr');
                newRow.classList.add('pajson-controls');

                const newCell = document.createElement('td');
                newCell.colSpan = cells.length;
                newCell.style.padding = '4px 8px 8px 8px';
                newCell.style.borderTop = 'none';
                newCell.style.backgroundColor = '#fafafa';

                const panel = createControlPanel(folderName, links);
                newCell.appendChild(panel);
                newRow.appendChild(newCell);
                row.insertAdjacentElement('afterend', newRow);
            });
            table.dataset.processed = 'true';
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
