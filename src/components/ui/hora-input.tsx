"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { HORA_FIN, HORA_INICIO } from "@/components/planificacion/plan-ui";
import { cn } from "@/lib/utils";

/** Horarios de la jornada (mismo rango que el calendario de Planificación), cada media hora. */
const HORARIOS = Array.from({ length: (HORA_FIN - HORA_INICIO) * 2 }, (_, i) => {
  const min = HORA_INICIO * 60 + i * 30;
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
});

function formatTyping(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

/** "9" → "09:00", "930" → "09:30", "1015" → "10:15". null si no es una hora válida. */
function textoAHora(text: string): string | null {
  const digits = text.replace(/\D/g, "");
  if (digits.length === 0) return null;
  let h: number;
  let m: number;
  if (digits.length <= 2) {
    h = Number(digits);
    m = 0;
  } else if (digits.length === 3) {
    h = Number(digits.slice(0, 1));
    m = Number(digits.slice(1));
  } else {
    h = Number(digits.slice(0, 2));
    m = Number(digits.slice(2, 4));
  }
  if (h > 23 || m > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

type HoraInputProps = {
  /** "HH:MM" o "" (sin hora). */
  value: string;
  onChange: (hora: string) => void;
  className?: string;
  disabled?: boolean;
  id?: string;
  placeholder?: string;
  "aria-label"?: string;
};

/** Hora con la misma pinta que FechaInput: se escribe (930 → 09:30) o se elige de la lista. */
export function HoraInput({
  value,
  onChange,
  className,
  disabled,
  id,
  placeholder = "--:--",
  "aria-label": ariaLabel,
}: HoraInputProps) {
  const [text, setText] = useState(value);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setText(value);
  }, [value]);

  const elegir = (hora: string) => {
    setText(hora);
    if (hora !== value) onChange(hora);
    setOpen(false);
  };

  return (
    <div className="relative min-w-0">
      <Input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label={ariaLabel}
        placeholder={placeholder}
        disabled={disabled}
        value={text}
        onChange={(e) => {
          const t = formatTyping(e.target.value);
          setText(t);
          if (t.replace(/\D/g, "").length === 4) {
            const h = textoAHora(t);
            if (h && h !== value) onChange(h);
          }
        }}
        onBlur={() => {
          if (!text.trim()) {
            setText("");
            if (value) onChange("");
            return;
          }
          const h = textoAHora(text);
          if (h) {
            setText(h);
            if (h !== value) onChange(h);
          } else {
            setText(value);
          }
        }}
        className={cn("pr-9 tabular-nums", className)}
      />
      <Popover modal open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            disabled={disabled}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-sm p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-50"
            aria-label="Elegir hora"
          >
            <Clock className="h-4 w-4" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-64 p-2" align="end">
          <div className="grid max-h-60 grid-cols-4 gap-1 overflow-y-auto">
            {HORARIOS.map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => elegir(h)}
                className={cn(
                  "rounded-md py-1.5 text-xs tabular-nums transition-colors",
                  h === value
                    ? "bg-primary font-semibold text-primary-foreground"
                    : "text-foreground hover:bg-muted",
                )}
              >
                {h}
              </button>
            ))}
          </div>
          {value ? (
            <button
              type="button"
              onClick={() => elegir("")}
              className="mt-1.5 w-full rounded-md py-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              Sin hora
            </button>
          ) : null}
        </PopoverContent>
      </Popover>
    </div>
  );
}
