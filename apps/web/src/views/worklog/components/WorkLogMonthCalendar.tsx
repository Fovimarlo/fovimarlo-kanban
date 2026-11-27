import type { Locale } from "date-fns";
import { t } from "@lingui/core/macro";
import { format, isSameMonth, isToday } from "date-fns";
import { HiOutlinePlus } from "react-icons/hi2";
import { twMerge } from "tailwind-merge";

import { formatDuration, toBulletItems, toDateKey } from "../utils";

const MAX_PREVIEW_ITEMS = 3;

export interface CalendarEntry {
  publicId: string;
  date: string;
  content: string;
  durationMinutes: number | null;
  authorName: string;
}

export function WorkLogMonthCalendar({
  days,
  month,
  selectedDate,
  entries,
  showAuthors,
  dateLocale,
  onSelectDay,
}: {
  days: Date[];
  month: Date;
  selectedDate: string;
  entries: CalendarEntry[];
  /** Prefix items with the author's name (admins viewing everyone) */
  showAuthors: boolean;
  dateLocale: Locale;
  onSelectDay: (dateKey: string) => void;
}) {
  const byDate = new Map<string, CalendarEntry[]>();
  for (const entry of entries) {
    byDate.set(entry.date, [...(byDate.get(entry.date) ?? []), entry]);
  }

  return (
    <div className="overflow-hidden rounded-lg border border-light-300 dark:border-dark-300">
      <div className="grid grid-cols-7 border-b border-light-300 bg-light-100 dark:border-dark-300 dark:bg-dark-100">
        {days.slice(0, 7).map((day) => (
          <div
            key={day.toISOString()}
            className="px-2 py-2 text-center text-xs font-semibold uppercase tracking-wide text-light-900 dark:text-dark-900"
          >
            {format(day, "EEE", { locale: dateLocale })}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((day, index) => {
          const key = toDateKey(day);
          const dayEntries = byDate.get(key) ?? [];
          const items = dayEntries.flatMap((entry) =>
            toBulletItems(entry.content).map((text, i) => ({
              text,
              author: entry.authorName,
              id: `${entry.publicId}-${i}`,
            })),
          );
          const totalMinutes = dayEntries.reduce(
            (sum, entry) => sum + (entry.durationMinutes ?? 0),
            0,
          );
          const inMonth = isSameMonth(day, month);
          const today = isToday(day);
          const hiddenCount = items.length - MAX_PREVIEW_ITEMS;

          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelectDay(key)}
              aria-label={t`Open plan for ${format(day, "d MMMM yyyy", { locale: dateLocale })}`}
              className={twMerge(
                "group flex min-h-[7.5rem] flex-col gap-1 border-light-300 p-2 text-left transition-colors hover:bg-light-100 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-light-700 dark:border-dark-300 dark:hover:bg-dark-100",
                index % 7 !== 6 && "border-r",
                index < days.length - 7 && "border-b",
                !inMonth && "bg-light-50/60 dark:bg-dark-50/40",
                key === selectedDate && "bg-light-100 dark:bg-dark-100",
              )}
            >
              <div className="flex items-center justify-between">
                <span
                  className={twMerge(
                    "flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold",
                    inMonth
                      ? "text-light-1000 dark:text-dark-1000"
                      : "text-light-700 dark:text-dark-700",
                    today &&
                      "bg-light-1000 text-light-50 dark:bg-dark-1000 dark:text-dark-50",
                  )}
                >
                  {format(day, "d")}
                </span>
                {totalMinutes > 0 ? (
                  <span className="text-[10px] text-light-800 dark:text-dark-800">
                    {formatDuration(totalMinutes)}
                  </span>
                ) : (
                  <HiOutlinePlus className="h-3.5 w-3.5 text-light-700 opacity-0 group-hover:opacity-100 dark:text-dark-700" />
                )}
              </div>
              {items.length > 0 && (
                <ul className="flex min-w-0 flex-col gap-0.5">
                  {items.slice(0, MAX_PREVIEW_ITEMS).map((item) => (
                    <li
                      key={item.id}
                      className="flex min-w-0 items-start gap-1 text-[11px] leading-4 text-light-1000 dark:text-dark-1000"
                    >
                      <span className="mt-[5px] h-1 w-1 flex-shrink-0 rounded-full bg-light-800 dark:bg-dark-800" />
                      <span className="truncate">
                        {showAuthors && (
                          <span className="font-semibold">
                            {item.author.split(" ")[0]}:{" "}
                          </span>
                        )}
                        {item.text}
                      </span>
                    </li>
                  ))}
                  {hiddenCount > 0 && (
                    <li className="pl-2 text-[10px] text-light-800 dark:text-dark-800">
                      {t`+${hiddenCount} more`}
                    </li>
                  )}
                </ul>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
