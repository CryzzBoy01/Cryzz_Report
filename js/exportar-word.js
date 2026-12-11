/* =====================================================================
   CRYS_REPORT — exportar-word.js
   Monta um .docx "de verdade" (editável no Word, LibreOffice e Google
   Docs) convertendo o HTML do editor em WordprocessingML.
   O visual segue a folha: títulos em Archivo Black com "// ", listas
   com "▸", tabelas com borda preta grossa e cabeçalho na cor de
   destaque, bloco ">_ destaque" com faixa lateral colorida.
   Tema escuro: a página ganha fundo escuro (para imprimir com fundo,
   ative no Word "Imprimir cores e imagens de fundo").
   ===================================================================== */
window.ExportarWord = (() => {
  const FONTE_TIT = "Archivo Black";
  const FONTE = "JetBrains Mono";
  const LARG = 9638;                     // largura útil A4 em twips (margens de 2 cm)

  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const hex = (c) => String(c).replace("#", "").toUpperCase();

  let P;   // paleta da exportação atual (definida em gerar)

  /* ---------- trechos de texto (runs) ---------- */
  function run(texto, f = {}) {
    if (texto === "") return "";
    const pr = [];
    if (f.fonte) pr.push(`<w:rFonts w:ascii="${f.fonte}" w:hAnsi="${f.fonte}" w:cs="${f.fonte}"/>`);
    if (f.b) pr.push("<w:b/>");
    if (f.i) pr.push("<w:i/>");
    if (f.caps) pr.push("<w:caps/>");
    pr.push(`<w:color w:val="${f.cor || (f.b ? P.titulo : P.texto)}"/>`);
    if (f.sz) pr.push(`<w:sz w:val="${f.sz}"/><w:szCs w:val="${f.sz}"/>`);
    if (f.u) pr.push('<w:u w:val="single"/>');
    if (f.fundo) pr.push(`<w:shd w:val="clear" w:color="auto" w:fill="${f.fundo}"/>`);
    return `<w:r><w:rPr>${pr.join("")}</w:rPr><w:t xml:space="preserve">${esc(texto)}</w:t></w:r>`;
  }

  // Converte o conteúdo inline (texto, negrito, itálico...) em runs
  function runs(no, f = {}) {
    let xml = "";
    no.childNodes.forEach((n) => {
      if (n.nodeType === 3) { xml += run(n.textContent.replace(/\s+/g, " "), f); return; }
      if (n.nodeType !== 1) return;
      const tag = n.tagName;
      if (tag === "BR") { xml += "<w:r><w:br/></w:r>"; return; }
      const g = { ...f };
      const st = n.style || {};
      if (tag === "B" || tag === "STRONG" || parseInt(st.fontWeight) >= 600 || st.fontWeight === "bold") g.b = true;
      if (tag === "I" || tag === "EM" || st.fontStyle === "italic") g.i = true;
      if (tag === "U" || (st.textDecoration || "").includes("underline")) g.u = true;
      if (tag === "A") { g.cor = P.acc; g.u = true; }
      if (tag === "CODE") g.fundo = P.card;
      xml += runs(n, g);
    });
    return xml;
  }

  /* ---------- parágrafos ---------- */
  function par(conteudo, pPr = "") {
    return `<w:p><w:pPr>${pPr}</w:pPr>${conteudo}</w:p>`;
  }
  const espaco = (antes, depois) => `<w:spacing w:before="${antes}" w:after="${depois}"/>`;
  const borda = (lado, sz, cor, tipo = "single", sp = 4) => `<w:${lado} w:val="${tipo}" w:sz="${sz}" w:space="${sp}" w:color="${cor}"/>`;

  function titulo2(el) {
    return par(run("// ", { fonte: FONTE_TIT, cor: P.acc, sz: 30 }) + runs(el, { fonte: FONTE_TIT, caps: true, cor: P.titulo, sz: 30 }),
      `<w:pStyle w:val="Heading1"/><w:keepNext/><w:pBdr>${borda("bottom", 12, P.acc, "dashed", 6)}</w:pBdr>${espaco(420, 160)}`);
  }
  function titulo3(el) {
    return par(run("▸ ", { b: true, cor: P.acc, sz: 22 }) + runs(el, { b: true, caps: true, sz: 22 }),
      `<w:pStyle w:val="Heading2"/><w:keepNext/>${espaco(260, 100)}`);
  }

  function lista(el, nivel) {
    let xml = "", n = 0;
    const numerada = el.tagName === "OL";
    [...el.children].forEach((li) => {
      if (li.tagName !== "LI") return;
      n++;
      // Itens com sublista: o texto do item primeiro, depois a sublista
      const clone = li.cloneNode(true);
      clone.querySelectorAll("ul, ol").forEach((s) => s.remove());
      const marca = numerada ? String(n).padStart(2, "0") + "." : "▸";
      const ind = 360 + nivel * 360;
      xml += par(run(marca, { b: true, cor: P.acc }) + "<w:r><w:tab/></w:r>" + runs(clone),
        `<w:tabs><w:tab w:val="left" w:pos="${ind}"/></w:tabs>${espaco(0, 60)}<w:ind w:left="${ind}" w:hanging="${numerada ? 480 : 360}"/>`);
      li.querySelectorAll(":scope > ul, :scope > ol").forEach((s) => { xml += lista(s, nivel + 1); });
    });
    return xml;
  }

  function destaque(el) {
    const pPr = `<w:pBdr>${borda("top", 18, "000000", "single", 6)}${borda("left", 48, P.acc, "single", 8)}${borda("bottom", 18, "000000", "single", 6)}${borda("right", 18, "000000", "single", 8)}</w:pBdr>` +
      `<w:shd w:val="clear" w:color="auto" w:fill="${P.card}"/>${espaco(240, 240)}<w:ind w:left="200" w:right="200"/>`;
    const blocos = [...el.children].filter((c) => /^(P|DIV|H\d)$/.test(c.tagName));
    if (!blocos.length) return par(run("> ", { b: true, cor: P.acc }) + runs(el), pPr);
    return blocos.map((b, i) => par((i === 0 ? run("> ", { b: true, cor: P.acc }) : "") + runs(b), pPr)).join("");
  }

  function tabela(el) {
    const linhas = [...el.rows];
    if (!linhas.length) return "";
    const cols = Math.max(...linhas.map((r) => [...r.cells].reduce((s, c) => s + (c.colSpan || 1), 0)));
    const w = Math.floor(LARG / cols);
    let xml = `<w:tbl><w:tblPr><w:tblW w:w="${w * cols}" w:type="dxa"/>` +
      `<w:tblBorders>${borda("top", 18, "000000", "single", 0)}${borda("left", 18, "000000", "single", 0)}${borda("bottom", 18, "000000", "single", 0)}${borda("right", 18, "000000", "single", 0)}` +
      `${borda("insideH", 4, P.linha, "single", 0)}${borda("insideV", 4, P.linha, "single", 0)}</w:tblBorders>` +
      `<w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tblCellMar>` +
      `<w:tblLook w:val="0000"/></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${w}"/>`.repeat(cols)}</w:tblGrid>`;
    linhas.forEach((tr) => {
      const cab = [...tr.cells].every((c) => c.tagName === "TH");
      xml += `<w:tr>${cab ? "<w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>" : "<w:trPr><w:cantSplit/></w:trPr>"}`;
      [...tr.cells].forEach((td) => {
        const span = td.colSpan || 1;
        const th = td.tagName === "TH";
        const conteudo = th ? runs(td, { fonte: FONTE_TIT, caps: true, cor: "000000", sz: 18 }) : runs(td, { sz: 18 });
        xml += `<w:tc><w:tcPr><w:tcW w:w="${w * span}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ""}` +
          `${th ? `<w:shd w:val="clear" w:color="auto" w:fill="${P.acc}"/>` : `<w:shd w:val="clear" w:color="auto" w:fill="${P.fundo}"/>`}</w:tcPr>` +
          `${par(conteudo, espaco(0, 0))}</w:tc>`;
      });
      xml += "</w:tr>";
    });
    return xml + `</w:tbl>` + par("", espaco(0, 120));
  }

  // Percorre os blocos do editor
  function corpo(editor) {
    let xml = "";
    editor.childNodes.forEach((n) => {
      if (n.nodeType === 3) { if (n.textContent.trim()) xml += par(run(n.textContent.trim())); return; }
      if (n.nodeType !== 1) return;
      switch (n.tagName) {
        case "H1": case "H2": xml += titulo2(n); break;
        case "H3": case "H4": case "H5": case "H6": xml += titulo3(n); break;
        case "UL": case "OL": xml += lista(n, 0); break;
        case "BLOCKQUOTE": xml += destaque(n); break;
        case "TABLE": xml += tabela(n); break;
        case "HR": xml += par("", `<w:pBdr>${borda("bottom", 12, P.acc, "dashed", 1)}</w:pBdr>${espaco(120, 240)}`); break;
        case "BR": break;
        default:
          if (n.querySelector && n.querySelector("table, ul, ol, h2, h3, blockquote")) xml += corpo(n);
          else xml += par(runs(n));
      }
    });
    return xml;
  }

  /* ---------- cabeçalho do relatório (topo da 1ª página) ---------- */
  function cabecalho(d) {
    const tabDir = `<w:tabs><w:tab w:val="right" w:pos="${LARG}"/></w:tabs>`;
    let xml = par(
      run(">_ ", { fonte: FONTE_TIT, cor: P.titulo, sz: 20 }) + run("CRYS", { fonte: FONTE_TIT, cor: P.acc, sz: 20 }) +
      run("_REPORT", { fonte: FONTE_TIT, cor: P.titulo, sz: 20 }) +
      (d.numero ? `<w:r><w:tab/></w:r>` + run(` #${d.numero} `, { b: true, cor: P.acc, fundo: "000000", sz: 18 }) : ""),
      tabDir + espaco(0, 240));
    xml += par(run(` ● ${(d.status || "").toUpperCase()} `, { b: true, cor: P.acc, fundo: "000000", sz: 16 }), espaco(0, 120));
    xml += par(run(d.titulo || "Relatório", { fonte: FONTE_TIT, caps: true, cor: P.titulo, sz: 52 }),
      `<w:pStyle w:val="Title"/>${espaco(0, 60)}`);
    if (d.subtitulo) xml += par(run(d.subtitulo, { b: true, cor: P.acc, sz: 22 }), espaco(0, 240));

    // Quadro com os metadados (4 colunas)
    const itens = [["Responsável", d.autor], ["Empresa / setor", d.empresa], ["Cliente", d.cliente], ["Data", d.dataBR]];
    const w = Math.floor(LARG / 4);
    xml += `<w:tbl><w:tblPr><w:tblW w:w="${w * 4}" w:type="dxa"/><w:tblBorders>` +
      ["top", "left", "bottom", "right", "insideV"].map((l) => borda(l, 18, "000000", "single", 0)).join("") +
      `</w:tblBorders><w:tblCellMar><w:top w:w="80" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tblCellMar><w:tblLook w:val="0000"/></w:tblPr>` +
      `<w:tblGrid>${`<w:gridCol w:w="${w}"/>`.repeat(4)}</w:tblGrid><w:tr>`;
    itens.forEach(([rot, val]) => {
      xml += `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="${P.card}"/></w:tcPr>` +
        par(run(rot, { b: true, caps: true, cor: P.mudo, sz: 14 }), espaco(0, 20)) +
        par(run(val || "—", { b: true, sz: 18 }), espaco(0, 0)) + `</w:tc>`;
    });
    xml += `</w:tr></w:tbl>`;
    xml += par("", `<w:pBdr>${borda("bottom", 24, P.acc, "single", 1)}</w:pBdr>${espaco(120, 360)}`);
    return xml;
  }

  /* ---------- arquivos fixos do pacote .docx ---------- */
  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

  function estilos() {
    const base = (id, nome, extra = "") => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${nome}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>${extra}</w:style>`;
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles ${NS}>
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${FONTE}" w:hAnsi="${FONTE}" w:cs="${FONTE}" w:eastAsia="${FONTE}"/><w:color w:val="${P.texto}"/><w:sz w:val="20"/><w:szCs w:val="20"/><w:lang w:val="pt-BR"/></w:rPr></w:rPrDefault>
<w:pPrDefault><w:pPr><w:spacing w:after="140" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
${base("Title", "Title", `<w:rPr><w:rFonts w:ascii="${FONTE_TIT}" w:hAnsi="${FONTE_TIT}"/><w:caps/><w:sz w:val="52"/></w:rPr>`)}
${base("Heading1", "heading 1", `<w:pPr><w:keepNext/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:rFonts w:ascii="${FONTE_TIT}" w:hAnsi="${FONTE_TIT}"/><w:caps/><w:sz w:val="30"/></w:rPr>`)}
${base("Heading2", "heading 2", `<w:pPr><w:keepNext/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:caps/><w:sz w:val="22"/></w:rPr>`)}
<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
</w:styles>`;
  }

  function campo(instr) {
    return `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${instr} </w:instrText></w:r>` +
      `<w:r><w:fldChar w:fldCharType="separate"/></w:r>${run("1", { b: true, cor: P.mudo, sz: 16 })}<w:r><w:fldChar w:fldCharType="end"/></w:r>`;
  }

  function rodape(d) {
    const tit = (d.titulo || "").length > 48 ? d.titulo.slice(0, 47) + "…" : (d.titulo || "");
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr ${NS}>${par(
      run(`// ${d.marca}  ·  ${tit}`, { b: true, cor: P.mudo, sz: 16 }) + "<w:r><w:tab/></w:r>" +
      run("pág. ", { b: true, cor: P.mudo, sz: 16 }) + campo("PAGE") + run("/", { b: true, cor: P.mudo, sz: 16 }) + campo("NUMPAGES"),
      `<w:pBdr>${borda("top", 12, P.acc, "single", 6)}</w:pBdr><w:tabs><w:tab w:val="right" w:pos="${LARG}"/></w:tabs>`)}</w:ftr>`;
  }

  /* ---------- montagem final ---------- */
  async function gerar(d, editor) {
    if (!window.JSZip) throw new Error("biblioteca JSZip não carregou");
    const escuro = d.tema === "escuro";
    P = escuro
      ? { fundo: "0B121B", card: "111C28", texto: "D7E3EE", titulo: "FFFFFF", mudo: "7B8EA3", linha: "2A3644", acc: hex(d.cor) }
      : { fundo: "FFFFFF", card: "F4F5F8", texto: "111827", titulo: "0B121B", mudo: "4B5563", linha: "C9CED6", acc: hex(d.cor) };

    const documento = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document ${NS}>${escuro ? `<w:background w:color="${P.fundo}"/>` : ""}<w:body>
${cabecalho(d)}${corpo(editor)}
<w:sectPr><w:footerReference w:type="default" r:id="rId2"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>
</w:body></w:document>`;

    const zip = new JSZip();
    zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`);
    zip.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`);
    zip.file("word/_rels/document.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/></Relationships>`);
    zip.file("word/document.xml", documento);
    zip.file("word/styles.xml", estilos());
    zip.file("word/settings.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:settings ${NS}>${escuro ? "<w:displayBackgroundShape/>" : ""}<w:defaultTabStop w:val="708"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`);
    zip.file("word/footer1.xml", rodape(d));
    const agora = new Date().toISOString().replace(/\.\d+Z$/, "Z");
    zip.file("docProps/core.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(d.titulo || "")}</dc:title><dc:creator>${esc(d.autor || d.marca)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${agora}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${agora}</dcterms:modified></cp:coreProperties>`);

    return zip.generateAsync({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
  }

  return { gerar };
})();
