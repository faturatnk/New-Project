import React, { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { useScrollLock } from '../hooks/useScrollLock';

interface PinLockOverlayProps {
  isLocked: boolean;
  expectedPin: string;
  title?: string;
  subtitle?: string;
  onUnlock: () => void;
  onCancel?: () => void;
  onForgotResetPin?: () => void;
}

const KEYPAD_DIGITS: { digit: string; letters: string }[] = [
  { digit: '1', letters: '' },
  { digit: '2', letters: 'ABC' },
  { digit: '3', letters: 'DEF' },
  { digit: '4', letters: 'GHI' },
  { digit: '5', letters: 'JKL' },
  { digit: '6', letters: 'MNO' },
  { digit: '7', letters: 'PQRS' },
  { digit: '8', letters: 'TUV' },
  { digit: '9', letters: 'WXYZ' },
];

export const PinLockOverlay: React.FC<PinLockOverlayProps> = ({
  isLocked,
  expectedPin,
  title = 'Masukkan Kode Sandi',
  subtitle = 'Masukkan 6 digit PIN untuk membuka Kalkulator GajiKu',
  onUnlock,
  onCancel,
  onForgotResetPin,
}) => {
  const [entered, setEntered] = useState('');
  const [isShaking, setIsShaking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useScrollLock(isLocked);

  useEffect(() => {
    if (!isLocked) {
      setEntered('');
      setErrorMsg(null);
      setIsShaking(false);
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) {
        setEntered((prev) => {
          if (prev.length >= 6) return prev;
          const next = prev + e.key;
          if (next.length === 6) {
            if (next === expectedPin) {
              setErrorMsg(null);
              window.setTimeout(() => onUnlock(), 90);
            } else {
              setErrorMsg('Kode sandi salah, coba lagi');
              setIsShaking(true);
              window.setTimeout(() => {
                setEntered('');
                setIsShaking(false);
              }, 360);
            }
          }
          return next;
        });
      } else if (e.key === 'Backspace') {
        setErrorMsg(null);
        setEntered((prev) => prev.slice(0, -1));
      } else if (e.key === 'Escape' && onCancel) {
        onCancel();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLocked, expectedPin, onUnlock, onCancel]);

  if (!isLocked) return null;

  const handleDigitClick = (digit: string) => {
    if (entered.length >= 6 || isShaking) return;
    setErrorMsg(null);
    const next = entered + digit;
    setEntered(next);
    if (next.length === 6) {
      if (next === expectedPin) {
        window.setTimeout(() => onUnlock(), 90);
      } else {
        setErrorMsg('Kode sandi salah, coba lagi');
        setIsShaking(true);
        window.setTimeout(() => {
          setEntered('');
          setIsShaking(false);
        }, 360);
      }
    }
  };

  const handleBackspace = () => {
    if (isShaking) return;
    setErrorMsg(null);
    setEntered((prev) => prev.slice(0, -1));
  };

  return (
    <div
      className="fixed inset-0 z-50 h-[100dvh] w-full flex flex-col justify-between items-center px-6 py-8 sm:py-12 bg-gradient-to-b from-sky-800 via-sky-950 to-slate-950 text-white select-none overflow-y-auto overscroll-none no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pin-lock-title"
    >
      {/* Top Lock & 6-Dot Passcode Indicator */}
      <div className="w-full max-w-xs flex flex-col items-center text-center pt-4 sm:pt-8 space-y-3">
        <div className="w-10 h-10 rounded-full bg-white/10 border border-white/15 backdrop-blur-md flex items-center justify-center">
          <Lock className="w-4.5 h-4.5 text-sky-100" />
        </div>

        <div className="space-y-1">
          <h2
            id="pin-lock-title"
            className="font-display text-lg sm:text-xl font-semibold tracking-tight text-white"
          >
            {title}
          </h2>
          <p
            className={`text-xs ${
              errorMsg ? 'text-rose-300 font-medium' : 'text-sky-200/80'
            }`}
          >
            {errorMsg || subtitle}
          </p>
        </div>

        {/* 6-Dot Passcode Indicator */}
        <div
          className={`flex items-center justify-center gap-4 pt-3 pb-1 ${
            isShaking ? 'animate-pin-shake' : ''
          }`}
          aria-label={`${entered.length} dari 6 digit terisi`}
        >
          {[0, 1, 2, 3, 4, 5].map((idx) => {
            const filled = idx < entered.length;
            return (
              <span
                key={idx}
                className={`w-3.5 h-3.5 rounded-full border transition-all duration-150 ${
                  errorMsg
                    ? 'bg-rose-400 border-rose-300'
                    : filled
                    ? 'bg-white border-white scale-105'
                    : 'bg-transparent border-white/75'
                }`}
              />
            );
          })}
        </div>
      </div>

      {/* Center Classic Apple Circular Frosted Keypad */}
      <div className="w-full max-w-[290px] sm:max-w-[310px] my-auto py-4">
        <div className="grid grid-cols-3 gap-x-5 gap-y-4 sm:gap-x-6 sm:gap-y-4.5 place-items-center">
          {KEYPAD_DIGITS.map((item) => (
            <button
              key={item.digit}
              type="button"
              onClick={() => handleDigitClick(item.digit)}
              className="w-17 h-17 sm:w-[74px] sm:h-[74px] rounded-full bg-white/15 hover:bg-white/25 active:bg-white/40 backdrop-blur-md border border-white/15 flex flex-col items-center justify-center transition-all duration-100 focus:outline-none focus:ring-2 focus:ring-white/40"
            >
              <span className="text-[27px] sm:text-[29px] font-normal leading-none text-white">
                {item.digit}
              </span>
              {item.letters ? (
                <span className="text-[9px] font-semibold tracking-[0.2em] text-white/75 mt-1 leading-none">
                  {item.letters}
                </span>
              ) : (
                <span className="h-[10px] mt-1" aria-hidden="true" />
              )}
            </button>
          ))}

          {/* Bottom Row: Spacer / 0 / Spacer */}
          <div aria-hidden="true" />
          <button
            type="button"
            onClick={() => handleDigitClick('0')}
            className="w-17 h-17 sm:w-[74px] sm:h-[74px] rounded-full bg-white/15 hover:bg-white/25 active:bg-white/40 backdrop-blur-md border border-white/15 flex flex-col items-center justify-center transition-all duration-100 focus:outline-none focus:ring-2 focus:ring-white/40"
          >
            <span className="text-[27px] sm:text-[29px] font-normal leading-none text-white">
              0
            </span>
          </button>
          <div aria-hidden="true" />
        </div>
      </div>

      {/* Bottom Apple-Style Utility Row */}
      <div className="w-full max-w-[290px] sm:max-w-[310px] pb-2 sm:pb-4 flex items-center justify-between text-sm font-medium">
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-2 text-sky-100 hover:text-white active:opacity-70 transition-opacity"
          >
            Batal
          </button>
        ) : onForgotResetPin ? (
          <button
            type="button"
            onClick={onForgotResetPin}
            className="px-3 py-2 text-sky-200/90 hover:text-white active:opacity-70 transition-opacity"
          >
            Lupa PIN?
          </button>
        ) : (
          <span />
        )}

        {entered.length > 0 ? (
          <button
            type="button"
            onClick={handleBackspace}
            className="px-3 py-2 text-sky-100 hover:text-white active:opacity-70 transition-opacity"
          >
            Hapus
          </button>
        ) : onCancel && onForgotResetPin ? (
          <button
            type="button"
            onClick={onForgotResetPin}
            className="px-3 py-2 text-sky-200/90 hover:text-white active:opacity-70 transition-opacity"
          >
            Lupa PIN?
          </button>
        ) : (
          <span className="px-3 py-2 text-white/30">Hapus</span>
        )}
      </div>
    </div>
  );
};
