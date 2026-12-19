# 연동 가이드

## Docker Compose

저장소 루트에서 `docker compose up --build -d`를 실행하고 http://127.0.0.1:4317 을 여세요. 기존 서버가 4317을 사용한다면 먼저 종료하세요. `docker compose down`으로 종료해도 캡처는 captures 볼륨에 남습니다. 컨테이너 안의 localhost는 컨테이너 자체입니다. 포트를 외부에 공개하지 마세요.

## 로컬 HTTP API

기본 주소는 `http://127.0.0.1:4317/api/v1`입니다. 터미널에 출력된 포트를 사용하세요. 쓰기 요청에는 `X-DiffShot: 1`이 필요합니다. 인증 기능은 없으며 같은 컴퓨터에서만 사용하도록 만들었습니다.

```powershell
$base = 'http://127.0.0.1:4317/api/v1'
$headers = @{ 'X-DiffShot' = '1' }
$body = @{ url = 'https://example.org'; mode = 'desktop'; selector = 'h1'; ignore = @('.ad') } | ConvertTo-Json
$shot = Invoke-RestMethod -Uri "$base/shots" -Method Post -Headers $headers -ContentType 'application/json' -Body $body
Invoke-RestMethod -Uri "$base/shots/$($shot.id)/image" -OutFile 'capture.png'
```

| 요청                                        | 결과                                                                                                                     |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| GET /shots                                  | 최신순 캡처 기록                                                                                                         |
| POST /shots                                 | url, mode(desktop 또는 mobile) 필수. selector, fullPage, ignore 배열 선택. selector와 fullPage는 함께 지정하지 않습니다. |
| GET /shots/{id}/image                       | 원본 PNG                                                                                                                 |
| DELETE /shots/{id}                          | 해당 기록과 연결 알림 삭제                                                                                               |
| POST /shots/{id}/baseline                   | 기준 고정 또는 해제                                                                                                      |
| POST /shots/{id}/schedule                   | JSON 본문 예시 `{"minutes":15,"threshold":1,"enabled":true}`                                                             |
| POST /shots/{id}/check                      | 활성 일정 즉시 확인                                                                                                      |
| POST /gif?from={시작ID}&to={끝ID}&delay=500 | 시간순 GIF. 같은 조건의 연속 2~60장, 간격은 250, 500, 1000, 2000ms                                                       |
| POST /retention?id={기록ID}&keep=10         | 최신 10장과 고정 기준을 제외한 삭제 예정 수량, 바이트, 기간, 확인 토큰                                                   |
| POST /prune?token={확인토큰}                | 마지막 미리보기와 대상이 같을 때만 삭제. 토큰은 5분간 한 번 사용 가능                                                    |
| GET /monitor                                | 일정, 활성 작업, 알림                                                                                                    |
| GET /diff?a={이전ID}&b={현재ID}             | 차이 PNG와 X-Changed, X-Total, X-Regions 헤더                                                                            |
| GET /analysis?a={이전ID}&b={현재ID}         | analysis 객체에 counts, items, limited를 반환합니다. 요소 정보가 없는 기록이면 null입니다.                               |
| GET /text?a={이전ID}&b={현재ID}             | 추가·삭제 텍스트                                                                                                         |

일정 설정에서 선택 사항인 `watch`는 pixels(기본), price, text, dom 중 하나입니다. 추가 조건은 픽셀 임계값과 별개이며, 직전 저장 기록에 비해 달라졌을 때 알립니다. 추가 알림의 reason은 price, text 또는 dom입니다.

X-Regions는 JSON 문자열입니다. width와 height는 비교 화면 크기, count는 전체 영역 수, boxes는 변경 픽셀이 많은 상위 40곳입니다. 각 항목에는 왼쪽 위를 원점으로 한 x, y와 width, height, pixels(실제 변경 픽셀 수)가 들어 있습니다.

캡처 중 충돌은 HTTP 409입니다. 요청 오류의 JSON 응답에서 error를 확인하세요.

## Slack과 Discord

서버를 시작하기 전에 사용할 서비스의 HTTPS 웹훅 주소를 환경변수 `DIFFSHOT_SLACK_WEBHOOK` 또는 `DIFFSHOT_DISCORD_WEBHOOK`에 설정하세요. 설정하지 않으면 외부 전송은 없습니다. 지정하면 모든 감시 대상에서 기준에 도달한 새 알림의 호스트명, 화면 모드, 변경률과 추가 조건 종류가 해당 채널로 전송됩니다. 경로, 쿼리, 캡처는 포함하지 않습니다. 전송 실패는 서버 로그에 남고 자동 재전송하지 않습니다.

## MCP로 이미지 검토

`node cli.js test` 또는 `compare`로 보고서를 만든 후, 결과가 있는 프로젝트 폴더를 작업 디렉터리로 지정해 MCP 클라이언트에서 아래와 같이 stdio 서버를 등록하세요. 설치 경로는 환경에 맞게 수정하세요.

```json
{
  "mcpServers": {
    "diffshot": {
      "command": "node",
      "args": ["F:/main/dev/DiffShot/mcp.js"],
      "cwd": "F:/main/dev/DiffShot"
    }
  }
}
```

- `diffshot_summary`는 ID와 변경률, 상태를 반환합니다.
- `diffshot_review`는 보고서의 ID 하나에 대해 기준·현재·차이 PNG를 반환합니다.
- `review_changes` 프롬프트로 이미지 입력이 가능한 클라이언트에 검토를 요청합니다. 분석은 연결된 모델이 수행합니다. 민감한 페이지의 이미지가 클라이언트에 전달되지 않도록 결과를 확인하세요.
