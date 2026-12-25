// Offline check for src/anime/anilife.js. Run: node test/check-anilife.mjs
// Uses fake Client / SharedPreferences / createHlsProxyUrl; it does not certify the app bridge.
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const sourcePath = process.argv[2] || join(here, "..", "src", "anime", "anilife.js");
const source = readFileSync(sourcePath, "utf8");

const BASE = "https://anilife01.tv";
const UA_RE = /^Mozilla\/5\.0 /;

let requests = [];
let handlers = [];
let prefs = {};
let prefsThrow = false;
let proxyCalls = [];
let proxyResult = "http://127.0.0.1:9999/hls/1";

function json(status, body, headers = {}) {
    return { statusCode: status, body: typeof body === "string" ? body : JSON.stringify(body), headers };
}

function add(method, test, reply) {
    handlers.push({ method, test, reply });
}

const ctx = vm.createContext({
    MProvider: class { get source() { return { baseUrl: BASE, apiUrl: "", name: "애니라이프", lang: "ko" }; } },
    SharedPreferences: class {
        get(key) {
            if (prefsThrow) throw new Error("Bad state: Error when getting source preference: " + key);
            return prefs[key];
        }
        getString(k, d) { return d; }
        setString() {}
    },
    Client: class {
        async get(url, headers) {
            requests.push({ method: "GET", url, headers: { ...(headers || {}) } });
            return dispatch("GET", url);
        }
        async post(url, headers, body) {
            requests.push({ method: "POST", url, headers: { ...(headers || {}) }, body });
            return dispatch("POST", url);
        }
    },
    createHlsProxyUrl: async (url, headers) => {
        proxyCalls.push({ url, headers: { ...(headers || {}) } });
        return proxyResult;
    },
    setTimeout: (fn) => { fn(); return 0; },
    sendMessage: async () => "",
    console
});

function dispatch(method, url) {
    for (const h of handlers) {
        if (h.method !== method) continue;
        if (h.test instanceof RegExp ? h.test.test(url) : h.test === url) {
            return typeof h.reply === "function" ? h.reply(url) : h.reply;
        }
    }
    throw new Error(`No fake handler for ${method} ${url}`);
}

vm.runInContext(source + "\nthis.Ext = DefaultExtension; this.Sources = mangayomiSources;", ctx);

function reset() {
    requests = [];
    handlers = [];
    prefs = {};
    prefsThrow = false;
    proxyCalls = [];
    proxyResult = "http://127.0.0.1:9999/hls/1";
}

function last(method) {
    const found = requests.filter(r => r.method === method);
    assert.ok(found.length, `expected a ${method} request`);
    return found.at(-1);
}

const card = (id, title, image) => ({ id, title, image, bannerImage: image });

// ---------------------------------------------------------------- metadata
{
    const meta = JSON.parse(JSON.stringify(ctx.Sources));
    assert.equal(meta.length, 1);
    const m = meta[0];
    assert.equal(m.itemType, 1);
    assert.equal(m.isManga, false);
    assert.equal(m.lang, "ko");
    assert.equal(m.baseUrl, "https://anilife01.tv");
    assert.match(m.version, /^\d+\.\d+\.\d+$/);
    assert.ok(Number.isInteger(m.id) && m.id > 0 && m.id < 2 ** 31);
    assert.equal(m.sourceCodeLanguage, 1);
    assert.match(m.iconUrl, /^https?:\/\//);
    console.log("metadata ok");
}

// ------------------------------------------------- install-time getHeaders
{
    reset();
    prefsThrow = true;
    const ext = new ctx.Ext();
    assert.deepEqual(JSON.parse(JSON.stringify(ext.getHeaders(BASE))), {
        "User-Agent": ext.getHeaders(BASE)["User-Agent"],
        Referer: BASE + "/"
    });
    assert.match(ext.getHeaders(BASE)["User-Agent"], UA_RE);
    const prefsList = JSON.parse(JSON.stringify(ext.getSourcePreferences()));
    assert.equal(prefsList[0].key, "base_url");
    assert.ok(prefsList[0].editTextPreference);
    console.log("install-time headers/preferences ok");
}

// ---------------------------------------------------------------- popular
{
    reset();
    add("GET", /\/api\/anime\?/, json(200, {
        items: [card("21596", "드림랜드 (Dreamland)", "https://api7.tvapi10.site/a.webp"),
            card("21596", "duplicate", "https://api7.tvapi10.site/a.webp"),
            card("3669", "주술회전 3기 -사멸회유-", "https://api7.tvapi10.site/b.webp"),
            card("x", "bad id", ""), card("11008", "   ", "")],
        pagination: { page: 1, limit: 24, total: 50, pages: 3 }
    }));
    const ext = new ctx.Ext();
    const page = JSON.parse(JSON.stringify(await ext.getPopular(1)));
    const req = last("GET");
    assert.equal(req.url, BASE + "/api/anime?v=catalog-media-2&limit=24&page=1&sort=popular&scope=popular");
    assert.match(req.headers["User-Agent"], UA_RE);
    assert.equal(req.headers.Referer, BASE + "/");
    assert.equal(req.headers.Accept, "application/json");
    assert.deepEqual(page, {
        list: [
            { name: "드림랜드 (Dreamland)", link: "/content/21596", imageUrl: "https://api7.tvapi10.site/a.webp" },
            { name: "주술회전 3기 -사멸회유-", link: "/content/3669", imageUrl: "https://api7.tvapi10.site/b.webp" }
        ],
        hasNextPage: true
    });
    console.log("popular ok");
}

// ---------------------------------------------------------------- latest
{
    reset();
    add("GET", /\/api\/anime\?/, json(200, {
        items: [card("1", "A", "https://cdn/a.jpg")],
        pagination: { page: 3, limit: 24, total: 50, pages: 3 }
    }));
    const ext = new ctx.Ext();
    const page = JSON.parse(JSON.stringify(await ext.getLatestUpdates(3)));
    assert.equal(last("GET").url, BASE + "/api/anime?v=catalog-media-2&limit=24&page=3&sort=latest&scope=updates");
    assert.equal(page.hasNextPage, false);

    handlers = [];
    add("GET", /\/api\/anime\?/, json(200, { items: [], pagination: { page: 1, limit: 24, total: 0, pages: 1 } }));
    const empty = JSON.parse(JSON.stringify(await ext.getPopular(1)));
    assert.deepEqual(empty, { list: [], hasNextPage: false });
    console.log("latest/empty ok");
}

// ---------------------------------------------------------------- search
{
    reset();
    add("GET", /\/api\/anime\?/, json(200, { items: [], pagination: { page: 1, pages: 1 } }));
    const ext = new ctx.Ext();
    await ext.search(" 주술 ", 1, []);
    assert.equal(last("GET").url, BASE + "/api/anime?v=catalog-media-2&limit=24&page=1&sort=latest&q=%EC%A3%BC%EC%88%A0");

    const filters = ext.getFilterList();
    assert.ok(Array.isArray(filters) && filters.length === 6);
    // every filter entry must be well formed for the app's parser
    for (const f of filters) {
        assert.equal(typeof f.type_name, "string");
        assert.equal(typeof f.type, "string");
        if (f.type_name === "SelectFilter") {
            assert.ok(Array.isArray(f.values) && f.values.length > 0);
            assert.equal(f.values[0].type_name, "SelectOption");
            assert.equal(typeof f.values[0].name, "string");
            assert.equal(typeof f.values[0].value, "string");
        }
        if (f.type_name === "GroupFilter") {
            assert.ok(Array.isArray(f.state) && f.state.length === 40);
            for (const e of f.state) {
                assert.equal(e.type_name, "CheckBox");
                assert.equal(typeof e.name, "string");
                assert.equal(typeof e.value, "string");
                assert.equal(e.state, false);
            }
        }
    }
    const byType = t => filters.find(f => f.type === t);
    byType("sort").state = 1; // popular
    byType("year").state = 1; // 2026 (index 0 is 전체)
    byType("status").state = 2; // 방영중
    byType("day").state = 5; // 금
    byType("format").state = 1; // TV
    const genres = byType("genre").state;
    genres.find(e => e.value === "액션").state = true;
    genres.find(e => e.value === "코미디").state = true;

    await ext.search("", 2, filters);
    const url = last("GET").url;
    assert.equal(url, BASE + "/api/anime?v=catalog-media-2&limit=24&page=2&sort=popular&year=2026&status=%EB%B0%A9%EC%98%81%EC%A4%91&day=%EA%B8%88&format=TV&genre=%EC%BD%94%EB%AF%B8%EB%94%94,%EC%95%A1%EC%85%98");
    console.log("search/filters ok");
}

// ---------------------------------------------------------------- detail
{
    reset();
    const detailBody = {
        item: {
            id: "21596", title: "드림랜드 (Dreamland)",
            image: "https://api7.tvapi10.site/a.webp", bannerImage: "https://api7.tvapi10.site/b.webp",
            status: "방영중", studio: "스튜디오", director: "감독", description: "설명\n둘째 줄",
            genres: ["애니메이션", "코미디", "애니메이션"], tags: ["태그"],
            episodes: [
                { key: "1", number: 1, title: "드림랜드 (Dreamland) 1화", date: "2026-12-15", playbackUrl: "/api/playback/21596/1" },
                { key: "2", number: 2, title: "2", date: null, playbackUrl: "/api/playback/21596/2" },
                { key: "3", number: 3, title: "집행", date: "bad-date", playbackUrl: "" }
            ]
        }
    };
    add("GET", BASE + "/api/anime/21596?v=playback-url-v1", json(200, detailBody));
    const ext = new ctx.Ext();
    const d = JSON.parse(JSON.stringify(await ext.getDetail("/content/21596")));
    assert.equal(last("GET").headers.Referer, BASE + "/");
    assert.equal(d.name, "드림랜드 (Dreamland)");
    assert.equal(d.link, "/content/21596");
    assert.equal(d.imageUrl, "https://api7.tvapi10.site/a.webp");
    assert.equal(d.description, "설명\n둘째 줄");
    assert.equal(d.author, "스튜디오");
    assert.equal(d.artist, "감독");
    assert.deepEqual(d.genre, ["애니메이션", "코미디", "태그"]);
    assert.equal(d.status, 0);
    assert.equal(d.chapters.length, 3);
    // newest first
    assert.equal(d.chapters[0].name, "3화 - 집행");
    assert.equal(d.chapters[0].url, "/api/playback/21596/3");
    assert.equal(d.chapters[0].dateUpload, null);
    assert.equal(d.chapters[1].name, "2화");
    assert.equal(d.chapters[1].dateUpload, null);
    assert.equal(d.chapters[2].name, "드림랜드 (Dreamland) 1화");
    assert.equal(d.chapters[2].url, "/api/playback/21596/1");
    assert.equal(d.chapters[2].dateUpload, String(Date.parse("2026-12-15T00:00:00+09:00")));

    handlers = [];
    add("GET", /\/api\/anime\/7039\?/, json(200, {
        item: { id: "7039", title: "샤먼킹", status: "완결", episodes: [{ key: "1", number: 1, title: "1화 - 유령과 춤추는 남자", date: "2023-11-13", playbackUrl: "/api/playback/7039/1" }] }
    }));
    const shaman = JSON.parse(JSON.stringify(await ext.getDetail("https://anilife01.tv/content/7039")));
    assert.equal(shaman.status, 1);
    assert.equal(shaman.chapters[0].name, "1화 - 유령과 춤추는 남자");

    await assert.rejects(ext.getDetail("/content/abc"), /잘못된 작품 주소/);
    handlers = [];
    add("GET", /\/api\/anime\/1\?/, json(404, { error: "not found" }));
    await assert.rejects(ext.getDetail("/content/1"), /HTTP 404/);
    console.log("detail ok");
}

// ---------------------------------------------------------------- tvwiki / bunny
{
    reset();
    const session = json(200, { token: "tok-1", expiresAt: 1 }, {
        "set-cookie": ["__Secure-anl_play=abc123; Path=/api/; Max-Age=43200; Secure; HttpOnly; SameSite=Strict"]
    });
    add("POST", BASE + "/api/playback/session", session);
    add("GET", BASE + "/api/playback/21596/1", json(200, { playerUrl: "https://bunny-video.com/anilife.php?id=wrqCYiI", videoUrl: null, backupUrl: null, subtitleUrl: null }));
    const tvp = {
        id: "wrqCYiI", mode: "direct", server: "9", pathType: "e",
        contentId: "ad85ef704c66f23877eb15f1ad553056", host: "every9.poorcdn.com",
        src: "https://every9.poorcdn.com/v/e/ad85ef704c66f23877eb15f1ad553056/c.html?token=a8c52308571ed97f.Ox-yqXtRHAEDxYH_uNjRGtB72jg=&expires=1798182738",
        iosOld: { url: "https://every9.poorcdn.com/v/ios-old-register", c: "ad85ef704c66f23877eb15f1ad553056", auth: "SsGdZ1tv8hKBLQrHSbljlPfBSceYHjy6", t: 1798182558 },
        parentOrigin: "https://anilife01.tv"
    };
    add("GET", "https://bunny-video.com/anilife.php?id=wrqCYiI", json(200,
        `<html><body><script>window.TVP_CONFIG=${JSON.stringify(tvp)};</script></body></html>`));
    add("POST", "https://every9.poorcdn.com/v/ios-old-register", json(200, { ok: true }));

    const ext = new ctx.Ext();
    const videos = JSON.parse(JSON.stringify(await ext.getVideoList("/api/playback/21596/1")));
    assert.equal(requests[0].method, "POST");
    assert.equal(requests[0].url, BASE + "/api/playback/session");
    assert.equal(requests[0].headers["X-Anilife-Player"], "1");
    assert.equal(requests[0].headers.Referer, BASE + "/");
    assert.match(requests[0].headers["User-Agent"], UA_RE);

    const pb = requests[1];
    assert.equal(pb.method, "GET");
    assert.equal(pb.url, BASE + "/api/playback/21596/1");
    assert.equal(pb.headers["X-Anilife-Playback"], "tok-1");
    assert.equal(pb.headers["X-Anilife-Delivery"], "source-v1");
    assert.equal(pb.headers.Cookie, "__Secure-anl_play=abc123");
    assert.equal(pb.headers.Referer, BASE + "/");

    const embed = requests[2];
    assert.equal(embed.url, "https://bunny-video.com/anilife.php?id=wrqCYiI");
    assert.equal(embed.headers.Referer, BASE + "/");

    const reg = requests[3];
    assert.equal(reg.method, "POST");
    assert.equal(reg.url, "https://every9.poorcdn.com/v/ios-old-register");
    assert.equal(reg.headers["Content-Type"], "application/json");
    assert.deepEqual(JSON.parse(JSON.stringify(reg.body)), { c: tvp.iosOld.c, auth: tvp.iosOld.auth, t: tvp.iosOld.t });

    assert.equal(proxyCalls.length, 1);
    const proxiedUrl = proxyCalls[0].url;
    assert.match(proxiedUrl, /^https:\/\/every9\.poorcdn\.com\/v\/e\/ad85ef704c66f23877eb15f1ad553056\/c\.html\?token=a8c52308571ed97f\.Ox-yqXtRHAEDxYH_uNjRGtB72jg=&expires=1798182738&sid=[0-9a-z]{24}$/);
    assert.equal(proxyCalls[0].headers.Referer, "https://bunny-video.com/");
    assert.equal(proxyCalls[0].headers.Origin, "https://bunny-video.com");
    assert.equal(videos.length, 1);
    assert.equal(videos[0].url, "http://127.0.0.1:9999/hls/1");
    assert.equal(videos[0].originalUrl, proxiedUrl);
    assert.equal(videos[0].quality, "자동 (HLS)");
    assert.deepEqual(videos[0].subtitles, []);
    assert.equal(videos[0].headers.Referer, "https://bunny-video.com/");

    // MOA's QuickJS runtime has no createHlsProxyUrl: return the real playlist URL for the host to proxy.
    reset();
    add("POST", BASE + "/api/playback/session", json(200, { token: "tok-4", expiresAt: 1 }, { "set-cookie": "__Secure-anl_play=abc; Path=/api/" }));
    add("GET", BASE + "/api/playback/21596/1", json(200, { playerUrl: "https://bunny-video.com/anilife.php?id=wrqCYiI" }));
    add("GET", "https://bunny-video.com/anilife.php?id=wrqCYiI", json(200, `<script>window.TVP_CONFIG=${JSON.stringify(tvp)};</script>`));
    add("POST", "https://every9.poorcdn.com/v/ios-old-register", json(200, { ok: true }));
    const savedProxy = ctx.createHlsProxyUrl;
    ctx.createHlsProxyUrl = undefined;
    try {
        const noProxy = JSON.parse(JSON.stringify(await ext.getVideoList("/api/playback/21596/1")));
        assert.equal(proxyCalls.length, 0);
        assert.equal(noProxy.length, 1);
        assert.match(noProxy[0].url, /^https:\/\/every9\.poorcdn\.com\/v\/e\/ad85ef704c66f23877eb15f1ad553056\/c\.html\?token=.*&sid=[0-9a-z]{24}$/);
        assert.equal(noProxy[0].url, noProxy[0].originalUrl);
        assert.equal(noProxy[0].quality, "자동 (HLS)");
        assert.equal(noProxy[0].headers.Referer, "https://bunny-video.com/");
        assert.equal(noProxy[0].headers.Origin, "https://bunny-video.com");
    } finally {
        ctx.createHlsProxyUrl = savedProxy;
    }
    console.log("tvwiki chain ok");
}

// ---------------------------------------------------------------- tvwiki key7 JSON (Level7) and raw key
{
    const keyJson = readFileSync(join(here, "fixtures", "tvwiki-key7.json"), "utf8");
    const expectedKey = "62df2e14a4960cb7cd6e75cdafa5249d";
    const playlistText = [
        "#EXTM3U",
        "#EXT-X-VERSION:6",
        '#EXT-X-KEY:METHOD=AES-128,URI="/v/key7?c=abc&token=t&expires=1&sid=s",IV=0xb400977cea284e75fdfd630578b258c6',
        "#EXTINF:2.000000,",
        "https://c9.rustyfield947.space/v/s/abc/seg0.css",
        "#EXT-X-ENDLIST"
    ].join("\n");
    const tvp = { src: "https://every9.poorcdn.com/v/e/abc/c.html?token=tok&expires=1", mode: "direct", host: "every9.poorcdn.com", iosOld: null };
    const setup = (keyBody) => {
        reset();
        add("POST", BASE + "/api/playback/session", json(200, { token: "tok-5", expiresAt: 1 }));
        add("GET", BASE + "/api/playback/1/1", json(200, { playerUrl: "https://bunny-video.com/anilife.php?id=x" }));
        add("GET", "https://bunny-video.com/anilife.php?id=x", json(200, `<script>window.TVP_CONFIG=${JSON.stringify(tvp)};</script>`));
        add("GET", /^https:\/\/every9\.poorcdn\.com\/v\/e\/abc\/c\.html\?token=tok&expires=1&sid=[0-9a-z]{24}$/, json(200, playlistText));
        add("GET", /^https:\/\/every9\.poorcdn\.com\/v\/key7\?c=abc&token=t&expires=1&sid=s$/, json(200, keyBody));
    };

    // Glitch: decoded key goes to the proxy as X-Hls-Key
    setup(keyJson);
    const ext = new ctx.Ext();
    const v1 = JSON.parse(JSON.stringify(await ext.getVideoList("/api/playback/1/1")));
    assert.equal(proxyCalls.length, 1);
    assert.equal(proxyCalls[0].headers["X-Hls-Key"], expectedKey);
    assert.equal(v1[0].url, "http://127.0.0.1:9999/hls/1");
    assert.equal(v1[0].headers["X-Hls-Key"], undefined);
    assert.equal(requests.filter(r => r.method === "GET" && r.url.includes("/v/key7?")).length, 1);

    // raw 16-byte key also becomes X-Hls-Key
    setup("0123456789abcdef");
    const vRaw = JSON.parse(JSON.stringify(await ext.getVideoList("/api/playback/1/1")));
    assert.equal(proxyCalls[0].headers["X-Hls-Key"], Buffer.from("0123456789abcdef").toString("hex"));
    assert.equal(vRaw[0].url, "http://127.0.0.1:9999/hls/1");

    // MOA: inline HLS data URL with the decoded key inlined
    setup(keyJson);
    const saved = ctx.createHlsProxyUrl;
    ctx.createHlsProxyUrl = undefined;
    try {
        const v2 = JSON.parse(JSON.stringify(await ext.getVideoList("/api/playback/1/1")));
        assert.equal(proxyCalls.length, 0);
        assert.ok(v2[0].url.startsWith("data:application/vnd.apple.mpegurl;base64,"));
        const body = Buffer.from(v2[0].url.split(",")[1], "base64").toString("utf8");
        const keyB64 = Buffer.from(expectedKey, "hex").toString("base64");
        assert.ok(body.includes(`#EXT-X-KEY:METHOD=AES-128,URI="data:application/octet-stream;base64,${keyB64}",IV=0xb400977cea284e75fdfd630578b258c6`));
        assert.ok(body.includes("https://c9.rustyfield947.space/v/s/abc/seg0.css"));
        assert.match(v2[0].originalUrl, /^https:\/\/every9\.poorcdn\.com\/v\/e\/abc\/c\.html\?token=tok&expires=1&sid=[0-9a-z]{24}$/);
        assert.equal(v2[0].headers.Referer, "https://bunny-video.com/");
    } finally {
        ctx.createHlsProxyUrl = saved;
    }
    console.log("key7 decode ok");
}

// ---------------------------------------------------------------- direct HLS (anilife/reanime/linkkf)
{
    reset();
    add("POST", BASE + "/api/playback/session", json(200, { token: "tok-2", expiresAt: 1 }, { "set-cookie": "__Secure-anl_play=xyz; Path=/api/" }));
    add("GET", BASE + "/api/playback/21431/1", json(200, {
        videoUrl: "https://aniplayer1.site/h/47/ef/index.m3u8?md5=mzDS&expires=1798204437",
        backupUrl: null,
        subtitleUrl: "https://aniplayer1.site/s/47/ef/sub.vtt?md5=BubU&expires=1798204437"
    }));
    add("GET", /^https:\/\/aniplayer1\.site\/h\/47\/ef\/index\.m3u8/, json(200, [
        "#EXTM3U",
        "#EXT-X-STREAM-INF:BANDWIDTH=2311363,RESOLUTION=1280x720",
        "https://aniplayer1.site/h/47/ef/720/index.m3u8?md5=lo&expires=1",
        "#EXT-X-STREAM-INF:BANDWIDTH=9216136,RESOLUTION=1920x1080",
        "/h/47/ef/1080/index.m3u8?md5=hi&expires=1",
        ""
    ].join("\n")));
    const ext = new ctx.Ext();
    const videos = JSON.parse(JSON.stringify(await ext.getVideoList("/api/playback/21431/1")));
    assert.equal(videos.length, 2);
    assert.equal(videos[0].quality, "1080p");
    assert.equal(videos[0].url, "https://aniplayer1.site/h/47/ef/1080/index.m3u8?md5=hi&expires=1");
    assert.equal(videos[0].originalUrl, videos[0].url);
    assert.equal(videos[1].quality, "720p");
    assert.equal(videos[1].url, "https://aniplayer1.site/h/47/ef/720/index.m3u8?md5=lo&expires=1");
    for (const v of videos) {
        assert.equal(v.headers.Referer, BASE + "/");
        assert.match(v.headers["User-Agent"], UA_RE);
        assert.deepEqual(v.subtitles, [{ file: "https://aniplayer1.site/s/47/ef/sub.vtt?md5=BubU&expires=1798204437", label: "한국어" }]);
    }
    assert.equal(proxyCalls.length, 0, "direct .m3u8 variants are wrapped by the app itself");

    // master fetch fails -> hand back the master URL as-is
    handlers = [];
    add("POST", BASE + "/api/playback/session", json(200, { token: "tok-3", expiresAt: 1 }));
    add("GET", BASE + "/api/playback/3669/1", json(200, { videoUrl: "https://aniplayer1.site/h/9c/ed/index.m3u8?md5=x&expires=1", subtitleUrl: null }));
    add("GET", /aniplayer1\.site/, json(503, "oops"));
    const fallback = JSON.parse(JSON.stringify(await ext.getVideoList("/api/playback/3669/1")));
    assert.equal(fallback.length, 1);
    assert.equal(fallback[0].url, "https://aniplayer1.site/h/9c/ed/index.m3u8?md5=x&expires=1");
    assert.equal(fallback[0].quality, "자동 (HLS)");
    assert.deepEqual(fallback[0].subtitles, []);
    console.log("direct HLS ok");
}

// ---------------------------------------------------------------- retries and errors
{
    reset();
    let attempt = 0;
    add("POST", BASE + "/api/playback/session", () => {
        attempt++;
        return json(200, { token: "tok-" + attempt, expiresAt: 1 }, { "set-cookie": `__Secure-anl_play=c${attempt}; Path=/api/` });
    });
    add("GET", BASE + "/api/playback/1/1", (url) => {
        const r = requests.filter(x => x.method === "GET").at(-1);
        return r.headers["X-Anilife-Playback"] === "tok-1"
            ? json(403, { error: "재생 권한이 만료되었습니다.", code: "PLAYBACK_FORBIDDEN" })
            : json(200, { playerUrl: "https://bunny-video.com/anilife.php?id=x" });
    });
    add("GET", "https://bunny-video.com/anilife.php?id=x", json(200, `<script>window.TVP_CONFIG={"src":"https://every7.poorcdn.com/v/e/aa/c.html?token=t&expires=1","mode":"direct","host":"every7.poorcdn.com"};</script>`));
    const ext = new ctx.Ext();
    const ok = JSON.parse(JSON.stringify(await ext.getVideoList("/api/playback/1/1")));
    assert.equal(requests.filter(r => r.method === "POST").length, 2);
    assert.equal(requests.filter(r => r.method === "GET" && r.url.includes("/api/playback/1/1")).length, 2);
    assert.equal(requests.filter(r => r.method === "GET" && r.url.includes("/api/playback/1/1"))[1].headers.Cookie, "__Secure-anl_play=c2");
    assert.equal(requests.filter(r => r.method === "POST").length, 2);
    assert.ok(!requests.some(r => r.url.includes("ios-old-register")), "no registration when iosOld is absent");
    assert.equal(ok[0].originalUrl.includes("&sid="), true);

    // forbidden twice -> error with the site's message
    reset();
    add("POST", BASE + "/api/playback/session", json(200, { token: "t", expiresAt: 1 }));
    add("GET", BASE + "/api/playback/1/1", json(403, { error: "재생 권한이 만료되었습니다.", code: "PLAYBACK_FORBIDDEN" }));
    await assert.rejects(ext.getVideoList("/api/playback/1/1"), /재생 권한이 만료되었습니다/);

    // empty playback payload -> no stream error
    reset();
    add("POST", BASE + "/api/playback/session", json(200, { token: "t", expiresAt: 1 }));
    add("GET", BASE + "/api/playback/1/1", json(200, {}));
    await assert.rejects(ext.getVideoList("/api/playback/1/1"), /재생 주소를 찾지 못했습니다/);

    await assert.rejects(ext.getVideoList("/content/1"), /잘못된 회차 주소/);

    // 503 on listing retried then surfaced
    reset();
    add("GET", /\/api\/anime\?/, json(503, "down"));
    const ext2 = new ctx.Ext();
    await assert.rejects(ext2.getPopular(1), /HTTP 503/);
    assert.equal(requests.filter(r => r.method === "GET").length, 2);
    console.log("retries/errors ok");
}

// ---------------------------------------------------------------- base_url preference
{
    reset();
    prefs = { base_url: "https://anilife02.tv/" };
    add("GET", /\/api\/anime\?/, json(200, { items: [], pagination: { page: 1, pages: 1 } }));
    const ext = new ctx.Ext();
    await ext.getPopular(1);
    assert.equal(last("GET").url, "https://anilife02.tv/api/anime?v=catalog-media-2&limit=24&page=1&sort=popular&scope=popular");
    assert.equal(last("GET").headers.Referer, "https://anilife02.tv/");
    assert.equal(ext.getHeaders(BASE).Referer, "https://anilife02.tv/");
    assert.equal(ext.getHeaders("https://img.example/x.jpg").Referer, "https://img.example/");

    reset();
    prefs = { base_url: "ftp://nope" };
    add("GET", /\/api\/anime\?/, json(200, { items: [], pagination: { page: 1, pages: 1 } }));
    const bad = new ctx.Ext();
    await assert.rejects(bad.getPopular(1), /사이트 주소/);
    console.log("base_url preference ok");
}

console.log("PASS");
