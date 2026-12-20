import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface DropdownOption {
  value: string;
  label: string;
  sublabel?: string;
  badge?: string;
  badgeClassName?: string;
}

interface CustomDropdownProps {
  value: string;
  options: DropdownOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  icon?: React.ReactNode;
  ariaLabel?: string;
  className?: string;
  menuWidthClass?: string;
}

export const CustomDropdown: React.FC<CustomDropdownProps> = ({
  value,
  options,
  onChange,
  placeholder,
  icon,
  ariaLabel,
  className = '',
  menuWidthClass = 'min-w-[240px]',
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedOption =
    options.find((opt) => opt.value === value) ||
    (placeholder ? undefined : options[0]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className={`relative ${className ? className : 'inline-block'}`}
    >
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full inline-flex items-center justify-between gap-2.5 px-3.5 py-2 text-xs font-semibold bg-white dark:bg-slate-800 border rounded-xl text-[#141414] dark:text-slate-100 transition-all duration-150 cursor-pointer shadow-[0_2px_0_0_rgba(15,23,42,0.05)] ${
          isOpen
            ? 'border-[#0284C7] ring-2 ring-[#0284C7]/15'
            : 'border-neutral-200/90 dark:border-slate-700 hover:border-neutral-300 dark:hover:border-slate-600'
        }`}
      >
        <span className="inline-flex items-center gap-2 min-w-0 truncate">
          {icon && <span className="shrink-0">{icon}</span>}
          <span
            className={`truncate ${
              !selectedOption && placeholder
                ? 'text-neutral-400 dark:text-slate-400 font-medium'
                : ''
            }`}
          >
            {selectedOption?.label || placeholder || ''}
          </span>
          {selectedOption?.badge && (
            <span
              className={`shrink-0 px-2 py-0.5 rounded-md text-[10px] font-extrabold border ${
                selectedOption.badgeClassName ||
                'bg-sky-50 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 border-sky-200 dark:border-sky-800'
              }`}
            >
              {selectedOption.badge}
            </span>
          )}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-neutral-500 dark:text-slate-400 shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-[#0284C7]' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          className={`absolute left-0 mt-2 z-50 ${menuWidthClass} max-h-72 overflow-y-auto bg-white dark:bg-[#111827] border border-neutral-200/90 dark:border-slate-700 rounded-2xl p-1.5 shadow-[0_12px_32px_-4px_rgba(15,23,42,0.16),0_4px_0_0_rgba(15,23,42,0.04)]`}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(opt.value);
                  setIsOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-left text-xs transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-sky-50 dark:bg-sky-950/70 text-[#0284C7] dark:text-sky-300 font-bold'
                    : 'text-neutral-700 dark:text-slate-200 font-medium hover:bg-neutral-100/80 dark:hover:bg-slate-800 hover:text-[#141414] dark:hover:text-white'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="truncate">{opt.label}</span>
                    {opt.badge && (
                      <span
                        className={`shrink-0 px-1.5 py-0.5 rounded-md text-[9.5px] font-extrabold border ${
                          opt.badgeClassName ||
                          'bg-sky-50 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 border-sky-200 dark:border-sky-800'
                        }`}
                      >
                        {opt.badge}
                      </span>
                    )}
                  </div>
                  {opt.sublabel && (
                    <div className="text-[10px] text-neutral-400 dark:text-slate-500 font-normal truncate mt-0.5">
                      {opt.sublabel}
                    </div>
                  )}
                </div>
                {isSelected && (
                  <Check className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400 shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
