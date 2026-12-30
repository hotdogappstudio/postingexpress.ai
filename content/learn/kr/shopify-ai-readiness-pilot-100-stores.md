---
title: "홍콩으로 분류된 Shopify 스토어 100곳의 AI 검색 준비 상태를 확인했습니다"
description: "자체 파일럿 연구: 공개된 홍콩 스토어 목록에서 고른 Shopify 스토어 100곳의 OAI-SearchBot, GPTBot, llms.txt, 홈페이지 스키마를 확인했습니다. 조사 방법과 솔직한 한계도 함께 담았습니다."
level: intermediate
topic: ecommerce
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "이번 100곳 파일럿에서 robots.txt로 OAI-SearchBot(ChatGPT 검색)을 차단한 스토어는 0%였습니다."
  - "3%는 GPTBot을 차단했고, 4%는 llms.txt가 없었으며, 7%는 홈페이지에서 스키마가 감지되지 않았습니다."
  - "이제 Shopify 플랫폼 기본 설정이 여러 대형 스토어의 /llms.txt에 Agent Instructions를 제공합니다."
  - "크롤러가 기술적으로 접근할 수 있다고 해서 추천받는 것은 아닙니다. AI 언급은 따로 측정해야 합니다."
faq:
  - q: "GPTBot을 차단하면 스토어가 ChatGPT 검색에서 사라지나요?"
    a: "그것만으로는 아닙니다. OpenAI 문서에 따르면 OAI-SearchBot은 ChatGPT 검색용이고 GPTBot은 학습용입니다. 이번 파일럿에서는 OAI-SearchBot 차단만 ‘ChatGPT 검색에 노출되기 어려운’ 상태로 보았습니다."
  - q: "100곳이면 충분한가요?"
    a: "이것은 전수 조사가 아니라 파일럿 단계의 1차 자료입니다. 표본 추출 기준(StoreDetector의 홍콩 분류 목록)과, 요청 제한 때문에 일부 후보를 읽지 못했다는 점을 밝혀 두었습니다."
  - q: "스토어 평가에 유료 AI를 사용했나요?"
    a: "아니요. 일괄 작업은 홈페이지, robots.txt, llms.txt만 내려받습니다. 저희 공개 도구와 같은 종류의 무료 점검입니다."
related: ["ai-crawlers-robots-txt", "llms-txt-explained", "schema-markup-guide", "measure-ai-visibility", "shopify-guide"]
cta:
  text: "내 robots.txt가 GPTBot, OAI-SearchBot 등 AI 크롤러를 허용하는지 확인해 보세요."
  button: "무료 robots.txt 검사기 열기"
  to: "/tools/robots-checker"
editor: true
translatedFrom: "755d1d549fde9e62"
translatedFromCard: "2b1a7fdb7057788a"
---

공개 스토어 목록에서 홍콩으로 분류된, 운영 중인 Shopify 스토어 100곳을 대상으로 **기술 파일럿 점검**을 진행했습니다. 질문은 간단했습니다. 저희 스캐너가 이미 측정하는 세 가지 신호(robots.txt의 크롤러 규칙, `llms.txt` 파일, 홈페이지 스키마 마크업)를 기준으로 ChatGPT에게 ‘보이지 않는’ 스토어가 얼마나 될까요?

결론은 자극적인 헤드라인과 다릅니다. **100곳 중 OAI-SearchBot을 차단한 스토어는 한 곳도 없었습니다**. OAI-SearchBot은 OpenAI가 ChatGPT 검색용이라고 밝힌 크롤러입니다. GPTBot(학습용)을 차단한 곳, 홈페이지 스키마가 없는 곳, `llms.txt`가 없는 곳은 각각 몇 곳 있었습니다. 표본 대부분은 이미 ChatGPT 관련 크롤러를 허용하고 구조화 데이터를 제공하고 있습니다.

이것은 파일럿이며, 아시아의 모든 Shopify 스토어를 대상으로 한 전수 조사가 아닙니다. 아래 수치는 모두 저희가 완전히 읽을 수 있었던 스토어에서만 나온 것입니다.

::stat-row
---
items:
  - value: "0%"
    label: "100곳 파일럿 중 robots.txt에서 OAI-SearchBot(ChatGPT 검색)을 차단한 비율."
    source: "SEOExpress.ai AI 준비도 파일럿, 2026년 12월(n=100, Shopify 스토어)"
  - value: "3%"
    label: "GPTBot(OpenAI 학습용 크롤러)을 차단한 비율."
    source: "SEOExpress.ai AI 준비도 파일럿, 2026년 12월(n=100)"
  - value: "7%"
    label: "홈페이지에서 스키마 마크업이 감지되지 않은 비율."
    source: "SEOExpress.ai AI 준비도 파일럿, 2026년 12월(n=100)"
---
::

## 측정한 항목

공개 도구와 가입 전 스캔에 쓰는 HTTP 기반 무료 점검을 그대로 사용했습니다. 유료 AI 호출도, 고객용 전체 GEO 보고서도 없었습니다.

| 신호 | 읽는 방법 | 중요한 이유 |
|---|---|---|
| **OAI-SearchBot** | 홈페이지 경로에 대한 robots.txt 규칙 | ChatGPT 검색에서 인용할 사이트를 찾는 OpenAI의 크롤러 |
| **GPTBot** | 같은 robots.txt 판독기 | 학습 및 모델 데이터 수집. 검색과는 별개의 결정입니다 |
| **ChatGPT-User** | 같은 robots.txt 판독기 | 사람이 ChatGPT에게 페이지를 열어 달라고 할 때 페이지를 가져옵니다 |
| **llms.txt** | `/llms.txt`를 GET 요청하고, 본문이 HTML이 아니며 20자보다 길면 있는 것으로 봅니다 | 일부 에이전트가 읽는 일반 텍스트 안내도. 주요 업체가 모두 사용을 확인한 것은 아닙니다 |
| **스키마** | 홈페이지의 JSON-LD `@type`과 microdata `itemtype` | 기계가 비즈니스, 상품, 자주 묻는 질문을 이해하도록 돕습니다 |

이 연구에서 ‘ChatGPT 검색에 노출되기 어렵다’는 것은 **OAI-SearchBot이 차단된 경우**를 뜻합니다. GPTBot만 차단한 경우는 ChatGPT 검색에서 보이지 않는 것으로 보지 않았습니다. 이는 OpenAI가 학습용 크롤러와 검색용 크롤러를 구분해 설명한 내용, 그리고 저희 제품에서 이미 보여 주는 팁과 일치합니다.

## 표본을 만든 방법

1. 공개된 [StoreDetector 홍콩 Shopify 목록](https://storedetector.com/shopify-stores/hong-kong)에서 후보 도메인을 가져왔습니다(2026년 12월 중순 기준, 트래픽 순위 표).
2. 저희 일괄 스크립트(`scripts/benchmark-ai-readiness.mjs`)로 각 후보를 점검했습니다: 홈페이지, robots.txt, llms.txt, Shopify 감지, 스키마 유형.
3. 플랫폼 감지기로 **Shopify**임이 확인되고 홈페이지를 읽을 수 있었던 스토어만 남겼습니다.
4. Shopify로 확인된 스토어 중 후보 순서대로 처음 **100**곳을 파일럿 표본으로 고정했습니다.

국가 분류는 목록에서 가져온 것이며, 저희가 최상위 도메인(TLD)으로 시장을 추측한 것이 아닙니다. 목록의 일부 브랜드는 해외에도 판매합니다. ‘홍콩 분류’는 표본 추출 기준일 뿐, 모든 판매자가 현지 매장만 운영한다는 증거가 아닙니다.

::callout{type="warning" title="파일럿의 한계"}
모든 후보를 포함하지는 못했습니다. 일부 서버가 자동 요청에 요청 제한이나 확인 절차(HTTP 429)를 적용했기 때문입니다. 이번 파일럿은 저희가 완전히 읽은 처음 100곳의 Shopify 스토어이며, 해당 목록에 있는 홍콩 분류 스토어 12,000곳 이상 중에서 무작위로 뽑은 것이 아닙니다. 예의 바른 크롤러에 응답하는 스토어 쪽으로 결과가 치우쳤을 수 있습니다.
::

## 결과

### ChatGPT 크롤러

| 봇 | 허용 | 차단 |
|---|---|---|
| OAI-SearchBot | 100 (100%) | 0 (0%) |
| ChatGPT-User | 100 (100%) | 0 (0%) |
| GPTBot | 97 (97%) | 3 (3%) |

따라서 읽을 수 있었던 이 표본에서는 **robots.txt로 ChatGPT 검색 접근을 막은 경우가 거의 없었습니다**. 남은 격차는 다른 곳에 있습니다. 콘텐츠 품질, 인용, 그리고 사람들이 질문했을 때 AI 어시스턴트가 실제로 그 브랜드를 언급하는지입니다. 이는 전체 AI 가시성 스캔이 측정하는 부분이며, 이번 기술 파일럿의 범위는 아닙니다.

### llms.txt

| 있음 | 없음 |
|---|---|
| 96 (96%) | 4 (4%) |

표본 확인 결과, 많은 파일이 브랜드가 직접 작성한 llms.txt가 아니라 쇼핑 에이전트용 Shopify 형식의 “**Agent Instructions**”(Shop skill / UCP)였습니다. 그래도 저희 정의로는 실제 `/llms.txt` 응답입니다. 또한 소규모 판매자가 예전에 건너뛰던 작업의 상당 부분을 이제 플랫폼 기본 설정이 대신한다는 뜻이기도 합니다.

주요 AI 업체가 모두 질문에 답할 때 llms.txt를 사용한다고 확인한 것은 아닙니다. 파일이 없다면 적은 비용으로 고칠 수 있는 부분으로 보고, 보이지 않는다는 증거로 여기지 마세요.

### 홈페이지 스키마

| 스키마 유형 발견 | 발견되지 않음 |
|---|---|
| 93 (93%) | 7 (7%) |

대부분의 스토어는 이미 최소한 Organization(또는 비슷한 유형) JSON-LD를 제공합니다. 홈페이지 스키마가 없는 소수의 스토어가 이번 파일럿에서 더 분명한 기술적 공백입니다.

### ‘세 가지 모두 약한’ 경우

OAI-SearchBot을 차단하고, **동시에** llms.txt가 없으며, **동시에** 스키마도 없는 스토어는 **100곳 중 0곳**이었습니다. 이 표본에서는 무서운 조합이 거의 나타나지 않습니다.

::bar-chart
---
title: "100곳 파일럿에서 각 공백이 있는 비율"
unit: "%"
max: 100
items:
  - label: "OAI-SearchBot 차단"
    value: 0
  - label: "GPTBot 차단"
    value: 3
  - label: "llms.txt 없음"
    value: 4
  - label: "홈페이지 스키마 없음"
    value: 7
source: "SEOExpress.ai AI 준비도 파일럿, 2026년 12월(n=100, Shopify 스토어)"
---
::

## Shopify 판매자에게 주는 의미

1. **robots.txt가 ChatGPT 대응의 가장 큰 문제라고 단정하지 마세요.** 이번 파일럿에서는 그런 경우가 드물었습니다. 그래도 기본 설정과 앱은 바뀌므로 검사기로 확인하세요.
2. 학습 거부가 중요하다면 **GPTBot은 따로 확인하세요.** 세 곳은 검색 크롤러를 열어 둔 채 GPTBot만 차단했습니다.
3. 앱 설정 화면만 보지 말고 **실제 홈페이지에서 스키마를 확인하세요.** 일곱 곳에서는 스키마를 전혀 감지하지 못했습니다.
4. **이제 대형 Shopify 스토어에는 llms.txt가 널리 있습니다.** 플랫폼의 에이전트 파일인 경우가 많습니다. 없다면 하나 만드세요. 내용이 일반적이라면 요약과 링크를 개선할 수 있습니다.
5. **기술적 준비 ≠ 추천.** 크롤러를 허용하고 스키마를 제공해도 ChatGPT가 내 이름을 말해 준다는 보장은 없습니다. 고정된 질문 목록이나 가시성 스캔으로 언급을 측정하세요.

## 내 스토어를 확인하는 방법

- [AI 크롤러 robots.txt 검사기](/tools/robots-checker): GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot 등
- [llms.txt 생성기](/tools/llms-txt-generator)
- [스키마 마크업 생성기](/tools/schema-generator)
- 함께 읽기: [허용할 AI 크롤러](/learn/ai-crawlers-robots-txt), [llms.txt 설명](/learn/llms-txt-explained), [스키마 마크업 가이드](/learn/schema-markup-guide)

## 조사 방법 참고

- **수집 날짜:** 2026년 12월 16–17일(UTC).
- **판독 방식:** 무료 검사기와 같은 robots.txt 로직(RFC 방식의 그룹 및 최장 일치 규칙), 홈페이지 HTML과 헤더(필요하면 DNS)로 Shopify 감지, 홈페이지 JSON-LD와 microdata로 스키마 확인.
- **OpenRouter 미사용, 사이트 전체 크롤링 없음:** 이 연구는 홈페이지 수준의 신호만 봅니다.
- **재현성:** 집계 지표는 제품 저장소의 `research/ai-readiness-2026/summary.json`에 고정해 두었습니다. 잠재 고객 목록이나 이메일은 공개하지 않습니다.

같은 스크립트로 표본을 약 500곳까지 늘리고, 공백의 비율이 달라지면 업데이트를 공개할 계획입니다.

## 결론

1차 자료를 찾는 기자와 운영자를 위해 정리하면: **2026년 12월에 확인한, 읽을 수 있는 홍콩 분류 Shopify 스토어 100곳 중 0%가 ChatGPT 검색 크롤러를 차단했고, 3%가 GPTBot을 차단했으며, 4%는 llms.txt가 없었고, 7%는 홈페이지 스키마가 없었습니다.** 흥미로운 점은 ‘모두가 보이지 않는다’가 아니라 ‘Shopify의 기본 수준이 올라가고 있으니, 이제 차별화는 콘텐츠, 인용, 측정된 AI 언급에서 나온다’는 것입니다.
