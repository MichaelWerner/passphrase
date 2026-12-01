/*
 * Passphrase generator (JavaScript port of generate_passphrase.py)
 *
 * Diceware-style: picks random words from a list of 7776 words.
 * Everything runs in the browser; the passphrase is never sent anywhere.
 */

"use strict";

const LIST_SIZE = 7776;
const MIN_WORDS = 1;
const MAX_WORDS = 10;
const DEFAULT_WORDS = 4;
const DEFAULT_LIST_URL = "../wordlist-german.txt";
const DEFAULT_LIST_NAME = "wordlist-german.txt";

// ---------------------------------------------------------------------------
// Core logic (no DOM access, so it can also be tested with Node)
// ---------------------------------------------------------------------------

/**
 * Parse and validate a wordlist. Same rules as check_wordlist() in Python:
 * - blank lines are ignored
 * - "11111<TAB>word" (EFF format) and plain "word" lines are both accepted
 * - exactly 7776 entries, none number-only, no duplicates
 * Returns the array of words or throws an Error with the reason.
 */
function parseWordlist(text, name) {
    // remove a BOM (Windows editors sometimes add one)
    if (text.charCodeAt(0) === 0xfeff) {
        text = text.slice(1);
    }

    const words = [];
    for (const line of text.split(/\r?\n/)) {
        const test = line.trim();
        if (test.length > 0) {
            const parts = test.split(/\s+/);
            words.push(parts[parts.length - 1]);
        }
    }

    if (words.length !== LIST_SIZE) {
        throw new Error(`${name} has ${words.length} lines, expected ${LIST_SIZE}.`);
    }

    const seen = new Set();
    for (const word of words) {
        if (/^\d+$/.test(word)) {
            throw new Error(`${name} has a line with a number but no word: '${word}'`);
        }
        if (seen.has(word)) {
            throw new Error(`'${word}' is a duplicate in ${name}`);
        }
        seen.add(word);
    }

    return words;
}

/**
 * Cryptographically secure random integer in [0, max).
 * Uses rejection sampling: plain "random % max" would make some
 * words slightly more likely than others.
 */
function secureRandomInt(max) {
    const range = 0x100000000; // 2^32, the range of a Uint32
    const limit = range - (range % max);
    const buf = new Uint32Array(1);
    while (true) {
        crypto.getRandomValues(buf);
        if (buf[0] < limit) {
            return buf[0] % max;
        }
    }
}

/** Same as create_passphrase() in Python: n distinct words joined with dashes. */
function createPassphrase(n, words) {
    if (!Number.isInteger(n) || n < MIN_WORDS || n > MAX_WORDS) {
        throw new Error(`The number of words must be between ${MIN_WORDS} and ${MAX_WORDS}.`);
    }

    const picked = [];
    while (picked.length < n) {
        const word = words[secureRandomInt(words.length)];
        // it is unlikely that a word is picked more than once, but you never know
        if (!picked.includes(word)) {
            picked.push(word);
        }
    }
    return picked.join("-");
}

// Allow `require("./passphrase.js")` in Node for testing
if (typeof module !== "undefined" && module.exports) {
    module.exports = { parseWordlist, secureRandomInt, createPassphrase, LIST_SIZE };
}

// ---------------------------------------------------------------------------
// Browser UI
// ---------------------------------------------------------------------------

if (typeof document !== "undefined") {
    // localStorage can be unavailable (private mode etc.), so never rely on it
    const store = {
        get(key) {
            try { return localStorage.getItem(key); } catch { return null; }
        },
        set(key, value) {
            try { localStorage.setItem(key, value); } catch { /* ignore */ }
        },
        remove(key) {
            try { localStorage.removeItem(key); } catch { /* ignore */ }
        },
    };

    const $ = (id) => document.getElementById(id);
    const els = {
        count: $("count"),
        generate: $("generate"),
        output: $("output"),
        copy: $("copy"),
        copyPlain: $("copy-plain"),
        message: $("message"),
        listName: $("list-name"),
        listFile: $("list-file"),
        listReset: $("list-reset"),
        strength: $("strength"),
    };

    let words = null;

    function showMessage(text, isError = false) {
        els.message.textContent = text;
        els.message.classList.toggle("error", isError);
    }

    function setWordlist(list, name) {
        words = list;
        els.listName.textContent = name;
        els.generate.disabled = false;
    }

    async function loadDefaultList() {
        const response = await fetch(DEFAULT_LIST_URL);
        if (!response.ok) {
            throw new Error(`${DEFAULT_LIST_NAME} not found (HTTP ${response.status})`);
        }
        return parseWordlist(await response.text(), DEFAULT_LIST_NAME);
    }

    async function init() {
        // number of words (replaces passphrase_words in config.yaml)
        const savedCount = parseInt(store.get("passphrase_words"), 10);
        els.count.value = savedCount >= MIN_WORDS && savedCount <= MAX_WORDS ? savedCount : DEFAULT_WORDS;
        updateStrength();

        // wordlist (replaces diceware_list / diceware_path in config.yaml)
        const customText = store.get("custom_list");
        const customName = store.get("custom_list_name");
        try {
            if (customText) {
                setWordlist(parseWordlist(customText, customName), customName);
                els.listReset.hidden = false;
            } else {
                setWordlist(await loadDefaultList(), DEFAULT_LIST_NAME);
            }
            generate();
        } catch (err) {
            showMessage(err.message, true);
        }
    }

    function readCount() {
        const n = Number(els.count.value);
        if (!Number.isInteger(n) || n < MIN_WORDS || n > MAX_WORDS) {
            throw new Error(`The number of words must be between ${MIN_WORDS} and ${MAX_WORDS}.`);
        }
        return n;
    }

    function updateStrength() {
        const n = Number(els.count.value);
        if (Number.isInteger(n) && n >= MIN_WORDS && n <= MAX_WORDS) {
            const bits = Math.round(n * Math.log2(LIST_SIZE));
            els.strength.textContent = `${n} words ≈ ${bits} bits of entropy`;
        } else {
            els.strength.textContent = "";
        }
    }

    function generate() {
        try {
            const n = readCount();
            els.output.textContent = createPassphrase(n, words);
            els.copy.disabled = false;
            els.copyPlain.disabled = false;
            showMessage("");
        } catch (err) {
            showMessage(err.message, true);
        }
    }

    async function copy(withDashes) {
        const text = withDashes ? els.output.textContent : els.output.textContent.replaceAll("-", "");
        try {
            await navigator.clipboard.writeText(text);
            showMessage("Copied to clipboard.");
        } catch {
            showMessage("Copying failed. Select the passphrase and copy it manually.", true);
        }
    }

    els.generate.addEventListener("click", generate);
    els.copy.addEventListener("click", () => copy(true));
    els.copyPlain.addEventListener("click", () => copy(false));

    els.count.addEventListener("input", () => {
        updateStrength();
        const n = Number(els.count.value);
        if (Number.isInteger(n) && n >= MIN_WORDS && n <= MAX_WORDS) {
            store.set("passphrase_words", String(n));
        }
    });

    els.listFile.addEventListener("change", async () => {
        const file = els.listFile.files[0];
        els.listFile.value = ""; // allow choosing the same file again
        if (!file) return;
        try {
            const text = await file.text();
            setWordlist(parseWordlist(text, file.name), file.name);
            store.set("custom_list", text);
            store.set("custom_list_name", file.name);
            els.listReset.hidden = false;
            generate();
            showMessage(`Using ${file.name}.`);
        } catch (err) {
            showMessage(err.message, true);
        }
    });

    els.listReset.addEventListener("click", async () => {
        store.remove("custom_list");
        store.remove("custom_list_name");
        els.listReset.hidden = true;
        try {
            setWordlist(await loadDefaultList(), DEFAULT_LIST_NAME);
            generate();
            showMessage(`Using ${DEFAULT_LIST_NAME}.`);
        } catch (err) {
            showMessage(err.message, true);
        }
    });

    init();

    // offline support (only works over https or on localhost)
    if ("serviceWorker" in navigator) {
        navigator.serviceWorker.register("sw.js").catch((err) => {
            console.warn("Service worker registration failed:", err);
        });
    }
}
