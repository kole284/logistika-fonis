"use client";

import { useEffect, useState, useTransition, type ReactNode } from "react";
import { Loader2Icon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import type { ActionResult } from "@/actions/result";
import { fonisField, fonisPill } from "@/components/fonis-styles";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { RangeInput } from "@/lib/vreme";

export const fieldLabel = "mb-1.5 block text-xs tracking-widest text-muted-foreground uppercase";
export const iconButton = "rounded-full p-2 text-muted-foreground hover:bg-white/10 hover:text-white";

/** Dialog frame; the form inside mounts fresh each time it opens. */
export function FormDialog({
  open,
  onOpenChange,
  wide,
  children,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn("max-h-[92dvh] overflow-y-auto", wide ? "sm:max-w-2xl" : "sm:max-w-md")}>{open && children}</DialogContent>
    </Dialog>
  );
}

/** Runs a server action, shows its error inline or a toast on success. */
export function useSubmit(onDone: () => void) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  function run(action: () => Promise<ActionResult>, success: string) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(success);
      onDone();
    });
  }
  return { error, isPending, run };
}

/** Error line, delete (optional) and save. */
export function FormFooter({
  error,
  isPending,
  onDelete,
  saveLabel = "Sačuvaj",
}: {
  error: string | null;
  isPending: boolean;
  onDelete?: () => void;
  saveLabel?: string;
}) {
  return (
    <>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex items-center justify-between gap-3 pt-2">
        {onDelete ? (
          <button
            type="button"
            onClick={onDelete}
            disabled={isPending}
            className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2Icon className="size-4" />
            Obriši
          </button>
        ) : (
          <span />
        )}
        <button type="submit" disabled={isPending} className={cn(fonisPill, "px-6 py-2")}>
          {isPending && <Loader2Icon className="size-4 animate-spin" />}
          {saveLabel}
        </button>
      </div>
    </>
  );
}

/** Day, from and to. An end earlier than the start means the next day. */
export function RangeFields({
  id,
  value,
  onChange,
  endRequired,
}: {
  id: string;
  value: RangeInput;
  onChange: (v: RangeInput) => void;
  endRequired?: boolean;
}) {
  return (
    <div className="grid grid-cols-3 gap-3">
      <div>
        <label htmlFor={`${id}-datum`} className={fieldLabel}>Dan</label>
        <input id={`${id}-datum`} type="date" required value={value.datum} onChange={(e) => onChange({ ...value, datum: e.target.value })} className={fonisField} />
      </div>
      <div>
        <label htmlFor={`${id}-od`} className={fieldLabel}>Od</label>
        <input id={`${id}-od`} type="time" required value={value.od} onChange={(e) => onChange({ ...value, od: e.target.value })} className={fonisField} />
      </div>
      <div>
        <label htmlFor={`${id}-do`} className={fieldLabel}>Do</label>
        <input id={`${id}-do`} type="time" required={endRequired} value={value.do} onChange={(e) => onChange({ ...value, do: e.target.value })} className={fonisField} />
      </div>
      {value.od && value.do && value.do < value.od && (
        <p className="col-span-3 -mt-1 text-xs text-muted-foreground">Završava se sledećeg dana u {value.do}.</p>
      )}
    </div>
  );
}

/** The current time, set only after mount so server and client render the same. */
export function useNow(everyMs = 60_000): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, everyMs);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [everyMs]);
  return now;
}

/** Toggle chips for picking people or shifts. */
export function ChipPicker<T extends { id: string; label: string; hint?: string }>({
  label,
  items,
  selected,
  onChange,
  empty,
}: {
  label: string;
  items: T[];
  selected: string[];
  onChange: (ids: string[]) => void;
  empty: string;
}) {
  return (
    <fieldset>
      <legend className={fieldLabel}>{label}</legend>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {items.map((x) => {
            const on = selected.includes(x.id);
            return (
              <button
                key={x.id}
                type="button"
                aria-pressed={on}
                onClick={() => onChange(on ? selected.filter((s) => s !== x.id) : [...selected, x.id])}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-sm transition-colors",
                  on ? "border-fonis-accent bg-fonis-accent/15 text-white" : "border-white/15 text-muted-foreground hover:text-white",
                )}
              >
                {x.label}
                {x.hint && <span className="ml-1.5 text-xs opacity-70">{x.hint}</span>}
              </button>
            );
          })}
        </div>
      )}
    </fieldset>
  );
}
