// Offline check for the three tvwiki27.site sources (src/anime/tvwiki_*.js).
// Run: node test/check-tvwiki.mjs [path-to-source.js]
// Document is backed by linkedom so the real CSS selectors run against canned HTML.
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { parseHTML } from "linkedom";

const here = dirname(fileURLToPath(import.meta.url));
const BASE = "https://tvwiki27.site";
const UA_RE = /^Mozilla\/5\.0 /;

const SOURCES = [
    {
        file: "tvwiki_anime.js", id: 388019865, name: "티비위키 애니",
        boards: ["animation", "ani_movie"],
        detailBoard: "animation", detailId: "11002", detailEp: "406801189", detailEp2: "406798987"
    },
    {
        file: "tvwiki_movie.js", id: 501343824, name: "티비위키 영화",
        boards: ["movie", "kor_movie"],
        detailBoard: "movie", detailId: "4168", detailEp: "406801271", detailEp2: null
    },
    {
        file: "tvwiki_drama.js", id: 1703834777, name: "티비위키 드라마",
        boards: ["drama", "world", "short_drama", "old_drama"],
        detailBoard: "drama", detailId: "12887", detailEp: "406801178", detailEp2: "406801177"
    }
];

class FakeElement {
    constructor(el) { this.el = el; }
    get text() { return this.el ? (this.el.textContent || "") : ""; }
    attr(name) { return this.el ? (this.el.getAttribute(name) ?? "") : ""; }
    select(sel) { return this.el ? [...this.el.querySelectorAll(sel)].map(e => new FakeElement(e)) : []; }
    selectFirst(sel) { return new FakeElement(this.el ? this.el.querySelector(sel) : null); }
}

class FakeDocument {
    constructor(html) { this.document = parseHTML(String(html)).document; }
    select(sel) { return [...this.document.querySelectorAll(sel)].map(e => new FakeElement(e)); }
    selectFirst(sel) { return new FakeElement(this.document.querySelector(sel)); }
    get text() { return this.document.body ? this.document.body.textContent : ""; }
}

let requests = [];
let handlers = [];
let prefs = {};
let prefsThrow = false;
let proxyCalls = [];
let proxyResult = "http://127.0.0.1:9999/hls/1";

function json(status, body, headers = {}) {
    return { statusCode: status, body: typeof body === "string" ? body : JSON.stringify(body), headers };
}
function html(status, body) { return { statusCode: status, body, headers: { "content-type": "text/html; charset=utf-8" } }; }
function add(method, test, reply) { handlers.push({ method, test, reply }); }
function dispatch(method, url) {
    for (const h of handlers) {
        if (h.method !== method) continue;
        if (h.test instanceof RegExp ? h.test.test(url) : h.test === url) {
            return typeof h.reply === "function" ? h.reply(url) : h.reply;
        }
    }
    throw new Error(`No fake handler for ${method} ${url}`);
}

const ctx = vm.createContext({
    MProvider: class { get source() { return { baseUrl: BASE, apiUrl: "", name: "tvwiki", lang: "ko" }; } },
    SharedPreferences: class {
        get(key) {
            if (prefsThrow) throw new Error("Bad state: Error when getting source preference: " + key);
            return prefs[key];
        }
        getString(k, d) { return d; }
        setString() {}
    },
    Document: FakeDocument,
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

function reset() {
    requests = [];
    handlers = [];
    prefs = {};
    prefsThrow = false;
    proxyCalls = [];
    proxyResult = "http://127.0.0.1:9999/hls/1";
}
const reqs = (method, part) => requests.filter(r => r.method === method && r.url.includes(part));

// ---------------------------------------------------------------- fixtures
function listingHtml(board, page, maxPage, count = 2) {
    const boxes = [];
    for (let i = 0; i < count; i++) {
        const id = String(1000 + i);
        boxes.push(`<li><div class="box">
            <a href="${BASE}/${board}/${id}/${9000 + i}" class="img"><img src="https://img.example/${board}-${i}.jpg" alt=""></a>
            <a href="${BASE}/${board}/${id}/${9000 + i}" class="title2">${board} 작품 ${i}</a>
        </div></li>`);
    }
    return `<!doctype html><html><body>
        <div id="list_type"><ul>${boxes.join("")}</ul></div>
        <nav class="pg_wrap"><span class="pg">
          <a href="${BASE}/${board}?&sst=subidx&page=1" class="pg_page pg_start">1</a>
          <strong class="pg_current">${page}</strong>
          <a href="${BASE}/${board}?&sst=subidx&page=${maxPage}" class="pg_page pg_end">끝</a>
        </span></nav>
    </body></html>`;
}

function detailHtml(board, id, eps) {
    const epItems = eps.map(e => `<li class="searchText ${e.title}" data-ep-idx="${e.idx}">
        <a href="${BASE}/${board}/${id}/${e.idx}" class="img ep-link"><img class="lazy" data-src="${e.thumb}" data-original="${e.thumb}" src="${BASE}/img/lazyloader.svg?ver=1"></a>
        <a href="${BASE}/${board}/${id}/${e.idx}" class="title ep-link">${e.title}</a>
        <p>${e.desc || "등록된 줄거리가 없습니다."}</p>
    </li>`).join("");
    return `<!doctype html><html><head>
        <title>작품 ${id} 다시보기 - 티비위키</title>
        <meta property="og:title" content="작품 ${id} 다시보기 - 티비위키" />
    </head><body>
        <div id="bo_v_title"><span class="bo_v_tit"> ${eps[0].title} 다시보기 </span></div>
        <div id="bo_v_info"><ul><li>등록된 날짜 : 2026.12.25</li></ul></div>
        <div id="bo_v_con"> 줄거리 첫 줄\n둘째 줄 </div>
        <div id="bo_v_poster"><img src="https://img.example/poster-${id}.jpg" alt=""><label> 8.0 </label></div>
        <div id="bo_v_movinfo">
          <h3>작품 ${id} <span class="ori_title">원제 : Work ${id}</span></h3>
          <dl class="bo_v_info"><dd>국가: 대한민국</dd><dd>개봉년도: 2026-12-18</dd></dl>
          <dl class="tags"><dd><a href="javascript:;">드라마</a></dd><dd><a href="javascript:;">범죄</a></dd><dd><a href="javascript:;">드라마</a></dd>
            <dd><a href="https://www.youtube.com/watch?v=x" class="btn_watch">트레일러 보기</a></dd></dl>
        </div>
        <!-- <div id="other_list"><ul><li class="searchText" data-ep-idx="1">commented</li></ul></div> -->
        <div id="other_list"><h2>전체회차</h2><ul>${epItems}</ul></div>
    </body></html>`;
}

// ---------------------------------------------------------------- run per source
const onlyArg = process.argv[2] || "";
for (const spec of SOURCES) {
    if (onlyArg && !onlyArg.replace(/\\/g, "/").endsWith("/" + spec.file)) continue;
    reset();
    const sourcePath = onlyArg || join(here, "..", "src", "anime", spec.file);
    const source = readFileSync(sourcePath, "utf8");
    const sandbox = vm.createContext({ ...ctx });
    vm.runInContext(source + "\nthis.Ext = DefaultExtension; this.Sources = mangayomiSources;", sandbox);

    // metadata
    const meta = JSON.parse(JSON.stringify(sandbox.Sources))[0];
    assert.equal(meta.id, spec.id);
    assert.equal(meta.name, spec.name);
    assert.equal(meta.itemType, 1);
    assert.equal(meta.isManga, false);
    assert.equal(meta.lang, "ko");
    assert.equal(meta.baseUrl, BASE);
    assert.equal(meta.sourceCodeLanguage, 1);
    assert.match(meta.version, /^\d+\.\d+\.\d+$/);
    assert.ok(meta.id > 0 && meta.id < 2 ** 31);
    assert.match(meta.iconUrl, /^https?:\/\//);

    const ext = new sandbox.Ext();

    // install-time getHeaders / preferences
    prefsThrow = true;
    assert.deepEqual(JSON.parse(JSON.stringify(ext.getHeaders(BASE))), { "User-Agent": ext.getHeaders(BASE)["User-Agent"], Referer: BASE + "/" });
    assert.match(ext.getHeaders(BASE)["User-Agent"], UA_RE);
    assert.equal(JSON.parse(JSON.stringify(ext.getSourcePreferences()))[0].key, "base_url");
    prefsThrow = false;

    // popular: every board, sst=wr_hit, merged, hasNextPage from pg_end
    handlers = [];
    for (const board of spec.boards) {
        add("GET", new RegExp(`^${BASE}/${board}\\?&sst=wr_hit&page=1$`), html(200, listingHtml(board, 1, 3)));
    }
    const popular = JSON.parse(JSON.stringify(await ext.getPopular(1)));
    for (const board of spec.boards) {
        const r = reqs("GET", `${BASE}/${board}?&sst=wr_hit&page=1`);
        assert.equal(r.length, 1, `expected one popular request for ${board}`);
        assert.equal(r[0].headers.Referer, BASE + "/");
        assert.match(r[0].headers["User-Agent"], UA_RE);
    }
    assert.equal(popular.list.length, spec.boards.length * 2);
    assert.equal(popular.hasNextPage, true);
    assert.deepEqual(popular.list[0], { name: `${spec.boards[0]} 작품 0`, link: `/${spec.boards[0]}/1000`, imageUrl: `https://img.example/${spec.boards[0]}-0.jpg` });

    // latest: sst=subidx; last page -> hasNextPage false
    reset();
    for (const board of spec.boards) {
        add("GET", new RegExp(`^${BASE}/${board}\\?&sst=subidx&page=2$`), html(200, listingHtml(board, 2, 2)));
    }
    const latest = JSON.parse(JSON.stringify(await ext.getLatestUpdates(2)));
    assert.equal(latest.hasNextPage, false);
    assert.equal(latest.list.length, spec.boards.length * 2);
    // one board empty -> that board contributes no cards and no next page
    reset();
    for (const board of spec.boards) {
        add("GET", new RegExp(`^${BASE}/${board}\\?&sst=subidx&page=1$`), html(200, listingHtml(board, 1, 1, board === spec.boards[0] ? 0 : 2)));
    }
    const partial = JSON.parse(JSON.stringify(await ext.getLatestUpdates(1)));
    assert.equal(partial.list.length, (spec.boards.length - 1) * 2);
    assert.equal(partial.hasNextPage, false);

    // filters
    const filters = JSON.parse(JSON.stringify(ext.getFilterList()));
    assert.equal(filters.length, 1);
    assert.equal(filters[0].type_name, "SelectFilter");
    assert.equal(filters[0].type, "sort");
    assert.equal(filters[0].state, 0);
    assert.deepEqual(filters[0].values.map(v => v.value), ["subidx", "wr_datetime", "wr_hit", "wr_good"]);
    for (const v of filters[0].values) { assert.equal(v.type_name, "SelectOption"); assert.equal(typeof v.name, "string"); }

    // search with a query: per-board AJAX JSON, sort mapped subidx -> subIdx, merged
    reset();
    for (const board of spec.boards) {
        add("GET", new RegExp(`/bbs/search\\.php\\?ajax=1&stx=%EC%A3%BC%EC%88%A0&sst=subIdx&page=1&onetable=${board}$`), json(200, {
            list: [
                { href: `/${board}/9439`, wr_subject: `${board} 검색결과`, img: `https://img.example/s-${board}.jpg`, board_name: "x" },
                { href: `/${board}/9439`, wr_subject: "duplicate", img: "" }
            ],
            total_page: board === spec.boards[0] ? 2 : 1
        }));
    }
    const found = JSON.parse(JSON.stringify(await ext.search(" 주술 ", 1, filters)));
    assert.equal(reqs("GET", "/bbs/search.php").length, spec.boards.length);
    for (const board of spec.boards) {
        const r = reqs("GET", `onetable=${board}`);
        assert.equal(r.length, 1);
        assert.equal(r[0].headers["X-Requested-With"], "XMLHttpRequest");
        assert.equal(r[0].headers.Referer, BASE + "/search");
    }
    assert.equal(found.list.length, spec.boards.length);
    assert.deepEqual(found.list[0], { name: `${spec.boards[0]} 검색결과`, link: `/${spec.boards[0]}/9439`, imageUrl: `https://img.example/s-${spec.boards[0]}.jpg` });
    assert.equal(found.hasNextPage, true);
    // last search page
    reset();
    for (const board of spec.boards) {
        add("GET", new RegExp(`onetable=${board}$`), json(200, { list: [], total_page: 1 }));
    }
    const foundLast = JSON.parse(JSON.stringify(await ext.search("주술", 2, filters)));
    assert.deepEqual(foundLast, { list: [], hasNextPage: false });
    // empty query -> listing with the chosen sort (index 2 = wr_hit)
    reset();
    for (const board of spec.boards) {
        add("GET", new RegExp(`^${BASE}/${board}\\?&sst=wr_hit&page=1$`), html(200, listingHtml(board, 1, 1)));
    }
    const browse = JSON.parse(JSON.stringify(await ext.search("", 1, filters.map(f => f.type === "sort" ? { ...f, state: 2 } : f))));
    assert.equal(reqs("GET", "/bbs/search.php").length, 0);
    assert.equal(reqs("GET", `${BASE}/${spec.boards[0]}?&sst=wr_hit&page=1`).length, 1);
    assert.equal(browse.list.length, spec.boards.length * 2);
    assert.equal(browse.hasNextPage, false);

    // detail
    reset();
    const eps = [
        { idx: spec.detailEp, title: `${spec.name} 2화`, thumb: "https://img.example/ep2.png", desc: "두 번째 이야기" },
        { idx: spec.detailEp2 || "406799666", title: spec.detailEp2 ? `${spec.name} 1화` : `${spec.name}`, thumb: "https://img.example/ep1.png", desc: "등록된 줄거리가 없습니다." }
    ];
    add("GET", `${BASE}/${spec.detailBoard}/${spec.detailId}`, html(200, detailHtml(spec.detailBoard, spec.detailId, eps)));
    const detail = JSON.parse(JSON.stringify(await ext.getDetail(`/${spec.detailBoard}/${spec.detailId}`)));
    assert.equal(reqs("GET", `${BASE}/${spec.detailBoard}/${spec.detailId}`)[0].headers.Referer, BASE + "/");
    assert.equal(detail.name, `작품 ${spec.detailId}`);
    assert.equal(detail.link, `/${spec.detailBoard}/${spec.detailId}`);
    assert.equal(detail.imageUrl, `https://img.example/poster-${spec.detailId}.jpg`);
    assert.equal(detail.description, "줄거리 첫 줄\n둘째 줄");
    assert.deepEqual(detail.genre, ["드라마", "범죄"]);
    assert.equal(detail.status, ["movie", "kor_movie", "ani_movie"].includes(spec.detailBoard) ? 1 : 5);
    assert.equal(detail.chapters.length, 2);
    assert.equal(detail.chapters[0].name, eps[0].title);
    assert.equal(detail.chapters[0].url, `/bbs/get_episode.php?bo_table=${spec.detailBoard}&wr_id=${spec.detailId}&ep_idx=${spec.detailEp}`);
    assert.equal(detail.chapters[0].dateUpload, null);
    assert.equal(detail.chapters[0].thumbnailUrl, eps[0].thumb);
    assert.equal(detail.chapters[0].description, "두 번째 이야기");
    assert.equal(detail.chapters[1].name, eps[1].title);
    assert.equal(detail.chapters[1].description, undefined);
    // title fallback when movinfo is absent
    reset();
    add("GET", `${BASE}/${spec.detailBoard}/${spec.detailId}`, html(200, `<html><head><meta property="og:title" content="대체 제목 다시보기 - 티비위키"></head><body>
        <div id="other_list"><ul><li class="searchText" data-ep-idx="7"><a class="title" href="#">대체 제목 1화</a></li></ul></div></body></html>`));
    const fallbackDetail = JSON.parse(JSON.stringify(await ext.getDetail(`https://tvwiki27.site/${spec.detailBoard}/${spec.detailId}/`)));
    assert.equal(fallbackDetail.name, "대체 제목");
    assert.equal(fallbackDetail.chapters[0].thumbnailUrl, undefined);

    // video chain
    reset();
    const sessionData = { idx: Number(spec.detailEp), s: "9", vtt: null, option: "a", srt: "", src: "abc", t: "제목", p: "abc", encrypted: "1" };
    const tvp = {
        id: "L2GrzyT", mode: "direct", server: "9", pathType: "e", contentId: "ec5b7c2a50857ae564f21975ad243f10", host: "every9.poorcdn.com",
        src: "https://every9.poorcdn.com/v/e/ec5b7c2a50857ae564f21975ad243f10/c.html?token=a94890bbfdf021e9.tuq41pdIiIynSqqx-f9dPCcP38s=&expires=1798184942",
        iosOld: { url: "https://every9.poorcdn.com/v/ios-old-register", c: "ec5b7c2a50857ae564f21975ad243f10", auth: "D0nb01gw3Ycdw0GoBPsWcbHh8T8U8sm2", t: 1798184762 }
    };
    add("GET", `${BASE}/bbs/get_episode.php?bo_table=${spec.detailBoard}&wr_id=${spec.detailId}&ep_idx=${spec.detailEp}`, json(200, { success: true, episode: { idx: Number(spec.detailEp), session_data1: sessionData } }));
    add("POST", `${BASE}/api/create_session.php`, json(200, { success: true, player_url: "https://bunny-video.com/v/L2GrzyT", t: 1798184747, sig: "2c629327cf405dc6e322cee1fba2f0ed", expires: 1798185047 }));
    add("GET", "https://bunny-video.com/v/L2GrzyT?t=1798184747&sig=2c629327cf405dc6e322cee1fba2f0ed", html(200, `<script>window.TVP_CONFIG=${JSON.stringify(tvp)};</script>`));
    add("POST", "https://every9.poorcdn.com/v/ios-old-register", json(200, { ok: true }));
    const videos = JSON.parse(JSON.stringify(await ext.getVideoList(`/bbs/get_episode.php?bo_table=${spec.detailBoard}&wr_id=${spec.detailId}&ep_idx=${spec.detailEp}`)));
    const epReq = requests[0];
    assert.equal(epReq.method, "GET");
    assert.equal(epReq.url, `${BASE}/bbs/get_episode.php?bo_table=${spec.detailBoard}&wr_id=${spec.detailId}&ep_idx=${spec.detailEp}`);
    assert.equal(epReq.headers.Referer, `${BASE}/${spec.detailBoard}/${spec.detailId}/${spec.detailEp}`);
    const cs = requests[1];
    assert.equal(cs.method, "POST");
    assert.equal(cs.url, `${BASE}/api/create_session.php`);
    assert.equal(cs.headers["Content-Type"], "application/json");
    assert.equal(cs.headers.Origin, BASE);
    assert.deepEqual(JSON.parse(JSON.stringify(cs.body)), sessionData);
    const pg = requests[2];
    assert.equal(pg.url, "https://bunny-video.com/v/L2GrzyT?t=1798184747&sig=2c629327cf405dc6e322cee1fba2f0ed");
    assert.equal(pg.headers.Referer, BASE + "/");
    const reg = requests[3];
    assert.equal(reg.method, "POST");
    assert.equal(reg.url, "https://every9.poorcdn.com/v/ios-old-register");
    assert.deepEqual(JSON.parse(JSON.stringify(reg.body)), { c: tvp.iosOld.c, auth: tvp.iosOld.auth, t: tvp.iosOld.t });
    assert.equal(proxyCalls.length, 1);
    assert.match(proxyCalls[0].url, /^https:\/\/every9\.poorcdn\.com\/v\/e\/ec5b7c2a50857ae564f21975ad243f10\/c\.html\?token=a94890bbfdf021e9\.tuq41pdIiIynSqqx-f9dPCcP38s=&expires=1798184942&sid=[0-9a-z]{24}$/);
    assert.equal(proxyCalls[0].headers.Referer, "https://bunny-video.com/");
    assert.equal(proxyCalls[0].headers.Origin, "https://bunny-video.com");
    assert.equal(videos.length, 1);
    assert.equal(videos[0].url, "http://127.0.0.1:9999/hls/1");
    assert.equal(videos[0].originalUrl, proxyCalls[0].url);
    assert.equal(videos[0].quality, "자동 (HLS)");
    assert.deepEqual(videos[0].subtitles, []);
    // tolerate an episode page URL as the chapter URL
    const pageVideos = JSON.parse(JSON.stringify(await ext.getVideoList(`/${spec.detailBoard}/${spec.detailId}/${spec.detailEp}`)));
    assert.equal(pageVideos.length, 1);

    // MOA's QuickJS runtime has no createHlsProxyUrl: return the real playlist URL for MOA to proxy.
    reset();
    add("GET", `${BASE}/bbs/get_episode.php?bo_table=${spec.detailBoard}&wr_id=${spec.detailId}&ep_idx=${spec.detailEp}`, json(200, { success: true, episode: { session_data1: sessionData } }));
    add("POST", `${BASE}/api/create_session.php`, json(200, { success: true, player_url: "https://bunny-video.com/v/L2GrzyT", t: 1798184747, sig: "2c629327cf405dc6e322cee1fba2f0ed" }));
    add("GET", "https://bunny-video.com/v/L2GrzyT?t=1798184747&sig=2c629327cf405dc6e322cee1fba2f0ed", html(200, `<script>window.TVP_CONFIG=${JSON.stringify(tvp)};</script>`));
    add("POST", "https://every9.poorcdn.com/v/ios-old-register", json(200, { ok: true }));
    const noProxyGlobals = { ...ctx };
    delete noProxyGlobals.createHlsProxyUrl;
    const noProxySandbox = vm.createContext(noProxyGlobals);
    vm.runInContext(source + "\nthis.Ext = DefaultExtension;", noProxySandbox);
    const noProxyExt = new noProxySandbox.Ext();
    const noProxy = JSON.parse(JSON.stringify(await noProxyExt.getVideoList(`/bbs/get_episode.php?bo_table=${spec.detailBoard}&wr_id=${spec.detailId}&ep_idx=${spec.detailEp}`)));
    assert.equal(proxyCalls.length, 0);
    assert.equal(noProxy.length, 1);
    assert.match(noProxy[0].url, /^https:\/\/every9\.poorcdn\.com\/v\/e\/ec5b7c2a50857ae564f21975ad243f10\/c\.html\?token=.*&sid=[0-9a-z]{24}$/);
    assert.equal(noProxy[0].url, noProxy[0].originalUrl);
    assert.equal(noProxy[0].quality, "자동 (HLS)");
    assert.equal(noProxy[0].headers.Referer, "https://bunny-video.com/");

    // key7 JSON (Level7) -> X-Hls-Key on Glitch; inline HLS data URL on MOA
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
    const epUrl = `/bbs/get_episode.php?bo_table=${spec.detailBoard}&wr_id=${spec.detailId}&ep_idx=${spec.detailEp}`;
    const keySetup = (keyBody) => {
        reset();
        add("GET", `${BASE}/bbs/get_episode.php?bo_table=${spec.detailBoard}&wr_id=${spec.detailId}&ep_idx=${spec.detailEp}`, json(200, { success: true, episode: { session_data1: sessionData } }));
        add("POST", `${BASE}/api/create_session.php`, json(200, { success: true, player_url: "https://bunny-video.com/v/L2GrzyT", t: 1798184747, sig: "2c629327cf405dc6e322cee1fba2f0ed" }));
        add("GET", "https://bunny-video.com/v/L2GrzyT?t=1798184747&sig=2c629327cf405dc6e322cee1fba2f0ed", html(200, `<script>window.TVP_CONFIG=${JSON.stringify({ ...tvp, src: "https://every9.poorcdn.com/v/e/abc/c.html?token=tok&expires=1", contentId: "abc", iosOld: null })};</script>`));
        add("GET", /^https:\/\/every9\.poorcdn\.com\/v\/e\/abc\/c\.html\?token=tok&expires=1&sid=[0-9a-z]{24}$/, json(200, playlistText));
        add("GET", /^https:\/\/every9\.poorcdn\.com\/v\/key7\?c=abc&token=t&expires=1&sid=s$/, json(200, keyBody));
    };
    keySetup(keyJson);
    const keyVideos = JSON.parse(JSON.stringify(await ext.getVideoList(epUrl)));
    assert.equal(proxyCalls.length, 1);
    assert.equal(proxyCalls[0].headers["X-Hls-Key"], expectedKey);
    assert.equal(keyVideos[0].url, "http://127.0.0.1:9999/hls/1");
    assert.equal(keyVideos[0].headers["X-Hls-Key"], undefined);

    keySetup(keyJson);
    const keyNoProxy = { ...ctx };
    delete keyNoProxy.createHlsProxyUrl;
    const keySandbox = vm.createContext(keyNoProxy);
    vm.runInContext(source + "\nthis.Ext = DefaultExtension;", keySandbox);
    const keyExt = new keySandbox.Ext();
    const inlineVideos = JSON.parse(JSON.stringify(await keyExt.getVideoList(epUrl)));
    assert.equal(proxyCalls.length, 0);
    assert.ok(inlineVideos[0].url.startsWith("data:application/vnd.apple.mpegurl;base64,"));
    const inlineBody = Buffer.from(inlineVideos[0].url.split(",")[1], "base64").toString("utf8");
    const keyB64 = Buffer.from(expectedKey, "hex").toString("base64");
    assert.ok(inlineBody.includes(`#EXT-X-KEY:METHOD=AES-128,URI="data:application/octet-stream;base64,${keyB64}",IV=0xb400977cea284e75fdfd630578b258c6`));
    assert.ok(inlineBody.includes("https://c9.rustyfield947.space/v/s/abc/seg0.css"));
    assert.match(inlineVideos[0].originalUrl, /^https:\/\/every9\.poorcdn\.com\/v\/e\/abc\/c\.html\?token=tok&expires=1&sid=[0-9a-z]{24}$/);

    // transient 400 from the player page -> retried once
    reset();
    let playerCalls = 0;
    add("GET", `${BASE}/bbs/get_episode.php?bo_table=${spec.detailBoard}&wr_id=${spec.detailId}&ep_idx=${spec.detailEp}`, json(200, { success: true, episode: { session_data1: sessionData } }));
    add("POST", `${BASE}/api/create_session.php`, json(200, { success: true, player_url: "https://bunny-video.com/v/L2GrzyT", t: 1, sig: "s" }));
    add("GET", "https://bunny-video.com/v/L2GrzyT?t=1&sig=s", () => {
        playerCalls++;
        return playerCalls === 1 ? json(400, "<p>지원하지 않는 영상 형식입니다.</p>") : html(200, `<script>window.TVP_CONFIG=${JSON.stringify({ ...tvp, iosOld: null })};</script>`);
    });
    const retried = JSON.parse(JSON.stringify(await ext.getVideoList(`/bbs/get_episode.php?bo_table=${spec.detailBoard}&wr_id=${spec.detailId}&ep_idx=${spec.detailEp}`)));
    assert.equal(playerCalls, 2);
    assert.equal(retried.length, 1);
    assert.equal(requests.some(r => r.url.includes("ios-old-register")), false, "no registration without iosOld");

    // error paths
    reset();
    add("GET", `${BASE}/bbs/get_episode.php?bo_table=${spec.detailBoard}&wr_id=${spec.detailId}&ep_idx=${spec.detailEp}`, json(200, { success: false }));
    await assert.rejects(ext.getVideoList(`/bbs/get_episode.php?bo_table=${spec.detailBoard}&wr_id=${spec.detailId}&ep_idx=${spec.detailEp}`), /재생 정보를 찾지 못했습니다/);
    reset();
    add("GET", `${BASE}/bbs/get_episode.php?bo_table=${spec.detailBoard}&wr_id=${spec.detailId}&ep_idx=${spec.detailEp}`, json(200, { success: true, episode: { session_data1: sessionData } }));
    add("POST", `${BASE}/api/create_session.php`, json(200, { success: false, error: "세션 실패" }));
    await assert.rejects(ext.getVideoList(`/bbs/get_episode.php?bo_table=${spec.detailBoard}&wr_id=${spec.detailId}&ep_idx=${spec.detailEp}`), /세션 실패/);
    reset();
    add("GET", `${BASE}/bbs/get_episode.php?bo_table=${spec.detailBoard}&wr_id=${spec.detailId}&ep_idx=${spec.detailEp}`, json(200, { success: true, episode: { session_data1: sessionData } }));
    add("POST", `${BASE}/api/create_session.php`, json(200, { success: true, player_url: "https://bunny-video.com/v/L2GrzyT", t: 1, sig: "s" }));
    add("GET", "https://bunny-video.com/v/L2GrzyT?t=1&sig=s", html(200, "<html>no config</html>"));
    await assert.rejects(ext.getVideoList(`/bbs/get_episode.php?bo_table=${spec.detailBoard}&wr_id=${spec.detailId}&ep_idx=${spec.detailEp}`), /플레이어 설정을 찾지 못했습니다/);
    await assert.rejects(ext.getVideoList("/content/1"), /잘못된 회차 주소/);
    reset();
    add("GET", `${BASE}/${spec.detailBoard}/999999`, json(404, "not found"));
    await assert.rejects(ext.getDetail(`/${spec.detailBoard}/999999`), /HTTP 404/);
    await assert.rejects(ext.getDetail("/bad"), /잘못된 작품 주소/);
    reset();
    add("GET", `${BASE}/${spec.detailBoard}/5`, html(200, "<html><body>nothing</body></html>"));
    await assert.rejects(ext.getDetail(`/${spec.detailBoard}/5`), /작품 제목을 찾지 못했습니다/);
    reset();
    add("GET", `${BASE}/${spec.detailBoard}/5`, html(200, `<html><body><div id="bo_v_movinfo"><h3>제목</h3></div><div id="other_list"><ul></ul></div></body></html>`));
    await assert.rejects(ext.getDetail(`/${spec.detailBoard}/5`), /회차 목록을 찾지 못했습니다/);

    // all board requests fail -> listing error
    reset();
    add("GET", new RegExp(`${BASE}/.*\\?&sst=wr_hit&page=1$`), json(503, "down"));
    await assert.rejects(ext.getPopular(1), /목록을 불러오지 못했습니다/);

    // base_url preference
    reset();
    prefs = { base_url: "https://tvwiki28.site/" };
    for (const board of spec.boards) {
        add("GET", new RegExp(`^https://tvwiki28\\.site/${board}\\?&sst=subidx&page=1$`), html(200, listingHtml(board, 1, 1, 1)));
    }
    await ext.getLatestUpdates(1);
    assert.equal(reqs("GET", `https://tvwiki28.site/${spec.boards[0]}?&sst=subidx&page=1`).length, 1);
    assert.equal(ext.getHeaders(BASE).Referer, "https://tvwiki28.site/");
    assert.equal(ext.getHeaders("https://img.example/x.jpg").Referer, "https://img.example/");

    console.log(spec.file, "ok");
}

console.log("PASS");
