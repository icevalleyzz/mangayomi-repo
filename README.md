# 망가요미 애니라이프 소스 (anilife01.tv)

Mangayomi Glitch용 애니메이션 확장입니다. `https://anilife01.tv` 의 공개 JSON API를 사용합니다.

## 설치

Mangayomi → **더보기 → 설정 → 둘러보기 → 애니메이션 저장소 → 저장소 URL 추가** 에 아래 주소를 넣으세요.

```
https://icevalleyzz.github.io/mangayomi-repo/index.json
```

## 기능

- 인기순 / 최근 업데이트 목록
- 검색 (정렬, 연도, 상태, 요일, 유형, 장르 필터)
- 작품 상세 및 회차 목록 (최신 회차가 위)
- 회차 재생
  - `anilife` / `reanime` / `linkkf` 소스: aniplayer1.site 마스터 m3u8을 화질별로 분리해 반환, 자막(VTT) 포함
  - `tvwiki` 소스: bunny-video.com 플레이어 → everyN.poorcdn.com `c.html` HLS 재생목록을 `createHlsProxyUrl`로 프록시 (AES-128 키 포함)
- 소스 설정의 **사이트 주소** 로 도메인이 바뀌었을 때 대응

## 구성

```
src/anime/anilife.js    소스 코드
src/icon/anilife.png    아이콘 (사이트 apple-touch-icon 180x180)
docs/                   GitHub Pages 배포본 (index.json, repo.json, anime/, icon/)
test/check-anilife.mjs  오프라인 체크 (Node 18+)
test/live-smoke.mjs     실사이트 스모크 테스트
```

## 빌드 / 업데이트

`src/anime/anilife.js` 의 `version` 을 올린 뒤:

```sh
rm -rf docs
node "<스킬 경로>/scripts/build-repo.mjs" src docs https://icevalleyzz.github.io/mangayomi-repo "애니라이프"
node test/check-anilife.mjs
```

## 참고

- 작성 시점(2026-12-25) 기준 `anilife`/`reanime`/`linkkf` 소스의 세그먼트 CDN(`*.space`)이 Cloudflare 403(1027)을 반환했습니다. 사이트 플레이어에서도 같은 상태라면 CDN 측 문제이며, 복구되면 그대로 재생됩니다.
- 소스는 `april/mangayomi` glitch 런타임 기준으로 작성했습니다. `tvwiki` 재생에는 `createHlsProxyUrl` 이 필요합니다.
