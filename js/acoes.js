/* Ações no iMile pelo site: dispara o workflow "Ações iMile" (GitHub Actions) e acompanha o resultado.
   O login do iMile fica nos segredos do GitHub; aqui só vai o token do administrador
   (fine-grained, só este repositório, permissão Actions: leitura e escrita), guardado neste aparelho. */
const REPO = 'miyahara97/wcovali-suporte', API = `https://api.github.com/repos/${REPO}/actions`, TK = 'wc_gh';
export const temToken = () => !!localStorage.getItem(TK);
export const esqueceToken = () => localStorage.removeItem(TK);

function token() {
  let t = localStorage.getItem(TK);
  if (!t) {
    t = (prompt('Cole o token do GitHub (fine-grained, só o repositório wcovali-suporte, permissão "Actions: Read and write"). Fica salvo só neste aparelho.') || '').trim();
    if (!t) throw new Error('Sem token: ação cancelada.');
    localStorage.setItem(TK, t);
  }
  return t;
}
async function gh(caminho, opc = {}) {
  const r = await fetch(API + caminho, { ...opc, headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + token(), 'X-GitHub-Api-Version': '2022-11-28' } });
  if (r.status === 401 || r.status === 403) { esqueceToken(); throw new Error('Token do GitHub recusado (vencido ou sem permissão Actions). Tente de novo e cole um token novo.'); }
  if (!r.ok) throw new Error(`GitHub respondeu ${r.status}.`);
  return r.status === 204 ? null : r.json();
}
const ultimoRun = async (wf, desde) => ((await gh(`/workflows/${wf}/runs?event=workflow_dispatch&per_page=5`)).workflow_runs || []).find(r => new Date(r.created_at) >= desde);

/* dispara e chama aoMudar({status, conclusion, url}) até terminar; devolve o run final */
export async function executa(wf, inputs, aoMudar) {
  const desde = new Date(Date.now() - 5000);
  await gh(`/workflows/${wf}/dispatches`, { method: 'POST', body: JSON.stringify({ ref: 'main', inputs }) });
  let run = null;
  for (let i = 0; i < 360; i++) {   // até ~60 min
    await new Promise(r => setTimeout(r, i < 6 ? 5000 : 10000));
    run = run ? await gh(`/runs/${run.id}`) : await ultimoRun(wf, desde);
    if (!run) continue;
    aoMudar({ status: run.status, conclusion: run.conclusion, url: run.html_url });
    if (run.status === 'completed') return run;
  }
  return run;
}

/* faixa de andamento padrão das telas */
export function acompanha(el, rotulo) {
  return ({ status, conclusion, url }) => {
    const fim = status === 'completed', ok = conclusion === 'success';
    el.className = 'aviso ' + (fim ? (ok ? 'ok' : 'ruim') : '');
    el.innerHTML = `<b>${rotulo}:</b> ${fim ? (ok ? 'concluído' : 'terminou com erro') : status === 'queued' ? 'na fila…' : 'executando no iMile…'} · <a href="${url}" target="_blank" rel="noopener">ver detalhes</a>`;
  };
}
