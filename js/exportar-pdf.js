/* =====================================================================
   CRYS_REPORT — exportar-pdf.js
   Gera um PDF A4 a partir da folha da tela:
     1) "fotografa" a folha com html2canvas (fica idêntica ao que se vê)
     2) corta em páginas A4, escolhendo o corte entre blocos/linhas
        (nunca no meio de um parágrafo, se der)
     3) cada página ganha margens e um rodapé com "pág. X/Y"
   Obs.: o texto do PDF vira imagem (não dá para selecionar).
   ===================================================================== */
window.ExportarPDF = {
  // Medidas em px de tela (A4 em 96 dpi = 794 x 1123)
  LARGURA: 794, ALTURA: 1123, MARGEM: 56, ESCALA: 2,

  async gerar(paper, dados) {
    if (!window.html2canvas || !window.jspdf) throw new Error("bibliotecas de PDF não carregaram");
    const { LARGURA: W, ALTURA: H, MARGEM: M, ESCALA: E } = this;
    const util = H - 2 * M;                       // altura útil de cada página

    await document.fonts.ready;
    const rolagem = window.scrollY;
    window.scrollTo(0, 0);
    paper.classList.add("exportando");
    const fundo = getComputedStyle(paper).backgroundColor;
    const tinta = getComputedStyle(paper).getPropertyValue("--p-muted").trim() || "#7b8ea3";
    const acc = paper.style.getPropertyValue("--acc") || "#a855f7";

    let canvas, cortes;
    try {
      // Pontos onde dá para cortar: fim de cada bloco, item de lista e linha de tabela.
      // Títulos ficam de fora: assim um título nunca fica sozinho no fim da página.
      const topo = paper.getBoundingClientRect().top;
      cortes = [...paper.querySelectorAll(".doc-head, .doc-body > *, .doc-body li, .doc-body tr")]
        .filter((el) => !/^H\d$/.test(el.tagName))
        .map((el) => Math.round(el.getBoundingClientRect().bottom - topo + 6))
        .sort((a, b) => a - b);
      canvas = await html2canvas(paper, { scale: E, backgroundColor: fundo, useCORS: true, logging: false });
    } finally {
      paper.classList.remove("exportando");
      window.scrollTo(0, rolagem);
    }

    // Divide a altura total em páginas
    const total = canvas.height / E;
    const paginas = [];
    let y = 0;
    while (y < total - 2) {
      const limite = y + util;
      if (limite >= total) { paginas.push([y, total]); break; }
      const bom = cortes.filter((c) => c > y + util * 0.35 && c <= limite).pop();
      const fim = bom || limite;
      paginas.push([y, fim]);
      y = fim;
    }

    // Monta o PDF página por página
    const pdf = new window.jspdf.jsPDF({ unit: "pt", format: "a4", compress: true });
    const pw = pdf.internal.pageSize.getWidth(), ph = pdf.internal.pageSize.getHeight();
    const pagina = document.createElement("canvas");
    pagina.width = W * E; pagina.height = H * E;
    const ctx = pagina.getContext("2d");

    paginas.forEach(([ini, fim], i) => {
      ctx.fillStyle = fundo;
      ctx.fillRect(0, 0, pagina.width, pagina.height);
      const alt = fim - ini;
      ctx.drawImage(canvas, 0, ini * E, W * E, alt * E, 0, M * E, W * E, alt * E);

      // Rodapé: linha na cor de destaque + marca à esquerda + página à direita
      const yRod = (H - M / 2) * E;
      ctx.fillStyle = acc;
      ctx.fillRect(M * E, yRod - 16 * E, (W - 2 * M) * E, 2 * E);
      ctx.fillStyle = tinta;
      ctx.font = `600 ${10 * E}px "JetBrains Mono", monospace`;
      ctx.textBaseline = "alphabetic";
      ctx.textAlign = "left";
      const titulo = (dados.titulo || "").length > 48 ? dados.titulo.slice(0, 47) + "…" : (dados.titulo || "");
      ctx.fillText(`// ${dados.marca}  ·  ${titulo}`, M * E, yRod);
      ctx.textAlign = "right";
      ctx.fillText(`pág. ${i + 1}/${paginas.length}`, (W - M) * E, yRod);

      if (i > 0) pdf.addPage();
      pdf.addImage(pagina.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, pw, ph, undefined, "FAST");
    });

    pdf.setProperties({ title: dados.titulo || "Relatório", author: dados.autor || "", creator: dados.marca });
    return pdf.output("blob");
  }
};
