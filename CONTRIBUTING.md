# 기여하기

Node.js 22 이상에서 `npm ci` 후 Chrome, Edge 또는 `npx playwright install chromium`으로 브라우저를 준비하세요.

1. 새 브랜치에서 재현 가능한 작은 변경을 만드세요. 사용자 화면과 문서는 한국어로 작성합니다.
2. `npm test`로 브라우저, 비교 엔진, CLI와 MCP를 확인합니다. 예약 로직을 바꿨다면 `npm run test:timer`도 실행하세요.
3. `node ci/visual.js`로 예제 레이아웃을 검사하고 `.diffshot/results/report.html`에서 결과를 확인합니다. 이 명령은 현재 CLI 결과를 교체합니다.
4. 예제 디자인을 의도적으로 바꾼 경우에만 `node cli.js approve Layout-600x300`처럼 검토한 ID를 승인하고 변경 이유를 PR에 적으세요.

테스트에는 로컬 예제와 공개 가능한 이미지로 만든 데이터를 사용하세요. 브라우저 기록, 비밀 주소, 웹훅 키가 포함되지 않았는지 `git diff --cached`로 확인하세요. 사용법과 아이디어는 [Discussions](https://github.com/JinYunhwa/DiffShot/discussions)에서 나눌 수 있습니다.
