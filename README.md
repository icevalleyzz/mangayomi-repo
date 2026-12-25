# 망가요미 확장 (애니라이프 · 티비위키)

Mangayomi Glitch용 애니메이션(영상) 확장 모음입니다.

## 설치

Mangayomi → **더보기 → 설정 → 둘러보기 → 애니메이션 저장소 → 저장소 URL 추가** 에 아래 주소를 넣으세요.

```
https://icevalleyzz.github.io/mangayomi-repo/index.json
```

## 포함된 소스

| 소스 | 사이트 | 게시판 |
| --- | --- | --- |
| 애니라이프 | anilife01.tv | 공개 JSON API (`/api/anime`, `/api/playback`) |
| 티비위키 애니 | tvwiki27.site | `animation` 일반 애니메이션, `ani_movie` 극장판 애니메이션 |
| 티비위키 영화 | tvwiki27.site | `movie` 영화, `kor_movie` 한국영화 |
| 티비위키 드라마 | tvwiki27.site | `drama` 드라마, `world` 해외드라마, `short_drama` 숏폼 드라마, `old_drama` 추억의 드라마 |

### 애니라이프

- 인기순 / 최근 업데이트 / 검색 + 필터(정렬, 연도, 상태, 요일, 유형, 장르 40종)
- `anilife`·`reanime`·`linkkf` 소스: aniplayer1.site 마스터 m3u8을 화질별로 분리 + VTT 자막
- `tvwiki` 소스: bunny-video.com 플레이어 → everyN.poorcdn.com `c.html` HLS를 `createHlsProxyUrl`로 프록시

### 티비위키 (애니 / 영화 / 드라마)

- 인기순(조회수 높은순) / 최신순 / 검색 + 정렬 필터(최신순, 최근 등록순, 조회수순, 좋아요순)
- 카테고리에 속한 게시판들의 목록·검색 결과를 합쳐서 반환
- 작품 상세: 제목, 포스터, 줄거리, 장르, 전체 회차(최신 회차가 위)
- 재생: `get_episode.php` → `create_session.php` → bunny-video.com 플레이어(`TVP_CONFIG`) → `c.html` HLS를 `createHlsProxyUrl`로 프록시 (AES-128 키 포함)
- 두 사이트 모두 소스 설정의 **사이트 주소** 로 도메인 변경에 대응

## 구성

```
src/anime/anilife.js           애니라이프 소스
src/anime/tvwiki_*.js          티비위키 소스 3종 (tools/gen-tvwiki.mjs 로 생성)
src/icon/*.png                 아이콘
tools/tvwiki.template.js       티비위키 소스 템플릿
tools/gen-tvwiki.mjs           템플릿 → 소스 3종 생성
docs/                          GitHub Pages 배포본 (index.json, repo.json, anime/, icon/)
test/check-anilife.mjs         애니라이프 오프라인 체크
test/check-tvwiki.mjs          티비위키 3종 오프라인 체크 (linkedom 사용)
test/live-smoke.mjs            애니라이프 실사이트 스모크
test/live-tvwiki.mjs           티비위키 실사이트 스모크
```

## 빌드 / 업데이트

```sh
npm install                     # linkedom (테스트 전용)
node tools/gen-tvwiki.mjs       # 티비위키 템플릿 수정 시
node test/check-anilife.mjs
node test/check-tvwiki.mjs
rm -rf docs
node "<스킬 경로>/scripts/build-repo.mjs" src docs https://icevalleyzz.github.io/mangayomi-repo "망가요미 확장"
node test/check-tvwiki.mjs docs/anime/tvwiki_anime.js   # 배포본 검증 (각 파일)
```

소스를 수정하면 해당 파일의 `version`(템플릿의 경우 `tools/tvwiki.template.js`)을 올려야 앱이 업데이트를 인식합니다.

## 참고

- 작성 시점(2026-12-25) 기준 애니라이프의 `anilife`/`reanime`/`linkkf` 소스 세그먼트 CDN(`*.space`)이 Cloudflare 403(1027)을 반환했습니다.
- 티비위키 계열(`tvwiki`) 재생은 `createHlsProxyUrl` 이 있으면(Mangayomi Glitch) 로컬 HLS 프록시 URL을, 없으면(MOA 등) 실제 `c.html` HLS 주소를 반환합니다. MOA는 자체 HLS 프록시로 재생합니다.
- TVWiki의 `/v/key7` 키 응답은 회차/요청에 따라 원본 16바이트이거나 Level7 난독화 JSON입니다. 확장이 둘 다 처리합니다: Glitch에는 `X-Hls-Key`(디코딩한 32-hex)로 넘기고, MOA에는 미디어 플레이리스트에 키를 `data:` URI로 인라인한 `data:` HLS로 반환합니다(MOA `parseInlineHls` 형식).
- MOA 호환: MOA의 Mangayomi 런타임은 HTTP 응답 본문을 1 MiB까지만 확장에 전달하므로, 회차 목록 HTML이 1 MiB를 넘는 장기 시리즈(예: 명탐정 코난 1171화)는 상세 조회가 `payload_limit`으로 실패할 수 있습니다(MOA 자체 제한).
- 티비위키는 예능/시사 게시판(`ent`, `sisa`, `ott_ent`, `old_ent`)은 현재 소스에 포함하지 않았습니다.
