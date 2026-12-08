import { fmtMan, fmtPct } from './format';
import type { CheckItem, Clause, Grade, Inputs, Result } from './types';

/**
 * 2026년 HUG 전세보증금반환보증 기준
 * - 주택가격: 아파트·주거용 오피스텔은 KB시세·부동산원 시세 우선, 그 외(연립·다세대·단독·다가구)는 공시가격 × 140%
 *   → 공시가격만 넣는 경우 140%를 곱해 주택가격을 추정한다. (= 공시가격 126% 룰의 근거)
 * - 담보인정비율 90% → 보증한도 = 주택가격 × 90% − 선순위채권
 * - 선순위채권(근저당 채권최고액 등)은 주택가격의 60% 이내
 * - 단독·다가구·다중주택은 다른 세입자 선순위 보증금까지 합쳐 주택가격의 80% 이내
 * - 보증 대상 보증금: 수도권 7억 원, 그 외 5억 원 이하
 */
export const RULES = {
  officialPriceMultiplier: 1.4,
  collateralRatio: 0.9,
  seniorLimitRatio: 0.6,
  multiHouseholdSeniorLimitRatio: 0.8,
  depositCapCapital: 70000, // 만원
  depositCapOther: 50000, // 만원
  warnDebtRatio: 70,
  dangerDebtRatio: 90,
  warnJeonseRatio: 80,
  dangerJeonseRatio: 90,
} as const;

export function houseTypeLabel(type: Inputs['houseType']): string {
  switch (type) {
    case 'villa':
      return '빌라·다세대';
    case 'officetel':
      return '오피스텔';
    case 'apartment':
      return '아파트';
    case 'house':
      return '단독·다가구';
  }
}

/** 주택 유형별로 HUG가 먼저 보는 가격 자료가 다르다. */
export function priceBasisHint(type: Inputs['houseType'], basis: Inputs['priceBasis']): string {
  if (basis === 'market') return 'HUG는 아파트·오피스텔에서 시세를 먼저 봐요. 시세의 90%가 한도 기준이 돼요.';
  if (type === 'officetel') {
    return '오피스텔은 KB시세가 없으면 국세청 기준시가의 140%를 봐요. 계약서에 주거용 표기가 있어야 보증 대상이에요.';
  }
  if (type === 'apartment') {
    return '아파트·오피스텔은 시세가 있으면 시세를 먼저 봐요. 공시가격만 넣으면 140%로 환산해 계산해요.';
  }
  return '빌라·다세대·단독·다가구는 공시가격의 140%를 주택가격으로 봐요.';
}

export function computeResult(input: Inputs): Result {
  const multiplier = input.priceBasis === 'official' ? RULES.officialPriceMultiplier : 1;
  const housingPrice = Math.round(input.price * multiplier);
  const collateralValue = Math.round(housingPrice * RULES.collateralRatio);
  // 선순위 보증금은 다가구에서만 의미가 있다.
  const seniorDeposit = input.houseType === 'house' ? input.seniorDeposit : 0;
  const seniorTotal = input.mortgage + seniorDeposit;
  const limit = Math.max(0, collateralValue - seniorTotal);
  const depositCap =
    input.region === 'capital' ? RULES.depositCapCapital : RULES.depositCapOther;

  const debtRatio = collateralValue > 0 ? ((seniorTotal + input.deposit) / collateralValue) * 100 : 0;
  const seniorRatio = housingPrice > 0 ? (seniorTotal / housingPrice) * 100 : 0;
  const jeonseRatio = housingPrice > 0 ? (input.deposit / housingPrice) * 100 : 0;
  const headroom = limit - input.deposit;

  const checks = buildChecks(input, {
    housingPrice,
    collateralValue,
    seniorTotal,
    limit,
    debtRatio,
    seniorRatio,
    jeonseRatio,
    depositCap,
  });
  const failed = checks.some((c) => c.status === 'fail');
  const warned = checks.some((c) => c.status === 'warn');
  let grade: Grade = failed ? 'danger' : warned ? 'caution' : 'safe';

  // 근저당이 있거나 다가구면, 비율이 안전해도 확인할 것이 남는다.
  if (grade === 'safe' && (input.mortgage > 0 || input.houseType === 'house')) {
    grade = 'caution';
  }

  const { title, verdict } = headlineFor(input, {
    grade,
    debtRatio,
    jeonseRatio,
    seniorRatio,
    limit,
    seniorTotal,
  });

  return {
    housingPrice,
    collateralValue,
    seniorTotal,
    limit,
    debtRatio,
    seniorRatio,
    jeonseRatio,
    depositCap,
    grade,
    title,
    verdict,
    maxDeposit: Math.max(0, Math.floor(limit / 10) * 10),
    comfortDeposit: Math.max(
      0,
      Math.floor((collateralValue * (RULES.warnDebtRatio / 100) - seniorTotal) / 10) * 10,
    ),
    headroom,
    checks,
  };
}

type Numeric = Pick<
  Result,
  | 'housingPrice'
  | 'collateralValue'
  | 'seniorTotal'
  | 'limit'
  | 'debtRatio'
  | 'seniorRatio'
  | 'jeonseRatio'
  | 'depositCap'
>;

function buildChecks(input: Inputs, n: Numeric): CheckItem[] {
  const checks: CheckItem[] = [];

  checks.push({
    id: 'limit',
    label: '보증보험 한도',
    status: input.deposit <= n.limit ? 'pass' : 'fail',
    detail:
      input.deposit <= n.limit
        ? `보증금 ${fmtMan(input.deposit)}은 HUG 보증한도 ${fmtMan(n.limit)} 안에 들어와요.`
        : `HUG 보증한도 ${fmtMan(n.limit)}보다 ${fmtMan(input.deposit - n.limit)} 많아요. 이대로는 가입이 거절돼요.`,
  });

  checks.push({
    id: 'debt',
    label: '부채비율 70% 이하',
    status:
      n.debtRatio <= RULES.warnDebtRatio
        ? 'pass'
        : n.debtRatio <= RULES.dangerDebtRatio
          ? 'warn'
          : 'fail',
    detail:
      n.debtRatio <= RULES.warnDebtRatio
        ? `부채비율 ${fmtPct(n.debtRatio)}로 가장 낮은 보증료 구간이에요.`
        : n.debtRatio <= RULES.dangerDebtRatio
          ? `부채비율 ${fmtPct(n.debtRatio)}로 70%를 넘었어요. 보증료가 올라가고 여유가 적어요.`
          : `부채비율 ${fmtPct(n.debtRatio)}로 90%를 넘었어요. 보증보험 심사에서 걸릴 수 있어요.`,
  });

  if (n.seniorTotal === 0) {
    checks.push({
      id: 'senior',
      label: '선순위 채권',
      status: 'pass',
      detail: '등기부에 근저당이 없고, 앞선 보증금도 없다고 입력했어요.',
    });
  } else {
    checks.push({
      id: 'senior',
      label: '선순위 채권 60% 이내',
      status: n.seniorRatio <= RULES.seniorLimitRatio * 100 ? 'pass' : 'fail',
      detail: `선순위 채권 ${fmtMan(n.seniorTotal)}은 주택가격의 ${fmtPct(n.seniorRatio)}예요. ${
        n.seniorRatio <= RULES.seniorLimitRatio * 100
          ? '60% 이내라 조건은 맞아요.'
          : '60%를 넘어 HUG 가입이 안 돼요.'
      }`,
    });
  }

  if (input.houseType === 'house') {
    checks.push({
      id: 'multi',
      label: '다가구 80% 이내',
      status: n.seniorRatio <= RULES.multiHouseholdSeniorLimitRatio * 100 ? 'pass' : 'fail',
      detail: `근저당과 다른 세입자 보증금을 합한 ${fmtMan(n.seniorTotal)}은 주택가격의 ${fmtPct(
        n.seniorRatio,
      )}예요. 다가구는 80% 이내여야 해요.`,
    });
  }

  checks.push({
    id: 'cap',
    label: '보증금 한도',
    status: input.deposit <= n.depositCap ? 'pass' : 'fail',
    detail:
      input.deposit <= n.depositCap
        ? `보증금이 ${input.region === 'capital' ? '수도권 7억' : '그 외 지역 5억'} 원 이내예요.`
        : `HUG 보증 대상은 ${input.region === 'capital' ? '수도권 7억' : '그 외 지역 5억'} 원까지예요. 보증금 ${fmtMan(
            input.deposit,
          )}은 대상이 아니에요.`,
  });

  checks.push({
    id: 'jeonse',
    label: '전세가율 80% 미만',
    status:
      n.jeonseRatio < RULES.warnJeonseRatio
        ? 'pass'
        : n.jeonseRatio < RULES.dangerJeonseRatio
          ? 'warn'
          : 'fail',
    detail:
      n.jeonseRatio < RULES.warnJeonseRatio
        ? `보증금이 ${input.priceBasis === 'market' ? '시세' : '추정 시세'}의 ${fmtPct(n.jeonseRatio)}예요.`
        : `보증금이 ${input.priceBasis === 'market' ? '시세' : '추정 시세'}의 ${fmtPct(
            n.jeonseRatio,
          )}예요. 집값이 조금만 떨어져도 보증금을 다 못 받을 수 있어요.`,
  });

  return checks;
}

function headlineFor(
  input: Inputs,
  s: {
    grade: Grade;
    debtRatio: number;
    jeonseRatio: number;
    seniorRatio: number;
    limit: number;
    seniorTotal: number;
  },
): { title: string; verdict: string } {
  if (s.grade === 'danger') {
    let verdict = '보증보험 가입이 어려운 조건이에요.';
    if (input.deposit > s.limit) {
      verdict = '보증보험 한도를 넘어요. 이 보증금 그대로는 가입이 거절돼요.';
    } else if (s.jeonseRatio >= RULES.dangerJeonseRatio) {
      verdict = '집값에 비해 보증금이 너무 높아요. 깡통전세 위험 수준이에요.';
    } else if (s.seniorTotal > 0 && s.seniorRatio > RULES.seniorLimitRatio * 100) {
      verdict = '근저당이 집값의 60%를 넘어요. 보증보험에 가입할 수 없어요.';
    } else if (s.debtRatio > RULES.dangerDebtRatio) {
      verdict = '빚과 보증금을 합치면 집값의 대부분이에요.';
    }
    return { title: '위험', verdict };
  }

  if (s.grade === 'caution') {
    let verdict = '한도는 넘지 않지만 여유가 크지 않아요.';
    if (input.mortgage > 0 && s.debtRatio <= RULES.warnDebtRatio) {
      verdict = '한도는 넘지 않지만 근저당이 있어요. 잔금일 말소가 꼭 필요해요.';
    } else if (input.houseType === 'house') {
      verdict = '다가구는 다른 세입자 보증금까지 확인해야 해요.';
    } else if (s.jeonseRatio >= RULES.warnJeonseRatio) {
      verdict = '전세가율이 80%를 넘어요. 집값이 조금만 떨어져도 위험해져요.';
    } else if (input.mortgage > 0) {
      verdict = '한도는 넘지 않지만 근저당이 있어요. 잔금일 말소가 꼭 필요해요.';
    }
    return { title: '주의', verdict };
  }

  return {
    title: '안전',
    verdict: '보증보험 한도 안에 여유 있게 들어와요.',
  };
}

/** 판정에 맞춰 계약서에 넣을 특약을 만든다. */
export function buildClauses(input: Inputs, result: Result): Clause[] {
  const clauses: Clause[] = [];

  clauses.push({
    id: 'docs',
    title: '계약 전 서류 확인',
    body: '임대인은 계약 체결 전 등기부등본, 건축물대장, 국세·지방세 완납증명서를 임차인에게 제공한다.',
  });

  if (input.mortgage > 0) {
    clauses.push({
      id: 'mortgage',
      title: '근저당 말소',
      body: '임대인은 잔금일까지 이 주택에 설정된 근저당권 등 담보권을 전부 말소하고, 말소된 등기부등본을 임차인에게 교부한다.',
    });
  }

  clauses.push({
    id: 'no-new-lien',
    title: '새 담보 설정 금지',
    body: '계약일 이후 임대인은 이 주택에 새로운 근저당권, 가압류, 가처분 등 임차인의 권리를 해치는 권리를 설정하지 않는다.',
  });

  clauses.push({
    id: 'insurance',
    title: '보증보험·대출 거절 시 해제',
    body: '전세보증금반환보증(HUG) 가입이 거절되거나 보증한도가 보증금에 미달할 경우, 또는 전세자금대출 심사가 거절될 경우 임차인은 계약을 해제할 수 있으며 임대인은 계약금 전액을 즉시 반환한다.',
  });

  if (result.grade !== 'safe') {
    clauses.push({
      id: 'pre-check',
      title: '사전한도심사 후 잔금',
      body: '임차인은 잔금 지급 전 HUG 사전한도심사를 진행하고, 보증한도가 보증금에 미달하면 임대인과 보증금을 조정하거나 계약을 해제할 수 있다.',
    });
  }

  if (input.houseType === 'house') {
    clauses.push({
      id: 'senior-deposit',
      title: '다가구 선순위 보증금 확인',
      body: '임대인은 잔금일까지 다른 세입자의 보증금과 확정일자 현황(전입세대확인서, 확정일자부여현황)을 임차인에게 제공하고, 계약 이후 다른 세입자의 보증금이 늘어나지 않도록 한다.',
    });
  } else {
    clauses.push({
      id: 'no-other-tenant',
      title: '다른 세대 전입 없음',
      body: '임대인은 잔금일까지 이 주택에 다른 세대의 전입이 없음을 전입세대확인서로 확인해 준다.',
    });
  }

  clauses.push({
    id: 'move-in',
    title: '전입신고·확정일자',
    body: '임차인은 잔금일 당일 전입신고와 확정일자를 완료하고, 임대인은 이에 필요한 서류를 즉시 제공한다.',
  });

  clauses.push({
    id: 'no-increase',
    title: '보증금 증액 금지',
    body: '계약기간 중 임대인은 보증금 증액을 청구하지 않는다.',
  });

  return clauses;
}
