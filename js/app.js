/* =====================================================================
   CRYS_REPORT — app.js
   Editor, painel de dados, modelos, rascunho automático e botões de
   exportação. Para mudar cores/modelos, edite o CONFIG logo abaixo.
   ===================================================================== */
{
  /* ===================================================================
     0. CONFIG  <<< EDITE AQUI >>>
     =================================================================== */
  const CONFIG = {
    marca: "CRYS_REPORT",
    chaveRascunho: "crys-report-rascunho-v1",   // nome do rascunho no navegador

    // Cores de destaque da folha (nome -> hex)
    cores: { Roxo: "#a855f7", Laranja: "#ff8a00", Ciano: "#22d3ee", Amarelo: "#ffd400" },

    // Temas da folha
    temas: { escuro: "Escuro", claro: "Claro" },

    // MODELOS: cada um preenche os dados e o corpo do relatório.
    // Para criar outro, copie um bloco { ... } e troque os textos.
    modelos: [
      {
        nome: "Atendimento técnico (OS)",
        dados: {
          titulo: "Relatório de atendimento técnico",
          subtitulo: "Falha na digitalização para pasta da rede",
          numero: "OS-2026-0142", status: "Concluído",
          autor: "Crystian Pereira", empresa: "ProPrinter · ProTech", cliente: "Cliente Exemplo Ltda."
        },
        corpo: `
<h2>Resumo</h2>
<p>A multifuncional do setor financeiro parou de digitalizar para a pasta da rede. O problema foi resolvido no mesmo dia, com acesso remoto e uma visita rápida ao cliente.</p>
<h2>Problema relatado</h2>
<p>Ao enviar uma digitalização, o painel da impressora mostrava <b>"Erro de conexão com o servidor"</b>. A impressão e a cópia continuavam funcionando normalmente.</p>
<h2>Diagnóstico</h2>
<ul><li>Senha do usuário de digitalização expirada no servidor de arquivos</li><li>Compartilhamento <b>\\\\SRV01\\Scan</b> sem permissão de gravação após uma atualização</li><li>Firmware da impressora desatualizado</li></ul>
<h2>Solução aplicada</h2>
<ol><li>Senha do usuário de serviço redefinida e atualizada no painel da impressora</li><li>Permissão de gravação do compartilhamento restaurada</li><li>Firmware atualizado e teste de digitalização realizado com sucesso</li></ol>
<h2>Equipamentos</h2>
<table><tbody><tr><th>Equipamento</th><th>Nº de série</th><th>Situação</th></tr><tr><td>Multifuncional laser</td><td>BR-20391</td><td>Funcionando</td></tr><tr><td>Servidor de arquivos SRV01</td><td>—</td><td>Ajustado</td></tr></tbody></table>
<blockquote>Recomendação: deixar a senha do usuário de digitalização sem expiração e registrar no inventário.</blockquote>
<h2>Próximos passos</h2>
<p>Acompanhar o funcionamento por 7 dias e encerrar a OS no sistema.</p>`
      },
      {
        nome: "Relatório mensal de TI",
        dados: {
          titulo: "Relatório mensal de TI",
          subtitulo: "Indicadores e atividades de novembro",
          numero: "RM-2026-11", status: "Concluído",
          autor: "Crystian Pereira", empresa: "ProPrinter · ProTech", cliente: "Diretoria"
        },
        corpo: `
<h2>Indicadores</h2>
<table><tbody><tr><th>Indicador</th><th>Mês atual</th><th>Mês anterior</th></tr><tr><td>Chamados abertos</td><td>48</td><td>53</td></tr><tr><td>Chamados resolvidos</td><td>45</td><td>49</td></tr><tr><td>Tempo médio de solução</td><td>2h10</td><td>2h45</td></tr><tr><td>Notebooks alocados</td><td>12</td><td>9</td></tr></tbody></table>
<h2>Principais atividades</h2>
<ul><li>Preparação e entrega de 12 notebooks para clientes</li><li>Migração de dois sites para a nova hospedagem via FTP</li><li>Reorganização do cabeçalho do rack e troca do switch do 2º andar</li></ul>
<h2>Pendências</h2>
<ol><li>Renovar o domínio principal antes do vencimento</li><li>Atualizar o inventário das impressoras no PrintWayy</li></ol>
<blockquote>O tempo médio de solução caiu 35 minutos em relação ao mês anterior.</blockquote>`
      },
      {
        nome: "Em branco",
        dados: { titulo: "Novo relatório", subtitulo: "", numero: "", status: "Rascunho", autor: "", empresa: "", cliente: "" },
        corpo: "<h2>Introdução</h2><p><br></p>"
      }
    ]
  };

  /* ===================================================================
     1. AUXILIARES
     =================================================================== */
  const $ = (s) => document.querySelector(s);
  const editor = $("#editor");
  const paper = $("#paper");

  // Data de hoje no formato do <input type="date"> (horário local)
  const hoje = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  // "2026-12-10" -> "10/12/2026" (sem passar por Date, para não virar UTC)
  const dataBR = (iso) => (iso ? iso.split("-").reverse().join("/") : "");

  // Mensagem rápida no rodapé da tela (alert não funciona dentro do Claude)
  let timerToast;
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(timerToast);
    timerToast = setTimeout(() => t.classList.remove("show"), 3800);
  }

  // hex -> rgba (usado para a grade suave do cabeçalho)
  const rgba = (hex, a) => {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
  };

  /* ===================================================================
     2. ESTADO (tudo o que forma o relatório) + RASCUNHO
     =================================================================== */
  let estado = null;

  function estadoDoModelo(m) {
    return { ...m.dados, data: hoje(), tema: estado?.tema || "escuro",
             cor: estado?.cor || CONFIG.cores.Roxo, corpo: m.corpo.trim() };
  }

  function carregar() {
    try {
      const salvo = JSON.parse(localStorage.getItem(CONFIG.chaveRascunho));
      if (salvo && typeof salvo.corpo === "string") return salvo;
    } catch (e) { /* sem rascunho ou navegador sem armazenamento */ }
    return null;
  }

  let timerSalvar;
  function salvar() {
    clearTimeout(timerSalvar);
    timerSalvar = setTimeout(() => {
      try { localStorage.setItem(CONFIG.chaveRascunho, JSON.stringify(estado)); } catch (e) {}
    }, 400);
  }

  /* ===================================================================
     3. DESENHAR: painel -> folha
     =================================================================== */
  function desenharCabecalho() {
    const e = estado;
    $("#d-titulo").textContent = e.titulo;
    $("#d-subtitulo").textContent = e.subtitulo;
    $("#d-numero").textContent = e.numero ? "#" + e.numero : "";
    $("#d-numero").style.display = e.numero ? "" : "none";
    $("#d-status").textContent = e.status;
    $("#d-autor").textContent = e.autor;
    $("#d-empresa").textContent = e.empresa;
    $("#d-cliente").textContent = e.cliente;
    $("#d-data").textContent = dataBR(e.data);
    $("#d-rodape").textContent = [e.numero, dataBR(e.data)].filter(Boolean).join(" · ");
  }

  function aplicarVisual() {
    paper.dataset.doc = estado.tema;
    paper.style.setProperty("--acc", estado.cor);
    paper.style.setProperty("--acc-grid", rgba(estado.cor, estado.tema === "claro" ? .10 : .08));
    document.querySelectorAll("#temas .pill").forEach((b) => b.classList.toggle("ativo", b.dataset.tema === estado.tema));
    document.querySelectorAll("#cores .cor").forEach((b) => {
      b.classList.toggle("ativo", b.dataset.cor === estado.cor);
      b.setAttribute("aria-pressed", b.dataset.cor === estado.cor);
    });
  }

  function preencherCampos() {
    document.querySelectorAll("[data-k]").forEach((el) => { el.value = estado[el.dataset.k] || ""; });
  }

  function contar() {
    const palavras = (editor.innerText.match(/\S+/g) || []).length;
    $("#st-palavras").textContent = palavras;
    $("#st-leitura").textContent = Math.max(1, Math.round(palavras / 200)) + " min";
  }

  function tudo() {
    preencherCampos();
    desenharCabecalho();
    aplicarVisual();
    editor.innerHTML = estado.corpo;
    contar();
  }

  /* ===================================================================
     4. PAINEL: campos, temas, cores, modelos
     =================================================================== */
  function montarPainel() {
    document.querySelectorAll("[data-k]").forEach((el) => {
      el.addEventListener("input", () => {
        estado[el.dataset.k] = el.value;
        desenharCabecalho();
        salvar();
      });
    });

    $("#temas").innerHTML = Object.entries(CONFIG.temas)
      .map(([k, nome]) => `<button type="button" class="pill" data-tema="${k}">${nome}</button>`).join("");
    $("#temas").addEventListener("click", (ev) => {
      const b = ev.target.closest(".pill"); if (!b) return;
      estado.tema = b.dataset.tema; aplicarVisual(); salvar();
    });

    $("#cores").innerHTML = Object.entries(CONFIG.cores)
      .map(([nome, hex]) => `<button type="button" class="cor" data-cor="${hex}" title="${nome}" aria-label="Cor ${nome}" style="background:${hex}"></button>`).join("");
    $("#cores").addEventListener("click", (ev) => {
      const b = ev.target.closest(".cor"); if (!b) return;
      estado.cor = b.dataset.cor; aplicarVisual(); salvar();
    });

    // Modelos: o 1º clique pede confirmação (o texto atual será trocado)
    $("#modelos").innerHTML = CONFIG.modelos
      .map((m, i) => `<button type="button" class="modelo" data-i="${i}">${m.nome}</button>`).join("");
    $("#modelos").addEventListener("click", (ev) => {
      const b = ev.target.closest(".modelo"); if (!b) return;
      if (!b.classList.contains("confirmar")) {
        document.querySelectorAll(".modelo.confirmar").forEach((x) => { x.classList.remove("confirmar"); x.textContent = CONFIG.modelos[x.dataset.i].nome; });
        b.classList.add("confirmar");
        b.textContent = "Trocar o texto atual? Clique de novo";
        setTimeout(() => { b.classList.remove("confirmar"); b.textContent = CONFIG.modelos[b.dataset.i].nome; }, 3500);
        return;
      }
      estado = estadoDoModelo(CONFIG.modelos[b.dataset.i]);
      tudo(); salvar();
      b.classList.remove("confirmar"); b.textContent = CONFIG.modelos[b.dataset.i].nome;
      toast("Modelo carregado: " + CONFIG.modelos[b.dataset.i].nome);
    });
  }

  /* ===================================================================
     5. EDITOR + BARRA DE FERRAMENTAS
     =================================================================== */
  document.execCommand("defaultParagraphSeparator", false, "p");
  document.execCommand("styleWithCSS", false, false);

  // Célula/tabela onde está o cursor (para + Linha / + Coluna)
  function celulaAtual() {
    const sel = getSelection();
    if (!sel.rangeCount) return null;
    let n = sel.anchorNode;
    if (n && n.nodeType === 3) n = n.parentNode;
    const c = n && n.closest ? n.closest("td, th") : null;
    return c && editor.contains(c) ? c : null;
  }

  const TABELA = `<table><tbody><tr><th>Coluna 1</th><th>Coluna 2</th><th>Coluna 3</th></tr>` +
    `<tr><td><br></td><td><br></td><td><br></td></tr><tr><td><br></td><td><br></td><td><br></td></tr></tbody></table><p><br></p>`;

  const ACOES = {
    p:      () => document.execCommand("formatBlock", false, "p"),
    h2:     () => document.execCommand("formatBlock", false, "h2"),
    h3:     () => document.execCommand("formatBlock", false, "h3"),
    quote:  () => document.execCommand("formatBlock", false, "blockquote"),
    bold:   () => document.execCommand("bold"),
    italic: () => document.execCommand("italic"),
    underline: () => document.execCommand("underline"),
    ul:     () => document.execCommand("insertUnorderedList"),
    ol:     () => document.execCommand("insertOrderedList"),
    hr:     () => document.execCommand("insertHTML", false, "<hr><p><br></p>"),
    tabela: () => document.execCommand("insertHTML", false, TABELA),
    limpar: () => { document.execCommand("removeFormat"); document.execCommand("formatBlock", false, "p"); },
    undo:   () => document.execCommand("undo"),
    redo:   () => document.execCommand("redo"),
    linha: () => {
      const c = celulaAtual(); if (!c) return toast("Coloque o cursor dentro de uma tabela");
      const tr = c.parentNode, nova = document.createElement("tr");
      [...tr.cells].forEach(() => { const td = document.createElement("td"); td.innerHTML = "<br>"; nova.appendChild(td); });
      tr.after(nova);
    },
    coluna: () => {
      const c = celulaAtual(); if (!c) return toast("Coloque o cursor dentro de uma tabela");
      const i = c.cellIndex;
      [...c.closest("table").rows].forEach((tr, r) => {
        const ref = tr.cells[i];
        const nova = document.createElement(r === 0 && ref && ref.tagName === "TH" ? "th" : "td");
        nova.innerHTML = r === 0 && nova.tagName === "TH" ? "Nova" : "<br>";
        ref ? ref.after(nova) : tr.appendChild(nova);
      });
    },
    tirarLinha: () => {
      const c = celulaAtual(); if (!c) return toast("Coloque o cursor dentro de uma tabela");
      const tabela = c.closest("table");
      if (tabela.rows.length <= 1) tabela.remove(); else c.parentNode.remove();
    }
  };

  function montarEditor() {
    const bar = $("#toolbar");
    // mousedown com preventDefault: o clique não tira a seleção do texto
    bar.addEventListener("mousedown", (ev) => { if (ev.target.closest("button")) ev.preventDefault(); });
    bar.addEventListener("click", (ev) => {
      const b = ev.target.closest("button[data-cmd]"); if (!b) return;
      if (!editor.contains(getSelection().anchorNode)) editor.focus();
      ACOES[b.dataset.cmd]();
      aoEditar();
    });

    editor.addEventListener("input", aoEditar);

    // Colar sempre como texto puro: o relatório mantém o estilo da folha
    editor.addEventListener("paste", (ev) => {
      ev.preventDefault();
      const texto = (ev.clipboardData || window.clipboardData).getData("text/plain");
      document.execCommand("insertText", false, texto);
    });

    // Destaca na barra os estilos ativos onde está o cursor
    document.addEventListener("selectionchange", () => {
      if (!editor.contains(getSelection().anchorNode)) return;
      ["bold", "italic", "underline"].forEach((c) => {
        bar.querySelector(`[data-cmd="${c}"]`).classList.toggle("on", document.queryCommandState(c));
      });
      const bloco = String(document.queryCommandValue("formatBlock")).toLowerCase();
      ["p", "h2", "h3"].forEach((c) => bar.querySelector(`[data-cmd="${c}"]`).classList.toggle("on", bloco === c));
      bar.querySelector('[data-cmd="quote"]').classList.toggle("on", bloco === "blockquote");
    });
  }

  function aoEditar() {
    if (!editor.innerHTML.trim() || editor.innerHTML === "<br>") editor.innerHTML = "<p><br></p>";
    estado.corpo = editor.innerHTML;
    contar();
    salvar();
  }

  /* ===================================================================
     6. EXPORTAR (Word e PDF)
     Dentro do Claude, o download passa pela permissão "downloads".
     Aberto direto no navegador, baixa com um link normal.
     =================================================================== */
  const downloadsPronto = (window.claude && typeof window.claude.use === "function")
    ? window.claude.use("downloads").catch(() => null)
    : Promise.resolve(null);

  async function baixar(nome, blob) {
    const dl = await downloadsPronto;
    if (dl) {
      try { await dl.save({ filename: nome, data: blob }); toast("Arquivo salvo: " + nome); }
      catch (e) {
        if (e && e.code === "declined") toast("Download cancelado");
        else toast("Não deu para salvar aqui (" + (e && e.code || "erro") + "). Abra o projeto no navegador.");
      }
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = nome;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast("Download iniciado: " + nome);
  }

  // "Relatório de atendimento" -> "relatorio-de-atendimento-2026-12-10"
  function nomeArquivo(ext) {
    const base = (estado.titulo || "relatorio").normalize("NFD").replace(/[̀-ͯ]/g, "")
      .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "relatorio";
    return `${base}-${estado.data || hoje()}.${ext}`;
  }

  async function exportar(botao, tipo) {
    const texto = botao.innerHTML;
    botao.disabled = true;
    botao.textContent = "gerando...";
    try {
      const dados = { ...estado, dataBR: dataBR(estado.data), marca: CONFIG.marca };
      const blob = tipo === "docx"
        ? await window.ExportarWord.gerar(dados, editor)
        : await window.ExportarPDF.gerar(paper, dados);
      await baixar(nomeArquivo(tipo), blob);
    } catch (e) {
      console.error(e);
      toast("Erro ao gerar o arquivo: " + (e.message || e));
    } finally {
      botao.disabled = false;
      botao.innerHTML = texto;
    }
  }

  $("#bt-word").addEventListener("click", (ev) => exportar(ev.currentTarget, "docx"));
  $("#bt-pdf").addEventListener("click", (ev) => exportar(ev.currentTarget, "pdf"));

  /* ===================================================================
     7. INICIALIZAÇÃO
     =================================================================== */
  estado = carregar() || estadoDoModelo(CONFIG.modelos[0]);
  montarPainel();
  montarEditor();
  tudo();
}
