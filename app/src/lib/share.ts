import { houseTypeLabel } from './calc';
import { fmtMan, fmtPct } from './format';
import type { Inputs, Result } from './types';

const DISCLAIMER =
  '참고용 계산이며, 최종 보증 가입과 대출 가능 여부는 HUG·HF·금융기관 심사에 따릅니다.';

export function buildShareText(input: Inputs, result: Result): string {
  const lines: string[] = ['🏠 전월세 안전 판독기', ''];
  if (input.address.trim()) lines.push(input.address.trim());
  lines.push(`${result.title} · 부채비율 ${fmtPct(result.debtRatio)}`, '');
  lines.push(
    `${houseTypeLabel(input.houseType)} · ${input.priceBasis === 'official' ? '공시가격' : '매매시세'} ${fmtMan(input.price)}`,
  );
  lines.push(`· 내 보증금 ${fmtMan(input.deposit)}`);
  if (input.mortgage > 0) lines.push(`· 근저당 ${fmtMan(input.mortgage)}`);
  if (input.houseType === 'house' && input.seniorKnown && input.seniorDeposit > 0)
    lines.push(`· 선순위 보증금 ${fmtMan(input.seniorDeposit)}`);
  if (input.houseType === 'house' && !input.seniorKnown && result.seniorCap !== null)
    lines.push(
      result.seniorCap > 0
        ? `· 앞 세입자 보증금은 ${fmtMan(result.seniorCap)} 이하 (미확인)`
        : '· 앞 세입자 보증금을 받아 줄 여유 없음 (미확인)',
    );
  lines.push(`· HUG 보증한도 ${fmtMan(result.limit)}`, '');
  lines.push(result.verdict);
  lines.push(
    result.headroom >= 0
      ? `보증금을 ${fmtMan(result.limit)}까지 올려도 보증보험은 통과해요.`
      : `보증보험에 통과하려면 보증금을 ${fmtMan(result.maxDeposit)}까지 낮춰야 해요.`,
    '',
  );
  lines.push(DISCLAIMER);
  return lines.join('\n');
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the legacy path
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

const GRADE_COLOR: Record<Result['grade'], string> = {
  safe: '#0FA968',
  caution: '#F59E0B',
  danger: '#F04452',
};

const FONT =
  '"Pretendard", "Noto Sans CJK KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export async function makeCardBlob(input: Inputs, result: Result): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const accent = GRADE_COLOR[result.grade];

  ctx.fillStyle = '#F2F4F6';
  ctx.fillRect(0, 0, 1080, 1350);

  // 카드
  ctx.fillStyle = '#FFFFFF';
  roundedRect(ctx, 56, 56, 968, 1238, 52);
  ctx.fill();

  const left = 120;
  const right = 960;
  let y = 150;

  // 브랜드
  ctx.fillStyle = '#3182F6';
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText('전월세 안전 판독기', left, y);
  y += 66;

  // 주소
  ctx.fillStyle = '#191F28';
  ctx.font = `700 46px ${FONT}`;
  const address = input.address.trim() || `${houseTypeLabel(input.houseType)} 전세`;
  const addressLines = wrap(ctx, address, right - left);
  for (const line of addressLines.slice(0, 2)) {
    ctx.fillText(line, left, y);
    y += 58;
  }
  y += 8;

  ctx.fillStyle = '#8B95A1';
  ctx.font = `500 28px ${FONT}`;
  ctx.fillText(
    `${houseTypeLabel(input.houseType)} · ${input.priceBasis === 'official' ? '공시가격' : '매매시세'} ${fmtMan(input.price)}`,
    left,
    y,
  );
  y += 70;

  // 등급
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(left + 14, y - 16, 14, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#191F28';
  ctx.font = `800 54px ${FONT}`;
  ctx.fillText(result.title, left + 46, y + 4);
  y += 44;

  ctx.fillStyle = '#4E5968';
  ctx.font = `500 30px ${FONT}`;
  const verdictLines = wrap(ctx, result.verdict, right - left);
  for (const line of verdictLines.slice(0, 2)) {
    ctx.fillText(line, left, y + 30);
    y += 40;
  }
  y += 52;

  // 부채비율
  ctx.fillStyle = '#8B95A1';
  ctx.font = `600 28px ${FONT}`;
  ctx.fillText('HUG 부채비율', left, y);
  y += 92;
  ctx.fillStyle = '#191F28';
  ctx.font = `800 112px ${FONT}`;
  ctx.fillText(fmtPct(result.debtRatio), left, y);
  y += 36;

  // 게이지
  const barY = y + 20;
  const barW = right - left;
  ctx.fillStyle = '#E5E8EB';
  roundedRect(ctx, left, barY, barW, 18, 9);
  ctx.fill();
  const ratio = Math.max(0, Math.min(result.debtRatio, 120)) / 120;
  ctx.fillStyle = accent;
  if (ratio > 0.005) {
    roundedRect(ctx, left, barY, Math.max(18, barW * ratio), 18, 9);
    ctx.fill();
  }
  // 기준선 70 / 100
  [70, 100].forEach((mark) => {
    const x = left + (barW * mark) / 120;
    ctx.fillStyle = mark === 100 ? '#191F28' : '#B0B8C1';
    ctx.fillRect(x - 1, barY - 10, 2, 38);
    ctx.fillStyle = '#8B95A1';
    ctx.font = `500 22px ${FONT}`;
    ctx.fillText(`${mark}%`, x - 18, barY + 56);
  });
  y = barY + 108;

  // 숫자 3~5줄
  const rows: Array<[string, string]> = [
    ['HUG가 보는 주택가격', fmtMan(result.housingPrice)],
    ['내 보증금', fmtMan(input.deposit)],
    ['선순위 채권', fmtMan(result.seniorTotal)],
    ['HUG 보증한도', fmtMan(result.limit)],
    ['전세가율', fmtPct(result.jeonseRatio)],
  ];
  for (const [label, value] of rows) {
    ctx.fillStyle = '#8B95A1';
    ctx.font = `500 27px ${FONT}`;
    ctx.fillText(label, left, y);
    ctx.fillStyle = '#191F28';
    ctx.font = `700 34px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(value, right, y);
    ctx.textAlign = 'left';
    y += 60;
  }

  // 결론 박스
  y += 30;
  const boxH = 128;
  ctx.fillStyle = result.grade === 'safe' ? '#EEF8F3' : result.grade === 'caution' ? '#FFF7EA' : '#FFEFF0';
  roundedRect(ctx, left, y, right - left, boxH, 24);
  ctx.fill();
  const conclusion =
    result.headroom >= 0
      ? `보증금을 ${fmtMan(result.limit)}까지 올려도 통과해요`
      : `보증금을 ${fmtMan(result.maxDeposit)}까지 낮춰야 해요`;
  ctx.fillStyle = accent;
  ctx.font = `700 32px ${FONT}`;
  const concLines = wrap(ctx, conclusion, right - left - 56);
  let concY = y + 52;
  for (const line of concLines.slice(0, 2)) {
    ctx.fillText(line, left + 28, concY);
    concY += 42;
  }

  // 하단 고지
  ctx.fillStyle = '#B0B8C1';
  ctx.font = `400 21px ${FONT}`;
  const footLines = wrap(ctx, DISCLAIMER, right - left);
  let footY = 1240;
  for (const line of footLines.slice(0, 3)) {
    ctx.fillText(line, left, footY);
    footY += 30;
  }

  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function canShareFiles(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.canShare === 'function';
}

export async function shareCard(input: Inputs, result: Result): Promise<'shared' | 'downloaded' | 'failed'> {
  const blob = await makeCardBlob(input, result);
  if (!blob) return 'failed';
  const file = new File([blob], 'jeonse-safe.png', { type: 'image/png' });
  if (canShareFiles() && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: buildShareText(input, result) });
      return 'shared';
    } catch (error) {
      if ((error as DOMException)?.name === 'AbortError') return 'shared';
    }
  }
  downloadBlob(blob, 'jeonse-safe.png');
  return 'downloaded';
}
