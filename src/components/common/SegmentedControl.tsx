import React from 'react';

export interface SegmentedOption {
  label: string;
  value: string;
  title?: string;
}

interface SegmentedControlProps {
  options: SegmentedOption[];
  value?: string;
  onChange: (value: string) => void;
  style?: React.CSSProperties;
  className?: string;
  disabled?: boolean;
}

export const SegmentedControl: React.FC<SegmentedControlProps> = ({
  options,
  value,
  onChange,
  style,
  className,
  disabled = false,
}) => {
  return (
    <div
      className={`ui-segmented${className ? ` ${className}` : ''}`}
      style={style}
      role="radiogroup"
    >
      {options.map((opt) => {
        const isActive = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={isActive}
            disabled={disabled}
            title={opt.title ?? opt.label}
            className={`ui-segmented-btn${isActive ? ' active' : ''}`}
            onClick={() => {
              if (!disabled && opt.value !== value) {
                onChange(opt.value);
              }
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
};
