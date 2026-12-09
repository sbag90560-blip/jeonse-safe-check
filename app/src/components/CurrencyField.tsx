import { useId, type ReactNode } from 'react';
import { fmtMan, fmtManShort, parseAmount } from '../lib/format';

interface CurrencyFieldProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  chips?: number[];
  hint?: string;
  placeholder?: string;
  /** 입력칸 아래 한 줄 (금액 출처 등) */
  note?: ReactNode;
}

export function CurrencyField({
  label,
  value,
  onChange,
  chips,
  hint,
  placeholder = '0',
  note,
}: CurrencyFieldProps) {
  const id = useId();
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>

      <div className={`amount-box${value > 0 ? ' is-filled' : ''}`}>
        <input
          id={id}
          className="amount-input"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder={placeholder}
          value={value > 0 ? value.toLocaleString('ko-KR') : ''}
          onChange={(e) => onChange(parseAmount(e.target.value))}
        />
        <span className="amount-unit">만원</span>
      </div>

      <p className={`amount-readback${value > 0 ? ' is-filled' : ''}`}>
        {value > 0 ? fmtMan(value) : hint ?? '금액을 입력해 주세요'}
      </p>

      {note && <div className="amount-note">{note}</div>}

      {chips && chips.length > 0 && (
        <div className="chips" role="group" aria-label={`${label} 빠른 선택`}>
          {chips.map((chip) => (
            <button
              key={chip}
              type="button"
              className={`chip${value === chip ? ' is-active' : ''}`}
              onClick={() => onChange(chip)}
            >
              {fmtManShort(chip)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
