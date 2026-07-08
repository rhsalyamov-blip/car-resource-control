const STORAGE_KEY = "car-resource-control:v1";

const state = {
  records: [],
  editingId: null,
  currentResult: null,
};

const form = document.querySelector("#entryForm");
const fields = {
  brand: document.querySelector("#brand"),
  model: document.querySelector("#model"),
  plate: document.querySelector("#plate"),
  date: document.querySelector("#date"),
  startMileage: document.querySelector("#startMileage"),
  currentMileage: document.querySelector("#currentMileage"),
  fuelLiters: document.querySelector("#fuelLiters"),
  avgSpeed: document.querySelector("#avgSpeed"),
  fuelPrice: document.querySelector("#fuelPrice"),
};

const els = {
  message: document.querySelector("#message"),
  modePill: document.querySelector("#modePill"),
  historyBody: document.querySelector("#historyBody"),
  emptyState: document.querySelector("#emptyState"),
  searchInput: document.querySelector("#searchInput"),
  importFile: document.querySelector("#importFile"),
  mileageResult: document.querySelector("#mileageResult"),
  engineHoursResult: document.querySelector("#engineHoursResult"),
  consumptionResult: document.querySelector("#consumptionResult"),
  spentFuelResult: document.querySelector("#spentFuelResult"),
  fuelCostResult: document.querySelector("#fuelCostResult"),
};

function formatNumber(value, digits = 2) {
  return new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: digits,
    minimumFractionDigits: value % 1 === 0 ? 0 : Math.min(1, digits),
  }).format(value);
}

function money(value) {
  return new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "KZT",
    maximumFractionDigits: 0,
  }).format(value);
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function setMessage(text, type = "error") {
  els.message.textContent = text;
  els.message.classList.toggle("success", type === "success");
}

function parseForm() {
  const data = {
    brand: fields.brand.value.trim(),
    model: fields.model.value.trim(),
    plate: fields.plate.value.trim().toUpperCase(),
    date: fields.date.value,
    startMileage: Number(fields.startMileage.value),
    currentMileage: Number(fields.currentMileage.value),
    fuelLiters: Number(fields.fuelLiters.value),
    avgSpeed: Number(fields.avgSpeed.value),
    fuelPrice: Number(fields.fuelPrice.value),
  };

  const requiredText = ["brand", "model", "plate", "date"];
  if (requiredText.some((key) => !data[key])) {
    throw new Error("Заполните все обязательные поля.");
  }

  const numericKeys = ["startMileage", "currentMileage", "fuelLiters", "avgSpeed", "fuelPrice"];
  if (numericKeys.some((key) => Number.isNaN(data[key]) || data[key] < 0)) {
    throw new Error("Проверьте числовые значения.");
  }

  if (data.currentMileage <= data.startMileage) {
    throw new Error("Текущий пробег должен быть больше начального.");
  }

  if (data.avgSpeed <= 0) {
    throw new Error("Средняя скорость должна быть больше нуля.");
  }

  return data;
}

function calculate(data) {
  const mileage = data.currentMileage - data.startMileage;
  const engineHours = mileage / data.avgSpeed;
  const consumption = mileage > 0 ? (data.fuelLiters / mileage) * 100 : 0;
  const fuelCost = data.fuelLiters * data.fuelPrice;

  return {
    mileage,
    engineHours,
    consumption,
    spentFuel: data.fuelLiters,
    fuelCost,
  };
}

function renderResults(result = null) {
  const values = result || { mileage: 0, engineHours: 0, consumption: 0, spentFuel: 0, fuelCost: 0 };
  els.mileageResult.textContent = `${formatNumber(values.mileage)} км`;
  els.engineHoursResult.textContent = `${formatNumber(values.engineHours)} ч`;
  els.consumptionResult.textContent = `${formatNumber(values.consumption)} л/100 км`;
  els.spentFuelResult.textContent = `${formatNumber(values.spentFuel)} л`;
  els.fuelCostResult.textContent = money(values.fuelCost);
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ records: state.records }));
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    state.records = Array.isArray(saved.records) ? saved.records : [];
  } catch {
    state.records = [];
  }
}

function recordToRow(record) {
  const tr = document.createElement("tr");
  tr.innerHTML = `
    <td>${record.date}</td>
    <td><strong>${record.brand} ${record.model}</strong><br><span>${record.plate}</span></td>
    <td>${formatNumber(record.result.mileage)} км</td>
    <td>${formatNumber(record.result.engineHours)} ч</td>
    <td>${formatNumber(record.result.spentFuel)} л</td>
    <td>${formatNumber(record.result.consumption)} л/100 км</td>
    <td>${money(record.result.fuelCost)}</td>
    <td>
      <div class="row-actions">
        <button class="ghost" data-action="edit" data-id="${record.id}" type="button">Изменить</button>
        <button class="danger" data-action="delete" data-id="${record.id}" type="button">Удалить</button>
      </div>
    </td>
  `;
  return tr;
}

function renderHistory() {
  const query = els.searchInput.value.trim().toLowerCase();
  const filtered = state.records
    .filter((record) => {
      const haystack = `${record.brand} ${record.model} ${record.plate}`.toLowerCase();
      return haystack.includes(query);
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  els.historyBody.replaceChildren(...filtered.map(recordToRow));
  els.emptyState.classList.toggle("visible", filtered.length === 0);
}

function resetForm(options = {}) {
  const previousResult = state.currentResult;
  form.reset();
  fields.date.value = today();
  state.editingId = null;
  state.currentResult = options.keepResult ? previousResult : null;
  els.modePill.textContent = "Создание";
  renderResults(state.currentResult);
  setMessage("");
}

function fillForm(record) {
  Object.entries(fields).forEach(([key, input]) => {
    input.value = record[key] ?? "";
  });
  state.editingId = record.id;
  state.currentResult = record.result;
  els.modePill.textContent = "Редактирование";
  renderResults(record.result);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function upsertRecord(data, result) {
  const record = {
    ...data,
    result,
    id: state.editingId || crypto.randomUUID(),
    updatedAt: new Date().toISOString(),
  };

  const index = state.records.findIndex((item) => item.id === record.id);
  if (index >= 0) {
    state.records[index] = record;
  } else {
    state.records.push(record);
  }
  saveState();
  renderHistory();
  resetForm({ keepResult: true });
  setMessage("Запись сохранена.", "success");
}

function runCalculation() {
  try {
    const data = parseForm();
    state.currentResult = calculate(data);
    renderResults(state.currentResult);
    setMessage("Расчет выполнен.", "success");
    return { data, result: state.currentResult };
  } catch (error) {
    setMessage(error.message);
    return null;
  }
}

function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function exportJson() {
  downloadFile(
    `car-resource-${today()}.json`,
    JSON.stringify({ records: state.records }, null, 2),
    "application/json"
  );
}

function validateImported(payload) {
  if (!payload || !Array.isArray(payload.records)) {
    throw new Error("В JSON должен быть массив records.");
  }
  payload.records.forEach((record) => {
    const hasCore = record.id && record.brand && record.model && record.plate && record.date && record.result;
    if (!hasCore) throw new Error("Структура записей не соответствует приложению.");
  });
  return payload.records;
}

function importJson(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      state.records = validateImported(JSON.parse(reader.result));
      saveState();
      renderHistory();
      resetForm();
      setMessage("JSON импортирован.", "success");
    } catch (error) {
      setMessage(error.message);
    }
  };
  reader.readAsText(file);
}

function exportExcel() {
  if (!window.XLSX) {
    setMessage("Библиотека Excel еще не загрузилась. Повторите через несколько секунд.");
    return;
  }
  const rows = state.records.map((record) => ({
    Дата: record.date,
    Автомобиль: `${record.brand} ${record.model}`,
    Госномер: record.plate,
    Пробег: record.result.mileage,
    Моточасы: record.result.engineHours,
    Топливо: record.result.spentFuel,
    Расход: record.result.consumption,
    Стоимость: record.result.fuelCost,
  }));
  const sheet = XLSX.utils.json_to_sheet(rows);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "История");
  XLSX.writeFile(book, `car-resource-${today()}.xlsx`);
}

function exportPdf() {
  const jsPdf = window.jspdf?.jsPDF;
  if (!jsPdf) {
    setMessage("Библиотека PDF еще не загрузилась. Повторите через несколько секунд.");
    return;
  }

  const doc = new jsPdf();
  doc.setFont("helvetica", "bold");
  doc.text("Car Resource Control", 14, 16);
  doc.setFont("helvetica", "normal");
  let y = 28;
  state.records.slice(0, 40).forEach((record, index) => {
    const line = `${index + 1}. ${record.date} | ${record.brand} ${record.model} ${record.plate} | ${formatNumber(record.result.mileage)} km | ${formatNumber(record.result.fuelCost)} KZT`;
    doc.text(line, 14, y);
    y += 8;
    if (y > 280) {
      doc.addPage();
      y = 18;
    }
  });
  doc.save(`car-resource-${today()}.pdf`);
}

document.querySelector("#calculateBtn").addEventListener("click", runCalculation);
document.querySelector("#clearFormBtn").addEventListener("click", resetForm);
document.querySelector("#exportJsonBtn").addEventListener("click", exportJson);
document.querySelector("#importJsonBtn").addEventListener("click", () => els.importFile.click());
document.querySelector("#exportExcelBtn").addEventListener("click", exportExcel);
document.querySelector("#exportPdfBtn").addEventListener("click", exportPdf);
document.querySelector("#clearHistoryBtn").addEventListener("click", () => {
  if (state.records.length && confirm("Удалить всю историю?")) {
    state.records = [];
    saveState();
    renderHistory();
    resetForm();
    setMessage("История очищена.", "success");
  }
});

els.importFile.addEventListener("change", (event) => {
  const [file] = event.target.files;
  if (file) importJson(file);
  event.target.value = "";
});

els.searchInput.addEventListener("input", renderHistory);

els.historyBody.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const record = state.records.find((item) => item.id === button.dataset.id);
  if (!record) return;

  if (button.dataset.action === "edit") {
    fillForm(record);
  }

  if (button.dataset.action === "delete" && confirm("Удалить запись?")) {
    state.records = state.records.filter((item) => item.id !== record.id);
    saveState();
    renderHistory();
    setMessage("Запись удалена.", "success");
  }
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const calculation = runCalculation();
  if (calculation) upsertRecord(calculation.data, calculation.result);
});

loadState();
fields.date.value = today();
renderResults();
renderHistory();
