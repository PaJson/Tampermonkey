// ==UserScript==
// @name         mGBA Builds Downloader
// @namespace    http://tampermonkey.net/
// @version      1.8
// @updateURL    https://raw.githubusercontent.com/PaJson/Tampermonkey/main/scripts/mgba-builds-downloader.user.js
// @downloadURL  https://raw.githubusercontent.com/PaJson/Tampermonkey/main/scripts/mgba-builds-downloader.user.js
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
    // Covers both mGBA-build-<date>- and medusa-build-<date>- files.
    const BUILD_LINKS = 'a[href*="/build/"][href*="-build-"]';

    // --- HELPERS ---
    function buildFolderName(template, vars) {
        let folder = template;
        for (const k in vars) {
            const safeVal = vars[k] ? String(vars[k]).replace(/:/g, '-').replace(/[/\\]/g, '_').replace(/[<>"|?*]/g, '_').trim() : '';
            folder = folder.replace(new RegExp(`\\{${k}\\}`, 'g'), safeVal);
        }
        return folder.split(',').map(s => s.trim()).filter(s => s.length > 0).join(', ');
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
                const match = firstLink.href.match(/-build-(\d{4}-\d{2}-\d{2})-/);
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

            const panel = createControlPanel(folderName, () => links);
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
