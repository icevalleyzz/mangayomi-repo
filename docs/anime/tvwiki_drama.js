const mangayomiSources = [{
    "id": 1703834777,
    "name": "\ud2f0\ube44\uc704\ud0a4 \ub4dc\ub77c\ub9c8",
    "lang": "ko",
    "baseUrl": "https://tvwiki27.site",
    "iconUrl": "https://example.com/icon/tvwiki_drama.png",
    "version": "1.0.2",
    "sourceCodeLanguage": 1,
    "itemType": 1,
    "isManga": false,
    "isNsfw": false,
    "notes": "\uc0ac\uc774\ud2b8 \uc8fc\uc18c\uac00 \ubc14\ub00c\uba74 \uc18c\uc2a4 \uc124\uc815\uc758 \uc0ac\uc774\ud2b8 \uc8fc\uc18c\ub97c \ubcc0\uacbd\ud558\uc138\uc694."
}
];

const USER_AGENT = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const BUNNY_ORIGIN = "https://bunny-video.com";
// Boards grouped under this source: [board path, label].
const BOARDS = [["drama","\ub4dc\ub77c\ub9c8"],["world","\ud574\uc678\ub4dc\ub77c\ub9c8"],["short_drama","\uc20f\ud3fc \ub4dc\ub77c\ub9c8"],["old_drama","\ucd94\uc5b5\uc758 \ub4dc\ub77c\ub9c8"]];
const MOVIE_BOARDS = ["movie", "kor_movie", "ani_movie"];
// Listing sort values: [sst query value, label]. The first entry is the default.
const SORTS = [["subidx", "\ucd5c\uc2e0\uc21c"], ["wr_datetime", "\ucd5c\uadfc \ub4f1\ub85d\uc21c"], ["wr_hit", "\uc870\ud68c\uc218\uc21c"], ["wr_good", "\uc88b\uc544\uc694\uc21c"]];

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

function randomSid() {
    const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
    let out = "";
    for (let i = 0; i < 24; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
}

function parseQuery(text) {
    const out = {};
    for (const part of String(text || "").split("&")) {
        if (!part) continue;
        const at = part.indexOf("=");
        const key = decodeURIComponent((at < 0 ? part : part.slice(0, at)).replace(/\+/g, " "));
        const value = at < 0 ? "" : decodeURIComponent(part.slice(at + 1).replace(/\+/g, " "));
        out[key] = value;
    }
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

function pageFromHref(href) {
    const m = /[?&]page=(\d+)/.exec(String(href || ""));
    return m ? Number(m[1]) : 0;
}

function workTitle(doc) {
    let name = cleanText(doc.selectFirst("#bo_v_movinfo h3").text).replace(/\s*\uc6d0\uc81c\s*:.*$/i, "").trim();
    if (name) return name;
    const og = cleanText(doc.selectFirst('meta[property="og:title"]').attr("content"));
    name = og.replace(/\s*\ub2e4\uc2dc\ubcf4\uae30\s*-\s*\ud2f0\ube44\uc704\ud0a4\s*$/, "").replace(/\s*\ub2e4\uc2dc\ubcf4\uae30\s*$/, "").trim();
    if (name) return name;
    return cleanText(doc.selectFirst("title").text).replace(/\s*\ub2e4\uc2dc\ubcf4\uae30\s*-\s*\ud2f0\ube44\uc704\ud0a4\s*$/, "").replace(/\s*\ub2e4\uc2dc\ubcf4\uae30\s*$/, "").trim();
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
                summary: "\ube44\uc6cc \ub450\uba74 \uae30\ubcf8 \uc8fc\uc18c(https://tvwiki27.site)",
                value: "", dialogTitle: "\uc0ac\uc774\ud2b8 \uc8fc\uc18c",
                dialogMessage: "\uc608: https://tvwiki27.site"
            }
        }];
    }

    pageHeaders(accept) {
        return { "User-Agent": USER_AGENT, "Accept": accept, "Referer": this.baseUrl + "/" };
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

    sortValue(filters) {
        const list = Array.isArray(filters) ? filters : [];
        const filter = list.find(f => f && f.type === "sort");
        return filter && Array.isArray(filter.values) && filter.values[filter.state]
            ? String(filter.values[filter.state].value) : "subidx";
    }

    cards(doc, pageUrl, board) {
        const list = [], seen = new Set();
        const pattern = new RegExp("^(?:https?://[^/]+)?/" + board + "/(\\d+)(?:/\\d+)?(?:[?#]|$)");
        for (const box of doc.select("#list_type .box")) {
            const anchor = box.selectFirst("a.title2");
            const id = (pattern.exec(String(anchor.attr("href") || "").trim()) || [])[1];
            if (!id || seen.has(id)) continue;
            const name = cleanText(anchor.text);
            if (!name) continue;
            seen.add(id);
            const img = box.selectFirst("img");
            const src = String(img.attr("data-src") || img.attr("src") || "").trim();
            list.push({ name, link: `/${board}/${id}`, imageUrl: coverUrl(src, pageUrl) });
        }
        return list;
    }

    async boardPage(board, sst, page) {
        const url = `${this.baseUrl}/${board}?&sst=${encodeURIComponent(sst)}&page=${page}`;
        const res = await this.httpGet(url, this.pageHeaders("text/html,application/xhtml+xml"));
        return { url, doc: new Document(res.body) };
    }

    async listing(sst, page) {
        if (!Number.isInteger(page) || page < 1) throw new Error("\uc798\ubabb\ub41c \ud398\uc774\uc9c0 \ubc88\ud638\uc785\ub2c8\ub2e4.");
        const results = await Promise.all(BOARDS.map(b => this.boardPage(b[0], sst, page).catch(() => null)));
        if (!results.some(Boolean)) throw new Error("\ubaa9\ub85d\uc744 \ubd88\ub7ec\uc624\uc9c0 \ubabb\ud588\uc2b5\ub2c8\ub2e4.");
        const list = [], seen = new Set();
        let hasNextPage = false;
        for (let i = 0; i < BOARDS.length; i++) {
            const result = results[i];
            if (!result) continue;
            const cards = this.cards(result.doc, result.url, BOARDS[i][0]);
            for (const card of cards) {
                if (seen.has(card.link)) continue;
                seen.add(card.link);
                list.push(card);
            }
            const maxPage = pageFromHref(result.doc.selectFirst("a.pg_page.pg_end").attr("href")) || page;
            if (cards.length > 0 && page < maxPage) hasNextPage = true;
        }
        return { list, hasNextPage };
    }

    getPopular(page) { return this.listing("wr_hit", page); }
    getLatestUpdates(page) { return this.listing("subidx", page); }

    async searchBoard(board, query, sst, page) {
        const searchSst = sst === "subidx" ? "subIdx" : sst;
        const url = `${this.baseUrl}/bbs/search.php?ajax=1&stx=${encodeURIComponent(query)}&sst=${encodeURIComponent(searchSst)}&page=${page}&onetable=${encodeURIComponent(board)}`;
        const res = await this.httpGet(url, {
            "User-Agent": USER_AGENT, "Accept": "application/json", "X-Requested-With": "XMLHttpRequest",
            "Referer": this.baseUrl + "/search"
        });
        try { return JSON.parse(res.body); } catch { throw new Error("\uac80\uc0c9 \uacb0\uacfc\ub97c \ud574\uc11d\ud558\uc9c0 \ubabb\ud588\uc2b5\ub2c8\ub2e4."); }
    }

    search(query, page, filters) {
        if (!Number.isInteger(page) || page < 1) throw new Error("\uc798\ubabb\ub41c \ud398\uc774\uc9c0 \ubc88\ud638\uc785\ub2c8\ub2e4.");
        const q = cleanText(query);
        const sst = this.sortValue(filters);
        if (!q) return this.listing(sst, page);
        return Promise.all(BOARDS.map(b => this.searchBoard(b[0], q, sst, page).catch(() => null))).then(results => {
            if (!results.some(Boolean)) throw new Error("\uac80\uc0c9 \uacb0\uacfc\ub97c \ubd88\ub7ec\uc624\uc9c0 \ubabb\ud588\uc2b5\ub2c8\ub2e4.");
            const list = [], seen = new Set();
            let hasNextPage = false;
            for (const data of results) {
                if (!data) continue;
                const rows = Array.isArray(data.list) ? data.list : [];
                for (const row of rows) {
                    const href = String(row && row.href || "").trim().split("#")[0];
                    const name = cleanText(row && row.wr_subject);
                    if (!href || !name || seen.has(href)) continue;
                    seen.add(href);
                    list.push({ name, link: href, imageUrl: coverUrl(row.img, this.baseUrl + "/") });
                }
                if (rows.length > 0 && Number(data.total_page) > page) hasNextPage = true;
            }
            return { list, hasNextPage };
        });
    }

    getFilterList() {
        return [{
            type_name: "SelectFilter", type: "sort", name: "\uc815\ub82c", state: 0,
            values: SORTS.map(([value, label]) => ({ type_name: "SelectOption", name: label, value }))
        }];
    }

    async getDetail(url) {
        const text = String(url || "").trim();
        const match = /\/([a-z_]+)\/(\d+)(?:[/?#]|$)/.exec(text) || /^([a-z_]+)\/(\d+)$/.exec(text);
        if (!match) throw new Error("\uc798\ubabb\ub41c \uc791\ud488 \uc8fc\uc18c\uc785\ub2c8\ub2e4.");
        const board = match[1], id = match[2];
        const pageUrl = `${this.baseUrl}/${board}/${id}`;
        const res = await this.httpGet(pageUrl, this.pageHeaders("text/html,application/xhtml+xml"));
        const doc = new Document(res.body);
        const name = workTitle(doc);
        if (!name) throw new Error("\uc791\ud488 \uc81c\ubaa9\uc744 \ucc3e\uc9c0 \ubabb\ud588\uc2b5\ub2c8\ub2e4.");

        const chapters = [], seen = new Set();
        for (const li of doc.select("#other_list li.searchText")) {
            const epIdx = String(li.attr("data-ep-idx") || "").trim();
            if (!/^\d+$/.test(epIdx) || seen.has(epIdx)) continue;
            seen.add(epIdx);
            const title = cleanText(li.selectFirst("a.title").text) || `\uc5d0\ud53c\uc18c\ub4dc ${epIdx}`;
            let thumb = String(li.selectFirst("img").attr("data-src") || li.selectFirst("img").attr("data-original") || li.selectFirst("img").attr("src") || "").trim();
            if (/lazyloader\.svg/i.test(thumb)) thumb = "";
            const synopsis = cleanText(li.selectFirst("p").text);
            const chapter = {
                name: title,
                url: `/bbs/get_episode.php?bo_table=${encodeURIComponent(board)}&wr_id=${encodeURIComponent(id)}&ep_idx=${encodeURIComponent(epIdx)}`,
                dateUpload: null,
                scanlator: null
            };
            if (thumb) chapter.thumbnailUrl = coverUrl(thumb, this.baseUrl + "/");
            if (synopsis && !/^\ub4f1\ub85d\ub41c \uc904\uac70\ub9ac\uac00 \uc5c6\uc2b5\ub2c8\ub2e4\.?$/.test(synopsis)) chapter.description = synopsis;
            chapters.push(chapter);
        }
        if (!chapters.length) throw new Error("\ud68c\ucc28 \ubaa9\ub85d\uc744 \ucc3e\uc9c0 \ubabb\ud588\uc2b5\ub2c8\ub2e4.");

        let description = String(doc.selectFirst("#bo_v_con").text || "").trim();
        if (/^(\ub4f1\ub85d\ub41c \uc904\uac70\ub9ac\uac00 \uc5c6\uc2b5\ub2c8\ub2e4\.?|\ucd94\uac00\uc608\uc815)$/.test(description)) description = "";
        const genres = [];
        for (const a of doc.select("dl.tags dd a")) {
            const genre = cleanText(a.text);
            if (!genre || genre === "\ud2b8\ub808\uc77c\ub7ec \ubcf4\uae30" || /youtube\.com/i.test(String(a.attr("href") || ""))) continue;
            if (!genres.includes(genre)) genres.push(genre);
        }
        return {
            name,
            link: `/${board}/${id}`,
            imageUrl: coverUrl(doc.selectFirst("#bo_v_poster img").attr("src"), pageUrl),
            description,
            author: "",
            artist: "",
            genre: genres,
            status: MOVIE_BOARDS.includes(board) ? 1 : 5,
            chapters
        };
    }

    // create_session.php -> bunny-video.com player page -> TVP_CONFIG. Retries once on a transient 400.
    async playerConfig(sessionData, episodePage) {
        const createUrl = `${this.baseUrl}/api/create_session.php`;
        let lastError = "";
        for (let attempt = 0; attempt < 2; attempt++) {
            try {
                const sessionRes = await this.client.post(createUrl, {
                    "User-Agent": USER_AGENT,
                    "Content-Type": "application/json",
                    "Accept": "application/json",
                    "Origin": this.baseUrl,
                    "Referer": episodePage
                }, sessionData);
                let session = null;
                try { session = JSON.parse(sessionRes.body); } catch { session = null; }
                if (!session || !session.success || !session.player_url) {
                    lastError = (session && session.error) || `\uc7ac\uc0dd \uc138\uc158\uc744 \ub9cc\ub4e4\uc9c0 \ubabb\ud588\uc2b5\ub2c8\ub2e4. (HTTP ${sessionRes.statusCode})`;
                    continue;
                }
                const playerUrl = String(session.player_url) + "?t=" + encodeURIComponent(session.t) + "&sig=" + encodeURIComponent(session.sig);
                const playerRes = await this.httpGet(playerUrl, { "User-Agent": USER_AGENT, "Referer": this.baseUrl + "/" });
                const blob = jsonAfter(playerRes.body, "window.TVP_CONFIG=");
                if (!blob) { lastError = "\ud50c\ub808\uc774\uc5b4 \uc124\uc815\uc744 \ucc3e\uc9c0 \ubabb\ud588\uc2b5\ub2c8\ub2e4."; continue; }
                let cfg;
                try { cfg = JSON.parse(blob); } catch { lastError = "\ud50c\ub808\uc774\uc5b4 \uc124\uc815\uc744 \ud574\uc11d\ud558\uc9c0 \ubabb\ud588\uc2b5\ub2c8\ub2e4."; continue; }
                return { cfg, playerUrl };
            } catch (e) {
                lastError = String(e && e.message || e);
            }
        }
        throw new Error(lastError || "\uc7ac\uc0dd \uc815\ubcf4\ub97c \ubd88\ub7ec\uc624\uc9c0 \ubabb\ud588\uc2b5\ub2c8\ub2e4.");
    }

    // tvwiki hands out a bunny-video.com player whose HLS playlist is c.html?token=... (no .m3u8).
    async bunnyVideos(cfg, playerUrl) {
        const src = absoluteUrl(String(cfg.src || ""), playerUrl);
        if (!src) throw new Error("\uc601\uc0c1 \uc8fc\uc18c\ub97c \ucc3e\uc9c0 \ubabb\ud588\uc2b5\ub2c8\ub2e4.");
        const register = cfg.iosOld;
        if (register && register.url && register.c && register.auth) {
            try {
                await this.client.post(absoluteUrl(register.url, playerUrl), {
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
        const headers = { "User-Agent": USER_AGENT, "Referer": BUNNY_ORIGIN + "/", "Origin": BUNNY_ORIGIN };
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
        let params = null;
        const queryMatch = /\/bbs\/get_episode\.php\?([^#]*)/i.exec(episodeUrl);
        if (queryMatch) {
            params = parseQuery(queryMatch[1]);
        } else {
            const pageMatch = /\/([a-z_]+)\/(\d+)\/(\d+)(?:[/?#]|$)/i.exec(episodeUrl);
            if (!pageMatch) throw new Error("\uc798\ubabb\ub41c \ud68c\ucc28 \uc8fc\uc18c\uc785\ub2c8\ub2e4.");
            params = { bo_table: pageMatch[1], wr_id: pageMatch[2], ep_idx: pageMatch[3] };
        }
        const board = String(params.bo_table || ""), id = String(params.wr_id || ""), epIdx = String(params.ep_idx || "");
        if (!/^[a-z_]+$/.test(board) || !/^\d+$/.test(id) || !/^\d+$/.test(epIdx)) throw new Error("\uc798\ubabb\ub41c \ud68c\ucc28 \uc8fc\uc18c\uc785\ub2c8\ub2e4.");

        const episodePage = `${this.baseUrl}/${board}/${id}/${epIdx}`;
        const epUrl = `${this.baseUrl}/bbs/get_episode.php?bo_table=${encodeURIComponent(board)}&wr_id=${encodeURIComponent(id)}&ep_idx=${encodeURIComponent(epIdx)}`;
        const epRes = await this.httpGet(epUrl, {
            "User-Agent": USER_AGENT, "Accept": "application/json", "X-Requested-With": "XMLHttpRequest", "Referer": episodePage
        });
        let epData = null;
        try { epData = JSON.parse(epRes.body); } catch { epData = null; }
        const sessionData = epData && epData.success && epData.episode && epData.episode.session_data1;
        if (!sessionData) throw new Error("\uc7ac\uc0dd \uc815\ubcf4\ub97c \ucc3e\uc9c0 \ubabb\ud588\uc2b5\ub2c8\ub2e4.");
        const resolved = await this.playerConfig(sessionData, episodePage);
        return await this.bunnyVideos(resolved.cfg, resolved.playerUrl);
    }
}
