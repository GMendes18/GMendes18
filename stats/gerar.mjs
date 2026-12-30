// Desenha assets/numeros-*.svg (totais) e assets/stats-*.svg (gráfico) com os dados do GitHub desde o começo da conta.
// Roda toda semana em .github/workflows/stats.yml. Para rodar à mão: GITHUB_TOKEN=$(gh auth token) node stats/gerar.mjs
import { readFile, writeFile } from "node:fs/promises";

const USUARIO = "GMendes18";
/**
 * O token do GitHub Actions não enxerga repositórios privados. Com o segredo STATS_TOKEN (leitura dos privados),
 * os pull requests também se atualizam; sem ele, vale o número abaixo. As linguagens são sempre fixas.
 * Conferidos em 30/12/2026: 1.613 pull requests, linguagens de 29 repositórios próprios.
 */
const FIXOS = {
  pullRequests: 1600,
  linguagens: [["TypeScript", 59, "#4fa8ff"], ["Vue", 16, "#2fe0b5"], ["JavaScript", 10, "#ffb02e"], ["Python", 7, "#b06bff"], [null, 8, "#8b8d9c"]],
};
const TEXTOS = {
  pt: { local: "pt-BR", titulo: "Código mês a mês", contrib: "contribuições desde", dias: "dias com código", prs: "pull requests", outras: "Outras", linguagens: "Linguagens dos meus repositórios", mes: "Cada barra é um mês", alt: "Contribuições por mês e linguagens mais usadas" },
  en: { local: "en-US", titulo: "Code, month by month", contrib: "contributions since", dias: "days with code", prs: "pull requests", outras: "Other", linguagens: "Languages across my repositories", mes: "Each bar is one month", alt: "Contributions per month and most used languages" },
};

async function consulta(campos, token = process.env.GITHUB_TOKEN) {
  const resposta = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "User-Agent": "stats" },
    body: JSON.stringify({ query: `{user(login:"${USUARIO}"){${campos}}}` }),
  });
  const { data, errors } = await resposta.json();
  // Sem dados completos, as imagens anteriores continuam valendo.
  if (!data?.user || errors) throw new Error(`O GitHub não devolveu as contribuições (${resposta.status}).`);
  return data.user;
}
// O GitHub só entrega um ano por vez.
const anos = (await consulta("contributionsCollection{contributionYears}")).contributionsCollection.contributionYears.sort();
const porAno = await consulta(anos.map((a) => `a${a}:contributionsCollection(from:"${a}-01-01T00:00:00Z",to:"${a}-12-31T23:59:59Z"){contributionCalendar{weeks{contributionDays{date contributionCount}}}}`).join(" "));
const vivos = process.env.STATS_TOKEN
  ? await consulta("pullRequests{totalCount}", process.env.STATS_TOKEN).then((u) => u.pullRequests.totalCount, (e) => (console.warn("STATS_TOKEN não funcionou:", e.message), 0))
  : 0;
const hoje = new Date().toISOString().slice(0, 10);
const todos = anos.flatMap((a) => porAno[`a${a}`].contributionCalendar.weeks.flatMap((s) => s.contributionDays)).filter((d) => d.date <= hoje);
const desde = todos.findIndex((d) => d.contributionCount);
if (desde < 0) throw new Error("Nenhuma contribuição encontrada.");
const porMes = new Map();
for (const d of todos.slice(desde)) porMes.set(d.date.slice(0, 7), (porMes.get(d.date.slice(0, 7)) ?? 0) + d.contributionCount);
const meses = [...porMes].map(([mes, total]) => ({ mes, total }));
const totalGeral = meses.reduce((t, m) => t + m.total, 0);
const dias = todos.filter((d) => d.contributionCount).length;

const letras = JSON.parse(await readFile(new URL("letras.json", import.meta.url), "utf8"));
const corredor = (await readFile(new URL("corredor.webp", import.meta.url))).toString("base64");
const n = (v) => +v.toFixed(2);
const TINTA = "#0d0f1a", PAPEL = "#f6f2e7", CIANO = "#35e4ff";
const largura = (fonte, s, tam) => [...s].reduce((t, c) => t + letras[fonte][c][0], 0) * (tam / 100);
function escreve(fonte, s, x, y, tam, cor, ancora = 0) {
  let em = 0;
  const partes = [...s].map((c) => { const [w, d] = letras[fonte][c]; const g = d ? `<path transform="translate(${n(em)})" d="${d}"/>` : ""; em += w; return g; });
  return `<g fill="${cor}" transform="translate(${n(x - largura(fonte, s, tam) * ancora)} ${y}) scale(${tam / 100})">${partes.join("")}</g>`;
}

const W = 1200, H = 690, M = 44, CHAO = 450, ALTO = 265;
const passo = (W - 2 * M) / meses.length, maior = Math.max(...meses.map((m) => m.total));
const barras = meses.map((m, i) => { const h = Math.max(5, (m.total / maior) * ALTO); return `<rect x="${n(M + i * passo + 2)}" y="${n(CHAO - h)}" width="${n(passo - 4)}" height="${n(h)}"/>`; }).join("");

/* Corre por 7 s acendendo as barras, acena e recomeça. */
const T = 12, CORRE = 7, CEL = { w: 122.5, h: 140 };
const pct = (s) => `${n((s / T) * 100)}%`;
const quadros = [];
for (let i = 0; i * 0.1 < CORRE; i++) quadros.push([i * 0.1, i % 6]);
for (let i = 0; CORRE + i * 0.2 < T; i++) quadros.push([CORRE + i * 0.2, 6 + (i % 2)]);
const FIM = W - M - 50;
const css = `@keyframes corre{0%{transform:translateX(${M}px)}${pct(CORRE)},100%{transform:translateX(${FIM}px)}}
@keyframes acende{0%{transform:scaleX(${n(M / W)})}${pct(CORRE)}{transform:scaleX(${n(FIM / W)})}${pct(CORRE + 0.4)},100%{transform:scaleX(1)}}
@keyframes passos{${quadros.map(([s, q]) => `${pct(s)}{transform:translateX(${n(-q * CEL.w)}px)}`).join("")}}
@keyframes some{0%{opacity:0}2%,96%{opacity:1}100%{opacity:0}}
#corre{animation:corre ${T}s linear infinite}#acende{animation:acende ${T}s linear infinite}#passos{animation:passos ${T}s step-end infinite}.some{animation:some ${T}s linear infinite}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;

/* Totais: cada algarismo gira uma vez até o valor e para. */
function painel(numeros) {
  const A = 210, TAM = 84, LINHA = 110, BASE = 108, ROTULO = 32;
  const larguras = numeros.map(([v, r]) => Math.max(largura("titulo", v, TAM), largura("texto", r, ROTULO)));
  const vao = (W - 2 * M - larguras.reduce((a, b) => a + b)) / (numeros.length - 1);
  let x = M, k = 0;
  const colunas = numeros.map(([v, r, cor], i) => {
    let cx = x;
    const algarismos = [...v].map((c) => {
      const w = largura("titulo", c, TAM), px = n(cx); cx += w;
      if (!/\d/.test(c)) return escreve("titulo", c, px, BASE, TAM, cor);
      const giro = [...Array(+c + 1).keys()].map((d) => `<use href="#d${d}" x="${n((w - largura("titulo", String(d), TAM)) / 2)}" y="${(d - +c) * LINHA}"/>`).join("");
      return `<g transform="translate(${px} ${BASE})" fill="${cor}"><g class="g" style="--y:${+c * LINHA}px;animation-delay:${n(0.3 + k++ * 0.09)}s">${giro}</g></g>`;
    }).join("");
    const g = `<g clip-path="url(#j)">${algarismos}</g>` + escreve("texto", r, x, 168, ROTULO, PAPEL);
    x += larguras[i] + vao;
    return g;
  }).join("");
  const formas = [...Array(10).keys()].map((d) => `<path id="d${d}" transform="scale(${TAM / 100})" d="${letras.titulo[d][1]}"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${A}" role="img" aria-label="${numeros.map(([v, r]) => `${v} ${r}`).join(", ")}"><style>@keyframes gira{from{transform:translateY(var(--y))}}.g{animation:gira 1.5s cubic-bezier(.16,1,.3,1) backwards}@media (prefers-reduced-motion:reduce){.g{animation:none}}</style>
<defs><linearGradient id="ceu"><stop stop-color="#0a0d2b"/><stop offset="1" stop-color="#2a1b62"/></linearGradient><clipPath id="j"><rect y="${BASE - 74}" width="${W}" height="92"/></clipPath>${formas}</defs>
<rect width="${W}" height="${A}" rx="19" fill="url(#ceu)"/>${colunas}</svg>\n`;
}

for (const [idioma, t] of Object.entries(TEXTOS)) {
  const num = (v) => v.toLocaleString(t.local);
  const inicio = meses[0].mes.slice(0, 4);
  await writeFile(new URL(`../assets/numeros-${idioma}.svg`, import.meta.url), painel([
    [num(totalGeral), `${t.contrib} ${inicio}`, CIANO], [num(dias), t.dias, "#ff5fc4"], [vivos > FIXOS.pullRequests ? num(vivos) : `${num(FIXOS.pullRequests)}+`, t.prs, "#ffb02e"],
  ]));

  let ultimo = -99;
  const eixo = meses.map(({ mes }, i) => {
    const px = M + i * passo;
    if ((i && !mes.endsWith("-01")) || px - ultimo < 70) return "";
    ultimo = px;
    return escreve("texto", mes.slice(0, 4), px, CHAO + 38, 25, "#a9adc6");
  }).join("");

  let bx = M;
  const total = FIXOS.linguagens.reduce((s, [, v]) => s + v, 0);
  const faixa = FIXOS.linguagens.map(([, v, cor]) => { const w = (v / total) * (W - 2 * M), r = `<rect x="${n(bx)}" y="566" width="${n(w)}" height="26" fill="${cor}"/>`; bx += w; return r; }).join("");
  const nomes = FIXOS.linguagens.map(([l, v]) => `${l ?? t.outras} ${v}%`);
  const espaco = (W - 2 * M - nomes.reduce((s, l) => s + largura("texto", l, 23) + 28, 0)) / (nomes.length - 1);
  let lx = M;
  const legenda = nomes.map((l, i) => { const g = `<rect x="${n(lx)}" y="621" width="18" height="18" fill="${FIXOS.linguagens[i][2]}"/>${escreve("texto", l, lx + 28, 638, 23, PAPEL)}`; lx += 28 + largura("texto", l, 23) + espaco; return g; }).join("");

  await writeFile(new URL(`../assets/stats-${idioma}.svg`, import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${t.alt}"><style>${css}</style>
<defs><linearGradient id="ceu" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#0a0d2b"/><stop offset="1" stop-color="#2a1b62"/></linearGradient>
<linearGradient id="neon" gradientUnits="userSpaceOnUse" x1="${M}" x2="${W - M}" y1="0" y2="0"><stop stop-color="#ffb02e"/><stop offset=".25" stop-color="#ff5fc4"/><stop offset=".5" stop-color="#b06bff"/><stop offset=".75" stop-color="#4fa8ff"/><stop offset="1" stop-color="#2fe0b5"/></linearGradient>
<clipPath id="ate"><rect id="acende" width="${W}" height="${H}"/></clipPath><clipPath id="cel"><rect x="${-CEL.w / 2}" y="${-CEL.h}" width="${CEL.w}" height="${CEL.h}"/></clipPath><clipPath id="borda"><rect width="${W}" height="${H}" rx="19"/></clipPath></defs>
<g clip-path="url(#borda)"><rect width="${W}" height="${H}" fill="url(#ceu)"/>
${escreve("titulo", t.titulo, M, 84, 46, PAPEL)}${escreve("texto", t.mes, W - M, 80, 25, "#a9adc6", 1)}
<g fill="#4a4d6b">${barras}</g><g class="some"><g clip-path="url(#ate)" fill="url(#neon)">${barras}</g></g>
<rect x="${M}" y="${CHAO}" width="${W - 2 * M}" height="5" fill="${PAPEL}"/>${eixo}
<g id="corre" style="transform:translateX(${FIM}px)"><g class="some"><g transform="translate(0 ${CHAO + 3})" ><g clip-path="url(#cel)"><image id="passos" x="${-CEL.w / 2}" y="${-CEL.h}" width="${CEL.w * 8}" height="${CEL.h}" style="transform:translateX(${-6 * CEL.w}px)" href="data:image/webp;base64,${corredor}"/></g></g></g></g>
${escreve("texto", t.linguagens, M, 550, 23, PAPEL)}${faixa}${legenda}
</g></svg>\n`);
}
// A página do portfólio lê este arquivo.
const pullRequestsExato = vivos > FIXOS.pullRequests;
await writeFile(new URL("numeros.json", import.meta.url), `${JSON.stringify({ contribuicoes: totalGeral, dias, desde: +meses[0].mes.slice(0, 4), pullRequests: pullRequestsExato ? vivos : FIXOS.pullRequests, pullRequestsExato })}\n`);
console.log(totalGeral, "contribuições,", dias, "dias,", meses.length, "meses");
