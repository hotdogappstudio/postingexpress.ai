---
title: "llms.txt 알아보기: 할 수 있는 일과 할 수 없는 일"
description: "llms.txt가 무엇인지, 어떻게 작성하는지, 실제로 누가 읽는지, 그리고 왜 GEO의 핵심 전략이 아니라 작은 보완 수단으로 삼아야 하는지 설명합니다."
level: intermediate
topic: geo
published: "2026-12-08"
updated: "2026-12-08"
readMinutes: 5
paths: ["ai:6"]
takeaways:
  - "llms.txt는 제안 단계의 규약입니다. yourdomain.com/llms.txt에 두는 Markdown 파일로, AI 도구를 위해 사이트를 요약하고 가장 좋은 페이지로 연결되는 링크를 담습니다."
  - "저희가 아는 한, 주요 AI 제공업체는 질문에 답할 때 llms.txt를 사용한다고 확인한 적이 없으며, Google은 검색에 이를 사용하지 않는다고 밝혔습니다."
  - "추가하는 데 드는 비용이 적고, 실제로 이 파일을 읽는 에이전트와 개발자 도구에는 도움이 될 수 있으므로 작은 보완 수단으로는 합리적입니다. 하지만 순위나 추천을 끌어올리는 수단은 아닙니다."
  - "명확한 페이지, 구조화된 데이터, 크롤러 접근 허용이 훨씬 더 중요합니다."
faq:
  - q: "ChatGPT, Gemini, Claude가 llms.txt를 사용하나요?"
    a: "주요 제공업체가 답변을 고르기 위해 llms.txt를 읽는다고 확인한 사례를 저희는 알지 못하며, Google은 검색에 이를 사용하지 않는다고 밝혔습니다. 일부 도구, 코딩 어시스턴트, 에이전트는 실제로 이 파일을 읽습니다. 현재 상황은 제공업체의 문서에서 확인하세요."
  - q: "llms.txt는 robots.txt와 같은 것인가요?"
    a: "아닙니다. robots.txt는 크롤러가 무엇을 가져가도 되고 무엇은 안 되는지 알려 줍니다. llms.txt는 사람과 기계가 모두 읽을 수 있는 요약으로, 가장 유용한 페이지를 가리킵니다. 무언가를 차단하거나 허용하지는 않습니다."
  - q: "추가해야 하나요?"
    a: "몇 분이면 되고 해가 될 일도 없으므로, 시간이 있다면 추가하는 것이 좋습니다. 다만 크롤링 가능한 페이지, 명확한 사실, 스키마 마크업, AI 크롤러 접근 허용이라는 기본을 먼저 갖춘 다음이어야 합니다."
  - q: "llms-full.txt는 무엇인가요?"
    a: "선택 사항인 더 긴 보조 파일로, 주요 페이지의 전체 텍스트를 한곳에 담습니다. 모든 내용을 한 번에 읽어 들이는 방식을 선호하는 도구를 위한 것입니다."
related: ["ai-crawlers-robots-txt", "schema-markup-guide", "what-is-geo", "how-ai-assistants-choose-who-to-recommend"]
cta:
  text: "무료 생성기로 2분 만에 깔끔한 llms.txt를 만든 다음, 사이트 전체를 점검해 보세요."
  button: "llms.txt 생성기 열기"
  to: "/tools/llms-txt-generator"
translatedFrom: "c35a4bc0570ab969"
---

**llms.txt**는 웹사이트의 루트에 두는 간단한 Markdown 파일에 관한 제안으로, Jeremy Howard가 2024년 9월에 발표했고 llmstxt.org에 설명되어 있습니다. 이 파일은 메뉴, 스크립트, 광고 같은 군더더기 없이, 내가 누구인지에 대한 짧고 깔끔한 요약과 가장 중요한 페이지로 가는 링크를 AI 도구에 제공합니다.

## 파일의 모습

```markdown
# Blue Door Cafe

> Specialty coffee and brunch in Mong Kok, Hong Kong. Open daily 8am to 6pm.
> Dine-in, takeaway and same-day delivery within Kowloon.

## Menu and prices
- [Drinks](https://bluedoor.example/drinks): espresso, filter and seasonal drinks
- [Brunch](https://bluedoor.example/brunch): all-day brunch menu

## Visit us
- [Location and hours](https://bluedoor.example/visit): address, map, opening hours
- [Delivery](https://bluedoor.example/delivery): areas, fees and cut-off times
```

구조는 네 부분으로 이루어집니다. 제목, 인용 블록에 넣은 한 단락짜리 요약, 선택 사항인 세부 정보, 그리고 짧은 설명이 달린 링크 섹션입니다.

## 도움이 될까요? 솔직한 평가

| 질문 | 알려진 사실 |
|---|---|
| 공식 표준인가요? | 아닙니다. 커뮤니티 차원의 제안입니다. |
| 주요 AI 제공업체가 답변을 고르기 위해 이 파일을 읽는다고 밝혔나요? | 저희가 아는 한 그렇지 않습니다. 새 소식은 각 제공업체의 문서에서 확인하세요. |
| Google이 검색에 사용하나요? | Google은 사용하지 않는다고 밝혔습니다. |
| 사용하는 곳이 있기는 한가요? | 일부 개발자 도구, 코딩 어시스턴트, 에이전트 프레임워크가 문서를 깔끔한 형태로 받기 위해 이 파일을 가져갑니다. |
| 해가 될 수 있나요? | 내용이 정확하고 사이트와 일치한다면 그럴 가능성은 매우 낮습니다. |
| 노력을 들일 가치가 있나요? | 기본을 갖춘 뒤라면 조금은 그렇습니다. |

::callout{type="warning" title="과대 포장은 금물"}
llms.txt를 ChatGPT에서 순위에 오르는 방법이라며 판매하는 사람은 경계하세요. [AI 어시스턴트는 누구를 추천할지 어떻게 정할까요?](/learn/how-ai-assistants-choose-who-to-recommend)에서 설명한 대로, 어시스턴트는 검색 신호와 품질 신호를 이용해 출처를 고릅니다.
::

## llms.txt vs robots.txt vs sitemap.xml vs 스키마

| 파일 또는 마크업 | 목적 | 대상 | 효과 |
|---|---|---|---|
| `robots.txt` | 크롤링 허용 또는 차단 | 모든 크롤러 | 규칙을 따르는 크롤러가 지킴 |
| `sitemap.xml` | 크롤링되기를 원하는 URL 목록 제공 | 검색 엔진 | 페이지 발견에 도움 |
| `llms.txt` | 사이트를 요약하고 주요 페이지를 안내 | 이 파일을 읽는 AI 도구 | 선택 사항이며, 대부분의 제공업체에서 확인되지 않음 |
| 스키마(JSON-LD) | 페이지의 사실을 구조화된 형태로 설명 | 검색 엔진과 AI 시스템 | 기계가 사실을 정확하게 읽도록 도움 |

[AI 크롤러와 robots.txt](/learn/ai-crawlers-robots-txt)와 [스키마 마크업 가이드](/learn/schema-markup-guide)를 참고하세요.

## 좋은 llms.txt를 작성하는 방법

::checklist
---
title: "llms.txt 체크리스트"
items:
  - "업체 또는 사이트 이름을 하나뿐인 # 제목(헤딩)으로 사용하세요."
  - "요약은 무엇을, 어디서, 누구를 위해 하는지를 담백한 사실로 작성하세요. 광고 문구는 넣지 마세요."
  - "모든 페이지가 아니라 가장 유용한 페이지만 나열하세요."
  - "모든 링크에 어떤 내용이 담겨 있는지 짧은 설명을 붙이세요."
  - "전체 URL을 사용하고, 모든 링크가 작동하는지 확인하세요."
  - "내용을 정확하게 유지하고, 가격, 영업시간, 서비스가 바뀌면 업데이트하세요."
  - "yourdomain.com/llms.txt에서 열리도록 루트에 올려 두세요."
---
::

[무료 llms.txt 생성기](/tools/llms-txt-generator)를 사용하면 Markdown을 직접 작성하지 않고도 만들 수 있습니다.

## 주요 플랫폼별로 파일을 두는 위치

| 플랫폼 | 일반적인 방법 |
|---|---|
| WordPress | 루트에서 일반 텍스트 파일을 제공하는 플러그인을 쓰거나, 호스팅 업체의 파일 관리자로 업로드 |
| Shopify | Shopify는 루트에 임의의 파일을 올릴 수 없으므로, 다른 곳에 호스팅한 파일로 연결하는 URL 리디렉션이나 이를 지원하는 앱을 사용 |
| Wix | 다른 곳에 호스팅한 파일로 연결하는 URL 리디렉션을 사용하거나, 요금제에서 제공된다면 Wix의 사용자 지정 파일 옵션을 사용 |
| 자체 제작 사이트 | 웹 루트에 `llms.txt`를 둠 |

플랫폼의 기능은 바뀌므로, 사용하는 플랫폼의 현재 옵션을 확인하세요.

## llms.txt와 llms-full.txt 비교

| | llms.txt | llms-full.txt |
|---|---|---|
| **담는 내용** | 짧은 요약과 엄선한 링크 목록 | 주요 페이지의 전체 텍스트를 파일 하나에 담음 |
| **크기** | 작음. 화면 한두 개 분량 | 커질 수 있음 |
| **적합한 대상** | 깔끔한 진입점을 원하는 모든 사이트 | 문서 사이트, 고객센터, 참고 자료 사이트 |
| **위험** | 낮음 | 콘텐츠가 중복됨. 사이트와 내용을 항상 맞춰야 함 |
| **소규모 사업체를 위한 결론** | 기본을 갖춘 뒤 추가할 만함 | 대개 필요 없음 |

## 추가해야 할까요? 빠르게 판단하는 표

| 내 상황 | llms.txt를 추가할까요? | 이유 |
|---|---|---|
| AI 크롤러가 차단되어 있는데 모르고 있었음 | **아직 아님**. 접근 문제부터 해결 | 아무도 접근할 수 없는 파일은 아무 소용이 없음 |
| 페이지의 사실이 빈약하거나 일관되지 않음 | **아직 아님**. 페이지부터 수정 | llms.txt는 이미 있는 내용을 가리킬 뿐임 |
| 기본이 탄탄한 지역 업체 또는 소규모 사업체 | **예, 비용이 적게 드는 보완 수단으로** | 10분이면 되는 작업이고 단점이 거의 없음 |
| 문서, 개발자 또는 소프트웨어 사이트 | **예** | 지금까지 알려진 주된 이용자가 개발자 도구임 |
| 페이지가 수천 개인 대형 사이트 | **예, 엄선해서** | 중요한 페이지 10~30개를 강조 |

## llms.txt에서 실수가 생기는 지점

파일을 쓸모없게 만들거나 오해를 부르는 실수를 저희 편집팀이 순위로 매겼습니다.

::ranking-table
---
title: "llms.txt 관련 실수(편집팀 평가)"
scoreLabel: "피해"
headers: ["중요한 이유", "쉽게 고칠 수 있나요?"]
rows:
  - name: "차단됐거나, 깨졌거나, 리디렉션되는 페이지로 연결된 링크"
    score: 90
    cells: ["도구를 막다른 길로 보냄", "예"]
  - name: "웹사이트와 일치하지 않는 사실"
    score: 86
    cells: ["서로 충돌하는 출처가 생김", "예"]
  - name: "중요한 페이지 대신 모든 페이지를 나열"
    score: 70
    cells: ["중요한 내용이 묻힘", "예"]
  - name: "담백한 사실 대신 마케팅 문구"
    score: 64
    cells: ["인용할 만한 유용한 내용이 없음", "예"]
  - name: "한 번도 업데이트하지 않음"
    score: 62
    cells: ["오래된 가격과 영업시간이 온라인에 남음", "잊지 않게 알림이 필요"]
  - name: "루트가 아닌 하위 폴더에 올림"
    score: 55
    cells: ["도구가 그곳을 찾아보지 않음", "예"]
---
::

## 파일 테스트하기

::process-steps
---
title: "3단계 테스트"
items:
  - title: "브라우저에서 열어 보기"
    body: "yourdomain.com/llms.txt로 들어가 보세요. 웹 페이지나 오류가 아니라 일반 텍스트가 보여야 합니다."
  - title: "모든 링크 클릭해 보기"
    body: "각 링크는 여러 번 이어지는 리디렉션이나 로그인 화면이 아니라, 정상 응답과 함께 올바른 페이지를 열어야 합니다."
  - title: "사이트와 비교하기"
    body: "가격, 영업시간, 주소가 실제 운영 중인 페이지와 일치하는지 확인하고, 검사기로 파일이 발견되는지 확인하세요."
---
::

## 우선순위: llms.txt보다 먼저 할 일

1. AI 검색 크롤러가 내 페이지에 접근할 수 있는지 확인하세요([가이드](/learn/ai-crawlers-robots-txt)).
2. 핵심 사실을 페이지에 명확한 텍스트로 적으세요.
3. [스키마 마크업](/learn/schema-markup-guide)을 추가하세요.
4. 신뢰받는 다른 사이트에서 일관된 언급을 얻으세요.
5. 그런 다음 llms.txt를 추가하세요.

## 다음 단계

[무료 생성기](/tools/llms-txt-generator)로 파일을 만들어 업로드한 다음, [AI 크롤러 robots.txt 검사기](/tools/robots-checker)로 파일이 열리는지 확인하세요. 이 검사기는 llms.txt가 발견되는지도 알려 줍니다. llms.txt는 작은 한 조각일 뿐입니다. [무료 웹사이트 점검](/free-check)을 하면 Google과 AI 어시스턴트가 내 사이트에서 찾아내는 모든 것을 볼 수 있습니다.
