import type { AddrInfo, HouseType } from './types';

/* ------------------------------------------------------------------ *
 * 인증키
 * ------------------------------------------------------------------ */

export interface ApiKeys {
  /** 공공데이터포털(data.go.kr) 일반 인증키 — 실거래가·건축물대장 */
  data: string;
  /** 브이월드(vworld.kr) 인증키 — 공시가격 */
  vworld: string;
  /** 브이월드에 등록한 도메인. 비우면 지금 접속한 도메인을 쓴다. */
  vworldDomain: string;
}

const STORAGE_KEY = 'jeonse-safe.api-keys.v1';

/**
 * 배포 기본 인증키 — 공공데이터포털(data.go.kr) 일반 인증키와 브이월드(vworld.kr) 인증키(둘 다 무료).
 * 이 앱은 브라우저에서 공공 API를 직접 호출하므로 키가 빌드 결과에 어차피 들어간다.
 * 그래서 소스에 기본값으로 두고, 빌드에 VITE_DATA_GO_KR_KEY·VITE_VWORLD_KEY가 있으면 그 값을 먼저 쓴다.
 */
const BUILTIN_DATA_KEY = '1935819c273f6e844c92a656d4ba7569fde56eb07753e4ccda1647a4bb5a1eaa';
const BUILTIN_VWORLD_KEY = '87A5EBB0-2097-4EEE-9303-CAC0E8111339';

const ENV_DATA =
  ((import.meta.env.VITE_DATA_GO_KR_KEY as string | undefined) ?? '').trim() || BUILTIN_DATA_KEY;
const ENV_VWORLD =
  ((import.meta.env.VITE_VWORLD_KEY as string | undefined) ?? '').trim() || BUILTIN_VWORLD_KEY;

export const EMPTY_KEYS: ApiKeys = { data: '', vworld: '', vworldDomain: '' };

/** 빌드에 넣어 둔 키(환경변수)를 기본값으로 쓴다. */
export function envKeys(): ApiKeys {
  return { data: ENV_DATA, vworld: ENV_VWORLD, vworldDomain: '' };
}

/** 앱에서 저장한 키(localStorage). 저장한 값이 있으면 환경변수보다 우선한다. */
export function loadKeys(): ApiKeys {
  const base = envKeys();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<ApiKeys>;
    return {
      data: (parsed.data ?? '').trim() || base.data,
      vworld: (parsed.vworld ?? '').trim() || base.vworld,
      vworldDomain: (parsed.vworldDomain ?? '').trim(),
    };
  } catch {
    return base;
  }
}

export function saveKeys(keys: ApiKeys): void {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        data: keys.data.trim(),
        vworld: keys.vworld.trim(),
        vworldDomain: keys.vworldDomain.trim(),
      }),
    );
  } catch {
    // 사생활 보호 모드처럼 저장이 막힌 경우: 이번 방문 동안만 쓴다.
  }
}

export function clearKeys(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export const hasDataKey = (keys: ApiKeys) => keys.data.length > 0;
export const hasVworldKey = (keys: ApiKeys) => keys.vworld.length > 0;

/* ------------------------------------------------------------------ *
 * 공통
 * ------------------------------------------------------------------ */

export class ApiError extends Error {
  code: 'no-key' | 'no-pnu' | 'auth' | 'busy' | 'network' | 'empty' | 'unsupported' | 'server';

  constructor(code: ApiError['code'], message: string) {
    super(message);
    this.code = code;
    this.name = 'ApiError';
  }
}

const TIMEOUT_MS = 12000;

/** 인증키가 이미 인코딩된 형태(% 포함)면 그대로, 아니면 한 번 인코딩한다. */
function withServiceKey(url: string, key: string): string {
  const value = key.includes('%') ? key : encodeURIComponent(key);
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}serviceKey=${value}`;
}

async function getText(url: string): Promise<{ status: number; text: string }> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal, credentials: 'omit' });
    const text = await response.text();
    return { status: response.status, text };
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') {
      throw new ApiError('network', '응답이 너무 늦어요. 잠시 뒤 다시 시도해 주세요.');
    }
    throw new ApiError(
      'network',
      '공공 API에 바로 연결하지 못했어요. 인터넷 연결이나 브라우저 보안 설정을 확인해 주세요.',
    );
  } finally {
    window.clearTimeout(timer);
  }
}

type Json = Record<string, unknown>;

function xmlToJson(xml: string): Json | null {
  try {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    if (doc.querySelector('parsererror')) return null;
    const walk = (node: Element): unknown => {
      const children = Array.from(node.children);
      if (children.length === 0) return (node.textContent ?? '').trim();
      const out: Json = {};
      for (const child of children) {
        const value = walk(child);
        const name = child.tagName;
        if (name in out) {
          const prev = out[name];
          out[name] = Array.isArray(prev) ? [...prev, value] : [prev, value];
        } else {
          out[name] = value;
        }
      }
      return out;
    };
    return walk(doc.documentElement) as Json;
  } catch {
    return null;
  }
}

function parseBody(text: string): Json {
  const trimmed = text.trim();
  if (!trimmed) throw new ApiError('empty', '응답이 비어 있어요.');
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      return JSON.parse(trimmed) as Json;
    } catch {
      throw new ApiError('server', '응답을 읽지 못했어요.');
    }
  }
  const obj = xmlToJson(trimmed);
  if (!obj) throw new ApiError('server', '응답을 읽지 못했어요.');
  return obj;
}

/** 공공데이터포털 오류 메시지를 사람이 읽을 수 있게 바꾼다. */
function dataGoKrError(body: Json): ApiError | null {
  const header =
    ((body.OpenAPI_ServiceResponse as Json | undefined)?.cmmMsgHeader as Json | undefined) ??
    ((body.response as Json | undefined)?.header as Json | undefined) ??
    (body.cmmMsgHeader as Json | undefined);
  if (!header) return null;
  const msg = String(header.returnAuthMsg ?? header.errMsg ?? '');
  const code = String(header.returnReasonCode ?? header.resultCode ?? '');
  if (!msg && !code) return null;
  // 정상 응답: resultCode 00·000, resultMsg NORMAL SERVICE. / OK
  if (/^0+$/.test(code) || /NORMAL|^OK$/i.test(msg)) return null;
  if (code === '30' || msg.includes('SERVICE_KEY')) {
    return new ApiError(
      'auth',
      '인증키가 이 서비스에 등록돼 있지 않아요. 공공데이터포털에서 활용신청한 서비스인지 확인해 주세요.',
    );
  }
  if (code === '22' || msg.includes('LIMITED')) {
    return new ApiError('auth', '하루 호출 한도를 넘었어요. 내일 다시 시도해 주세요.');
  }
  // 코드 12(NO_OPENAPI_SERVICE): 활용신청이 안 된 서비스에도 나오지만,
  // 같은 키로 요청이 몰릴 때 같은 주소가 잠시 거절당할 때도 그대로 나온다.
  if (code === '12' || msg.includes('NO_OPENAPI_SERVICE')) {
    return new ApiError(
      'busy',
      '공공데이터포털이 요청을 잠시 막았어요(같은 키로 요청이 몰릴 때 생겨요). 1분쯤 뒤 다시 찾아 주세요.',
    );
  }
  return new ApiError('server', msg || '공공 API가 오류를 돌려줬어요.');
}

/* data.go.kr은 같은 키로 요청이 몰리면 '서비스가 없다'(코드 12)로 잠시 거절한다.
 * 한 번에 한 건씩, 간격을 두고 보내고, 거절당하면 쉬였다가 다시 보낸다. */
const DATA_MIN_GAP_MS = 500;
const DATA_RETRY_WAITS = [3000, 7000];

let dataQueue: Promise<unknown> = Promise.resolve();
let lastDataCall = 0;

const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

function queuedDataCall<T>(task: () => Promise<T>): Promise<T> {
  const run = dataQueue.then(async () => {
    const wait = DATA_MIN_GAP_MS - (Date.now() - lastDataCall);
    if (wait > 0) await sleep(wait);
    try {
      return await task();
    } finally {
      lastDataCall = Date.now();
    }
  });
  dataQueue = run.catch(() => undefined);
  return run as Promise<T>;
}

/** data.go.kr 호출 하나: 간격을 지키고, 잠시 거절(코드 12)당하면 쉬었다가 다시 시도한다. */
async function dataGoKrJson(url: string): Promise<Json> {
  return queuedDataCall(async () => {
    let lastError: ApiError | null = null;
    for (let attempt = 0; attempt <= DATA_RETRY_WAITS.length; attempt += 1) {
      const { status, text } = await getText(url);
      const body = parseBody(text);
      const error = dataGoKrError(body);
      if (!error) {
        if (status >= 400) throw new ApiError('server', '공공 API가 오류를 돌려줬어요.');
        return body;
      }
      lastError = error;
      if (error.code !== 'busy') throw error;
      if (attempt < DATA_RETRY_WAITS.length) await sleep(DATA_RETRY_WAITS[attempt]);
    }
    throw lastError ?? new ApiError('server', '공공 API가 오류를 돌려줬어요.');
  });
}

function asArray(value: unknown): Json[] {
  if (!value) return [];
  if (Array.isArray(value)) return value.filter((v): v is Json => typeof v === 'object' && v !== null);
  if (typeof value === 'object') return [value as Json];
  return [];
}

/** response.body.items.item 같은 중첩 구조에서 항목 배열을 꺼낸다. */
function extractItems(body: Json): Json[] {
  const response = body.response as Json | undefined;
  if (response) {
    const bodyObj = response.body as Json | undefined;
    if (bodyObj) {
      const items = bodyObj.items as Json | undefined;
      if (!items) return [];
      return asArray(items.item ?? items);
    }
  }
  return asArray(body.item ?? body.items);
}

function num(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value !== 'string') return 0;
  const cleaned = value.replace(/[^\d.-]/g, '');
  if (!cleaned) return 0;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '';
}

function pick(row: Json, names: string[]): unknown {
  for (const name of names) {
    const value = row[name];
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
}

/* ------------------------------------------------------------------ *
 * 1) 다음(카카오) 우편번호 서비스 — 키 없이 동작
 * ------------------------------------------------------------------ */

// 카카오 안내(2026-12): t1.daumcdn.net은 2026-12-20 종료 예정 → t1.kakaocdn.net 사용
const POSTCODE_SRC = 'https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js';

interface PostcodeInstance {
  embed: (element: HTMLElement) => void;
}

interface PostcodeConstructor {
  new (options: Record<string, unknown>): PostcodeInstance;
}

let postcodePromise: Promise<PostcodeConstructor> | null = null;

export function loadPostcode(): Promise<PostcodeConstructor> {
  if (typeof window === 'undefined') {
    return Promise.reject(new ApiError('network', '주소 검색을 불러오지 못했어요.'));
  }
  const existing = (window as unknown as { daum?: { Postcode?: PostcodeConstructor } }).daum
    ?.Postcode;
  if (existing) return Promise.resolve(existing);
  if (postcodePromise) return postcodePromise;

  postcodePromise = new Promise<PostcodeConstructor>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = POSTCODE_SRC;
    script.async = true;
    script.onload = () => {
      const ctor = (window as unknown as { daum?: { Postcode?: PostcodeConstructor } }).daum
        ?.Postcode;
      if (ctor) resolve(ctor);
      else reject(new ApiError('network', '주소 검색을 불러오지 못했어요.'));
    };
    script.onerror = () => {
      postcodePromise = null;
      reject(new ApiError('network', '주소 검색을 불러오지 못했어요. 주소를 직접 입력해 주세요.'));
    };
    document.head.appendChild(script);
  });
  return postcodePromise;
}

/* ------------------------------------------------------------------ *
 * 2) 국토교통부 실거래가 (data.go.kr 1613000)
 * ------------------------------------------------------------------ */

const DATA_BASE = 'https://apis.data.go.kr/1613000';

const TRADE_SERVICE: Record<HouseType, { trade: string; rent: string }> = {
  apartment: { trade: 'RTMSDataSvcAptTradeDev', rent: 'RTMSDataSvcAptRent' },
  villa: { trade: 'RTMSDataSvcRHTrade', rent: 'RTMSDataSvcRHRent' },
  officetel: { trade: 'RTMSDataSvcOffiTrade', rent: 'RTMSDataSvcOffiRent' },
  house: { trade: 'RTMSDataSvcSHTrade', rent: 'RTMSDataSvcSHRent' },
};

export interface Trade {
  kind: 'trade' | 'rent';
  /** 단지·건물명 */
  name: string;
  /** 법정동 이름 */
  dong: string;
  jibun: string;
  /** 전용면적 ㎡ */
  area: number;
  floor: number;
  year: number;
  month: number;
  day: number;
  /** 매매가 또는 전세보증금 (만원) */
  price: number;
  /** 월세 보증금 (만원). 전세·매매면 0 */
  deposit: number;
  /** 월세 (만원) */
  monthlyRent: number;
}

async function fetchTradeMonth(
  key: string,
  type: HouseType,
  kind: 'trade' | 'rent',
  sigunguCd: string,
  dealYm: string,
): Promise<Trade[]> {
  const service = TRADE_SERVICE[type][kind];
  // data.go.kr 오퍼레이션 이름은 서비스 이름 앞에 get을 붙인다 (예: RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev).
  // get을 빼면 게이트웨이가 '서비스가 없거나 폐기됨(코드 12)'으로 거절한다.
  const operation = `get${service}`;
  const url = withServiceKey(
    `${DATA_BASE}/${service}/${operation}?LAWD_CD=${sigunguCd}&DEAL_YMD=${dealYm}&numOfRows=100&pageNo=1&_type=json`,
    key,
  );
  const body = await dataGoKrJson(url);

  return extractItems(body).map((row) => {
    const dealAmount = num(pick(row, ['dealAmount']));
    const deposit = num(pick(row, ['deposit']));
    const monthlyRent = num(pick(row, ['monthlyRent']));
    const isRent = kind === 'rent';
    return {
      kind,
      name: str(
        pick(row, ['aptNm', 'mhouseNm', 'offiNm', 'rhNm', 'houseNm', 'bldNm', 'umdNm']),
      ),
      dong: str(pick(row, ['umdNm'])),
      jibun: str(pick(row, ['jibun', 'jibunAddress'])),
      area: num(pick(row, ['excluUseAr', 'totalFloorAr', 'dealArea'])),
      floor: num(pick(row, ['floor'])),
      year: num(pick(row, ['dealYear'])),
      month: num(pick(row, ['dealMonth'])),
      day: num(pick(row, ['dealDay'])),
      price: isRent ? deposit : dealAmount,
      deposit: isRent ? deposit : 0,
      monthlyRent: isRent ? monthlyRent : 0,
    };
  });
}

/** 최근 개월(기본 3개월)의 매매·전월세 실거래를 한 번에 가져온다. */
export async function fetchTrades(
  addr: AddrInfo,
  type: HouseType,
  keys: ApiKeys,
  months = 3,
): Promise<Trade[]> {
  if (!hasDataKey(keys)) throw new ApiError('no-key', '공공데이터포털 인증키가 필요해요.');
  if (!addr.sigunguCd) {
    throw new ApiError('no-pnu', '주소를 먼저 검색해 주세요. 법정동코드가 있어야 조회할 수 있어요.');
  }

  const now = new Date();
  const targets: string[] = [];
  for (let i = 0; i < months; i += 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
    targets.push(`${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}`);
  }

  // 활용신청이 안 된 오퍼레이션(예: 연립다세대 매매 403)이 섞여 있어도 나머지 결과는 보여 준다.
  const settled = await Promise.allSettled(
    targets.flatMap((ym) => [
      fetchTradeMonth(keys.data, type, 'trade', addr.sigunguCd, ym),
      fetchTradeMonth(keys.data, type, 'rent', addr.sigunguCd, ym),
    ]),
  );

  if (settled.every((item) => item.status === 'rejected')) {
    throw (settled[0] as PromiseRejectedResult).reason;
  }

  const results = settled.flatMap((item) => (item.status === 'fulfilled' ? item.value : []));

  const seen = new Set<string>();
  const merged = results.flat().filter((trade) => {
    if (trade.price <= 0) return false;
    const key = `${trade.kind}|${trade.name}|${trade.jibun}|${trade.year}${trade.month}${trade.day}|${trade.area}|${trade.price}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return merged.sort(
    (a, b) => b.year * 10000 + b.month * 100 + b.day - (a.year * 10000 + a.month * 100 + a.day),
  );
}

/* ------------------------------------------------------------------ *
 * 3) 건축물대장 (data.go.kr 1613000 BldRgstHubService)
 * ------------------------------------------------------------------ */

export interface BuildingSummary {
  name: string;
  dongName: string;
  /** 주용도 (단독주택·공동주택·다가구주택 등) */
  mainPurps: string;
  structure: string;
  /** 사용승인일 YYYYMMDD */
  useAprDay: string;
  /** 세대수 */
  households: number;
  /** 지상/지하 층수 */
  floors: string;
  totalArea: number;
  platArea: number;
  /** 위반건축물 여부. 대장에 표기가 없으면 null */
  violation: boolean | null;
  /** 대장 구분 (일반건축물·표제부 등) */
  registerKind: string;
  /** 건축물대장 주택가격 (만원). 없으면 null */
  housePrice: number | null;
  housePriceDay: string;
}

async function fetchTitleInfo(addr: AddrInfo, keys: ApiKeys): Promise<Json[]> {
  const params = [
    'numOfRows=30',
    'pageNo=1',
    '_type=json',
    `sigunguCd=${addr.sigunguCd}`,
    `bjdongCd=${addr.bjdongCd}`,
    `platGbCd=${addr.san ? '1' : '0'}`,
    `bun=${addr.bun || '0000'}`,
    `ji=${addr.ji || '0000'}`,
  ].join('&');
  const url = withServiceKey(`${DATA_BASE}/BldRgstHubService/getBrTitleInfo?${params}`, keys.data);
  return extractItems(await dataGoKrJson(url));
}

async function fetchHousePrice(addr: AddrInfo, keys: ApiKeys): Promise<{ price: number | null; day: string }> {
  const params = [
    'numOfRows=20',
    'pageNo=1',
    '_type=json',
    `sigunguCd=${addr.sigunguCd}`,
    `bjdongCd=${addr.bjdongCd}`,
    `platGbCd=${addr.san ? '1' : '0'}`,
    `bun=${addr.bun || '0000'}`,
    `ji=${addr.ji || '0000'}`,
  ].join('&');
  const url = withServiceKey(`${DATA_BASE}/BldRgstHubService/getBrHsprcInfo?${params}`, keys.data);
  const body = await dataGoKrJson(url);
  const row = extractItems(body).find((item) => num(pick(item, ['hsprc', 'housePrice'])) > 0);
  if (!row) return { price: null, day: '' };
  const raw = num(pick(row, ['hsprc', 'housePrice']));
  // 대장 표기는 원 단위가 일반적이지만, 만원 단위로 오는 경우도 있어 값 크기로 판별한다.
  const price = raw > 1_000_000 ? Math.round(raw / 10000) : raw;
  return { price, day: str(pick(row, ['stdDay', 'stdrDay'])) };
}

function readViolation(rows: Json[]): boolean | null {
  let found = false;
  for (const row of rows) {
    for (const [name, value] of Object.entries(row)) {
      if (!/^vltn|violation/i.test(name)) continue;
      const text = str(value).toUpperCase();
      if (!text) continue;
      found = true;
      if (text === 'Y' || text === '1' || text.includes('위반')) return true;
    }
  }
  return found ? false : null;
}

export async function fetchBuilding(addr: AddrInfo, keys: ApiKeys): Promise<BuildingSummary> {
  if (!hasDataKey(keys)) throw new ApiError('no-key', '공공데이터포털 인증키가 필요해요.');
  if (!addr.sigunguCd || !addr.bjdongCd) {
    throw new ApiError('no-pnu', '주소를 먼저 검색해 주세요.');
  }

  const [titles, price] = await Promise.all([
    fetchTitleInfo(addr, keys),
    addr.pnu ? fetchHousePrice(addr, keys).catch(() => ({ price: null, day: '' })) : Promise.resolve({ price: null, day: '' }),
  ]);

  if (titles.length === 0) {
    throw new ApiError(
      'empty',
      '이 지번의 건축물대장을 찾지 못했어요. 번지가 맞는지 확인하거나 세움터에서 직접 열람해 주세요.',
    );
  }

  const main = titles.find((row) => str(pick(row, ['mainAtchGbCdNm'])) === '주건축물') ?? titles[0];
  const grnd = num(pick(main, ['grndFlrCnt']));
  const ugrnd = num(pick(main, ['ugrndFlrCnt']));

  return {
    name: str(pick(main, ['bldNm'])) || addr.buildingName,
    dongName: str(pick(main, ['dongNm'])),
    mainPurps: str(pick(main, ['mainPurpsCdNm', 'etcPurps'])),
    structure: str(pick(main, ['strctCdNm', 'etcStrct'])),
    useAprDay: str(pick(main, ['useAprDay'])),
    households: num(pick(main, ['hhldCnt', 'fmlyCnt'])),
    floors: [grnd ? `지상 ${grnd}층` : '', ugrnd ? `지하 ${ugrnd}층` : ''].filter(Boolean).join(' · '),
    totalArea: num(pick(main, ['totArea'])),
    platArea: num(pick(main, ['platArea'])),
    violation: readViolation(titles),
    registerKind: str(pick(main, ['regstrKindCdNm', 'regstrGbCdNm'])),
    housePrice: price.price,
    housePriceDay: price.day,
  };
}

/* ------------------------------------------------------------------ *
 * 4) 공시가격 — 브이월드(vworld.kr) NED
 * ------------------------------------------------------------------ */

export interface PriceRow {
  /** 동·호 또는 주택 구분 */
  label: string;
  /** 공시가격 (만원) */
  price: number;
  /** 기준연도 */
  year: number;
  /** 전용면적 ㎡ */
  area: number;
  /** 동 이름 (브이월드가 주는 값, 예: 101) */
  dongNm: string;
  /** 호 이름 (예: 1203) */
  hoNm: string;
  source: 'vworld' | 'data';
}

const VWORLD_BASE = 'https://api.vworld.kr/ned/data';

async function vworldCall(op: string, params: Record<string, string>, keys: ApiKeys): Promise<Json[]> {
  if (!hasVworldKey(keys)) throw new ApiError('no-key', '브이월드 인증키가 필요해요.');
  const domain = keys.vworldDomain || window.location.hostname;
  const query = Object.entries({
    key: keys.vworld,
    format: 'json',
    numOfRows: '100',
    pageNo: '1',
    domain,
    ...params,
  })
    .map(([name, value]) => `${name}=${encodeURIComponent(value)}`)
    .join('&');

  let text: string;
  try {
    text = (await getText(`${VWORLD_BASE}/${op}?${query}`)).text;
  } catch {
    throw new ApiError(
      'network',
      '브이월드 공시가격을 브라우저에서 바로 불러오지 못했어요. 아래 건축물대장 주택가격으로 계산하고, 정확한 공시가격은 공시가격 알리미에서 확인해 주세요.',
    );
  }

  const body = parseBody(text);
  const wrapper = Object.values(body).find(
    (value): value is Json => typeof value === 'object' && value !== null && 'resultCode' in (value as Json),
  );
  if (!wrapper) return [];
  const code = str(wrapper.resultCode);
  if (code && code !== 'OK') {
    const message = str(wrapper.resultMsg);
    if (code === 'INVALID_KEY') {
      throw new ApiError('auth', '브이월드 인증키가 맞지 않아요. 키와 등록 도메인을 확인해 주세요.');
    }
    if (code === 'NOT_FOUND') return [];
    throw new ApiError('server', message || '공시가격을 불러오지 못했어요.');
  }
  return asArray(wrapper.field);
}

/** 공동주택(아파트·연립·다세대)과 단독주택의 공시가격을 찾는다. */
export async function fetchOfficialPrice(
  addr: AddrInfo,
  type: HouseType,
  keys: ApiKeys,
  opts: { dong?: string; ho?: string } = {},
): Promise<PriceRow[]> {
  if (type === 'officetel') {
    throw new ApiError('unsupported', '오피스텔은 공시가격이 없어요. 매매시세를 넣어 주세요.');
  }
  if (!addr.pnu) {
    throw new ApiError('no-pnu', '지번이 있는 주소로 검색해야 공시가격을 찾을 수 있어요.');
  }
  if (!hasVworldKey(keys)) throw new ApiError('no-key', '브이월드 인증키가 필요해요.');

  // 공시가격은 매년 1월 1일 기준이에요. 올해 기준으로 먼저 찾고, 없으면 작년 것을 본다.
  const thisYear = new Date().getFullYear();
  const years = [thisYear, thisYear - 1];

  if (type === 'house') {
    for (const year of years) {
      const rows = await vworldCall(
        'getIndvdHousingPriceAttr',
        { pnu: addr.pnu, stdrYear: String(year) },
        keys,
      );
      const mapped = rows
        .map((row) => ({
          label: '개별주택가격',
          price: Math.round(num(pick(row, ['housePc', 'pblntfPc'])) / 10000),
          year: num(pick(row, ['stdrYear'])),
          area: num(pick(row, ['buldCalcTotAr', 'buldAllTotAr'])),
          dongNm: '',
          hoNm: '',
          source: 'vworld' as const,
        }))
        .filter((row) => row.price > 0);
      if (mapped.length > 0) return mapped;
    }
    return [];
  }

  // 호를 모르면 한 단지의 호 목록(수천 건)이 와서 의미가 없어요. 동·호가 있을 때만 호별로 찾는다.
  const wantDong = digitsOnly(opts.dong ?? '');
  const wantHo = digitsOnly(opts.ho ?? '');
  if (!wantDong && !wantHo) return [];

  const params: Record<string, string> = { pnu: addr.pnu };
  if (wantDong) params.dongNm = wantDong;
  if (wantHo) params.hoNm = wantHo;

  for (const year of years) {
    const rows = await vworldCall('getApartHousingPriceAttr', { ...params, stdrYear: String(year) }, keys);
    const mapped = rows
      .map((row) => {
        const dong = str(pick(row, ['dongNm']));
        const ho = str(pick(row, ['hoNm']));
        const aptName = str(pick(row, ['aphusNm']));
        const label = [aptName, dong && `${dong}동`, ho && `${ho}호`].filter(Boolean).join(' ');
        return {
          label: label || '공동주택가격',
          price: Math.round(num(pick(row, ['pblntfPc'])) / 10000),
          year: num(pick(row, ['stdrYear'])),
          area: num(pick(row, ['prvuseAr'])),
          dongNm: dong,
          hoNm: ho,
          source: 'vworld' as const,
        };
      })
      .filter((row) => row.price > 0);
    if (mapped.length > 0) return mapped;
  }
  return [];
}

/** 단독·다가구에서 참고용 토지 공시지가(원/㎡). */
export async function fetchLandPrice(addr: AddrInfo, keys: ApiKeys): Promise<number | null> {  if (!addr.pnu || !hasVworldKey(keys)) return null;
  try {
    const rows = await vworldCall(
      'getIndvdLandPriceAttr',
      { pnu: addr.pnu, stdrYear: String(new Date().getFullYear() - 1) },
      keys,
    );
    const value = rows.map((row) => num(pick(row, ['pblntfPclnd', 'pblntfPc']))).find((v) => v > 0);
    return value ? Math.round(value / 10000) : null;
  } catch {
    return null;
  }
}

const digitsOnly = (value: string) => value.replace(/[^\d]/g, '');

/**
 * 사용자가 넣은 동·호와 맞는 공시가격 행을 찾는다.
 * '101동'이든 '101'이든 되고, 호가 비어 있으면(호별 가격을 못 고르면) 매칭하지 않는다.
 */
export function findMyPrice(rows: PriceRow[] | null, dong: string, ho: string): PriceRow | null {
  if (!rows || rows.length === 0) return null;
  const wantHo = digitsOnly(ho);
  if (!wantHo) return null;
  const sameHo = rows.filter((row) => row.hoNm && digitsOnly(row.hoNm) === wantHo);
  if (sameHo.length === 0) return null;
  const wantDong = digitsOnly(dong);
  if (!wantDong) return sameHo[0];
  return sameHo.find((row) => !row.dongNm || digitsOnly(row.dongNm) === wantDong) ?? null;
}
