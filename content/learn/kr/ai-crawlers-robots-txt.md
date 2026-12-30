---
title: "AI 크롤러와 robots.txt: 어떤 크롤러를 허용하고 차단할까요?"
description: "GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Google-Extended 등 AI 크롤러가 하는 일을 표로 정리하고, 복사해 바로 쓰는 robots.txt 규칙을 알려 드립니다."
level: intermediate
topic: technical
published: "2026-12-08"
updated: "2026-12-08"
readMinutes: 8
paths: ["ai:4"]
takeaways:
  - "AI 기업은 작업마다 다른 크롤러를 운영합니다. 답변에 인용할 출처를 찾는 크롤러, 사용자의 요청으로 페이지를 가져오는 크롤러, 모델 학습용 데이터를 수집하는 크롤러가 따로 있습니다. 각각을 따로 허용하거나 차단할 수 있습니다."
  - "추천받고 싶다면 답변·검색용 크롤러(예: OAI-SearchBot, Claude-SearchBot, PerplexityBot)와 일반 검색 크롤러(Googlebot, Bingbot)를 차단하지 말아야 합니다."
  - "GPTBot, ClaudeBot, Google-Extended 같은 학습용 크롤러를 차단하는 것은 별개의 결정이며, 그것만으로 AI 답변이나 Google 검색에서 빠지지는 않습니다."
  - "robots.txt는 자물쇠가 아니라 요청입니다. 무료 검사기로 결과를 확인하고, 방화벽이나 CDN도 함께 점검하세요."
faq:
  - q: "GPTBot을 차단하면 ChatGPT가 더 이상 저를 추천하지 않게 되나요?"
    a: "OpenAI는 크롤러 설정이 서로 독립적이라고 밝히고 있습니다. GPTBot은 학습 데이터와 관련이 있고, OAI-SearchBot은 ChatGPT 검색에 사이트를 노출하는 데 쓰입니다. GPTBot만 차단해서는 검색 답변에서 빠지지 않겠지만, OpenAI의 최신 문서에서 확인하세요."
  - q: "Google-Extended를 차단하면 Google 순위가 떨어지나요?"
    a: "아닙니다. Google은 Google-Extended를 콘텐츠가 Gemini와 특정 AI 용도에 사용될지를 정하는 제어 수단이라고 설명합니다. Google 검색과 AI Overviews는 Googlebot에 의존합니다."
  - q: "모든 크롤러가 robots.txt를 따르나요?"
    a: "평판이 좋은 크롤러는 따르지만, 준수 여부는 자율에 맡겨져 있습니다. 사용자가 시작한 가져오기 도구(사람이 어시스턴트에게 페이지를 열어 달라고 요청하는 경우)는 운영사에 따라 다르게 취급될 수 있습니다. 강제로 막아야 한다면 방화벽이나 서버 규칙을 사용하세요."
  - q: "robots.txt는 어디에 두나요?"
    a: "도메인의 루트에 둡니다. 주소는 https://yourdomain.com/robots.txt 형태입니다. 하위 도메인마다 별도의 파일이 필요합니다."
  - q: "어떻게 테스트하나요?"
    a: "저희의 무료 AI 크롤러 robots.txt 검사기를 사용하면 됩니다. 표준 robots.txt 규칙에 따라 파일을 읽고 각 크롤러의 상태를 보여 줍니다."
related: ["llms-txt-explained", "how-ai-assistants-choose-who-to-recommend", "measure-ai-visibility", "what-is-geo"]
cta:
  text: "내 robots.txt가 무엇을 허용하는지 확실하지 않다면 무료 AI 크롤러 robots.txt 검사기로 몇 초 만에 확인해 보세요."
  button: "무료 검사기 열기"
  to: "/tools/robots-checker"
translatedFrom: "5f1c354260ff169d"
---

**robots.txt**는 웹사이트의 루트에 있는 일반 텍스트 파일로, 사이트의 어느 부분을 가져가도 되는지 크롤러에게 알려 줍니다. AI 노출도 측면에서는 새로운 의미로 중요해졌습니다. 일부 AI 크롤러는 답변에 인용할 출처를 찾는데, 이를 차단하면 내 업체가 언급될 가능성이 크게 낮아집니다.

::callout{type="tip" title="내 파일부터 확인하기"}
[무료 AI 크롤러 robots.txt 검사기](/tools/robots-checker)를 사용하면 아래 크롤러 가운데 어떤 것이 지금 내 메인 페이지에 접근할 수 있는지 볼 수 있습니다.
::

## AI 크롤러가 하는 3가지 일

| 작업 | 일어나는 일 | 차단하면 생기는 결과 |
|---|---|---|
| **검색과 답변** | 어시스턴트가 페이지를 찾아 인용할 수 있도록 크롤러가 페이지의 색인을 생성함 | 해당 어시스턴트의 답변에 인용될 가능성이 크게 낮아짐 |
| **사용자 요청에 따른 가져오기** | 사용자가 어시스턴트에게 페이지를 열어 달라고 요청하면 가져오기 도구가 그 페이지를 방문함 | 요청을 받아도 어시스턴트가 내 페이지를 읽지 못할 수 있음 |
| **학습** | 모델을 만들거나 개선하기 위해 콘텐츠를 수집함 | 내 콘텐츠가 학습에 사용되지 않음(규칙을 따르는 크롤러에 한함) |

## AI 크롤러와 검색 크롤러 참고 표

이름과 동작은 이 글을 쓰는 시점에 각 운영사가 문서로 밝힌 내용입니다. 내용이 바뀌므로, 이를 근거로 삼기 전에 운영사의 페이지에서 확인하세요.

| User-agent 토큰 | 운영사 | 작업 | 추천받는 것이 목표라면 |
|---|---|---|---|
| `Googlebot` | Google | 검색 크롤링. AI Overviews의 출처이기도 함 | 허용 |
| `Bingbot` | Microsoft | Copilot에 정보를 공급하는 Bing 검색 | 허용 |
| `OAI-SearchBot` | OpenAI | ChatGPT 검색에 사이트를 노출 | 허용 |
| `ChatGPT-User` | OpenAI | ChatGPT 사용자가 요청하면 페이지를 가져옴 | 허용 |
| `GPTBot` | OpenAI | 학습 데이터 수집 | 직접 선택 |
| `Claude-SearchBot` | Anthropic | Claude 검색 결과 개선 | 허용 |
| `Claude-User` | Anthropic | Claude 사용자가 요청하면 페이지를 가져옴 | 허용 |
| `ClaudeBot` | Anthropic | 학습 데이터 수집 | 직접 선택 |
| `PerplexityBot` | Perplexity | Perplexity가 인용할 수 있는 페이지의 색인 생성 | 허용 |
| `Perplexity-User` | Perplexity | 사용자가 요청하면 페이지를 가져옴 | 허용 |
| `Google-Extended` | Google | 제어 토큰: Gemini와 특정 AI 용도에 콘텐츠를 사용할지 여부 | 직접 선택(검색에는 영향 없음) |
| `Applebot-Extended` | Apple | 제어 토큰: Apple AI 모델에 콘텐츠를 사용할지 여부 | 직접 선택 |
| `CCBot` | Common Crawl | 모델 학습에 널리 쓰이는 공개 웹 데이터 세트 | 직접 선택 |
| `Meta-ExternalAgent` | Meta | Meta AI 모델용 콘텐츠 수집 | 직접 선택 |
| `Bytespider` | ByteDance | ByteDance AI 제품용 콘텐츠 수집 | 직접 선택 |
| `Amazonbot` | Amazon | Alexa와 Amazon AI 답변 | 관련이 있다면 허용 |

## 흔한 3가지 목표별 복사·붙여넣기 규칙

### 목표 1: 모든 곳에서 노출되기(학습도 허용)

robots.txt가 아예 없을 때도 이와 같은 결과가 됩니다. 비공개 영역은 계속 차단해 두세요.

```text
User-agent: *
Disallow: /admin/
Disallow: /cart/
Disallow: /checkout/

Sitemap: https://yourdomain.com/sitemap.xml
```

### 목표 2: AI 답변에는 인용되되, 모델 학습에는 사용 거부

```text
User-agent: GPTBot
Disallow: /

User-agent: ClaudeBot
Disallow: /

User-agent: Google-Extended
Disallow: /

User-agent: CCBot
Disallow: /

User-agent: Applebot-Extended
Disallow: /

User-agent: *
Disallow: /admin/
Disallow: /cart/
Disallow: /checkout/

Sitemap: https://yourdomain.com/sitemap.xml
```

검색·답변용 크롤러(OAI-SearchBot, ChatGPT-User, Claude-SearchBot, PerplexityBot 등)는 언급되어 있지 않으므로 `*` 규칙을 따르며, 공개 페이지를 읽을 수 있습니다.

### 목표 3: 모든 AI 크롤러 차단

어떤 AI 제품도 내 콘텐츠를 사용하거나 인용하지 않기를 바라고, 추천받지 못할 가능성이 높다는 점을 받아들일 때에만 이 방법을 선택하세요.

```text
User-agent: GPTBot
User-agent: OAI-SearchBot
User-agent: ChatGPT-User
User-agent: ClaudeBot
User-agent: Claude-SearchBot
User-agent: Claude-User
User-agent: PerplexityBot
User-agent: Perplexity-User
User-agent: Google-Extended
User-agent: CCBot
Disallow: /
```

## 내 사업에 맞는 선택은 무엇일까요?

| 사업체 유형 | 일반적인 선택 | 이유 |
|---|---|---|
| 지역 업체, 상점, 식당, 병원 | 목표 1 또는 2 | 검색되고 추천받기를 원함 |
| 온라인 스토어 | 목표 1 또는 2 | AI 답변에 나온 제품 정보가 구매자를 데려올 수 있음 |
| 유료 콘텐츠를 제공하는 매체 | 목표 2 또는 3 | 콘텐츠의 가치를 보호. 노출이 줄어드는 대가를 따져 볼 것 |
| 비공개 또는 회원 전용 사이트 | 목표 3에 로그인 추가 | 콘텐츠가 공개 색인에 들어가지 않게 함 |

## robots.txt와 관련된 숫자

Google은 이 파일을 읽는 방식에 대한 정확한 한도를 문서로 밝히고 있습니다. 다른 크롤러는 다를 수 있지만, 이 수치를 안전한 기준으로 삼을 수 있습니다.

::stat-row
---
items:
  - value: "500 KiB"
    label: "Google이 읽는 robots.txt의 최대 크기. 그 뒤에 나오는 규칙은 무시됩니다."
    source: "Google Search Central, robots.txt 사양"
    url: "https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt"
  - value: "24시간"
    label: "Google이 일반적으로 robots.txt를 캐시에 보관하는 시간. 따라서 변경 사항이 반영되기까지 최대 하루가 걸릴 수 있습니다."
    source: "Google Search Central, robots.txt 사양"
    url: "https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt"
  - value: "URL 50,000개"
    label: "사이트맵 파일 하나당 최대 개수(또는 압축하지 않은 상태로 50MB). 더 큰 사이트는 사이트맵을 여러 개 사용합니다."
    source: "Google Search Central, 사이트맵 만들기"
    url: "https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap"
---
::

## robots.txt가 없거나 문제가 있을 때 일어나는 일

파일의 내용만큼이나 파일이 어떻게 전달되는지도 중요합니다. 아래는 Google이 각 응답을 처리하는 방식입니다. 다른 크롤러는 다를 수 있으므로, 중요하게 여기는 크롤러는 직접 테스트해 보세요.

| 서버가 /robots.txt에 대해 반환하는 응답 | Google의 처리 방식 | 내 사이트의 위험 |
|---|---|---|
| **규칙이 담긴 200 응답** | 규칙을 따름 | 규칙이 올바르면 없음 |
| **404 또는 다른 4xx(429 제외)** | 파일이 없는 것으로 처리: 제한 없음 | 비공개 영역을 포함해 모든 것이 크롤링 가능해짐 |
| **리디렉션**(최대 5회 이동) | 따라감. 그 이후에는 404로 처리 | 리디렉션 루프가 생기면 규칙이 아무 경고 없이 사라짐 |
| **5xx 또는 429** | 최대 12시간 동안 크롤링을 멈춘 뒤, 최대 30일 동안 마지막으로 정상이었던 사본을 사용 | 서버가 고장 나면 사이트 전체의 크롤링이 멈출 수 있음 |
| **시간 초과 또는 DNS 오류** | 일반적으로 문제가 해결될 때까지 크롤링을 중단 | 크롤링과 AI 인용이 모두 중단됨 |

## 주요 플랫폼에서 수정하는 위치

메뉴는 바뀌므로, 현재 이름은 사용하는 플랫폼의 도움말 페이지에서 찾아보세요.

| 플랫폼 | robots.txt가 보통 있는 곳 | 흔한 함정 |
|---|---|---|
| **WordPress** | SEO 플러그인으로 수정하는 가상 파일 또는 사이트 루트에 있는 실제 파일 | 사이트 전체에서 크롤러가 오지 못하게 하는 보안 또는 개인정보 보호 설정 |
| **Shopify** | 자동 생성되는 파일로, 템플릿을 이용해 맞춤 설정 가능 | 수정할 수 없다고 단정하거나, 수정하다가 기본 규칙을 망가뜨리는 것 |
| **Wix** | 대시보드의 SEO 도구 영역에서 수정 가능 | 스테이징 설정이나 ‘hide from search’(검색에서 숨기기) 설정을 켜 둔 채로 두는 것 |
| **Squarespace** | 자동으로 생성되며 수정 범위가 제한적 | 사이트 전체의 검색 노출 토글을 실수로 사용하는 것 |
| **자체 제작 사이트 또는 호스팅** | 사이트 루트에 있는 텍스트 파일 | 크롤러가 찾아보지 않는 하위 폴더에 업로드하는 것 |
| **Cloudflare 또는 다른 CDN** | robots.txt가 아니라 봇 또는 AI 크롤러 설정에 있음 | robots.txt의 허용 설정보다 우선 적용되는 원클릭 AI 봇 차단 |

## 피해 크기순으로 본 실수

검색되고 싶은 사업체에 각 실수가 얼마나 큰 손해를 주는지 저희 편집팀이 매긴 순위입니다.

::ranking-table
---
title: "robots.txt와 크롤러 관련 실수(편집팀 평가)"
scoreLabel: "피해"
headers: ["발생 빈도", "발견하기 쉬운 정도"]
rows:
  - name: "개발 또는 스테이징 단계에서 남겨 둔 사이트 전체 Disallow: /"
    score: 98
    cells: ["흔함", "검사기로 쉽게 발견"]
  - name: "AI 봇과 알 수 없는 봇을 차단하는 CDN 또는 방화벽"
    score: 90
    cells: ["흔함", "어려움: robots.txt에는 보이지 않음"]
  - name: "학습만 차단하려다 검색 크롤러(OAI-SearchBot, PerplexityBot)까지 차단"
    score: 84
    cells: ["흔함", "검사기로 쉽게 발견"]
  - name: "/robots.txt의 서버 오류 또는 리디렉션 루프"
    score: 78
    cells: ["가끔", "보통"]
  - name: "엉뚱한 하위 도메인의 파일에 넣은 규칙"
    score: 62
    cells: ["가끔", "보통"]
  - name: "파일이 500 KiB를 넘어 뒤쪽 규칙이 무시됨"
    score: 40
    cells: ["드묾", "보통"]
---
::

## 헷갈리기 쉬운 규칙

1. **user-agent마다 그룹은 하나입니다**. 크롤러는 자기 이름이 적힌 가장 구체적인 그룹을 따릅니다. `GPTBot`에 전용 그룹이 있으면 `*` 규칙은 더 이상 그 크롤러에 적용되지 않습니다.
2. **규칙의 순서는 결과를 정하지 않습니다**. 일치하는 규칙 가운데 가장 긴 것이 우선하며, 길이가 같으면 `Allow`가 우선합니다.
3. **비어 있는 `Disallow:`는 모든 것을 허용합니다**. `Disallow: /`는 모든 것을 차단합니다.
4. **하위 도메인마다 별도의 파일이 필요합니다**. `shop.yourdomain.com/robots.txt`는 별개의 파일입니다.
5. **보안을 robots.txt에 맡기지 마세요**. robots.txt로 차단한 페이지도 여전히 링크로 연결될 수 있고 사람들이 볼 수 있습니다.
6. **robots.txt는 색인 생성이 아니라 크롤링을 차단합니다**. 페이지를 검색 결과에 나오지 않게 하려면 크롤러가 접근할 수 있는 페이지에 `noindex` 규칙을 사용해야 합니다.

## 크롤러가 차단되는 또 다른 곳: 방화벽 또는 CDN

많은 사이트가 robots.txt 규칙 없이도 AI 봇을 차단하고 있습니다. 보안 플러그인, 웹 애플리케이션 방화벽, CDN은 알 수 없는 봇에 확인 절차를 요구하거나 접근을 거부할 수 있으며, 일부 CDN은 원클릭 AI 봇 차단 기능을 제공하는데 새 사이트에서는 기본으로 켜져 있을 수 있습니다. 검사기에 ‘허용됨’이라고 나오는데도 어시스턴트가 여전히 페이지를 읽지 못한다면 다음을 살펴보세요.

- CDN 또는 방화벽의 봇 또는 AI 크롤러 설정.
- 봇 차단 기능이 있는 WordPress 보안 플러그인.
- 호스팅 단계의 요청 속도 제한 또는 국가별 차단.

## 제대로 적용됐는지 확인하기

::process-steps
---
title: "4단계 확인"
items:
  - title: "robots.txt 열어 보기"
    body: "브라우저에서 https://yourdomain.com/robots.txt 주소로 들어가 내용을 읽어 보세요. HTML 페이지가 보인다면 파일이 없는 것입니다."
  - title: "검사기 실행하기"
    body: "무료 AI 크롤러 robots.txt 검사기로 메인 페이지에 대한 각 크롤러의 상태를 확인하세요."
  - title: "서버 로그 확인하기"
    body: "로그에서 크롤러 이름을 찾아, 크롤러가 방문하고 있고 정상 응답을 받고 있는지 확인하세요."
  - title: "어시스턴트로 테스트하기"
    body: "검색 기능이 있는 어시스턴트에게 내 사이트의 페이지 하나를 요약해 달라고 요청해, 읽을 수 있는지 확인하세요."
---
::

## 다음 단계

사람들이 자주 묻는 또 하나의 파일에 대해서는 [llms.txt 알아보기](/learn/llms-txt-explained)를, 더 큰 그림은 [AI 어시스턴트는 누구를 추천할지 어떻게 정할까요?](/learn/how-ai-assistants-choose-who-to-recommend)를 읽어 보세요. 검사기는 파일 하나만 읽습니다. [무료 웹사이트 점검](/free-check)에서도 어떤 AI 크롤러가 내 사이트를 읽을 수 있는지 볼 수 있으며, 사이트의 다른 기술적 문제도 함께 알려 드립니다.
