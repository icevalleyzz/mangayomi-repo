const mangayomiSources = [{
    "id": 553341878,
    "name": "\uc560\ub2c8\ub77c\uc774\ud504",
    "lang": "ko",
    "baseUrl": "https://anilife01.tv",
    "iconUrl": "https://example.com/icon/anilife.png",
    "version": "1.0.2",
    "sourceCodeLanguage": 1,
    "itemType": 1,
    "isManga": false,
    "isNsfw": false,
    "notes": "\uc0ac\uc774\ud2b8 \uc8fc\uc18c\uac00 \ubc14\ub00c\uba74 \uc18c\uc2a4 \uc124\uc815\uc758 \uc0ac\uc774\ud2b8 \uc8fc\uc18c\ub97c \ubcc0\uacbd\ud558\uc138\uc694."
}
];

const USER_AGENT = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const CATALOG_VERSION = "catalog-media-2";
const DETAIL_VERSION = "playback-url-v1";
const PAGE_LIMIT = 24;
const BUNNY_ORIGIN = "https://bunny-video.com";

// Sort options shown in the filter sheet: [API value, label]. The first entry is the default.
const SORTS = [["latest", "\ucd5c\uc2e0\uc21c"], ["popular", "\uc778\uae30\uc21c"], ["rating", "\ud3c9\uc810\uc21c"], ["title", "\uc81c\ubaa9\uc21c"]];
const STATUSES = ["\uc644\uacb0", "\ubc29\uc601\uc911", "\ubc29\uc601\uc608\uc815"];
const DAYS = ["\uc6d4", "\ud654", "\uc218", "\ubaa9", "\uae08", "\ud1a0", "\uc77c"];
const FORMATS = ["TV", "Movie", "OVA", "ONA"];
// Years published by /api/meta?v=catalog-meta-1 (2026-12-25).
const YEARS = [2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016, 2015, 2014, 2013, 2012, 2011,
    2010, 2009, 2008, 2007, 2006, 2005, 2004, 2003, 2002, 2001, 2000, 1999, 1998, 1997, 1996, 1995, 1994, 1993,
    1992, 1991, 1990, 1989, 1988, 1987, 1986, 1985, 1984, 1983, 1981, 1979, 1977, 1975, 1966, 1965];
// Top 40 genres by work count from /api/meta?v=catalog-meta-1 (2026-12-25).
const GENRES = ["\ucf54\ubbf8\ub514", "\uc561\uc158", "\ud310\ud0c0\uc9c0", "\ub4dc\ub77c\ub9c8", "\ubaa8\ud5d8", "\ub85c\ub9e8\uc2a4", "\uc77c\uc0c1", "SF", "\ucd08\uc790\uc5f0", "\ubbf8\uc2a4\ud130\ub9ac",
    "\uc5d0\uce58", "\uc560\ub2c8\uba54\uc774\uc158", "\uc2a4\ud3ec\uce20", "\uc74c\uc545", "\uba54\uce74", "\uc2ec\ub9ac", "\ud638\ub7ec", "\ub9c8\ubc95\uc18c\ub140", "\uc2a4\ub9b4\ub7ec", "\uac00\uc871",
    "Sci-Fi & Fantasy", "\uc18c\ub144", "Action & Adventure", "\uc11c\uc2a4\ud39c\uc2a4", "\ud559\uc6d0", "\uc774\uc138\uacc4", "Kids", "\ud0a4\uc988", "\ubbf8\uc2dd", "\uc911\uad6d \uc560\ub2c8",
    "\uc131\uc778 \uce90\uc2a4\ud2b8", "\uc5ed\uc0ac", "\uccad\ub144", "BL", "\ucd08\ub2a5\ub825", "\ud658\uc0dd", "\ubc00\ub9ac\ud130\ub9ac", "GL", "\uc6b0\uc8fc", "\uc544\ubc29\uac00\ub974\ub4dc"];
const STATUS_CODES = { "\ubc29\uc601\uc911": 0, "\uc644\uacb0": 1, "\ubc29\uc601\uc608\uc815": 5 };

// QuickJS has no URL global. Resolve HTTP(S) references against the containing page.
function absoluteUrl(value, base) {
    value = String(value || "").trim();
    if (!value) return "";
    if (/^[a-z][a-z0-9+.-]*:/i.test(value)) {
        if (!/^https?:\/\/[^/?#\s]+/i.test(value)) throw new Error("Unsupported URL.");
        return value;
    }
    const match = /^(https?):\/\/([^/?#]+)([^?#]*)(\?[^#]*)?/i.exec(base);
    if (!match) throw new Error("Bad base URL.");
    if (value.startsWith("//")) return absoluteUrl(match[1] + ":" + value, base);
    const origin = match[1] + "://" + match[2];
    const path = match[3] || "/";
    if (value.startsWith("#")) return origin + path + (match[4] || "") + value;
    if (value.startsWith("?")) return origin + path + value;
    const parts = /^([^?#]*)([\s\S]*)$/.exec(value);
    const segments = (parts[1].startsWith("/") ? parts[1] : path.slice(0, path.lastIndexOf("/") + 1) + parts[1]).split("/");
    const resolved = [];
    for (const part of segments) {
        if (part === "..") { if (resolved.length > 1) resolved.pop(); }
        else if (part !== ".") resolved.push(part);
    }
    const directory = /(?:^|\/)(?:\.|\.\.)$/.test(parts[1]);
    return origin + (resolved.join("/") || "/") + (directory && resolved.length > 1 ? "/" : "") + parts[2];
}

function coverUrl(value, base) {
    try { return absoluteUrl(value, base); } catch { return ""; }
}

function cleanText(value) {
    return String(value == null ? "" : value).replace(/\s+/g, " ").trim();
}

function encodeQuery(pairs) {
    const out = [];
    for (const [key, value] of pairs) {
        if (value == null || value === "") continue;
        out.push(encodeURIComponent(key) + "=" + encodeURIComponent(String(value)));
    }
    return out.join("&");
}

function randomSid() {
    const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
    let out = "";
    for (let i = 0; i < 24; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
}

// Reads the balanced {...} object that follows a marker in a script body.
function jsonAfter(text, marker) {
    const source = String(text || "");
    const at = source.indexOf(marker);
    if (at < 0) return null;
    let start = at + marker.length;
    while (start < source.length && /\s/.test(source[start])) start++;
    if (source[start] !== "{") return null;
    let depth = 0, inString = false, escaped = false;
    for (let i = start; i < source.length; i++) {
        const ch = source[i];
        if (inString) {
            if (escaped) escaped = false;
            else if (ch === "\\") escaped = true;
            else if (ch === '"') inString = false;
            continue;
        }
        if (ch === '"') inString = true;
        else if (ch === "{") depth++;
        else if (ch === "}") {
            depth--;
            if (depth === 0) return source.slice(start, i + 1);
        }
    }
    return null;
}

function base64ToBytes(text) {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let s = String(text == null ? "" : text).replace(/-/g, "+").replace(/_/g, "/").replace(/\s+/g, "");
    while (s.length % 4) s += "=";
    const out = [];
    for (let i = 0; i < s.length; i += 4) {
        const a = chars.indexOf(s[i]), b = chars.indexOf(s[i + 1]);
        const c = s[i + 2] === "=" ? -1 : chars.indexOf(s[i + 2]);
        const d = s[i + 3] === "=" ? -1 : chars.indexOf(s[i + 3]);
        if (a < 0 || b < 0) break;
        out.push((a << 2) | (b >> 4));
        if (c >= 0) {
            out.push(((b & 15) << 4) | (c >> 2));
            if (d >= 0) out.push(((c & 3) << 6) | d);
        }
    }
    return new Uint8Array(out);
}

function bytesToBase64(bytes) {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let out = "";
    for (let i = 0; i < bytes.length; i += 3) {
        const b0 = bytes[i], b1 = i + 1 < bytes.length ? bytes[i + 1] : 0, b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
        out += chars[b0 >> 2] + chars[((b0 & 3) << 4) | (b1 >> 4)];
        out += i + 1 < bytes.length ? chars[((b1 & 15) << 2) | (b2 >> 6)] : "=";
        out += i + 2 < bytes.length ? chars[b2 & 63] : "=";
    }
    return out;
}

function textToBase64(text) {
    const bytes = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i) & 255;
    return bytesToBase64(bytes);
}

function bytesToHex(bytes) {
    let out = "";
    for (let i = 0; i < bytes.length; i++) out += (bytes[i] < 16 ? "0" : "") + bytes[i].toString(16);
    return out;
}

// TVWiki's key7 endpoint returns a Level7-obfuscated 16-byte key; mirrors player.js decodeL7().
function decodeKey7(json) {
    const layers = {};
    for (const layer of json.layers || []) layers[layer.name] = layer;
    const data = base64ToBytes(json.encrypted_key);
    const mask = base64ToBytes(layers.final_encrypt.xor_mask);
    const lens = layers.decoy_shuffle.segment_lengths;
    let total = 0;
    for (const n of lens) total += n;
    const comb = new Uint8Array(total);
    for (let i = 0; i < total; i++) comb[i] = data[i] ^ mask[i % mask.length];
    const fin = [];
    let offset = 0;
    for (const n of lens) { fin.push(comb.subarray(offset, offset + n)); offset += n; }
    const chained = layers.decoy_shuffle.real_positions.map(p => fin[p]);
    let prev = base64ToBytes(layers.xor_chain.init_key);
    const noisy = [];
    for (const chunk of chained) {
        const next = new Uint8Array(chunk.length);
        for (let x = 0; x < chunk.length; x++) next[x] = chunk[x] ^ prev[x % prev.length];
        noisy.push(next);
        prev = chunk.subarray(0, Math.min(4, chunk.length));
    }
    const p1 = layers.segment_noise.perm, l3 = new Uint8Array(16);
    for (let i = 0; i < 16; i++) l3[p1[i]] = noisy[i][0];
    const rots = layers.bit_rotate.rotations, l2 = new Uint8Array(16);
    for (let i = 0; i < 16; i++) {
        const r = rots[i % rots.length] % 8, b = l3[i];
        l2[i] = ((b >>> r) | (b << (8 - r))) & 255;
    }
    const inv = base64ToBytes(layers.sbox.inverse_sbox), l1 = new Uint8Array(16);
    for (let i = 0; i < 16; i++) l1[i] = inv[l2[i]];
    const perm = layers.bit_interleave.perm, bits = new Array(128);
    for (let i = 0; i < 128; i++) bits[perm[i]] = (l1[i >> 3] >> (7 - (i & 7))) & 1;
    const key = new Uint8Array(16);
    for (let i = 0; i < 16; i++) {
        let v = 0;
        for (let k = 0; k < 8; k++) v = (v << 1) | bits[i * 8 + k];
        key[i] = v;
    }
    return key;
}

// Accepts either the raw 16-byte key or the JSON from /v/key7 (always obfuscated since 2026-12-25).
function keyFromBody(body) {
    const text = String(body == null ? "" : body);
    const trimmed = text.trim();
    if (trimmed.startsWith("{")) {
        try {
            const json = JSON.parse(trimmed);
            if (json && json.encrypted_key && Array.isArray(json.layers)) {
                const key = decodeKey7(json);
                if (key && key.length === 16) return key;
            }
        } catch { /* fall through */ }
        return null;
    }
    if (text.length === 16) {
        // Raw 16-byte key: Latin-1 (Mangayomi) keeps every byte; MOA's UTF-8 decode leaves U+FFFD, so let MOA fetch it itself.
        const key = new Uint8Array(16);
        for (let i = 0; i < 16; i++) {
            const code = text.charCodeAt(i);
            if (code > 255) return null;
            key[i] = code;
        }
        return key;
    }
    return null;
}

// MOA's inline HLS format: media playlist as a data: URL, AES key inlined as data:application/octet-stream.
function inlineHlsUrl(playlistText, keyBytes) {
    const keyUri = "data:application/octet-stream;base64," + bytesToBase64(keyBytes);
    const replaced = playlistText.replace(/(#EXT-X-KEY:[^\r\n]*\bURI=")([^"]+)(")/g, (all, pre, uri, post) => pre + keyUri + post);
    if (replaced === playlistText) return "";
    return "data:application/vnd.apple.mpegurl;base64," + textToBase64(replaced);
}

// Finds one cookie as "name=value" in the response's Set-Cookie header(s).
function setCookiePair(headers, name) {
    if (!headers) return "";
    let raw = headers["set-cookie"] || headers["Set-Cookie"] || "";
    if (Array.isArray(raw)) raw = raw.join("\n");
    raw = String(raw);
    const re = new RegExp("(?:^|[\\n,;]\\s*)" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "=([^;,\\s]+)", "i");
    const m = re.exec(raw);
    return m ? name + "=" + m[1] : "";
}

function parseMasterPlaylist(body, base) {
    const out = [], seen = new Set();
    const lines = String(body || "").split(/\r?\n/);
    let pending = null;
    for (const raw of lines) {
        const line = raw.trim();
        if (!line) continue;
        if (line.startsWith("#EXT-X-STREAM-INF:")) {
            const height = Number((/RESOLUTION=\d+x(\d+)/i.exec(line) || [])[1] || 0);
            const bandwidth = Number((/BANDWIDTH=(\d+)/i.exec(line) || [])[1] || 0);
            pending = { height, bandwidth };
            continue;
        }
        if (line.startsWith("#")) continue;
        if (!pending) continue;
        const url = absoluteUrl(line, base);
        if (url && !seen.has(url)) {
            seen.add(url);
            out.push({ url, height: pending.height, bandwidth: pending.bandwidth });
        }
        pending = null;
    }
    return out;
}

function episodeDate(value) {
    const text = cleanText(value);
    if (!text) return null;
    // The site lists Korean calendar dates (KST).
    const ms = /^\d{4}-\d{2}-\d{2}$/.test(text) ? Date.parse(text + "T00:00:00+09:00") : Date.parse(text);
    return Number.isFinite(ms) ? String(ms) : null;
}

function episodeName(episode) {
    const number = Number(episode && episode.number);
    const title = cleanText(episode && episode.title);
    if (!title) return Number.isFinite(number) ? `${number}\ud654` : "\uc5d0\ud53c\uc18c\ub4dc";
    if (!Number.isFinite(number)) return title;
    if (/^\d+(\.\d+)?$/.test(title)) return `${title}\ud654`;
    const escaped = String(episode.number).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const hasNumber = new RegExp(`(^|[^0-9])${escaped}(\\s*\ud654|[^0-9]|$)`).test(title);
    if (hasNumber) return title;
    return `${number}\ud654 - ${title}`;
}

class DefaultExtension extends MProvider {
    get supportsLatest() { return true; }

    // Seconds. Without it a stalled request has no limit and uses up the app's 40 s per call.
    get client() { return this._client || (this._client = new Client({ timeout: 15 })); }

    pref(key) { try { return String(new SharedPreferences().get(key) || "").trim(); } catch { return ""; } }

    get baseUrl() {
        const url = (this.pref("base_url") || this.source.baseUrl).replace(/\/+$/, "");
        if (!/^https?:\/\/[^\/\s?#@]+$/i.test(url))
            throw new Error("\uc0ac\uc774\ud2b8 \uc8fc\uc18c\ub294 \uacbd\ub85c\u00b7\ucffc\ub9ac\u00b7\uc778\uc99d \uc815\ubcf4 \uc5c6\ub294 http(s) \uc8fc\uc18c\ub85c \uc785\ub825\ud558\uc138\uc694.");
        return url;
    }

    getHeaders(url) {
        // The app passes the metadata baseUrl here; the base_url setting must win over it.
        const origin = /^https?:\/\/[^\/?#]+/i.exec(url || "")?.[0];
        return { "User-Agent": USER_AGENT, Referer: (!origin || origin === this.source.baseUrl ? this.baseUrl : origin) + "/" };
    }

    getSourcePreferences() {
        return [{
            key: "base_url",
            editTextPreference: {
                title: "\uc0ac\uc774\ud2b8 \uc8fc\uc18c",
                summary: "\ube44\uc6cc \ub450\uba74 \uae30\ubcf8 \uc8fc\uc18c(https://anilife01.tv)",
                value: "", dialogTitle: "\uc0ac\uc774\ud2b8 \uc8fc\uc18c",
                dialogMessage: "\uc608: https://anilife01.tv"
            }
        }];
    }

    apiHeaders(extra) {
        return Object.assign({
            "User-Agent": USER_AGENT,
            "Accept": "application/json",
            "Referer": this.baseUrl + "/"
        }, extra || {});
    }

    async httpGet(url, headers) {
        let last = null;
        for (let attempt = 0; attempt < 2; attempt++) {
            const res = await this.client.get(url, headers);
            if (res.statusCode >= 200 && res.statusCode < 300) return res;
            last = res;
            if (![408, 500, 502, 503, 504].includes(res.statusCode) || attempt === 1) break;
            await new Promise(r => setTimeout(r, 800));
        }
        throw new Error(`\uc694\uccad \uc2e4\ud328 (HTTP ${last ? last.statusCode : 0}).`);
    }

    async apiJson(path) {
        const url = absoluteUrl(path, this.baseUrl + "/");
        const res = await this.httpGet(url, this.apiHeaders());
        let data;
        try { data = JSON.parse(res.body); } catch { throw new Error("\uc0ac\uc774\ud2b8 \uc751\ub2f5\uc744 \ud574\uc11d\ud558\uc9c0 \ubabb\ud588\uc2b5\ub2c8\ub2e4."); }
        if (!data || typeof data !== "object") throw new Error("\uc0ac\uc774\ud2b8 \uc751\ub2f5\uc774 \uc62c\ubc14\ub974\uc9c0 \uc54a\uc2b5\ub2c8\ub2e4.");
        return data;
    }

    toPage(data) {
        const items = Array.isArray(data && data.items) ? data.items : [];
        const list = [], seen = new Set();
        for (const item of items) {
            const id = String(item && item.id != null ? item.id : "").trim();
            if (!/^\d+$/.test(id) || seen.has(id)) continue;
            const name = cleanText(item.title);
            if (!name) continue;
            seen.add(id);
            list.push({
                name,
                link: `/content/${id}`,
                imageUrl: coverUrl(item.image || item.bannerImage, this.baseUrl + "/")
            });
        }
        const pagination = (data && data.pagination) || {};
        const page = Number(pagination.page), pages = Number(pagination.pages);
        return { list, hasNextPage: list.length > 0 && Number.isFinite(page) && Number.isFinite(pages) && page < pages };
    }

    catalog(pairs) {
        const query = encodeQuery([["v", CATALOG_VERSION], ["limit", PAGE_LIMIT]].concat(pairs));
        return this.apiJson("/api/anime?" + query).then(data => this.toPage(data));
    }

    getPopular(page) {
        if (!Number.isInteger(page) || page < 1) throw new Error("\uc798\ubabb\ub41c \ud398\uc774\uc9c0 \ubc88\ud638\uc785\ub2c8\ub2e4.");
        return this.catalog([["page", page], ["sort", "popular"], ["scope", "popular"]]);
    }

    getLatestUpdates(page) {
        if (!Number.isInteger(page) || page < 1) throw new Error("\uc798\ubabb\ub41c \ud398\uc774\uc9c0 \ubc88\ud638\uc785\ub2c8\ub2e4.");
        return this.catalog([["page", page], ["sort", "latest"], ["scope", "updates"]]);
    }

    search(query, page, filters) {
        if (!Number.isInteger(page) || page < 1) throw new Error("\uc798\ubabb\ub41c \ud398\uc774\uc9c0 \ubc88\ud638\uc785\ub2c8\ub2e4.");
        const list = Array.isArray(filters) ? filters : [];
        const pick = type => list.find(f => f && f.type === type) || null;
        const selectValue = (type, fallback) => {
            const filter = pick(type);
            return filter && Array.isArray(filter.values) && filter.values[filter.state]
                ? String(filter.values[filter.state].value) : fallback;
        };
        const pairs = [
            ["page", page],
            ["sort", selectValue("sort", "latest")],
            ["q", cleanText(query)],
            ["year", selectValue("year", "")],
            ["status", selectValue("status", "")],
            ["day", selectValue("day", "")],
            ["format", selectValue("format", "")]
        ];
        const genreFilter = pick("genre");
        const genres = genreFilter && Array.isArray(genreFilter.state)
            ? genreFilter.state.filter(e => e && e.state === true && e.value).map(e => String(e.value)) : [];
        const queryParts = encodeQuery([["v", CATALOG_VERSION], ["limit", PAGE_LIMIT]].concat(pairs));
        // The server splits genre on raw commas, so encode each name and keep the comma.
        const genrePart = genres.length ? "&genre=" + genres.map(g => encodeURIComponent(g)).join(",") : "";
        return this.apiJson("/api/anime?" + queryParts + genrePart).then(data => this.toPage(data));
    }

    getFilterList() {
        const options = entries => entries.map(([value, label]) => ({ type_name: "SelectOption", name: label, value }));
        return [
            {
                type_name: "SelectFilter", type: "sort", name: "\uc815\ub82c", state: 0,
                values: options(SORTS.map(([value, label]) => [value, label]))
            },
            {
                type_name: "SelectFilter", type: "year", name: "\uc5f0\ub3c4", state: 0,
                values: options([["", "\uc804\uccb4"]].concat(YEARS.map(y => [String(y), `${y}\ub144`])))
            },
            {
                type_name: "SelectFilter", type: "status", name: "\uc0c1\ud0dc", state: 0,
                values: options([["", "\uc804\uccb4"]].concat(STATUSES.map(s => [s, s])))
            },
            {
                type_name: "SelectFilter", type: "day", name: "\uc694\uc77c", state: 0,
                values: options([["", "\uc804\uccb4"]].concat(DAYS.map(d => [d, d + "\uc694\uc77c"])))
            },
            {
                type_name: "SelectFilter", type: "format", name: "\uc720\ud615", state: 0,
                values: options([["", "\uc804\uccb4"]].concat(FORMATS.map(f => [f, f])))
            },
            {
                type_name: "GroupFilter", type: "genre", name: "\uc7a5\ub974",
                state: GENRES.map(g => ({ type_name: "CheckBox", name: g, value: g, state: false }))
            }
        ];
    }

    async getDetail(url) {
        const text = String(url || "").trim();
        const match = /\/(?:content|contents|anime)\/(\d+)(?:[/?#]|$)/.exec(text) || /^(\d+)$/.exec(text);
        if (!match) throw new Error("\uc798\ubabb\ub41c \uc791\ud488 \uc8fc\uc18c\uc785\ub2c8\ub2e4.");
        const id = match[1];
        const data = await this.apiJson(`/api/anime/${id}?v=${DETAIL_VERSION}`);
        const item = data && data.item;
        if (!item) throw new Error("\uc791\ud488 \uc815\ubcf4\ub97c \ucc3e\uc9c0 \ubabb\ud588\uc2b5\ub2c8\ub2e4.");
        const name = cleanText(item.title);
        if (!name) throw new Error("\uc791\ud488 \uc81c\ubaa9\uc744 \ucc3e\uc9c0 \ubabb\ud588\uc2b5\ub2c8\ub2e4.");
        const episodes = Array.isArray(item.episodes) ? item.episodes.slice() : [];
        const chapters = episodes.reverse().map(episode => {
            const key = String(episode && episode.key != null ? episode.key : (episode && episode.number != null ? episode.number : "")).trim();
            const playback = cleanText(episode && episode.playbackUrl) || `/api/playback/${id}/${encodeURIComponent(key)}`;
            return {
                name: episodeName(episode),
                url: playback,
                dateUpload: episodeDate(episode && episode.date),
                scanlator: null
            };
        });
        const genres = [];
        for (const value of [].concat(item.genres || [], item.tags || [])) {
            const g = cleanText(value);
            if (g && !genres.includes(g)) genres.push(g);
        }
        return {
            name,
            link: `/content/${id}`,
            imageUrl: coverUrl(item.image || item.bannerImage, this.baseUrl + "/"),
            description: String(item.description || "").trim(),
            author: cleanText(item.studio || item.director),
            artist: cleanText(item.director),
            genre: genres,
            status: STATUS_CODES[cleanText(item.status)] ?? 5,
            chapters
        };
    }

    // POST /api/playback/session -> token + __Secure-anl_play cookie, then GET the episode's playback JSON.
    async playback(episodeUrl) {
        const sessionUrl = absoluteUrl("/api/playback/session", this.baseUrl + "/");
        let lastError = "";
        for (let attempt = 0; attempt < 2; attempt++) {
            const sessionRes = await this.client.post(sessionUrl, this.apiHeaders({ "X-Anilife-Player": "1" }), "");
            let session = null;
            try { session = JSON.parse(sessionRes.body); } catch { session = null; }
            const token = session && typeof session.token === "string" ? session.token : "";
            if (sessionRes.statusCode < 200 || sessionRes.statusCode >= 300 || !token) {
                lastError = (session && session.error) || `\uc7ac\uc0dd \uc138\uc158\uc744 \ub9cc\ub4e4\uc9c0 \ubabb\ud588\uc2b5\ub2c8\ub2e4. (HTTP ${sessionRes.statusCode})`;
                continue;
            }
            const headers = this.apiHeaders({
                "X-Anilife-Playback": token,
                "X-Anilife-Delivery": "source-v1"
            });
            const cookie = setCookiePair(sessionRes.headers, "__Secure-anl_play");
            if (cookie) headers.Cookie = cookie;
            const res = await this.client.get(episodeUrl, headers);
            let data = null;
            try { data = JSON.parse(res.body); } catch { data = null; }
            if (res.statusCode >= 200 && res.statusCode < 300 && data && typeof data === "object") return data;
            lastError = (data && data.error) || `\uc7ac\uc0dd \uc815\ubcf4\ub97c \ubd88\ub7ec\uc624\uc9c0 \ubabb\ud588\uc2b5\ub2c8\ub2e4. (HTTP ${res.statusCode})`;
            if (res.statusCode !== 401 && res.statusCode !== 403) break;
        }
        throw new Error(lastError || "\uc7ac\uc0dd \uc815\ubcf4\ub97c \ubd88\ub7ec\uc624\uc9c0 \ubabb\ud588\uc2b5\ub2c8\ub2e4.");
    }

    async directVideos(info) {
        const masterUrl = absoluteUrl(info.videoUrl || info.backupUrl, this.baseUrl + "/");
        if (!masterUrl) throw new Error("\uc601\uc0c1 \uc8fc\uc18c\ub97c \ucc3e\uc9c0 \ubabb\ud588\uc2b5\ub2c8\ub2e4.");
        const headers = { "User-Agent": USER_AGENT, Referer: this.baseUrl + "/" };
        const subtitles = [];
        if (info.subtitleUrl) {
            const sub = coverUrl(info.subtitleUrl, masterUrl);
            if (sub) subtitles.push({ file: sub, label: "\ud55c\uad6d\uc5b4" });
        }
        let variants = [];
        try {
            const res = await this.client.get(masterUrl, headers);
            if (res.statusCode >= 200 && res.statusCode < 300) variants = parseMasterPlaylist(res.body, masterUrl);
        } catch { variants = []; }
        if (!variants.length) {
            return [{ url: masterUrl, originalUrl: masterUrl, quality: "\uc790\ub3d9 (HLS)", headers, subtitles }];
        }
        variants.sort((a, b) => (b.height || 0) - (a.height || 0) || (b.bandwidth || 0) - (a.bandwidth || 0));
        return variants.map((variant, index) => ({
            url: variant.url,
            originalUrl: variant.url,
            quality: variant.height ? `${variant.height}p` : `\ud654\uc9c8 ${index + 1}`,
            headers,
            subtitles
        }));
    }

    // tvwiki sources hand out a bunny-video.com player page; its HLS playlist is c.html?token=... (no .m3u8).
    async bunnyVideos(playerUrl) {
        const embedUrl = absoluteUrl(playerUrl, this.baseUrl + "/");
        const res = await this.httpGet(embedUrl, { "User-Agent": USER_AGENT, Referer: this.baseUrl + "/" });
        const blob = jsonAfter(res.body, "window.TVP_CONFIG=");
        if (!blob) throw new Error("\ud50c\ub808\uc774\uc5b4 \uc124\uc815\uc744 \ucc3e\uc9c0 \ubabb\ud588\uc2b5\ub2c8\ub2e4.");
        let cfg;
        try { cfg = JSON.parse(blob); } catch { throw new Error("\ud50c\ub808\uc774\uc5b4 \uc124\uc815\uc744 \ud574\uc11d\ud558\uc9c0 \ubabb\ud588\uc2b5\ub2c8\ub2e4."); }
        const src = absoluteUrl(String(cfg.src || ""), embedUrl);
        if (!src) throw new Error("\uc601\uc0c1 \uc8fc\uc18c\ub97c \ucc3e\uc9c0 \ubabb\ud588\uc2b5\ub2c8\ub2e4.");
        const register = cfg.iosOld;
        if (register && register.url && register.c && register.auth) {
            try {
                await this.client.post(absoluteUrl(register.url, embedUrl), {
                    "User-Agent": USER_AGENT,
                    "Content-Type": "application/json",
                    "Accept": "*/*",
                    "Origin": BUNNY_ORIGIN,
                    "Referer": BUNNY_ORIGIN + "/"
                }, { c: register.c, auth: register.auth, t: register.t });
            } catch { /* optional registration; the playlist still loads without it */ }
        }
        const sid = randomSid();
        let playlistUrl = src + (src.includes("?") ? "&" : "?") + "sid=" + sid;
        if (cfg.mode === "relay" && cfg.host) {
            const rest = src.replace(/^https?:\/\/[^/]+/i, "");
            playlistUrl = `${BUNNY_ORIGIN}/player-stream/${cfg.host}${rest}${rest.includes("?") ? "&" : "?"}sid=${sid}`;
        }
        const headers = { "User-Agent": USER_AGENT, Referer: BUNNY_ORIGIN + "/", Origin: BUNNY_ORIGIN };
        // The key7 endpoint now always returns a Level7 JSON key, so decode it here.
        let playlistText = "", keyBytes = null;
        try {
            const plRes = await this.client.get(playlistUrl, headers);
            const body = String(plRes.body || "");
            if (plRes.statusCode >= 200 && plRes.statusCode < 300 && body.trim().startsWith("#EXTM3U")) {
                playlistText = body;
                const keyMatch = /#EXT-X-KEY:[^\r\n]*\bMETHOD=AES-128[^\r\n]*\bURI="([^"]+)"/.exec(body);
                if (keyMatch) {
                    const keyUrl = absoluteUrl(keyMatch[1], playlistUrl);
                    const keyRes = await this.client.get(keyUrl, headers);
                    if (keyRes.statusCode >= 200 && keyRes.statusCode < 300) keyBytes = keyFromBody(keyRes.body);
                }
            }
        } catch { playlistText = ""; keyBytes = null; }
        if (typeof createHlsProxyUrl === "function") {
            // Mangayomi Glitch: local HLS proxy; X-Hls-Key supplies the decoded key (Glitch 0.9.219+).
            const proxyHeaders = Object.assign({}, headers);
            if (keyBytes) proxyHeaders["X-Hls-Key"] = bytesToHex(keyBytes);
            const proxied = await createHlsProxyUrl(playlistUrl, proxyHeaders);
            return [{ url: proxied ? String(proxied) : playlistUrl, originalUrl: playlistUrl, quality: "\uc790\ub3d9 (HLS)", headers, subtitles: [] }];
        }
        // MOA has no createHlsProxyUrl: inline the media playlist with the decoded key so MOA can serve both.
        if (keyBytes && playlistText && !/^#EXT-X-STREAM-INF:/m.test(playlistText)) {
            const inline = inlineHlsUrl(playlistText, keyBytes);
            if (inline && inline.length <= 699000) {
                return [{ url: inline, originalUrl: playlistUrl, quality: "\uc790\ub3d9 (HLS)", headers, subtitles: [] }];
            }
        }
        return [{ url: playlistUrl, originalUrl: playlistUrl, quality: "\uc790\ub3d9 (HLS)", headers, subtitles: [] }];
    }

    async getVideoList(url) {
        const episodeUrl = absoluteUrl(String(url || "").trim(), this.baseUrl + "/");
        if (!/\/api\/playback\/\d+\/[^/?#]+/i.test(episodeUrl)) throw new Error("\uc798\ubabb\ub41c \ud68c\ucc28 \uc8fc\uc18c\uc785\ub2c8\ub2e4.");
        const info = await this.playback(episodeUrl);
        if (info.videoUrl || info.backupUrl) return await this.directVideos(info);
        if (info.playerUrl) return await this.bunnyVideos(info.playerUrl);
        throw new Error("\uc7ac\uc0dd \uc8fc\uc18c\ub97c \ucc3e\uc9c0 \ubabb\ud588\uc2b5\ub2c8\ub2e4.");
    }
}
