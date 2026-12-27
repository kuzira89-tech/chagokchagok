import { describe, expect, it } from 'vitest'
import { SOURCE, latest, normalizeKey, rowsOf, scrub, update } from './fetch-prices.mjs'

// 공식 명세(GetSecuritiesProductInfoService_V3/getETFPriceInfo_V3)의 출력 항목대로 만든 시세 한 줄
const row = (basDt, srtnCd, itmsNm, clpr) => ({
  basDt,
  srtnCd,
  isinCd: `KR7${srtnCd}0000`,
  itmsNm,
  clpr: String(clpr),
  vs: '0',
  fltRt: '0',
  nav: String(clpr),
  mkp: String(clpr),
  hipr: String(clpr),
  lopr: String(clpr),
  trqu: '1',
  trPrc: '1',
  mrktTotAmt: '1',
  nPptTotAmt: '1',
  stLstgCnt: '1',
  bssIdxIdxNm: 'S&P 500',
  bssIdxClpr: '1',
})
const body = (item) => ({
  header: { resultCode: '00', resultMsg: 'NORMAL SERVICE.' },
  body: { numOfRows: 30, pageNo: 1, totalCount: 1, items: { item } },
})

describe('시세 응답 읽기', () => {
  const rows = [row('20261223', '360200', 'ACE 미국S&P500', 24520), row('20261224', '360200', 'ACE 미국S&P500', 24600)]

  it('정상 응답에서 시세 줄을 꺼낸다 (바깥에 response가 있든 없든)', () => {
    expect(rowsOf(200, JSON.stringify({ response: body(rows) }))).toEqual(rows)
    expect(rowsOf(200, JSON.stringify(body(rows)))).toEqual(rows)
  })
  it('줄이 하나뿐이라 배열이 아니어도 읽는다', () => {
    expect(rowsOf(200, JSON.stringify({ response: body(rows[0]) }))).toEqual([rows[0]])
  })
  it('줄이 없으면 빈 목록', () => {
    expect(rowsOf(200, JSON.stringify({ response: body([]) }))).toEqual([])
    const empty = { header: { resultCode: '00', resultMsg: 'NORMAL SERVICE.' }, body: { totalCount: 0, items: '' } }
    expect(rowsOf(200, JSON.stringify({ response: empty }))).toEqual([])
  })
  it('인증키가 없거나 틀리면 이유와 할 일을 알려 준다', () => {
    // 2026-12-27에 키 없이, 그리고 지어낸 키로 불러 봤을 때 실제로 온 응답
    const missing = { OpenAPI_ServiceResponse: { cmmMsgHeader: { errMsg: 'SERVICE_KEY_IS_NULL', returnAuthMsg: '서비스 접근거부', returnReasonCode: '20' } } }
    const unknown = { OpenAPI_ServiceResponse: { cmmMsgHeader: { errMsg: 'SERVICE_KEY_IS_NOT_REGISTERED_ERROR', returnAuthMsg: '등록되지 않은 서비스키', returnReasonCode: '30' } } }
    expect(() => rowsOf(401, JSON.stringify(missing))).toThrow(/SERVICE_KEY_IS_NULL.*DATA_GO_KR_KEY가 비어/)
    expect(() => rowsOf(403, JSON.stringify(unknown))).toThrow(/SERVICE_KEY_IS_NOT_REGISTERED_ERROR.*등록되지 않은.*활용신청/)
  })
  it('정상 코드가 아니면 던진다', () => {
    const failed = { response: { header: { resultCode: '99', resultMsg: 'UNKNOWN ERROR' } } }
    expect(() => rowsOf(200, JSON.stringify(failed))).toThrow(/99.*UNKNOWN ERROR/)
  })
  it('읽을 수 없는 응답은 앞부분을 보여 주며 던진다', () => {
    expect(() => rowsOf(502, '<html>Bad Gateway</html>')).toThrow(/HTTP 502.*Bad Gateway/)
    expect(() => rowsOf(200, '{"unexpected":true}')).toThrow(/HTTP 200.*unexpected/)
  })
})

describe('가장 최근 종가', () => {
  it('기준일이 가장 늦은 줄을 고른다', () => {
    const rows = [row('20261223', '360200', 'ACE 미국S&P500', 24520), row('20261224', '360200', 'ACE 미국S&P500', 24600), row('20261222', '360200', 'ACE 미국S&P500', 24400)]
    expect(latest(rows)).toEqual({ date: '2026-12-24', price: 24600 })
  })
  it('숫자로 온 값도 읽는다', () => {
    expect(latest([{ ...row('20261224', '360200', 'ACE 미국S&P500', 0), clpr: 24600 }])?.price).toBe(24600)
  })
  it('줄이 없으면 null', () => {
    expect(latest([])).toBe(null)
  })
  it('값이 이상하면 던진다', () => {
    expect(() => latest([row('20261224', '360200', 'ACE 미국S&P500', 0)])).toThrow(/시세 값이 이상/)
    expect(() => latest([row('20261224', '360200', 'ACE 미국S&P500', 'abc')])).toThrow(/시세 값이 이상/)
    expect(() => latest([row('2026-12-24', '360200', 'ACE 미국S&P500', 24600)])).toThrow(/시세 값이 이상/)
  })
})

describe('시세 파일 새로 만들기', () => {
  const current = {
    asOf: '2026-12-23',
    sample: true,
    items: {
      360200: { name: 'ACE 미국S&P500', price: 24520 },
      '0025N0': { name: 'TIGER TDF2045 적격', price: 11210 },
    },
  }
  const served = {
    360200: [row('20261223', '360200', 'ACE 미국S&P500', 24520), row('20261224', '360200', 'ACE 미국S&P500', 24600)],
    '0025N0': [row('20261224', '0025N0', 'TIGER TDF2045액티브', 11300)],
  }

  it('파일에 적힌 상품마다 최근 종가로 바꾸고, 이름은 그대로 두고, 샘플 표시는 빼고 출처를 붙인다', async () => {
    expect(await update(current, async (code) => served[code])).toEqual({
      asOf: '2026-12-24',
      source: SOURCE,
      items: {
        360200: { name: 'ACE 미국S&P500', price: 24600 },
        '0025N0': { name: 'TIGER TDF2045 적격', price: 11300 },
      },
    })
  })
  it('다른 상품의 줄이 섞여 와도 종목코드가 같은 것만 쓴다', async () => {
    const mixed = async (code) => [row('20261226', '069500', 'KODEX 200', 80000), ...served[code]]
    expect((await update(current, mixed)).items['360200'].price).toBe(24600)
    await expect(update(current, async () => [row('20261226', '069500', 'KODEX 200', 80000)])).rejects.toThrow(/360200.*시세가 없어요/)
  })
  it('시세가 없는 상품이 하나라도 있으면 던진다', async () => {
    await expect(update(current, async (code) => (code === '0025N0' ? [] : served[code]))).rejects.toThrow(/0025N0 \(TIGER TDF2045 적격\).*시세가 없어요/)
  })
  it('상품마다 최근 기준일이 다르면, 날짜와 가격이 어긋나지 않게 던진다', async () => {
    const uneven = { ...served, '0025N0': [row('20261223', '0025N0', 'TIGER TDF2045액티브', 11100)] }
    await expect(update(current, async (code) => uneven[code])).rejects.toThrow(/2026-12-24 종가가 아직 없는 상품.*0025N0/)
  })
})

describe('인증키', () => {
  it('인코딩된 키와 디코딩된 키를 같은 꼴로 맞춘다', () => {
    expect(normalizeKey('abc%2Bdef%2Fgh%3D%3D')).toBe('abc+def/gh==')
    expect(normalizeKey(' abc+def/gh==\n')).toBe('abc+def/gh==')
    expect(normalizeKey(undefined)).toBe('')
  })
  it('오류 글에서 키를 지운다', () => {
    const key = 'abc+def/gh=='
    expect(scrub(`fail https://x/?serviceKey=${encodeURIComponent(key)} and ${key}`, key)).toBe('fail https://x/?serviceKey=*** and ***')
    expect(scrub('키가 없을 때는 그대로', '')).toBe('키가 없을 때는 그대로')
  })
})
