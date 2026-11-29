/**
 * Minimal Self-Contained QR Code Generator (Byte mode, ECC Level L, Versions 1-6)
 * Works 100% offline with zero external dependencies.
 */
(function (global) {
    const VERSIONS = [
        null,
        { size: 21, totalCodewords: 26, ecCodewords: 7, dataCap: 17, align: [] },
        { size: 25, totalCodewords: 44, ecCodewords: 10, dataCap: 32, align: [6, 18] },
        { size: 29, totalCodewords: 70, ecCodewords: 15, dataCap: 53, align: [6, 22] },
        { size: 33, totalCodewords: 100, ecCodewords: 20, dataCap: 78, align: [6, 26] },
        { size: 37, totalCodewords: 134, ecCodewords: 26, dataCap: 106, align: [6, 30] },
        { size: 41, totalCodewords: 172, ecCodewords: 36, dataCap: 134, align: [6, 34] }
    ];

    const EXP = new Uint8Array(512);
    const LOG = new Uint8Array(256);
    for (let i = 0, v = 1; i < 255; i++) {
        EXP[i] = v;
        EXP[i + 255] = v;
        LOG[v] = i;
        v = (v << 1) ^ (v & 128 ? 0x11d : 0);
    }

    function gfMul(a, b) {
        return a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]];
    }

    function rsGenerator(degree) {
        let poly = [1];
        for (let i = 0; i < degree; i++) {
            const next = new Array(poly.length + 1).fill(0);
            const root = EXP[i];
            for (let j = 0; j < poly.length; j++) {
                next[j] ^= poly[j];
                next[j + 1] ^= gfMul(poly[j], root);
            }
            poly = next;
        }
        return poly;
    }

    function rsEncode(data, ecCount) {
        const gen = rsGenerator(ecCount);
        const res = new Uint8Array(data.length + ecCount);
        res.set(data);
        for (let i = 0; i < data.length; i++) {
            const factor = res[i];
            if (factor !== 0) {
                for (let j = 0; j < gen.length; j++) {
                    res[i + j] ^= gfMul(gen[j], factor);
                }
            }
        }
        return res.slice(data.length);
    }

    function encodeData(text) {
        const bytes = new TextEncoder().encode(text);
        let ver = 1;
        while (ver < VERSIONS.length && bytes.length > VERSIONS[ver].dataCap) ver++;
        if (ver >= VERSIONS.length) throw new Error('Texto demasiado largo para QR (máx 134 bytes).');

        const spec = VERSIONS[ver];
        const dataCodewords = spec.totalCodewords - spec.ecCodewords;
        const bits = [];

        const pushBits = (val, len) => {
            for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
        };

        pushBits(0b0100, 4); // Byte mode
        pushBits(bytes.length, 8);
        for (const b of bytes) pushBits(b, 8);

        const maxBits = dataCodewords * 8;
        pushBits(0, Math.min(4, maxBits - bits.length));
        while (bits.length % 8 !== 0) bits.push(0);

        const data = [];
        for (let i = 0; i < bits.length; i += 8) {
            let byte = 0;
            for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
            data.push(byte);
        }

        const pads = [0xec, 0x11];
        for (let i = 0; data.length < dataCodewords; i++) {
            data.push(pads[i % 2]);
        }

        const ec = rsEncode(data, spec.ecCodewords);
        return { ver, spec, codewords: [...data, ...ec] };
    }

    function buildMatrix(text) {
        const { spec, codewords } = encodeData(text);
        const n = spec.size;
        const mat = Array.from({ length: n }, () => new Int8Array(n).fill(-1));
        const reserved = Array.from({ length: n }, () => new Uint8Array(n));

        const setModule = (r, c, val, res = true) => {
            if (r < 0 || r >= n || c < 0 || c >= n) return;
            mat[r][c] = val ? 1 : 0;
            if (res) reserved[r][c] = 1;
        };

        const placeFinder = (r0, c0) => {
            for (let dr = -1; dr <= 7; dr++) {
                for (let dc = -1; dc <= 7; dc++) {
                    const r = r0 + dr, c = c0 + dc;
                    if (r < 0 || r >= n || c < 0 || c >= n) continue;
                    const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
                    const dark = inBox && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
                    setModule(r, c, dark ? 1 : 0, true);
                }
            }
        };

        placeFinder(0, 0);
        placeFinder(0, n - 7);
        placeFinder(n - 7, 0);

        for (let i = 8; i < n - 8; i++) {
            setModule(6, i, i % 2 === 0 ? 1 : 0, true);
            setModule(i, 6, i % 2 === 0 ? 1 : 0, true);
        }

        if (spec.align.length >= 2) {
            const c = spec.align[1];
            for (let dr = -2; dr <= 2; dr++) {
                for (let dc = -2; dc <= 2; dc++) {
                    const dark = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
                    setModule(c + dr, c + dc, dark ? 1 : 0, true);
                }
            }
        }

        // Reserve format info + dark module
        for (let i = 0; i < 9; i++) {
            if (i !== 6) {
                reserved[8][i] = 1;
                reserved[i][8] = 1;
            }
        }
        for (let i = 0; i < 8; i++) {
            reserved[8][n - 1 - i] = 1;
            reserved[n - 1 - i][8] = 1;
        }
        setModule(n - 8, 8, 1, true);

        // Place data bits with mask 0 ((r + c) % 2 === 0)
        const allBits = [];
        for (const cw of codewords) {
            for (let b = 7; b >= 0; b--) allBits.push((cw >> b) & 1);
        }

        let bitIdx = 0;
        let up = true;
        for (let col = n - 1; col > 0; col -= 2) {
            if (col === 6) col--;
            for (let i = 0; i < n; i++) {
                const r = up ? n - 1 - i : i;
                for (let dc = 0; dc < 2; dc++) {
                    const c = col - dc;
                    if (!reserved[r][c]) {
                        const rawBit = bitIdx < allBits.length ? allBits[bitIdx++] : 0;
                        const masked = (r + c) % 2 === 0 ? rawBit ^ 1 : rawBit;
                        mat[r][c] = masked;
                    }
                }
            }
            up = !up;
        }

        // Format info for ECC L (01) + Mask 0 (000) -> 01000 -> BCH + mask 101010000010010 = 111011111000100
        const formatBits = 0b111011111000100;
        for (let i = 0; i < 15; i++) {
            const bit = (formatBits >> (14 - i)) & 1;
            if (i < 6) setModule(8, i, bit, true);
            else if (i < 8) setModule(8, i + 1, bit, true);
            else setModule(8, n - 15 + i, bit, true);

            if (i < 8) setModule(n - 1 - i, 8, bit, true);
            else if (i < 9) setModule(7, 8, bit, true);
            else setModule(14 - i, 8, bit, true);
        }

        return mat;
    }

    global.KSMQR = { buildMatrix };
})(typeof window !== 'undefined' ? window : globalThis);

