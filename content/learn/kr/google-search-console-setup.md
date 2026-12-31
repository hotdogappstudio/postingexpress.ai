---
title: "Google Search Console 설정 방법: 단계별로 따라 하기"
description: "Shopify, Wix, WordPress 웹사이트를 Google Search Console에 추가해 소유권을 확인하고, 사이트맵을 제출하고, Google에 페이지 색인 생성을 요청하는 방법입니다."
level: beginner
topic: measurement
published: "2026-12-14"
updated: "2026-12-14"
readMinutes: 8
paths: ["platform:6"]
takeaways:
  - "Google Search Console은 사람들이 어떤 검색을 통해 내 웹사이트에 들어오는지 보여 주는 Google의 무료 도구입니다. 설정하는 데는 15분 정도 걸립니다."
  - "총 4단계입니다. 웹사이트를 추가하고, 웹사이트가 내 것임을 증명하고, 사이트맵을 제출하고, 가장 중요한 페이지의 색인 생성을 Google에 요청합니다."
  - "Shopify와 Wix에서는 사이트맵이 /sitemap.xml에 있습니다. WordPress에서는 /wp-sitemap.xml에 있고, SEO 플러그인이 사이트맵을 만드는 경우에는 /sitemap_index.xml에 있습니다."
  - "Search Console을 PostingExpress.ai에 연결하기 전에 이 설정을 먼저 마치고, 연결할 때는 같은 Google 계정으로 로그인하세요. 그래야 저희가 실제 Google 수치를 읽을 수 있습니다."
faq:
  - q: "Google Search Console은 무료인가요?"
    a: "네. 어떤 웹사이트든 무료로 쓸 수 있으며, Google 계정만 있으면 됩니다."
  - q: "내 웹사이트가 Google에 나오려면 Search Console이 꼭 필요한가요?"
    a: "아닙니다. Google은 Search Console 없이도 웹사이트를 찾을 수 있습니다. 다만 Search Console이 있으면 Google이 무엇을 찾았는지 확인하고, 사이트맵을 Google에 알리고, 페이지의 색인이 더 빨리 생성되도록 요청할 수 있습니다."
  - q: "수치는 언제부터 볼 수 있나요?"
    a: "Google에 따르면 웹사이트를 추가하고 며칠이 지나면 데이터가 나타나기 시작합니다. 방문자가 적은 새 웹사이트는 처음에는 수치가 거의 보이지 않을 수 있습니다."
  - q: "도메인 속성과 URL 접두어 속성 중 어떤 것을 골라야 하나요?"
    a: "어느 쪽이든 PostingExpress.ai에서 쓸 수 있습니다. Shopify, Wix, WordPress에서는 URL 접두어 속성이 소유권을 확인하기 더 쉽습니다. 도메인 속성은 주소의 모든 버전을 포함하지만, 도메인을 구입한 업체에서 레코드를 추가해야 합니다."
  - q: "내 사이트맵은 어디에 있나요?"
    a: "Shopify와 Wix에서는 웹사이트 주소 끝에 /sitemap.xml을 붙이세요. WordPress에서는 /wp-sitemap.xml을 열어 보고, Yoast SEO나 Rank Math를 쓴다면 /sitemap_index.xml을 열어 보세요."
  - q: "PostingExpress.ai는 내 Search Console로 무엇을 하나요?"
    a: "수치를 읽기만 합니다. 클릭수와 노출수, 그리고 그 바탕이 된 검색어와 페이지를 읽습니다. Search Console에서 아무것도 바꾸지 않습니다."
related: ["google-analytics-4-setup", "shopify-guide", "wix-guide", "wordpress-guide"]
cta:
  text: "지금 Google이 내 웹사이트에서 무엇을 보고 있는지 궁금하신가요? 링크를 붙여 넣고 무료 점검을 받아 보세요."
  button: "내 사이트 무료 점검"
translatedFrom: "3d81ed17df11b69b"
---

**Google Search Console**은 웹사이트 소유자를 위한 Google의 무료 도구입니다. 사람들이 어떤 검색을 통해 내 웹사이트에 들어오는지, 내 페이지가 Google에 얼마나 자주 나타나는지, Google이 읽는 데 문제가 있는 페이지는 없는지 보여 줍니다. 이 가이드는 아무것도 없는 상태에서 시작해 4단계 만에 설정을 마치도록 안내하고, 이어서 PostingExpress.ai에 연결하는 방법을 알려 드립니다.

대시보드에서 “Google Search Console을 이미 설정하셨나요?”라는 질문을 보셨다면 이 페이지를 따라 하시면 됩니다. 마지막 단계까지 오면 대시보드로 돌아가 ‘연결’을 누르세요.

## 시작하기 전에 필요한 것

| 필요한 것 | 이유 |
|---|---|
| Google 계정 | Search Console은 Google 계정에 속해 있습니다. 무료 Gmail 계정이면 충분합니다. |
| 게시된 웹사이트 | 비밀번호나 ‘준비 중’ 페이지 뒤에 가려진 웹사이트는 Google이 소유권을 확인할 수 없습니다. |
| 웹사이트 관리자 화면에 들어갈 권한 | Google이 주는 짧은 코드 한 줄을 붙여넣거나 플러그인을 설치해야 합니다. |
| 정확한 웹사이트 주소 | `https://`를 포함하고 `www`가 있는지 없는지까지, 브라우저 주소창에 보이는 그대로여야 합니다. |

::callout{type="tip"}
사업체에서 계속 쓸 Google 계정을 사용하세요. 디자이너나 대행사가 자기 계정으로 설정한다면, 설정이 끝난 뒤 나를 소유자로 추가해 달라고 요청하세요.
::

## 1단계: 웹사이트를 속성으로 추가하기

Search Console에서는 웹사이트 하나하나를 ‘속성’이라고 부릅니다.

::process-steps
---
items:
  - title: "Search Console 열기"
    body: "search.google.com/search-console로 이동해 Google 계정으로 로그인하세요."
  - title: "‘속성 추가’ 누르기"
    body: "왼쪽 위의 속성 목록 안에 있습니다. 처음 로그인하면 Google이 입력 양식을 바로 보여 줍니다."
  - title: "속성 유형 선택하기"
    body: "Google은 ‘도메인’과 ‘URL 접두어’ 두 가지를 제공합니다. 아래 표를 보고 고르세요."
  - title: "웹사이트 주소 입력하기"
    body: "‘URL 접두어’에는 https://를 포함한 전체 주소를 입력하세요. ‘도메인’에는 example.com처럼 이름만 입력하세요."
  - title: "‘계속’ 누르기"
    body: "이제 Google이 웹사이트가 내 것임을 증명하는 방법들을 보여 줍니다. 여기서부터가 2단계입니다."
---
::

| | URL 접두어 | 도메인 |
|---|---|---|
| **입력하는 것** | `https://www.example.com` | `example.com` |
| **포함되는 범위** | 정확히 그렇게 시작하는 주소만 | 모든 버전: `www`가 있든 없든, `http`든 `https`든 |
| **소유권 확인 방법** | 웹사이트에 코드 한 줄을 넣는 방법을 비롯해 여러 가지 | 도메인을 구입한 업체에 레코드를 추가하는 방법뿐 |
| **이런 분께 적합** | 빠른 방법을 원하는 Shopify, Wix, WordPress 사용자 | 도메인 설정을 바꿀 수 있는 소유자 |

두 유형 모두 PostingExpress.ai에서 쓸 수 있습니다. 잘 모르겠다면 ‘URL 접두어’를 선택하고, 홈페이지를 열었을 때 브라우저에 보이는 주소를 그대로 입력하세요.

## 2단계: 웹사이트가 내 것임을 증명하기

Google은 웹사이트의 수치를 보여 주기 전에 내가 주인이라는 증명을 요구합니다. 증명하는 방법은 웹사이트를 무엇으로 만들었는지에 따라 다릅니다.

### Shopify

먼저 스토어가 일반에 공개되어 있어야 합니다. 방문자에게 아직 비밀번호를 묻는 스토어는 Google이 소유권을 확인할 수 없습니다.

::process-steps
---
items:
  - title: "HTML 태그 복사하기"
    body: "URL 접두어 속성의 Google 소유권 확인 화면에서 ‘HTML 태그’를 열고 ‘복사’를 누르세요. 이 페이지는 열어 두세요."
  - title: "테마 코드 열기"
    body: "Shopify 관리자에서 ‘온라인 스토어’로 이동하세요. 테마 옆의 메뉴를 열고 ‘코드 편집’을 선택하세요."
  - title: "태그 붙여넣기"
    body: "‘Layout’ 폴더에서 theme.liquid를 여세요. 여는 head 태그 바로 아래의 빈 줄에 태그를 붙여넣고 ‘저장’을 누르세요."
  - title: "‘확인’ 누르기"
    body: "Search Console로 돌아가 ‘확인’을 누르세요. Google이 오류를 표시하면 15분 기다린 뒤 ‘확인’을 다시 누르세요."
---
::

### Wix

Google에서 웹사이트 소유권을 확인하려면 먼저 Wix의 Premium 요금제를 쓰고 자체 도메인을 연결해야 합니다.

- **빠른 방법**: Wix 대시보드에서 ‘SEO Setup Checklist’(SEO 설정 체크리스트)를 열고 첫 번째 단계를 마친 다음 **Connect to Google**(Google에 연결)을 누르세요. Wix가 웹사이트를 Search Console에 추가하고 사이트맵도 대신 제출해 주므로 3단계는 건너뛰어도 됩니다.
- **직접 하는 방법**: URL 접두어 속성의 Google 소유권 확인 화면에서 **HTML 태그**를 열고 태그를 복사하세요. Wix 대시보드에서 **SEO & GEO**를 열고 **Tools and settings**(도구 및 설정)까지 스크롤한 다음 **Site Verification**(사이트 인증)을 선택하고 **Google Search Console**을 열어 태그를 붙여넣고 **Save**(저장)를 누르세요. Search Console로 돌아가 **확인**을 누르세요.

### WordPress

- **빠른 방법**: 무료 플러그인 **Site Kit by Google**을 설치하세요. Plugins(플러그인), Add New(새로 추가) 순으로 이동해 Site Kit을 검색하면 됩니다. Site Kit을 열고 **Sign in with Google**(Google 계정으로 로그인)을 누른 다음 안내에 따라 진행하세요. 웹사이트가 내 것임을 증명하고 Search Console에 추가하는 일까지 대신 해 줍니다.
- **직접 하는 방법**: URL 접두어 속성의 Google 소유권 확인 화면에서 **HTML 태그**를 열고 태그를 복사하세요. Yoast SEO, Rank Math를 비롯한 대부분의 SEO 플러그인에는 설정에 Google 인증 코드를 넣는 칸이 있습니다. 거기에 붙여넣고 저장한 다음 Search Console에서 **확인**을 누르세요.

### 그 밖의 웹사이트

홈페이지의 코드를 수정할 수 있다면 URL 접두어 속성을 추가하고 ‘HTML 태그’를 여세요. 태그를 홈페이지의 head 영역 안에 붙여넣고 게시한 다음 ‘확인’을 누르세요.

코드를 수정할 수 없다면 도메인 속성을 선택하세요. Google이 TXT 레코드라는 짧은 텍스트를 줍니다. 도메인을 구입한 업체의 사이트에 로그인해 도메인의 DNS 설정에 이 레코드를 추가하고 ‘확인’을 누르세요. Google에 따르면 새 레코드가 인식되기까지 2~3일이 걸릴 수 있으므로, 실패하면 다음 날 다시 시도하세요.

::callout{type="warning"}
소유권이 확인된 뒤에도 태그나 레코드는 그대로 두세요. Google이 가끔 다시 확인하며, 그때 없어져 있으면 접근 권한을 잃게 됩니다.
::

## 3단계: 사이트맵 제출하기

사이트맵은 웹사이트의 페이지 목록이 담긴 파일입니다. 사이트맵을 제출한다는 것은 그 파일이 어디에 있는지 Google에 알려 준다는 뜻입니다. 파일을 따로 올릴 필요는 없습니다.

### 사이트맵 주소 찾기

| 웹사이트를 만든 플랫폼 | 사이트맵이 주로 있는 곳 |
|---|---|
| Shopify | `/sitemap.xml` |
| Wix | `/sitemap.xml` |
| WordPress(SEO 플러그인 없음) | `/wp-sitemap.xml` |
| WordPress(Yoast SEO 또는 Rank Math 사용) | `/sitemap_index.xml` |
| 그 밖의 경우 | 먼저 `/sitemap.xml`을 열어 보기 |

이 끝부분을 웹사이트 주소 뒤에 붙여 `https://www.example.com/sitemap.xml`처럼 만든 다음 브라우저에서 열어 보세요. 링크 목록이 보이면 그것이 내 사이트맵입니다.

그래도 잘 모르겠나요? 저희의 무료 [AI 크롤러 robots.txt 검사기](/tools/robots-checker)로 웹사이트를 검사해 보세요. 웹사이트에 사이트맵이 적혀 있으면 결과의 ‘기재된 사이트맵’ 아래에 주소가 표시됩니다.

### 제출하기

::process-steps
---
items:
  - title: "Sitemaps 열기"
    body: "Search Console의 왼쪽 메뉴에서 ‘색인 생성’ 아래에 있는 ‘Sitemaps’를 선택하세요."
  - title: "사이트맵 주소 입력하기"
    body: "‘새 사이트맵 추가’ 칸에 앞에서 찾은 끝부분을 입력하세요(예: sitemap.xml). 주소의 앞부분은 Google이 채워 줍니다."
  - title: "‘제출’ 누르기"
    body: "사이트맵이 아래 목록에 나타납니다. Google이 사이트맵을 읽고 나면 상태가 ‘성공’으로 바뀌는데, 며칠 걸릴 수 있습니다."
---
::

이 작업은 한 번만 하면 됩니다. Shopify, Wix, WordPress는 페이지나 상품, 블로그 글을 추가할 때마다 사이트맵을 알아서 업데이트합니다.

## 4단계: 중요한 페이지의 색인 생성을 Google에 요청하기

사이트맵은 어떤 페이지가 있는지 Google에 알려 줍니다. URL 검사 도구를 쓰면 페이지 하나를 확인하고 Google에 빨리 방문해 달라고 요청할 수 있습니다. 모든 페이지가 아니라 홈페이지와 가장 중요한 페이지 몇 개에만 사용하세요.

::process-steps
---
items:
  - title: "페이지 주소 붙여넣기"
    body: "Search Console 맨 위의 검색창에 페이지의 전체 주소를 붙여넣고 Enter 키를 누르세요."
  - title: "결과 읽기"
    body: "Google이 ‘URL이 Google에 등록되어 있음’이라고 답하거나, ‘URL이 Google에 등록되어 있지 않음’이라는 답과 함께 그 이유를 알려 줍니다."
  - title: "‘색인 생성 요청’ 누르기"
    body: "Google이 페이지를 대기열에 추가합니다. Google에 따르면 색인 생성에는 길게는 1~2주가 걸릴 수 있으며, 요청했다고 해서 페이지가 반드시 검색 결과에 나오는 것은 아닙니다."
---
::

중요한 페이지를 새로 게시하거나 페이지를 크게 바꿀 때마다 같은 과정을 반복하세요.

## 5단계: Search Console을 PostingExpress.ai에 연결하기

이제 대시보드가 읽을 수 있는 데이터가 생겼습니다.

1. PostingExpress.ai 대시보드의 설정 단계에서 **Search Console 연결**을 누르거나, 연동 페이지에서 **연결**을 누르세요.
2. 1단계에서 사용한 것과 같은 Google 계정을 선택하세요.
3. Google의 권한 화면에서 Search Console 체크박스를 선택된 상태로 두고 **계속**을 누르세요.

저희는 수치를 읽기만 합니다. Search Console에서 아무것도 바꾸지 않습니다. 저희가 어떤 정보를 수집하는지 알고 싶으시면 [여기를 클릭하세요](/privacy).

**속성이 다른 Google 계정에 있나요?** 속성을 소유한 계정으로 Search Console을 열고 **설정**, **사용자 및 권한** 순으로 이동한 다음 **사용자 추가**를 누르고 PostingExpress.ai에 연결하는 Google 계정의 이메일 주소를 입력하세요. 저희는 읽기만 하므로 ‘제한’ 권한이면 충분합니다.

## 설정한 뒤 기대할 수 있는 것

| 시기 | 보이는 것 |
|---|---|
| 당일 | 속성이 만들어지고 소유권이 확인됩니다. 리포트는 아직 비어 있습니다. |
| 며칠 뒤 | Search Console의 실적 리포트에 첫 클릭수와 노출수가 나타납니다. |
| 그 뒤로 매일 | Search Console의 수치는 보통 2일 정도 늦게 반영되므로, 오늘의 방문은 모레에 표시됩니다. |
| PostingExpress.ai에서 | ‘홈’ 페이지와 ‘트래픽 및 경쟁사’ 페이지에 최근 28일의 클릭수, 노출수, 인기 검색어, 인기 페이지가 표시됩니다. |

## 문제가 생겼을 때

| 문제 | 예상되는 원인 | 해결 방법 |
|---|---|---|
| 소유권 확인에 실패함 | 태그가 아직 실제 홈페이지에 없거나, 웹사이트가 비밀번호 뒤에 가려져 있음 | 웹사이트를 게시하고 15분 기다린 뒤 ‘확인’을 다시 누르기 |
| 사이트맵에 ‘가져올 수 없음’이 표시됨 | 주소가 틀렸거나, 웹사이트가 Google을 차단하고 있음 | 브라우저에서 사이트맵 주소 열어 보기. 열리면 며칠 기다리기: Google이 알아서 다시 시도함 |
| Sitemaps 페이지에서 제출이 되지 않음 | 내가 속성의 소유자가 아니라 사용자임 | 소유자에게 제출해 달라고 하거나, 나를 소유자로 지정해 달라고 요청하기 |
| PostingExpress.ai에서 내 웹사이트가 Search Console에 없다고 나옴 | 속성을 소유한 계정이 아닌 다른 Google 계정을 연결함 | 맞는 계정으로 다시 연결하거나, ‘사용자 및 권한’에서 내 계정을 추가하기 |
| 설정은 다 했는데 수치가 0임 | 웹사이트가 새로 만들어졌거나, Google이 아직 어떤 검색에도 보여 주지 않음 | 몇 주 기다리면서 도움이 되는 페이지를 계속 게시하기 |

## 설정 체크리스트

::checklist
---
title: "Google Search Console 설정 완료"
items:
  - "내 웹사이트가 속성으로 추가되었고 소유권이 확인된 것으로 표시됩니다."
  - "소유권 확인용 태그나 레코드가 그대로 있습니다."
  - "사이트맵을 제출했고 상태가 ‘성공’입니다."
  - "홈페이지와 가장 중요한 페이지의 색인 생성을 Google에 요청했습니다."
  - "같은 Google 계정으로 Search Console을 PostingExpress.ai에 연결했습니다."
---
::

## 다음 단계

Search Console은 Google을 통해 들어온 방문을 보여 줍니다. AI 어시스턴트가 보내 주는 방문까지 모든 방문을 보려면 [Google Analytics 4도 설정](/learn/google-analytics-4-setup)하세요. 수치가 무엇을 뜻하는지 알고 싶다면 [SEO란 무엇인가요?](/learn/what-is-seo) 가이드를 읽어 보세요. 아직 PostingExpress.ai를 사용하지 않으시나요? [무료 웹사이트 점검](/free-check)을 하면 지금 Google과 AI 어시스턴트가 내 사이트를 어떻게 보는지 알 수 있습니다.
