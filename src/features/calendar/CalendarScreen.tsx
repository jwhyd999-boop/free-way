import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Icon } from "../../design/icons";
import {
  Btn,
  Card,
  Chip,
  Empty,
  Glass,
  IconBtn,
  ScreenHead,
  Sheet,
  cn,
} from "../../design/primitives";
import { SwipeRow } from "../../design/swipe";
import { useToast } from "../../app/toast";
import { useEvents, useTasks } from "../../data/live";
import { removeEvent, saveEvent } from "../../data/repo";
import type { CalEvent } from "../../core";
import { ymd } from "../../core";
import {
  WEEK_FULL,
  WEEK_LETTERS,
  agenda as buildAgenda,
  busyDays,
  clock,
  conflictIds,
  dayItems,
  eventTimes,
  findConflicts,
  monthLabel,
  monthMatrix,
  shiftDate,
  weekLabel,
  weekOf,
} from "./selectors";
import "./calendar.css";

export default function CalendarScreen() {
  const events = useEvents();
  const tasks = useTasks();
  const today = useMemo(() => new Date(), []);

  const [cursor, setCursor] = useState(() => ({
    y: today.getFullYear(),
    m: today.getMonth(),
  }));
  const [selected, setSelected] = useState(() => ymd(today));
  const [sheetOpen, setSheetOpen] = useState(false);
  const [view, setView] = useState<"month" | "week" | "agenda">("month");
  const push = useToast((s) => s.push);

  const weeks = useMemo(
    () => monthMatrix(cursor.y, cursor.m, today),
    [cursor, today],
  );
  const busy = useMemo(
    () => busyDays(events ?? [], tasks ?? []),
    [events, tasks],
  );
  const day = useMemo(
    () => dayItems(events ?? [], tasks ?? [], selected),
    [events, tasks, selected],
  );

  const clashes = useMemo(() => conflictIds(events ?? []), [events]);
  const weekDates = useMemo(() => weekOf(selected), [selected]);
  const upcoming = useMemo(
    () => buildAgenda(events ?? [], tasks ?? [], ymd(today)),
    [events, tasks, today],
  );

  const shift = (delta: number) => {
    setCursor((c) => {
      const d = new Date(c.y, c.m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });
  };

  const selectedLabel = `${WEEK_FULL[(new Date(`${selected}T12:00:00`).getDay() + 1) % 7]} ${Number(selected.slice(8, 10))}`;

  return (
    <div className="fw-cal">
      <ScreenHead
        kicker="FREE WAY"
        title="التقويم"
        trail={
          <IconBtn label="موعد جديد" onClick={() => setSheetOpen(true)}>
            <Icon.plusSolid size={18} />
          </IconBtn>
        }
      />

      <div className="fw-chips" role="group" aria-label="طريقة العرض">
        {(
          [
            ["month", "شهر"],
            ["week", "أسبوع"],
            ["agenda", "أجندة"],
          ] as const
        ).map(([key, label]) => (
          <Chip
            key={key}
            tone={view === key ? "gold" : "plain"}
            onClick={() => setView(key)}
          >
            {label}
          </Chip>
        ))}
      </div>

      {view === "week" && (
        <Glass className="fw-cal__card">
          <div className="fw-cal__top">
            <button
              type="button"
              className="fw-cal__nav"
              onClick={() => setSelected(shiftDate(selected, -7))}
              aria-label="الأسبوع السابق"
            >
              <ChevronRight size={18} />
            </button>
            <span className="fw-cal__month">{weekLabel(selected)}</span>
            <button
              type="button"
              className="fw-cal__nav"
              onClick={() => setSelected(shiftDate(selected, 7))}
              aria-label="الأسبوع الجاي"
            >
              <ChevronLeft size={18} />
            </button>
          </div>
          <div className="fw-cal__wk" aria-hidden="true">
            {WEEK_LETTERS.map((l) => (
              <span key={l}>{l}</span>
            ))}
          </div>
          <div className="fw-cal__row">
            {weekDates.map((date) => (
              <button
                key={date}
                type="button"
                className={cn(
                  "fw-cal__day",
                  date === ymd(today) && "is-today",
                  date === selected && "is-sel",
                )}
                onClick={() => setSelected(date)}
                aria-label={`يوم ${Number(date.slice(8, 10))}`}
                aria-pressed={date === selected}
              >
                <span className="fw-num">{Number(date.slice(8, 10))}</span>
                {busy.has(date) && <span className="fw-cal__dot" />}
              </button>
            ))}
          </div>
        </Glass>
      )}

      {view === "agenda" && (
        <>
          {upcoming.length === 0 ? (
            <Card>
              <Empty
                icon={<Icon.today size={22} />}
                title="مفيش حاجة جاية"
                sub="مفيش مواعيد ولا مهام في الـ٣٠ يوم الجايين."
                action={
                  <Btn kind="primary" onClick={() => setSheetOpen(true)}>
                    ضيف موعد
                  </Btn>
                }
              />
            </Card>
          ) : (
            upcoming.map((d) => (
              <div key={d.date} className="fw-cal__agenda">
                <div className="fw-sec">
                  <span className="fw-sec__t">
                    {d.date === ymd(today)
                      ? "النهاردة"
                      : `${WEEK_FULL[(new Date(`${d.date}T12:00:00`).getDay() + 1) % 7]} ${Number(d.date.slice(8, 10))}`}
                  </span>
                </div>
                <Card className="fw-card fw-cal__list">
                  {d.events.map((e) => (
                    <div className="fw-cal__item" key={e.id}>
                      <span className="fw-cal__h fw-num">
                        {clock(e.startAt)}
                      </span>
                      <span className="fw-cal__bar is-gold" />
                      <span className="fw-cal__tx">
                        <span className="fw-cal__tt">{e.title}</span>
                        <span className="fw-cal__mm">لحد {clock(e.endAt)}</span>
                      </span>
                      {clashes.has(e.id) && (
                        <span className="fw-cal__clash">تعارض</span>
                      )}
                    </div>
                  ))}
                  {d.tasks.map((t) => (
                    <div className="fw-cal__item" key={t.id}>
                      <span className="fw-cal__h fw-num">
                        {t.startAt ? clock(t.startAt) : "—"}
                      </span>
                      <span className="fw-cal__bar" />
                      <span className="fw-cal__tx">
                        <span className="fw-cal__tt">{t.title}</span>
                        <span className="fw-cal__mm">مهمة</span>
                      </span>
                    </div>
                  ))}
                </Card>
              </div>
            ))
          )}
        </>
      )}

      {view === "month" && (
        <Glass className="fw-cal__card">
          <div className="fw-cal__top">
            <button
              type="button"
              className="fw-cal__nav"
              onClick={() => shift(-1)}
              aria-label="الشهر السابق"
            >
              <ChevronRight size={18} />
            </button>
            <span className="fw-cal__month">
              {monthLabel(cursor.y, cursor.m)}
            </span>
            <button
              type="button"
              className="fw-cal__nav"
              onClick={() => shift(1)}
              aria-label="الشهر الجاي"
            >
              <ChevronLeft size={18} />
            </button>
          </div>

          <div className="fw-cal__wk" aria-hidden="true">
            {WEEK_LETTERS.map((l) => (
              <span key={l}>{l}</span>
            ))}
          </div>

          <div className="fw-cal__grid">
            {weeks.map((week, wi) => (
              <div className="fw-cal__row" key={wi}>
                {week.map((cell) => (
                  <button
                    key={cell.date}
                    type="button"
                    className={cn(
                      "fw-cal__day",
                      !cell.inMonth && "is-out",
                      cell.isToday && "is-today",
                      cell.date === selected && "is-sel",
                    )}
                    onClick={() => setSelected(cell.date)}
                    aria-label={`${cell.day} ${monthLabel(cursor.y, cursor.m)}`}
                    aria-pressed={cell.date === selected}
                  >
                    <span className="fw-num">{cell.day}</span>
                    {busy.has(cell.date) && <span className="fw-cal__dot" />}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </Glass>
      )}

      {view !== "agenda" && (
        <div className="fw-sec">
          <span className="fw-sec__t">{selectedLabel}</span>
          <button
            type="button"
            className="fw-sec__l"
            onClick={() => setSelected(ymd(today))}
          >
            النهاردة
          </button>
        </div>
      )}

      {view === "agenda" ? null : day.events.length === 0 &&
        day.tasks.length === 0 ? (
        <Card>
          <Empty
            icon={<Icon.today size={22} />}
            title="اليوم فاضي"
            sub="مفيش مواعيد ولا مهام على اليوم ده."
            action={
              <Btn kind="primary" onClick={() => setSheetOpen(true)}>
                ضيف موعد
              </Btn>
            }
          />
        </Card>
      ) : (
        <Card className="fw-card fw-cal__list">
          {day.events.map((e) => (
            <SwipeRow
              key={e.id}
              label="اسحب أكتر للحذف"
              onDelete={() => {
                const removed: CalEvent = { ...e };
                void removeEvent(e.id).then(() =>
                  push("اتحذف الموعد", {
                    label: "تراجع",
                    run: () => {
                      void saveEvent(removed);
                    },
                  }),
                );
              }}
            >
              <div className="fw-cal__item">
                <span className="fw-cal__h fw-num">{clock(e.startAt)}</span>
                <span className="fw-cal__bar is-gold" />
                <span className="fw-cal__tx">
                  <span className="fw-cal__tt">{e.title}</span>
                  <span className="fw-cal__mm">لحد {clock(e.endAt)}</span>
                </span>
                {clashes.has(e.id) && (
                  <span className="fw-cal__clash">تعارض</span>
                )}
              </div>
            </SwipeRow>
          ))}
          {day.tasks.map((t) => (
            <div className="fw-cal__item" key={t.id}>
              <span className="fw-cal__h fw-num">
                {t.startAt ? clock(t.startAt) : "—"}
              </span>
              <span className="fw-cal__bar" />
              <span className="fw-cal__tx">
                <span className="fw-cal__tt">{t.title}</span>
                <span className="fw-cal__mm">مهمة</span>
              </span>
              {t.status === "done" && (
                <span className="fw-cal__state">خلصت</span>
              )}
            </div>
          ))}
        </Card>
      )}

      <EventSheet
        open={sheetOpen}
        date={selected}
        events={events ?? []}
        onClose={() => setSheetOpen(false)}
        onSave={async (title, from, to) => {
          const times = eventTimes(selected, from, to);
          await saveEvent({ title, ...times });
          setSheetOpen(false);
        }}
      />
    </div>
  );
}

function EventSheet({
  open,
  date,
  events,
  onClose,
  onSave,
}: {
  open: boolean;
  date: string;
  events: CalEvent[];
  onClose: () => void;
  onSave: (title: string, from: string, to: string) => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [from, setFrom] = useState("10:00");
  const [to, setTo] = useState("11:00");
  const [saving, setSaving] = useState(false);

  const clash = useMemo(() => {
    if (!from || !to || to <= from) return [];
    return findConflicts(events, eventTimes(date, from, to));
  }, [events, date, from, to]);

  const save = async () => {
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      await onSave(title.trim(), from, to);
      setTitle("");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="موعد جديد">
      <p className="fw-meta" style={{ marginBottom: "var(--fw-s3)" }}>
        {date}
      </p>
      <input
        className="fw-input"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="اسم الموعد"
        aria-label="اسم الموعد"
        autoFocus
      />
      <div className="fw-cal__times">
        <label>
          <span className="fw-editor__k">من</span>
          <input
            type="time"
            className="fw-input fw-input--sm"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            aria-label="من"
          />
        </label>
        <label>
          <span className="fw-editor__k">إلى</span>
          <input
            type="time"
            className="fw-input fw-input--sm"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            aria-label="إلى"
          />
        </label>
      </div>
      {clash.length > 0 && (
        <p className="fw-cal__warn" role="status">
          بيتعارض مع:{" "}
          {clash.map((c) => `${c.title} (${clock(c.startAt)})`).join("، ")}.
          تقدر تحفظه برضه.
        </p>
      )}
      <div className="fw-inline" style={{ marginTop: "var(--fw-s4)" }}>
        <Btn
          kind="primary"
          onClick={() => void save()}
          disabled={!title.trim() || saving}
        >
          حفظ الموعد
        </Btn>
        <Btn kind="plain" onClick={onClose}>
          إلغاء
        </Btn>
      </div>
    </Sheet>
  );
}
