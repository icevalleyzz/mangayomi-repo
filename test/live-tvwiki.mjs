// Live smoke test for the three tvwiki27.site sources. Run: node test/live-tvwiki.mjs
// Hits the real site with a small request budget.
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { parseHTML } from "linkedom";

const here = dirname(fileURLToPath(import.meta.url));
const BASE = "https://tvwiki27.site";

class LiveElement {
    constructor(el) { this.el = el; }
    get text() { return this.el ? (this.el.textContent || "") : ""; }
    attr(name) { return this.el ? (this.el.getAttribute(name) ?? "") : ""; }
    select(sel) { return this.el ? [...this.el.querySelectorAll(sel)].map(e => new LiveElement(e)) : []; }
    selectFirst(sel) { return new LiveElement(this.el ? this.el.querySelector(sel) : null); }
}
class LiveDocument {
    constructor(html) { this.document = parseHTML(String(html)).document; }
    select(sel) { return [...this.document.querySelectorAll(sel)].map(e => new LiveElement(e)); }
    selectFirst(sel) { return new LiveElement(this.document.querySelector(sel)); }
    get text() { return this.document.body ? this.document.body.textContent : ""; }
}
class NodeClient {
    async request(method, url, headers, body) {
        const init = { method, headers: { ...(headers || {}) } };
        if (body !== undefined && method !== "GET") init.body = typeof body === "string" ? body : JSON.stringify(body);
        const res = await fetch(url, init);
        const text = await res.text();
        const h = {};
        for (const [k, v] of res.headers) h[k.toLowerCase()] = v;
        return { statusCode: res.status, body: text, headers: h };
    }
    get(url, headers) { return this.request("GET", url, headers); }
    post(url, headers, body) { return this.request("POST", url, headers, body); }
}

const plain = x => JSON.parse(JSON.stringify(x));

async function checkVideos(ext, chapterUrl) {
    const videos = plain(await ext.getVideoList(chapterUrl));
    for (const v of videos) {
        const res = await fetch(v.originalUrl, { headers: v.headers });
        const text = await res.text();
        const key = /URI="([^"]+)"/.exec(text);
        let keyInfo = "no-key";
        if (key) {
            const kr = await fetch(new URL(key[1], v.originalUrl).href, { headers: v.headers });
            keyInfo = `key ${kr.status} ${(await kr.arrayBuffer()).byteLength}B`;
        }
        const seg = text.split(/\r?\n/).find(l => /^https?:\/\//.test(l));
        let segInfo = "no-seg";
        if (seg) {
            const sr = await fetch(seg, { headers: v.headers });
            segInfo = `seg ${sr.status} ${sr.headers.get("content-type")} ${(await sr.arrayBuffer()).byteLength}B`;
        }
        console.log("   playlist", res.status, text.slice(0, 10).replace(/\n/g, " "), "|", keyInfo, "|", segInfo);
    }
}

const files = ["tvwiki_anime.js", "tvwiki_movie.js", "tvwiki_drama.js"];
for (const file of files) {
    const source = readFileSync(join(here, "..", "src", "anime", file), "utf8");
    const ctx = vm.createContext({
        MProvider: class { get source() { return { baseUrl: BASE, apiUrl: "", name: "tvwiki", lang: "ko" }; } },
        SharedPreferences: class { get() { return undefined; } getString(k, d) { return d; } setString() {} },
        Document: LiveDocument,
        Client: NodeClient,
        createHlsProxyUrl: async (url) => url,
        setTimeout: (fn) => { fn(); return 0; },
        console
    });
    vm.runInContext(source + "\nthis.Ext = DefaultExtension;", ctx);
    const ext = new ctx.Ext();
    const meta = /"name": "([^"]+)"/.exec(source)[1];
    console.log("=====", file, meta);

    const popular = plain(await ext.getPopular(1));
    console.log(" popular:", popular.list.length, "hasNext", popular.hasNextPage, "|", popular.list[0]);
    const latest = plain(await ext.getLatestUpdates(1));
    console.log(" latest:", latest.list.length, "hasNext", latest.hasNextPage, "|", latest.list[0]);
    const found = plain(await ext.search("주술", 1, []));
    console.log(" search:", found.list.length, found.hasNextPage, found.list.slice(0, 3).map(x => x.name));
    const empty = plain(await ext.search("zzzzzzqqq", 1, []));
    console.log(" search empty:", empty.list.length, empty.hasNextPage);

    const detail = plain(await ext.getDetail(latest.list[0].link));
    console.log(" detail:", detail.name, "| status", detail.status, "| genres", detail.genre, "| eps", detail.chapters.length, "| first", detail.chapters[0].name);
    const detail2 = plain(await ext.getDetail(popular.list[0].link));
    console.log(" detail2:", detail2.name, "| eps", detail2.chapters.length);

    const chapter = detail.chapters[detail.chapters.length - 1];
    console.log(" video:", chapter.name, chapter.url);
    await checkVideos(ext, chapter.url);
}
