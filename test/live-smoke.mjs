// Live smoke test against anilife01.tv. Run: node test/live-smoke.mjs
// Not part of the offline check; hits the real site with a small request budget.
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(here, "..", "src", "anime", "anilife.js"), "utf8");
const BASE = "https://anilife01.tv";
const proxyCalls = [];

class NodeClient {
    async request(method, url, headers, body) {
        const init = { method, headers: { ...(headers || {}) } };
        if (body !== undefined && method !== "GET") {
            init.body = typeof body === "string" ? body : JSON.stringify(body);
        }
        const res = await fetch(url, init);
        const text = await res.text();
        const h = {};
        for (const [k, v] of res.headers) h[k.toLowerCase()] = v;
        if (typeof res.headers.getSetCookie === "function") {
            const cookies = res.headers.getSetCookie();
            if (cookies.length) h["set-cookie"] = cookies;
        }
        return { statusCode: res.status, body: text, headers: h };
    }
    get(url, headers) { return this.request("GET", url, headers); }
    post(url, headers, body) { return this.request("POST", url, headers, body); }
}

const ctx = vm.createContext({
    MProvider: class { get source() { return { baseUrl: BASE, apiUrl: "", name: "애니라이프", lang: "ko" }; } },
    SharedPreferences: class { get() { return undefined; } getString(k, d) { return d; } setString() {} },
    Client: NodeClient,
    createHlsProxyUrl: async (url, headers) => { proxyCalls.push({ url, headers }); return url; },
    setTimeout: (fn) => { fn(); return 0; },
    console
});
vm.runInContext(source + "\nthis.Ext = DefaultExtension;", ctx);
const ext = new ctx.Ext();
const plain = x => JSON.parse(JSON.stringify(x));

const popular = plain(await ext.getPopular(1));
console.log("popular:", popular.list.length, popular.hasNextPage, popular.list[0]);
const latest = plain(await ext.getLatestUpdates(1));
console.log("latest:", latest.list.length, latest.hasNextPage, latest.list[0]);
const found = plain(await ext.search("주술", 1, []));
console.log("search:", found.list.length, found.list.map(x => x.name).slice(0, 3));

const d1 = plain(await ext.getDetail("/content/21596"));
console.log("detail tvwiki:", d1.name, d1.status, d1.chapters.length, d1.chapters[0]);
const d2 = plain(await ext.getDetail("/content/3669"));
console.log("detail direct:", d2.name, d2.status, d2.chapters.length, d2.chapters[0]);

async function checkVideos(label, chapterUrl) {
    const videos = plain(await ext.getVideoList(chapterUrl));
    console.log(label, "videos:", videos.map(v => ({ q: v.quality, url: v.url.slice(0, 90), subs: v.subtitles.length })));
    for (const v of videos) {
        const res = await fetch(v.originalUrl, { headers: v.headers });
        const text = await res.text();
        console.log("  playlist", res.status, text.slice(0, 40).replace(/\n/g, " | "), "key:", (text.match(/#EXT-X-KEY[^\n]*/) || [""])[0].slice(0, 80));
        const key = /URI="([^"]+)"/.exec(text);
        if (key) {
            const keyUrl = new URL(key[1], v.originalUrl).href;
            const kr = await fetch(keyUrl, { headers: v.headers });
            const kb = Buffer.from(await kr.arrayBuffer());
            console.log("  key", kr.status, kb.length, "bytes");
        }
        const seg = text.split(/\r?\n/).find(l => /^https?:\/\//.test(l));
        if (seg) {
            try {
                const sr = await fetch(seg, { headers: v.headers });
                console.log("  segment", sr.status, sr.headers.get("content-type"), (await sr.arrayBuffer()).byteLength);
            } catch (e) { console.log("  segment error", e.message); }
        }
    }
}

const tv = d1.chapters.find(c => c.name.includes("1화")) || d1.chapters[d1.chapters.length - 1];
await checkVideos("tvwiki ep1", tv.url);
await checkVideos("direct ep1", d2.chapters[d2.chapters.length - 1].url);
