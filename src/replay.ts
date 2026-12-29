import * as v from "valibot";
import { compressToSudokuPadBase64, decompressFromSudokuPadBase64 } from "./lz.ts";

const ReplayFile = v.looseObject({
  format: v.literal("replay_v1.0"),
  puzzle: v.pipe(v.string(), v.nonEmpty()),
  replay: v.looseObject({
    type: v.literal("clzw"),
    version: v.string(),
    data: v.pipe(v.string(), v.nonEmpty()),
  }),
});

export const ticksPerSecond = 20;

export function readReplay(text: string) {
  const file = v.parse(ReplayFile, JSON.parse(text));
  const stream = decompressFromSudokuPadBase64(file.replay.data);
  if (stream === null) throw new Error("Invalid replay stream");

  const actions = /([A-Z])([^_]*)_(\d+)/y;
  const intervals: { start: number; duration: number; offset: number; end: number; pause: number }[] = [];
  let total = 0;
  while (actions.lastIndex < stream.length) {
    const match = actions.exec(stream);
    if (!match) throw new Error("Invalid replay action");
    const [, type, arg, time] = match;
    // SudokuPad subtracts the pause duration on unpause (O), in 50 ms ticks.
    const pause = type === "O" ? Number(arg) : 0;
    const duration = Number(time) - pause;
    if (!Number.isSafeInteger(total + duration) || !Number.isSafeInteger(pause) || pause < 0) {
      throw new Error("Invalid replay time");
    }
    if (duration !== 0) {
      intervals.push({ start: total, duration, offset: actions.lastIndex - time.length, end: actions.lastIndex, pause });
    }
    total = Math.max(0, total + duration);
  }

  const gaps = intervals.filter((gap) => gap.duration > 0);
  const adjustedTime = (selected: Set<number>) => intervals.reduce(
    (time, gap) => selected.has(gap.offset) ? time : Math.max(0, time + gap.duration), 0,
  );

  const save = (selected: Set<number>) => {
    let result = "";
    let cursor = 0;
    for (const gap of gaps) {
      if (!selected.has(gap.offset)) continue;
      result += stream.slice(cursor, gap.offset) + gap.pause;
      cursor = gap.end;
    }
    const data = compressToSudokuPadBase64(result + stream.slice(cursor));
    return JSON.stringify({ ...file, replay: { ...file.replay, data } });
  };

  return { gaps, total, adjustedTime, save };
}
