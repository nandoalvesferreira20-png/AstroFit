import { useEffect, useMemo, useState } from "react";

import WeekCalendar from "./alimentacao/components/WeekCalendar";

import {
  getSettings,
  getWaterRecords,
  saveSettings,
  saveWaterRecords,
} from "../services/storage";

function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function Agua() {
  const [waterRecords, setWaterRecords] = useState([]);
  const [waterGoal, setWaterGoal] = useState(2500);
  const [waterGoalInput, setWaterGoalInput] = useState("2500");
  const [selectedDate, setSelectedDate] = useState(
    getLocalDateKey(),
  );

  useEffect(() => {
    setWaterRecords(getWaterRecords());

    const settings = getSettings();
    const savedWaterGoal =
      Number(settings.waterGoal) || 2500;

    setWaterGoal(savedWaterGoal);
    setWaterGoalInput(String(savedWaterGoal));
  }, []);

  const selectedDateRecords = useMemo(() => {
    return waterRecords
      .filter((record) => record.date === selectedDate)
      .sort(
        (firstRecord, secondRecord) =>
          new Date(secondRecord.createdAt) -
          new Date(firstRecord.createdAt),
      );
  }, [waterRecords, selectedDate]);

  const totalWater = useMemo(() => {
    return selectedDateRecords.reduce(
      (total, record) =>
        total + Number(record.amount),
      0,
    );
  }, [selectedDateRecords]);

  const remainingWater = Math.max(
    waterGoal - totalWater,
    0,
  );

  const progressValue = Math.min(
    totalWater,
    waterGoal,
  );

  const progressPercentage =
    waterGoal > 0
      ? Math.min(
          Math.round((totalWater / waterGoal) * 100),
          100,
        )
      : 0;

  function changeWeek(numberOfDays) {
    const date = new Date(`${selectedDate}T12:00:00`);

    date.setDate(date.getDate() + numberOfDays);

    setSelectedDate(getLocalDateKey(date));
  }

  function goToPreviousWeek() {
    changeWeek(-7);
  }

  function goToNextWeek() {
    changeWeek(7);
  }

  function handleAddWater(amount) {
    const newRecord = {
      id: `${Date.now()}-${Math.random()}`,
      amount: Number(amount),
      date: selectedDate,
      createdAt: new Date().toISOString(),
    };

    const updatedRecords = [
      ...waterRecords,
      newRecord,
    ];

    if (!saveWaterRecords(updatedRecords)) {
      alert("Não foi possível registrar a água.");
      return;
    }

    setWaterRecords(updatedRecords);
  }

  function handleDeleteRecord(id) {
    const shouldDelete = window.confirm(
      "Remover este registro de água?",
    );

    if (!shouldDelete) {
      return;
    }

    const updatedRecords = waterRecords.filter(
      (record) => record.id !== id,
    );

    if (!saveWaterRecords(updatedRecords)) {
      alert("Não foi possível remover o registro.");
      return;
    }

    setWaterRecords(updatedRecords);
  }

  function handleSaveWaterGoal(event) {
    event.preventDefault();

    const newWaterGoal = Number(waterGoalInput);

    if (!newWaterGoal || newWaterGoal <= 0) {
      alert("Informe uma meta de água válida.");
      return;
    }

    const currentSettings = getSettings();

    const updatedSettings = {
      ...currentSettings,
      waterGoal: newWaterGoal,
    };

    if (!saveSettings(updatedSettings)) {
      alert("Não foi possível salvar a meta.");
      return;
    }

    setWaterGoal(newWaterGoal);
    setWaterGoalInput(String(newWaterGoal));

    alert("Meta de água atualizada!");
  }

  return (
    <div className="page">
      <header className="section-header">
        <div>
          <p>Hidratação diária</p>
          <h1>Água</h1>
        </div>
      </header>

      <div className="water-view">
        <WeekCalendar
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
          onPreviousWeek={goToPreviousWeek}
          onNextWeek={goToNextWeek}
        />

        <form
          className="water-goal-form"
          onSubmit={handleSaveWaterGoal}
        >
          <div className="water-goal-info">
            <label htmlFor="waterGoal">
              Meta diária de água
            </label>

            <span>
              Meta atual:{" "}
              {waterGoal.toLocaleString("pt-BR")} ml
            </span>
          </div>

          <div className="water-goal-actions">
            <input
              id="waterGoal"
              type="number"
              min="1"
              step="1"
              inputMode="numeric"
              value={waterGoalInput}
              onChange={(event) =>
                setWaterGoalInput(event.target.value)
              }
            />

            <button
              type="submit"
              className="primary-button"
            >
              Salvar
            </button>
          </div>
        </form>

        <section className="water-summary-card">
          <div className="water-summary-header">
            <div>
              <span>💧 Consumo de água</span>

              <strong>
                {totalWater.toLocaleString("pt-BR")}
                {" / "}
                {waterGoal.toLocaleString("pt-BR")} ml
              </strong>
            </div>

            <small>{progressPercentage}%</small>
          </div>

          <progress
            value={progressValue}
            max={waterGoal}
          />

          {totalWater >= waterGoal ? (
            <p className="water-success-message">
              🎉 Meta de água atingida!
            </p>
          ) : (
            <p className="water-remaining-message">
              Faltam{" "}
              <strong>
                {remainingWater.toLocaleString("pt-BR")} ml
              </strong>{" "}
              para atingir sua meta.
            </p>
          )}
        </section>

        <section className="water-quick-add">
          <div className="section-title">
            <div>
              <span>🥤</span>
              <h2>Registrar água</h2>
            </div>
          </div>

          <div className="water-buttons-grid">
            <button
              type="button"
              onClick={() => handleAddWater(250)}
            >
              +250 ml
            </button>

            <button
              type="button"
              onClick={() => handleAddWater(500)}
            >
              +500 ml
            </button>

            <button
              type="button"
              onClick={() => handleAddWater(750)}
            >
              +750 ml
            </button>

            <button
              type="button"
              onClick={() => handleAddWater(1000)}
            >
              +1.000 ml
            </button>
          </div>
        </section>

        <section className="water-history">
          <div className="section-title">
            <div>
              <span>📋</span>
              <h2>Registros do dia</h2>
            </div>

            <small>
              {selectedDateRecords.length} registros
            </small>
          </div>

          {selectedDateRecords.length === 0 ? (
            <div className="empty-state">
              <span>💧</span>
              <h3>Nenhum registro neste dia</h3>
              <p>
                Use os botões acima para registrar seu
                consumo de água.
              </p>
            </div>
          ) : (
            <div className="water-record-list">
              {selectedDateRecords.map((record) => (
                <article
                  className="water-record-card"
                  key={record.id}
                >
                  <div>
                    <span>💧</span>

                    <div>
                      <strong>
                        {Number(
                          record.amount,
                        ).toLocaleString("pt-BR")}{" "}
                        ml
                      </strong>

                      <small>
                        {new Date(
                          record.createdAt,
                        ).toLocaleTimeString("pt-BR", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </small>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      handleDeleteRecord(record.id)
                    }
                    aria-label="Excluir registro"
                  >
                    Excluir
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default Agua;