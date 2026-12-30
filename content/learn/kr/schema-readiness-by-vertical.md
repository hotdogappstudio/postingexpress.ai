---
title: "업종별 홈페이지 스키마 준비도"
description: "뷰티·패션·전자·식품·B2B 사이트 138곳의 Organization, Product, FAQ 스키마 파일럿입니다."
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "업종 다섯 곳, 읽을 수 있었던 사이트 138곳."
  - "스키마 없음 비율은 업종마다 다릅니다 — 결과 표를 보세요."
  - "홈페이지 FAQPage는 많은 표본에서 여전히 드뭅니다."
  - "앱 화면만이 아니라 실제 HTML의 JSON-LD를 확인하세요."
faq:
  - q: "모든 상품 페이지를 크롤했나요?"
    a: "아니요. 이번 파일럿은 홈페이지 수준 스키마만입니다."
  - q: "홈페이지에 Product 스키마가 없으면 실패인가요?"
    a: "항상은 아닙니다. 많은 브랜드는 상품 URL에 Product 마크업을 둡니다. 홈페이지의 Organization이 더 분명한 기본 누락입니다."
related: ["schema-markup-guide", "eeat-explained", "how-ai-assistants-choose-who-to-recommend"]
cta:
  text: "비즈니스 유형에 맞는 JSON-LD를 생성하세요."
  button: "무료 스키마 생성기 열기"
  to: "/tools/schema-generator"
editor: true
translatedFrom: "9835b1fe3f10c5bf"
translatedFromCard: "28374d7d680fcea6"
---

다섯 업종 — **뷰티, 패션, 전자, 식품, B2B** — 의 홈페이지 구조화 데이터를 점검했습니다. 스키마 유무, Organization/LocalBusiness, Product, FAQPage를 찾았습니다.

::stat-row
---
items:
  - value: "138"
    label: "이번 파일럿의 업종 표본 다섯 곳에 걸친 사이트 수."
    source: "SEOExpress.ai 업종별 스키마 파일럿, 2026년 12월"
  - value: "5"
    label: "같은 홈페이지 스키마 점검으로 비교한 업종 수."
    source: "SEOExpress.ai 업종별 스키마 파일럿, 2026년 12월"
  - value: "13.6%"
    label: "첫 업종 행의 스키마 없음 비율(전체 표 참고)."
    source: "SEOExpress.ai 업종별 스키마 파일럿, 2026년 12월"
---
::

## 업종별 결과

| 업종 | n | 스키마 없음 | Organization* | Product | FAQPage |
|---|---:|---:|---:|---:|---:|
| beauty | 22 | 13.6% | 77.3% | 9.1% | 0% |
| fashion | 17 | 11.8% | 64.7% | 5.9% | 0% |
| electronics | 28 | 32.1% | 53.6% | 3.6% | 0% |
| food | 21 | 42.9% | 38.1% | 9.5% | 4.8% |
| b2b | 50 | 22% | 66% | 6% | 18% |

\*Organization 열에는 LocalBusiness 유형 일치도 포함됩니다.

::bar-chart
---
title: "홈페이지 스키마가 없는 비율"
unit: "%"
max: 100
items:
  - label: "beauty"
    value: 13.6
  - label: "fashion"
    value: 11.8
  - label: "electronics"
    value: 32.1
  - label: "food"
    value: 42.9
  - label: "b2b"
    value: 22
source: "SEOExpress.ai 업종별 스키마 파일럿, 2026년 12월"
---
::

## 이것이 의미하는 바

1. **업종 블로그는 ‘Y 브랜드의 X%가 홈페이지 JSON-LD를 내지 않는다’고 말할 때 스키마 없음 열을 인용할 수 있습니다.**
2. **홈페이지 Product 스키마가 모든 비즈니스에 필수는 아닙니다** — 하지만 Organization 명확성은 보통 필요합니다.
3. **홈페이지 FAQPage는 많은 표본에서 여전히 드뭅니다.** FAQ는 질문이 있는 페이지에 두세요.
4. **마크업을 생성한 뒤 실제 HTML에서 확인하세요.**

## 도구

- [스키마 마크업 생성기](/tools/schema-generator)
- 가이드: [스키마 마크업 가이드](/learn/schema-markup-guide)

## 조사 방법 메모

- 홈페이지 JSON-LD와 microdata만(모든 상품 URL은 아님).
- 업종 태그는 크롤 풀의 큐레이션 목록에서 옵니다.
- 읽을 수 있는 사이트만; 응답한 후보가 적으면 n이 달라집니다.

## 이 파일럿을 읽는 방법

모든 비율은 **저희가 완전히 읽을 수 있었던 사이트**의 스냅샷으로 보세요. 인터넷 전수 조사가 아닙니다. 요청 제한·확인 절차를 걸거나 자동 요청을 끊는 호스트는 분모에 들어가지 않습니다. 그 편향은 보통 예의 바른 크롤러에 이미 응답하는 사이트에 유리합니다. 공정한 기술 기준선을 원하는 운영자에게는 유용하지만, 이 숫자가 한 시장의 모든 스토어를 나타낸다고 가장하면 정직하지 않습니다.

플랫폼이나 시장을 나란히 둘 때는 크롤러 규칙과 콘텐츠 품질 의견을 섞지 말고 **같은 신호**(예: GPTBot 차단)를 비교하세요. 이 연구 시리즈는 저희 무료 도구가 이미 보여주는 HTTP 계층에 의도적으로 머뭅니다. robots.txt 판정, `llms.txt` 존재와 간단한 품질 분류, 홈페이지(때로는 블로그) 스키마 유형, 사이트맵 선언, 언어 속성입니다. 유료 모델에게 브랜드가 인용받을 ‘자격’이 있는지 묻지 않습니다.

열의 **n**이 아주 작다면 인용할 때 그렇게 말하세요. 방향만 보여 주는 Wix나 퍼블리셔 칸도 표본 크기를 정직하게 밝히면 게시할 가치가 있습니다. 플랫폼 전체에 대한 바이럴 주장으로 바꾸는 것은 가치가 없습니다.

## 이 신호가 GEO에 여전히 중요한 이유

생성형 엔진 최적화는 프롬프트 목록과 브랜드 언급만이 아닙니다. 찾아보거나 검색하는 어시스턴트는 여전히 페이지를 **가져오고**, 구조를 파싱하며, 비즈니스가 분명한지 판단해야 합니다. robots.txt 규칙은 학습용 크롤러는 열어 둔 채 검색용 크롤러에서 조용히 빼 버릴 수 있고, 그 반대도 가능합니다. Organization 스키마가 없어도 크롤은 막히지 않지만, 당신이 누구인지에 대한 쉬운 기계 판독 라벨은 사라집니다. 비어 있거나 상투적인 `llms.txt`만으로 순위가 무너지지는 않습니다. 그래도 에이전트에게 중요한 페이지를 가리키는 값싼 자리입니다.

이 수정 중 어느 것도 측정된 AI 가시성(고정 프롬프트, 경쟁사 언급, 인용 추적)을 대체하지 않습니다. 자책골을 없앨 뿐입니다. 이 시리즈의 연구는 기자·에이전시·운영자가 일화를 재탕하지 않고 **1차 자료**를 인용할 수 있도록 존재합니다.

## 측정하지 않은 항목

- 사이트 전체 크롤, JavaScript로만 렌더링되는 콘텐츠, 로그인 페이지
- ChatGPT, Claude, Perplexity 또는 Google AI Overviews가 실제로 브랜드를 언급했는지
- 콘텐츠 품질, E-E-A-T 서술, 백링크 프로필
- 유료 광고, 앱스토어 존재, 마켓플레이스 등록
- 정확한 CDN 또는 WAF 벤더 지문(robots.txt 군집만 설명합니다)

언급 데이터가 필요하면 가시성 스캔이나 고정 프롬프트 패널을 돌리세요. 페이지 카피 도움이 필요하면 이번 HTTP 파일럿과는 다른 제품 작업입니다.

## 숫자를 확인한 뒤의 실무 체크리스트

1. 실제 `/robots.txt`를 열어 GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Google-Extended가 의도와 맞는지 확인하세요.
2. `/llms.txt`를 직접 가져오세요. 없으면 하나 만드세요. 일반 에이전트 스텁이면 실제 요약과 중요 URL을 추가하세요.
3. 홈페이지 소스에서 JSON-LD를 확인하세요. 최소한 Organization(또는 LocalBusiness)을 확인하고, 페이지 내용이 뒷받침할 때만 Product/FAQ/HowTo를 추가하세요.
4. `Sitemap:` 줄이 선언한 정확한 호스트에서 HTTP 200을 반환하는지 확인하세요.
5. `html lang`을 의도적으로 설정하세요. 실제로 로케일 변형이 있을 때만 hreflang을 추가하세요.
6. 보안 플러그인, CDN ‘AI bot’ 프리셋, 테마 변경 뒤에는 다시 확인하세요 — 템플릿 차단이 생기는 순간입니다.

## 재현성과 인용

이 연구의 집계 지표는 제품 저장소의 `research/benchmarks-2026/studies/schema-readiness-by-vertical/summary.json`에 고정되어 있습니다. 공유 크롤 풀은 `research/benchmarks-2026/pool/results.jsonl`에 있습니다. 리드 목록이나 이메일은 공개하지 않습니다. 수치를 인용할 때는 연구 제목, 월(2026년 12월), 그 수치 옆에 적힌 **n**을 밝히세요.

SEOExpress.ai의 관련 무료 도구: [AI 크롤러 robots.txt 검사기](/tools/robots-checker), [llms.txt 생성기](/tools/llms-txt-generator), [스키마 마크업 생성기](/tools/schema-generator). 관련 Learn 가이드: [AI 크롤러와 robots.txt](/learn/ai-crawlers-robots-txt), [llms.txt 설명](/learn/llms-txt-explained), [스키마 마크업](/learn/schema-markup-guide).

## 핵심 정리

**138**곳에 걸쳐 홈페이지 스키마 채택은 업종마다 여전히 다릅니다. 표를 각 산업의 모든 브랜드에 대한 주장이 아니라 인용 가능한 파일럿으로 쓰세요.
