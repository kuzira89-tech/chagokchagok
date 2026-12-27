// 공공데이터포털의 "금융위원회_증권상품시세정보"에서 최근 종가를 받아 public/prices.json 을 고친다.
// 받을 상품은 public/prices.json 의 items 에 적힌 종목코드다. 이름은 그대로 두고 가격과 기준일만 바꾼다.
// 종가는 기준일 다음 영업일 오후 1시 뒤에 올라온다.
// 이용 조건: 출처 표시, 동일조건 변경허락 (https://www.data.go.kr/data/15094806/openapi.do)
//
//   DATA_GO_KR_KEY=<공공데이터포털 인증키> node scripts/fetch-prices.mjs
//
// 인증키는 인코딩된 것과 디코딩된 것 어느 쪽이든 되고, 어디에도 출력하지 않는다.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const API = 'https://apis.data.go.kr/1160100/GetSecuritiesProductInfoService_V3/getETFPriceInfo_V3'
const FILE = fileURLToPath(new URL('../public/prices.json', import.meta.url))
/** 이용 조건에 따라 시세와 함께 적어 두는 출처. 앱이 가격 아래에 보여 준다. */
export const SOURCE = '금융위원회 증권상품시세정보(공공데이터포털), 원자료 한국거래소'

const HINTS = {
  SERVICE_KEY_IS_NULL: 'DATA_GO_KR_KEY가 비어 있어요',
  SERVICE_KEY_IS_NOT_REGISTERED_ERROR:
    '키와 활용신청(금융위원회_증권상품시세정보)을 확인해 주세요. 방금 받은 키라면 조금 뒤에 다시 해 보세요',
}

/** 포털은 인코딩된 키와 디코딩된 키를 함께 준다. 어느 쪽을 넣어도 되게 디코딩된 꼴로 맞춘다. */
export function normalizeKey(raw) {
  const key = (raw ?? '').trim()
  return key.includes('%') ? decodeURIComponent(key) : key
}

/** 오류 글에 인증키가 섞여 나가지 않게 지운다 */
export function scrub(text, key) {
  return key ? text.replaceAll(key, '***').replaceAll(encodeURIComponent(key), '***') : text
}

/** 응답에서 시세 줄을 꺼낸다. 정상 응답이 아니면 이유를 담아 던진다. */
export function rowsOf(status, text) {
  let json
  try {
    json = JSON.parse(text)
  } catch {
    throw new Error(`응답을 읽을 수 없어요 (HTTP ${status}): ${text}`)
  }
  const denied = json.OpenAPI_ServiceResponse?.cmmMsgHeader
  if (denied) {
    const hint = HINTS[denied.errMsg]
    throw new Error(`${denied.errMsg} (${denied.returnAuthMsg})${hint ? `. ${hint}` : ''}`)
  }
  const { header, body } = json.response ?? json
  if (!header) throw new Error(`응답 모양이 달라요 (HTTP ${status}): ${text}`)
  if (header.resultCode !== '00') throw new Error(`API 오류 ${header.resultCode}: ${header.resultMsg}`)
  const item = body?.items?.item ?? []
  return Array.isArray(item) ? item : [item]
}

/** 기준일이 가장 늦은 줄의 종가. 줄이 없으면 null */
export function latest(rows) {
  if (rows.length === 0) return null
  const row = rows.reduce((a, b) => (b.basDt > a.basDt ? b : a))
  const day = String(row.basDt)
  const price = Number(row.clpr)
  if (!/^\d{8}$/.test(day) || !(price > 0)) throw new Error(`시세 값이 이상해요: ${JSON.stringify(row).slice(0, 200)}`)
  return { date: `${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6)}`, price }
}

/** 지금 파일에 적힌 상품마다 최근 종가를 받아 새 파일 내용을 만든다. rowsFor(종목코드)는 그 상품의 시세 줄을 준다. */
export async function update(current, rowsFor) {
  const items = {}
  const days = {}
  for (const [code, old] of Object.entries(current.items)) {
    // 조건이 먹지 않아 다른 상품이 섞여 와도 엉뚱한 값을 쓰지 않게 종목코드를 다시 확인한다
    const found = latest((await rowsFor(code)).filter((row) => row.srtnCd === code))
    if (!found) throw new Error(`${code} (${old.name})의 최근 시세가 없어요`)
    items[code] = { name: old.name, price: found.price }
    days[code] = found.date
  }
  // 앱은 기준일을 하나만 보여 주므로, 모든 상품이 같은 날 종가여야 한다
  const asOf = Object.values(days).sort().at(-1)
  const behind = Object.keys(days).filter((code) => days[code] !== asOf)
  if (behind.length > 0) throw new Error(`${asOf} 종가가 아직 없는 상품이 있어요: ${behind.join(', ')}`)
  return { asOf, source: SOURCE, items }
}

/** 잠깐 끊기는 것은 세 번까지 다시 해 본다. 주소에는 인증키가 들어 있으므로 오류 글에 넣지 않는다. */
async function get(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20_000) })
      const text = await res.text()
      if (res.status < 500 || attempt === 3) return { status: res.status, text }
    } catch (error) {
      if (attempt === 3) throw new Error(`시세 서버에 연결하지 못했어요 (${error.cause?.code ?? error.name})`)
    }
    await new Promise((resolve) => setTimeout(resolve, 3_000))
  }
}

async function main() {
  const key = normalizeKey(process.env.DATA_GO_KR_KEY)
  try {
    const current = JSON.parse(readFileSync(FILE, 'utf8'))
    // 긴 연휴가 끼어도 마지막 영업일이 들어오도록 넉넉히 20일 전부터 본다
    const since = new Date(Date.now() - 20 * 86_400_000).toISOString().slice(0, 10).replaceAll('-', '')
    const next = await update(current, async (code) => {
      const query = new URLSearchParams({ serviceKey: key, resultType: 'json', numOfRows: '30', pageNo: '1', srtnCd: code, beginBasDt: since })
      const { status, text } = await get(`${API}?${query}`)
      return rowsOf(status, text)
    })
    writeFileSync(FILE, `${JSON.stringify(next, null, 2)}\n`)
    console.log(`${next.asOf} 종가: ${Object.entries(next.items).map(([code, item]) => `${code} ${item.price}원`).join(', ')}`)
  } catch (error) {
    // 응답이 요청 주소를 되돌려 주는 경우에도 키가 남지 않게, 지운 다음에 자른다
    console.error(`시세를 받지 못했어요: ${scrub(error.message, key).slice(0, 300)}`)
    process.exitCode = 1
  }
}

if (import.meta.main) await main()
