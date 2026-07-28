import { useMemo } from "react";

const weekDayNames = [
  "Dom",
  "Seg",
  "Ter",
  "Qua",
  "Qui",
  "Sex",
  "Sáb",
];

function formatDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getStartOfWeek(date) {
  const result = new Date(date);
  const currentDay = result.getDay();

  // Segunda-feira como primeiro dia da semana
  const distanceFromMonday = currentDay === 0 ? -6 : 1 - currentDay;

  result.setDate(result.getDate() + distanceFromMonday);
  result.setHours(0, 0, 0, 0);

  return result;
}

function WeekCalendar({
  selectedDate,
  onSelectDate,
  onPreviousWeek,
  onNextWeek,
}) {
  const weekDays = useMemo(() => {
    const selected = new Date(`${selectedDate}T12:00:00`);
    const startOfWeek = getStartOfWeek(selected);

    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(startOfWeek);
      date.setDate(startOfWeek.getDate() + index);

      return {
        dateKey: formatDateKey(date),
        weekDay: weekDayNames[date.getDay()],
        day: date.getDate(),
      };
    });
  }, [selectedDate]);

  return (
    <section className="week-calendar">
      <div className="week-calendar-header">
        <button
          type="button"
          aria-label="Semana anterior"
          onClick={onPreviousWeek}
        >
          ‹
        </button>

        <strong>Diário semanal</strong>

        <button
          type="button"
          aria-label="Próxima semana"
          onClick={onNextWeek}
        >
          ›
        </button>
      </div>

      <div className="week-days">
        {weekDays.map((item) => (
          <button
            type="button"
            key={item.dateKey}
            className={
              selectedDate === item.dateKey
                ? "week-day active"
                : "week-day"
            }
            onClick={() => onSelectDate(item.dateKey)}
          >
            <span>{item.weekDay}</span>
            <strong>{item.day}</strong>
          </button>
        ))}
      </div>
    </section>
  );
}

export default WeekCalendar;