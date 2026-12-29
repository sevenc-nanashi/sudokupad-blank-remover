const keyStrBase64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/\\";

const fcc = String.fromCharCode;

const reverseBase64 = new Map([...keyStrBase64].map((char, index) => [char, index]));

type CompactDictionaryEntry = {
  size: number;
  create: boolean;
};

export function compressToSudokuPadBase64(input: string | null): string {
  if (input === null) return "";
  const res = compressLzString(input, 6, (index) => keyStrBase64.charAt(index));
  switch (res.length % 4) {
    case 0:
      return res;
    case 1:
      return `${res}===`;
    case 2:
      return `${res}==`;
    case 3:
      return `${res}=`;
    default:
      throw new Error("Unreachable base64 padding state");
  }
}

export function decompressFromSudokuPadBase64(input: string | null): string | null {
  if (input === null) return "";
  if (input === "") return null;
  const normalized = input.replace(/=+$/, "");
  return decompressLzString(normalized.length, 32, (index) => {
    const value = reverseBase64.get(normalized.charAt(index));
    if (value === undefined) throw new Error(`Invalid SudokuPad base64 character: ${normalized.charAt(index)}`);
    return value;
  });
}

export function compact64(input: string): string {
  return Buffer.from(data16to8Bit(compact(input)), "binary").toString("base64");
}

export function expand64(input: string): string {
  return expand(data8to16Bit(Buffer.from(input, "base64").toString("binary")));
}

function data16to8Bit(str: string): string {
  let res = "";
  for (let i = 0; i < str.length; i += 1) {
    const c = str.charCodeAt(i);
    res += fcc((c >> 8) & 0xff);
    res += fcc(c & 0xff);
  }
  return res;
}

function data8to16Bit(str: string): string {
  let res = "";
  for (let i = 0; i < str.length; i += 1) {
    let c = (str.charCodeAt(i) & 0xff) << 8;
    i += 1;
    if (i < str.length) c += str.charCodeAt(i) & 0xff;
    res += fcc(c);
  }
  return res;
}

function compact(data: string | null | undefined): string {
  if (data === null || data === undefined || data === "") return "";
  const dic: Record<string, CompactDictionaryEntry> = {};
  let w = "";
  let str = "";
  let val = 0;
  let pos = 0;
  let enlargeIn = 2;
  let dictSize = 3;
  let numBits = 2;

  const dec = (numBitsArg: number, v: number, noShift = false): void => {
    let value = v;
    for (let i = 0; i < numBitsArg; i += 1) {
      val = (val << 1) | (value & (noShift ? 0xffffffffff : 1));
      if (pos === 15) {
        pos = 0;
        str += fcc(val);
        val = 0;
      } else {
        pos += 1;
      }
      if (noShift) value = 0;
      else value >>= 1;
    }
  };

  for (let i = 0; i < data.length; i += 1) {
    const c = data.charAt(i);
    if (dic[c] === undefined) dic[c] = { size: dictSize++, create: true };
    const wc = w + c;
    if (dic[wc] !== undefined) {
      w = wc;
      continue;
    }
    if (dic[w].create) {
      if (w.charCodeAt(0) < 256) {
        dec(numBits, 0);
        dec(8, w.charCodeAt(0));
      } else {
        dec(numBits, 1, true);
        dec(16, w.charCodeAt(0));
      }
      enlargeIn -= 1;
      if (enlargeIn === 0) {
        enlargeIn = 2 ** numBits;
        numBits += 1;
      }
      dic[w].create = false;
    } else {
      dec(numBits, dic[w].size);
    }
    enlargeIn -= 1;
    if (enlargeIn === 0) {
      enlargeIn = 2 ** numBits;
      numBits += 1;
    }
    dic[wc] = { size: dictSize++, create: false };
    w = c;
  }

  if (w !== "") {
    if (dic[w].create) {
      if (w.charCodeAt(0) < 256) {
        dec(numBits, 0);
        dec(8, w.charCodeAt(0));
      } else {
        dec(numBits, 1, true);
        dec(16, w.charCodeAt(0));
      }
      enlargeIn -= 1;
      if (enlargeIn === 0) {
        enlargeIn = 2 ** numBits;
        numBits += 1;
      }
      dic[w].create = false;
    } else {
      dec(numBits, dic[w].size);
    }
    enlargeIn -= 1;
    if (enlargeIn === 0) numBits += 1;
  }

  dec(numBits, 2);
  while (true) {
    val <<= 1;
    if (pos === 15) {
      str += fcc(val);
      break;
    }
    pos += 1;
  }
  return str;
}

function expand(cp: string | null | undefined): string {
  if (cp === null || cp === "" || cp === undefined) return "";
  const dic: Array<string | number> = [0, 1, 2];
  const s = [256, 65536];
  let val = cp.charCodeAt(0);
  let pos = 32768;
  let index = 1;
  let enlargeIn = 4;
  let dicSize = 4;
  let numBits = 3;
  let result = "";
  let w = "";

  const dec = (maxP: number): number => {
    let p = 1;
    let b = 0;
    while (p !== maxP) {
      b |= (val & pos ? 1 : 0) * p;
      p <<= 1;
      pos >>= 1;
      if (pos === 0) {
        pos = 32768;
        val = cp.charCodeAt(index++);
      }
    }
    return b;
  };

  let bits = dec(4);
  if (bits === 2) return "";
  if (bits < 2) bits = dec(s[bits]);
  let c = fcc(bits);
  dic[3] = c;
  w = c;
  result = c;

  while (true) {
    if (index > cp.length) return "";
    bits = dec(2 ** numBits);
    if (bits === 2) return result;
    c = bits;
    if (bits < 2) {
      bits = dec(s[bits]);
      dic[dicSize++] = fcc(bits);
      c = dicSize - 1;
      enlargeIn -= 1;
    }
    if (enlargeIn === 0) {
      enlargeIn = 2 ** numBits;
      numBits += 1;
    }
    let entry: string;
    if (dic[c]) entry = String(dic[c]);
    else if (c === dicSize) entry = w + w.charAt(0);
    else return "";
    result += entry;
    dic[dicSize++] = w + entry.charAt(0);
    enlargeIn -= 1;
    w = entry;
    if (enlargeIn === 0) {
      enlargeIn = 2 ** numBits;
      numBits += 1;
    }
  }
}

function compressLzString(uncompressed: string | null | undefined, bitsPerChar: number, getCharFromInt: (index: number) => string): string {
  if (uncompressed == null) return "";
  const dictionary: Record<string, number> = {};
  const dictionaryToCreate: Record<string, boolean> = {};
  let c = "";
  let wc = "";
  let w = "";
  let enlargeIn = 2;
  let dictSize = 3;
  let numBits = 2;
  const data: string[] = [];
  let dataVal = 0;
  let dataPosition = 0;

  const writeBit = (bit: number): void => {
    dataVal = (dataVal << 1) | bit;
    if (dataPosition === bitsPerChar - 1) {
      dataPosition = 0;
      data.push(getCharFromInt(dataVal));
      dataVal = 0;
    } else {
      dataPosition += 1;
    }
  };

  const writeValue = (numBitsArg: number, valueArg: number): void => {
    let value = valueArg;
    for (let i = 0; i < numBitsArg; i += 1) {
      writeBit(value & 1);
      value >>= 1;
    }
  };

  for (let ii = 0; ii < uncompressed.length; ii += 1) {
    c = uncompressed.charAt(ii);
    if (!Object.prototype.hasOwnProperty.call(dictionary, c)) {
      dictionary[c] = dictSize++;
      dictionaryToCreate[c] = true;
    }
    wc = w + c;
    if (Object.prototype.hasOwnProperty.call(dictionary, wc)) {
      w = wc;
      continue;
    }
    writeDictionaryEntry(w, dictionaryToCreate, () => writeValue(numBits, 0), () => writeValue(numBits, 1), writeValue);
    enlargeIn -= 1;
    if (enlargeIn === 0) {
      enlargeIn = 2 ** numBits;
      numBits += 1;
    }
    dictionary[wc] = dictSize++;
    w = c;
  }

  if (w !== "") {
    writeDictionaryEntry(w, dictionaryToCreate, () => writeValue(numBits, 0), () => writeValue(numBits, 1), writeValue);
    enlargeIn -= 1;
    if (enlargeIn === 0) numBits += 1;
  }
  writeValue(numBits, 2);
  while (true) {
    dataVal <<= 1;
    if (dataPosition === bitsPerChar - 1) {
      data.push(getCharFromInt(dataVal));
      break;
    }
    dataPosition += 1;
  }
  return data.join("");

  function writeDictionaryEntry(
    value: string,
    createMap: Record<string, boolean>,
    writeAsciiMarker: () => void,
    writeUnicodeMarker: () => void,
    write: (numBitsArg: number, valueArg: number) => void,
  ): void {
    if (Object.prototype.hasOwnProperty.call(createMap, value)) {
      if (value.charCodeAt(0) < 256) {
        writeAsciiMarker();
        write(8, value.charCodeAt(0));
      } else {
        writeUnicodeMarker();
        write(16, value.charCodeAt(0));
      }
      enlargeIn -= 1;
      if (enlargeIn === 0) {
        enlargeIn = 2 ** numBits;
        numBits += 1;
      }
      delete createMap[value];
    } else {
      write(numBits, dictionary[value]);
    }
  }
}

function decompressLzString(length: number, resetValue: number, getNextValue: (index: number) => number): string | null {
  const dictionary: Array<string | number> = [0, 1, 2];
  let enlargeIn = 4;
  let dictSize = 4;
  let numBits = 3;
  let entry = "";
  const result: string[] = [];
  const data = { val: getNextValue(0), position: resetValue, index: 1 };

  const readBits = (maxpower: number): number => {
    let bits = 0;
    let power = 1;
    while (power !== maxpower) {
      const resb = data.val & data.position;
      data.position >>= 1;
      if (data.position === 0) {
        data.position = resetValue;
        data.val = getNextValue(data.index++);
      }
      bits |= (resb > 0 ? 1 : 0) * power;
      power <<= 1;
    }
    return bits;
  };

  let next = readBits(4);
  let c: string | number;
  if (next === 0) c = fcc(readBits(256));
  else if (next === 1) c = fcc(readBits(65536));
  else if (next === 2) return "";
  else throw new Error("Invalid LZString stream");

  dictionary[3] = c;
  let w = c;
  result.push(c);

  while (true) {
    if (data.index > length) return "";
    c = readBits(2 ** numBits);
    if (c === 0) {
      dictionary[dictSize++] = fcc(readBits(256));
      c = dictSize - 1;
      enlargeIn -= 1;
    } else if (c === 1) {
      dictionary[dictSize++] = fcc(readBits(65536));
      c = dictSize - 1;
      enlargeIn -= 1;
    } else if (c === 2) {
      return result.join("");
    }
    if (enlargeIn === 0) {
      enlargeIn = 2 ** numBits;
      numBits += 1;
    }
    if (dictionary[c]) entry = String(dictionary[c]);
    else if (c === dictSize) entry = w + w.charAt(0);
    else return null;
    result.push(entry);
    dictionary[dictSize++] = w + entry.charAt(0);
    enlargeIn -= 1;
    w = entry;
    if (enlargeIn === 0) {
      enlargeIn = 2 ** numBits;
      numBits += 1;
    }
  }
}
