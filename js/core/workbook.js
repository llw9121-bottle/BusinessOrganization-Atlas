// Small, offline XLSX writer for short scenario reports. Use the browser's
// gzip encoder for each ZIP member's raw deflate stream and CRC32.
const encoder = new TextEncoder();
const xml = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

async function zip(files) {
    const data = [], directory = [];
    let offset = 0, size = 0;
    for (const [path, source] of Object.entries(files)) {
        const name = encoder.encode(path);
        const stream = new Blob([source]).stream().pipeThrough(new CompressionStream('gzip'));
        const gzip = new Uint8Array(await new Response(stream).arrayBuffer());
        const body = gzip.subarray(10, -8);
        const header = new Uint8Array(30);
        const h = new DataView(header.buffer);
        h.setUint32(0, 0x04034b50, true);
        h.setUint16(4, 20, true);
        h.setUint16(8, 8, true);
        h.setUint16(12, 33, true);
        header.set(gzip.subarray(-8, -4), 14);
        h.setUint32(18, body.length, true);
        header.set(gzip.subarray(-4), 22);
        h.setUint16(26, name.length, true);
        const entry = new Uint8Array(46);
        entry.set([0x50, 0x4b, 1, 2, 20]);
        entry.set(header.subarray(4), 6);
        new DataView(entry.buffer).setUint32(42, offset, true);
        data.push(header, name, body);
        directory.push(entry, name);
        size += entry.length + name.length;
        offset += header.length + name.length + body.length;
    }
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, directory.length / 2, true);
    end.setUint16(10, directory.length / 2, true);
    end.setUint32(12, size, true);
    end.setUint32(16, offset, true);
    return new Blob([...data, ...directory, end], { type: `${type}.sheet` });
}

const styles = `<styleSheet xmlns="${main}">
<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00####"/></numFmts>
<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/></font><font><color rgb="FF1F5C8A"/><sz val="11"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F5C8A"/></patternFill></fill></fills>
<borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="6">${[[0,0,0],[1,2,0],[2,0,0],[0,0,4],[0,0,3],[0,0,164]].map(([font,fill,num]) =>
    `<xf xfId="0" fontId="${font}" fillId="${fill}" borderId="0" numFmtId="${num}" applyAlignment="1" applyFont="1" applyFill="1" applyNumberFormat="1"><alignment vertical="center" wrapText="1"/></xf>`).join('')}</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

function worksheet({ widths, rows }) {
    const cols = widths.map((w, i) => `<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('');
    const body = rows.map((row, i) => {
        const cells = row.map((value, j) => {
            const ref = String.fromCharCode(65 + j) + (i+1);
            if (typeof value === 'number') return `<c r="${ref}" s="2"><v>${value}</v></c>`;
            if (typeof value === 'object') {
                const style = value.format === 'count' ? 4 : value.format === 'unit' ? 5 : 3;
                return `<c r="${ref}" s="${style}"><f>${xml(value.formula)}</f>${value.value == null ? '' : `<v>${value.value}</v>`}</c>`;
            }
            return `<c r="${ref}" s="${i ? 0 : 1}" t="inlineStr"><is><t>${xml(value)}</t></is></c>`;
        });
        const lines = Math.max(...row.map((v,j) => typeof v === 'string' ? Math.ceil([...v].reduce((n,c) => n + (c.charCodeAt(0) > 255 ? 2 : 1), 0) / (widths[j] * .78)) : 1));
        return `<row r="${i+1}" ht="${lines * 17 + 9}" customHeight="1">${cells.join('')}</row>`;
    }).join('');
    return `<worksheet xmlns="${main}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${body}</sheetData></worksheet>`;
}

export function workbook(sheets) {
    const relationships = entries => `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${entries.map(([kind, path], i) => `<Relationship Id="rId${i+1}" Type="${rel}/${kind}" Target="${path}"/>`).join('')}</Relationships>`;
    const paths = sheets.map((_, i) => `worksheets/sheet${i+1}.xml`);
    return zip({
        '[Content_Types].xml': `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/>${paths.map(path => `<Override PartName="/xl/${path}" ContentType="${type}.worksheet+xml"/>`).join('')}</Types>`,
        '_rels/.rels': relationships([['officeDocument', 'xl/workbook.xml']]),
        'xl/workbook.xml': `<workbook xmlns="${main}" xmlns:r="${rel}"><sheets>${sheets.map((s,i) => `<sheet name="${xml(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets><calcPr fullCalcOnLoad="1"/></workbook>`,
        'xl/_rels/workbook.xml.rels': relationships([...paths.map(path => ['worksheet', path]), ['styles', 'styles.xml']]),
        'xl/styles.xml': styles,
        ...Object.fromEntries(sheets.map((sheet,i) => [`xl/${paths[i]}`, worksheet(sheet)]))
    });
}
