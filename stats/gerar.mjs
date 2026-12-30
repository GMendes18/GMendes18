// Desenha assets/stats-pt.svg e assets/stats-en.svg com os dados atuais do GitHub.
// Roda toda semana em .github/workflows/stats.yml. Para rodar à mão: GITHUB_TOKEN=$(gh auth token) node stats/gerar.mjs
import { readFile, writeFile } from "node:fs/promises";

const USUARIO = "GMendes18";
/**
 * O token do GitHub Actions não enxerga repositórios privados, então os pull requests e as linguagens são fixos.
 * Conferidos em 30/12/2026: 1.613 pull requests, linguagens de 29 repositórios próprios.
 */
const FIXOS = {
  pullRequests: 1600,
  linguagens: [["TypeScript", 59, "#4fa8ff"], ["Vue", 16, "#2fe0b5"], ["JavaScript", 10, "#ffb02e"], ["Python", 7, "#b06bff"], [null, 8, "#8b8d9c"]],
};
const TEXTOS = {
  pt: { local: "pt-BR", titulo: "Um ano de código", contrib: "contribuições em 12 meses", dias: "dias com código", prs: "pull requests desde 2022", outras: "Outras", linguagens: "Linguagens dos meus repositórios", semana: "Cada barra é uma semana", alt: "Estatísticas do GitHub" },
  en: { local: "en-US", titulo: "A year of code", contrib: "contributions in 12 months", dias: "days with code", prs: "pull requests since 2022", outras: "Other", linguagens: "Languages across my repositories", semana: "Each bar is one week", alt: "GitHub stats" },
};

const resposta = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, "Content-Type": "application/json", "User-Agent": "stats" },
  body: JSON.stringify({ query: `{user(login:"${USUARIO}"){contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{date contributionCount}}}}}}` }),
});
const calendario = (await resposta.json()).data?.user?.contributionsCollection.contributionCalendar;
// Sem dados, a imagem anterior continua valendo.
if (!calendario?.totalContributions) throw new Error(`O GitHub não devolveu as contribuições (${resposta.status}).`);

const semanas = calendario.weeks.map((s) => ({ inicio: s.contributionDays[0].date, total: s.contributionDays.reduce((t, d) => t + d.contributionCount, 0) }));
const dias = calendario.weeks.flatMap((s) => s.contributionDays).filter((d) => d.contributionCount).length;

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

const W = 1200, H = 800, M = 44, CHAO = 560, ALTO = 210;
const passo = (W - 2 * M) / semanas.length, maior = Math.max(...semanas.map((s) => s.total));
const barras = semanas.map((s, i) => { const h = Math.max(5, (s.total / maior) * ALTO); return `<rect x="${n(M + i * passo + 2)}" y="${n(CHAO - h)}" width="${n(passo - 4)}" height="${n(h)}"/>`; }).join("");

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

for (const [idioma, t] of Object.entries(TEXTOS)) {
  const num = (v) => v.toLocaleString(t.local);
  const numeros = [[num(calendario.totalContributions), t.contrib, CIANO], [num(dias), t.dias, "#ff5fc4"], [`${num(FIXOS.pullRequests)}+`, t.prs, "#ffb02e"]];
  // Cada coluna ocupa o espaço do seu texto, para nada encostar.
  const larguras = numeros.map(([v, r]) => Math.max(largura("titulo", v, 60), largura("texto", r, 25)));
  const vao = (W - 2 * M - larguras.reduce((a, b) => a + b)) / (numeros.length - 1);
  let x = M;
  const topo = numeros.map(([v, r, cor], i) => { const g = escreve("titulo", v, x, 182, 60, cor) + escreve("texto", r, x, 222, 25, PAPEL); x += larguras[i] + vao; return g; }).join("");

  let mesAnterior = "", ultimo = -99;
  const meses = semanas.map((s, i) => {
    const mes = s.inicio.slice(0, 7), px = M + i * passo;
    if (mes === mesAnterior) return "";
    const primeiro = !mesAnterior; mesAnterior = mes;
    if ((primeiro && s.inicio.slice(8) > "10") || px - ultimo < 60 || px > W - M - 40) return "";
    ultimo = px;
    const nome = new Date(`${s.inicio}T12:00:00Z`).toLocaleDateString(t.local, { month: "short", timeZone: "UTC" }).replace(".", "");
    return escreve("texto", nome, px, 596, 22, "#a9adc6");
  }).join("");

  let bx = M;
  const total = FIXOS.linguagens.reduce((s, [, v]) => s + v, 0);
  const faixa = FIXOS.linguagens.map(([, v, cor]) => { const w = (v / total) * (W - 2 * M), r = `<rect x="${n(bx)}" y="676" width="${n(w)}" height="26" fill="${cor}"/>`; bx += w; return r; }).join("");
  const nomes = FIXOS.linguagens.map(([l, v]) => `${l ?? t.outras} ${v}%`);
  const espaco = (W - 2 * M - nomes.reduce((s, l) => s + largura("texto", l, 23) + 28, 0)) / (nomes.length - 1);
  let lx = M;
  const legenda = nomes.map((l, i) => { const g = `<rect x="${n(lx)}" y="731" width="18" height="18" fill="${FIXOS.linguagens[i][2]}"/>${escreve("texto", l, lx + 28, 748, 23, PAPEL)}`; lx += 28 + largura("texto", l, 23) + espaco; return g; }).join("");

  await writeFile(new URL(`../assets/stats-${idioma}.svg`, import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${t.alt}: ${num(calendario.totalContributions)} ${t.contrib}"><style>${css}</style>
<defs><linearGradient id="ceu" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#0a0d2b"/><stop offset="1" stop-color="#2a1b62"/></linearGradient>
<linearGradient id="neon" gradientUnits="userSpaceOnUse" x1="${M}" x2="${W - M}" y1="0" y2="0"><stop stop-color="#ffb02e"/><stop offset=".25" stop-color="#ff5fc4"/><stop offset=".5" stop-color="#b06bff"/><stop offset=".75" stop-color="#4fa8ff"/><stop offset="1" stop-color="#2fe0b5"/></linearGradient>
<clipPath id="ate"><rect id="acende" width="${W}" height="${H}"/></clipPath><clipPath id="cel"><rect x="${-CEL.w / 2}" y="${-CEL.h}" width="${CEL.w}" height="${CEL.h}"/></clipPath><clipPath id="borda"><rect width="${W}" height="${H}" rx="19"/></clipPath></defs>
<g clip-path="url(#borda)"><rect width="${W}" height="${H}" fill="url(#ceu)"/>
${escreve("titulo", t.titulo, M, 84, 46, PAPEL)}${escreve("texto", t.semana, W - M, 80, 23, "#a9adc6", 1)}${topo}
<g fill="#4a4d6b">${barras}</g><g class="some"><g clip-path="url(#ate)" fill="url(#neon)">${barras}</g></g>
<rect x="${M}" y="${CHAO}" width="${W - 2 * M}" height="5" fill="${PAPEL}"/>${meses}
<g id="corre" style="transform:translateX(${FIM}px)"><g class="some"><g transform="translate(0 ${CHAO + 3})" ><g clip-path="url(#cel)"><image id="passos" x="${-CEL.w / 2}" y="${-CEL.h}" width="${CEL.w * 8}" height="${CEL.h}" style="transform:translateX(${-6 * CEL.w}px)" href="data:image/webp;base64,${corredor}"/></g></g></g></g>
${escreve("texto", t.linguagens, M, 660, 23, PAPEL)}${faixa}${legenda}
</g></svg>\n`);
}
console.log(calendario.totalContributions, "contribuições,", dias, "dias,", semanas.length, "semanas");
