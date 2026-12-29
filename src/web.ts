import { readReplay, ticksPerSecond } from "./replay.ts";

const picker = document.querySelector<HTMLLabelElement>("#picker")!;
const file = document.querySelector<HTMLInputElement>("#file")!;
const filename = document.querySelector<HTMLElement>("#filename")!;
const minutes = document.querySelector<HTMLInputElement>("#minutes")!;
const status = document.querySelector<HTMLElement>("#status")!;
const preview = document.querySelector<HTMLElement>("#preview")!;
const rows = document.querySelector<HTMLTableSectionElement>("#rows")!;
const all = document.querySelector<HTMLInputElement>("#all")!;
const save = document.querySelector<HTMLButtonElement>("#save")!;
const before = document.querySelector<HTMLElement>("#before")!;
const after = document.querySelector<HTMLElement>("#after")!;

function clock(ticks: number) {
  const seconds = Math.floor(ticks / ticksPerSecond);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((n) => String(n).padStart(2, "0")).join(":");
}

let current: File | undefined;

async function load(input: File) {
  current = input;
  filename.textContent = input.name;
  preview.hidden = true;
  minutes.oninput = null;
  status.textContent = "ファイルを解析しています…";
  let replay;
  try {
    const text = await input.text();
    if (current !== input) return;
    replay = readReplay(text);
  } catch {
    if (current === input) status.textContent = "有効な .replay ファイルを選択してください。";
    return;
  }

  const { gaps, total, adjustedTime, save: serialize } = replay;
  before.textContent = clock(total);
  const excluded = new Set<number>();
  const selected = new Set<number>();

  function render() {
    preview.hidden = true;
    if (!minutes.validity.valid) {
      status.textContent = "1以上の整数を入力してください。";
      return;
    }
    const threshold = minutes.valueAsNumber * 60 * ticksPerSecond;
    const candidates = gaps.filter((gap) => gap.duration >= threshold);
    status.textContent = candidates.length ? "" : "指定時間以上の無操作区間は見つかりませんでした。";
    if (!candidates.length) return;

    function update() {
      selected.clear();
      for (const gap of candidates) {
        if (!excluded.has(gap.offset)) selected.add(gap.offset);
      }
      all.checked = selected.size === candidates.length;
      all.indeterminate = selected.size > 0 && !all.checked;
      save.disabled = selected.size === 0;
      after.textContent = clock(adjustedTime(selected));
    }

    rows.replaceChildren();
    for (const gap of candidates) {
      const row = rows.insertRow();
      const label = document.createElement("label");
      const box = document.createElement("input");
      box.type = "checkbox";
      box.className = "form-check-input me-1";
      box.checked = !excluded.has(gap.offset);
      box.setAttribute("aria-label", `${clock(gap.start)} からの無操作時間を削除`);
      box.onchange = () => {
        if (box.checked) excluded.delete(gap.offset);
        else excluded.add(gap.offset);
        update();
      };
      label.append(box, "削除");
      label.className = "text-start";
      row.insertCell().append(label);
      row.insertCell().textContent = clock(gap.start);
      row.insertCell().textContent = clock(gap.duration);
    }
    all.onchange = () => {
      for (const gap of candidates) {
        if (all.checked) excluded.delete(gap.offset);
        else excluded.add(gap.offset);
      }
      render();
    };
    update();
    preview.hidden = false;
  }

  minutes.oninput = render;
  render();
  save.onclick = () => {
    const link = document.createElement("a");
    link.download = input.name.replace(/\.(replay|json)$/i, "") + "-trimmed.replay";
    link.href = URL.createObjectURL(new Blob([serialize(selected)], { type: "application/json" }));
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
}

file.onchange = () => {
  const input = file.files?.[0];
  if (input) void load(input);
  file.value = "";
};
picker.ondragover = (event) => {
  event.preventDefault();
  picker.classList.add("drag");
};
picker.ondragleave = () => picker.classList.remove("drag");
picker.ondrop = (event) => {
  event.preventDefault();
  picker.classList.remove("drag");
  const input = event.dataTransfer?.files[0];
  if (input) void load(input);
};
